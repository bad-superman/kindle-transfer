import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { ORIGIN, approve, cookieFrom, createReceiver, pairSender, uploadBook } from "./helpers";

describe("sender API additions", () => {
  it("keeps the English error and adds a stable error_code", async () => {
    const response = await exports.default.fetch(`${ORIGIN}/api/pair`, {
      method: "POST",
      headers: { Origin: ORIGIN, "Content-Type": "application/json" },
      body: JSON.stringify({ code: "12", sender_name: "Phone" }),
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "Enter the 8-digit pairing code.",
      error_code: "code_format",
    });
  });

  it("returns expiry timestamps on pair and status", async () => {
    const receiver = await createReceiver();
    const paired = await pairSender(receiver.code, "Desk Browser");
    const body = (await paired.json()) as {
      status: string;
      server_time: string;
      session_expires_at: string;
      pending_expires_at: string;
    };
    expect(body.status).toBe("PENDING");
    expect(body.server_time).toMatch(/Z$/);
    expect(Date.parse(body.session_expires_at)).toBeGreaterThan(Date.parse(body.server_time));
    expect(Date.parse(body.pending_expires_at)).toBeGreaterThan(Date.parse(body.server_time));

    const senderCookie = cookieFrom(paired, "sender_cap");
    const pending = await exports.default.fetch(`${ORIGIN}/api/pair/status`, {
      headers: { Cookie: senderCookie },
    });
    const pendingBody = (await pending.json()) as { status: string; pending_expires_at: string | null };
    expect(pendingBody.status).toBe("PENDING");
    expect(pendingBody.pending_expires_at).toMatch(/Z$/);

    await approve(receiver.cookie);
    const pairedStatus = await exports.default.fetch(`${ORIGIN}/api/pair/status`, {
      headers: { Cookie: senderCookie },
    });
    expect(await pairedStatus.json()).toEqual(
      expect.objectContaining({ status: "PAIRED", pending_expires_at: null }),
    );
  });

  it("adds created_at and expires_at to the sender file list", async () => {
    const receiver = await createReceiver();
    const paired = await pairSender(receiver.code);
    const senderCookie = cookieFrom(paired, "sender_cap");
    await approve(receiver.cookie);
    await uploadBook(senderCookie, "story.mobi", "MOBI-BYTES");
    const listed = await exports.default.fetch(`${ORIGIN}/api/files`, {
      headers: { Cookie: senderCookie },
    });
    const payload = (await listed.json()) as {
      files: Array<{ created_at: string; expires_at: string; filename: string }>;
    };
    expect(payload.files[0]?.filename).toBe("story.mobi");
    expect(payload.files[0]?.created_at).toMatch(/Z$/);
    expect(payload.files[0]?.expires_at).toMatch(/Z$/);
  });

  it("cancels a pending pairing and gives the Kindle a new code", async () => {
    const receiver = await createReceiver();
    const paired = await pairSender(receiver.code, "Desk Browser");
    const senderCookie = cookieFrom(paired, "sender_cap");

    const canceled = await exports.default.fetch(`${ORIGIN}/api/pair/cancel`, {
      method: "POST",
      headers: { Origin: ORIGIN, Cookie: senderCookie, "Content-Type": "application/json" },
      body: "{}",
    });
    expect(canceled.status).toBe(200);
    expect(await canceled.json()).toEqual({ status: "NONE" });

    const status = await exports.default.fetch(`${ORIGIN}/api/pair/status`, {
      headers: { Cookie: senderCookie },
    });
    expect(await status.json()).toEqual(expect.objectContaining({ status: "NONE" }));

    const page = await exports.default.fetch(`${ORIGIN}/receiver`, {
      headers: { Cookie: receiver.cookie },
    });
    const html = await page.text();
    const nextCode = html.match(/class="code">(\d{8})</)?.[1];
    expect(nextCode).toMatch(/^\d{8}$/);
    expect(nextCode).not.toBe(receiver.code);
    expect(html).not.toContain("Desk Browser");
  });

  it("returns 409 when cancel is requested after the Kindle already approved", async () => {
    const receiver = await createReceiver();
    const paired = await pairSender(receiver.code);
    const senderCookie = cookieFrom(paired, "sender_cap");
    await approve(receiver.cookie);
    const canceled = await exports.default.fetch(`${ORIGIN}/api/pair/cancel`, {
      method: "POST",
      headers: { Origin: ORIGIN, Cookie: senderCookie, "Content-Type": "application/json" },
      body: "{}",
    });
    expect(canceled.status).toBe(409);
    expect(await canceled.json()).toEqual({
      error: "There is no pending connection request.",
      error_code: "not_pending",
    });
  });

  it("uses a long cache for hashed sender assets and no-store for the page", async () => {
    const page = await exports.default.fetch(`${ORIGIN}/send`);
    expect(page.headers.get("Cache-Control")).toBe("private, no-store");
    expect(page.headers.get("Content-Security-Policy") ?? "").toContain("manifest-src 'self'");
    expect(page.headers.get("Content-Security-Policy") ?? "").toContain("style-src 'self' 'unsafe-inline'");
    expect(page.headers.get("Content-Security-Policy") ?? "").toContain("font-src data:");
    expect(page.headers.get("Content-Security-Policy") ?? "").toContain("script-src 'self'");
    expect(page.headers.get("Content-Security-Policy") ?? "").not.toContain("unsafe-eval");
    expect(page.headers.get("Content-Security-Policy") ?? "").toContain("connect-src 'self' https://kindle-convert.amz-tools.xyz");

    const receiver = await exports.default.fetch(`${ORIGIN}/receiver`);
    expect(receiver.headers.get("Content-Security-Policy")).toBe(
      "default-src 'none'; style-src 'self'; form-action 'self'; base-uri 'none'",
    );

    const asset = await exports.default.fetch(`${ORIGIN}/send/assets/app.abcd1234.js`);
    if (asset.status !== 404) {
      expect(asset.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
    }

    const api = await exports.default.fetch(`${ORIGIN}/api/pair/status`);
    expect(api.headers.get("Cache-Control")).toBe("private, no-store");
  });
});
