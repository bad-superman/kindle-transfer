import { Text, View } from "@tarojs/components";
import { t } from "@core/copy/zh-CN";
import { Shell } from "../../ui";

export default function PrivacyPage() {
  return (
    <Shell title={t("helpPrivacy")} help>
      <View className="prose">
        <Text className="prose-title">{t("privacyAccount")}</Text>
        <Text>{t("privacyAccountBody")}</Text>
        <Text className="prose-title">{t("privacyFiles")}</Text>
        <Text>{t("privacyFiles1")}</Text>
        <Text>{t("privacyFiles2")}</Text>
        <Text className="prose-title">{t("privacyNever")}</Text>
        <Text>{t("privacyNever1")}</Text>
        <Text>{t("privacyNever2")}</Text>
      </View>
    </Shell>
  );
}
