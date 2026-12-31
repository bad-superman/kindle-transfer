import { Text, View } from "@tarojs/components";
import { t } from "@core/copy/zh-CN";
import { Shell } from "../../ui";

function Bullets(props: { items: string[] }) {
  return (
    <View className="prose-list">
      {props.items.map((item) => <Text className="prose-li" key={item}>{item}</Text>)}
    </View>
  );
}

export default function PrivacyPage() {
  return (
    <Shell title={t("helpPrivacy")} help>
      <View className="prose">
        <Text className="prose-title">{t("privacyAccount")}</Text>
        <Text className="prose-p">{t("privacyAccountBody")}</Text>
        <Text className="prose-title">{t("privacyFiles")}</Text>
        <Bullets items={[t("privacyFiles1"), t("privacyFiles2")]} />
        {FEATURE_CONVERT ? (
          <View>
            <Text className="prose-title">{t("privacyConvert")}</Text>
            <Bullets items={[t("privacyConvert1"), t("privacyConvert2"), t("privacyConvert3")]} />
          </View>
        ) : null}
        <Text className="prose-title">{t("privacyNever")}</Text>
        <Bullets items={[t("privacyNever1"), t("privacyNever2")]} />
      </View>
    </Shell>
  );
}
