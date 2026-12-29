import { exports } from "cloudflare:workers";

export const ORIGIN = "https://kindle.test";

export function cookieFrom(response: Response, name: string): string {
  const cookies = response.headers.getSetCookie?.() ?? [];
  const header = cookies.find((value) => value.startsWith(`${name}=`)) ?? response.headers.get("Set-Cookie") ?? "";
  const match = header.match(new RegExp(`${name}=([^;]+)`));
  if (!match) {
    throw new Error(`Missing cookie ${name}`);
  }
  return `${name}=${match[1]}`;
}

export async function createReceiver(): Promise<{ cookie: string; code: string }> {
  const created = await exports.default.fetch(`${ORIGIN}/receiver/create`, {
    method: "POST",
    headers: { Origin: ORIGIN },
    redirect: "manual",
  });
  const cookie = cookieFrom(created, "receiver_cap");
  const page = await exports.default.fetch(`${ORIGIN}/receiver`, {
    headers: { Cookie: cookie },
  });
  const html = await page.text();
  const code = html.match(/class="code">(\d{8})</)?.[1];
  if (!code) {
    throw new Error(`Pairing code missing from receiver page: ${html}`);
  }
  return { cookie, code };
}

export async function pairSender(code: string, senderName = "Test Sender"): Promise<Response> {
  return exports.default.fetch(`${ORIGIN}/api/pair`, {
    method: "POST",
    headers: {
      Origin: ORIGIN,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ code, sender_name: senderName }),
  });
}

export async function approve(receiverCookie: string): Promise<Response> {
  return exports.default.fetch(`${ORIGIN}/receiver/approve`, {
    method: "POST",
    headers: { Origin: ORIGIN, Cookie: receiverCookie },
    redirect: "manual",
  });
}

export async function uploadBook(
  senderCookie: string,
  filename: string,
  contents: string,
): Promise<{ fileId: string }> {
  const bytes = new TextEncoder().encode(contents);
  const created = await exports.default.fetch(`${ORIGIN}/api/files`, {
    method: "POST",
    headers: {
      Origin: ORIGIN,
      Cookie: senderCookie,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      filename,
      file_size: bytes.byteLength,
      mime_type: "application/octet-stream",
    }),
  });
  if (!created.ok) {
    throw new Error(`create file failed: ${created.status} ${await created.text()}`);
  }
  const payload = (await created.json()) as { file_id: string; upload_url: string };
  const uploaded = await exports.default.fetch(`${ORIGIN}${payload.upload_url}`, {
    method: "PUT",
    headers: {
      Origin: ORIGIN,
      Cookie: senderCookie,
      "Content-Type": "application/octet-stream",
      "Content-Length": String(bytes.byteLength),
    },
    body: bytes,
  });
  if (!uploaded.ok) {
    throw new Error(`upload failed: ${uploaded.status} ${await uploaded.text()}`);
  }
  return { fileId: payload.file_id };
}
