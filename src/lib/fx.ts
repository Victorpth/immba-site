import type { Lang } from "@/lib/i18n";

export const displayCurrencies = ["TWD", "USD", "EUR", "CNY", "JPY"] as const;
export const quoteCurrencies = ["USD", "EUR", "CNY", "JPY"] as const;

export type DisplayCurrency = (typeof displayCurrencies)[number];
export type QuoteCurrency = (typeof quoteCurrencies)[number];

export type FxSnapshot = {
  rates: Record<QuoteCurrency, number>;
  dates: Record<QuoteCurrency, string>;
};

export const frankfurterRatesUrl =
  "https://api.frankfurter.dev/v2/rates?base=TWD&quotes=USD,EUR,CNY,JPY";

export function isDisplayCurrency(value: string): value is DisplayCurrency {
  return (displayCurrencies as readonly string[]).includes(value);
}

function isQuoteCurrency(value: string): value is QuoteCurrency {
  return (quoteCurrencies as readonly string[]).includes(value);
}

export function readFxSnapshot(body: unknown): FxSnapshot | null {
  if (!Array.isArray(body) || body.length === 0) return null;
  const rates = {} as Record<QuoteCurrency, number>;
  const dates = {} as Record<QuoteCurrency, string>;

  for (const row of body) {
    if (!row || typeof row !== "object") return null;
    const record = row as { base?: unknown; quote?: unknown; rate?: unknown; date?: unknown };
    const base = typeof record.base === "string" ? record.base.toUpperCase() : "";
    const quote = typeof record.quote === "string" ? record.quote.toUpperCase() : "";
    if (base !== "TWD" || !isQuoteCurrency(quote)) continue;
    if (typeof record.rate !== "number" || !Number.isFinite(record.rate) || record.rate <= 0) return null;
    if (typeof record.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(record.date)) return null;
    rates[quote] = record.rate;
    dates[quote] = record.date;
  }

  if (!quoteCurrencies.every((quote) => typeof rates[quote] === "number" && typeof dates[quote] === "string")) {
    return null;
  }
  return { rates, dates };
}

export function convertTwd(amountTwd: number, currency: DisplayCurrency, snapshot: FxSnapshot | null) {
  if (currency === "TWD") return amountTwd;
  if (!snapshot) return null;
  return amountTwd * snapshot.rates[currency];
}

export function formatConverted(amount: number, currency: QuoteCurrency, lang: Lang) {
  return new Intl.NumberFormat(lang === "zh" ? "zh-TW" : "en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: currency === "JPY" ? 0 : 2,
  }).format(amount);
}

export function taipeiToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date());
}

export function daysBetween(earlier: string, later: string) {
  const start = Date.parse(`${earlier}T00:00:00Z`);
  const end = Date.parse(`${later}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 0;
  return Math.round((end - start) / 86_400_000);
}

export function parseNtAmount(value: string) {
  const digits = value.replace(/[^\d]/g, "");
  if (!digits) return null;
  return Number(digits);
}
