import { Text, View } from "@tarojs/components";
import { t } from "@core/copy/zh-CN";
import { Shell } from "../../ui";

function Row(props: { name: string; value: string; note?: string; tag?: "ok" | "warn" }) {
  return (
    <View className="fr">
      <Text className="fr-k">{props.name}</Text>
      <View className="fr-v">
        {props.tag ? <Text className={`tag ${props.tag}`} style={{ margin: 0 }}>{props.value}</Text> : <Text>{props.value}</Text>}
        {props.note ? <Text className="fr-note">{props.note}</Text> : null}
      </View>
    </View>
  );
}

export default function FormatsPage() {
  return (
    <Shell title={t("helpFormats")} help>
      <View className="sect" style={{ marginTop: "8px" }}><Text>{t("formatsTransfer")}</Text></View>
      <View className="ftable">
        <Row name={"MOBI\nPRC"} value={t("formatsOk")} tag="ok" />
        <Row name={"AZW3\nAZW"} value={t("formatsOk")} tag="ok" note={t("formatsAzw")} />
        <Row name="TXT" value={t("formatsOk")} tag="ok" />
        <Row name={"EPUB\nPDF"} value={t("formatsNo")} tag="warn" note={t("formatsEpub")} />
        <Row name="其他" value={t("formatsOther")} />
      </View>
      <Text className="msg" style={{ margin: "10px 2px 0" }}>{t("formatsNote")}</Text>
      {FEATURE_CONVERT ? (
        <View>
          <View className="sect"><Text>{t("formatsConvert")}</Text></View>
          <View className="ftable">
            <Row name={t("formatsConvertIn")} value={t("formatsConvertInList")} note={t("formatsConvertInNote")} />
            <Row name={t("formatsConvertOut")} value={t("formatsConvertOutList")} note={t("formatsConvertOutNote")} />
            <Row name={t("formatsConvertNo")} value={t("formatsConvertNoList")} note={t("formatsConvertNoNote")} />
          </View>
          <Text className="msg" style={{ margin: "10px 2px 0" }}>{t("formatsConvertKeep")}</Text>
        </View>
      ) : null}
    </Shell>
  );
}
