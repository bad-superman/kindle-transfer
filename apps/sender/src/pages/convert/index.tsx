import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Text, View } from "@tarojs/components";
import { convertErrorText } from "@core/copy/errors";
import { CONVERT_INPUTS } from "@core/convert/rules";
import { formatClock, formatMegabytes } from "@core/copy/format";
import { t } from "@core/copy/zh-CN";
import { kv } from "../../adapters/kv.h5";
import { picker } from "../../adapters/picker.h5";
import { saver } from "../../adapters/saver.h5";
import { ConvertApi } from "../../convert-api";
import { Icon } from "../../icons";
import { Banner, Shell } from "../../ui";

const TARGETS = [
  { id: "mobi", name: "MOBI", desc: "老款 Kindle 通用" },
  { id: "azw3", name: "AZW3", desc: "排版更好，需要较新的 Kindle" },
  { id: "epub", name: "EPUB", desc: "其他阅读器、手机上看" },
] as const;

type Target = (typeof TARGETS)[number]["id"];
type JobStage = "upload" | "queue" | "convert" | "done" | "failed";

interface ConvertJob {
  id: string;
  token: string;
  name: string;
  size: number;
  target: Target;
  stage: JobStage;
  position: number;
  pct: number;
  error?: string;
  errorCode?: string;
  outName?: string;
  outSize?: number;
  keepUntil?: number;
  downloadUrl?: string;
  downloaded: boolean;
}

function extOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot + 1).toLowerCase() : "";
}

function FileIcon(props: { name: string }) {
  const ext = extOf(props.name);
  return (
    <View className={`fi ${ext}`}>
      <Text>{ext.toUpperCase()}</Text>
    </View>
  );
}

export default function ConvertPage() {
  const api = useMemo(() => new ConvertApi(CONVERT_API_BASE), []);
  const blobs = useRef(new Map<string, Blob>());
  const [service, setService] = useState<"unknown" | "ok" | "down">("unknown");
  const [queue, setQueue] = useState(0);
  const [file, setFile] = useState<{ name: string; size: number; blob: Blob } | null>(null);
  const [target, setTarget] = useState<Target>("mobi");
  const [jobs, setJobs] = useState<ConvertJob[]>([]);
  const [busy, setBusy] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  async function refreshHealth() {
    try {
      const health = await api.health();
      setService(health.ok && health.accepting ? "ok" : "down");
      setQueue(health.queue_length);
    } catch {
      setService("down");
    }
  }

  useEffect(() => {
    void refreshHealth();
    void kv.get("kt.convert.jobs").then((raw) => {
      if (!raw) return;
      try {
        setJobs((JSON.parse(raw) as ConvertJob[]).map((job) => ({ ...job, pct: job.pct ?? 0, position: job.position ?? 0 })));
      } catch {
        setJobs([]);
      }
    });
    const timer = setInterval(() => void refreshHealth(), 30000);
    return () => clearInterval(timer);
  }, [api]);

  async function saveJobs(next: ConvertJob[]) {
    setJobs(next);
    await kv.set("kt.convert.jobs", JSON.stringify(next));
  }

  function showToast(text: string) {
    setToast(text);
    setTimeout(() => setToast(null), 2200);
  }

  async function pick() {
    const picked = await picker.pick({ multiple: false, extensions: [...CONVERT_INPUTS] });
    const first = picked[0];
    if (!first) return;
    const ext = extOf(first.name);
    setFile({ name: first.name, size: first.size, blob: first.handle as Blob });
    setTarget(ext === "mobi" ? "epub" : "mobi");
  }

  async function runJob(source: { name: string; size: number; blob: Blob }, nextTarget: Target, existing: ConvertJob[]) {
    const local: ConvertJob = {
      id: `local-${Date.now()}`,
      token: "",
      name: source.name,
      size: source.size,
      target: nextTarget,
      stage: "upload",
      position: 0,
      pct: 0,
      downloaded: false,
    };
    blobs.current.set(local.id, source.blob);
    let next = [local, ...existing];
    await saveJobs(next);
    try {
      const created = await api.createJob(source.name, source.size, nextTarget);
      blobs.current.set(created.job_id, source.blob);
      blobs.current.delete(local.id);
      local.id = created.job_id;
      local.token = created.job_token;
      await api.upload(created.job_id, created.job_token, source.blob, (pct) => {
        local.pct = pct;
        void saveJobs([local, ...existing]);
      });
      local.stage = "queue";
      next = [local, ...existing];
      await saveJobs(next);
      for (let i = 0; i < 90; i += 1) {
        const status = await api.status(created.job_id, created.job_token);
        if (status.status === "QUEUED") {
          local.stage = "queue";
          local.position = status.position ?? 0;
        }
        if (status.status === "CONVERTING") local.stage = "convert";
        if (status.status === "DONE") {
          const link = await api.downloadLink(created.job_id, created.job_token);
          local.stage = "done";
          local.outName = status.output?.filename ?? `book.${nextTarget}`;
          local.outSize = status.output?.size;
          local.keepUntil = Date.now() + 2 * 60 * 60 * 1000;
          local.downloadUrl = link.url;
          await saveJobs([local, ...existing]);
          setFile(null);
          return;
        }
        if (status.status === "FAILED" || status.status === "CANCELED") {
          local.stage = "failed";
          local.errorCode = status.error_code ?? "unknown";
          local.error = convertErrorText(local.errorCode);
          await saveJobs([local, ...existing]);
          return;
        }
        await saveJobs([local, ...existing]);
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
      local.stage = "failed";
      local.errorCode = "timeout";
      local.error = convertErrorText("timeout");
      await saveJobs([local, ...existing]);
    } catch (error) {
      local.stage = "failed";
      const code = error && typeof error === "object" && "code" in error ? String((error as { code: string }).code) : "network";
      local.errorCode = code;
      local.error = convertErrorText(code);
      if (code === "network") setService("down");
      await saveJobs([local, ...existing]);
    }
  }

  async function convert() {
    if (!file || busy) return;
    const ext = extOf(file.name);
    if (!CONVERT_INPUTS.includes(ext as (typeof CONVERT_INPUTS)[number]) || ext === target) return;
    setBusy(true);
    try {
      await runJob(file, target, jobs);
    } finally {
      setBusy(false);
    }
  }

  async function removeJob(id: string) {
    const job = jobs.find((item) => item.id === id);
    if (job?.token) {
      try {
        await api.cancel(job.id, job.token);
      } catch {
        // Keep the local record removable even if the server already dropped it.
      }
    }
    blobs.current.delete(id);
    await saveJobs(jobs.filter((item) => item.id !== id));
    setMenuId(null);
  }

  async function retryJob(id: string) {
    const job = jobs.find((item) => item.id === id);
    const blob = blobs.current.get(id);
    if (!job || !blob) {
      await pick();
      return;
    }
    setBusy(true);
    try {
      await saveJobs(jobs.filter((item) => item.id !== id));
      await runJob({ name: job.name, size: job.size, blob }, job.target, jobs.filter((item) => item.id !== id));
    } finally {
      setBusy(false);
    }
  }

  const tooBig = Boolean(file && file.size > 50 * 1024 * 1024);
  const sourceExt = file ? extOf(file.name) : "";
  const off = service === "down";
  const queuedAhead = jobs.reduce((max, job) => (job.stage === "queue" ? Math.max(max, job.position || 0) : max), 0);
  const shownQueue = Math.max(queue, queuedAhead);

  return (
    <Shell title={t("convertTitle")} tab="convert">
      <View className="svc">
        <View className={off ? "dot bad" : "dot ok"} />
        <Text>
          {off
            ? t("convertDown")
            : shownQueue
              ? t("convertQueue", { n: shownQueue })
              : t("convertIdle")}
        </Text>
      </View>
      {jobs.length === 0 ? (
        <View className="hero">
          <Text className="hero-title">{t("convertHero")}</Text>
          <Text className="hero-lead">{t("convertHeroLead")}</Text>
        </View>
      ) : (
        <View className="gap" />
      )}
      {off ? (
        <View>
          <Banner kind="bad" title={t("convertDownTitle")} link={t("retry")} onLink={() => void refreshHealth()}>
            {t("convertDownBody")}
          </Banner>
          {jobs.length ? null : <View className="gap" />}
        </View>
      ) : null}
      {jobs.length ? (
        <View>
          <View className="sect" style={off ? undefined : { marginTop: "6px" }}>
            <Text>{t("convertRecords")}</Text>
            <Text className="sect-note">{t("convertRecordsNote")}</Text>
          </View>
          <View className="list">
            {jobs.map((job) => (
              <View className={job.stage === "failed" ? "item bad" : "item"} key={job.id}>
                <FileIcon name={job.stage === "done" && job.outName ? job.outName : job.name} />
                <View className="im">
                  <Text className="iname">
                    {job.stage === "done" ? job.outName : job.name}
                    {job.stage !== "done" ? <Text className="em"> → {job.target.toUpperCase()}</Text> : null}
                  </Text>
                  {job.stage === "upload" ? <Text className="imeta">{formatMegabytes(job.size)} · {t("convertUploading", { pct: job.pct })}</Text> : null}
                  {job.stage === "queue" ? <Text className="imeta">{t("convertQueued", { n: job.position })}</Text> : null}
                  {job.stage === "convert" ? <View className="imeta"><View className="spin" /><Text>{t("convertRunning")}</Text></View> : null}
                  {job.stage === "done" ? (
                    <Text className={off ? "imeta" : "imeta ok"}>
                      {off
                        ? t("convertDoneOffline", { size: formatMegabytes(job.outSize ?? 0) })
                        : t("convertDoneMeta", { size: formatMegabytes(job.outSize ?? 0), time: job.keepUntil ? formatClock(job.keepUntil) : "" })}
                    </Text>
                  ) : null}
                  {job.stage === "failed" ? <Text className="imeta bad">{job.error}</Text> : null}
                  {job.stage === "upload" ? <View className="bar"><View className="bar-fill" style={{ width: `${job.pct}%` }} /></View> : null}
                  {job.stage === "done" && job.downloadUrl ? (
                    <View className="acts">
                      <Button
                        className="btn sm primary"
                        disabled={off ? true : undefined}
                        onClick={() => {
                          void saver.save({ url: job.downloadUrl!, filename: job.outName ?? "book.mobi" });
                          void saveJobs(jobs.map((item) => (item.id === job.id ? { ...item, downloaded: true } : item)));
                          showToast("开始下载");
                        }}
                      >
                        {job.downloaded ? t("convertDownloadAgain") : t("convertDownload")}
                      </Button>
                    </View>
                  ) : null}
                  {job.stage === "failed" ? (
                    <View className="acts">
                      {job.errorCode === "invalid_file" ? <Button className="btn sm primary" onClick={() => { void removeJob(job.id); void pick(); }}>{t("convertReselectFile")}</Button> : null}
                      {job.errorCode !== "drm_protected" && job.errorCode !== "invalid_file" ? <Button className="btn sm primary" onClick={() => void retryJob(job.id)}>{t("convertRetry")}</Button> : null}
                      <Button className="btn sm ghost" onClick={() => void removeJob(job.id)}>{t("convertDelete")}</Button>
                    </View>
                  ) : null}
                </View>
                {job.stage === "upload" || job.stage === "queue" || job.stage === "convert" ? (
                  <Button className="btn sm ghost" onClick={() => void removeJob(job.id)}>{t("convertCancel")}</Button>
                ) : null}
                {job.stage === "done" ? (
                  <View className="more" onClick={() => setMenuId(job.id)}><Icon name="dots" /></View>
                ) : null}
              </View>
            ))}
          </View>
          <View className="sect"><Text>{t("convertAgain")}</Text></View>
        </View>
      ) : null}
      {file ? (
        <View className="card picked">
          <FileIcon name={file.name} />
          <View className="im">
            <Text className="iname">{file.name}</Text>
            <Text className={tooBig ? "imeta bad" : "imeta"}>
              {formatMegabytes(file.size)}
              {tooBig ? ` · ${t("convertTooBig")}` : ""}
            </Text>
          </View>
          <Button className="btn sm ghost" onClick={() => void pick()}>{t("convertReselect")}</Button>
        </View>
      ) : (
        <View className="pick">
          <Text className="pick-title">{t("convertPickTitle")}</Text>
          <Text className="pick-lead">{t("convertPickLead")}</Text>
          <Button className="btn ghost" disabled={off ? true : undefined} onClick={() => void pick()}>
            <Icon name="plus" />
            {t("convertPickFile")}
          </Button>
        </View>
      )}
      <View className="sect"><Text>{t("convertTarget")}</Text></View>
      <View className="targets">
        {TARGETS.map((item) => {
          const same = sourceExt === item.id;
          return (
            <View
              key={item.id}
              className={`${target === item.id && !same ? "tg on" : "tg"}${same ? " off" : ""}`}
              onClick={() => {
                if (!same) setTarget(item.id);
              }}
            >
              <View className="r" />
              <View>
                <Text className="tg-name">{item.name}</Text>
                <Text className="tg-desc">{same ? t("convertSameFormat") : item.desc}</Text>
              </View>
              {item.id === "mobi" && !same ? <Text className="rec">{t("convertRecommend")}</Text> : null}
            </View>
          );
        })}
      </View>
      <View className="gap" />
      <Button
        key={!file || busy || service !== "ok" || tooBig ? "wait" : "ready"}
        className="btn primary"
        disabled={!file || busy || service !== "ok" || tooBig ? true : undefined}
        onClick={() => void convert()}
      >
        {t("convertStart")}
      </Button>
      <View className="gap" />
      <View className="note">
        <Icon name="lock" />
        <Text>{t("convertNote")}</Text>
      </View>

      {menuId ? (
        <View className="mask sheet-mask" onClick={() => setMenuId(null)}>
          <View className="sheet asheet" onClick={(event) => event.stopPropagation()}>
            <View className="ag">
              <Text className="sheet-title">{jobs.find((job) => job.id === menuId)?.outName ?? ""}</Text>
              <View className="sheet-btn dg" onClick={() => void removeJob(menuId)}>
                <Text>{t("convertDeleteResult")}</Text>
              </View>
            </View>
            <View className="ag">
              <View className="sheet-btn cancel" onClick={() => setMenuId(null)}><Text>{t("cancel")}</Text></View>
            </View>
          </View>
        </View>
      ) : null}
      {toast ? <View className="toast"><Text>{toast}</Text></View> : null}
    </Shell>
  );
}
