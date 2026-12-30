import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { ORIGIN, approve, cookieFrom, createReceiver, pairSender, uploadBook } from "./helpers";

describe("download", () => {
  it("lists the book on the receiver page and serves it as an attachment", async () => {
    const receiver = await createReceiver();
    const paired = await pairSender(receiver.code);
    const senderCookie = cookieFrom(paired, "sender_cap");
    await approve(receiver.cookie);
    const uploaded = await uploadBook(senderCookie, "kindle-book.mobi", "HELLO-KINDLE");

    const page = await exports.default.fetch(`${ORIGIN}/receiver`, {
      headers: { Cookie: receiver.cookie },
    });
    const html = await page.text();
    expect(html).toContain("kindle-book.mobi");
    expect(html).toContain(`/receiver/download/${uploaded.fileId}`);
    expect(html).toContain('http-equiv="refresh"');
    expect(html).toContain('href="/receiver"');
    expect(html).not.toContain("<script");

    const download = await exports.default.fetch(`${ORIGIN}/receiver/download/${uploaded.fileId}`, {
      headers: { Cookie: receiver.cookie },
    });
    expect(download.status).toBe(200);
    expect(download.headers.get("Content-Type")).toBe("application/octet-stream");
    expect(download.headers.get("Content-Disposition")).toBe(
      `attachment; filename="kindle-book.mobi"; filename*=UTF-8''kindle-book.mobi`,
    );
    expect(download.headers.get("Cache-Control")).toBe("private, no-store");
    expect(download.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(await download.text()).toBe("HELLO-KINDLE");

    const again = await exports.default.fetch(`${ORIGIN}/receiver/download/${uploaded.fileId}`, {
      headers: { Cookie: receiver.cookie },
    });
    expect(again.status).toBe(200);
    expect(await again.text()).toBe("HELLO-KINDLE");
  });

  it("keeps the Chinese filename in filename* and an ASCII fallback", async () => {
    const receiver = await createReceiver();
    const paired = await pairSender(receiver.code);
    const senderCookie = cookieFrom(paired, "sender_cap");
    await approve(receiver.cookie);
    const original = "物联网开发实战 (郭朝斌).epub";
    const uploaded = await uploadBook(senderCookie, original, "EPUB-BYTES");

    const download = await exports.default.fetch(`${ORIGIN}/receiver/download/${uploaded.fileId}`, {
      headers: { Cookie: receiver.cookie },
    });
    const disposition = download.headers.get("Content-Disposition") ?? "";
    expect(disposition).toContain('filename="book.epub"');
    expect(disposition).toContain("filename*=UTF-8''");
    expect(disposition).toContain(encodeURIComponent("物联网开发实战"));
    expect(decodeURIComponent(disposition.split("filename*=UTF-8''")[1] ?? "")).toBe(original);
    expect(disposition).not.toMatch(/[\r\n]/);
  });
});
