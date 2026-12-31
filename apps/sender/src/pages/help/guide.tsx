import { Button, Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { t } from "@core/copy/zh-CN";
import { Shell } from "../../ui";

export default function GuidePage() {
  return (
    <Shell title={t("helpGuide")} help>
      <Text>{t("guideLead")}</Text>
      <View className="gstep"><Text className="gstep-title">1 {t("guide1Title")}</Text><Text>{t("guide1Body")}</Text></View>
      <View className="gstep"><Text className="gstep-title">2 {t("guide2Title")}</Text><Text>{t("guide2Body")}</Text><Text>{t("step1Url")}</Text></View>
      <View className="gstep"><Text className="gstep-title">3 {t("guide3Title")}</Text><Text>{t("guide3Body")}</Text></View>
      <View className="gstep"><Text className="gstep-title">4 {t("guide4Title")}</Text><Text>{t("guide4Body")}</Text></View>
      <View className="gstep"><Text className="gstep-title">5 {t("guide5Title")}</Text><Text>{t("guide5Body")}</Text></View>
      <View className="banner info"><Text>{t("guideRefresh")}</Text></View>
      <View className="gap" />
      <Button className="btn primary" onClick={() => Taro.navigateBack({ delta: 2 })}>{t("guideGoPair")}</Button>
    </Shell>
  );
}
