"use client";

import { formatDate, tx, type Lang } from "@/lib/i18n";
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSnow, Droplets, RotateCcw, Sun, Wind } from "lucide-react";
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

function weatherTone(code: number) {
  if (code === 0) return "bg-[#FFF4D6]";
  if (code <= 3) return "bg-[#EEF2F6]";
  if (code <= 48) return "bg-[#EEF2F6]";
  if (code <= 57) return "bg-[#E5F4F8]";
  if (code <= 67) return "bg-[#E4EEF8]";
  if (code <= 77) return "bg-[#EEF2F6]";
  if (code <= 82) return "bg-[#E4EEF8]";
  if (code <= 86) return "bg-[#EEF2F6]";
  return "bg-[#EEEAF8]";
}

function WeatherIcon({ code }: { code: number }) {
  const className = "size-10 text-[#1B2433]";
  if (code === 0) return <Sun className={className} aria-hidden="true" />;
  if (code <= 3) return <Cloud className={className} aria-hidden="true" />;
  if (code <= 48) return <CloudFog className={className} aria-hidden="true" />;
  if (code <= 57) return <CloudDrizzle className={className} aria-hidden="true" />;
  if (code <= 67) return <CloudRain className={className} aria-hidden="true" />;
  if (code <= 77) return <CloudSnow className={className} aria-hidden="true" />;
  if (code <= 82) return <CloudRain className={className} aria-hidden="true" />;
  if (code <= 86) return <CloudSnow className={className} aria-hidden="true" />;
  return <CloudLightning className={className} aria-hidden="true" />;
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

function weekday(lang: Lang, iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Intl.DateTimeFormat(lang === "zh" ? "zh-TW" : "en-GB", {
    weekday: "short",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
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
  onChooseDate,
}: {
  lang: Lang;
  latitude: number;
  longitude: number;
  chosenDate: string;
  onChooseDate: (date: string) => void;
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
  const chosen = days?.find((day) => day.date === chosenDate) ?? null;
  const betterDays = days?.filter((day) => best.has(day.date)) ?? [];
  const rainyAdvice = Boolean(chosen && chosen.rain >= 60 && !best.has(chosen.date) && betterDays.length);

  return (
    <div className="mt-5 rounded-3xl border border-[#D5E3E1] bg-white p-4 shadow-[0_10px_30px_rgba(27,36,51,0.06)] sm:p-5">
      {loading ? <p className="text-sm text-[#5C6B7A]">{tx(lang, { en: "Loading the forecast…", zh: "正在載入天氣預報…" })}</p> : null}
      {!loading && failed ? (
        <div>
          <p className="text-sm text-[#9F2D2D]" role="alert">
            {tx(lang, { en: "The forecast could not be loaded. You can still place the order.", zh: "天氣預報無法載入。你仍可以下單。" })}
          </p>
          <button
            type="button"
            className="mt-3 inline-flex h-9 items-center gap-2 rounded-full border border-[#D5E3E1] bg-white px-3 text-sm font-semibold text-[#1B2433] transition hover:border-[#0F8F86] hover:text-[#0F8F86] active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F8F86]"
            onClick={() => setReload((value) => value + 1)}
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            {tx(lang, { en: "Retry", zh: "重試" })}
          </button>
        </div>
      ) : null}
      {!loading && days ? (
        <>
          <p className="mb-3 text-sm text-[#5C6B7A]">
            {tx(lang, {
              en: "Click a day to use it as the meeting date.",
              zh: "點選某一天，即可改為面交日期。",
            })}
          </p>
          <ul className="flex snap-x gap-3 overflow-x-auto pb-2 md:grid md:grid-cols-4 md:overflow-visible md:pb-0">
            {days.map((day) => {
              const isChosen = day.date === chosenDate;
              const isBetter = best.has(day.date);
              return (
                <li key={day.date} className="min-w-[10.5rem] snap-start md:min-w-0">
                  <button
                    type="button"
                    aria-pressed={isChosen}
                    aria-label={tx(lang, {
                      en: `Use ${formatDate(lang, day.date)} as the meeting date`,
                      zh: `將面交日期改為 ${formatDate(lang, day.date)}`,
                    })}
                    onClick={() => onChooseDate(day.date)}
                    className={`h-full w-full rounded-2xl p-3 text-left text-[#1B2433] transition hover:shadow-[0_8px_20px_rgba(27,36,51,0.08)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F8F86] ${weatherTone(day.weatherCode)} ${
                      isChosen ? "border-2 border-[#0F8F86] shadow-[0_8px_20px_rgba(15,143,134,0.16)]" : "border-2 border-transparent"
                    }`}
                  >
                    <p className="text-xs font-semibold tracking-wide text-[#5C6B7A] uppercase">{weekday(lang, day.date)}</p>
                    <p className="mt-1 text-sm font-semibold">{formatDate(lang, day.date)}</p>
                    <div className="mt-3 flex flex-wrap gap-1">
                      {isBetter ? (
                        <span className="rounded-full bg-[#E5F6EC] px-2 py-0.5 text-[11px] font-semibold text-[#1F7A45]">
                          {tx(lang, { en: "Better day", zh: "較適合的日子" })}
                        </span>
                      ) : null}
                      {isChosen ? (
                        <span className="rounded-full bg-white/80 px-2 py-0.5 text-[11px] font-semibold text-[#0F8F86]">
                          {tx(lang, { en: "Chosen day", zh: "所選日期" })}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-3">
                      <WeatherIcon code={day.weatherCode} />
                      <p className="mt-1 text-xs text-[#5C6B7A]">{tx(lang, weatherLabel(day.weatherCode))}</p>
                    </div>
                    <p className="mt-3 text-3xl font-semibold tracking-tight">{day.tempMax}°</p>
                    <p className="text-sm text-[#5C6B7A]">{day.tempMin}°</p>
                    <p className="mt-3 flex items-center gap-1.5 text-xs text-[#1B2433]">
                      <Droplets className="size-3.5 text-[#0F8F86]" aria-hidden="true" />
                      {tx(lang, { en: "Rain", zh: "降雨" })} {day.rain}%
                    </p>
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-[#1B2433]">
                      <Wind className="size-3.5 text-[#5C6B7A]" aria-hidden="true" />
                      {tx(lang, { en: "Wind", zh: "風速" })} {day.wind} km/h
                    </p>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
      {rainyAdvice && chosen ? (
        <p className="mt-3 rounded-2xl bg-[#FFF4EC] px-3 py-2 text-sm text-[#1B2433]">
          {tx(lang, {
            en: `The chosen day looks rainy. ${betterDays.length === 1 ? "A better day is" : "Better days are"} ${betterDays
              .map((day) => `${formatDate(lang, day.date)} (rain ${day.rain}%, wind ${day.wind} km/h)`)
              .join(", ")}.`,
            zh: `所選日期降雨機率偏高。較適合的日子是${betterDays
              .map((day) => `${formatDate(lang, day.date)}（降雨 ${day.rain}%，風速 ${day.wind} km/h）`)
              .join("、")}。`,
          })}
        </p>
      ) : null}
      {outside ? (
        <p className="mt-3 text-sm text-[#1B2433]">{tx(lang, { en: "Weather is not available yet.", zh: "天氣預報尚未提供。" })}</p>
      ) : null}
      {fetchedAt ? (
        <p className="mt-3 text-xs text-[#5C6B7A]">
          {tx(lang, { en: "Last updated", zh: "上次更新" })} {taipeiClock(fetchedAt, lang)}
          {" · "}
          {tx(lang, { en: "Source: Open-Meteo", zh: "資料來源：Open-Meteo" })}
        </p>
      ) : null}
    </div>
  );
}
