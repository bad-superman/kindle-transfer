import { Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { t } from "@core/copy/zh-CN";
import { Shell } from "../../ui";

export default function HelpIndex() {
  return (
    <Shell title={t("help")} help>
      <View className="menu">
        <View className="mi" onClick={() => Taro.navigateTo({ url: "/pages/help/guide" })}><Text>{t("helpGuide")}</Text></View>
        <View className="mi" onClick={() => Taro.navigateTo({ url: "/pages/help/formats" })}><Text>{t("helpFormats")}</Text></View>
        <View className="mi" onClick={() => Taro.navigateTo({ url: "/pages/help/faq" })}><Text>{t("helpFaq")}</Text></View>
        <View className="mi" onClick={() => Taro.navigateTo({ url: "/pages/help/privacy" })}><Text>{t("helpPrivacy")}</Text></View>
      </View>
      <Text className="foot">{t("helpDesktop")} {t("helpDesktopUrl")}</Text>
      <Text className="foot">{t("helpFoot")}</Text>
    </Shell>
  );
}
