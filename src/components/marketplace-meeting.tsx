"use client";

import { MarketplaceForecast } from "@/components/marketplace-forecast";
import { tx, type Lang } from "@/lib/i18n";
import { taipeiToday } from "@/lib/marketplace-record";
import { MapPin, Search } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";

const MarketplaceMap = dynamic(() => import("@/components/marketplace-map").then((mod) => mod.MarketplaceMap), { ssr: false });

const fieldClass =
  "mt-2 w-full rounded-2xl border border-[#D5E3E1] bg-white px-3 py-2.5 text-sm text-[#1B2433] outline-none focus-visible:border-[#0F8F86] focus-visible:ring-2 focus-visible:ring-[#0F8F86]/30";
const findButton =
  "inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-full bg-[#0F8F86] px-4 text-sm font-semibold text-white transition hover:bg-[#0C7A73] active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F8F86] disabled:opacity-60";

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
    <div className="mt-4 rounded-3xl bg-[#F4F7FB] p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="block min-w-0 flex-1 text-sm font-semibold text-[#1B2433]">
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
        <button type="button" className={findButton} disabled={loading || query.trim().length < 3} onClick={() => void lookup({ address: query })}>
          <Search className="size-4" aria-hidden="true" />
          {loading
            ? tx(lang, { en: "Looking up the address…", zh: "正在查詢地址…" })
            : tx(lang, { en: "Find this address", zh: "尋找這個地址" })}
        </button>
      </div>
      <p className="mt-3 text-sm text-[#5C6B7A]">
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
        <p className="mt-3 text-sm text-[#9F2D2D]" role="alert">
          {error}
        </p>
      ) : null}
      {place ? (
        <p className="mt-3 flex items-start gap-2 rounded-2xl border border-[#D5E3E1] bg-white px-3 py-3 text-sm text-[#1B2433] shadow-[0_6px_18px_rgba(27,36,51,0.05)]">
          <MapPin className="mt-0.5 size-4 shrink-0 text-[#E07A3D]" aria-hidden="true" />
          <span>{place.address}</span>
        </p>
      ) : null}
      <label className="mt-4 block text-sm font-semibold text-[#1B2433]">
        {tx(lang, { en: "Meeting date", zh: "面交日期" })}
        <input className={fieldClass} type="date" min={taipeiToday()} value={date} onChange={(event) => onDate(event.target.value)} />
      </label>
      {place && date ? (
        <MarketplaceForecast
          lang={lang}
          latitude={place.latitude}
          longitude={place.longitude}
          chosenDate={date}
          onChooseDate={onDate}
        />
      ) : (
        <p className="mt-4 text-sm text-[#5C6B7A]">
          {tx(lang, {
            en: "The forecast appears after the address and the date are both chosen. You can then click another day to change the meeting date.",
            zh: "地址和日期都選好後，才會顯示天氣預報。之後可以點選另一天來更改面交日期。",
          })}
        </p>
      )}
    </div>
  );
}
