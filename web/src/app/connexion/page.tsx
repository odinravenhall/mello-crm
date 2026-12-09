import { redirect } from "next/navigation";
import { getMe } from "@/lib/auth";
import { discordReady } from "@/lib/discord";
import { DiscordLogo, MelloLogo } from "@/ui/brand";
import { fontVars } from "@/ui/font";

export const dynamic = "force-dynamic";

const ERR: Record<string, string> = {
  off: "La connexion par Discord n’est pas encore branchée.",
  cancel: "Connexion annulée sur Discord.",
  state: "Le lien de connexion a expiré : recommence.",
  nomember: "Tu n’es pas sur le serveur Discord de Mello.",
  noaccess: "Tu es bien sur le serveur, mais sans rôle qui donne accès à Mello (Chatteur, Team Leader, Manager ou Admin).",
  discord: "Discord n’a pas répondu : réessaie dans un instant.",
};

function hello() {
  const h = Number(new Intl.DateTimeFormat("fr-FR", { hour: "numeric", hour12: false, timeZone: "Europe/Paris" }).format(new Date()));
  return h >= 22 || h < 5 ? "Bonne nuit" : h >= 18 ? "Bonsoir" : "Bonjour";
}

export default async function Connexion({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  if (await getMe().catch(() => null)) redirect("/");
  const e = (await searchParams).e;
  const err = e ? (ERR[e] ?? "Connexion impossible.") : "";
  return (
    <main className={`sg-login ${fontVars}`}>
      <div className="sg-login-in">
        <div className="sg-login-brand">
          <MelloLogo size={46} />
          <span>mello</span>
        </div>
        <p className="mt-4 text-[15px] font-medium" style={{ color: "var(--sg-mute2)" }}>{hello()}.</p>
        <div className="sg-login-card">
          <div className="flex flex-col gap-4">
            <p className="text-[13.5px] leading-relaxed" style={{ color: "var(--sg-mute)" }}>
              Mello est réservé à l’équipe : il faut être sur le serveur Discord de l’agence avec le rôle Chatteur, Team Leader, Manager ou Admin.
            </p>
            {discordReady() ? (
              <a href="/api/auth/discord" className="sg-login-btn">
                <DiscordLogo /> Se connecter avec Discord
              </a>
            ) : (
              <p className="rounded-[4px] border px-3 py-2 text-[13px]" style={{ borderColor: "var(--sg-line2)", color: "var(--sg-mute)" }}>
                La connexion Discord n’est pas encore branchée.
              </p>
            )}
            {err ? (
              <p className="rounded-[4px] border px-3 py-2 text-[13px] font-semibold" style={{ borderColor: "rgb(255 107 107 / 0.4)", background: "rgb(255 107 107 / 0.08)", color: "var(--sg-neg)" }}>{err}</p>
            ) : null}
          </div>
        </div>
        <p className="sg-login-foot">connexion par Discord · CRM Telegram privé</p>
      </div>
    </main>
  );
}
