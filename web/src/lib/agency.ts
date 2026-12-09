import "server-only";
import { getSetting } from "./db";

// Gestion → Agence et Mots-clés. Le service Telegram lit les mêmes réglages (tg/rules.js) au moment d'envoyer ou de recevoir.
export type Agency = {
  name: string;
  tz: string;
  pace: { enabled: boolean; perMin: number; mode: "pause" | "alert" };
  watermark: { enabled: boolean; style: "corner" | "tile" };
};
export type Keywords = { forbidden: string[]; alerts: string[]; webhook: string };

export const AGENCY: Agency = { name: "Mon agence", tz: "Europe/Paris", pace: { enabled: false, perMin: 8, mode: "pause" }, watermark: { enabled: false, style: "tile" } };
export const KEYWORDS: Keywords = { forbidden: [], alerts: [], webhook: "" };

export async function getAgency(): Promise<Agency> {
  const a = await getSetting<Partial<Agency>>("agency", {}).catch(() => ({}) as Partial<Agency>);
  return { ...AGENCY, ...a, pace: { ...AGENCY.pace, ...a.pace }, watermark: { ...AGENCY.watermark, ...a.watermark } };
}
export async function getKeywords(): Promise<Keywords> {
  const k = await getSetting<Partial<Keywords>>("keywords", {}).catch(() => ({}) as Partial<Keywords>);
  return { ...KEYWORDS, ...k };
}

export function validTz(tz: string) {
  try {
    new Intl.DateTimeFormat("fr-FR", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
