import { NextResponse } from "next/server";
import { apiAuth, keyModels, period } from "@/lib/apikey";
import { getAgency } from "@/lib/agency";
import { shifts } from "@/lib/stats";

export const dynamic = "force-dynamic";

// GET /api/v1/shifts?from&to[&chatter=ID] : qui était connecté, quand, et ce qu'il a fait pendant (une pause de 15 min = nouveau shift).
export async function GET(req: Request) {
  const k = await apiAuth(req);
  if (k instanceof NextResponse) return k;
  const u = new URL(req.url);
  const per = period(u);
  if (!per) return NextResponse.json({ error: "Période invalide (from/to en AAAA-MM-JJ, 366 jours au plus)" }, { status: 400 });
  const by = Number(u.searchParams.get("chatter")) || null;
  const { tz } = await getAgency();
  const list = await shifts({ from: per.from, to: per.to, tz, unit: "day", models: keyModels(k), acc: null, by, byIds: null, tag: "", label: "", key: "custom", fromDay: "", toDay: "" });
  return NextResponse.json({
    from: per.from, to: per.to,
    shifts: list.map((x) => ({ chatter_id: x.userId, chatter: x.name, start: x.start, end: x.end, active_minutes: x.minutes, messages: x.messages, ppv_sent: x.ppv, ppv_sold: x.sales, revenue_stars: x.stars })),
  });
}
