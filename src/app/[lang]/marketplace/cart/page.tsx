import { CurrencyBar } from "@/components/currency-bar";
import { MarketplaceCart } from "@/components/marketplace-cart";
import { PageIntro } from "@/components/page-intro";
import { getAccess } from "@/lib/auth-access";
import { isLang, tx } from "@/lib/i18n";
import { enableMarketplaceBuying } from "@/lib/marketplace-actions";
import { canBuy } from "@/lib/marketplace-account";
import { getMarketplaceProfile } from "@/lib/marketplace-server";
import { pageMeta } from "@/lib/meta";
import { notFound } from "next/navigation";

const title = { en: "Cart", zh: "購物車" };
const description = {
  en: "Review books in the cart, choose delivery, and place one order per seller.",
  zh: "確認購物車中的書籍、選擇運送方式，並為每位賣家各成立一筆訂單。",
};

export const dynamic = "force-dynamic";

export function generateMetadata({ params }: { params: Promise<{ lang: string }> }) {
  return pageMeta(params, title, description);
}

export default async function CartPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang: raw } = await params;
  if (!isLang(raw)) notFound();
  const access = await getAccess();
  const profile = access.status === "authenticated" ? await getMarketplaceProfile(access.userId) : null;
  const sellerOnly = Boolean(profile && !canBuy(profile));

  return (
    <>
      <PageIntro
        lang={raw}
        eyebrow={{ en: "Marketplace", zh: "教材市集" }}
        title={{ en: "Cart.", zh: "購物車。" }}
        lede={{
          en: "Pickup is free. Type a meeting address, or click the map. Choose a date and the forecast appears. Click another day to change the meeting date. Home delivery is NT$80.",
          zh: "面交免費。可輸入面交地址，或點地圖選點。選好日期後會顯示天氣預報。可再點另一天更改面交日期。宅配 80 元。",
        }}
      />
      {sellerOnly ? (
        <section className="site-wrap max-w-3xl py-14">
          <p className="text-sm text-ink">
            {tx(raw, {
              en: "This account sells. It cannot use the cart until you add buying. That changes the role to both, and only happens if you choose it here.",
              zh: "這個帳號是賣家。要先開啟購買才能使用購物車。按下後角色會變成買賣皆可，而且只有你在這裡選擇才會變更。",
            })}
          </p>
          <form action={enableMarketplaceBuying} className="mt-4">
            <input type="hidden" name="lang" value={raw} />
            <button type="submit" className="inline-flex h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground">
              {tx(raw, { en: "Add buying to this account", zh: "為此帳號開啟購買" })}
            </button>
          </form>
        </section>
      ) : (
        <>
          <div className="site-wrap max-w-3xl pt-10">
            <CurrencyBar />
          </div>
          <MarketplaceCart lang={raw} />
        </>
      )}
    </>
  );
}
