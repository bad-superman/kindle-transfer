export type Connection =
  | { phase: "loading" }
  | { phase: "unpaired"; notice?: "rejected" | "timeout"; error?: string; lockedUntil?: number }
  | { phase: "pending"; pendingExpiresAt: number }
  | { phase: "paired"; sessionExpiresAt: number }
  | { phase: "ended"; reason: "expired" | "closed_by_kindle" | "closed_by_me" };

export function connectionFromStatus(input: {
  status: string;
  pendingExpiresAt: number | null;
  sessionExpiresAt: number | null;
  previous: Connection;
  now: number;
}): Connection {
  if (input.status === "PENDING" && input.pendingExpiresAt) {
    return { phase: "pending", pendingExpiresAt: input.pendingExpiresAt };
  }
  if (input.status === "PAIRED" && input.sessionExpiresAt) {
    if (input.now >= input.sessionExpiresAt) {
      return { phase: "ended", reason: "expired" };
    }
    return { phase: "paired", sessionExpiresAt: input.sessionExpiresAt };
  }
  if (input.status === "EXPIRED") {
    return { phase: "ended", reason: "expired" };
  }
  if (input.status === "CLOSED") {
    return { phase: "ended", reason: "closed_by_kindle" };
  }
  if (input.previous.phase === "pending" && (input.status === "NONE" || input.status === "WAITING")) {
    const timedOut = input.now >= input.previous.pendingExpiresAt;
    return { phase: "unpaired", notice: timedOut ? "timeout" : "rejected" };
  }
  if (input.previous.phase === "paired" && (input.status === "NONE" || input.status === "WAITING")) {
    return { phase: "ended", reason: "closed_by_kindle" };
  }
  if (input.previous.phase === "ended") {
    return input.previous;
  }
  return { phase: "unpaired" };
}
