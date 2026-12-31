export const PAIRING_CODE_TTL_MS = 10 * 60 * 1000;
export const PENDING_PAIRING_TTL_MS = 5 * 60 * 1000;
export const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
export const FILE_TTL_MS = 24 * 60 * 60 * 1000;
export const COOKIE_MAX_AGE_SECONDS = 24 * 60 * 60;
export const MAX_FILE_BYTES = 50 * 1024 * 1024;
export const MAX_FILES_PER_SESSION = 10;
export const MAX_SESSION_BYTES = 200 * 1024 * 1024;
export const PAIR_FAILURE_LIMIT = 5;
export const PAIR_FAILURE_WINDOW_MS = 5 * 60 * 1000;
export const ALLOWED_EXTENSIONS = [
  ".mobi",
  ".azw",
  ".azw3",
  ".prc",
  ".pdf",
  ".txt",
  ".epub",
] as const;

export const OLD_KINDLE_DOWNLOAD_EXTENSIONS = [
  ".mobi",
  ".azw",
  ".azw3",
  ".prc",
  ".txt",
] as const;
