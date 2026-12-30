const pairForm = document.getElementById("pair-form");
const pairStatus = document.getElementById("pair-status");
const uploadCard = document.getElementById("upload-card");
const uploadForm = document.getElementById("upload-form");
const uploadButton = document.getElementById("upload-button");
const uploadHint = document.getElementById("upload-hint");
const fileChosen = document.getElementById("file-chosen");
const fileInput = document.getElementById("files");
const fileList = document.getElementById("file-list");
const closeButton = document.getElementById("close-session");
const senderName = document.getElementById("sender-name");

let pollTimer = 0;
let paired = false;
let awaitingApproval = false;

guessSenderName();
refreshStatus();
updateUploadControls();

pairForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const code = document.getElementById("code").value.trim();
  pairStatus.textContent = "Requesting connection...";
  const response = await fetch("/api/pair", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ code, sender_name: senderName.value.trim() || "Browser" }),
  });
  const payload = await response.json();
  if (!response.ok) {
    pairStatus.textContent = payload.error || "Pairing failed.";
    return;
  }
  awaitingApproval = true;
  pairStatus.textContent = "Waiting for the Kindle to approve. This page will update by itself.";
  startPolling();
});

fileInput.addEventListener("change", () => {
  updateUploadControls();
});

uploadForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const files = Array.from(fileInput.files || []);
  if (!paired) {
    uploadHint.textContent = "Wait until the Kindle approves this connection.";
    updateUploadControls();
    return;
  }
  if (files.length === 0) {
    uploadHint.textContent = "Choose a book first. Upload stays disabled until a file is selected.";
    updateUploadControls();
    return;
  }
  uploadButton.disabled = true;
  try {
    for (const file of files) {
      pairStatus.textContent = `Uploading ${file.name}...`;
      await uploadOne(file);
    }
    fileInput.value = "";
    pairStatus.textContent = "Upload complete. The Kindle page will refresh and show the book.";
    await refreshFiles();
  } catch (error) {
    pairStatus.textContent = error instanceof Error ? error.message : "Upload failed.";
  } finally {
    updateUploadControls();
  }
});

closeButton.addEventListener("click", async () => {
  await fetch("/api/session/close", {
    method: "POST",
    credentials: "same-origin",
  });
  stopPolling();
  paired = false;
  awaitingApproval = false;
  fileList.innerHTML = "";
  pairStatus.textContent = "Session closed.";
  updateUploadControls();
});

async function uploadOne(file) {
  const created = await fetch("/api/files", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({
      filename: file.name,
      file_size: file.size,
      mime_type: file.type || "application/octet-stream",
    }),
  });
  const payload = await created.json();
  if (!created.ok) {
    throw new Error(payload.error || "Could not create the file.");
  }
  const uploaded = await fetch(payload.upload_url, {
    method: "PUT",
    credentials: "same-origin",
    headers: { "Content-Type": "application/octet-stream" },
    body: file,
  });
  if (!uploaded.ok) {
    const errorPayload = await uploaded.json().catch(() => ({ error: "Upload failed." }));
    throw new Error(errorPayload.error || "Upload failed.");
  }
}

async function refreshStatus() {
  const response = await fetch("/api/pair/status", { credentials: "same-origin" });
  if (!response.ok) {
    paired = false;
    updateUploadControls();
    return;
  }
  const payload = await response.json();
  if (payload.status === "PAIRED") {
    paired = true;
    awaitingApproval = false;
    pairStatus.textContent = "Paired. You can upload books.";
    stopPolling();
    updateUploadControls();
    await refreshFiles();
    return;
  }
  if (payload.status === "PENDING") {
    paired = false;
    awaitingApproval = true;
    pairStatus.textContent = "Waiting for the Kindle to approve. This page will update by itself.";
    startPolling();
    updateUploadControls();
    return;
  }
  paired = false;
  if (awaitingApproval) {
    awaitingApproval = false;
    stopPolling();
    if (payload.status === "EXPIRED" || payload.status === "CLOSED") {
      pairStatus.textContent = "This connection expired. Enter a new pairing code.";
    } else {
      pairStatus.textContent = "The Kindle rejected the connection or it expired. Enter a new pairing code.";
    }
  }
  updateUploadControls();
}

async function refreshFiles() {
  const response = await fetch("/api/files", { credentials: "same-origin" });
  if (!response.ok) {
    return;
  }
  const payload = await response.json();
  fileList.innerHTML = "";
  for (const file of payload.files || []) {
    const item = document.createElement("li");
    const label = document.createElement("span");
    label.textContent = `${file.filename} (${file.status})`;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "secondary";
    remove.textContent = "Delete";
    remove.addEventListener("click", async () => {
      await fetch(`/api/files/${file.id}`, { method: "DELETE", credentials: "same-origin" });
      await refreshFiles();
    });
    item.append(label, remove);
    fileList.append(item);
  }
}

function startPolling() {
  if (pollTimer) {
    return;
  }
  pollTimer = window.setInterval(() => {
    refreshStatus().catch(() => undefined);
  }, 2000);
}

function stopPolling() {
  if (pollTimer) {
    window.clearInterval(pollTimer);
    pollTimer = 0;
  }
}

function updateUploadControls() {
  const hasFiles = Boolean(fileInput.files && fileInput.files.length > 0);
  uploadCard.classList.toggle("muted", !paired);
  uploadButton.disabled = !paired || !hasFiles;
  if (!hasFiles) {
    fileChosen.textContent = "No file chosen";
  } else if (fileInput.files.length === 1) {
    fileChosen.textContent = fileInput.files[0].name;
  } else {
    fileChosen.textContent = `${fileInput.files.length} files chosen`;
  }
  if (!paired) {
    uploadHint.textContent = "Approve the connection on the Kindle first.";
    return;
  }
  if (!hasFiles) {
    uploadHint.textContent = "Choose a book first. Upload stays disabled until a file is selected.";
    return;
  }
  uploadHint.textContent = `${fileInput.files.length} file${fileInput.files.length === 1 ? "" : "s"} selected.`;
}

function guessSenderName() {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) senderName.value = "iPhone Safari";
  else if (/iPad/.test(ua)) senderName.value = "iPad Safari";
  else if (/Android/.test(ua)) senderName.value = "Android Browser";
  else senderName.value = "Desktop Browser";
}
