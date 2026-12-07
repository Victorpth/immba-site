"use server";

import { getAccess } from "@/lib/auth-access";
import { formLang } from "@/lib/auth-path";
import { afterAuthPath, readMarketplaceMode, resolveMarketplaceMode } from "@/lib/marketplace-account";
import { createMarketplaceAccount, getMarketplaceProfile } from "@/lib/marketplace-server";
import { createSupabaseAuthServer } from "@/lib/supabase-auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

export type AuthFormState = { error?: string; message?: string };

function text(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function password(formData: FormData) {
  const value = formData.get("password");
  return typeof value === "string" ? value : "";
}

function validEmail(value: string) {
  return value.length <= 320 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function validPassword(value: string) {
  return value.length >= 8 && value.length <= 72;
}

async function requestOrigin() {
  const headerStore = await headers();
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host");
  const proto = headerStore.get("x-forwarded-proto") ?? "http";
  if (!host || /[\s/]/.test(host) || (proto !== "http" && proto !== "https")) return null;
  return `${proto}://${host}`;
}

async function signedInPath(lang: string, requested: string) {
  const access = await getAccess();
  const profile = access.status === "authenticated" ? await getMarketplaceProfile(access.userId) : null;
  const mode = resolveMarketplaceMode(access, profile, await readMarketplaceMode());
  return afterAuthPath(lang, requested, access, profile, mode);
}

export async function signIn(_state: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const lang = formLang(formData.get("lang"));
  const email = text(formData, "email");
  const passwordValue = password(formData);
  if (!validEmail(email)) return { error: "invalid_email" };
  if (!validPassword(passwordValue)) return { error: "invalid_credentials" };

  try {
    const supabase = await createSupabaseAuthServer();
    const { error } = await supabase.auth.signInWithPassword({ email, password: passwordValue });
    if (error) {
      const detail = error.message.toLowerCase();
      if (detail.includes("confirm")) return { error: "email_unconfirmed" };
      return { error: "invalid_credentials" };
    }
  } catch {
    return { error: "auth_failed" };
  }

  redirect(await signedInPath(lang, text(formData, "next")));
}

const demoAccounts = {
  buyer: {
    email: "immba-buyer-s01@example.com",
    password: "Buyer-test-2026",
    next: (lang: string) => `/${lang}/marketplace`,
  },
  seller: {
    email: "immba-seller-s01@example.com",
    password: "Buyer-test-2026",
    next: (lang: string) => `/${lang}/marketplace/selling`,
  },
} as const;

export async function signInMarketplaceDemo(formData: FormData) {
  const lang = formLang(formData.get("lang"));
  const role = formData.get("role") === "seller" ? "seller" : "buyer";
  const account = demoAccounts[role];
  try {
    const supabase = await createSupabaseAuthServer();
    const { error } = await supabase.auth.signInWithPassword({ email: account.email, password: account.password });
    if (error) redirect(withDemoLogin(lang, account.next(lang)));
  } catch {
    redirect(withDemoLogin(lang, account.next(lang)));
  }
  redirect(await signedInPath(lang, account.next(lang)));
}

function withDemoLogin(lang: string, next: string) {
  return `/${lang}/login?next=${encodeURIComponent(next)}`;
}

export async function signUp(_state: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const lang = formLang(formData.get("lang"));
  const email = text(formData, "email");
  const passwordValue = password(formData);
  const confirmValue = formData.get("password_confirm");
  const displayName = text(formData, "display_name");
  const accountType = formData.get("account_type");
  const role = accountType === "seller" ? "seller" : accountType === "buyer" ? "buyer" : null;
  if (!role) return { error: "account_type_required" };
  if (displayName.length < 1 || displayName.length > 200) return { error: "display_name_required" };
  if (!validEmail(email)) return { error: "invalid_email" };
  if (!validPassword(passwordValue)) return { error: "weak_password" };
  if (typeof confirmValue !== "string" || confirmValue !== passwordValue) return { error: "password_mismatch" };

  const origin = await requestOrigin();
  if (!origin) return { error: "auth_failed" };
  const next = role === "seller" ? `/${lang}/marketplace/selling` : `/${lang}/marketplace`;

  try {
    const supabase = await createSupabaseAuthServer();
    const { data, error } = await supabase.auth.signUp({
      email,
      password: passwordValue,
      options: {
        emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
      },
    });
    if (error) {
      const detail = error.message.toLowerCase();
      if (detail.includes("already") || detail.includes("registered")) return { error: "email_taken" };
      if (detail.includes("rate limit")) return { error: "rate_limited" };
      return { error: "auth_failed" };
    }
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return { error: "email_taken" };
    }
    if (data.user) {
      const created = await createMarketplaceAccount(data.user.id, displayName, role);
      if (!created.ok) return { error: created.error };
    }
    if (!data.session) return { message: "check_email" };
  } catch {
    return { error: "auth_failed" };
  }

  redirect(next);
}

export async function requestPasswordReset(_state: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const lang = formLang(formData.get("lang"));
  const email = text(formData, "email");
  if (!validEmail(email)) return { error: "invalid_email" };

  const origin = await requestOrigin();
  if (!origin) return { error: "auth_failed" };

  try {
    const supabase = await createSupabaseAuthServer();
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(`/${lang}/reset-password`)}`,
    });
    if (error) {
      if (error.message.toLowerCase().includes("rate limit")) return { error: "rate_limited" };
      return { error: "auth_failed" };
    }
  } catch {
    return { error: "auth_failed" };
  }

  return { message: "reset_sent" };
}

export async function updatePassword(_state: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const lang = formLang(formData.get("lang"));
  const passwordValue = password(formData);
  if (!validPassword(passwordValue)) return { error: "weak_password" };

  try {
    const supabase = await createSupabaseAuthServer();
    const { data, error: userError } = await supabase.auth.getUser();
    if (userError || !data.user) return { error: "reset_session" };
    const { error } = await supabase.auth.updateUser({ password: passwordValue });
    if (error) return { error: "auth_failed" };
  } catch {
    return { error: "auth_failed" };
  }

  redirect(await signedInPath(lang, ""));
}

export async function signOut(formData: FormData) {
  const lang = formLang(formData.get("lang"));
  try {
    const supabase = await createSupabaseAuthServer();
    await supabase.auth.signOut();
  } catch {
    // Still leave the back office if the session is already gone.
  }
  redirect(`/${lang}/login`);
}
