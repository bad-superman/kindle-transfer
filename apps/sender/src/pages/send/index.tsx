import { useEffect, useState } from "react";
import { Button, Input, Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { transferErrorText } from "@core/copy/errors";
import { formatCountdown, formatMegabytes, formatRemaining } from "@core/copy/format";
import { t } from "@core/copy/zh-CN";
import type { BookItem } from "@core/transfer/types";
import { picker } from "../../adapters/picker.h5";
import { transfer } from "../../boot";
import { Shell, useTransfer } from "../../ui";

export default function SendPage() {
  const state = useTransfer();
  const [dialog, setDialog] = useState<"disconnect" | "name" | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [name, setName] = useState(state.senderName);

  useEffect(() => {
    const timer = setInterval(() => setTick((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <Shell title={t("appName")} tab="send">
      {state.connection.phase === "loading" ? <Text className="msg">{t("loading")}</Text> : null}
      {state.connection.phase === "unpaired" ? <Unpaired state={state} onName={() => { setName(state.senderName); setDialog("name"); }} /> : null}
      {state.connection.phase === "pending" ? <Pending name={state.senderName} expiresAt={state.connection.pendingExpiresAt} tick={tick} /> : null}
      {state.connection.phase === "paired" ? <Paired state={state} onDisconnect={() => setDialog("disconnect")} onMenu={setMenuId} /> : null}
      {state.connection.phase === "ended" ? <Ended reason={state.connection.reason} /> : null}

      {dialog === "disconnect" ? (
        <View className="mask">
          <View className="dialog">
            <Text className="dialog-title">{t("disconnectTitle")}</Text>
            <Text className="dialog-body">{t("disconnectBody")}</Text>
            <View className="sf">
              <Button className="btn ghost" onClick={() => setDialog(null)}>{t("cancel")}</Button>
              <Button className="btn danger" onClick={() => { setDialog(null); void transfer.disconnect(); }}>{t("disconnectConfirm")}</Button>
            </View>
          </View>
        </View>
      ) : null}

      {dialog === "name" ? (
        <View className="mask">
          <View className="dialog">
            <Text className="dialog-title">{t("nameTitle")}</Text>
            <Text className="dialog-body">{t("nameLead")}</Text>
            <Input className="field" value={name} maxlength={80} onInput={(event) => setName(event.detail.value)} />
            <View className="gap" />
            <Button className="btn primary" onClick={() => { transfer.setSenderName(name); setDialog(null); }}>{t("save")}</Button>
          </View>
        </View>
      ) : null}

      {menuId ? (
        <View className="mask" onClick={() => setMenuId(null)}>
          <View className="dialog">
            <Button
              className="btn danger"
              onClick={() => {
                void transfer.remove(menuId);
                setMenuId(null);
              }}
            >
              {state.items.find((item) => item.localId === menuId)?.state === "ready" ? t("deleteReady") : t("deleteQueued")}
            </Button>
            <View className="gap" />
            <Button className="btn ghost" onClick={() => setMenuId(null)}>{t("cancel")}</Button>
          </View>
        </View>
      ) : null}
    </Shell>
  );
}

function Unpaired(props: { state: ReturnType<typeof transfer.store.getState>; onName: () => void }) {
  const [code, setCode] = useState("");
  const connection = props.state.connection;
  const error = connection.phase === "unpaired" ? connection.error : undefined;
  const locked = connection.phase === "unpaired" && connection.lockedUntil ? connection.lockedUntil > transfer.serverNow() : false;
  const notice = connection.phase === "unpaired" ? connection.notice : undefined;
  return (
    <View>
      {notice === "rejected" ? <View className="banner warn"><Text className="banner-title">{t("rejectedTitle")}</Text><Text>{t("rejectedBody")}</Text></View> : null}
      {notice === "timeout" ? <View className="banner warn"><Text className="banner-title">{t("timeoutTitle")}</Text><Text>{t("timeoutBody")}</Text></View> : null}
      {props.state.notice === "network" ? <View className="banner bad"><Text>{t("networkKeep")}</Text></View> : null}
      <View className="hero">
        <Text className="hero-title">{t("unpairedTitle")}</Text>
        <Text className="hero-lead">{t("unpairedLead")}</Text>
      </View>
      <View className="card">
        <View className="steps">
          <View className="step"><Text className="n">1</Text><Text>{t("step1")} {t("step1Url")}</Text></View>
          <View className="step"><Text className="n">2</Text><Text>{t("step2")}</Text></View>
          <View className="step"><Text className="n">3</Text><Text>{t("step3")}</Text></View>
        </View>
      </View>
      <View className="gap-l" />
      <View className="label">
        <Text>{t("pairingCode")}</Text>
        <Text className="link" onClick={() => Taro.navigateTo({ url: "/pages/help/guide" })}>{t("guideLink")}</Text>
      </View>
      <View className={error ? "code err" : "code"}>
        <View className="boxes">
          {Array.from({ length: 8 }, (_, index) => <Text className="box" key={index}>{code[index] ?? ""}</Text>)}
        </View>
        <Input
          className="code-input"
          type="number"
          maxlength={8}
          value={code}
          onInput={(event) => setCode((event.detail.value || "").replace(/\D/g, "").slice(0, 8))}
        />
      </View>
      <Text className={error ? "msg bad" : "msg"}>{error ? transferErrorText(error) : t("pairingHint")}</Text>
      <View className="gap" />
      <Button className="btn primary" disabled={code.length !== 8 || locked} onClick={() => void transfer.submitCode(code)}>{t("connect")}</Button>
      <View className="gap" />
      <View className="row">
        <Text className="k">{t("senderNameLabel")}</Text>
        <Text className="link" onClick={props.onName}>{props.state.senderName}</Text>
      </View>
    </View>
  );
}

function Pending(props: { name: string; expiresAt: number; tick: number }) {
  const remain = formatCountdown(props.expiresAt - transfer.serverNow());
  void props.tick;
  return (
    <View className="wait">
      <View className="kindle">
        <View className="ks">
          <Text>Kindle Receiver</Text>
          <Text>Connection request from {props.name}.</Text>
          <View className="kbtn hit"><Text>Approve</Text></View>
          <View className="kbtn"><Text>Reject</Text></View>
        </View>
      </View>
      <Text className="wait-title">{t("pendingTitle")}</Text>
      <Text className="wait-lead">{t("pendingLead", { name: props.name })}</Text>
      <View className="timer"><Text>{t("pendingRemain", { time: remain })}</Text></View>
      <Text className="msg">{t("pendingRefresh")}</Text>
      <View className="gap-l" />
      <Button className="btn ghost" onClick={() => void transfer.cancelPair()}>{t("cancel")}</Button>
    </View>
  );
}

function Paired(props: {
  state: ReturnType<typeof transfer.store.getState>;
  onDisconnect: () => void;
  onMenu: (id: string) => void;
}) {
  const items = props.state.items;
  const ready = items.filter((item) => item.state === "ready").length;
  const failed = items.filter((item) => item.state === "failed" || item.state === "stale").length;
  const busy = items.filter((item) => item.state === "queued" || item.state === "uploading").length;
  const warn = items.filter((item) => item.state !== "failed" && item.oldKindleCannotDownload).length;
  const counted = items.filter((item) => item.state !== "failed");
  const usedBytes = counted.reduce((sum, item) => sum + item.size, 0);
  const full = counted.length >= 10;
  const left = props.state.connection.phase === "paired" ? formatRemaining(props.state.connection.sessionExpiresAt - transfer.serverNow()) : "";

  async function pick() {
    const files = await picker.pick({ multiple: true, extensions: [] });
    if (files.length) await transfer.addFiles(files);
  }

  return (
    <View>
      <View className="conn">
        <View className="dot" />
        <View className="m">
          <Text className="conn-title">{t("connected")}</Text>
          <Text className="conn-left">{left}</Text>
        </View>
        <Button className="btn sm ghost" onClick={props.onDisconnect}>{t("disconnect")}</Button>
      </View>
      <View className="gap" />
      {full ? <View className="banner warn"><Text className="banner-title">{t("quotaFull")}</Text><Text>{t("quotaFullBody")}</Text></View> : null}
      {failed ? <View className="banner bad"><Text className="banner-title">{t("someFailed", { n: failed })}</Text><Text>{ready ? t("someFailedRest", { n: ready }) : t("someFailedOnly")}</Text></View> : null}
      {busy ? <View className="banner info"><Text>{t("keepOpen", { n: busy })}</Text></View> : null}
      {!busy && !failed && ready ? <View className="banner ok"><Text className="banner-title">{t("allDelivered", { n: ready })}</Text><Text>{t("allDeliveredBody")}</Text></View> : null}
      {warn ? (
        <View className="banner warn">
          <Text className="banner-title">{t("formatWarnTitle", { n: warn })}</Text>
          <Text>{t("formatWarnBody")}</Text>
          <Text className="link" onClick={() => Taro.navigateTo({ url: "/pages/help/formats" })}>{t("formatHelp")}</Text>
        </View>
      ) : null}
      {!items.length ? (
        <View>
          <View className="pick">
            <Text className="pick-title">{t("pickTitle")}</Text>
            <Text className="pick-lead">{t("pickLead")}</Text>
            <Button className="btn primary" onClick={() => void pick()}>{t("pickBooks")}</Button>
          </View>
          <View className="sect">
            <Text>{t("oldKindleFormats")}</Text>
            <Text className="link" onClick={() => Taro.navigateTo({ url: "/pages/help/formats" })}>{t("formatHelp")}</Text>
          </View>
          <View className="card fmt">
            <View className="fmt-row"><Text className="fmt-ok">{t("canDownload")}</Text><Text>{t("canDownloadList")}</Text></View>
            <View className="fmt-row"><Text className="fmt-no">{t("cannotDownload")}</Text><Text>{t("cannotDownloadList")}</Text></View>
          </View>
        </View>
      ) : (
        <View>
          <View className="sect"><Text>{t("booksTitle")}</Text><Text>{t("booksCount", { n: items.length })}</Text></View>
          <View className="list">{items.map((item) => <BookRow key={item.localId} item={item} onMenu={props.onMenu} />)}</View>
          <View className="gap" />
          <Button className="btn ghost" disabled={full} onClick={() => void pick()}>{t("pickMore")}</Button>
        </View>
      )}
      <View className="quota">
        <Text>{t("quotaBooks", { n: counted.length })}</Text>
        <Text>{t("quotaBytes", { used: (usedBytes / (1024 * 1024)).toFixed(1) })}</Text>
      </View>
    </View>
  );
}

function BookRow(props: { item: BookItem; onMenu: (id: string) => void }) {
  const item = props.item;
  const pct = Math.round(item.progress * 100);
  return (
    <View className={item.state === "failed" || item.state === "stale" ? "item bad" : "item"}>
      <View className={`fi ${item.ext.replace(".", "")}`}><Text>{item.ext.replace(".", "").toUpperCase()}</Text></View>
      <View className="im">
        <Text className="iname">{item.name}</Text>
        {item.state === "queued" ? <Text className="imeta">{formatMegabytes(item.size)} · {t("waitingUpload")}</Text> : null}
        {item.state === "uploading" ? <Text className="imeta">{formatMegabytes(item.size)} · {item.saving ? t("saving") : t("uploading", { pct })}</Text> : null}
        {item.state === "ready" ? <Text className="imeta ok">{formatMegabytes(item.size)} · {t("delivered")}</Text> : null}
        {item.state === "failed" || item.state === "stale" ? <Text className="imeta bad">{formatMegabytes(item.size)} · {transferErrorText(item.error || "unknown")}</Text> : null}
        {item.oldKindleCannotDownload && item.state !== "failed" ? <Text className="tag warn">{t("oldKindleTag", { ext: item.ext.replace(".", "").toUpperCase() })}</Text> : null}
        {item.state === "uploading" ? <View className="bar"><View className="bar-fill" style={{ width: `${pct}%` }} /></View> : null}
        {item.state === "failed" || item.state === "stale" ? (
          <View className="acts">
            {item.canRetry ? <Button className="btn sm primary" onClick={() => void transfer.retry(item.localId)}>{t("retry")}</Button> : null}
            <Button className="btn sm ghost" onClick={() => void transfer.remove(item.localId)}>{t("remove")}</Button>
          </View>
        ) : null}
      </View>
      {item.state !== "failed" && item.state !== "stale" ? <Text className="more" onClick={() => props.onMenu(item.localId)}>⋯</Text> : null}
    </View>
  );
}

function Ended(props: { reason: "expired" | "closed_by_kindle" | "closed_by_me" }) {
  const title = props.reason === "expired" ? t("endedExpired") : props.reason === "closed_by_me" ? t("endedSelf") : t("endedKindle");
  const body = props.reason === "expired" ? t("endedExpiredBody") : props.reason === "closed_by_kindle" ? t("endedKindleBody") : "";
  return (
    <View className="wait">
      <Text className="wait-title">{t("endedTitle")}</Text>
      <Text className="wait-lead">{title}{body} {t("endedFiles")}</Text>
      <View className="gap-l" />
      <Button className="btn primary" onClick={() => transfer.reconnect()}>{t("reconnect")}</Button>
    </View>
  );
}
