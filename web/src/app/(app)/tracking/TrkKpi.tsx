import { ArrowDownRight, ArrowUpRight } from "lucide-react";

// Les cases de Tracking comme chez Moby : chiffre, évolution « ↗ +12 % vs hier » et petite courbe en bas,
// ou une barre de répartition (via un lien / sans lien) à la place de la courbe.

/** « vs hier », « vs avant-hier » ou « vs avant », selon la période. */
export const vsLabel = (key: string) => (key === "today" ? "vs hier" : key === "yesterday" ? "vs avant-hier" : "vs période d’avant");

export function Delta({ cur, before, label }: { cur: number; before: number; label: string }) {
  if (!before && !cur) return <span style={{ color: "var(--sg-dim)" }}>— {label}</span>;
  if (!before) return <span><b style={{ color: "var(--sg-good)" }}>nouveau</b> <span style={{ color: "var(--sg-mute)" }}>{label}</span></span>;
  const p = ((cur - before) / before) * 100;
  const up = p >= 0;
  const I = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex items-center gap-1">
      <b className="inline-flex items-center gap-0.5" style={{ color: up ? "var(--sg-good)" : "var(--sg-neg)" }}><I className="size-3.5" />{up ? "+" : ""}{p.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} %</b>
      <span style={{ color: "var(--sg-mute)" }}>{label}</span>
    </span>
  );
}

/** Petite courbe sans axe : la forme seule (une seule série, nommée par la case). */
export function Spark({ values, color = "var(--sg-acc)" }: { values: number[]; color?: string }) {
  if (values.length < 2) return <div className="h-[34px]" />;
  const max = Math.max(1, ...values);
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * 100},${30 - (v / max) * 26}`).join(" ");
  return (
    <svg viewBox="0 0 100 32" preserveAspectRatio="none" className="block h-[34px] w-full" aria-hidden>
      <polygon className="mv-fade" points={`0,32 ${pts} 100,32`} fill={color} opacity={0.08} />
      <polyline className="mv-draw" pathLength={1} points={pts} fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function TrkKpi({ label, value, sub, delta, spark, split }: {
  label: string; value: string; sub?: string;
  delta?: { cur: number; before: number; label: string };
  spark?: number[];
  split?: { a: number; b: number; la: string; lb: string };
}) {
  const tot = split ? split.a + split.b : 0;
  return (
    <div className="mv-tile sg-card flex flex-col gap-1" style={{ padding: "16px 16px 14px" }}>
      <p className="text-[13px]" style={{ color: "var(--sg-mute)" }}>{label}</p>
      <p className="text-[28px] font-bold leading-tight tracking-tight tabular-nums" style={{ color: "var(--sg-hi)" }}>{value}</p>
      <p className="truncate text-[12px]">{delta ? <Delta {...delta} /> : <span style={{ color: "var(--sg-mute)" }}>{sub}</span>}</p>
      <div className="mt-auto pt-2">
        {split ? (
          <>
            <div className="flex h-[5px] gap-[2px] overflow-hidden rounded-full" style={{ background: "var(--sg-s3)" }}>
              {tot ? <>
                <span style={{ width: `${(split.a / tot) * 100}%`, background: "#F5A623", borderRadius: 4 }} />
                <span style={{ width: `${(split.b / tot) * 100}%`, background: "var(--sg-acc)", borderRadius: 4 }} />
              </> : null}
            </div>
            <p className="mt-2 flex gap-3 text-[11.5px]" style={{ color: "var(--sg-mute)" }}>
              <span className="inline-flex items-center gap-1.5"><i className="size-1.5 rounded-full" style={{ background: "#F5A623" }} />{split.la}</span>
              <span className="inline-flex items-center gap-1.5"><i className="size-1.5 rounded-full" style={{ background: "var(--sg-acc)" }} />{split.lb}</span>
            </p>
          </>
        ) : spark ? <Spark values={spark} /> : null}
      </div>
    </div>
  );
}
