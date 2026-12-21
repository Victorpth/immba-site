"use client";

import { MarketplaceForecast } from "@/components/marketplace-forecast";
import { tx, type Lang } from "@/lib/i18n";
import { taipeiToday } from "@/lib/marketplace-record";
import dynamic from "next/dynamic";
import { useState } from "react";

const MarketplaceMap = dynamic(() => import("@/components/marketplace-map").then((mod) => mod.MarketplaceMap), { ssr: false });

const fieldClass =
  "mt-2 w-full rounded-xl border border-input bg-white px-3 py-2 text-sm text-ink outline-none focus:border-burgundy";
const primaryButton =
  "inline-flex h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground transition hover:bg-primary/85 disabled:opacity-60";

export type ResolvedPlace = { address: string; latitude: number; longitude: number };

export function MarketplaceMeeting({
  lang,
  date,
  onDate,
  onPlace,
}: {
  lang: Lang;
  date: string;
  onDate: (value: string) => void;
  onPlace: (place: ResolvedPlace | null) => void;
}) {
  const [query, setQuery] = useState("");
  const [place, setPlace] = useState<ResolvedPlace | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  function applyPlace(next: ResolvedPlace) {
    setQuery(next.address);
    setPlace(next);
    onPlace(next);
  }

  async function lookup(body: { address: string } | { latitude: number; longitude: number }) {
    setLoading(true);
    setError("");
    setPlace(null);
    onPlace(null);
    try {
      const response = await fetch("/api/marketplace/geocode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = (await response.json().catch(() => null)) as ResolvedPlace | { error?: string } | null;
      if (!response.ok || !result || !("latitude" in result)) {
        setError(
          tx(lang, {
            en: "That place could not be found. Try a fuller address, or click another point on the map.",
            zh: "找不到這個地點。請輸入更完整的地址，或改點地圖上的其他位置。",
          }),
        );
        return;
      }
      applyPlace(result);
    } catch {
      setError(tx(lang, { en: "The address lookup failed. Try again.", zh: "地址查詢失敗。請再試一次。" }));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-4 grid gap-3">
      <label className="block text-sm font-semibold text-ink">
        {tx(lang, { en: "Meeting address", zh: "面交地址" })}
        <input
          className={fieldClass}
          value={query}
          maxLength={300}
          onChange={(event) => {
            setQuery(event.target.value);
            setPlace(null);
            onPlace(null);
          }}
          placeholder={tx(lang, { en: "Street, campus building, or station", zh: "街道、校園建築或車站" })}
        />
      </label>
      <button type="button" className={primaryButton} disabled={loading || query.trim().length < 3} onClick={() => void lookup({ address: query })}>
        {loading
          ? tx(lang, { en: "Looking up the address…", zh: "正在查詢地址…" })
          : tx(lang, { en: "Find this address", zh: "尋找這個地址" })}
      </button>
      <p className="text-sm text-muted-foreground">
        {tx(lang, {
          en: "Or click the map. The address of the point you click is filled in automatically.",
          zh: "也可以點地圖。點到的位置會自動填入地址。",
        })}
      </p>
      <MarketplaceMap
        latitude={place?.latitude ?? null}
        longitude={place?.longitude ?? null}
        onPick={(latitude, longitude) => {
          if (!loading) void lookup({ latitude, longitude });
        }}
      />
      {error ? (
        <p className="text-sm text-burgundy" role="alert">
          {error}
        </p>
      ) : null}
      {place ? <p className="text-sm text-ink">{place.address}</p> : null}
      <label className="block text-sm font-semibold text-ink">
        {tx(lang, { en: "Meeting date", zh: "面交日期" })}
        <input className={fieldClass} type="date" min={taipeiToday()} value={date} onChange={(event) => onDate(event.target.value)} />
      </label>
      {place && date ? (
        <MarketplaceForecast lang={lang} latitude={place.latitude} longitude={place.longitude} chosenDate={date} />
      ) : (
        <p className="text-sm text-muted-foreground">
          {tx(lang, {
            en: "The forecast appears after the address and the date are both chosen.",
            zh: "地址和日期都選好後，才會顯示天氣預報。",
          })}
        </p>
      )}
    </div>
  );
}
