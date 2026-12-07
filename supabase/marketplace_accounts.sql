-- Additive tables for marketplace accounts.
-- Run this once in the Supabase SQL editor. It does not recreate or alter
-- marketplace_profiles, listings, orders, or order_status_events.
-- The Next.js server writes with the secret key, which bypasses row level security.
-- anon and authenticated have no policies, so the browser cannot read or write these tables.

create table if not exists public.marketplace_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.marketplace_profiles (user_id) on delete cascade,
  kind text not null check (
    kind in (
      'order_received',
      'payment_declared',
      'payment_confirmed',
      'shipped',
      'completed'
    )
  ),
  order_id uuid references public.orders (id) on delete set null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists marketplace_notifications_user_idx
  on public.marketplace_notifications (user_id, created_at desc);

create table if not exists public.marketplace_checkout_requests (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references public.marketplace_profiles (user_id) on delete cascade,
  idempotency_key text not null check (idempotency_key ~ '^[0-9a-fA-F-]{36}$'),
  order_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  unique (buyer_id, idempotency_key)
);

alter table public.marketplace_notifications enable row level security;
alter table public.marketplace_checkout_requests enable row level security;

revoke all on table public.marketplace_notifications from anon, authenticated;
revoke all on table public.marketplace_checkout_requests from anon, authenticated;

grant select, insert, update, delete on table public.marketplace_notifications to service_role;
grant select, insert, update, delete on table public.marketplace_checkout_requests to service_role;
