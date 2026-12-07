import { MarketplaceAccountBar } from "@/components/marketplace-account-bar";
import { isLang, type Lang } from "@/lib/i18n";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function MarketplaceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!isLang(lang)) notFound();
  return (
    <>
      <MarketplaceAccountBar lang={lang as Lang} />
      {children}
    </>
  );
}
