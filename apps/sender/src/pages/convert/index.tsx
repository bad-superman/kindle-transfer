import { useEffect, useMemo, useState } from "react";
import { Button, Text, View } from "@tarojs/components";
import { ConvertApi } from "../../convert-api";
import { CONVERT_INPUTS } from "@core/convert/rules";
import { formatMegabytes } from "@core/copy/format";
import { t } from "@core/copy/zh-CN";
import { picker } from "../../adapters/picker.h5";
import { saver } from "../../adapters/saver.h5";
import { Shell } from "../../ui";

const TARGETS = ["mobi", "azw3", "epub"] as const;

function extOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot >= 0 ? name.slice(dot + 1).toLowerCase() : "";
}

export default function ConvertPage() {
  const api = useMemo(() => new ConvertApi(CONVERT_API_BASE), []);
  const [service, setService] = useState<"unknown" | "ok" | "down">("unknown");
  const [queue, setQueue] = useState(0);
  const [file, setFile] = useState<{ name: string; size: number; blob: Blob } | null>(null);
  const [target, setTarget] = useState<(typeof TARGETS)[number]>("mobi");
  const [phase, setPhase] = useState<"idle" | "working" | "done" | "failed">("idle");
  const [message, setMessage] = useState("");
  const [resultName, setResultName] = useState("");
  const [downloadUrl, setDownloadUrl] = useState("");

  async function refreshHealth() {
    try {
      const health = await api.health();
      setService(health.ok && health.accepting ? "ok" : "down");
      setQueue(health.queue_length);
    } catch {
      setService("down");
    }
  }

  useEffect(() => {
    void refreshHealth();
    const timer = setInterval(() => void refreshHealth(), 30000);
    return () => clearInterval(timer);
  }, [api]);

  async function pick() {
    const picked = await picker.pick({ multiple: false, extensions: [...CONVERT_INPUTS] });
    const first = picked[0];
    if (!first) return;
    const ext = extOf(first.name);
    setFile({ name: first.name, size: first.size, blob: first.handle as Blob });
    setTarget(ext === "mobi" ? "epub" : "mobi");
    setPhase("idle");
    setMessage("");
    setDownloadUrl("");
  }

  async function convert() {
    if (!file) return;
    const ext = extOf(file.name);
    if (!CONVERT_INPUTS.includes(ext as (typeof CONVERT_INPUTS)[number])) {
      setPhase("failed");
      setMessage(t("convertBadFormat"));
      return;
    }
    if (ext === target) {
      setPhase("failed");
      setMessage(t("convertSameFormat"));
      return;
    }
    setPhase("working");
    setMessage(t("convertWorking"));
    try {
      const job = await api.createJob(file.name, file.size, target);
      await api.upload(job.job_id, job.job_token, file.blob);
      for (let i = 0; i < 90; i += 1) {
        const status = await api.status(job.job_id, job.job_token);
        if (status.status === "QUEUED") setMessage(t("convertQueued", { n: status.position ?? 0 }));
        if (status.status === "CONVERTING") setMessage(t("convertRunning"));
        if (status.status === "DONE") {
          const link = await api.downloadLink(job.job_id, job.job_token);
          setResultName(status.output?.filename ?? `book.${target}`);
          setDownloadUrl(link.url);
          setPhase("done");
          setMessage(t("convertDone"));
          return;
        }
        if (status.status === "FAILED") {
          setPhase("failed");
          setMessage(status.error_code === "drm_protected" ? t("convertDrm") : t("convertFailed"));
          return;
        }
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
      setPhase("failed");
      setMessage(t("convertFailed"));
    } catch (error) {
      setPhase("failed");
      const code = error && typeof error === "object" && "code" in error ? String((error as { code: string }).code) : "network";
      setMessage(code === "drm_protected" ? t("convertDrm") : t("convertFailed"));
      setService(code === "network" ? "down" : service);
    }
  }

  return (
    <Shell title={t("convertTitle")} tab="convert">
      <View className={service === "ok" ? "banner ok" : "banner"}>
        <Text>{service === "ok" ? t("convertReady", { n: queue }) : service === "down" ? t("convertDown") : t("loading")}</Text>
      </View>
      <Text className="h1">{t("convertLead")}</Text>
      <Text className="msg">{t("convertHint")}</Text>
      <Button className="btn primary" onClick={() => void pick()}>{file ? t("convertPickAgain") : t("convertPick")}</Button>
      {file ? (
        <View className="card">
          <Text className="iname">{file.name}</Text>
          <Text className="imeta">{formatMegabytes(file.size)}</Text>
        </View>
      ) : null}
      <Text className="sect">{t("convertTarget")}</Text>
      <View className="targets">
        {TARGETS.map((item) => (
          <Button key={item} className={target === item ? "chip on" : "chip"} onClick={() => setTarget(item)}>
            {item.toUpperCase()}
          </Button>
        ))}
      </View>
      <View className="gap" />
      <Button className="btn primary" disabled={!file || phase === "working" || service !== "ok"} onClick={() => void convert()}>
        {t("convertStart")}
      </Button>
      {message ? <Text className={phase === "failed" ? "msg bad" : "msg"}>{message}</Text> : null}
      {phase === "done" && downloadUrl ? (
        <Button className="btn primary" onClick={() => void saver.save({ url: downloadUrl, filename: resultName })}>
          {t("convertDownload")}
        </Button>
      ) : null}
    </Shell>
  );
}
