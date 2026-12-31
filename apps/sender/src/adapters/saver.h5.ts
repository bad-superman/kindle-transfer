import type { FileSaver } from "@core/ports";

export const saver: FileSaver = {
  async save(opts) {
    location.assign(opts.url);
    return "started";
  },
};
