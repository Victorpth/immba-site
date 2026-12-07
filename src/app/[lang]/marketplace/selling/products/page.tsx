import { MarketplaceDenied } from "@/components/marketplace-denied";
import { MarketplacePhoto } from "@/components/marketplace-photo";
import { PageIntro } from "@/components/page-intro";
import { TextLink } from "@/components/site-links";
import { getAccess } from "@/lib/auth-access";
import { isLang, tx, withLang } from "@/lib/i18n";
import { canSell } from "@/lib/marketplace-account";
import { formatTwd, stockLabel } from "@/lib/marketplace-record";
import { getMarketplaceProfile, listOwnListings } from "@/lib/marketplace-server";
import { pageMeta } from "@/lib/meta";
import { notFound, redirect } from "next/navigation";

const title = { en: "My products", zh: "我的商品" };
const description = {
  en: "The books and materials you are selling, including sold-out and removed listings.",
  zh: "你正在出售的書籍與教材，包含已售完與已下架的刊登。",
};

export const dynamic = "force-dynamic";

export function generateMetadata({ params }: { params: Promise<{ lang: string }> }) {
  return pageMeta(params, title, description);
}

export default async function SellerProductsPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang: raw } = await params;
  if (!isLang(raw)) notFound();
  const lang = raw;
  const access = await getAccess();
  if (access.status !== "authenticated") {
    redirect(`/${lang}/login?next=${encodeURIComponent(`/${lang}/marketplace/selling/products`)}`);
  }
  const profile = await getMarketplaceProfile(access.userId);
  if (!canSell(profile)) return <MarketplaceDenied lang={lang} kind="seller" />;
  const listings = await listOwnListings(access.userId);

  return (
    <>
      <PageIntro
        lang={lang}
        eyebrow={{ en: "Marketplace", zh: "教材市集" }}
        title={{ en: "My products.", zh: "我的商品。" }}
        lede={{
          en: "Edit a listing to change its price or the copies still in stock. Zero means sold out and buyers cannot order it.",
          zh: "編輯刊登可修改價格或剩餘數量。數量為 0 表示已售完，買家不能下單。",
        }}
      />
      <section className="site-wrap py-10">
        {listings.length === 0 ? (
          <p className="text-sm text-muted-foreground">{tx(lang, { en: "You have no products yet.", zh: "你還沒有商品。" })}</p>
        ) : (
          <ul className="grid gap-4">
            {listings.map((listing) => {
              const name = lang === "zh" ? listing.title_zh : listing.title_en;
              return (
                <li key={listing.id} className="flex gap-4 rounded-2xl border border-border bg-cream p-4">
                  <MarketplacePhoto src={listing.image_url} alt={name} className="h-20 w-20 rounded-xl object-cover" />
                  <div>
                    <p className="font-semibold text-ink">{name}</p>
                    <p className="mt-1 text-sm text-ink">
                      {formatTwd(listing.price_twd)}
                      {" · "}
                      {tx(lang, stockLabel(listing.quantity))}
                      {listing.status === "removed" ? tx(lang, { en: " · Removed", zh: " · 已下架" }) : ""}
                    </p>
                    <p className="mt-2">
                      <TextLink href={withLang(lang, `/marketplace/${listing.id}/edit`)}>
                        {tx(lang, { en: "Edit", zh: "編輯" })}
                      </TextLink>
                    </p>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
