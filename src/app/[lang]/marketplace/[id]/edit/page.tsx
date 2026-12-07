import { MarketplaceDenied } from "@/components/marketplace-denied";
import { MarketplaceListingForm } from "@/components/marketplace-listing-form";
import { PageIntro } from "@/components/page-intro";
import { getAccess } from "@/lib/auth-access";
import { isLang } from "@/lib/i18n";
import { canSell } from "@/lib/marketplace-account";
import { isListingId } from "@/lib/marketplace-record";
import { getListing, getMarketplaceProfile } from "@/lib/marketplace-server";
import { pageMeta } from "@/lib/meta";
import { notFound, redirect } from "next/navigation";

const title = { en: "Edit listing", zh: "編輯刊登" };
const description = {
  en: "Update your marketplace listing, including how many copies remain.",
  zh: "修改你的教材市集刊登，包括剩餘數量。",
};

export const dynamic = "force-dynamic";

export function generateMetadata({ params }: { params: Promise<{ lang: string; id: string }> }) {
  return pageMeta(params, title, description);
}

export default async function EditListingPage({ params }: { params: Promise<{ lang: string; id: string }> }) {
  const { lang: raw, id } = await params;
  if (!isLang(raw) || !isListingId(id)) notFound();
  const lang = raw;
  const access = await getAccess();

  if (access.status !== "authenticated") {
    redirect(`/${lang}/login?next=${encodeURIComponent(`/${lang}/marketplace/${id}/edit`)}`);
  }

  const listing = await getListing(id);
  if (!listing) notFound();
  const profile = await getMarketplaceProfile(access.userId);
  if (!canSell(profile) || listing.seller_id !== access.userId) return <MarketplaceDenied lang={lang} kind="owner" />;

  return (
    <>
      <PageIntro
        lang={lang}
        eyebrow={{ en: "Marketplace", zh: "教材市集" }}
        title={{ en: "Edit your listing.", zh: "編輯你的刊登。" }}
        lede={{
          en: "Change the price or the number still in stock. Removed listings stay off the public page.",
          zh: "可修改價格或剩餘庫存。下架後不會出現在公開頁面。",
        }}
      />
      <MarketplaceListingForm lang={lang} mode="update" listing={listing} needsProfile={false} />
    </>
  );
}
