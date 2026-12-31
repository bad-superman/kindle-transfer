import { Text, View } from "@tarojs/components";
import { t } from "@core/copy/zh-CN";
import { Shell } from "../../ui";

export default function FormatsPage() {
  return (
    <Shell title={t("helpFormats")} help>
      <View className="sect"><Text>{t("formatsTransfer")}</Text></View>
      <View className="ftable">
        <View className="fr"><Text>MOBI / PRC</Text><Text className="tag ok">{t("formatsOk")}</Text></View>
        <View className="fr"><Text>AZW3 / AZW</Text><View><Text className="tag ok">{t("formatsOk")}</Text><Text>{t("formatsAzw")}</Text></View></View>
        <View className="fr"><Text>TXT</Text><Text className="tag ok">{t("formatsOk")}</Text></View>
        <View className="fr"><Text>EPUB / PDF</Text><View><Text className="tag warn">{t("formatsNo")}</Text><Text>{t("formatsEpub")}</Text></View></View>
        <View className="fr"><Text>其他</Text><Text>{t("formatsOther")}</Text></View>
      </View>
      <Text className="msg">{t("formatsNote")}</Text>
      {FEATURE_CONVERT ? (
        <View>
          <View className="sect"><Text>{t("formatsConvert")}</Text></View>
          <Text className="msg">{t("formatsConvertNote")}</Text>
        </View>
      ) : null}
    </Shell>
  );
}
