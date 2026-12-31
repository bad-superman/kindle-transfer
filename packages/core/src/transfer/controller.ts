import { isApiError } from "../errors";
import type { PickedFile, Ports } from "../ports";
import { createStore } from "../store";
import { TransferApi } from "./api";
import { connectionFromStatus, type Connection } from "./connection";
import { fileExtension, oldKindleCannotDownload, precheckFile } from "./rules";
import type { BookItem, HeldFile, TransferState } from "./types";

const KV_VERSION = "1";
const NAME_KEY = "kt.sender_name";
const TRANSFER_KEY = "kt.transfer";
const VERSION_KEY = "kt.v";

export function createTransferController(ports: Ports) {
  const api = new TransferApi(ports.http);
  const held = new Map<string, HeldFile>();
  const store = createStore<TransferState>({
    connection: { phase: "loading" },
    senderName: ports.platform.defaultSenderName(),
    clockOffsetMs: 0,
    items: [],
    notice: null,
  });

  let pollTimer: ReturnType<typeof setTimeout> | null = null;
  let pumping = false;
  let visible = true;
  let closedByMe = false;

  const serverNow = () => ports.now() + store.getState().clockOffsetMs;

  function patchItem(localId: string, patch: Partial<BookItem>) {
    store.setState((state) => ({
      ...state,
      items: state.items.map((item) => (item.localId === localId ? { ...item, ...patch } : item)),
    }));
  }

  function schedulePoll() {
    if (pollTimer) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }
    if (!visible) {
      return;
    }
    const phase = store.getState().connection.phase;
    const delay = phase === "pending" ? 2000 : phase === "paired" ? 15000 : 0;
    if (!delay) {
      return;
    }
    pollTimer = setTimeout(() => {
      void refreshStatus();
    }, delay);
  }

  async function persistMeta() {
    const connection = store.getState().connection;
    await ports.kv.set(VERSION_KEY, KV_VERSION);
    await ports.kv.set(
      TRANSFER_KEY,
      JSON.stringify({
        sessionExpiresAt: connection.phase === "paired" ? connection.sessionExpiresAt : null,
        closedByMe,
      }),
    );
  }

  async function refreshStatus() {
    try {
      const status = await api.status();
      store.setState({ clockOffsetMs: status.serverTime - ports.now() });
      const next = connectionFromStatus({
        status: status.status,
        pendingExpiresAt: status.pendingExpiresAt,
        sessionExpiresAt: status.sessionExpiresAt,
        previous: store.getState().connection,
        now: serverNow(),
      });
      const wasPaired = store.getState().connection.phase === "paired";
      store.setState({ connection: next, notice: null });
      if (next.phase === "paired" && !wasPaired) {
        await restoreFiles();
      }
      if (next.phase === "pending" && next.pendingExpiresAt <= serverNow()) {
        store.setState({ connection: { phase: "unpaired", notice: "timeout" } });
      }
      await persistMeta();
    } catch (error) {
      if (isApiError(error) && (error.code === "session_required" || error.code === "not_paired")) {
        store.setState({ connection: { phase: "ended", reason: "closed_by_kindle" } });
      } else if (store.getState().connection.phase === "loading") {
        store.setState({ connection: { phase: "unpaired" }, notice: "network" });
      }
    } finally {
      schedulePoll();
    }
  }

  async function restoreFiles() {
    const files = await api.listFiles();
    const existingReady = new Set(
      store.getState().items.filter((item) => item.state === "ready").map((item) => item.fileId),
    );
    const restored: BookItem[] = files.map((file) => {
      if (file.status === "PENDING" && ![...held.values()].some((entry) => entry.file.name === file.filename)) {
        return {
          localId: file.id,
          fileId: file.id,
          name: file.filename,
          size: file.file_size,
          ext: fileExtension(file.filename),
          state: "stale",
          progress: 0,
          error: "stale_upload",
          canRetry: false,
          oldKindleCannotDownload: oldKindleCannotDownload(file.filename),
        };
      }
      return {
        localId: file.id,
        fileId: file.id,
        name: file.filename,
        size: file.file_size,
        ext: fileExtension(file.filename),
        state: file.status === "READY" ? "ready" : "queued",
        progress: file.status === "READY" ? 1 : 0,
        canRetry: false,
        oldKindleCannotDownload: oldKindleCannotDownload(file.filename),
      };
    });
    const localOnly = store.getState().items.filter((item) => !item.fileId || !existingReady.has(item.fileId));
    const merged = [...restored];
    for (const item of localOnly) {
      if (!merged.some((entry) => entry.localId === item.localId || (item.fileId && entry.fileId === item.fileId))) {
        if (item.state === "failed" || item.state === "queued" || item.state === "uploading") {
          merged.push(item);
        }
      }
    }
    store.setState({ items: merged });
  }

  async function pump() {
    if (pumping) {
      return;
    }
    pumping = true;
    try {
      while (store.getState().connection.phase === "paired") {
        const next = store.getState().items.find((item) => item.state === "queued");
        if (!next) {
          break;
        }
        await uploadOne(next.localId);
      }
    } finally {
      pumping = false;
    }
  }

  async function uploadOne(localId: string) {
    const heldFile = held.get(localId);
    const item = store.getState().items.find((entry) => entry.localId === localId);
    if (!heldFile || !item) {
      return;
    }
    const counted = store.getState().items.filter((entry) => entry.state === "ready" || entry.state === "uploading" || entry.state === "queued" || entry.state === "stale");
    const currentBytes = counted.reduce((sum, entry) => sum + (entry.localId === localId ? 0 : entry.size), 0);
    const currentCount = counted.filter((entry) => entry.localId !== localId).length;
    const precheck = precheckFile({
      name: item.name,
      size: item.size,
      currentCount,
      currentBytes,
    });
    if (precheck) {
      patchItem(localId, { state: "failed", error: precheck, canRetry: false, progress: 0 });
      return;
    }

    patchItem(localId, { state: "uploading", progress: 0, error: undefined, saving: false });
    let fileId = item.fileId;
    try {
      if (fileId) {
        await api.deleteFile(fileId);
        fileId = undefined;
      }
      const created = await api.createFile(item.name.normalize("NFC"), item.size);
      fileId = created.fileId;
      patchItem(localId, { fileId });
      let lastProgress = 0;
      const upload = ports.uploader.upload({
        url: created.uploadUrl,
        method: "PUT",
        file: heldFile.file,
        headers: { "Content-Type": "application/octet-stream" },
        withCredentials: true,
        onProgress(sent, total) {
          const now = ports.now();
          if (now - lastProgress < 200 && sent < total) {
            return;
          }
          lastProgress = now;
          patchItem(localId, { progress: total > 0 ? sent / total : 0, saving: sent >= total });
        },
      });
      const result = await upload.done;
      if (result.status < 200 || result.status >= 300) {
        const payload = result.json && typeof result.json === "object" ? (result.json as { error_code?: string }) : null;
        throw { service: "transfer", code: payload?.error_code || "unknown", status: result.status };
      }
      patchItem(localId, { state: "ready", progress: 1, saving: false, canRetry: false, error: undefined });
    } catch (error) {
      if (fileId) {
        await api.deleteFile(fileId).catch(() => undefined);
        patchItem(localId, { fileId: undefined });
      }
      const code = isApiError(error) ? error.code : "network";
      const retryable = code === "network" || code === "timeout" || (isApiError(error) && error.status >= 500);
      if (retryable && heldFile.attempts < 2 && ports.platform.isOnline()) {
        heldFile.attempts += 1;
        const wait = heldFile.attempts === 1 ? 1000 : 4000;
        patchItem(localId, { state: "queued", progress: 0, saving: false });
        await new Promise((resolve) => setTimeout(resolve, wait));
        return;
      }
      const finalCode = retryable ? "upload_interrupted" : code;
      const canRetry = retryable || code === "store_failed" || code === "state_conflict" || code === "size_mismatch" || code === "upload_not_available";
      patchItem(localId, { state: "failed", error: finalCode, canRetry, progress: 0, saving: false });
      if (code === "session_required" || code === "not_paired") {
        store.setState({ connection: { phase: "ended", reason: "closed_by_kindle" } });
      }
    }
  }

  ports.platform.onVisibilityChange((nextVisible) => {
    visible = nextVisible;
    if (visible) {
      void refreshStatus();
      for (const item of store.getState().items) {
        if (item.state === "failed" && item.error === "upload_interrupted" && held.has(item.localId)) {
          patchItem(item.localId, { state: "queued", error: undefined });
        }
      }
      void pump();
    } else if (pollTimer) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }
  });

  return {
    store,
    async start() {
      const version = await ports.kv.get(VERSION_KEY);
      if (version && version !== KV_VERSION) {
        await ports.kv.remove(NAME_KEY);
        await ports.kv.remove(TRANSFER_KEY);
      }
      const savedName = await ports.kv.get(NAME_KEY);
      if (savedName) {
        store.setState({ senderName: savedName });
      }
      const saved = await ports.kv.get(TRANSFER_KEY);
      if (saved) {
        try {
          closedByMe = Boolean(JSON.parse(saved).closedByMe);
        } catch {
          closedByMe = false;
        }
      }
      await refreshStatus();
      if (store.getState().connection.phase === "paired") {
        await restoreFiles();
      } else if (
        closedByMe &&
        (store.getState().connection.phase === "unpaired" || store.getState().connection.phase === "loading")
      ) {
        store.setState({ connection: { phase: "ended", reason: "closed_by_me" } });
      }
    },
    setSenderName(name: string) {
      const senderName = name.trim().slice(0, 80) || ports.platform.defaultSenderName();
      store.setState({ senderName });
      void ports.kv.set(NAME_KEY, senderName);
    },
    async submitCode(code: string) {
      try {
        const result = await api.pair(code, store.getState().senderName);
        store.setState({
          clockOffsetMs: result.serverTime - ports.now(),
          connection: {
            phase: "pending",
            pendingExpiresAt: result.pendingExpiresAt ?? serverNow() + 5 * 60 * 1000,
          },
          notice: null,
        });
        closedByMe = false;
        await persistMeta();
        schedulePoll();
      } catch (error) {
        const codeName = isApiError(error) ? error.code : "network";
        store.setState({
          connection: {
            phase: "unpaired",
            error: codeName,
            lockedUntil: codeName === "pair_rate_limited" ? serverNow() + 5 * 60 * 1000 : undefined,
          },
        });
      }
    },
    async cancelPair() {
      await api.cancelPair().catch(() => undefined);
      store.setState({ connection: { phase: "unpaired" }, items: [] });
      schedulePoll();
    },
    async addFiles(files: PickedFile[]) {
      const items = [...store.getState().items];
      for (const file of files) {
        const localId = `local-${ports.now()}-${Math.random().toString(16).slice(2)}`;
        const name = file.name.normalize("NFC");
        held.set(localId, { localId, file: { ...file, name }, attempts: 0 });
        items.push({
          localId,
          name,
          size: file.size,
          ext: fileExtension(name),
          state: "queued",
          progress: 0,
          canRetry: false,
          oldKindleCannotDownload: oldKindleCannotDownload(name),
        });
      }
      store.setState({ items });
      await pump();
    },
    async retry(localId: string) {
      const heldFile = held.get(localId);
      if (!heldFile) {
        return;
      }
      heldFile.attempts = 0;
      patchItem(localId, { state: "queued", error: undefined, canRetry: false, progress: 0 });
      await pump();
    },
    async remove(localId: string) {
      const item = store.getState().items.find((entry) => entry.localId === localId);
      held.delete(localId);
      if (item?.fileId) {
        await api.deleteFile(item.fileId).catch(() => undefined);
      }
      store.setState({ items: store.getState().items.filter((entry) => entry.localId !== localId) });
    },
    async disconnect() {
      await api.closeSession();
      closedByMe = true;
      held.clear();
      store.setState({ connection: { phase: "ended", reason: "closed_by_me" }, items: [] });
      await persistMeta();
      schedulePoll();
    },
    reconnect() {
      closedByMe = false;
      store.setState({ connection: { phase: "unpaired" }, items: [], notice: null });
      void persistMeta();
    },
    serverNow,
    uploading() {
      return store.getState().items.some((item) => item.state === "uploading" || item.state === "queued");
    },
  };
}

export type TransferController = ReturnType<typeof createTransferController>;
