export {
  ALLOWED_EXTENSIONS,
  COOKIE_MAX_AGE_SECONDS,
  FILE_TTL_MS,
  MAX_FILE_BYTES,
  MAX_FILES_PER_SESSION,
  MAX_SESSION_BYTES,
  PAIR_FAILURE_LIMIT,
  PAIR_FAILURE_WINDOW_MS,
  PAIRING_CODE_TTL_MS,
  PENDING_PAIRING_TTL_MS,
  SESSION_TTL_MS,
} from "../packages/shared/transfer-limits";

export const RECEIVER_COOKIE = "receiver_cap";
export const SENDER_COOKIE = "sender_cap";

export const SESSION_WAITING = "WAITING";
export const SESSION_PENDING = "PENDING";
export const SESSION_PAIRED = "PAIRED";
export const SESSION_EXPIRED = "EXPIRED";
export const SESSION_CLOSED = "CLOSED";

export const PAIR_PENDING = "PENDING";
export const PAIR_APPROVED = "APPROVED";
export const PAIR_REJECTED = "REJECTED";

export const FILE_PENDING = "PENDING";
export const FILE_READY = "READY";
export const FILE_FAILED = "FAILED";
export const FILE_DELETED = "DELETED";
export const FILE_EXPIRED = "EXPIRED";
