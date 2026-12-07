import { getAccess } from "@/lib/auth-access";
import { isLang } from "@/lib/i18n";
import { marketplaceHome, readMarketplaceMode, resolveMarketplaceMode } from "@/lib/marketplace-account";
import { getMarketplaceProfile } from "@/lib/marketplace-server";
import { pageMeta } from "@/lib/meta";
import { notFound, redirect } from "next/navigation";

const title = { en: "Orders", zh: "訂單" };
const description = { en: "Open the buyer or seller order page.", zh: "前往買家或賣家的訂單頁。" };

export const dynamic = "force-dynamic";

export function generateMetadata({ params }: { params: Promise<{ lang: string }> }) {
  return pageMeta(params, title, description);
}

export default async function MarketplaceMePage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang: raw } = await params;
  if (!isLang(raw)) notFound();
  const lang = raw;
  const access = await getAccess();
  if (access.status !== "authenticated") {
    redirect(`/${lang}/login?next=${encodeURIComponent(`/${lang}/marketplace/me`)}`);
  }
  const profile = await getMarketplaceProfile(access.userId);
  const mode = resolveMarketplaceMode(access, profile, await readMarketplaceMode());
  if (mode === "buyer") redirect(`/${lang}/marketplace/orders`);
  if (mode === "seller") redirect(`/${lang}/marketplace/selling`);
  redirect(marketplaceHome(lang, "buyer"));
}
