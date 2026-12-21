"use client";

import { requestPasswordReset, signIn, signUp, updatePassword, type AuthFormState } from "@/lib/auth-actions";
import { tx, withLang, type Lang } from "@/lib/i18n";
import Link from "next/link";
import { useActionState, useState, type ReactNode } from "react";

const fieldClass =
  "mt-2 w-full rounded-xl border border-input bg-white px-3 py-2 text-sm text-ink outline-none focus:border-primary";

const teachingAccounts = [
  {
    role: "buyer" as const,
    email: "immba-buyer-s01@example.com",
    password: "Buyer-test-2026",
    label: { en: "Buyer", zh: "買家" },
  },
  {
    role: "seller" as const,
    email: "immba-seller-s01@example.com",
    password: "Buyer-test-2026",
    label: { en: "Seller", zh: "賣家" },
  },
];

const submitClass =
  "inline-flex h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/85 disabled:opacity-50";

const copy: Record<string, { en: string; zh: string }> = {
  invalid_credentials: { en: "That email or password is not right.", zh: "電子郵件或密碼不正確。" },
  invalid_email: { en: "Enter a valid email address.", zh: "請輸入有效的電子郵件。" },
  weak_password: { en: "Use a password of at least 8 characters.", zh: "密碼至少需要 8 個字元。" },
  password_mismatch: { en: "The two passwords do not match.", zh: "兩次輸入的密碼不相同。" },
  auth_failed: { en: "The request could not be completed. Try again.", zh: "這次無法完成，請再試一次。" },
  check_email: {
    en: "Check your email and open the confirmation link. The marketplace account is ready after that. Back-office tools still wait for a super admin.",
    zh: "請到信箱打開確認連結。確認後教材市集即可使用。後台工具仍需超級管理員核准。",
  },
  email_taken: { en: "That email is already used. Sign in, or reset the password.", zh: "這個電子郵件已經有人使用。請登入，或重設密碼。" },
  rate_limited: { en: "Too many emails were sent. Wait a little, then try again.", zh: "寄出的信太多了。請稍候再試。" },
  email_unconfirmed: { en: "Confirm the email before signing in. Open the link we sent, or request a new one.", zh: "登入前請先確認電子郵件。請打開我們寄出的連結，或重新取得。" },
  account_type_required: { en: "Choose buyer or seller.", zh: "請選擇買家或賣家。" },
  display_name_required: { en: "Enter the name other people will see.", zh: "請輸入其他人會看到的名稱。" },
  reset_sent: { en: "If that email has an account, a reset link is on its way.", zh: "如果這個信箱已有帳號，重設連結已經寄出。" },
  reset_session: { en: "Open the reset link from your email, then choose a new password.", zh: "請先打開信裡的重設連結，再設定新密碼。" },
  callback_failed: { en: "That sign-in link has expired. Request a new one.", zh: "這個連結已失效，請重新取得。" },
};

function notice(lang: Lang, state: AuthFormState) {
  const code = state.error ?? state.message;
  if (!code) return null;
  return tx(lang, copy[code] ?? copy.auth_failed);
}

function AuthFields({
  lang,
  next,
  state,
  pending,
  passwordLabel,
  passwordAutoComplete,
  demoDoor,
  children,
}: {
  lang: Lang;
  next?: string | null;
  state: AuthFormState;
  pending: boolean;
  passwordLabel?: { en: string; zh: string };
  passwordAutoComplete?: string;
  demoDoor?: "buyer" | "seller" | null;
  children: ReactNode;
}) {
  const text = notice(lang, state);
  const [email, setEmail] = useState("");
  const [secret, setSecret] = useState("");
  const [open, setOpen] = useState(false);
  const accounts = demoDoor === "seller" ? [...teachingAccounts].reverse() : teachingAccounts;
  return (
    <div className="site-wrap max-w-xl py-14">
      <input type="hidden" name="lang" value={lang} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <label className="relative block text-sm font-semibold text-ink">
        {tx(lang, { en: "Email", zh: "電子郵件" })}
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          className={fieldClass}
          value={demoDoor ? email : undefined}
          onChange={demoDoor ? (event) => setEmail(event.target.value) : undefined}
          onFocus={demoDoor ? () => setOpen(true) : undefined}
          onBlur={demoDoor ? () => setOpen(false) : undefined}
          aria-expanded={demoDoor ? open : undefined}
        />
        {demoDoor && open ? (
          <span className="absolute top-full right-0 left-0 z-10 mt-2 rounded-xl border border-border bg-white p-2 shadow-sm">
            <span className="block px-2 py-1 text-xs font-semibold text-muted-foreground">
              {tx(lang, { en: "Teaching accounts", zh: "教學帳號" })}
            </span>
            {accounts.map((account) => (
              <button
                key={account.role}
                type="button"
                className="block w-full rounded-lg px-2 py-2 text-left hover:bg-cream"
                onMouseDown={(event) => {
                  event.preventDefault();
                  setEmail(account.email);
                  setSecret(account.password);
                  setOpen(false);
                }}
              >
                <span className="block text-sm text-ink">{tx(lang, account.label)}</span>
                <span className="block text-sm font-normal text-muted-foreground">{account.email}</span>
                <span className="block text-sm font-normal text-ink">{account.password}</span>
              </button>
            ))}
          </span>
        ) : null}
      </label>
      {passwordLabel ? (
        <label className="mt-4 block text-sm font-semibold text-ink">
          {tx(lang, passwordLabel)}
          <input
            name="password"
            type="password"
            autoComplete={passwordAutoComplete}
            required
            minLength={8}
            className={fieldClass}
            value={demoDoor ? secret : undefined}
            onChange={demoDoor ? (event) => setSecret(event.target.value) : undefined}
          />
        </label>
      ) : null}
      {text ? <p className={`mt-4 text-sm ${state.error ? "text-burgundy" : "text-primary"}`}>{text}</p> : null}
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <button type="submit" disabled={pending} className={submitClass}>
          {children}
        </button>
      </div>
    </div>
  );
}

export function AuthLoginForm({
  lang,
  next,
  callbackFailed,
  demoDoor = null,
}: {
  lang: Lang;
  next: string | null;
  callbackFailed: boolean;
  demoDoor?: "buyer" | "seller" | null;
}) {
  const [state, action, pending] = useActionState(signIn, callbackFailed ? { error: "callback_failed" } : {});
  return (
    <form action={action}>
      <AuthFields
        lang={lang}
        next={next}
        state={state}
        pending={pending}
        passwordLabel={{ en: "Password", zh: "密碼" }}
        passwordAutoComplete="current-password"
        demoDoor={demoDoor}
      >
        {tx(lang, { en: "Sign in", zh: "登入" })}
      </AuthFields>
      <p className="site-wrap -mt-8 flex max-w-xl flex-wrap gap-x-4 gap-y-2 pb-14 text-sm">
        <Link className="underline underline-offset-2" href={withLang(lang, "/forgot-password")}>
          {tx(lang, { en: "Forgot password", zh: "忘記密碼" })}
        </Link>
        <Link className="underline underline-offset-2" href={withLang(lang, "/signup")}>
          {tx(lang, { en: "Create an account", zh: "建立帳號" })}
        </Link>
      </p>
    </form>
  );
}

function PasswordField({
  lang,
  name,
  label,
  autoComplete,
}: {
  lang: Lang;
  name: string;
  label: { en: string; zh: string };
  autoComplete: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <label className="mt-4 block text-sm font-semibold text-ink">
      {tx(lang, label)}
      <span className="relative mt-2 block">
        <input
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          required
          minLength={8}
          className="w-full rounded-xl border border-input bg-white py-2 pr-20 pl-3 text-sm text-ink outline-none focus:border-primary"
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-pressed={visible}
          className="absolute top-1/2 right-3 -translate-y-1/2 text-sm font-semibold text-primary underline underline-offset-2"
        >
          {visible ? tx(lang, { en: "Hide", zh: "隱藏" }) : tx(lang, { en: "Show", zh: "顯示" })}
        </button>
      </span>
    </label>
  );
}

export function AuthSignupForm({ lang, accountType = "buyer" }: { lang: Lang; accountType?: "buyer" | "seller" }) {
  const [state, action, pending] = useActionState(signUp, {});
  const text = notice(lang, state);
  return (
    <form action={action}>
      <div className="site-wrap max-w-xl py-14">
        <input type="hidden" name="lang" value={lang} />
        <fieldset className="grid gap-2 text-sm text-ink">
          <legend className="font-semibold">{tx(lang, { en: "I am", zh: "我是" })}</legend>
          <label className="flex items-center gap-2">
            <input type="radio" name="account_type" value="buyer" required defaultChecked={accountType !== "seller"} />
            {tx(lang, { en: "I am a buyer", zh: "我是買家" })}
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="account_type" value="seller" required defaultChecked={accountType === "seller"} />
            {tx(lang, { en: "I am a seller", zh: "我是賣家" })}
          </label>
        </fieldset>
        <label className="mt-4 block text-sm font-semibold text-ink">
          {tx(lang, { en: "Display name", zh: "顯示名稱" })}
          <input name="display_name" type="text" autoComplete="nickname" required maxLength={200} className={fieldClass} />
        </label>
        <label className="mt-4 block text-sm font-semibold text-ink">
          {tx(lang, { en: "Email", zh: "電子郵件" })}
          <input name="email" type="email" autoComplete="email" required className={fieldClass} />
        </label>
        <PasswordField lang={lang} name="password" label={{ en: "Password", zh: "密碼" }} autoComplete="new-password" />
        <p className="mt-2 text-sm text-muted-foreground">{tx(lang, { en: "At least 8 characters.", zh: "至少 8 個字元。" })}</p>
        <PasswordField
          lang={lang}
          name="password_confirm"
          label={{ en: "Confirm password", zh: "確認密碼" }}
          autoComplete="new-password"
        />
        {text ? <p className={`mt-4 text-sm ${state.error ? "text-burgundy" : "text-primary"}`}>{text}</p> : null}
        <div className="mt-6">
          <button type="submit" disabled={pending} className={submitClass}>
            {tx(lang, { en: "Create account", zh: "建立帳號" })}
          </button>
        </div>
      </div>
      <p className="site-wrap -mt-8 max-w-xl pb-14 text-sm">
        <Link className="underline underline-offset-2" href={withLang(lang, "/login")}>
          {tx(lang, { en: "Already have an account? Sign in", zh: "已有帳號？前往登入" })}
        </Link>
      </p>
    </form>
  );
}

export function AuthForgotForm({ lang }: { lang: Lang }) {
  const [state, action, pending] = useActionState(requestPasswordReset, {});
  return (
    <form action={action}>
      <AuthFields lang={lang} state={state} pending={pending}>
        {tx(lang, { en: "Send reset link", zh: "寄出重設連結" })}
      </AuthFields>
      <p className="site-wrap -mt-8 max-w-xl pb-14 text-sm">
        <Link className="underline underline-offset-2" href={withLang(lang, "/login")}>
          {tx(lang, { en: "Back to sign in", zh: "返回登入" })}
        </Link>
      </p>
    </form>
  );
}

export function AuthResetForm({ lang }: { lang: Lang }) {
  const [state, action, pending] = useActionState(updatePassword, {});
  return (
    <form action={action}>
      <div className="site-wrap max-w-xl py-14">
        <input type="hidden" name="lang" value={lang} />
        <label className="block text-sm font-semibold text-ink">
          {tx(lang, { en: "New password", zh: "新密碼" })}
          <input name="password" type="password" autoComplete="new-password" required minLength={8} className={fieldClass} />
        </label>
        {notice(lang, state) ? <p className={`mt-4 text-sm ${state.error ? "text-burgundy" : "text-primary"}`}>{notice(lang, state)}</p> : null}
        <button type="submit" disabled={pending} className={`${submitClass} mt-6`}>
          {tx(lang, { en: "Save password", zh: "儲存密碼" })}
        </button>
      </div>
    </form>
  );
}
