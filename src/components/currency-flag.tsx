import type { DisplayCurrency } from "@/lib/fx";

function FlagArt({ currency }: { currency: DisplayCurrency }) {
  if (currency === "TWD") {
    return (
      <>
        <rect width="20" height="14" fill="#fe0000" />
        <rect width="10" height="7" fill="#000095" />
        <circle cx="5" cy="3.5" r="1.7" fill="#ffffff" />
        <circle cx="5" cy="3.5" r="0.7" fill="#000095" />
      </>
    );
  }

  if (currency === "USD") {
    return (
      <>
        <rect width="20" height="14" fill="#b22234" />
        <rect y="2" width="20" height="2" fill="#ffffff" />
        <rect y="6" width="20" height="2" fill="#ffffff" />
        <rect y="10" width="20" height="2" fill="#ffffff" />
        <rect width="8" height="8" fill="#3c3b6e" />
      </>
    );
  }

  if (currency === "EUR") {
    return (
      <>
        <rect width="20" height="14" fill="#003399" />
        {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((angle) => {
          const radians = ((angle - 90) * Math.PI) / 180;
          return (
            <circle
              key={angle}
              cx={10 + Math.cos(radians) * 3.4}
              cy={7 + Math.sin(radians) * 3.4}
              r="0.7"
              fill="#ffcc00"
            />
          );
        })}
      </>
    );
  }

  if (currency === "CNY") {
    return (
      <>
        <rect width="20" height="14" fill="#de2910" />
        <polygon
          fill="#ffde00"
          points="4.2,2.1 4.7,3.6 6.3,3.6 5,4.5 5.5,6 4.2,5.1 2.9,6 3.4,4.5 2.1,3.6 3.7,3.6"
        />
      </>
    );
  }

  return (
    <>
      <rect width="20" height="14" fill="#ffffff" />
      <circle cx="10" cy="7" r="3.2" fill="#bc002d" />
    </>
  );
}

export function CurrencyFlag({ currency }: { currency: DisplayCurrency }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex h-3.5 w-5 shrink-0 overflow-hidden rounded-[3px] ring-1 ring-black/15"
    >
      <svg viewBox="0 0 20 14" className="h-full w-full" focusable="false">
        <FlagArt currency={currency} />
      </svg>
    </span>
  );
}
