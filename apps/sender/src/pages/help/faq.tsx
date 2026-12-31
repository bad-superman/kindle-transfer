import { useState } from "react";
import { Text, View } from "@tarojs/components";
import { t } from "@core/copy/zh-CN";
import { Icon } from "../../icons";
import { Shell } from "../../ui";

export default function FaqPage() {
  const [open, setOpen] = useState<number | null>(0);
  const items = FEATURE_CONVERT
    ? [
        [t("faqEpubQ"), t("faqEpubAConvert")],
        [t("faqDownloadQ"), t("faqDownloadA")],
        [t("faqCodeQ"), t("faqCodeA")],
        [t("faqMissingQ"), t("faqMissingA")],
        [t("faqKeepQ"), t("faqKeepAConvert")],
        [t("faqFailQ"), t("faqFailA")],
      ]
    : [
        [t("faqEpubQ"), t("faqEpubA")],
        [t("faqCodeQ"), t("faqCodeA")],
        [t("faqMissingQ"), t("faqMissingA")],
        [t("faqKeepQ"), t("faqKeepA")],
      ];
  return (
    <Shell title={t("helpFaq")} help>
      <View className="gap-s" />
      {items.map((item, index) => (
        <View className={open === index ? "faq open" : "faq"} key={item[0]}>
          <View className="faq-q" onClick={() => setOpen(open === index ? null : index)}>
            <Text>{item[0]}</Text>
            <Icon name="down" className="faq-chev" />
          </View>
          {open === index ? <Text className="faq-a">{item[1]}</Text> : null}
        </View>
      ))}
    </Shell>
  );
}
