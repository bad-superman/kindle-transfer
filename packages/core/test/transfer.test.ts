import { describe, expect, it } from "vitest";
import { TRANSFER_ERROR_CODES, TRANSFER_ERROR_COPY } from "../src/copy/errors";
import { formatCountdown, formatRemaining } from "../src/copy/format";
import { connectionFromStatus } from "../src/transfer/connection";
import { oldKindleCannotDownload, precheckFile } from "../src/transfer/rules";
import { readFileSync } from "node:fs";
import { RECEIVER_BUTTONS } from "../src/copy/zh-CN";

describe("transfer rules", () => {
  it("warns for epub and pdf without blocking them", () => {
    expect(oldKindleCannotDownload("三体.epub")).toBe(true);
    expect(oldKindleCannotDownload("scan.pdf")).toBe(true);
    expect(oldKindleCannotDownload("活着.mobi")).toBe(false);
    expect(precheckFile({ name: "三体.epub", size: 12, currentCount: 0, currentBytes: 0 })).toBeNull();
  });

  it("rejects unsupported, empty, and oversized files before upload", () => {
    expect(precheckFile({ name: "notes.docx", size: 12, currentCount: 0, currentBytes: 0 })).toBe(
      "file_type_not_allowed",
    );
    expect(precheckFile({ name: "empty.mobi", size: 0, currentCount: 0, currentBytes: 0 })).toBe("file_empty");
    expect(
      precheckFile({ name: "big.mobi", size: 50 * 1024 * 1024 + 1, currentCount: 0, currentBytes: 0 }),
    ).toBe("file_too_large");
  });
});

describe("connection state", () => {
  it("treats an early return to NONE as a rejection", () => {
    const next = connectionFromStatus({
      status: "NONE",
      pendingExpiresAt: null,
      sessionExpiresAt: null,
      previous: { phase: "pending", pendingExpiresAt: 2_000 },
      now: 1_000,
    });
    expect(next).toEqual({ phase: "unpaired", notice: "rejected" });
  });

  it("treats a return to NONE at the deadline as a timeout", () => {
    const next = connectionFromStatus({
      status: "WAITING",
      pendingExpiresAt: null,
      sessionExpiresAt: null,
      previous: { phase: "pending", pendingExpiresAt: 2_000 },
      now: 2_000,
    });
    expect(next).toEqual({ phase: "unpaired", notice: "timeout" });
  });
});

describe("copy", () => {
  it("has Chinese text for every transfer error code", () => {
    for (const code of TRANSFER_ERROR_CODES) {
      expect(TRANSFER_ERROR_COPY[code]).toBeDefined();
    }
  });

  it("formats remaining time and the pending countdown", () => {
    expect(formatRemaining((23 * 60 + 52) * 60_000)).toBe("还剩 23 小时 52 分");
    expect(formatRemaining(52 * 60_000)).toBe("还剩 52 分钟");
    expect(formatCountdown(4 * 60_000 + 32_000)).toBe("4:32");
  });

  it("keeps the English receiver button names used on the Kindle page", () => {
    const page = readFileSync(new URL("../../../src/views/receiver/pages.ts", import.meta.url), "utf8");
    expect(page.length).toBeGreaterThan(0);
    expect(page).toContain(RECEIVER_BUTTONS.approve);
    expect(page).toContain(RECEIVER_BUTTONS.reject);
    expect(page).toContain(RECEIVER_BUTTONS.refresh);
    expect(page).toContain(RECEIVER_BUTTONS.create);
  });
});
