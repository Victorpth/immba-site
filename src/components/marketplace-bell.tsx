"use client";

import { tx, withLang, type Lang } from "@/lib/i18n";
import { useEffect, useState } from "react";

type Notice = { id: string; kind: string; order_id: string | null; read_at: string | null; created_at: string };

const labels: Record<string, { en: string; zh: string }> = {
  order_received: { en: "New order", zh: "新訂單" },
  payment_declared: { en: "Buyer reported payment", zh: "買家已回報付款" },
  payment_confirmed: { en: "Payment confirmed", zh: "已確認付款" },
  shipped: { en: "Order shipped", zh: "已出貨" },
  completed: { en: "Order completed", zh: "已完成" },
};

export function MarketplaceBell({ lang, mode }: { lang: Lang; mode: "buyer" | "seller" }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notice[]>([]);

  useEffect(() => {
    let active = true;
    fetch("/api/marketplace/notifications")
      .then(async (response) => {
        const body = (await response.json()) as { notifications?: Notice[] };
        if (active && response.ok) setItems(body.notifications ?? []);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const unread = items.filter((item) => !item.read_at).length;
  const href = mode === "seller" ? withLang(lang, "/marketplace/selling/orders") : withLang(lang, "/marketplace/orders");

  async function markRead() {
    await fetch("/api/marketplace/notifications", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    setItems((current) => current.map((item) => ({ ...item, read_at: item.read_at ?? new Date().toISOString() })));
  }

  return (
    <div className="relative">
      <button
        type="button"
        className="text-sm font-semibold text-ink underline underline-offset-4"
        aria-expanded={open}
        onClick={() => {
          setOpen((current) => !current);
          if (!open && unread) void markRead();
        }}
      >
        {tx(lang, { en: "Notifications", zh: "通知" })}
        {unread ? ` (${unread})` : ""}
      </button>
      {open ? (
        <div className="mt-2 w-full rounded-2xl border border-border bg-white p-3 sm:absolute sm:right-0 sm:z-20 sm:w-80">
          {items.length === 0 ? (
            <p className="text-sm text-muted-foreground">{tx(lang, { en: "No notifications yet.", zh: "目前沒有通知。" })}</p>
          ) : (
            <ul className="grid gap-2">
              {items.map((item) => (
                <li key={item.id}>
                  <a className="text-sm text-ink underline underline-offset-2" href={href}>
                    {tx(lang, labels[item.kind] ?? { en: "Order update", zh: "訂單更新" })}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </div>
  );
}
