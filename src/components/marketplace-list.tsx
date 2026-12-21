"use client";

import { ConvertedPrice } from "@/components/converted-price";
import { MarketplacePhoto } from "@/components/marketplace-photo";
import { TextLink } from "@/components/site-links";
import { tx, withLang, type Lang } from "@/lib/i18n";
import {
  categoryLabel,
  listingCategories,
  stockLabel,
  type ListingCategory,
  type ListingRecord,
} from "@/lib/marketplace-record";
import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";

type Panel = "" | "category" | "price" | "availability";
type Availability = "" | "available" | "sold_out";

function stockClass(quantity: number) {
  if (quantity <= 0) return "border-border text-muted-foreground";
  if (quantity === 1) return "border-[#c4652e] text-[#c4652e]";
  return "border-border text-ink";
}

function priceBound(value: string) {
  if (!value.trim()) return null;
  if (!/^\d+$/.test(value.trim())) return undefined;
  return Number(value);
}

function matchesKeyword(listing: ListingRecord, needle: string) {
  if (!needle) return true;
  const haystack = [listing.title_en, listing.title_zh, listing.description_en, listing.description_zh, listing.course_name ?? ""]
    .join("\n")
    .toLowerCase();
  return haystack.includes(needle);
}

function priceChip(minPrice: string, maxPrice: string, min: number | null | undefined, max: number | null | undefined) {
  if (typeof min === "number" && typeof max === "number") {
    return `NT$${min.toLocaleString("en-US")}–${max.toLocaleString("en-US")}`;
  }
  if (typeof min === "number") return `NT$${min.toLocaleString("en-US")}+`;
  if (typeof max === "number") return `≤ NT$${max.toLocaleString("en-US")}`;
  if (minPrice.trim() || maxPrice.trim()) return "NT$";
  return "";
}

export function MarketplaceList({
  lang,
  listings,
  userId,
}: {
  lang: Lang;
  listings: ListingRecord[];
  userId: string | null;
}) {
  const [category, setCategory] = useState<"" | ListingCategory>("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [keyword, setKeyword] = useState("");
  const [availability, setAvailability] = useState<Availability>("");
  const [open, setOpen] = useState<Panel>("");
  const barRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  const min = priceBound(minPrice);
  const max = priceBound(maxPrice);
  const priceError = min === undefined || max === undefined || (min !== null && max !== null && min > max);
  const priceLabel = priceChip(minPrice, maxPrice, min, max);
  const keywordValue = keyword.trim();

  const visible = useMemo(() => {
    if (priceError) return [];
    const needle = keyword.trim().toLowerCase();
    return listings.filter((listing) => {
      if (category && listing.category !== category) return false;
      if (min !== null && listing.price_twd < min) return false;
      if (max !== null && listing.price_twd > max) return false;
      if (!matchesKeyword(listing, needle)) return false;
      if (availability === "available" && listing.quantity < 1) return false;
      if (availability === "sold_out" && listing.quantity > 0) return false;
      return true;
    });
  }, [listings, category, min, max, keyword, availability, priceError]);

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      if (!barRef.current?.contains(event.target as Node)) setOpen("");
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen("");
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  function reset() {
    setCategory("");
    setMinPrice("");
    setMaxPrice("");
    setKeyword("");
    setAvailability("");
    setOpen("");
  }

  function toggle(panel: Panel) {
    setOpen((current) => (current === panel ? "" : panel));
  }

  const availabilityLabel =
    availability === "available"
      ? tx(lang, { en: "In stock", zh: "有庫存" })
      : availability === "sold_out"
        ? tx(lang, { en: "Sold out", zh: "已售完" })
        : "";

  const chips = [
    category
      ? {
          key: "category",
          label: tx(lang, categoryLabel(category)),
          clear: () => setCategory(""),
        }
      : null,
    priceLabel
      ? {
          key: "price",
          label: priceLabel,
          clear: () => {
            setMinPrice("");
            setMaxPrice("");
          },
        }
      : null,
    keywordValue
      ? {
          key: "keyword",
          label: keywordValue,
          clear: () => setKeyword(""),
        }
      : null,
    availabilityLabel
      ? {
          key: "availability",
          label: availabilityLabel,
          clear: () => setAvailability(""),
        }
      : null,
  ].filter((chip) => chip !== null);

  const pillClass = (active: boolean, panel: Panel) =>
    `inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold ${
      active
        ? "border-primary bg-primary text-white"
        : open === panel
          ? "border-primary bg-white text-ink"
          : "border-border bg-white text-ink hover:border-primary"
    }`;

  return (
    <>
      <div className="relative z-10 mt-6">
        <label className="relative block">
          <span className="sr-only">{tx(lang, { en: "Keyword", zh: "關鍵字" })}</span>
          <span className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-muted-foreground" aria-hidden>
            <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
            </svg>
          </span>
          <input
            className="h-12 w-full rounded-full border border-border bg-white pr-12 pl-12 text-sm text-ink outline-none placeholder:text-muted-foreground focus:border-primary"
            value={keyword}
            placeholder={tx(lang, { en: "Search title, course, or description", zh: "搜尋書名、課程或說明" })}
            onChange={(event) => setKeyword(event.target.value)}
          />
          {keyword ? (
            <button
              type="button"
              className="absolute top-1/2 right-3 inline-flex size-8 -translate-y-1/2 items-center justify-center rounded-full text-lg text-ink hover:bg-[#f4f7fb]"
              aria-label={tx(lang, { en: "Clear keyword", zh: "清除關鍵字" })}
              onClick={() => setKeyword("")}
            >
              ×
            </button>
          ) : null}
        </label>

        <div ref={barRef} className="relative mt-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={pillClass(Boolean(category), "category")}
              aria-expanded={open === "category"}
              aria-controls={panelId}
              onClick={() => toggle("category")}
            >
              {category ? tx(lang, categoryLabel(category)) : tx(lang, { en: "Category", zh: "類別" })}
              <Chevron open={open === "category"} light={Boolean(category)} />
            </button>
            <button
              type="button"
              className={pillClass(Boolean(priceLabel), "price")}
              aria-expanded={open === "price"}
              aria-controls={panelId}
              onClick={() => toggle("price")}
            >
              {priceLabel || tx(lang, { en: "Price", zh: "價格" })}
              <Chevron open={open === "price"} light={Boolean(priceLabel)} />
            </button>
            <button
              type="button"
              className={pillClass(Boolean(availability), "availability")}
              aria-expanded={open === "availability"}
              aria-controls={panelId}
              onClick={() => toggle("availability")}
            >
              {availabilityLabel || tx(lang, { en: "Availability", zh: "庫存狀態" })}
              <Chevron open={open === "availability"} light={Boolean(availability)} />
            </button>
            <button
              type="button"
              className="ml-auto inline-flex h-10 items-center rounded-full px-3 text-sm font-semibold text-primary hover:underline"
              onClick={reset}
            >
              {tx(lang, { en: "Reset", zh: "重設" })}
            </button>
          </div>

          {open ? (
            <div id={panelId} className="mt-2 w-full rounded-2xl border border-border bg-white p-3 shadow-lg sm:w-80">
              {open === "category" ? (
                <div className="grid gap-1">
                  <Option
                    selected={category === ""}
                    onClick={() => {
                      setCategory("");
                      setOpen("");
                    }}
                  >
                    {tx(lang, { en: "All", zh: "全部" })}
                  </Option>
                  {listingCategories.map((item) => (
                    <Option
                      key={item}
                      selected={category === item}
                      onClick={() => {
                        setCategory(item);
                        setOpen("");
                      }}
                    >
                      {tx(lang, categoryLabel(item))}
                    </Option>
                  ))}
                </div>
              ) : null}
              {open === "price" ? (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="text-xs font-semibold text-ink">
                    {tx(lang, { en: "Minimum price", zh: "最低價格" })}
                    <input
                      className="mt-2 h-10 w-full rounded-xl border border-input bg-white px-3 text-sm text-ink outline-none focus:border-primary"
                      inputMode="numeric"
                      value={minPrice}
                      onChange={(event) => setMinPrice(event.target.value)}
                    />
                  </label>
                  <label className="text-xs font-semibold text-ink">
                    {tx(lang, { en: "Maximum price", zh: "最高價格" })}
                    <input
                      className="mt-2 h-10 w-full rounded-xl border border-input bg-white px-3 text-sm text-ink outline-none focus:border-primary"
                      inputMode="numeric"
                      value={maxPrice}
                      onChange={(event) => setMaxPrice(event.target.value)}
                    />
                  </label>
                </div>
              ) : null}
              {open === "availability" ? (
                <div className="grid gap-1">
                  <Option
                    selected={availability === ""}
                    onClick={() => {
                      setAvailability("");
                      setOpen("");
                    }}
                  >
                    {tx(lang, { en: "All", zh: "全部" })}
                  </Option>
                  <Option
                    selected={availability === "available"}
                    onClick={() => {
                      setAvailability("available");
                      setOpen("");
                    }}
                  >
                    {tx(lang, { en: "In stock", zh: "有庫存" })}
                  </Option>
                  <Option
                    selected={availability === "sold_out"}
                    onClick={() => {
                      setAvailability("sold_out");
                      setOpen("");
                    }}
                  >
                    {tx(lang, { en: "Sold out", zh: "已售完" })}
                  </Option>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {chips.length > 0 ? (
          <ul className="mt-3 flex flex-wrap gap-2">
            {chips.map((chip) => (
              <li key={chip.key}>
                <button
                  type="button"
                  className="inline-flex h-8 items-center gap-2 rounded-full bg-[#f4f7fb] px-3 text-sm font-semibold text-ink hover:bg-muted"
                  onClick={chip.clear}
                >
                  <span>{chip.label}</span>
                  <span aria-hidden>×</span>
                  <span className="sr-only">{tx(lang, { en: "Remove", zh: "移除" })}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {priceError ? (
        <p className="mt-4 text-sm text-burgundy">
          {tx(lang, {
            en: "Enter whole prices, with the minimum at or below the maximum.",
            zh: "請輸入整數價格，最低價格不能高於最高價格。",
          })}
        </p>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">
          {tx(lang, {
            en: visible.length === 1 ? "1 listing" : `${visible.length} listings`,
            zh: `${visible.length} 件刊登`,
          })}
        </p>
      )}

      {priceError ? null : visible.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          {tx(lang, { en: "No listings match these filters.", zh: "沒有符合這些篩選的刊登。" })}
        </p>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((listing) => {
            const itemTitle = lang === "zh" ? listing.title_zh : listing.title_en;
            return (
              <article key={listing.id} className="rounded-2xl border border-border bg-cream p-4">
                <Link href={withLang(lang, `/marketplace/${listing.id}`)} className="block">
                  <MarketplacePhoto
                    src={listing.image_url}
                    alt={itemTitle}
                    className="block aspect-[4/3] w-full rounded-xl object-cover"
                  />
                  <h3 className="mt-4 text-xl text-ink">{itemTitle}</h3>
                  <ConvertedPrice amount={listing.price_twd} className="mt-2 block text-sm font-semibold text-ink" />
                  <p className={`mt-3 inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${stockClass(listing.quantity)}`}>
                    {tx(lang, stockLabel(listing.quantity))}
                  </p>
                </Link>
                {userId === listing.seller_id ? (
                  <div className="mt-4">
                    <TextLink href={withLang(lang, `/marketplace/${listing.id}/edit`)}>
                      {tx(lang, { en: "Edit", zh: "編輯" })}
                    </TextLink>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}

function Chevron({ open, light }: { open: boolean; light: boolean }) {
  return (
    <svg
      viewBox="0 0 20 20"
      className={`size-4 ${open ? "rotate-180" : ""} ${light ? "text-white" : "text-muted-foreground"}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden
    >
      <path d="M5 7.5 10 12.5 15 7.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Option({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-semibold ${
        selected ? "bg-primary text-white" : "text-ink hover:bg-[#f4f7fb]"
      }`}
      onClick={onClick}
    >
      <span>{children}</span>
      {selected ? <span aria-hidden>✓</span> : <span className="size-4" />}
    </button>
  );
}
