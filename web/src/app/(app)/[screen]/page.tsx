import { notFound, redirect } from "next/navigation";
import { requireMe } from "@/lib/auth";
import { GROUPS, screenOf } from "@/lib/screens";
import { Soon } from "@/ui/Soon";

export const dynamic = "force-dynamic";

// Ce que fera chaque écran (relevé sur Moby le 07/12/2026) et l'étape du plan où il arrive.
const WHAT: Record<string, [string, string]> = {
  scripts: ["Des conversations prêtes à dérouler étape par étape dans le chat : dossiers, séquences, médias gratuits ou payants en étoiles, statistiques et import depuis OnlyChat.", "Étape 6"],
  medias: ["Les photos, vidéos et vocaux que l’équipe envoie ou vend aux fans, rangés par catégorie.", "Étape 6"],
  "audio-ia": ["La voix des modèles clonée à partir de quelques extraits, pour envoyer des vocaux depuis le chat.", "Étape 6"],
  listes: ["Des groupes de fans qui se remplissent tout seuls (payeurs, gros payeurs, favoris) et les paliers de dépense affichés dans l’inbox.", "Étape 6"],
  "envoi-groupe": ["Un même message à tout un groupe de fans depuis le compte Telegram de la modèle : destinataires, message, envoi (tout de suite ou programmé), suivi en direct.", "Étape 6"],
  "appels-auto": ["Le téléphone du fan sonne quand il fait quelque chose (écrit un mot, voit sans répondre, ne paie pas un PPV), puis un message part.", "Étape 6"],
  "messages-envoyes": ["Tout ce que l’équipe a envoyé aux fans, message par message, filtrable par chatteur, date ou mot.", "Étape 5"],
  revenus: ["Ce que rapportent les modèles jour après jour : ventes en étoiles des chatteurs et de l’IA OnlyChat, conversion, golden ratio, performance de l’équipe.", "Étape 5"],
  presence: ["Quand chaque chatteur a travaillé et ce qu’il a fait pendant son shift : messages, médias, ventes.", "Étape 5"],
  ventes: ["Ce que chaque chatteur a vendu, vente par vente, avec le résumé par chatteur et l’export CSV.", "Étape 5"],
  comptes: ["Brancher les comptes Telegram des modèles (QR code ou numéro, un proxy par compte), le bot PPV en Telegram Business, la fiche modèle, les cadeaux et les limites.", "Étape 2 — juste après le socle"],
  equipe: ["Les membres, leurs modèles et les droits de chaque rôle (40 droits, comme Moby).", "Étape 4"],
  agence: ["Fuseau horaire, rythme d’envoi des chatteurs et filigrane sur les médias.", "Étape 4"],
  "cles-api": ["Des clés pour lire les chiffres depuis un tableur ou un outil, et le webhook des ventes.", "Étape 6"],
  "mots-cles": ["Les mots interdits aux chatteurs et les mots des fans qui déclenchent une alerte.", "Étape 4"],
};

export default async function ScreenPage({ params }: { params: Promise<{ screen: string }> }) {
  const me = await requireMe();
  const s = screenOf((await params).screen);
  if (!s) notFound();
  if (!me.rights.includes(s.right)) redirect("/");
  const g = GROUPS.find((x) => x.key === s.group)?.label ?? "";
  const [what, step] = WHAT[s.key] ?? ["Cet écran arrive avec la partie " + g + ".", "Étape 7"];
  return <Soon eyebrow={g} title={s.label} what={what} step={step} />;
}
