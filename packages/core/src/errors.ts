export interface ApiError {
  service: "transfer" | "convert";
  code: string;
  status: number;
  retryAfterSeconds?: number;
}

export function isApiError(value: unknown): value is ApiError {
  return (
    typeof value === "object" &&
    value !== null &&
    "service" in value &&
    "code" in value &&
    "status" in value
  );
}

export function transferError(code: string, status: number, retryAfterSeconds?: number): ApiError {
  return { service: "transfer", code, status, retryAfterSeconds };
}
