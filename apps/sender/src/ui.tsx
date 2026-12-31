import { PropsWithChildren, useEffect, useState } from "react";
import { Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { t } from "@core/copy/zh-CN";
import { kv } from "./adapters/kv.h5";
import { transfer } from "./boot";
import { Icon, type IconName } from "./icons";

export function useTransfer() {
  const [state, setState] = useState(transfer.store.getState());
  useEffect(() => transfer.store.subscribe(() => setState(transfer.store.getState())), []);
  return state;
}

export function Banner(props: {
  kind: "ok" | "warn" | "bad" | "info";
  title?: string;
  children?: string;
  link?: string;
  onLink?: () => void;
}) {
  const icon: IconName = props.kind === "ok" ? "ok" : props.kind === "info" ? "info" : "warn";
  return (
    <View className={`banner ${props.kind}`}>
      <Icon name={icon} />
      <View className="banner-copy">
        {props.title ? <Text className="banner-title">{props.title}</Text> : null}
        {props.children || props.link ? (
          <Text>
            {props.children}
            {props.link && props.children && props.kind !== "bad" ? " " : null}
            {props.link ? (
              <Text className={props.kind === "bad" ? "link block" : "link"} onClick={props.onLink}>
                {props.link}
              </Text>
            ) : null}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

async function freshConvertCount(): Promise<number> {
  const raw = await kv.get("kt.convert.jobs");
  if (!raw) return 0;
  try {
    const jobs = JSON.parse(raw) as Array<{ stage?: string; downloaded?: boolean }>;
    return jobs.filter((job) => job.stage === "done" && !job.downloaded).length;
  } catch {
    return 0;
  }
}

export function Shell(props: PropsWithChildren<{ title: string; help?: boolean; tab?: "send" | "convert" }>) {
  const [fresh, setFresh] = useState(0);
  useEffect(() => {
    let alive = true;
    const load = () => {
      void freshConvertCount().then((count) => {
        if (alive) setFresh(count);
      });
    };
    load();
    const timer = setInterval(load, 1500);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [props.tab]);

  return (
    <View className="app">
      <View className="nav">
        {props.help ? (
          <View className="back" onClick={() => Taro.navigateBack()}>
            <Icon name="back" />
          </View>
        ) : (
          <View className="help" onClick={() => Taro.navigateTo({ url: "/pages/help/index" })}>
            <Icon name="help" />
            <Text>{t("help")}</Text>
          </View>
        )}
        <Text className="nav-title">{props.title}</Text>
      </View>
      <View className="content">{props.children}</View>
      {FEATURE_CONVERT && !props.help ? (
        <View className="tabbar">
          <View className={props.tab === "convert" ? "tab" : "tab on"} onClick={() => Taro.redirectTo({ url: "/pages/send/index" })}>
            <Icon name="send" />
            <Text>{t("tabSend")}</Text>
          </View>
          <View className={props.tab === "convert" ? "tab on" : "tab"} onClick={() => Taro.redirectTo({ url: "/pages/convert/index" })}>
            <Icon name="conv" />
            <Text>{t("tabConvert")}</Text>
            {props.tab !== "convert" && fresh ? <Text className="num">{fresh}</Text> : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}
