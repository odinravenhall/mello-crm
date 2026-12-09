import { getSetting } from "./db";

// Paliers d'achat (en étoiles), modifiables dans Chatting → Listes ; les mêmes que tg/tiers.js.
// photo : l'emoji du palier remplace la photo du fan dans l'inbox (« Remplace la photo » de Moby).
export type Tier = { name: string; min: number; emoji: string; color: string; photo?: boolean };
export const TIER_COLORS = ["#22C55E", "#06B6D4", "#3B82F6", "#6366F1", "#A855F7", "#EC4899", "#F43F5E", "#F59E0B"];
export const TIER_KEYS = ["payers", "big", "whales", "bigwhales", "vip"] as const;
export const DEFAULT_TIERS: Tier[] = [
  { name: "Payeur", min: 1, emoji: "💵", color: "#22C55E" },
  { name: "Gros payeur", min: 2500, emoji: "💎", color: "#06B6D4" },
  { name: "Baleine", min: 10000, emoji: "🐋", color: "#6366F1" },
  { name: "Grosse baleine", min: 25000, emoji: "🐳", color: "#A855F7" },
  { name: "VIP", min: 50000, emoji: "👑", color: "#F59E0B" },
];

export async function getTiers(): Promise<Tier[]> {
  const v = await getSetting<Tier[] | null>("tiers", null).catch(() => null);
  return Array.isArray(v) && v.length === DEFAULT_TIERS.length ? v.map((t, i) => ({ ...DEFAULT_TIERS[i], ...t })) : DEFAULT_TIERS;
}

/** Vérifie et nettoie des paliers envoyés par le navigateur. */
export function cleanTiers(v: unknown): Tier[] | string {
  if (!Array.isArray(v) || v.length !== DEFAULT_TIERS.length) return "Il faut les 5 paliers";
  const out: Tier[] = [];
  for (let i = 0; i < v.length; i++) {
    const t = v[i] as Partial<Tier>;
    const name = String(t?.name ?? "").trim().slice(0, 24);
    const min = Math.round(Number(t?.min));
    const emoji = String(t?.emoji ?? "").trim().slice(0, 4) || DEFAULT_TIERS[i].emoji;
    if (!name) return `Palier ${i + 1} : donne un nom`;
    if (!(min >= 1 && min <= 10_000_000)) return `« ${name} » : montant entre 1 et 10 000 000 ⭐`;
    if (i && min <= out[i - 1].min) return `« ${name} » doit commencer plus haut que « ${out[i - 1].name} »`;
    const color = typeof t?.color === "string" && TIER_COLORS.includes(t.color) ? t.color : DEFAULT_TIERS[i].color;
    out.push({ name, min, emoji, color, photo: !!t?.photo });
  }
  return out;
}
