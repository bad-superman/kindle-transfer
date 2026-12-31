import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { ORIGIN, approve, cookieFrom, createReceiver, pairSender } from "./helpers";

describe("pairing", () => {
  it("creates an 8-digit code and stays pending until the Kindle approves", async () => {
    const receiver = await createReceiver();
    expect(receiver.code).toMatch(/^\d{8}$/);

    const paired = await pairSender(receiver.code, "Desk Browser");
    expect(paired.status).toBe(200);
    const senderCookie = cookieFrom(paired, "sender_cap");
    expect(await paired.json()).toEqual(expect.objectContaining({ status: "PENDING" }));

    const pendingPage = await exports.default.fetch(`${ORIGIN}/receiver`, {
      headers: { Cookie: receiver.cookie },
    });
    const pendingHtml = await pendingPage.text();
    expect(pendingHtml).toContain("Desk Browser");
    expect(pendingHtml).toContain("/receiver/approve");
    expect(pendingHtml).not.toContain("<script");

    const statusBefore = await exports.default.fetch(`${ORIGIN}/api/pair/status`, {
      headers: { Cookie: senderCookie },
    });
    expect(await statusBefore.json()).toEqual(expect.objectContaining({ status: "PENDING" }));

    const blockedUpload = await exports.default.fetch(`${ORIGIN}/api/files`, {
      method: "POST",
      headers: {
        Origin: ORIGIN,
        Cookie: senderCookie,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ filename: "book.mobi", file_size: 12, mime_type: "application/octet-stream" }),
    });
    expect(blockedUpload.status).toBe(403);

    const approved = await approve(receiver.cookie);
    expect(approved.status).toBe(303);

    const statusAfter = await exports.default.fetch(`${ORIGIN}/api/pair/status`, {
      headers: { Cookie: senderCookie },
    });
    expect(await statusAfter.json()).toEqual(expect.objectContaining({ status: "PAIRED" }));
  });

  it("rejects a cross-origin pairing request", async () => {
    const receiver = await createReceiver();
    const response = await exports.default.fetch(`${ORIGIN}/api/pair`, {
      method: "POST",
      headers: {
        Origin: "https://evil.example",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ code: receiver.code, sender_name: "Evil" }),
    });
    expect(response.status).toBe(403);
  });

  it("accepts a Kindle-style form post that omits Origin", async () => {
    const created = await exports.default.fetch(`${ORIGIN}/receiver/create`, {
      method: "POST",
      redirect: "manual",
    });
    expect(created.status).toBe(303);
    expect(created.headers.get("Set-Cookie") ?? "").toContain("receiver_cap=");
  });

  it("rejects a pairing code after it has been used", async () => {
    const receiver = await createReceiver();
    const first = await pairSender(receiver.code);
    expect(first.status).toBe(200);
    const second = await pairSender(receiver.code, "Other Sender");
    expect(second.status).toBe(404);
  });
});
