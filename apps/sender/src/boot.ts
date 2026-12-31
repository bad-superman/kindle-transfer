import { createTransferController } from "@core/transfer/controller";
import { http } from "./adapters/http.h5";
import { kv } from "./adapters/kv.h5";
import { picker } from "./adapters/picker.h5";
import { platform } from "./adapters/platform.h5";
import { saver } from "./adapters/saver.h5";
import { uploader } from "./adapters/uploader.h5";

export const transfer = createTransferController({
  http,
  picker,
  uploader,
  kv,
  saver,
  platform,
  now: () => Date.now(),
});
