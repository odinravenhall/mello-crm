import { NextResponse, type NextRequest } from "next/server";
import { getMe } from "@/lib/auth";
import { ready, sql } from "@/lib/db";

export const dynamic = "force-dynamic";

// Alertes de la personne (Réglages → Notifications) : ventes, PPV non ouverts, mots-clés des fans, messages de l'admin.
// Le navigateur demande toutes les 20 s ce qui est arrivé depuis « since » ; il filtre selon les alertes cochées.
export async function GET(req: NextRequest) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Non connecté" }, { status: 401 });
  await ready();
  const since = new Date(Number(req.nextUrl.searchParams.get("since")) || Date.now() - 60_000);
  const only = me.models === null ? sql`` : me.models.length ? sql`and p.account_id = any(${me.models}::int[])` : sql`and false`;
  const onlyA = me.models === null ? sql`` : me.models.length ? sql`and a.account_id = any(${me.models}::int[])` : sql`and false`;
  const out: { kind: string; title: string; body: string; at: string; href?: string }[] = [];
  const sales = await sql<{ stars: number; model: string; fan: string; account_id: number; user_id: string; paid_at: Date }[]>`
    select p.stars, a.name as model, coalesce(nullif(trim(coalesce(f.first_name,'') || ' ' || coalesce(f.last_name,'')), ''), 'Un fan') as fan, p.account_id, p.user_id, p.paid_at
    from tg_ppv p join tg_accounts a on a.id = p.account_id left join tg_fans f on f.account_id = p.account_id and f.user_id = p.user_id
    where p.paid_at > ${since} ${only} order by p.paid_at limit 20`.catch(() => []);
  for (const s of sales) out.push({ kind: "sales", title: `Vente · ${s.model}`, body: `${s.fan} vient d’acheter un média à ${s.stars} ⭐`, at: s.paid_at.toISOString(), href: `/conversations?c=${s.account_id}:${s.user_id}` });
  const ppv = await sql<{ stars: number; model: string; fan: string; account_id: number; user_id: string; sent_at: Date }[]>`
    select p.stars, a.name as model, coalesce(nullif(trim(coalesce(f.first_name,'') || ' ' || coalesce(f.last_name,'')), ''), 'Un fan') as fan, p.account_id, p.user_id, p.sent_at
    from tg_ppv p join tg_accounts a on a.id = p.account_id left join tg_fans f on f.account_id = p.account_id and f.user_id = p.user_id
    where p.paid_at is null and p.sent_at + interval '10 minutes' > ${since} and p.sent_at + interval '10 minutes' <= now()
      and p.sent_by = ${me.id} ${only} limit 10`.catch(() => []);
  for (const s of ppv) out.push({ kind: "ppv", title: `PPV non ouvert · ${s.model}`, body: `${s.fan} n’a pas acheté ton média à ${s.stars} ⭐ depuis 10 min`, at: new Date(s.sent_at.getTime() + 600_000).toISOString(), href: `/conversations?c=${s.account_id}:${s.user_id}` });
  const alerts = await sql<{ word: string | null; text: string | null; account_id: number; user_id: string; created_at: Date }[]>`
    select a.word, a.text, a.account_id, a.user_id, a.created_at from tg_alerts a where a.created_at > ${since} and a.kind = 'keyword' ${onlyA} order by a.created_at limit 10`.catch(() => []);
  for (const a of alerts) out.push({ kind: "keywords", title: `Mot d’alerte : « ${a.word} »`, body: (a.text || "").slice(0, 120), at: a.created_at.toISOString(), href: `/conversations?c=${a.account_id}:${a.user_id}` });
  const team = await sql<{ name: string; text: string; created_at: Date }[]>`
    select u.name, m.text, m.created_at from team_messages m join users u on u.id = m.user_id where m.created_at > ${since} and m.user_id <> ${me.id} order by m.id limit 10`.catch(() => []);
  for (const t of team) out.push({ kind: "admin", title: `Message de ${t.name}`, body: t.text.slice(0, 160), at: t.created_at.toISOString() });
  return NextResponse.json({ now: Date.now(), items: out });
}
