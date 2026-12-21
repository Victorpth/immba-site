"use client";

import {
  frankfurterRatesUrl,
  isDisplayCurrency,
  readFxSnapshot,
  type DisplayCurrency,
  type FxSnapshot,
} from "@/lib/fx";
import type { Lang } from "@/lib/i18n";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

const storageKey = "immba-display-currency";
const refreshMs = 60 * 60 * 1000;

type CurrencyContextValue = {
  lang: Lang;
  currency: DisplayCurrency;
  setCurrency: (currency: DisplayCurrency) => void;
  snapshot: FxSnapshot | null;
  loading: boolean;
  failed: boolean;
  fetchedAt: Date | null;
  retry: () => void;
};

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

export function CurrencyProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  const [currency, setCurrencyState] = useState<DisplayCurrency>("TWD");
  const [snapshot, setSnapshot] = useState<FxSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [fetchedAt, setFetchedAt] = useState<Date | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const saved = window.localStorage.getItem(storageKey);
    if (saved && isDisplayCurrency(saved)) setCurrencyState(saved);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      setLoading(true);
      setFailed(false);
      try {
        const response = await fetch(frankfurterRatesUrl, { signal: controller.signal });
        const body: unknown = await response.json().catch(() => null);
        const next = response.ok ? readFxSnapshot(body) : null;
        if (!active) return;
        if (!next) {
          setFailed(true);
          setSnapshot(null);
          return;
        }
        setSnapshot(next);
        setFetchedAt(new Date());
      } catch (error) {
        if (!active || (error instanceof DOMException && error.name === "AbortError")) return;
        setFailed(true);
        setSnapshot(null);
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    const timer = window.setInterval(() => setReload((value) => value + 1), refreshMs);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(timer);
    };
  }, [reload]);

  const value = useMemo<CurrencyContextValue>(
    () => ({
      lang,
      currency,
      setCurrency(next) {
        setCurrencyState(next);
        window.localStorage.setItem(storageKey, next);
      },
      snapshot,
      loading,
      failed,
      fetchedAt,
      retry() {
        setReload((current) => current + 1);
      },
    }),
    [lang, currency, snapshot, loading, failed, fetchedAt],
  );

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency() {
  const value = useContext(CurrencyContext);
  if (!value) throw new Error("CurrencyProvider is missing");
  return value;
}
