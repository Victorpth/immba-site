import "server-only";

import { isStaff, type Access } from "@/lib/auth-access";
import { safeNextPath } from "@/lib/auth-path";
import { cookies } from "next/headers";

type MarketplaceRole = "buyer" | "seller" | "both";
type AccountProfile = { role: MarketplaceRole } | null;

export type MarketplaceMode = "buyer" | "seller";

export const marketplaceModeCookie = "immba-marketplace-mode";

export function canBuy(profile: AccountProfile) {
  return profile?.role === "buyer" || profile?.role === "both";
}

export function canSell(profile: AccountProfile) {
  return profile?.role === "seller" || profile?.role === "both";
}

export function modeSwitchVisible(access: Access, profile: AccountProfile) {
  if (!profile) return false;
  return profile.role === "both" || isStaff(access);
}

export async function readMarketplaceMode(): Promise<MarketplaceMode | null> {
  const jar = await cookies();
  const value = jar.get(marketplaceModeCookie)?.value;
  return value === "seller" || value === "buyer" ? value : null;
}

export function resolveMarketplaceMode(
  access: Access,
  profile: AccountProfile,
  cookieMode: MarketplaceMode | null,
): MarketplaceMode | null {
  if (!profile) return null;
  if (profile.role === "buyer" && !isStaff(access)) return "buyer";
  if (profile.role === "seller" && !isStaff(access)) return "seller";
  if (cookieMode) return cookieMode;
  return profile.role === "seller" && isStaff(access) ? "seller" : "buyer";
}

export function marketplaceHome(lang: string, mode: MarketplaceMode) {
  return mode === "seller" ? `/${lang}/marketplace/selling` : `/${lang}/marketplace`;
}

function sellerPath(path: string) {
  return (
    path.includes("/marketplace/selling") ||
    path.includes("/marketplace/new") ||
    /\/marketplace\/[^/]+\/edit$/.test(path)
  );
}

export function afterAuthPath(
  lang: string,
  requested: string | null | undefined,
  access: Access,
  profile: AccountProfile,
  mode: MarketplaceMode | null,
) {
  const next = safeNextPath(requested);
  const staff = isStaff(access);
  if (next?.startsWith(`/${lang}/admin`)) return staff ? next : `/${lang}/pending`;
  if (!profile || !mode) return staff ? `/${lang}/admin/faculty` : `/${lang}/pending`;
  if (next?.startsWith(`/${lang}/`)) {
    if (sellerPath(next)) return next;
    if (next.includes("/marketplace/orders")) return canBuy(profile) ? next : marketplaceHome(lang, mode);
    return next;
  }
  return marketplaceHome(lang, mode);
}
