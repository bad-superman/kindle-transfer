import { useEffect, useState } from "react";
import { Button, Input, Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { transferErrorText } from "@core/copy/errors";
import { formatCountdown, formatMegabytes, formatRemaining } from "@core/copy/format";
import { t } from "@core/copy/zh-CN";
import type { BookItem } from "@core/transfer/types";
import { picker } from "../../adapters/picker.h5";
import { transfer } from "../../boot";
import { Icon } from "../../icons";
import { Banner, Shell, useTransfer } from "../../ui";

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
        <View className="mask center">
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
        <View className="mask sheet-mask" onClick={() => setDialog(null)}>
          <View className="sheet" onClick={(event) => event.stopPropagation()}>
            <View className="sh">
              <View>
                <Text className="sh-title">{t("nameTitle")}</Text>
                <Text className="sh-sub">{t("nameLead")}</Text>
              </View>
              <View className="x" onClick={() => setDialog(null)}><Icon name="x" /></View>
            </View>
            <View className="sb">
              <Input className="field" value={name} maxlength={20} onInput={(event) => setName(event.detail.value)} />
            </View>
            <View className="sf">
              <Button className="btn primary" onClick={() => { transfer.setSenderName(name); setDialog(null); }}>{t("save")}</Button>
            </View>
          </View>
        </View>
      ) : null}

      {menuId ? (
        <View className="mask sheet-mask" onClick={() => setMenuId(null)}>
          <View className="sheet asheet" onClick={(event) => event.stopPropagation()}>
            <View className="ag">
              <Text className="sheet-title">{state.items.find((item) => item.localId === menuId)?.name ?? ""}</Text>
              <View
                className="sheet-btn dg"
                onClick={() => {
                  void transfer.remove(menuId);
                  setMenuId(null);
                }}
              >
                <Text>{state.items.find((item) => item.localId === menuId)?.state === "ready" ? t("deleteReady") : t("deleteQueued")}</Text>
              </View>
            </View>
            <View className="ag">
              <View className="sheet-btn cancel" onClick={() => setMenuId(null)}><Text>{t("cancel")}</Text></View>
            </View>
          </View>
        </View>
      ) : null}
    </Shell>
  );
}

function Unpaired(props: { state: ReturnType<typeof transfer.store.getState>; onName: () => void }) {
  const [code, setCode] = useState("");
  const [focused, setFocused] = useState(false);
  const connection = props.state.connection;
  const error = connection.phase === "unpaired" ? connection.error : undefined;
  const locked = connection.phase === "unpaired" && connection.lockedUntil ? connection.lockedUntil > transfer.serverNow() : false;
  const notice = connection.phase === "unpaired" ? connection.notice : undefined;
  const current = Math.min(code.length, 7);
  return (
    <View>
      {notice === "rejected" ? <Banner kind="warn" title={t("rejectedTitle")}>{t("rejectedBody")}</Banner> : null}
      {notice === "timeout" ? <Banner kind="warn" title={t("timeoutTitle")}>{t("timeoutBody")}</Banner> : null}
      {notice === "rejected" || notice === "timeout" ? <View className="gap" /> : null}
      {props.state.notice === "network" ? <Banner kind="bad">{t("networkKeep")}</Banner> : null}
      <View className="hero">
        <Text className="hero-title">{t("unpairedTitle")}</Text>
        <Text className="hero-lead">{t("unpairedLead")}</Text>
      </View>
      <View className="card">
        <View className="steps">
          <View className="step">
            <Text className="n">1</Text>
            <View className="step-body">
              <Text className="step-line">{t("step1")}</Text>
              <Text className="url">{t("step1Url")}</Text>
            </View>
          </View>
          <View className="step">
            <Text className="n">2</Text>
            <Text className="step-body">点 <Text className="em">Create receive session</Text>，出现 8 位配对码</Text>
          </View>
          <View className="step">
            <Text className="n">3</Text>
            <Text className="step-body">在下面输入配对码，再回 Kindle 点 <Text className="em">Approve</Text></Text>
          </View>
        </View>
      </View>
      <View className="gap-l" />
      <View className="label">
        <Text>{t("pairingCode")}</Text>
        <Text className="link" onClick={() => Taro.navigateTo({ url: "/pages/help/guide" })}>{t("guideLink")}</Text>
      </View>
      <View className={error ? "code err" : "code"}>
        <View className="boxes">
          {Array.from({ length: 8 }, (_, index) => (
            <Text className={focused && index === current ? "box cur" : "box"} key={index}>{code[index] ?? ""}</Text>
          ))}
        </View>
        <Input
          className="code-input"
          type="number"
          maxlength={8}
          value={code}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onInput={(event) => setCode((event.detail.value || "").replace(/\D/g, "").slice(0, 8))}
        />
      </View>
      <Text className={error ? "msg bad" : "msg"}>{error ? transferErrorText(error) : t("pairingHint")}</Text>
      <View className="gap" />
      <Button key={code.length === 8 && !locked ? "ready" : "wait"} className="btn primary" disabled={code.length !== 8 || locked ? true : undefined} onClick={() => void transfer.submitCode(code)}>{t("connect")}</Button>
      <View className="gap" />
      <View className="row">
        <Text className="k">{t("senderNameLabel")}</Text>
        <View className="v" onClick={props.onName}>
          <Text>{props.state.senderName}</Text>
          <Icon name="edit" />
        </View>
      </View>
    </View>
  );
}

function Pending(props: { name: string; expiresAt: number; tick: number }) {
  const remain = formatCountdown(props.expiresAt - transfer.serverNow());
  void props.tick;
  return (
    <View className="wait">
      <View className="gap" />
      <View className="kindle">
        <View className="ks">
          <View className="kt">Kindle Receiver</View>
          <View className="kline">Connection request from <Text className="em">{props.name}</Text>.</View>
          <View className="kbtn hit">Approve</View>
          <View className="kbtn">Reject</View>
          <View className="klink">Refresh</View>
        </View>
      </View>
      <Text className="wait-title">{t("pendingTitle")}</Text>
      <Text className="wait-lead">Kindle 屏幕上会出现来自「<Text className="em">{props.name}</Text>」的连接请求，点 <Text className="em">Approve</Text>。这个页面会自己更新，不用刷新。</Text>
      <View className="timer"><View className="spin" /><Text>请求还剩 <Text className="em">{remain}</Text></Text></View>
      <Text className="msg center">{t("pendingRefresh")}</Text>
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
  const usedMb = usedBytes / (1024 * 1024);
  const full = counted.length >= 10;
  const left = props.state.connection.phase === "paired" ? formatRemaining(props.state.connection.sessionExpiresAt - transfer.serverNow()) : "";

  async function pick() {
    const files = await picker.pick({ multiple: true, extensions: [] });
    if (files.length) await transfer.addFiles(files);
  }

  return (
    <View>
      <View className="gap-s" />
      <View className="conn">
        <View className="dot ok" />
        <View className="m">
          <Text className="conn-title">{t("connected")}</Text>
          <Text className="conn-left">{t("sessionLeft", { left })}</Text>
        </View>
        <Button className="btn sm ghost" onClick={props.onDisconnect}>{t("disconnect")}</Button>
      </View>
      <View className="gap" />
      {full ? <Banner kind="warn" title={t("quotaFull")}>{t("quotaFullBody")}</Banner> : null}
      {!full && failed ? <Banner kind="bad" title={t("someFailed", { n: failed })}>{ready ? t("someFailedRest", { n: ready }) : t("someFailedOnly")}</Banner> : null}
      {!full && !failed && busy ? <Banner kind="info">{t("keepOpen", { n: busy })}</Banner> : null}
      {!full && !failed && !busy && ready ? <Banner kind="ok" title={t("allDelivered", { n: ready })}>{t("allDeliveredBody")}</Banner> : null}
      {warn ? (
        <View>
          <View className="gap-s" />
          <Banner kind="warn" title={t("formatWarnTitle", { n: warn })} link={t("formatHelp")} onLink={() => Taro.navigateTo({ url: "/pages/help/formats" })}>
            {t("formatWarnBody")}
          </Banner>
        </View>
      ) : null}
      {!items.length ? (
        <View>
          <View className="pick">
            <View className="ic"><Icon name="book" /></View>
            <Text className="pick-title">{t("pickTitle")}</Text>
            <Text className="pick-lead">{t("pickLead")}</Text>
            <Button className="btn primary" onClick={() => void pick()}>
              <Icon name="plus" />
              {t("pickBooks")}
            </Button>
          </View>
          <View className="sect">
            <Text>{t("oldKindleFormats")}</Text>
            <Text className="link" onClick={() => Taro.navigateTo({ url: "/pages/help/formats" })}>{t("formatHelp")}</Text>
          </View>
          <View className="card fmt">
            <View className="fmt-row"><Text className="fmt-ok">{t("canDownload")}</Text><Text className="fmt-copy">{t("canDownloadList")}</Text></View>
            <View className="fmt-row"><Text className="fmt-no">{t("cannotDownload")}</Text><Text className="fmt-copy">{t("cannotDownloadList")}</Text></View>
          </View>
        </View>
      ) : (
        <View>
          <View className="sect"><Text>{t("booksTitle")}</Text><Text className="sect-note">{t("booksCount", { n: items.length })}</Text></View>
          <View className="list">{items.map((item) => <BookRow key={item.localId} item={item} onMenu={props.onMenu} />)}</View>
          <View className="gap" />
          <Button className="btn ghost" disabled={full ? true : undefined} onClick={() => void pick()}>
            <Icon name="plus" />
            {t("pickMore")}
          </Button>
        </View>
      )}
      <View className="quota">
        <Text>{t("quotaBooks", { n: counted.length })}</Text>
        <Text>{t("quotaBytes", { used: usedBytes ? usedMb.toFixed(1) : "0" })}</Text>
      </View>
      <View className="qbar"><View className="qbar-fill" style={{ width: `${Math.max(counted.length * 10, usedMb / 2)}%` }} /></View>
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
      {item.state !== "failed" && item.state !== "stale" ? (
        <View className="more" onClick={() => props.onMenu(item.localId)}><Icon name="dots" /></View>
      ) : null}
    </View>
  );
}

function Ended(props: { reason: "expired" | "closed_by_kindle" | "closed_by_me" }) {
  const title = props.reason === "expired" ? t("endedExpired") : props.reason === "closed_by_me" ? t("endedSelf") : t("endedKindle");
  const body = props.reason === "expired" ? t("endedExpiredBody") : props.reason === "closed_by_kindle" ? t("endedKindleBody") : "";
  return (
    <View className="wait">
      <View className="gap-l" />
      <View className="kindle dim">
        <View className="ks">
          <View className="kt">Kindle Receiver</View>
          <View className="kline">No active receive session.</View>
          <View className="kbtn">Create receive session</View>
        </View>
      </View>
      <Text className="wait-title">{t("endedTitle")}</Text>
      <Text className="ended-lead"><Text className="em">{title}</Text>{body}{"\n"}{t("endedFiles")}</Text>
      <View className="gap-l" />
      <Button className="btn primary" onClick={() => transfer.reconnect()}>{t("reconnect")}</Button>
    </View>
  );
}
