import type { Right } from "./rights";

// Les écrans de Mello : le menu de Moby (sans Wallet ni Affiliation), en DA « Signal ».
export type GroupKey = "top" | "chat" | "stats" | "manage" | "tracking" | "plan";
export type Screen = { key: string; label: string; group: GroupKey; right: Right; soon?: string };

export const GROUPS: { key: Exclude<GroupKey, "top">; label: string; tone: string }[] = [
  { key: "chat", label: "Chatting", tone: "var(--sg-acc)" },
  { key: "stats", label: "Statistiques", tone: "var(--sg-sky)" },
  { key: "manage", label: "Gestion", tone: "var(--sg-warn)" },
  { key: "tracking", label: "Tracking", tone: "var(--sg-acc)" },
  { key: "plan", label: "Planification", tone: "var(--sg-coral)" },
];

export const SCREENS: Screen[] = [
  { key: "scripts", label: "Scripts", group: "chat", right: "content.scripts" },
  { key: "medias", label: "Médias", group: "chat", right: "content.vault" },
  { key: "audio-ia", label: "Audio IA", group: "chat", right: "chat.voice" },
  { key: "listes", label: "Listes", group: "chat", right: "fans.lists" },
  { key: "envoi-groupe", label: "Envoi groupé", group: "chat", right: "fans.mass" },
  { key: "appels-auto", label: "Appels auto", group: "chat", right: "fans.mass" },
  { key: "messages-envoyes", label: "Messages envoyés", group: "chat", right: "stats.messages" },
  { key: "revenus", label: "Revenus", group: "stats", right: "stats.view" },
  { key: "presence", label: "Présence", group: "stats", right: "stats.shifts" },
  { key: "ventes", label: "Ventes chatting", group: "stats", right: "stats.view" },
  { key: "wallet", label: "Wallet", group: "stats", right: "stats.view" },
  { key: "comptes", label: "Comptes", group: "manage", right: "admin.accounts" },
  { key: "equipe", label: "Équipe", group: "manage", right: "admin.team" },
  { key: "agence", label: "Agence", group: "manage", right: "admin.agency" },
  { key: "cles-api", label: "API", group: "manage", right: "admin.api" },
  { key: "mots-cles", label: "Mots-clés", group: "manage", right: "admin.keywords" },
  { key: "tracking", label: "Vue d’ensemble", group: "tracking", right: "tracking.view" },
  { key: "tracking-modeles", label: "Modèles", group: "tracking", right: "tracking.view" },
  { key: "tracking-liens", label: "Liens", group: "tracking", right: "tracking.view" },
  { key: "tracking-canaux", label: "Canaux", group: "tracking", right: "tracking.view" },
  { key: "tracking-valeur", label: "Valeur abonné", group: "tracking", right: "tracking.view" },
  { key: "tracking-reglages", label: "Réglages", group: "tracking", right: "tracking.edit" },
  { key: "planning", label: "Planning", group: "plan", right: "planning.view" },
  { key: "planning-modeles", label: "Modèles", group: "plan", right: "planning.view" },
  { key: "planning-messages", label: "Messages", group: "plan", right: "planning.view" },
  { key: "stories", label: "Stories", group: "plan", right: "planning.view" },
  { key: "bienvenue", label: "Bienvenue", group: "plan", right: "planning.view" },
  { key: "echanges-pub", label: "Échanges de pub", group: "plan", right: "planning.view" },
  { key: "planning-reglages", label: "Réglages", group: "plan", right: "planning.view" },
];

export const screenOf = (k: string) => SCREENS.find((s) => s.key === k);
