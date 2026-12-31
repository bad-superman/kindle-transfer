import { PropsWithChildren, useEffect, useState } from "react";
import { Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { t } from "@core/copy/zh-CN";
import { transfer } from "./boot";

export function useTransfer() {
  const [state, setState] = useState(transfer.store.getState());
  useEffect(() => transfer.store.subscribe(() => setState(transfer.store.getState())), []);
  return state;
}

export function Shell(props: PropsWithChildren<{ title: string; help?: boolean; tab?: "send" | "convert" }>) {
  return (
    <View className="app">
      <View className="nav">
        {props.help ? (
          <View className="back" onClick={() => Taro.navigateBack()}>
            <Text>‹</Text>
          </View>
        ) : (
          <View className="help" onClick={() => Taro.navigateTo({ url: "/pages/help/index" })}>
            <Text>{t("help")}</Text>
          </View>
        )}
        <Text className="nav-title">{props.title}</Text>
      </View>
      <View className="content">{props.children}</View>
      {FEATURE_CONVERT && !props.help ? (
        <View className="tabs">
          <View className={props.tab === "convert" ? "tab" : "tab on"} onClick={() => Taro.redirectTo({ url: "/pages/send/index" })}>
            <Text>{t("tabSend")}</Text>
          </View>
          <View className={props.tab === "convert" ? "tab on" : "tab"} onClick={() => Taro.redirectTo({ url: "/pages/convert/index" })}>
            <Text>{t("tabConvert")}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}
