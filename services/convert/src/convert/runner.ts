import { spawn } from "node:child_process";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { ConvertConfig } from "../config.js";
import { calibreArgs } from "./formats.js";

export type ConvertOutcome =
  | { ok: true; size: number }
  | { ok: false; code: "drm_protected" | "invalid_file" | "timeout" | "output_too_large" | "internal" };

export interface ConvertRequest {
  jobId: string;
  sourceExt: string;
  target: string;
  inputEncoding?: string;
  workDir: string;
  signal?: AbortSignal;
}

export async function runConversion(config: ConvertConfig, request: ConvertRequest): Promise<ConvertOutcome> {
  await mkdir(request.workDir, { recursive: true, mode: 0o700 });
  if (config.converter === "mock") return runMock(config, request);
  return runCalibre(config, request);
}

async function runMock(config: ConvertConfig, request: ConvertRequest): Promise<ConvertOutcome> {
  if (request.signal?.aborted) return { ok: false, code: "internal" };
  if (config.mockMode === "hang") {
    await new Promise((resolve) => setTimeout(resolve, (config.convertTimeoutSeconds + 2) * 1000));
    return { ok: false, code: "timeout" };
  }
  if (config.mockMode === "fail") return { ok: false, code: "invalid_file" };
  if (config.mockMode === "drm") return { ok: false, code: "drm_protected" };
  const output = join(request.workDir, `out.${request.target}`);
  if (config.mockMode === "huge") {
    await writeFile(output, Buffer.alloc(config.maxOutputBytes + 1));
  } else {
    await writeFile(output, Buffer.from(`MOCK-${request.target}-MOBI6\n`));
  }
  const info = await stat(output);
  if (info.size > config.maxOutputBytes) return { ok: false, code: "output_too_large" };
  return { ok: true, size: info.size };
}

function runCalibre(config: ConvertConfig, request: ConvertRequest): Promise<ConvertOutcome> {
  const args = calibreArgs(request.sourceExt, request.target, request.inputEncoding);
  const command = config.sandbox === "bwrap" ? bwrapCommand(config, request, args) : unsandboxedCommand(config, args);
  return new Promise((resolve) => {
    const child = spawn(command.file, command.args, {
      cwd: request.workDir,
      env: {
        PATH: "/usr/bin:/bin",
        HOME: "/tmp",
        LANG: "C.UTF-8",
        QT_QPA_PLATFORM: "offscreen",
      },
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stderr = "";
    child.stderr?.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
      if (stderr.length > 64_000) stderr = stderr.slice(-64_000);
    });
    const timer = setTimeout(() => {
      if (child.pid) {
        try {
          process.kill(-child.pid, "SIGKILL");
        } catch {
          child.kill("SIGKILL");
        }
      }
    }, config.convertTimeoutSeconds * 1000);
    const onAbort = () => {
      if (child.pid) {
        try {
          process.kill(-child.pid, "SIGKILL");
        } catch {
          child.kill("SIGKILL");
        }
      }
    };
    request.signal?.addEventListener("abort", onAbort);
    child.on("close", async (code, signal) => {
      clearTimeout(timer);
      request.signal?.removeEventListener("abort", onAbort);
      if (signal === "SIGKILL" && !request.signal?.aborted) {
        resolve({ ok: false, code: "timeout" });
        return;
      }
      if (request.signal?.aborted) {
        resolve({ ok: false, code: "internal" });
        return;
      }
      if (stderr.includes("DRMError")) {
        resolve({ ok: false, code: "drm_protected" });
        return;
      }
      if (code !== 0) {
        resolve({ ok: false, code: "invalid_file" });
        return;
      }
      try {
        const output = join(request.workDir, `out.${request.target}`);
        const info = await stat(output);
        if (info.size > config.maxOutputBytes) {
          resolve({ ok: false, code: "output_too_large" });
          return;
        }
        resolve({ ok: true, size: info.size });
      } catch {
        resolve({ ok: false, code: "internal" });
      }
    });
  });
}

function unsandboxedCommand(config: ConvertConfig, args: string[]): { file: string; args: string[] } {
  return { file: config.calibreBin, args };
}

function bwrapCommand(
  config: ConvertConfig,
  request: ConvertRequest,
  args: string[],
): { file: string; args: string[] } {
  return {
    file: "/usr/bin/env",
    args: [
      "-i",
      "PATH=/usr/bin:/bin",
      "HOME=/tmp",
      "LANG=C.UTF-8",
      "QT_QPA_PLATFORM=offscreen",
      "/usr/bin/bwrap",
      "--unshare-all",
      "--die-with-parent",
      "--new-session",
      "--ro-bind",
      "/usr",
      "/usr",
      "--ro-bind",
      "/opt/calibre",
      "/opt/calibre",
      "--symlink",
      "usr/lib",
      "/lib",
      "--symlink",
      "usr/lib64",
      "/lib64",
      "--symlink",
      "usr/bin",
      "/bin",
      "--ro-bind",
      "/etc/fonts",
      "/etc/fonts",
      "--proc",
      "/proc",
      "--dev",
      "/dev",
      "--tmpfs",
      "/tmp",
      "--bind",
      request.workDir,
      "/job",
      "--chdir",
      "/job",
      "--setenv",
      "HOME",
      "/tmp",
      "--setenv",
      "LANG",
      "C.UTF-8",
      "--setenv",
      "QT_QPA_PLATFORM",
      "offscreen",
      config.calibreBin,
      ...args.map((arg, index) => (index < 2 ? `/job/${arg}` : arg)),
    ],
  };
}

export async function readOutput(workDir: string, target: string): Promise<Buffer> {
  return readFile(join(workDir, `out.${target}`));
}
