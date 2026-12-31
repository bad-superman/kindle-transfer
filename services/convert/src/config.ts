export interface ConvertConfig {
  listenHost: string;
  listenPort: number;
  publicBaseUrl: string;
  allowedOrigins: string[];
  clientIpSource: "cf-connecting-ip" | "remote-addr";
  ipHashSalt: string;
  dataDir: string;
  calibreBin: string;
  sandbox: "bwrap" | "none";
  converter: "calibre" | "mock";
  mockMode: "ok" | "fail" | "drm" | "hang" | "huge";
  accepting: boolean;
  maxSourceBytes: number;
  maxOutputBytes: number;
  convertTimeoutSeconds: number;
  maxQueue: number;
  jobsPerIpPerHour: number;
  activeJobsPerIp: number;
  requestsPerIpPerMinute: number;
  uploadBytesPerIpPerHour: number;
  maxDiskBytes: number;
  uploadTtlSeconds: number;
  resultTtlSeconds: number;
  jobRecordTtlSeconds: number;
  downloadLinkTtlSeconds: number;
  testMode: boolean;
}

function num(env: NodeJS.ProcessEnv, key: string, fallback: number): number {
  const raw = env[key];
  if (raw === undefined || raw === "") return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) throw new Error(`${key} must be a number`);
  return value;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): ConvertConfig {
  const testMode = env.KT_CONVERT_TEST === "1";
  const sandbox = (env.SANDBOX ?? (testMode ? "none" : "bwrap")) as "bwrap" | "none";
  const converter = (env.CONVERTER ?? (testMode ? "mock" : "calibre")) as "calibre" | "mock";
  const config: ConvertConfig = {
    listenHost: env.LISTEN_HOST ?? "127.0.0.1",
    listenPort: num(env, "LISTEN_PORT", 8788),
    publicBaseUrl: env.PUBLIC_BASE_URL ?? "http://127.0.0.1:8788",
    allowedOrigins: (env.ALLOWED_ORIGINS ?? "https://kindle.amz-tools.xyz,http://127.0.0.1:8787,http://localhost:8787")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
    clientIpSource: env.CLIENT_IP_SOURCE === "remote-addr" ? "remote-addr" : "cf-connecting-ip",
    ipHashSalt: env.IP_HASH_SALT ?? (testMode ? "test-salt" : ""),
    dataDir: env.DATA_DIR ?? "/var/lib/kt-convert",
    calibreBin: env.CALIBRE_BIN ?? "/opt/calibre/ebook-convert",
    sandbox,
    converter,
    mockMode: (env.MOCK_MODE as ConvertConfig["mockMode"]) ?? "ok",
    accepting: env.ACCEPTING !== "false",
    maxSourceBytes: num(env, "MAX_SOURCE_BYTES", 52428800),
    maxOutputBytes: num(env, "MAX_OUTPUT_BYTES", 52428800),
    convertTimeoutSeconds: num(env, "CONVERT_TIMEOUT_SECONDS", 120),
    maxQueue: num(env, "MAX_QUEUE", 20),
    jobsPerIpPerHour: num(env, "JOBS_PER_IP_PER_HOUR", 10),
    activeJobsPerIp: num(env, "ACTIVE_JOBS_PER_IP", 2),
    requestsPerIpPerMinute: num(env, "REQUESTS_PER_IP_PER_MINUTE", 300),
    uploadBytesPerIpPerHour: num(env, "UPLOAD_BYTES_PER_IP_PER_HOUR", 314572800),
    maxDiskBytes: num(env, "MAX_DISK_BYTES", 5368709120),
    uploadTtlSeconds: num(env, "UPLOAD_TTL_SECONDS", 600),
    resultTtlSeconds: num(env, "RESULT_TTL_SECONDS", 7200),
    jobRecordTtlSeconds: num(env, "JOB_RECORD_TTL_SECONDS", 86400),
    downloadLinkTtlSeconds: num(env, "DOWNLOAD_LINK_TTL_SECONDS", 300),
    testMode,
  };

  if (!config.ipHashSalt) throw new Error("IP_HASH_SALT is required");
  if (config.listenHost !== "127.0.0.1" && config.listenHost !== "::1") {
    throw new Error("LISTEN_HOST must be a loopback address");
  }
  if (config.sandbox === "none" && !config.testMode && env.KT_CONVERT_ALLOW_UNSANDBOXED !== "1") {
    throw new Error("SANDBOX=none is only allowed in test mode");
  }
  if (config.converter === "mock" && !config.testMode) {
    throw new Error("CONVERTER=mock is only allowed in test mode");
  }
  return config;
}
