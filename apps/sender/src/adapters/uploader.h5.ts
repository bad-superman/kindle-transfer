import type { Uploader } from "@core/ports";

export const uploader: Uploader = {
  upload(opts) {
    const xhr = new XMLHttpRequest();
    const done = new Promise<{ status: number; json: unknown }>((resolve, reject) => {
      xhr.open(opts.method, opts.url);
      xhr.withCredentials = Boolean(opts.withCredentials);
      for (const [key, value] of Object.entries(opts.headers ?? {})) {
        xhr.setRequestHeader(key, value);
      }
      xhr.upload.onprogress = (event) => {
        opts.onProgress(event.loaded, event.total || 0);
      };
      xhr.onload = () => {
        let json: unknown = null;
        try {
          json = xhr.responseText ? JSON.parse(xhr.responseText) : null;
        } catch {
          json = null;
        }
        resolve({ status: xhr.status, json });
      };
      xhr.onerror = () => reject({ service: "transfer", code: "network", status: 0 });
      xhr.onabort = () => reject({ service: "transfer", code: "network", status: 0 });
      xhr.send(opts.file.handle as Blob);
    });
    return {
      done,
      abort() {
        xhr.abort();
      },
    };
  },
};
