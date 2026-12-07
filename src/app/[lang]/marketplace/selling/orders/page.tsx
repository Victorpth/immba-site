import { MarketplaceDenied } from "@/components/marketplace-denied";
import { MarketplaceMe } from "@/components/marketplace-me";
import { PageIntro } from "@/components/page-intro";
import { getAccess } from "@/lib/auth-access";
import { isLang } from "@/lib/i18n";
import { canSell } from "@/lib/marketplace-account";
import { getMarketplaceProfile } from "@/lib/marketplace-server";
import { pageMeta } from "@/lib/meta";
import { notFound, redirect } from "next/navigation";

const title = { en: "Incoming orders", zh: "收到的訂單" };
const description = {
  en: "Confirm payment and move each order one step toward completion.",
  zh: "確認付款，並把每筆訂單逐步推進到完成。",
};

export const dynamic = "force-dynamic";

export function generateMetadata({ params }: { params: Promise<{ lang: string }> }) {
  return pageMeta(params, title, description);
}

export default async function IncomingOrdersPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang: raw } = await params;
  if (!isLang(raw)) notFound();
  const lang = raw;
  const access = await getAccess();
  if (access.status !== "authenticated") {
    redirect(`/${lang}/login?next=${encodeURIComponent(`/${lang}/marketplace/selling/orders`)}`);
  }
  const profile = await getMarketplaceProfile(access.userId);
  if (!canSell(profile)) return <MarketplaceDenied lang={lang} kind="seller" />;

  return (
    <>
      <PageIntro
        lang={lang}
        eyebrow={{ en: "Marketplace", zh: "教材市集" }}
        title={{ en: "Incoming orders.", zh: "收到的訂單。" }}
        lede={{
          en: "Use the one button on an order. It moves that order to the next status and cannot skip a step.",
          zh: "每筆訂單只有一個按鈕。它會把訂單推到下一個狀態，不能跳步。",
        }}
      />
      <MarketplaceMe lang={lang} scope="incoming" />
    </>
  );
}
