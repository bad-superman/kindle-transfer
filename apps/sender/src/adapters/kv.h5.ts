import type { KeyValueStore } from "@core/ports";

const memory = new Map<string, string>();

export const kv: KeyValueStore = {
  async get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return memory.get(key) ?? null;
    }
  },
  async set(key, value) {
    memory.set(key, value);
    try {
      localStorage.setItem(key, value);
    } catch {
      // Private mode or quota: keep the in-memory copy.
    }
  },
  async remove(key) {
    memory.delete(key);
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore storage failures.
    }
  },
};
