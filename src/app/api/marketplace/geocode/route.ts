import { getAccess } from "@/lib/auth-access";
import { geocodeMeetingAddress, reverseGeocodeMeetingPoint } from "@/lib/marketplace-server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const access = await getAccess();
  if (access.status !== "authenticated") return Response.json({ error: "unauthorized" }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid_request" }, { status: 400 });
  }
  const record = body && typeof body === "object" ? (body as { address?: unknown; latitude?: unknown; longitude?: unknown }) : null;
  const latitude = typeof record?.latitude === "number" ? record.latitude : null;
  const longitude = typeof record?.longitude === "number" ? record.longitude : null;
  const address = typeof record?.address === "string" ? record.address : "";
  try {
    const place =
      latitude !== null && longitude !== null
        ? await reverseGeocodeMeetingPoint(latitude, longitude)
        : await geocodeMeetingAddress(address);
    if (!place) return Response.json({ error: "address_not_found" }, { status: 404 });
    return Response.json(place);
  } catch {
    return Response.json({ error: "load_failed" }, { status: 500 });
  }
}
