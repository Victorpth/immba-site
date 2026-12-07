import { MarketplaceDenied } from "@/components/marketplace-denied";
import { MarketplaceMe } from "@/components/marketplace-me";
import { PageIntro } from "@/components/page-intro";
import { getAccess } from "@/lib/auth-access";
import { isLang } from "@/lib/i18n";
import { canSell } from "@/lib/marketplace-account";
import { getMarketplaceProfile } from "@/lib/marketplace-server";
import { pageMeta } from "@/lib/meta";
import { notFound, redirect } from "next/navigation";

const title = { en: "Sales records", zh: "銷售紀錄" };
const description = {
  en: "Completed sales, order count, and monthly item revenue.",
  zh: "已完成的銷售、訂單數，以及每月商品收入。",
};

export const dynamic = "force-dynamic";

export function generateMetadata({ params }: { params: Promise<{ lang: string }> }) {
  return pageMeta(params, title, description);
}

export default async function SalesPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang: raw } = await params;
  if (!isLang(raw)) notFound();
  const lang = raw;
  const access = await getAccess();
  if (access.status !== "authenticated") {
    redirect(`/${lang}/login?next=${encodeURIComponent(`/${lang}/marketplace/selling/sales`)}`);
  }
  const profile = await getMarketplaceProfile(access.userId);
  if (!canSell(profile)) return <MarketplaceDenied lang={lang} kind="seller" />;

  return (
    <>
      <PageIntro
        lang={lang}
        eyebrow={{ en: "Marketplace", zh: "教材市集" }}
        title={{ en: "Sales records.", zh: "銷售紀錄。" }}
        lede={{
          en: "Revenue is the item subtotal of completed orders in the selected month, Taipei time. The NT$80 delivery fee is not included. Export CSV uses the same rows.",
          zh: "收入是所選月份（台北時間）已完成訂單的商品小計，不含 80 元運費。匯出的 CSV 使用同一批訂單。",
        }}
      />
      <MarketplaceMe lang={lang} scope="sales" />
    </>
  );
}
