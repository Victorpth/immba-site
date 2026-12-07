import { TextLink } from "@/components/site-links";
import { tx, withLang, type Lang } from "@/lib/i18n";

export function MarketplaceDenied({ lang, kind }: { lang: Lang; kind: "seller" | "buyer" | "owner" }) {
  const copy = {
    seller: {
      en: "This page is for sellers. A buyer account cannot add products or open incoming orders.",
      zh: "這個頁面只給賣家。買家帳號不能新增商品，也不能查看收到的訂單。",
    },
    buyer: {
      en: "This page is for buyers. A seller account cannot place an order until buying is turned on.",
      zh: "這個頁面只給買家。賣家帳號要先開啟購買，才能下單。",
    },
    owner: {
      en: "This listing belongs to another seller. You can see it on the market, but you cannot edit it.",
      zh: "這則刊登屬於另一位賣家。你可以在市集查看，但不能編輯。",
    },
  }[kind];
  return (
    <section className="site-wrap py-14">
      <p className="max-w-2xl text-sm text-ink">{tx(lang, copy)}</p>
      <p className="mt-4">
        <TextLink href={withLang(lang, "/marketplace")}>{tx(lang, { en: "Back to the market", zh: "返回市集" })}</TextLink>
      </p>
    </section>
  );
}
