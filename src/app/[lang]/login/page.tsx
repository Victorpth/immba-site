import { AuthLoginForm } from "@/components/auth-forms";
import { PageIntro } from "@/components/page-intro";
import { getAccess } from "@/lib/auth-access";
import { safeNextPath } from "@/lib/auth-path";
import { afterAuthPath, readMarketplaceMode, resolveMarketplaceMode } from "@/lib/marketplace-account";
import { getMarketplaceProfile } from "@/lib/marketplace-server";
import { isLang } from "@/lib/i18n";
import { pageMeta } from "@/lib/meta";
import { notFound, redirect } from "next/navigation";

const title = { en: "Sign in", zh: "登入" };
const description = {
  en: "Sign in to the imMBA back office.",
  zh: "登入國際經管後台。",
};

export const dynamic = "force-dynamic";

export function generateMetadata({ params }: { params: Promise<{ lang: string }> }) {
  return pageMeta(params, title, description);
}

export default async function LoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { lang: raw } = await params;
  if (!isLang(raw)) notFound();
  const lang = raw;
  const query = await searchParams;
  const next = safeNextPath(query.next);
  const sellerDoor = Boolean(next?.includes("/marketplace/selling") || next?.includes("/marketplace/new"));
  const buyerDoor = Boolean(next?.includes("/marketplace") && !sellerDoor);

  const access = await getAccess();
  if (access.status === "authenticated") {
    const profile = await getMarketplaceProfile(access.userId);
    const mode = resolveMarketplaceMode(access, profile, await readMarketplaceMode());
    redirect(afterAuthPath(lang, next, access, profile, mode));
  }

  return (
    <>
      <PageIntro
        lang={lang}
        eyebrow={
          sellerDoor
            ? { en: "Seller", zh: "賣家" }
            : buyerDoor
              ? { en: "Buyer", zh: "買家" }
              : { en: "Back office", zh: "後台" }
        }
        title={
          sellerDoor
            ? { en: "Sign in as a seller.", zh: "以賣家身分登入。" }
            : buyerDoor
              ? { en: "Sign in as a buyer.", zh: "以買家身分登入。" }
              : { en: "Sign in.", zh: "登入。" }
        }
        lede={
          sellerDoor
            ? {
                en: "A seller account opens your products, incoming orders, and sales. A buyer account is refused here.",
                zh: "賣家帳號會開啟你的商品、收到的訂單與銷售紀錄。買家帳號在這裡會被拒絕。",
              }
            : buyerDoor
              ? {
                  en: "A buyer account opens the cart and your orders. A seller account does not get those tools.",
                  zh: "買家帳號會開啟購物車與你的訂單。賣家帳號不會進入這些功能。",
                }
              : {
                  en: "Faculty tools stay limited to approved staff.",
                  zh: "師資工具仍只開放給已核准的人員。",
                }
        }
      />
      <AuthLoginForm
        lang={lang}
        next={next}
        callbackFailed={query.error === "auth"}
        demoDoor={sellerDoor ? "seller" : buyerDoor ? "buyer" : null}
      />
    </>
  );
}
