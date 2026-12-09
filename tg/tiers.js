// Paliers d'achat (en étoiles), modifiables dans Chatting → Listes. Gardés dans settings.tiers,
// du plus petit au plus grand : Payeur, Gros payeur, Baleine, Grosse baleine, VIP (clés de l'envoi groupé).
"use strict";

const KEYS = ["payers", "big", "whales", "bigwhales", "vip"];
const DEFAULT = [
  { name: "Payeur", min: 1, emoji: "💵", color: "#22C55E" },
  { name: "Gros payeur", min: 2500, emoji: "💎", color: "#06B6D4" },
  { name: "Baleine", min: 10000, emoji: "🐋", color: "#6366F1" },
  { name: "Grosse baleine", min: 25000, emoji: "🐳", color: "#A855F7" },
  { name: "VIP", min: 50000, emoji: "👑", color: "#F59E0B" },
];
let cur = DEFAULT;

async function refresh(sql) {
  const [r] = await sql`select value from settings where key = 'tiers'`.catch(() => []);
  if (Array.isArray(r?.value) && r.value.length === DEFAULT.length) cur = r.value.map((t, i) => ({ ...DEFAULT[i], ...t }));
}
function start(sql) {
  refresh(sql);
  setInterval(() => refresh(sql).catch(() => {}), 60_000);
}
const get = () => cur;
const min = (key) => cur[KEYS.indexOf(key)]?.min ?? null;
function nameOf(stars) {
  for (let i = cur.length - 1; i >= 0; i--) if (stars >= cur[i].min) return cur[i].name;
  return null;
}

module.exports = { KEYS, DEFAULT, start, get, min, nameOf };
