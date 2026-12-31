import { useState } from "react";
import { Text, View } from "@tarojs/components";
import { t } from "@core/copy/zh-CN";
import { Shell } from "../../ui";

export default function FaqPage() {
  const [open, setOpen] = useState<number | null>(null);
  const items = [
    [t("faqEpubQ"), FEATURE_CONVERT ? t("faqEpubAConvert") : t("faqEpubA")],
    [t("faqCodeQ"), t("faqCodeA")],
    [t("faqMissingQ"), t("faqMissingA")],
    [t("faqKeepQ"), t("faqKeepA")],
    ...(FEATURE_CONVERT ? [[t("faqDownloadQ"), t("faqDownloadA")]] : []),
  ];
  return (
    <Shell title={t("helpFaq")} help>
      {items.map((item, index) => (
        <View className={open === index ? "faq open" : "faq"} key={item[0]}>
          <View className="faq-q" onClick={() => setOpen(open === index ? null : index)}><Text>{item[0]}</Text></View>
          {open === index ? <Text className="faq-a">{item[1]}</Text> : null}
        </View>
      ))}
    </Shell>
  );
}
