"use client";

import { CurrencyFlag } from "@/components/currency-flag";
import { useCurrency } from "@/components/currency-provider";
import { daysBetween, displayCurrencies, taipeiToday } from "@/lib/fx";
import { formatDate, tx } from "@/lib/i18n";

function taipeiClock(value: Date, lang: "en" | "zh") {
  return new Intl.DateTimeFormat(lang === "zh" ? "zh-TW" : "en-GB", {
    timeZone: "Asia/Taipei",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(value);
}

export function CurrencyBar() {
  const { lang, currency, setCurrency, snapshot, loading, failed, fetchedAt, retry } = useCurrency();
  const sourceDate = currency === "TWD" ? snapshot?.dates.USD : snapshot?.dates[currency];
  const stale = Boolean(sourceDate && daysBetween(sourceDate, taipeiToday()) > 3);

  return (
    <section className="rounded-2xl border border-border bg-cream p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-ink">{tx(lang, { en: "Show amounts in", zh: "金額顯示幣別" })}</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {tx(lang, {
              en: "Reference conversion only. Orders and official fees stay in TWD.",
              zh: "僅供參考換算。訂單與官方費用仍以新台幣計算。",
            })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label={tx(lang, { en: "Display currency", zh: "顯示幣別" })}>
          {displayCurrencies.map((item) => {
            const selected = item === currency;
            return (
              <button
                key={item}
                type="button"
                aria-pressed={selected}
                onClick={() => setCurrency(item)}
                className={`inline-flex h-10 items-center gap-2 rounded-full px-3 text-sm font-semibold ${
                  selected ? "bg-primary text-primary-foreground" : "border border-border bg-white text-ink hover:border-primary"
                }`}
              >
                <CurrencyFlag currency={item} />
                {item}
              </button>
            );
          })}
        </div>
      </div>
      {loading ? (
        <p className="mt-3 text-sm text-muted-foreground">{tx(lang, { en: "Loading reference rates…", zh: "正在載入參考匯率…" })}</p>
      ) : null}
      {failed ? (
        <div className="mt-3">
          <p className="text-sm text-burgundy" role="alert">
            {tx(lang, {
              en: "Reference rates are unavailable. Amounts stay in TWD.",
              zh: "參考匯率暫時無法載入。金額仍以新台幣顯示。",
            })}
          </p>
          <button
            type="button"
            onClick={retry}
            className="mt-3 inline-flex h-9 items-center rounded-full border border-border bg-white px-3 text-sm font-semibold text-ink hover:border-primary hover:text-primary"
          >
            {tx(lang, { en: "Retry", zh: "重試" })}
          </button>
        </div>
      ) : null}
      {!loading && !failed && snapshot && fetchedAt ? (
        <p className="mt-3 text-sm text-muted-foreground">
          {tx(lang, {
            en: `Source date ${formatDate(lang, sourceDate ?? snapshot.dates.USD)} · Last updated ${taipeiClock(fetchedAt, lang)} · Source: Frankfurter`,
            zh: `資料日期 ${formatDate(lang, sourceDate ?? snapshot.dates.USD)} · 上次更新 ${taipeiClock(fetchedAt, lang)} · 來源：Frankfurter`,
          })}
        </p>
      ) : null}
      {stale ? (
        <p className="mt-2 text-sm text-burgundy">
          {tx(lang, {
            en: "These reference rates are more than three days old.",
            zh: "這些參考匯率已超過三天。",
          })}
        </p>
      ) : null}
    </section>
  );
}
