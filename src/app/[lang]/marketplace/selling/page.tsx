import { MarketplaceDenied } from "@/components/marketplace-denied";
import { MarketplaceMe } from "@/components/marketplace-me";
import { PageIntro } from "@/components/page-intro";
import { getAccess } from "@/lib/auth-access";
import { isLang } from "@/lib/i18n";
import { canSell } from "@/lib/marketplace-account";
import { getMarketplaceProfile } from "@/lib/marketplace-server";
import { pageMeta } from "@/lib/meta";
import { notFound, redirect } from "next/navigation";

const title = { en: "Seller home", zh: "賣家首頁" };
const description = {
  en: "See what needs payment, packing, or completion.",
  zh: "查看待確認付款、待出貨與待完成的訂單。",
};

export const dynamic = "force-dynamic";

export function generateMetadata({ params }: { params: Promise<{ lang: string }> }) {
  return pageMeta(params, title, description);
}

export default async function SellingHomePage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang: raw } = await params;
  if (!isLang(raw)) notFound();
  const lang = raw;
  const access = await getAccess();
  if (access.status !== "authenticated") {
    redirect(`/${lang}/login?next=${encodeURIComponent(`/${lang}/marketplace/selling`)}`);
  }
  const profile = await getMarketplaceProfile(access.userId);
  if (!canSell(profile)) return <MarketplaceDenied lang={lang} kind="seller" />;

  return (
    <>
      <PageIntro
        lang={lang}
        eyebrow={{ en: "Marketplace", zh: "教材市集" }}
        title={{ en: "Seller home.", zh: "賣家首頁。" }}
        lede={{
          en: "Open Incoming orders and move each sale one step: confirm payment, mark it ready, mark it shipped, then complete it.",
          zh: "打開「收到的訂單」，每筆銷售一次只前進一步：確認付款、待出貨、已出貨，然後完成。",
        }}
      />
      <MarketplaceMe lang={lang} scope="dashboard" />
    </>
  );
}
