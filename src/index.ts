import app from "./app";
import { cleanupExpired } from "./services/cleanup";
import { CloudTransferProvider } from "./storage/cloud-transfer-provider";

export default {
  fetch: app.fetch,
  async scheduled(_controller, env, ctx) {
    ctx.waitUntil(cleanupExpired(env, new CloudTransferProvider(env.BOOKS)));
  },
} satisfies ExportedHandler<Env>;
