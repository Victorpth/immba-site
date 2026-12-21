"use client";

import { formatDate, tx, type Lang } from "@/lib/i18n";
import { useEffect, useState } from "react";

type ForecastDay = {
  date: string;
  weatherCode: number;
  tempMax: number;
  tempMin: number;
  rain: number;
  wind: number;
};

const hourMs = 60 * 60 * 1000;

function weatherLabel(code: number): { en: string; zh: string } {
  if (code === 0) return { en: "Clear", zh: "晴" };
  if (code <= 3) return { en: "Cloudy", zh: "多雲" };
  if (code <= 48) return { en: "Fog", zh: "有霧" };
  if (code <= 57) return { en: "Drizzle", zh: "毛毛雨" };
  if (code <= 67) return { en: "Rain", zh: "雨" };
  if (code <= 77) return { en: "Snow", zh: "雪" };
  if (code <= 82) return { en: "Rain showers", zh: "陣雨" };
  if (code <= 86) return { en: "Snow showers", zh: "陣雪" };
  return { en: "Thunderstorm", zh: "雷雨" };
}

function readDays(body: unknown): ForecastDay[] | null {
  if (!body || typeof body !== "object") return null;
  const daily = (body as { daily?: unknown }).daily;
  if (!daily || typeof daily !== "object") return null;
  const row = daily as Record<string, unknown>;
  const time = row.time;
  const weather = row.weather_code;
  const tempMax = row.temperature_2m_max;
  const tempMin = row.temperature_2m_min;
  const rain = row.precipitation_probability_max;
  const wind = row.wind_speed_10m_max;
  if (![time, weather, tempMax, tempMin, rain, wind].every(Array.isArray)) return null;
  const days: ForecastDay[] = [];
  for (let index = 0; index < (time as unknown[]).length; index += 1) {
    const date = (time as unknown[])[index];
    const weatherCode = (weather as unknown[])[index];
    const max = (tempMax as unknown[])[index];
    const min = (tempMin as unknown[])[index];
    const rainValue = (rain as unknown[])[index];
    const windValue = (wind as unknown[])[index];
    if (
      typeof date !== "string" ||
      typeof weatherCode !== "number" ||
      typeof max !== "number" ||
      typeof min !== "number" ||
      typeof rainValue !== "number" ||
      typeof windValue !== "number"
    ) {
      return null;
    }
    days.push({ date, weatherCode, tempMax: max, tempMin: min, rain: rainValue, wind: windValue });
  }
  return days.length ? days : null;
}

function bestDates(days: ForecastDay[]) {
  const lowestRain = Math.min(...days.map((day) => day.rain));
  const candidates = days.filter((day) => day.rain === lowestRain);
  const lowestWind = Math.min(...candidates.map((day) => day.wind));
  return new Set(candidates.filter((day) => day.wind === lowestWind).map((day) => day.date));
}

function taipeiClock(value: Date, lang: Lang) {
  return new Intl.DateTimeFormat(lang === "zh" ? "zh-TW" : "en-GB", {
    timeZone: "Asia/Taipei",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(value);
}

export function MarketplaceForecast({
  lang,
  latitude,
  longitude,
  chosenDate,
}: {
  lang: Lang;
  latitude: number;
  longitude: number;
  chosenDate: string;
}) {
  const [days, setDays] = useState<ForecastDay[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [fetchedAt, setFetchedAt] = useState<Date | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    async function load() {
      setLoading(true);
      setFailed(false);
      const params = new URLSearchParams({
        latitude: String(latitude),
        longitude: String(longitude),
        daily: "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max",
        timezone: "Asia/Taipei",
        forecast_days: "7",
      });
      try {
        const response = await fetch(`https://api.open-meteo.com/v1/forecast?${params}`, { signal: controller.signal });
        const body: unknown = await response.json().catch(() => null);
        const next = response.ok ? readDays(body) : null;
        if (!active) return;
        if (!next) {
          setFailed(true);
          setDays(null);
          return;
        }
        setDays(next);
        setFetchedAt(new Date());
      } catch (error) {
        if (!active || (error instanceof DOMException && error.name === "AbortError")) return;
        setFailed(true);
        setDays(null);
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    const timer = window.setInterval(() => setReload((value) => value + 1), hourMs);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(timer);
    };
  }, [latitude, longitude, reload]);

  const best = days ? bestDates(days) : new Set<string>();
  const outside = Boolean(chosenDate && days && !days.some((day) => day.date === chosenDate));

  return (
    <div className="mt-3 rounded-xl border border-border bg-white p-3">
      {loading ? <p className="text-sm text-muted-foreground">{tx(lang, { en: "Loading the forecast…", zh: "正在載入天氣預報…" })}</p> : null}
      {!loading && failed ? (
        <div>
          <p className="text-sm text-burgundy" role="alert">
            {tx(lang, { en: "The forecast could not be loaded. You can still place the order.", zh: "天氣預報無法載入。你仍可以下單。" })}
          </p>
          <button
            type="button"
            className="mt-2 text-sm font-semibold text-ink underline underline-offset-4"
            onClick={() => setReload((value) => value + 1)}
          >
            {tx(lang, { en: "Retry", zh: "重試" })}
          </button>
        </div>
      ) : null}
      {!loading && days ? (
        <ul className="grid gap-2">
          {days.map((day) => (
            <li
              key={day.date}
              className={`rounded-lg px-2 py-2 text-sm text-ink ${day.date === chosenDate || best.has(day.date) ? "bg-cream" : ""}`}
            >
              <span className="font-semibold">{formatDate(lang, day.date)}</span>
              {day.date === chosenDate ? (
                <span className="ml-2 text-xs font-semibold text-burgundy">{tx(lang, { en: "Chosen day", zh: "所選日期" })}</span>
              ) : null}
              {best.has(day.date) ? (
                <span className="ml-2 text-xs font-semibold text-burgundy">{tx(lang, { en: "Better day", zh: "較適合的日子" })}</span>
              ) : null}
              <span className="mt-1 block text-muted-foreground">
                {tx(lang, weatherLabel(day.weatherCode))}
                {" · "}
                {day.tempMin}–{day.tempMax}°C
                {" · "}
                {tx(lang, { en: "Rain", zh: "降雨" })} {day.rain}%
                {" · "}
                {tx(lang, { en: "Wind", zh: "風速" })} {day.wind} km/h
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      {outside ? (
        <p className="mt-2 text-sm text-ink">{tx(lang, { en: "Weather is not available yet.", zh: "天氣預報尚未提供。" })}</p>
      ) : null}
      {fetchedAt ? (
        <p className="mt-2 text-xs text-muted-foreground">
          {tx(lang, { en: "Last updated", zh: "上次更新" })} {taipeiClock(fetchedAt, lang)}
          {" · "}
          {tx(lang, { en: "Source: Open-Meteo", zh: "資料來源：Open-Meteo" })}
        </p>
      ) : null}
    </div>
  );
}
