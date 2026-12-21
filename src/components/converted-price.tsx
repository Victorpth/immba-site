"use client";

import { useCurrency } from "@/components/currency-provider";
import { convertTwd, formatConverted } from "@/lib/fx";
import { formatTwd } from "@/lib/marketplace-record";

export function ConvertedPrice({
  amount,
  className,
  convertedClassName = "mt-1 block text-sm font-normal text-muted-foreground",
}: {
  amount: number;
  className?: string;
  convertedClassName?: string;
}) {
  const { lang, currency, snapshot } = useCurrency();
  const converted = currency === "TWD" ? null : convertTwd(amount, currency, snapshot);

  return (
    <span className={className}>
      {formatTwd(amount)}
      {converted !== null && currency !== "TWD" ? (
        <span className={convertedClassName}>≈ {formatConverted(converted, currency, lang)}</span>
      ) : null}
    </span>
  );
}
