import { Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { t } from "@core/copy/zh-CN";
import { Icon, type IconName } from "../../icons";
import { Shell } from "../../ui";

function Item(props: { icon: IconName; label: string; url: string }) {
  return (
    <View className="mi" onClick={() => Taro.navigateTo({ url: props.url })}>
      <View className="ic"><Icon name={props.icon} /></View>
      <Text className="mi-label">{props.label}</Text>
      <Icon name="chev" className="chev" />
    </View>
  );
}

export default function HelpIndex() {
  return (
    <Shell title={t("help")} help>
      <View className="gap-s" />
      <View className="menu">
        <Item icon="kindle" label={t("helpGuide")} url="/pages/help/guide" />
        <Item icon="table" label={t("helpFormats")} url="/pages/help/formats" />
        <Item icon="help" label={t("helpFaq")} url="/pages/help/faq" />
        <Item icon="lock" label={t("helpPrivacy")} url="/pages/help/privacy" />
      </View>
      <View className="gap" />
      <View className="menu">
        <View className="mi">
          <View className="ic"><Icon name="pc" /></View>
          <View className="mi-label">
            <Text>{t("helpDesktop")}</Text>
            <Text className="mi-sub">{t("helpDesktopUrl")}</Text>
          </View>
        </View>
      </View>
      <Text className="foot">{t("helpFoot")}</Text>
    </Shell>
  );
}
