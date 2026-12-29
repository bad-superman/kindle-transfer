import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { ORIGIN, approve, cookieFrom, createReceiver, pairSender, uploadBook } from "./helpers";

describe("auth isolation", () => {
  it("lets only the paired receiver download a book", async () => {
    const receiverA = await createReceiver();
    const pairA = await pairSender(receiverA.code, "Sender A");
    const senderA = cookieFrom(pairA, "sender_cap");
    await approve(receiverA.cookie);
    const uploaded = await uploadBook(senderA, "alpha.mobi", "BOOK-A-CONTENT");

    const receiverB = await createReceiver();
    const pairB = await pairSender(receiverB.code, "Sender B");
    const senderB = cookieFrom(pairB, "sender_cap");
    await approve(receiverB.cookie);

    const ownDownload = await exports.default.fetch(`${ORIGIN}/receiver/download/${uploaded.fileId}`, {
      headers: { Cookie: receiverA.cookie },
    });
    expect(ownDownload.status).toBe(200);
    expect(await ownDownload.text()).toBe("BOOK-A-CONTENT");

    const otherDownload = await exports.default.fetch(`${ORIGIN}/receiver/download/${uploaded.fileId}`, {
      headers: { Cookie: receiverB.cookie },
    });
    expect(otherDownload.status).toBe(404);

    const senderDownload = await exports.default.fetch(`${ORIGIN}/receiver/download/${uploaded.fileId}`, {
      headers: { Cookie: senderA },
    });
    expect(senderDownload.status).toBe(404);

    const otherUpload = await exports.default.fetch(`${ORIGIN}/api/files`, {
      method: "POST",
      headers: {
        Origin: ORIGIN,
        Cookie: receiverA.cookie,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ filename: "nope.mobi", file_size: 4, mime_type: "application/octet-stream" }),
    });
    expect(otherUpload.status).toBe(401);

    const foreignDelete = await exports.default.fetch(`${ORIGIN}/api/files/${uploaded.fileId}`, {
      method: "DELETE",
      headers: { Origin: ORIGIN, Cookie: senderB },
    });
    expect(foreignDelete.status).toBe(404);
  });
});
