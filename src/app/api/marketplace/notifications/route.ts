import { getAccess, isAccountId } from "@/lib/auth-access";
import { listNotifications, markNotificationsRead } from "@/lib/marketplace-server";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const access = await getAccess();
  if (access.status !== "authenticated") return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const notifications = await listNotifications(access.userId);
  return NextResponse.json({
    notifications,
    unread: notifications.filter((item) => !item.read_at).length,
  });
}

export async function POST(request: Request) {
  const access = await getAccess();
  if (access.status !== "authenticated") return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { id?: unknown } | null;
  const id = typeof body?.id === "string" ? body.id : null;
  if (id && !isAccountId(id)) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  const saved = await markNotificationsRead(access.userId, id);
  if (!saved) return NextResponse.json({ error: "save_failed" }, { status: 500 });
  return NextResponse.json({ ok: true });
}
