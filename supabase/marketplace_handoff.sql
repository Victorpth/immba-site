-- Pickup meeting point and date. Run this once in the Supabase SQL editor.
-- It does not recreate listings, orders, or the 4-argument create_marketplace_order.
-- Existing pickup orders keep empty meeting columns. New pickup orders must name a point and a date.
-- The Next.js server writes with the secret key, which bypasses row level security.
-- anon and authenticated cannot insert, update, or delete these rows.

create table if not exists public.marketplace_meeting_points (
  id uuid primary key,
  name_en text not null check (char_length(btrim(name_en)) between 1 and 120),
  name_zh text not null check (char_length(btrim(name_zh)) between 1 and 120),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  sort_order integer not null default 0
);

comment on table public.marketplace_meeting_points is
  'Campus places where a buyer and a seller can meet for pickup.';

insert into public.marketplace_meeting_points (id, name_en, name_zh, latitude, longitude, sort_order)
values
  -- Published campus coordinate for Fu Jen Catholic University, used as the main gate.
  ('11111111-1111-4111-8111-111111111111', 'Main gate', '正門', 25.035806, 121.433167, 1),
  -- Fahy Library, published place coordinate.
  ('22222222-2222-4222-8222-222222222222', 'Fahy Library', '濟時樓圖書館', 25.035915, 121.430457, 2),
  -- Ricci Building, College of Management, published place coordinate.
  ('33333333-3333-4333-8333-333333333333', 'College of Management', '管理學院利瑪竇大樓', 25.037325, 121.431359, 3)
on conflict (id) do nothing;

alter table public.orders
  add column if not exists meeting_point_id uuid references public.marketplace_meeting_points (id),
  add column if not exists meeting_on date,
  add column if not exists meeting_name_en text,
  add column if not exists meeting_name_zh text,
  add column if not exists meeting_latitude double precision,
  add column if not exists meeting_longitude double precision;

do $$
declare
  constraint_name text;
begin
  for constraint_name in
    select conname
    from pg_constraint
    where conrelid = 'public.orders'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) like '%meeting_%'
  loop
    execute format('alter table public.orders drop constraint %I', constraint_name);
  end loop;
end $$;

alter table public.orders
  add constraint orders_meeting_matches_delivery check (
    (
      delivery_mode = 'home'
      and meeting_point_id is null
      and meeting_on is null
      and meeting_name_en is null
      and meeting_name_zh is null
      and meeting_latitude is null
      and meeting_longitude is null
    )
    or (
      delivery_mode = 'pickup'
      and (
        (
          meeting_point_id is null
          and meeting_on is null
          and meeting_name_en is null
          and meeting_name_zh is null
          and meeting_latitude is null
          and meeting_longitude is null
        )
        or (
          meeting_point_id is not null
          and meeting_on is not null
          and meeting_name_en is not null
          and meeting_name_zh is not null
          and meeting_latitude is not null
          and meeting_longitude is not null
        )
      )
    )
  );

create or replace function public.marketplace_guard_order()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  sequence text[] := array[
    'placed',
    'awaiting_payment',
    'payment_confirmed',
    'ready_to_ship',
    'shipped',
    'completed'
  ];
  previous_step integer;
  next_step integer;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'placed' then
      raise exception 'invalid_status_step';
    end if;
    return new;
  end if;

  if new.status is distinct from old.status then
    previous_step := array_position(sequence, old.status);
    next_step := array_position(sequence, new.status);
    if previous_step is null or next_step is null or next_step <> previous_step + 1 then
      raise exception 'invalid_status_step';
    end if;
  end if;

  if new.items_subtotal_twd is distinct from old.items_subtotal_twd
    or new.delivery_mode is distinct from old.delivery_mode
    or new.delivery_fee_twd is distinct from old.delivery_fee_twd
    or new.total_twd is distinct from old.total_twd
    or new.platform_fee_twd is distinct from old.platform_fee_twd
    or new.buyer_name is distinct from old.buyer_name
    or new.seller_name is distinct from old.seller_name
    or new.created_at is distinct from old.created_at
    or new.meeting_point_id is distinct from old.meeting_point_id
    or new.meeting_on is distinct from old.meeting_on
    or new.meeting_name_en is distinct from old.meeting_name_en
    or new.meeting_name_zh is distinct from old.meeting_name_zh
    or new.meeting_latitude is distinct from old.meeting_latitude
    or new.meeting_longitude is distinct from old.meeting_longitude
    or (new.buyer_id is distinct from old.buyer_id and new.buyer_id is not null)
    or (new.seller_id is distinct from old.seller_id and new.seller_id is not null)
  then
    raise exception 'order_snapshot_locked';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.create_marketplace_order(
  p_buyer_id uuid,
  p_seller_id uuid,
  p_delivery_mode text,
  p_items jsonb,
  p_meeting_point_id uuid,
  p_meeting_on date
) returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  buyer_role text;
  buyer_name text;
  seller_role text;
  seller_name text;
  delivery_fee integer;
  platform_fee integer;
  subtotal integer := 0;
  order_id uuid := gen_random_uuid();
  item jsonb;
  listing_id uuid;
  item_quantity integer;
  listing public.listings%rowtype;
  seen uuid[] := array[]::uuid[];
  lines jsonb := '[]'::jsonb;
  line jsonb;
  updated_rows integer;
  point public.marketplace_meeting_points%rowtype;
  taipei_today date := (timezone('Asia/Taipei', now()))::date;
begin
  if p_buyer_id = p_seller_id then
    raise exception 'cannot_buy_own_listing';
  end if;

  if p_delivery_mode = 'pickup' then
    delivery_fee := 0;
    if p_meeting_point_id is null or p_meeting_on is null or p_meeting_on < taipei_today then
      raise exception 'invalid_meeting';
    end if;
    select * into point
    from public.marketplace_meeting_points
    where id = p_meeting_point_id;
    if not found then
      raise exception 'invalid_meeting';
    end if;
  elsif p_delivery_mode = 'home' then
    delivery_fee := 80;
    if p_meeting_point_id is not null or p_meeting_on is not null then
      raise exception 'invalid_meeting';
    end if;
  else
    raise exception 'invalid_delivery';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'empty_order';
  end if;

  select role, display_name into buyer_role, buyer_name
  from public.marketplace_profiles
  where user_id = p_buyer_id;
  if not found or buyer_role not in ('buyer', 'both') then
    raise exception 'buyer_not_allowed';
  end if;

  select role, display_name into seller_role, seller_name
  from public.marketplace_profiles
  where user_id = p_seller_id;
  if not found or seller_role not in ('seller', 'both') then
    raise exception 'seller_not_allowed';
  end if;

  select platform_fee_twd into platform_fee
  from public.marketplace_settings
  where id = 1
  for update;
  if not found then
    raise exception 'settings_missing';
  end if;

  for item in select value from jsonb_array_elements(p_items)
  loop
    begin
      listing_id := (item->>'listing_id')::uuid;
      item_quantity := (item->>'quantity')::integer;
    exception
      when invalid_text_representation or numeric_value_out_of_range then
        raise exception 'invalid_item';
    end;

    if listing_id is null or item_quantity is null or item_quantity < 1 then
      raise exception 'invalid_item';
    end if;
    if listing_id = any (seen) then
      raise exception 'duplicate_listing';
    end if;
    seen := seen || listing_id;
  end loop;

  perform 1
  from public.listings
  where id = any (seen)
  order by id
  for update;

  foreach listing_id in array seen
  loop
    item_quantity := null;
    for item in select value from jsonb_array_elements(p_items)
    loop
      if (item->>'listing_id')::uuid = listing_id then
        item_quantity := (item->>'quantity')::integer;
      end if;
    end loop;

    select * into listing
    from public.listings
    where id = listing_id;

    if not found
      or listing.seller_id <> p_seller_id
      or listing.seller_id = p_buyer_id
      or listing.status <> 'active'
    then
      raise exception 'listing_not_available';
    end if;

    if listing.quantity < item_quantity then
      raise exception 'insufficient_stock';
    end if;

    update public.listings
    set quantity = quantity - item_quantity,
        updated_at = now()
    where id = listing_id
      and seller_id = p_seller_id
      and status = 'active'
      and quantity >= item_quantity;

    get diagnostics updated_rows = row_count;
    if updated_rows <> 1 then
      raise exception 'insufficient_stock';
    end if;

    subtotal := subtotal + (listing.price_twd * item_quantity);
    lines := lines || jsonb_build_array(
      jsonb_build_object(
        'listing_id', listing_id,
        'quantity', item_quantity,
        'unit_price_twd', listing.price_twd,
        'title_en', listing.title_en,
        'title_zh', listing.title_zh
      )
    );
  end loop;

  perform set_config('marketplace.actor_id', p_buyer_id::text, true);
  perform set_config('marketplace.actor_label', buyer_name, true);

  insert into public.orders (
    id,
    buyer_id,
    seller_id,
    buyer_name,
    seller_name,
    items_subtotal_twd,
    delivery_mode,
    delivery_fee_twd,
    total_twd,
    platform_fee_twd,
    status,
    meeting_point_id,
    meeting_on,
    meeting_name_en,
    meeting_name_zh,
    meeting_latitude,
    meeting_longitude
  )
  values (
    order_id,
    p_buyer_id,
    p_seller_id,
    buyer_name,
    seller_name,
    subtotal,
    p_delivery_mode,
    delivery_fee,
    subtotal + delivery_fee,
    platform_fee,
    'placed',
    case when p_delivery_mode = 'pickup' then point.id else null end,
    case when p_delivery_mode = 'pickup' then p_meeting_on else null end,
    case when p_delivery_mode = 'pickup' then point.name_en else null end,
    case when p_delivery_mode = 'pickup' then point.name_zh else null end,
    case when p_delivery_mode = 'pickup' then point.latitude else null end,
    case when p_delivery_mode = 'pickup' then point.longitude else null end
  );

  for line in select value from jsonb_array_elements(lines)
  loop
    insert into public.order_items (
      order_id,
      listing_id,
      quantity,
      unit_price_twd,
      title_en,
      title_zh
    )
    values (
      order_id,
      (line->>'listing_id')::uuid,
      (line->>'quantity')::integer,
      (line->>'unit_price_twd')::integer,
      line->>'title_en',
      line->>'title_zh'
    );
  end loop;

  return order_id;
end;
$$;

alter table public.marketplace_meeting_points enable row level security;
alter table public.orders enable row level security;

revoke all on table public.marketplace_meeting_points from anon, authenticated;
grant select, insert, update, delete on table public.marketplace_meeting_points to service_role;

-- A signed-in buyer, the seller of the order, or staff may read that order.
-- The browser still has no table grant, so these reads go through the server.
drop policy if exists "orders_select_party_or_staff" on public.orders;
create policy "orders_select_party_or_staff"
  on public.orders
  for select
  to authenticated
  using (
    buyer_id = (select auth.uid())
    or seller_id = (select auth.uid())
    or exists (
      select 1
      from public.profiles
      where profiles.id = (select auth.uid())
        and profiles.role in ('admin', 'super_admin')
    )
  );

drop policy if exists "meeting_points_select_authenticated" on public.marketplace_meeting_points;
create policy "meeting_points_select_authenticated"
  on public.marketplace_meeting_points
  for select
  to authenticated
  using (true);

revoke all on function public.create_marketplace_order(uuid, uuid, text, jsonb, uuid, date) from public, anon, authenticated;
grant execute on function public.create_marketplace_order(uuid, uuid, text, jsonb, uuid, date) to service_role;
revoke all on function public.marketplace_guard_order() from public, anon, authenticated;
