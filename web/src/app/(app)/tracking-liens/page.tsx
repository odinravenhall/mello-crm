import { redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { sql } from "@/lib/db";
import { channels, links } from "@/lib/tracking";
import { getAgency } from "@/lib/agency";
import { CreateLink, LinksTable, WindowSeg, type LinkView } from "../tracking/TrkUi";
import { LinksHero } from "./Hero";

export const dynamic = "force-dynamic";

// Tracking → Liens : un lien par campagne, qui arrive par lui, et ce qu'il rapporte.
export default async function LinksPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const me = await requireMe();
  if (!me.rights.includes("tracking.view")) redirect("/");
  const sp = await searchParams;
  const d = [1, 7, 30, 90].includes(Number(sp.j)) ? Number(sp.j) : 30;
  const to = new Date(), from = new Date(Date.now() - d * 86400_000);
  const base = (process.env.PUBLIC_URL || "https://mellocrm.fun").replace(/\/$/, "");
  const [ls, chs, day, { tz }] = await Promise.all([links(me, from, to), channels(me), links(me, new Date(Date.now() - 86400_000), to), getAgency()]);
  const top24 = day.filter((l) => l.stars).sort((a, b) => b.stars - a.stars)[0];
  const only = me.models === null ? sql`` : me.models.length ? sql`and account_id = any(${me.models}::int[])` : sql`and false`;
  const [all] = await sql<{ stars: number; sales: number }[]>`select coalesce(sum(stars), 0)::int as stars, count(*)::int as sales from tg_ppv where paid_at >= ${from} ${only}`.catch(() => [{ stars: 0, sales: 0 }]);
  const models = await sql<{ id: number; name: string; username: string | null }[]>`select id, name, username from tg_accounts where session_enc is not null ${me.models === null ? sql`` : me.models.length ? sql`and id = any(${me.models}::int[])` : sql`and false`} order by created_at`.catch(() => []);

  const ch = ls.filter((l) => l.kind === "channel"), dm = ls.filter((l) => l.kind === "dm");
  const arrivals = ch.reduce((a, l) => a + l.arrivals, 0), pending = chs.reduce((a, c) => a + c.pending, 0);
  const dms = dm.reduce((a, l) => a + l.dms, 0), clicks = dm.reduce((a, l) => a + l.clicks, 0);
  const sales = ls.reduce((a, l) => a + l.sales, 0), stars = ls.reduce((a, l) => a + l.stars, 0);
  const rows: LinkView[] = ls.map((l) => ({
    id: l.id, kind: l.kind, name: l.name, source: l.source, color: l.color, publisher: l.publisher, href: l.kind === "dm" ? `${base}/t/${l.code}` : l.url || "",
    message: l.message, model: l.model, channel: l.channel, ours: l.ours, revoked: l.revoked, paused: l.paused, usage: l.usage, requested: l.requested,
    createdAt: l.createdAt, modelId: l.accountId, channelId: l.channelId, createdBy: l.createdBy, clicks: l.clicks, opens: l.opens, arrivals: l.arrivals, dms: l.dms, stars: l.stars, sales: l.sales,
  }));
  const canEdit = me.rights.includes("tracking.edit");

  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="sq-eyebrow">Tracking</p>
          <h1 className="sq-h1 mt-1">Liens de suivi</h1>
          <p className="mt-1.5 text-[13px]" style={{ color: "var(--sg-mute)" }}>Un lien par campagne : qui arrive par lui, et ce qu’il rapporte.</p>
        </div>
        <div className="flex items-center gap-2">
          <WindowSeg days={d} />
          {canEdit ? <CreateLink channels={chs.map((c) => ({ id: c.id, title: c.title, model: c.model }))} models={models} base={base} /> : null}
        </div>
      </div>
      <LinksHero arrivals={arrivals} pending={pending} dms={dms} writePct={clicks ? Math.round((dms / clicks) * 100) : null} sales={sales}
        salesPct={all.sales ? Math.round((sales / all.sales) * 100) : null} stars={stars} days={d}
        today={new Date().toLocaleDateString("fr-FR", { timeZone: tz, weekday: "long", day: "numeric", month: "long" })}
        last24={day.reduce((a, l) => a + l.stars, 0)} top24={top24 ? `${top24.name} (${top24.stars} ⭐)` : null} />
      <LinksTable rows={rows} days={d} canEdit={canEdit} models={models.map((m) => ({ id: m.id, name: m.name }))} channels={chs.map((c) => ({ id: c.id, title: c.title }))} />
    </div>
  );
}
