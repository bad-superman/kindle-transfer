import { serve } from "@hono/node-server";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { loadConfig } from "./config.js";
import { openDatabase } from "./db.js";
import { createApp, measureDisk } from "./http/app.js";
import { RateLimiter } from "./http/ratelimit.js";
import { Cleaner } from "./jobs/cleaner.js";
import { recoverJobs, Scheduler } from "./jobs/scheduler.js";
import { JobStore, migrate } from "./jobs/store.js";
import { log } from "./log.js";

const config = loadConfig();
await mkdir(join(config.dataDir, "work"), { recursive: true, mode: 0o700 });
await mkdir(join(config.dataDir, "out"), { recursive: true, mode: 0o700 });

const { db, driver } = openDatabase(join(config.dataDir, "jobs.db"));
migrate(db);
const store = new JobStore(db);
await recoverJobs(config, store);

const scheduler = new Scheduler(config, store);
const cleaner = new Cleaner(config, store);
scheduler.start();
cleaner.start();

const app = createApp({
  config,
  store,
  scheduler,
  cleaner,
  limiter: new RateLimiter(),
  diskBytes: () => measureDisk(config.dataDir),
});

serve({ fetch: app.fetch, hostname: config.listenHost, port: config.listenPort }, (info) => {
  log("info", "listening", {
    host: info.address,
    port: info.port,
    driver,
    sandbox: config.sandbox,
    converter: config.converter,
  });
});
