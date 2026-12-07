import { MarketplaceDenied } from "@/components/marketplace-denied";
import { MarketplaceListingForm } from "@/components/marketplace-listing-form";
import { PageIntro } from "@/components/page-intro";
import { getAccess } from "@/lib/auth-access";
import { isLang } from "@/lib/i18n";
import { canSell } from "@/lib/marketplace-account";
import { getMarketplaceProfile } from "@/lib/marketplace-server";
import { pageMeta } from "@/lib/meta";
import { notFound, redirect } from "next/navigation";

const title = { en: "Sell a book", zh: "出售教材" };
const description = {
  en: "Publish a book or course material for sale on the imMBA marketplace.",
  zh: "在國際經管教材市集刊登書籍或上課教材。",
};

export const dynamic = "force-dynamic";

export function generateMetadata({ params }: { params: Promise<{ lang: string }> }) {
  return pageMeta(params, title, description);
}

export default async function NewListingPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang: raw } = await params;
  if (!isLang(raw)) notFound();
  const lang = raw;
  const access = await getAccess();

  if (access.status !== "authenticated") {
    redirect(`/${lang}/login?next=${encodeURIComponent(`/${lang}/marketplace/new`)}`);
  }

  const profile = await getMarketplaceProfile(access.userId);
  if (profile && !canSell(profile)) return <MarketplaceDenied lang={lang} kind="seller" />;

  return (
    <>
      <PageIntro
        lang={lang}
        eyebrow={{ en: "Marketplace", zh: "教材市集" }}
        title={{ en: "Sell a book or course material.", zh: "出售書籍或上課教材。" }}
        lede={{
          en: "Required fields must be filled. Price and quantity are whole numbers. The listing then appears on the market.",
          zh: "必填欄位都要填。價格和數量必須是整數。刊登後會出現在市集。",
        }}
      />
      <MarketplaceListingForm lang={lang} mode="create" listing={null} needsProfile={!profile} />
    </>
  );
}
