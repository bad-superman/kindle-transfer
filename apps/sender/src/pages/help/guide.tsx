import type { ReactNode } from "react";
import { Button, Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { t } from "@core/copy/zh-CN";
import { Banner, Shell } from "../../ui";

function Step(props: { n: number; title: string; body: ReactNode; extra?: string; children: ReactNode }) {
  return (
    <View className="gstep">
      <View className="t">
        <View className="gstep-title"><Text className="gstep-n">{props.n}</Text><Text>{props.title}</Text></View>
        <Text className="gstep-body">{props.body}{props.extra ? "\n" : ""}{props.extra ? <Text className="url">{props.extra}</Text> : null}</Text>
      </View>
      <View className="ks">{props.children}</View>
    </View>
  );
}

export default function GuidePage() {
  return (
    <Shell title={t("helpGuide")} help>
      <View className="hero" style={{ paddingBottom: "4px" }}>
        <Text className="hero-lead">{t("guideLead")}</Text>
      </View>
      <Step n={1} title={t("guide1Title")} body={t("guide1Body")}>
        <View className="kmenu">
          <Text className="kmi">Shop Kindle Store</Text>
          <Text className="kmi">Settings</Text>
          <Text className="kmi hit">Experimental Browser</Text>
          <Text className="kmi">Sync and Check</Text>
        </View>
      </Step>
      <Step n={2} title={t("guide2Title")} body={t("guide2Body")} extra={t("step1Url")}>
        <View className="kurl">{t("step1Url")}</View>
        <View className="kt">Kindle Receiver</View>
        <View className="kline">No active receive session.</View>
      </Step>
      <Step n={3} title={t("guide3Title")} body={<>点 <Text className="em">Create receive session</Text>。屏幕上出现 8 位配对码，10 分钟内有效。</>}>
        <View className="kt">Kindle Receiver</View>
        <View className="kline">Enter this pairing code on the sender:</View>
        <View className="kcode">4829 1637</View>
      </Step>
      <Step n={4} title={t("guide4Title")} body={<>手机输入配对码后，Kindle 上出现连接请求。确认名称是你的手机，点 <Text className="em">Approve</Text>。页面没变化就点 Refresh。</>}>
        <View className="kt">Kindle Receiver</View>
        <View className="kline">Connection request from <Text className="em">iPhone · Safari</Text>.</View>
        <View className="kbtn hit"><Text>Approve</Text></View>
        <View className="kbtn"><Text>Reject</Text></View>
      </Step>
      <Step n={5} title={t("guide5Title")} body={t("guide5Body")}>
        <View className="kt">Kindle Receiver</View>
        <View className="kline">Paired. Download a book with a normal link.</View>
        <View className="klink">三体.mobi</View>
        <View className="kline">2.4 MB</View>
        <View className="klink">活着.mobi</View>
        <View className="kline">0.8 MB</View>
      </Step>
      <View className="gap" />
      <Banner kind="info">{t("guideRefresh")}</Banner>
      <View className="gap" />
      <Button className="btn primary" onClick={() => Taro.redirectTo({ url: "/pages/send/index" })}>{t("guideGoPair")}</Button>
    </Shell>
  );
}
