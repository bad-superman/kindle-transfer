import { createRequire } from "node:module";

export interface SqlStatement {
  get(...params: unknown[]): Record<string, unknown> | undefined;
  all(...params: unknown[]): Record<string, unknown>[];
  run(...params: unknown[]): { changes: number };
}

export interface SqlDatabase {
  exec(sql: string): void;
  prepare(sql: string): SqlStatement;
  close(): void;
}

export function openDatabase(path: string): { db: SqlDatabase; driver: "better-sqlite3" | "node:sqlite" } {
  const require = createRequire(import.meta.url);
  try {
    const BetterSqlite = require("better-sqlite3") as new (file: string) => {
      pragma(sql: string): void;
      exec(sql: string): void;
      prepare(sql: string): SqlStatement;
      close(): void;
    };
    const db = new BetterSqlite(path);
    db.pragma("journal_mode = WAL");
    return { db, driver: "better-sqlite3" };
  } catch {
    const sqlite = require("node:sqlite") as {
      DatabaseSync: new (file: string) => SqlDatabase & { exec(sql: string): void };
    };
    const db = new sqlite.DatabaseSync(path);
    db.exec("PRAGMA journal_mode = WAL");
    return { db, driver: "node:sqlite" };
  }
}
