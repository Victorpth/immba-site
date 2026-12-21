import "server-only";

import type {
  CheckoutGroup,
  AdminTransaction,
  ListingQuote,
  ListingRecord,
  ListingStatus,
  ListingWrite,
  MarketplaceOrder,
  MarketplaceOrderItem,
  OrderStatus,
  SellerProfileInput,
} from "@/lib/marketplace-record";
import { isListingId, isOrderStatus, nextOrderStatus } from "@/lib/marketplace-record";
import { marketplacePhotoUrl, removeMarketplacePhoto, uploadMarketplacePhoto } from "@/lib/marketplace-photo";
import { createSupabaseServer } from "@/lib/supabase-server";
import { revalidatePath } from "next/cache";

const columns =
  "id, seller_id, title_en, title_zh, description_en, description_zh, price_twd, quantity, condition, category, course_name, status";

type MarketplaceRole = "buyer" | "seller" | "both";

export type MarketplaceProfile = {
  user_id: string;
  display_name: string;
  role: MarketplaceRole;
};

type Result<T> = { ok: true; value: T } | { ok: false; error: string; status: number };

function revalidateMarketplace() {
  revalidatePath("/en/marketplace");
  revalidatePath("/zh/marketplace");
  revalidatePath("/en/marketplace/me");
  revalidatePath("/zh/marketplace/me");
}

function asRole(value: unknown): MarketplaceRole | null {
  if (value === "buyer" || value === "seller" || value === "both") return value;
  return null;
}

function asText(value: unknown) {
  return typeof value === "string" ? value : null;
}

function asInt(value: unknown) {
  if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 2147483647) return value;
  return null;
}

function firstObjectName(value: unknown) {
  const rows = Array.isArray(value) ? value : [];
  const names = rows.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const record = row as { object_name?: unknown; sort_order?: unknown };
    const name = asText(record.object_name);
    const order = typeof record.sort_order === "number" ? record.sort_order : 0;
    return name ? [{ name, order }] : [];
  });
  names.sort((a, b) => a.order - b.order);
  return names[0]?.name ?? null;
}

function toListing(row: Record<string, unknown>, objectName: string | null): ListingRecord | null {
  const id = asText(row.id);
  const sellerId = asText(row.seller_id);
  const titleEn = asText(row.title_en);
  const titleZh = asText(row.title_zh);
  const descriptionEn = asText(row.description_en);
  const descriptionZh = asText(row.description_zh);
  const price = asInt(row.price_twd);
  const quantity = asInt(row.quantity);
  const condition = asText(row.condition);
  const category = asText(row.category);
  const status = asText(row.status);
  const course = row.course_name == null ? null : asText(row.course_name);
  if (
    !id ||
    !sellerId ||
    !titleEn ||
    !titleZh ||
    descriptionEn === null ||
    descriptionZh === null ||
    price === null ||
    quantity === null ||
    (condition !== "new" && condition !== "like_new" && condition !== "good" && condition !== "fair") ||
    (category !== "book" && category !== "course_material" && category !== "other") ||
    (status !== "active" && status !== "removed") ||
    (row.course_name != null && course === null)
  ) {
    return null;
  }
  return {
    id,
    seller_id: sellerId,
    title_en: titleEn,
    title_zh: titleZh,
    description_en: descriptionEn,
    description_zh: descriptionZh,
    price_twd: price,
    quantity,
    condition,
    category,
    course_name: course,
    status,
    image_url: marketplacePhotoUrl(objectName),
  };
}

export async function getMarketplaceProfile(userId: string): Promise<MarketplaceProfile | null> {
  const supabase = createSupabaseServer();
  const { data, error } = await supabase
    .from("marketplace_profiles")
    .select("user_id, display_name, role")
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data) return null;
  const role = asRole(data.role);
  const displayName = asText(data.display_name);
  const id = asText(data.user_id);
  if (!role || !displayName || !id) return null;
  return { user_id: id, display_name: displayName, role };
}

export async function createMarketplaceAccount(userId: string, displayName: string, role: "buyer" | "seller") {
  const supabase = createSupabaseServer();
  const { error } = await supabase.from("marketplace_profiles").insert({
    user_id: userId,
    display_name: displayName,
    role,
  });
  if (error?.code === "23505") return { ok: true as const };
  if (error) return { ok: false as const, error: "save_failed" };
  return { ok: true as const };
}

export async function grantBuyerRole(userId: string) {
  const existing = await getMarketplaceProfile(userId);
  if (!existing) return { ok: false as const, error: "buyer_required" };
  if (existing.role === "buyer" || existing.role === "both") return { ok: true as const };
  const supabase = createSupabaseServer();
  const { error } = await supabase.from("marketplace_profiles").update({ role: "both" }).eq("user_id", userId).eq("role", "seller");
  if (error) return { ok: false as const, error: "save_failed" };
  return { ok: true as const };
}

const checkoutKeyPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function missingRelation(error: { code?: string; message?: string } | null) {
  if (!error) return false;
  const message = error.message ?? "";
  return error.code === "42P01" || error.code === "PGRST205" || message.includes("schema cache");
}

async function ordersFromIds(ids: string[]): Promise<PlacedOrder[]> {
  if (!ids.length) return [];
  const supabase = createSupabaseServer();
  const { data } = await supabase.from("orders").select("id, seller_id").in("id", ids);
  return (data ?? []).flatMap((row) => {
    const id = asText(row.id);
    return id ? [{ order_id: id, seller_id: asText(row.seller_id) ?? "" }] : [];
  });
}

async function claimCheckout(userId: string, key: string | null) {
  if (!key || !checkoutKeyPattern.test(key)) return { kind: "skip" as const };
  const supabase = createSupabaseServer();
  const existing = await supabase
    .from("marketplace_checkout_requests")
    .select("order_ids")
    .eq("buyer_id", userId)
    .eq("idempotency_key", key)
    .maybeSingle();
  if (missingRelation(existing.error)) return { kind: "skip" as const };
  if (existing.error) return { kind: "busy" as const };
  const stored = Array.isArray(existing.data?.order_ids)
    ? existing.data.order_ids.filter((id): id is string => typeof id === "string")
    : [];
  if (stored.length) return { kind: "replay" as const, placed: await ordersFromIds(stored) };
  if (existing.data) return { kind: "busy" as const };
  const inserted = await supabase.from("marketplace_checkout_requests").insert({
    buyer_id: userId,
    idempotency_key: key,
    order_ids: [],
  });
  if (missingRelation(inserted.error)) return { kind: "skip" as const };
  if (inserted.error) return { kind: "busy" as const };
  return { kind: "proceed" as const };
}

async function finishCheckout(userId: string, key: string | null, orderIds: string[]) {
  if (!key || !checkoutKeyPattern.test(key)) return;
  const supabase = createSupabaseServer();
  if (!orderIds.length) {
    await supabase.from("marketplace_checkout_requests").delete().eq("buyer_id", userId).eq("idempotency_key", key);
    return;
  }
  await supabase
    .from("marketplace_checkout_requests")
    .update({ order_ids: orderIds })
    .eq("buyer_id", userId)
    .eq("idempotency_key", key);
}

async function notifyUser(userId: string | null, kind: string, orderId: string) {
  if (!userId) return;
  const supabase = createSupabaseServer();
  await supabase.from("marketplace_notifications").insert({ user_id: userId, kind, order_id: orderId });
}

async function ensureSeller(userId: string, profile: SellerProfileInput | null): Promise<Result<true>> {
  const existing = await getMarketplaceProfile(userId);
  const supabase = createSupabaseServer();
  if (!existing) {
    if (!profile) return { ok: false, error: "display_name_required", status: 400 };
    const { error } = await supabase.from("marketplace_profiles").insert({
      user_id: userId,
      display_name: profile.display_name,
      role: "seller",
      phone: profile.phone,
    });
    if (error?.code === "23505") {
      const again = await getMarketplaceProfile(userId);
      if (again?.role === "buyer") return { ok: false, error: "seller_required", status: 403 };
      return { ok: true, value: true };
    }
    if (error) return { ok: false, error: "save_failed", status: 500 };
    return { ok: true, value: true };
  }
  if (existing.role === "seller" || existing.role === "both") return { ok: true, value: true };
  return { ok: false, error: "seller_required", status: 403 };
}

async function imageName(listingId: string) {
  const supabase = createSupabaseServer();
  const { data, error } = await supabase
    .from("listing_images")
    .select("object_name, sort_order")
    .eq("listing_id", listingId)
    .order("sort_order", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error || !data) return null;
  return asText(data.object_name);
}

export async function listActiveListings(): Promise<ListingRecord[]> {
  const supabase = createSupabaseServer();
  const { data, error } = await supabase
    .from("listings")
    .select(`${columns}, listing_images(object_name, sort_order)`)
    .eq("status", "active")
    .order("created_at", { ascending: false });
  if (error) throw new Error("Could not load listings.");
  return (data ?? []).flatMap((row) => {
    const record = row as Record<string, unknown>;
    const listing = toListing(record, firstObjectName(record.listing_images));
    return listing ? [listing] : [];
  });
}

export async function listOwnListings(userId: string): Promise<ListingRecord[]> {
  const supabase = createSupabaseServer();
  const { data, error } = await supabase
    .from("listings")
    .select(`${columns}, listing_images(object_name, sort_order)`)
    .eq("seller_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw new Error("Could not load listings.");
  return (data ?? []).flatMap((row) => {
    const record = row as Record<string, unknown>;
    const listing = toListing(record, firstObjectName(record.listing_images));
    return listing ? [listing] : [];
  });
}

export type MarketplaceNotice = {
  id: string;
  kind: string;
  order_id: string | null;
  read_at: string | null;
  created_at: string;
};

export async function listNotifications(userId: string): Promise<MarketplaceNotice[]> {
  const supabase = createSupabaseServer();
  const { data, error } = await supabase
    .from("marketplace_notifications")
    .select("id, kind, order_id, read_at, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(30);
  if (error) return [];
  return (data ?? []).flatMap((row) => {
    const id = asText(row.id);
    const kind = asText(row.kind);
    const created = asText(row.created_at);
    if (!id || !kind || !created) return [];
    return [{ id, kind, order_id: asText(row.order_id), read_at: asText(row.read_at), created_at: created }];
  });
}

export async function markNotificationsRead(userId: string, id: string | null) {
  const supabase = createSupabaseServer();
  const query = supabase.from("marketplace_notifications").update({ read_at: new Date().toISOString() }).eq("user_id", userId).is("read_at", null);
  const { error } = id ? await query.eq("id", id) : await query;
  return !error;
}

const orderErrors = [
  "cannot_buy_own_listing",
  "buyer_not_allowed",
  "seller_not_allowed",
  "invalid_delivery",
  "invalid_meeting",
  "meeting_setup_required",
  "empty_order",
  "invalid_item",
  "duplicate_listing",
  "listing_not_available",
  "insufficient_stock",
  "settings_missing",
  "invalid_status_step",
  "not_your_order",
  "order_not_found",
  "order_snapshot_locked",
] as const;

function orderErrorCode(error: { message?: string; details?: string | null }) {
  const blob = `${error.message ?? ""}\n${error.details ?? ""}`;
  return orderErrors.find((code) => blob.includes(code)) ?? "save_failed";
}

async function ensureBuyer(userId: string, profile: SellerProfileInput | null): Promise<Result<true>> {
  const existing = await getMarketplaceProfile(userId);
  const supabase = createSupabaseServer();
  if (!existing) {
    if (!profile) return { ok: false, error: "display_name_required", status: 400 };
    const { error } = await supabase.from("marketplace_profiles").insert({
      user_id: userId,
      display_name: profile.display_name,
      role: "buyer",
      phone: profile.phone,
    });
    if (error?.code === "23505") {
      const again = await getMarketplaceProfile(userId);
      if (again?.role === "seller") return { ok: false, error: "buyer_required", status: 403 };
      return { ok: true, value: true };
    }
    if (error) return { ok: false, error: "save_failed", status: 500 };
    return { ok: true, value: true };
  }
  if (existing.role === "buyer" || existing.role === "both") return { ok: true, value: true };
  return { ok: false, error: "buyer_required", status: 403 };
}

export async function getListingsByIds(ids: string[]): Promise<ListingQuote[]> {
  const unique = [...new Set(ids)].slice(0, 20);
  if (!unique.length) return [];
  const supabase = createSupabaseServer();
  const { data, error } = await supabase
    .from("listings")
    .select(`${columns}, listing_images(object_name, sort_order)`)
    .in("id", unique);
  if (error) throw new Error("Could not load listings.");
  const rows = (data ?? []).flatMap((row) => {
    const record = row as Record<string, unknown>;
    const listing = toListing(record, firstObjectName(record.listing_images));
    return listing ? [listing] : [];
  });
  const sellerIds = [...new Set(rows.map((row) => row.seller_id))];
  const { data: profiles } = await supabase.from("marketplace_profiles").select("user_id, display_name").in("user_id", sellerIds);
  const names = new Map<string, string>();
  for (const profile of profiles ?? []) {
    const id = asText(profile.user_id);
    const name = asText(profile.display_name);
    if (id && name) names.set(id, name);
  }
  return rows.map((row) => ({ ...row, seller_name: names.get(row.seller_id) ?? "" }));
}

export type PlacedOrder = { order_id: string; seller_id: string };
export type FailedOrder = { seller_id: string; error: string };

export async function placeMarketplaceOrders(
  userId: string,
  profile: SellerProfileInput | null,
  groups: CheckoutGroup[],
  idempotencyKey: string | null = null,
): Promise<Result<{ placed: PlacedOrder[]; failed: FailedOrder[] }>> {
  const buyer = await ensureBuyer(userId, profile);
  if (!buyer.ok) return buyer;
  const claim = await claimCheckout(userId, idempotencyKey);
  if (claim.kind === "busy") return { ok: false, error: "order_in_progress", status: 409 };
  if (claim.kind === "replay") return { ok: true, value: { placed: claim.placed, failed: [] } };

  const ids = groups.flatMap((group) => group.items.map((item) => item.listing_id));
  const listings = await getListingsByIds(ids);
  const byId = new Map(listings.map((listing) => [listing.id, listing]));

  for (const group of groups) {
    if (group.seller_id === userId) return { ok: false, error: "cannot_buy_own_listing", status: 400 };
    for (const item of group.items) {
      const listing = byId.get(item.listing_id);
      if (!listing || listing.status !== "active") return { ok: false, error: "listing_not_available", status: 400 };
      if (listing.seller_id !== group.seller_id) return { ok: false, error: "invalid_item", status: 400 };
      if (listing.seller_id === userId) return { ok: false, error: "cannot_buy_own_listing", status: 400 };
      if (item.quantity > listing.quantity) return { ok: false, error: "insufficient_stock", status: 400 };
    }
  }

  const supabase = createSupabaseServer();
  const placed: PlacedOrder[] = [];
  const failed: FailedOrder[] = [];
  for (const group of groups) {
    let data: unknown = null;
    let error: { message?: string; details?: string | null } | null = null;
    if (group.delivery_mode === "pickup") {
      if (!group.meeting_address || !group.meeting_on) {
        return { ok: false, error: "invalid_meeting", status: 400 };
      }
      const clicked =
        group.meeting_latitude !== null && group.meeting_longitude !== null
          ? await reverseGeocodeMeetingPoint(group.meeting_latitude, group.meeting_longitude)
          : null;
      const place = clicked ?? (await geocodeMeetingAddress(group.meeting_address));
      if (!place) return { ok: false, error: "invalid_meeting", status: 400 };
      const created = await supabase.rpc("create_marketplace_address_order", {
        p_buyer_id: userId,
        p_seller_id: group.seller_id,
        p_items: group.items,
        p_meeting_address: place.address,
        p_meeting_latitude: place.latitude,
        p_meeting_longitude: place.longitude,
        p_meeting_on: group.meeting_on,
      });
      data = created.data;
      error = created.error;
      if (error && `${error.message ?? ""}`.includes("create_marketplace_address_order")) {
        return { ok: false, error: "meeting_setup_required", status: 503 };
      }
    } else {
      const created = await supabase.rpc("create_marketplace_order", {
        p_buyer_id: userId,
        p_seller_id: group.seller_id,
        p_delivery_mode: group.delivery_mode,
        p_items: group.items,
      });
      data = created.data;
      error = created.error;
    }
    const orderId = asText(data);
    if (error || !orderId) {
      failed.push({ seller_id: group.seller_id, error: error ? orderErrorCode(error) : "save_failed" });
      continue;
    }
    const buyerProfile = await getMarketplaceProfile(userId);
    await recordStatusEvent(orderId, "placed", userId, buyerProfile?.display_name ?? profile?.display_name ?? "");
    await notifyUser(group.seller_id, "order_received", orderId);
    placed.push({ order_id: orderId, seller_id: group.seller_id });
  }

  await finishCheckout(userId, claim.kind === "proceed" ? idempotencyKey : null, placed.map((order) => order.order_id));
  if (!placed.length) {
    return { ok: false, error: failed[0]?.error ?? "save_failed", status: 400 };
  }
  revalidateMarketplace();
  return { ok: true, value: { placed, failed } };
}

export async function getListing(id: string): Promise<ListingRecord | null> {
  const supabase = createSupabaseServer();
  const { data, error } = await supabase.from("listings").select(columns).eq("id", id).maybeSingle();
  if (error || !data) return null;
  return toListing(data as Record<string, unknown>, await imageName(id));
}

async function storePhoto(bytes: Uint8Array | null) {
  if (!bytes) return { ok: true as const, objectName: null };
  return uploadMarketplacePhoto(bytes);
}

async function attachPhoto(listingId: string, objectName: string, previous: string | null) {
  const supabase = createSupabaseServer();
  if (previous) {
    const { data, error } = await supabase
      .from("listing_images")
      .update({ object_name: objectName })
      .eq("listing_id", listingId)
      .select("id");
    if (error || !data?.length) return false;
    if (previous !== objectName) await removeMarketplacePhoto(previous);
    return true;
  }
  const { error } = await supabase.from("listing_images").insert({
    listing_id: listingId,
    object_name: objectName,
    sort_order: 0,
  });
  return !error;
}

export async function createListing(
  userId: string,
  value: ListingWrite,
  profile: SellerProfileInput | null,
  photo: Uint8Array | null,
): Promise<Result<ListingRecord>> {
  const seller = await ensureSeller(userId, profile);
  if (!seller.ok) return seller;

  const uploaded = await storePhoto(photo);
  if (!uploaded.ok) return { ok: false, error: uploaded.error, status: uploaded.error === "photo_failed" ? 500 : 400 };

  const supabase = createSupabaseServer();
  const { data, error } = await supabase
    .from("listings")
    .insert({
      seller_id: userId,
      title_en: value.title_en,
      title_zh: value.title_zh,
      description_en: value.description_en,
      description_zh: value.description_zh,
      price_twd: value.price_twd,
      quantity: value.quantity,
      condition: value.condition,
      category: value.category,
      course_name: value.course_name,
      status: "active",
    })
    .select(columns)
    .single();
  if (error || !data) {
    if (uploaded.objectName) await removeMarketplacePhoto(uploaded.objectName);
    return { ok: false, error: "save_failed", status: 500 };
  }

  const listing = toListing(data as Record<string, unknown>, null);
  if (!listing) return { ok: false, error: "save_failed", status: 500 };
  if (uploaded.objectName) {
    const attached = await attachPhoto(listing.id, uploaded.objectName, null);
    if (!attached) {
      await removeMarketplacePhoto(uploaded.objectName);
      await supabase.from("listings").delete().eq("id", listing.id).eq("seller_id", userId);
      return { ok: false, error: "photo_failed", status: 500 };
    }
    listing.image_url = marketplacePhotoUrl(uploaded.objectName);
  }
  revalidateMarketplace();
  return { ok: true, value: listing };
}

export async function updateListing(
  userId: string,
  id: string,
  value: ListingWrite,
  photo: Uint8Array | null,
  removePhoto: boolean,
): Promise<Result<ListingRecord>> {
  const existing = await getListing(id);
  if (!existing || existing.seller_id !== userId) return { ok: false, error: "not_found", status: 404 };

  const uploaded = await storePhoto(photo);
  if (!uploaded.ok) return { ok: false, error: uploaded.error, status: uploaded.error === "photo_failed" ? 500 : 400 };

  const supabase = createSupabaseServer();
  const { data, error } = await supabase
    .from("listings")
    .update({
      title_en: value.title_en,
      title_zh: value.title_zh,
      description_en: value.description_en,
      description_zh: value.description_zh,
      price_twd: value.price_twd,
      quantity: value.quantity,
      condition: value.condition,
      category: value.category,
      course_name: value.course_name,
      status: value.status,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .eq("seller_id", userId)
    .select(columns)
    .maybeSingle();
  if (error || !data) {
    if (uploaded.objectName) await removeMarketplacePhoto(uploaded.objectName);
    return { ok: false, error: error ? "save_failed" : "not_found", status: error ? 500 : 404 };
  }

  const previous = await imageName(id);
  if (uploaded.objectName) {
    const attached = await attachPhoto(id, uploaded.objectName, previous);
    if (!attached) {
      await removeMarketplacePhoto(uploaded.objectName);
      return { ok: false, error: "photo_failed", status: 500 };
    }
  } else if (removePhoto && previous) {
    const { error: imageError } = await supabase.from("listing_images").delete().eq("listing_id", id);
    if (imageError) return { ok: false, error: "photo_failed", status: 500 };
    await removeMarketplacePhoto(previous);
  }

  const listing = toListing(data as Record<string, unknown>, uploaded.objectName ?? (removePhoto ? null : previous));
  if (!listing) return { ok: false, error: "save_failed", status: 500 };
  revalidateMarketplace();
  return { ok: true, value: listing };
}

const orderColumns =
  "id, buyer_id, seller_id, buyer_name, seller_name, items_subtotal_twd, delivery_fee_twd, delivery_mode, meeting_on, meeting_address, meeting_name_en, meeting_name_zh, total_twd, status, created_at, updated_at, order_items(title_en, title_zh, quantity, unit_price_twd)";
const orderColumnsLegacy =
  "id, buyer_id, seller_id, buyer_name, seller_name, items_subtotal_twd, delivery_fee_twd, total_twd, status, created_at, updated_at, order_items(title_en, title_zh, quantity, unit_price_twd)";

function missingMeetingColumns(error: { message?: string } | null) {
  const message = error?.message ?? "";
  return message.includes("meeting_on") || message.includes("meeting_address") || message.includes("delivery_mode") || message.includes("meeting_name");
}

function toOrderItem(value: unknown): MarketplaceOrderItem | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  const titleEn = asText(row.title_en);
  const titleZh = asText(row.title_zh);
  const quantity = asInt(row.quantity);
  const price = asInt(row.unit_price_twd);
  if (!titleEn || !titleZh || quantity === null || quantity < 1 || price === null) return null;
  return { title_en: titleEn, title_zh: titleZh, quantity, unit_price_twd: price };
}

function toOrder(row: Record<string, unknown>): MarketplaceOrder | null {
  const id = asText(row.id);
  const buyerName = asText(row.buyer_name);
  const sellerName = asText(row.seller_name);
  const subtotal = asInt(row.items_subtotal_twd);
  const deliveryFee = asInt(row.delivery_fee_twd);
  const deliveryMode = row.delivery_mode === "pickup" || row.delivery_mode === "home" ? row.delivery_mode : null;
  const meetingOn = asText(row.meeting_on);
  const meetingAddress = asText(row.meeting_address);
  const meetingNameEn = asText(row.meeting_name_en) ?? meetingAddress;
  const meetingNameZh = asText(row.meeting_name_zh) ?? meetingAddress;
  const total = asInt(row.total_twd);
  const status = asText(row.status);
  const createdAt = asText(row.created_at);
  const updatedAt = asText(row.updated_at);
  const items = Array.isArray(row.order_items) ? row.order_items.flatMap((item) => {
    const parsed = toOrderItem(item);
    return parsed ? [parsed] : [];
  }) : [];
  if (!id || !buyerName || !sellerName || subtotal === null || deliveryFee === null || total === null || !isOrderStatus(status) || !createdAt || !updatedAt) {
    return null;
  }
  return {
    id,
    buyer_id: row.buyer_id == null ? null : asText(row.buyer_id),
    seller_id: row.seller_id == null ? null : asText(row.seller_id),
    buyer_name: buyerName,
    seller_name: sellerName,
    items_subtotal_twd: subtotal,
    delivery_fee_twd: deliveryFee,
    delivery_mode: deliveryMode,
    meeting_on: meetingOn,
    meeting_address: meetingAddress,
    meeting_name_en: meetingNameEn,
    meeting_name_zh: meetingNameZh,
    total_twd: total,
    status,
    created_at: createdAt,
    updated_at: updatedAt,
    items,
  };
}

export async function listMyOrders(userId: string): Promise<{ buyerOrders: MarketplaceOrder[]; sellerOrders: MarketplaceOrder[] }> {
  if (!isListingId(userId)) return { buyerOrders: [], sellerOrders: [] };
  const supabase = createSupabaseServer();
  const first = await supabase
    .from("orders")
    .select(orderColumns)
    .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`)
    .order("created_at", { ascending: false });
  const loaded = first.error && missingMeetingColumns(first.error)
    ? await supabase
        .from("orders")
        .select(orderColumnsLegacy)
        .or(`buyer_id.eq.${userId},seller_id.eq.${userId}`)
        .order("created_at", { ascending: false })
    : first;
  const data = loaded.data;
  const error = loaded.error;
  if (error) throw new Error("Could not load orders.");
  const orders = (data ?? []).flatMap((row) => {
    const order = toOrder(row as Record<string, unknown>);
    return order ? [order] : [];
  });
  return {
    buyerOrders: orders.filter((order) => order.buyer_id === userId),
    sellerOrders: orders.filter((order) => order.seller_id === userId),
  };
}

async function loadOrder(orderId: string): Promise<MarketplaceOrder | null> {
  const supabase = createSupabaseServer();
  const first = await supabase.from("orders").select(orderColumns).eq("id", orderId).maybeSingle();
  const loaded = first.error && missingMeetingColumns(first.error)
    ? await supabase.from("orders").select(orderColumnsLegacy).eq("id", orderId).maybeSingle()
    : first;
  if (loaded.error || !loaded.data) return null;
  return toOrder(loaded.data as Record<string, unknown>);
}

async function recordStatusEvent(orderId: string, status: OrderStatus, actorId: string, actorLabel: string) {
  const supabase = createSupabaseServer();
  const { data, error } = await supabase
    .from("order_status_events")
    .select("id, actor_id")
    .eq("order_id", orderId)
    .eq("status", status)
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) return false;
  const latest = data?.[0];
  if (!latest) {
    const { error: insertError } = await supabase.from("order_status_events").insert({
      order_id: orderId,
      status,
      actor_id: actorId,
      actor_label: actorLabel || null,
    });
    return !insertError;
  }
  if (latest.actor_id) return true;
  const { error: updateError } = await supabase
    .from("order_status_events")
    .update({ actor_id: actorId, actor_label: actorLabel || null })
    .eq("id", latest.id);
  return !updateError;
}

export async function advanceMarketplaceOrder(
  userId: string,
  orderId: string,
  nextStatus: OrderStatus,
): Promise<Result<MarketplaceOrder>> {
  if (!isListingId(userId) || !isListingId(orderId)) return { ok: false, error: "invalid_request", status: 400 };
  const current = await loadOrder(orderId);
  if (!current) return { ok: false, error: "order_not_found", status: 404 };
  if (nextOrderStatus(current.status) !== nextStatus) return { ok: false, error: "invalid_status_step", status: 400 };
  if (current.status === "placed") {
    if (current.buyer_id !== userId) return { ok: false, error: "not_your_order", status: 403 };
  } else if (current.seller_id !== userId) {
    return { ok: false, error: "not_your_order", status: 403 };
  }

  const profile = await getMarketplaceProfile(userId);
  const supabase = createSupabaseServer();
  const { data, error } = await supabase
    .from("orders")
    .update({ status: nextStatus })
    .eq("id", orderId)
    .eq("status", current.status)
    .select("id");
  if (error) return { ok: false, error: orderErrorCode(error), status: 400 };
  if (!data?.length) return { ok: false, error: "invalid_status_step", status: 400 };

  const recorded = await recordStatusEvent(orderId, nextStatus, userId, profile?.display_name ?? "");
  if (!recorded) return { ok: false, error: "save_failed", status: 500 };
  if (nextStatus === "awaiting_payment") await notifyUser(current.seller_id, "payment_declared", orderId);
  if (nextStatus === "payment_confirmed") await notifyUser(current.buyer_id, "payment_confirmed", orderId);
  if (nextStatus === "shipped") {
    await notifyUser(current.buyer_id, "shipped", orderId);
    await notifyUser(current.seller_id, "shipped", orderId);
  }
  if (nextStatus === "completed") {
    await notifyUser(current.buyer_id, "completed", orderId);
    await notifyUser(current.seller_id, "completed", orderId);
  }

  const updated = await loadOrder(orderId);
  if (!updated) return { ok: false, error: "save_failed", status: 500 };
  revalidateMarketplace();
  return { ok: true, value: updated };
}

function revalidateAdminMarketplace() {
  revalidatePath("/en/admin/marketplace");
  revalidatePath("/zh/admin/marketplace");
}

export async function listModerationListings(): Promise<ListingQuote[]> {
  const supabase = createSupabaseServer();
  const { data, error } = await supabase
    .from("listings")
    .select(`${columns}, listing_images(object_name, sort_order)`)
    .order("created_at", { ascending: false });
  if (error) throw new Error("Could not load listings.");
  const rows = (data ?? []).flatMap((row) => {
    const record = row as Record<string, unknown>;
    const listing = toListing(record, firstObjectName(record.listing_images));
    return listing ? [listing] : [];
  });
  const sellerIds = [...new Set(rows.map((row) => row.seller_id))];
  const names = new Map<string, string>();
  if (sellerIds.length) {
    const { data: profiles } = await supabase.from("marketplace_profiles").select("user_id, display_name").in("user_id", sellerIds);
    for (const profile of profiles ?? []) {
      const id = asText(profile.user_id);
      const name = asText(profile.display_name);
      if (id && name) names.set(id, name);
    }
  }
  return rows.map((row) => ({ ...row, seller_name: names.get(row.seller_id) ?? "" }));
}

export async function setListingSaleStatus(listingId: string, status: ListingStatus): Promise<Result<ListingQuote>> {
  if (!isListingId(listingId) || (status !== "active" && status !== "removed")) {
    return { ok: false, error: "invalid_request", status: 400 };
  }
  const supabase = createSupabaseServer();
  const { data, error } = await supabase
    .from("listings")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", listingId)
    .select(`${columns}, listing_images(object_name, sort_order)`)
    .maybeSingle();
  if (error) return { ok: false, error: "save_failed", status: 500 };
  if (!data) return { ok: false, error: "not_found", status: 404 };
  const record = data as Record<string, unknown>;
  const listing = toListing(record, firstObjectName(record.listing_images));
  if (!listing) return { ok: false, error: "save_failed", status: 500 };
  const { data: profile } = await supabase
    .from("marketplace_profiles")
    .select("display_name")
    .eq("user_id", listing.seller_id)
    .maybeSingle();
  revalidateMarketplace();
  revalidateAdminMarketplace();
  return { ok: true, value: { ...listing, seller_name: asText(profile?.display_name) ?? "" } };
}

function earliestAwaiting(value: unknown) {
  const rows = Array.isArray(value) ? value : [];
  const times = rows.flatMap((row) => {
    if (!row || typeof row !== "object") return [];
    const record = row as { status?: unknown; created_at?: unknown };
    const status = asText(record.status);
    const createdAt = asText(record.created_at);
    return status === "awaiting_payment" && createdAt ? [createdAt] : [];
  });
  times.sort();
  return times[0] ?? null;
}

function toAdminTransaction(row: Record<string, unknown>): AdminTransaction | null {
  const order = toOrder(row);
  const fee = asInt(row.platform_fee_twd);
  if (!order || fee === null) return null;
  return { ...order, platform_fee_twd: fee, awaiting_payment_at: earliestAwaiting(row.order_status_events) };
}

export async function listAdminTransactions(): Promise<AdminTransaction[]> {
  const supabase = createSupabaseServer();
  const first = await supabase
    .from("orders")
    .select(`${orderColumns}, platform_fee_twd, order_status_events(status, created_at)`)
    .order("created_at", { ascending: false });
  const loaded = first.error && missingMeetingColumns(first.error)
    ? await supabase
        .from("orders")
        .select(`${orderColumnsLegacy}, platform_fee_twd, order_status_events(status, created_at)`)
        .order("created_at", { ascending: false })
    : first;
  const data = loaded.data;
  const error = loaded.error;
  if (error) throw new Error("Could not load orders.");
  return (data ?? []).flatMap((row) => {
    const order = toAdminTransaction(row as Record<string, unknown>);
    return order ? [order] : [];
  });
}

export async function getPlatformFee(): Promise<number | null> {
  const supabase = createSupabaseServer();
  const { data, error } = await supabase.from("marketplace_settings").select("platform_fee_twd").eq("id", 1).maybeSingle();
  if (error || !data) return null;
  return asInt(data.platform_fee_twd);
}

export async function setPlatformFee(userId: string, fee: number): Promise<Result<number>> {
  if (!isListingId(userId) || !Number.isInteger(fee) || fee < 0 || fee > 100000) {
    return { ok: false, error: "invalid_fee", status: 400 };
  }
  const supabase = createSupabaseServer();
  const { data: profile, error: profileError } = await supabase.from("profiles").select("role").eq("id", userId).maybeSingle();
  if (profileError) return { ok: false, error: "save_failed", status: 500 };
  if (profile?.role !== "super_admin") return { ok: false, error: "forbidden", status: 403 };

  const { data, error } = await supabase
    .from("marketplace_settings")
    .update({ platform_fee_twd: fee })
    .eq("id", 1)
    .select("platform_fee_twd")
    .maybeSingle();
  if (error) return { ok: false, error: "save_failed", status: 500 };
  const saved = asInt(data?.platform_fee_twd);
  if (saved === null) return { ok: false, error: "settings_missing", status: 500 };
  revalidateAdminMarketplace();
  return { ok: true, value: saved };
}

export type MeetingPoint = {
  id: string;
  name_en: string;
  name_zh: string;
  latitude: number;
  longitude: number;
};

export async function geocodeMeetingAddress(address: string) {
  const query = address.trim();
  if (query.length < 3 || query.length > 300) return null;
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  url.searchParams.set("q", query);
  const response = await fetch(url, {
    headers: { "User-Agent": "immba-prime-marketplace/1.0 (teaching site)" },
    cache: "no-store",
  });
  if (!response.ok) return null;
  const body: unknown = await response.json().catch(() => null);
  if (!Array.isArray(body) || !body[0] || typeof body[0] !== "object") return null;
  const row = body[0] as { lat?: unknown; lon?: unknown; display_name?: unknown };
  const latitude = typeof row.lat === "string" ? Number(row.lat) : null;
  const longitude = typeof row.lon === "string" ? Number(row.lon) : null;
  const label = typeof row.display_name === "string" ? row.display_name.trim() : "";
  if (!label || latitude === null || longitude === null || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  return { address: label.slice(0, 300), latitude, longitude };
}

export async function reverseGeocodeMeetingPoint(latitude: number, longitude: number) {
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) return null;
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) return null;
  const url = new URL("https://nominatim.openstreetmap.org/reverse");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("lat", String(latitude));
  url.searchParams.set("lon", String(longitude));
  const response = await fetch(url, {
    headers: { "User-Agent": "immba-prime-marketplace/1.0 (teaching site)" },
    cache: "no-store",
  });
  if (!response.ok) return null;
  const body: unknown = await response.json().catch(() => null);
  if (!body || typeof body !== "object") return null;
  const label = typeof (body as { display_name?: unknown }).display_name === "string"
    ? (body as { display_name: string }).display_name.trim()
    : "";
  if (label.length < 3) return null;
  return { address: label.slice(0, 300), latitude, longitude };
}

export async function listMeetingPoints(): Promise<MeetingPoint[]> {
  const supabase = createSupabaseServer();
  const { data, error } = await supabase
    .from("marketplace_meeting_points")
    .select("id, name_en, name_zh, latitude, longitude")
    .order("sort_order", { ascending: true });
  if (error) throw new Error("Could not load meeting points.");
  return (data ?? []).flatMap((row) => {
    const id = asText(row.id);
    const nameEn = asText(row.name_en);
    const nameZh = asText(row.name_zh);
    const latitude = typeof row.latitude === "number" ? row.latitude : Number(row.latitude);
    const longitude = typeof row.longitude === "number" ? row.longitude : Number(row.longitude);
    if (!id || !nameEn || !nameZh || !Number.isFinite(latitude) || !Number.isFinite(longitude)) return [];
    return [{ id, name_en: nameEn, name_zh: nameZh, latitude, longitude }];
  });
}
