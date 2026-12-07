import { AuthSignupForm } from "@/components/auth-forms";
import { PageIntro } from "@/components/page-intro";
import { getAccess } from "@/lib/auth-access";
import { afterAuthPath, readMarketplaceMode, resolveMarketplaceMode } from "@/lib/marketplace-account";
import { getMarketplaceProfile } from "@/lib/marketplace-server";
import { isLang } from "@/lib/i18n";
import { pageMeta } from "@/lib/meta";
import { notFound, redirect } from "next/navigation";

const title = { en: "Create an account", zh: "建立帳號" };
const description = {
  en: "Request access to the imMBA back office.",
  zh: "申請國際經管後台的使用權限。",
};

export const dynamic = "force-dynamic";

export function generateMetadata({ params }: { params: Promise<{ lang: string }> }) {
  return pageMeta(params, title, description);
}

export default async function SignupPage({
  params,
  searchParams,
}: {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ account?: string }>;
}) {
  const { lang: raw } = await params;
  if (!isLang(raw)) notFound();
  const lang = raw;
  const account = (await searchParams).account === "seller" ? "seller" : "buyer";

  const access = await getAccess();
  if (access.status === "authenticated") {
    const profile = await getMarketplaceProfile(access.userId);
    const mode = resolveMarketplaceMode(access, profile, await readMarketplaceMode());
    redirect(afterAuthPath(lang, null, access, profile, mode));
  }

  return (
    <>
      <PageIntro
        lang={lang}
        eyebrow={{ en: "Back office", zh: "後台" }}
        title={{ en: "Create an account.", zh: "建立帳號。" }}
        lede={{
          en: "Choose buyer or seller. The marketplace opens as soon as the account is confirmed. Back-office tools still need a super admin.",
          zh: "請選擇買家或賣家。帳號確認後即可使用教材市集。後台工具仍需超級管理員核准。",
        }}
      />
      <AuthSignupForm lang={lang} accountType={account} />
    </>
  );
}
