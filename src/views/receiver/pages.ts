import { SESSION_EXPIRED, SESSION_PAIRED, SESSION_PENDING, SESSION_WAITING } from "../../constants";
import type { FileRow, PairingRequestRow, SessionRow } from "../../repositories/types";
import { escapeHtml, fileExtension } from "../../security/filenames";

export function renderReceiverPage(input: {
  session: SessionRow | null;
  pairingCode: string | null;
  pending: PairingRequestRow | null;
  files: FileRow[];
  notice?: string;
}): string {
  const refresh =
    input.session &&
    (input.session.status === SESSION_WAITING ||
      input.session.status === SESSION_PENDING ||
      input.session.status === SESSION_PAIRED)
      ? '<meta http-equiv="refresh" content="15">'
      : "";

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
${refresh}
<title>Kindle Receiver</title>
<link rel="stylesheet" href="/receiver.css">
</head>
<body>
<div class="page">
<h1>Kindle Receiver</h1>
<p class="lead">Open this page on the Kindle. Create a session, then approve the sender.</p>
${input.notice ? `<p class="notice">${escapeHtml(input.notice)}</p>` : ""}
${renderBody(input)}
</div>
</body>
</html>`;
}

function renderBody(input: {
  session: SessionRow | null;
  pairingCode: string | null;
  pending: PairingRequestRow | null;
  files: FileRow[];
}): string {
  if (!input.session || input.session.status === SESSION_EXPIRED || input.session.status === "CLOSED") {
    return `<form method="post" action="/receiver/create">
<p>No active receive session.</p>
<p><input class="button" type="submit" value="Create receive session"></p>
</form>`;
  }

  if (input.session.status === SESSION_WAITING) {
    return `<div class="panel">
<p>Enter this pairing code on the sender:</p>
<p class="code">${escapeHtml(input.pairingCode ?? "")}</p>
<p>The code expires in 10 minutes. This page refreshes every 15 seconds.</p>
<p><a href="/receiver">Refresh</a></p>
</div>
${closeForm()}`;
  }

  if (input.session.status === SESSION_PENDING) {
    const sender = escapeHtml(input.pending?.sender_name || "Sender");
    return `<div class="panel">
<p>Connection request from <strong>${sender}</strong>.</p>
<p>Approve only if you started this transfer.</p>
<form method="post" action="/receiver/approve">
<p><input class="button" type="submit" value="Approve"></p>
</form>
<form method="post" action="/receiver/reject">
<p><input class="button secondary" type="submit" value="Reject"></p>
</form>
<p><a href="/receiver">Refresh</a></p>
</div>
${closeForm()}`;
  }

  if (input.session.status === SESSION_PAIRED) {
    const items =
      input.files.length === 0
        ? "<p>No books yet. This page refreshes every 15 seconds after the sender uploads.</p>"
        : `<ul class="files">${input.files
            .map((file) => {
              const epubNote =
                fileExtension(file.filename) === ".epub"
                  ? " (older Kindles may not open EPUB)"
                  : "";
              return `<li><a href="/receiver/download/${escapeHtml(file.id)}">${escapeHtml(file.filename)}</a> ${formatSize(file.file_size)}${epubNote}</li>`;
            })
            .join("")}</ul>`;
    return `<div class="panel">
<p>Paired. Download a book with a normal link.</p>
<p>This page refreshes every 15 seconds.</p>
${items}
<p><a href="/receiver">Refresh</a></p>
</div>
${closeForm()}`;
  }

  return `<p>This session is no longer active.</p>
<form method="post" action="/receiver/create">
<p><input class="button" type="submit" value="Create receive session"></p>
</form>`;
}

function closeForm(): string {
  return `<form method="post" action="/receiver/close">
<p><input class="button secondary" type="submit" value="Close session"></p>
</form>`;
}

function formatSize(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function renderReceiverError(message: string): string {
  return renderReceiverPage({
    session: null,
    pairingCode: null,
    pending: null,
    files: [],
    notice: message,
  });
}
