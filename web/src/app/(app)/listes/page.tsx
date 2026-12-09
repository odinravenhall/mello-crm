import Link from "next/link";
import { redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { ready, sql } from "@/lib/db";
import { getAgency } from "@/lib/agency";
import { getTiers, TIER_KEYS } from "@/lib/tiers";
import { TiersInline } from "./TiersEdit";
import { nf, when } from "@/ui/fmt";
import { Avatar } from "../conversations/shared";
import { ArrowLeft, Users } from "lucide-react";
import { ListActions, ListHero, ListTile, NewListButton, type ListRow } from "./ListActions";

export const dynamic = "force-dynamic";

// Paliers de dépense (en étoiles), modifiables ici — les mêmes que les étiquettes de l'inbox et l'envoi groupé (tg/tiers.js).
const NONBUYER_COLOR = "#64748B";

type Fan = { account_id: number; user_id: string; name: string; model: string; spent_stars: number; ppv_paid: number; last_at: Date | null; last_out: boolean };

export default async function ListesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const me = await requireMe();
  if (!me.rights.includes("fans.lists")) redirect("/");
  await ready();
  const { tz } = await getAgency();
  const tiers = await getTiers();
  const AUTO: { key: string; name: string; min: number | null; hint: string; color: string }[] = [
    { key: "buyers", name: "Acheteurs", min: 1, hint: "au moins 1 achat", color: tiers[0].color },
    ...tiers.slice(1).map((t, i) => ({ key: TIER_KEYS[i + 1], name: t.name, min: t.min, hint: `dès ${nf(t.min)} ⭐`, color: t.color })),
    { key: "nonbuyers", name: "Jamais acheté", min: null, hint: "0 ⭐ dépensé", color: NONBUYER_COLOR },
  ];
  const sp = await searchParams;
  const sel = typeof sp.l === "string" ? sp.l : "buyers";
  const mSel = typeof sp.m === "string" && /^\d+$/.test(sp.m) ? Number(sp.m) : null;
  const only = me.models === null ? sql`` : me.models.length ? sql`and f.account_id = any(${me.models}::int[])` : sql`and false`;
  const models = await sql<{ id: number; name: string; has_avatar: boolean; stats_at: Date | null }[]>`select id, name, avatar is not null as has_avatar, stats_at from tg_accounts a where session_enc is not null ${me.models === null ? sql`` : me.models.length ? sql`and id = any(${me.models}::int[])` : sql`and false`} order by created_at`.catch(() => []);
  const oneModel = mSel && models.some((m) => m.id === mSel) ? sql`and f.account_id = ${mSel}` : sql``;
  const base = sql`f.last_at is not null and a.session_enc is not null ${only} ${oneModel}`;
  const member = (l: ReturnType<typeof sql>) => sql`(${l}.account_id is null or ${l}.account_id = f.account_id) and ((${l}.auto_min is null and exists (select 1 from fan_list_members m where m.list_id = ${l}.id and m.account_id = f.account_id and m.user_id = f.user_id))
    or (${l}.auto_min is not null and f.spent_stars >= ${l}.auto_min and (${l}.auto_max is null or f.spent_stars <= ${l}.auto_max)))`;

  const [counts] = await sql<Record<string, number>[]>`select
      count(*) filter (where f.spent_stars >= 1)::int as buyers, count(*) filter (where f.spent_stars >= ${tiers[1].min})::int as big,
      count(*) filter (where f.spent_stars >= ${tiers[2].min})::int as whales, count(*) filter (where f.spent_stars >= ${tiers[3].min})::int as bigwhales,
      count(*) filter (where f.spent_stars >= ${tiers[4].min})::int as vip, count(*) filter (where f.spent_stars = 0)::int as nonbuyers
    from tg_fans f join tg_accounts a on a.id = f.account_id where ${base}`.catch(() => [{} as Record<string, number>]);
  const lists = await sql<ListRow[]>`
    select l.id, l.name, l.color, l.auto_min, l.auto_max, l.account_id, (select count(*)::int from tg_fans f join tg_accounts a on a.id = f.account_id where ${base} and ${member(sql`l`)}) as n
    from fan_lists l order by l.id`.catch(() => []);

  const auto = AUTO.find((x) => x.key === sel);
  const listId = /^\d+$/.test(sel) ? Number(sel) : null;
  const cur = listId ? lists.find((l) => l.id === listId) : null;
  const cond = auto ? (auto.min === null ? sql`and f.spent_stars = 0` : sql`and f.spent_stars >= ${auto.min}`)
    : listId ? sql`and exists (select 1 from fan_lists l where l.id = ${listId} and ${member(sql`l`)})` : sql`and false`;
  const fans = await sql<Fan[]>`
    select f.account_id, f.user_id, a.name as model, f.spent_stars, f.ppv_paid, f.last_at, f.last_out,
      coalesce(nullif(trim(coalesce(f.first_name, '') || ' ' || coalesce(f.last_name, '')), ''), '@' || f.username, 'Fan') as name
    from tg_fans f join tg_accounts a on a.id = f.account_id where ${base} ${cond}
    order by f.spent_stars desc, f.last_at desc limit 300`.catch(() => [] as Fan[]);
  const title = auto?.name ?? cur?.name ?? "Liste";

  const q = (k: string | null, m: number | null = mSel) => `/listes${k ? `?l=${k}` : ""}${m ? `${k ? "&" : "?"}m=${m}` : ""}`;
  const ml = models.map((m) => ({ id: m.id, name: m.name }));
  const shownModels = mSel ? models.filter((m) => m.id === mSel) : models;
  const global = lists.filter((l) => l.account_id === null);
  const avatar = (m: (typeof models)[number]) => (m.has_avatar ? `/api/tg-file/avatar/${m.id}?v=${encodeURIComponent(m.stats_at?.toISOString() || "")}` : null);
  const autoRows: ListRow[] = AUTO.map((x, i) => ({ id: -1 - i, name: x.name, color: x.color, n: counts?.[x.key] ?? 0, auto_min: x.min, auto_max: null, account_id: null }));
  const Pills = (
    <div className="flex flex-wrap items-center gap-2">
      {models.length > 1 ? (
        <div className="sq-segbar">
          <Link className="sq-seg" data-on={!mSel} href={q(sp.l ? sel : null, null)}>Toutes</Link>
          {models.map((m) => <Link key={m.id} className="sq-seg" data-on={mSel === m.id} href={q(sp.l ? sel : null, m.id)}>{m.name}</Link>)}
        </div>
      ) : null}
      {!sp.l ? <NewListButton models={ml} model={mSel} /> : null}
    </div>
  );

  // Une liste ouverte : ses fans.
  if (sp.l) {
    const back = q(null);
    return (
      <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <Link href={back} className="mb-2 inline-flex items-center gap-1.5 text-[12.5px] hover:underline" style={{ color: "var(--sg-mute)" }}><ArrowLeft className="size-3.5" />Listes</Link>
            <h1 className="sq-h1 flex items-center gap-2.5"><i className="size-3 rounded-full" style={{ background: (auto?.color ?? cur?.color) || "var(--sg-acc)" }} />{title}</h1>
            <p className="mt-1.5 text-[13px]" style={{ color: "var(--sg-mute)" }}>
              {nf(fans.length)}{fans.length === 300 ? "+" : ""} fan{fans.length > 1 ? "s" : ""} · {auto ? `automatique : ${auto.hint}` : cur ? (cur.auto_min === null ? "ajout à la main" : cur.auto_max ? `entre ${nf(cur.auto_min)} et ${nf(cur.auto_max)} ⭐` : `dès ${nf(cur.auto_min)} ⭐`) : ""}
              {cur?.account_id ? ` · ${models.find((m) => m.id === cur.account_id)?.name ?? ""}` : ""}
            </p>
          </div>
          <div className="flex items-center gap-2">{Pills}{cur ? <ListActions l={cur} models={ml} /> : null}</div>
        </div>
        <section className="sg-card min-w-0">
          {fans.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-[13px]">
                <thead>
                  <tr className="font-mono text-[10.5px] uppercase tracking-wider" style={{ color: "var(--sg-dim)" }}>
                    <th className="py-2 pr-3 font-medium">Fan</th>
                    <th className="py-2 pr-3 font-medium">Modèle</th>
                    <th className="py-2 pr-3 text-right font-medium">Dépensé</th>
                    <th className="py-2 pr-3 text-right font-medium">PPV payés</th>
                    <th className="py-2 text-right font-medium">Dernier message</th>
                  </tr>
                </thead>
                <tbody>
                  {fans.map((f) => (
                    <tr key={f.account_id + ":" + f.user_id} className="border-t" style={{ borderColor: "var(--sg-line)" }}>
                      <td className="py-2 pr-3">
                        <Link href={`/conversations?c=${f.account_id}:${f.user_id}`} className="flex items-center gap-2.5 hover:underline">
                          <Avatar name={f.name} src={null} size={26} />
                          <span className="font-semibold" style={{ color: "var(--sg-hi)" }}>{f.name}</span>
                        </Link>
                      </td>
                      <td className="py-2 pr-3">{f.model}</td>
                      <td className="py-2 pr-3 text-right font-mono font-bold" style={{ color: f.spent_stars ? "var(--sg-hi)" : "var(--sg-dim)" }}>{nf(f.spent_stars)} ⭐</td>
                      <td className="py-2 pr-3 text-right font-mono">{f.ppv_paid}</td>
                      <td className="py-2 text-right font-mono text-[12px]" style={{ color: "var(--sg-mute)" }}>{f.last_at ? when(f.last_at.toISOString(), tz) : "—"}{f.last_out ? "" : " · fan"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="py-6 text-center text-[13px]" style={{ color: "var(--sg-mute)" }}>Personne dans cette liste.{cur && cur.auto_min === null ? " Ajoute des fans depuis leur fiche, dans Conversations." : ""}</p>
          )}
        </section>
      </div>
    );
  }

  // Toutes les listes, rangées par modèle comme Moby.
  const Section = ({ head, children }: { head: React.ReactNode; children: React.ReactNode }) => (
    <section className="flex flex-col gap-3">
      <div className="flex items-center gap-2.5">{head}</div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</div>
    </section>
  );
  return (
    <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-7 px-4 py-6 md:px-8 md:py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="sq-h1">Listes</h1>
          <p className="mt-1.5 text-[13px]" style={{ color: "var(--sg-mute)" }}>{nf(lists.length)} liste{lists.length > 1 ? "s" : ""} · range tes fans pour l’envoi groupé, les appels auto et la messagerie.</p>
        </div>
        {Pills}
      </div>

      <ListHero models={ml} />

      {global.length ? (
        <Section head={<><span className="sq-ico size-7"><Users className="size-3.5" /></span><b className="text-[14px]" style={{ color: "var(--sg-hi)" }}>Toutes les modèles</b><span className="text-[12px]" style={{ color: "var(--sg-dim)" }}>{global.length}</span></>}>
          {global.map((l) => <ListTile key={l.id} l={l} href={q(String(l.id))} models={ml} />)}
        </Section>
      ) : null}

      {shownModels.map((m) => {
        const mine = lists.filter((l) => l.account_id === m.id);
        return (
          <Section key={m.id} head={<><Avatar name={m.name} src={avatar(m)} size={28} /><b className="text-[14px]" style={{ color: "var(--sg-hi)" }}>{m.name}</b><span className="text-[12px]" style={{ color: "var(--sg-dim)" }}>{mine.length}</span></>}>
            {mine.map((l) => <ListTile key={l.id} l={l} href={q(String(l.id))} models={ml} />)}
            <NewListButton models={ml} model={m.id} dashed label={mine.length ? "Nouvelle liste" : `Première liste pour ${m.name}`} />
          </Section>
        );
      })}

      <Section head={<><b className="text-[14px]" style={{ color: "var(--sg-hi)" }}>Par dépense</b><span className="text-[12px]" style={{ color: "var(--sg-dim)" }}>automatique, selon les paliers ci-dessous</span></>}>
        {autoRows.map((l, i) => <ListTile key={l.id} l={l} href={q(AUTO[i].key)} models={ml} auto sub={AUTO[i].min === null ? "N’a encore rien acheté" : `À partir de ${nf(AUTO[i].min!)} ⭐ au total`} />)}
      </Section>

      <TiersInline tiers={tiers} />
    </div>
  );
}
