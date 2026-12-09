// Formats des chiffres (utilisables côté serveur et côté navigateur).
export const nf = (n: number) => n.toLocaleString("fr-FR");
export const usd = (stars: number) => "≈ " + (stars * 0.013).toLocaleString("fr-FR", { maximumFractionDigits: stars * 0.013 < 100 ? 2 : 0 }) + " $";

export function when(iso: string, tz: string) {
  const d = new Date(iso);
  const day = (x: Date) => x.toLocaleDateString("fr-FR", { timeZone: tz });
  const time = d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: tz });
  if (day(d) === day(new Date())) return time;
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: tz }) + " " + time;
}
