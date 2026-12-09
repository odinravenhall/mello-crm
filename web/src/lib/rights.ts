// Les droits de Mello : ceux de Moby (40, en 8 familles), portés par les RÔLES (jamais cochés personne par personne).
// Un rôle Discord donne un rôle Mello ; chaque rôle a un jeu de droits de départ (plus tard modifiable dans Équipe).

export type Role = "admin" | "manager" | "lead" | "chatter";
export const ROLES: { k: Role; label: string; discord: string[] }[] = [
  { k: "admin", label: "Admin", discord: ["admin", "administrateur", "boss"] },
  { k: "manager", label: "Manager", discord: ["manager", "associé", "associe"] },
  { k: "lead", label: "Team Leader", discord: ["team leader", "team lead", "superviseur"] },
  { k: "chatter", label: "Chatteur", discord: ["chatteur", "chatter", "chatteuse"] },
];
export const roleLabel = (r: string) => ROLES.find((x) => x.k === r)?.label ?? r;

export const RIGHTS = [
  { family: "Conversations", items: [
    ["chat.view", "Accéder aux conversations"],
    ["chat.media", "Envoyer des médias"],
    ["chat.ppv", "Envoyer des médias payants"],
    ["chat.voice", "Vocal IA"],
    ["chat.delete", "Supprimer des messages"],
    ["chat.assign", "S'assigner des fans"],
  ] },
  { family: "Fiches fans", items: [
    ["fans.edit", "Modifier les fiches"],
    ["fans.lists", "Listes"],
    ["fans.mass", "Envoi groupé"],
  ] },
  { family: "Contenu", items: [
    ["content.scripts", "Utiliser les scripts"],
    ["content.scripts.edit", "Modifier les scripts"],
    ["content.vault", "Accéder aux médias"],
    ["content.vault.edit", "Modifier les médias"],
    ["content.voices", "Gérer les voix IA"],
  ] },
  { family: "Analyse & supervision", items: [
    ["stats.messages", "Messages envoyés"],
    ["stats.view", "Statistiques"],
    ["stats.shifts", "Contrôle des shifts"],
  ] },
  { family: "Administration", items: [
    ["admin.team", "Gérer l'équipe"],
    ["admin.teamchat", "Messagerie d'équipe"],
    ["admin.accounts", "Gérer les comptes"],
    ["admin.rename", "Renommer les modèles"],
    ["admin.integrations", "Configurer les intégrations"],
    ["admin.keywords", "Mots-clés"],
    ["admin.agency", "Réglages de l'agence"],
    ["admin.api", "Clés API"],
  ] },
  { family: "Réglages de la modèle", items: [
    ["model.bot", "Bot PPV"],
    ["model.onlychat", "OnlyChat"],
    ["model.gifts", "Cadeaux Telegram"],
    ["model.sheet", "Fiche modèle"],
    ["model.resync", "Resynchroniser"],
  ] },
  { family: "Tracking", items: [["tracking.view", "Accéder au tracking"], ["tracking.edit", "Créer des liens, suivre et gérer les canaux"]] },
  { family: "Planification", items: [["planning.view", "Accéder à la planification"], ["planning.edit", "Régler la planification, les messages et publier"]] },
] as const;

export type Right = (typeof RIGHTS)[number]["items"][number][0];
const ALL = RIGHTS.flatMap((f) => f.items.map((i) => i[0])) as Right[];

const CHATTER: Right[] = ["chat.view", "chat.media", "chat.ppv", "chat.voice", "chat.assign", "fans.edit", "content.scripts", "content.vault", "admin.teamchat"];
const LEAD: Right[] = [...CHATTER, "chat.delete", "fans.lists", "fans.mass", "content.scripts.edit", "content.vault.edit", "stats.messages", "stats.view", "stats.shifts", "model.sheet"];
const MANAGER: Right[] = ALL.filter((r) => r !== "admin.api" && r !== "admin.agency");

export const ALL_RIGHTS = ALL;

/** Les droits de départ d'un rôle (avant toute modification dans Équipe). L'admin a toujours tout. */
export function rightsOf(role: string): Right[] {
  if (role === "admin") return ALL;
  if (role === "manager") return MANAGER;
  if (role === "lead") return LEAD;
  if (role === "chatter") return CHATTER;
  return [];
}
