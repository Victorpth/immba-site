import { MarketplaceMe } from "@/components/marketplace-me";
import { MarketplaceDenied } from "@/components/marketplace-denied";
import { PageIntro } from "@/components/page-intro";
import { getAccess } from "@/lib/auth-access";
import { isLang } from "@/lib/i18n";
import { canBuy } from "@/lib/marketplace-account";
import { getMarketplaceProfile } from "@/lib/marketplace-server";
import { pageMeta } from "@/lib/meta";
import { notFound, redirect } from "next/navigation";

const title = { en: "My orders", zh: "我的訂單" };
const description = {
  en: "Follow a purchase from payment through delivery.",
  zh: "從付款到收貨，查看一筆購買的進度。",
};

export const dynamic = "force-dynamic";

export function generateMetadata({ params }: { params: Promise<{ lang: string }> }) {
  return pageMeta(params, title, description);
}

export default async function BuyerOrdersPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang: raw } = await params;
  if (!isLang(raw)) notFound();
  const lang = raw;
  const access = await getAccess();
  if (access.status !== "authenticated") {
    redirect(`/${lang}/login?next=${encodeURIComponent(`/${lang}/marketplace/orders`)}`);
  }
  const profile = await getMarketplaceProfile(access.userId);
  if (!canBuy(profile)) return <MarketplaceDenied lang={lang} kind="buyer" />;

  return (
    <>
      <PageIntro
        lang={lang}
        eyebrow={{ en: "Marketplace", zh: "教材市集" }}
        title={{ en: "My orders.", zh: "我的訂單。" }}
        lede={{
          en: "Each status says what it means and what you do next. Payment happens outside this site.",
          zh: "每個狀態都會說明意思，以及你下一步要做什麼。付款在這個網站之外完成。",
        }}
      />
      <MarketplaceMe lang={lang} scope="buyer" />
    </>
  );
}
