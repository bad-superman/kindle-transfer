import type { FilePicker, PickedFile } from "@core/ports";

export const picker: FilePicker = {
  pick(opts) {
    return new Promise((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.multiple = opts.multiple;
      input.addEventListener("change", () => {
        const files = [...(input.files ?? [])].map(
          (file): PickedFile => ({ name: file.name, size: file.size, handle: file }),
        );
        resolve(files);
      });
      input.click();
    });
  },
};
