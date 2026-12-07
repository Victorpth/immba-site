import { MarketplaceBell } from "@/components/marketplace-bell";
import { ActionLink, TextLink } from "@/components/site-links";
import { getAccess } from "@/lib/auth-access";
import { tx, withLang, type Lang } from "@/lib/i18n";
import { signInMarketplaceDemo, signOut } from "@/lib/auth-actions";
import { setMarketplaceMode } from "@/lib/marketplace-actions";
import { canBuy, modeSwitchVisible, readMarketplaceMode, resolveMarketplaceMode } from "@/lib/marketplace-account";
import { getMarketplaceProfile } from "@/lib/marketplace-server";

export async function MarketplaceAccountBar({ lang }: { lang: Lang }) {
  const access = await getAccess();
  const profile = access.status === "authenticated" ? await getMarketplaceProfile(access.userId) : null;
  const mode = resolveMarketplaceMode(access, profile, await readMarketplaceMode());
  const showSwitch = access.status === "authenticated" && modeSwitchVisible(access, profile);
  const signedIn = access.status === "authenticated";
  const seller = mode === "seller";
  const buyerLogin = withLang(lang, `/login?next=${encodeURIComponent(`/${lang}/marketplace`)}`);
  const sellerLogin = withLang(lang, `/login?next=${encodeURIComponent(`/${lang}/marketplace/selling`)}`);

  return (
    <nav className="site-wrap flex flex-wrap items-center gap-x-4 gap-y-3 pt-8" aria-label={tx(lang, { en: "Marketplace account", zh: "教材市集帳號" })}>
      {signedIn && profile ? (
        <p className="w-full text-sm text-ink">
          {seller
            ? tx(lang, {
                en: "Seller account. You list products, receive orders, and keep the sales record.",
                zh: "賣家帳號。你可以刊登商品、接收訂單，並查看銷售紀錄。",
              })
            : tx(lang, {
                en: "Buyer account. You use the cart, place orders, and follow each status.",
                zh: "買家帳號。你可以使用購物車、下單，並查看每個狀態。",
              })}
        </p>
      ) : null}
      {!signedIn ? (
        <div className="grid w-full gap-4 sm:grid-cols-2">
          <article className="rounded-2xl border border-border bg-cream p-5">
            <h2 className="text-2xl text-ink">{tx(lang, { en: "Buyer", zh: "買家" })}</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {tx(lang, {
                en: "Cart, orders, and status updates. This account cannot list products.",
                zh: "購物車、訂單與狀態更新。這個帳號不能刊登商品。",
              })}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <form action={signInMarketplaceDemo}>
                <input type="hidden" name="lang" value={lang} />
                <input type="hidden" name="role" value="buyer" />
                <button type="submit" className="inline-flex h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground">
                  {tx(lang, { en: "Open the buyer interface", zh: "開啟買家介面" })}
                </button>
              </form>
              <TextLink href={buyerLogin}>{tx(lang, { en: "Sign in as a buyer", zh: "以買家身分登入" })}</TextLink>
            </div>
          </article>
          <article className="rounded-2xl border border-border bg-cream p-5">
            <h2 className="text-2xl text-ink">{tx(lang, { en: "Seller", zh: "賣家" })}</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              {tx(lang, {
                en: "Your products, incoming orders, and sales. This account cannot use the cart.",
                zh: "你的商品、收到的訂單與銷售紀錄。這個帳號不能使用購物車。",
              })}
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <form action={signInMarketplaceDemo}>
                <input type="hidden" name="lang" value={lang} />
                <input type="hidden" name="role" value="seller" />
                <button type="submit" className="inline-flex h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground">
                  {tx(lang, { en: "Open the seller interface", zh: "開啟賣家介面" })}
                </button>
              </form>
              <TextLink href={sellerLogin}>{tx(lang, { en: "Sign in as a seller", zh: "以賣家身分登入" })}</TextLink>
            </div>
          </article>
        </div>
      ) : null}
      <TextLink href={withLang(lang, "/marketplace")}>{tx(lang, { en: "Market", zh: "市集" })}</TextLink>
      {seller ? (
        <>
          <TextLink href={withLang(lang, "/marketplace/selling/products")}>{tx(lang, { en: "My products", zh: "我的商品" })}</TextLink>
          <TextLink href={withLang(lang, "/marketplace/selling/orders")}>{tx(lang, { en: "Incoming orders", zh: "收到的訂單" })}</TextLink>
          <TextLink href={withLang(lang, "/marketplace/selling/sales")}>{tx(lang, { en: "Sales records", zh: "銷售紀錄" })}</TextLink>
          <ActionLink href={withLang(lang, "/marketplace/new")}>{tx(lang, { en: "Add product", zh: "新增商品" })}</ActionLink>
        </>
      ) : (
        <>
          <TextLink href={withLang(lang, "/marketplace/cart")}>{tx(lang, { en: "Cart", zh: "購物車" })}</TextLink>
          {access.status === "authenticated" && profile && canBuy(profile) ? (
            <TextLink href={withLang(lang, "/marketplace/orders")}>{tx(lang, { en: "My orders", zh: "我的訂單" })}</TextLink>
          ) : null}
        </>
      )}
      {signedIn && mode ? <MarketplaceBell lang={lang} mode={mode} /> : null}
      {signedIn ? (
        <form action={signOut}>
          <input type="hidden" name="lang" value={lang} />
          <button type="submit" className="text-sm font-semibold text-ink underline underline-offset-4">
            {tx(lang, { en: "Sign out", zh: "登出" })}
          </button>
        </form>
      ) : null}
      {showSwitch && mode ? (
        <form action={setMarketplaceMode} className="flex items-center gap-2">
          <input type="hidden" name="lang" value={lang} />
          <input type="hidden" name="mode" value={mode === "seller" ? "buyer" : "seller"} />
          <button type="submit" className="text-sm font-semibold text-ink underline underline-offset-4">
            {mode === "seller"
              ? tx(lang, { en: "Buyer mode", zh: "買家模式" })
              : tx(lang, { en: "Seller mode", zh: "賣家模式" })}
          </button>
        </form>
      ) : null}
    </nav>
  );
}
