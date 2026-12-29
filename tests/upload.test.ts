import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { ORIGIN, approve, cookieFrom, createReceiver, pairSender, uploadBook } from "./helpers";

describe("upload", () => {
  it("stores a book only after pairing approval", async () => {
    const receiver = await createReceiver();
    const paired = await pairSender(receiver.code);
    const senderCookie = cookieFrom(paired, "sender_cap");
    await approve(receiver.cookie);

    const uploaded = await uploadBook(senderCookie, "story.mobi", "MOBI-BYTES");
    const listed = await exports.default.fetch(`${ORIGIN}/api/files`, {
      headers: { Cookie: senderCookie },
    });
    expect(listed.status).toBe(200);
    const payload = (await listed.json()) as { files: Array<{ id: string; filename: string; status: string }> };
    expect(payload.files).toEqual([
      expect.objectContaining({ id: uploaded.fileId, filename: "story.mobi", status: "READY" }),
    ]);
  });

  it("keeps a Chinese filename with an underscore", async () => {
    const receiver = await createReceiver();
    const paired = await pairSender(receiver.code);
    const senderCookie = cookieFrom(paired, "sender_cap");
    await approve(receiver.cookie);

    const original = "一本书读懂财报_肖星.epub";
    const uploaded = await uploadBook(senderCookie, original, "EPUB-BYTES");
    const listed = await exports.default.fetch(`${ORIGIN}/api/files`, {
      headers: { Cookie: senderCookie },
    });
    const payload = (await listed.json()) as { files: Array<{ id: string; filename: string; status: string }> };
    expect(payload.files).toEqual([
      expect.objectContaining({ id: uploaded.fileId, filename: original, status: "READY" }),
    ]);

    const page = await exports.default.fetch(`${ORIGIN}/receiver`, {
      headers: { Cookie: receiver.cookie },
    });
    expect(await page.text()).toContain(original);
  });

  it("strips path segments and header-breaking characters from filenames", async () => {
    const receiver = await createReceiver();
    const paired = await pairSender(receiver.code);
    const senderCookie = cookieFrom(paired, "sender_cap");
    await approve(receiver.cookie);

    const uploaded = await uploadBook(senderCookie, "..\\..\\财报_肖星.epub", "EPUB-BYTES");
    const listed = await exports.default.fetch(`${ORIGIN}/api/files`, {
      headers: { Cookie: senderCookie },
    });
    const payload = (await listed.json()) as { files: Array<{ filename: string }> };
    expect(payload.files[0]?.filename).toBe("财报_肖星.epub");

    const download = await exports.default.fetch(`${ORIGIN}/receiver/download/${uploaded.fileId}`, {
      headers: { Cookie: receiver.cookie },
    });
    const disposition = download.headers.get("Content-Disposition") ?? "";
    expect(disposition).toMatch(/^attachment; filename="[\x20-\x7E]+"; filename\*=UTF-8''[%A-Za-z0-9._~-]+$/);
    expect(decodeURIComponent(disposition.split("filename*=UTF-8''")[1] ?? "")).toBe("财报_肖星.epub");
    expect(disposition).not.toMatch(/[\r\n]/);
  });

  it("rejects disallowed extensions", async () => {
    const receiver = await createReceiver();
    const paired = await pairSender(receiver.code);
    const senderCookie = cookieFrom(paired, "sender_cap");
    await approve(receiver.cookie);

    const created = await exports.default.fetch(`${ORIGIN}/api/files`, {
      method: "POST",
      headers: {
        Origin: ORIGIN,
        Cookie: senderCookie,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ filename: "payload.exe", file_size: 4, mime_type: "application/octet-stream" }),
    });
    expect(created.status).toBe(400);
  });
});
