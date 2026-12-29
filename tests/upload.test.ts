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
