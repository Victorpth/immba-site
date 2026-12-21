import { listMeetingPoints } from "@/lib/marketplace-server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    return Response.json(await listMeetingPoints());
  } catch {
    return Response.json({ error: "load_failed" }, { status: 500 });
  }
}
