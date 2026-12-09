import { MessageCircle, ShoppingBag, Users } from "lucide-react";
import { MelloLogo } from "@/ui/brand";
import { nf, usd } from "@/ui/fmt";

// L'encart du haut des Liens, comme Moby : 3 chiffres à gauche, et à droite un iPhone dessiné
// avec l'écran verrouillé (date, revenu des liens, notification « Ventes »).
export function LinksHero({ arrivals, pending, dms, writePct, sales, salesPct, stars, days, today, last24, top24 }: {
  arrivals: number; pending: number; dms: number; writePct: number | null; sales: number; salesPct: number | null;
  stars: number; days: number; today: string; last24: number; top24: string | null;
}) {
  const rows = [
    { I: Users, c: "#8B9CFF", v: nf(arrivals), t: <>arrivées dans les canaux{pending ? <span style={{ color: "var(--sg-warn)" }}> · {nf(pending)} en attente</span> : null}</> },
    { I: MessageCircle, c: "#34C759", v: nf(dms), t: <>DM reçus{writePct !== null ? ` · ${writePct} % des visiteurs écrivent` : ""}</> },
    { I: ShoppingBag, c: "#F5A623", v: nf(sales), t: <>ventes{salesPct !== null ? ` · ${salesPct} % de toutes tes ventes` : ""}</> },
  ];
  return (
    <section className="sg-card relative grid overflow-hidden md:grid-cols-[1fr_440px]" style={{ padding: 0 }}>
      <div className="flex flex-col justify-center gap-5 p-6 md:p-7">
        {rows.map(({ I, c, v, t }, i) => (
          <div key={i} className="flex items-center gap-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-[12px]" style={{ background: "var(--sg-s2)", border: "1px solid var(--sg-line)", color: c }}><I className="size-5" /></span>
            <div>
              <p className="text-[24px] font-bold leading-none tabular-nums" style={{ color: "var(--sg-hi)" }}>{v}</p>
              <p className="mt-1 text-[12.5px]" style={{ color: "var(--sg-mute)" }}>{t}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="relative hidden h-[262px] overflow-hidden md:block" style={{ background: "var(--sg-s1)", borderLeft: "1px solid var(--sg-line)" }}>
        {/* ondes derrière le téléphone */}
        {[160, 240, 330, 430].map((r) => (
          <span key={r} className="pointer-events-none absolute left-1/2 top-[56%] rounded-full" style={{ width: r * 2, height: r * 2, marginLeft: -r, marginTop: -r, border: "1px solid rgb(255 255 255 / 0.05)" }} />
        ))}
        <div className="mv-lift absolute left-1/2 top-[28px] w-[218px] -translate-x-1/2 rounded-t-[38px] p-[7px] pb-0" style={{ height: 260, background: "#2a2c33", boxShadow: "0 0 0 1px #3a3d45, 0 30px 60px -20px rgb(0 0 0 / 0.9)" }}>
          <div className="relative h-full overflow-hidden rounded-t-[31px] px-3 pt-3 text-center text-white" style={{ background: "radial-gradient(120% 90% at 50% 0%, #2f4fa8, #14203f 55%, #0b1020)" }}>
            <span className="mx-auto block h-[18px] w-[72px] rounded-full bg-black" />
            <p className="mt-3 text-[11.5px] font-medium opacity-85">{today.charAt(0).toUpperCase() + today.slice(1)}</p>
            <p className="mt-1 text-[34px] font-bold leading-none tracking-tight">{nf(stars)} ⭐</p>
            <p className="mt-1.5 text-[10.5px] opacity-75">{usd(stars)} rapportés par tes liens · {days === 1 ? "24 h" : days + " j"}</p>
            <div className="mt-3 flex items-center gap-2 rounded-[14px] px-2.5 py-2 text-left" style={{ background: "rgb(255 255 255 / 0.16)", backdropFilter: "blur(8px)" }}>
              <span className="grid size-7 shrink-0 place-items-center rounded-[8px]" style={{ background: "#0b1020" }}><MelloLogo size={18} /></span>
              <span className="min-w-0 flex-1">
                <b className="block truncate text-[10.5px]">Ventes · +{nf(last24)} ⭐</b>
                <span className="block truncate text-[9.5px] opacity-75">{top24 ? `surtout ${top24}` : "aucune vente par un lien"}</span>
              </span>
              <span className="self-start text-[9px] opacity-70">24 h</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
