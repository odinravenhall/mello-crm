import "server-only";
import { ROLES, type Role } from "./rights";

// Discord sert à se connecter, et son bot vérifie qu'on est sur le serveur Mello avec un rôle.
const API = "https://discord.com/api/v10";
export const env = () => ({
  clientId: process.env.DISCORD_CLIENT_ID || "",
  secret: process.env.DISCORD_CLIENT_SECRET || "",
  bot: process.env.DISCORD_BOT_TOKEN || "",
  guild: process.env.DISCORD_GUILD_ID || "",
  publicUrl: (process.env.PUBLIC_URL || "https://mellocrm.fun").replace(/\/$/, ""),
});
export const discordReady = () => {
  const e = env();
  return !!(e.clientId && e.secret && e.bot && e.guild);
};
export const redirectUri = () => `${env().publicUrl}/api/auth/discord/callback`;

async function bot<T>(path: string): Promise<{ status: number; data: T | null }> {
  const r = await fetch(API + path, { headers: { Authorization: `Bot ${env().bot}` }, cache: "no-store", signal: AbortSignal.timeout(10_000) });
  if (r.status === 429) {
    const wait = Number((await r.json().catch(() => ({})))?.retry_after ?? 1);
    await new Promise((ok) => setTimeout(ok, Math.min(5, wait) * 1000));
    return bot(path);
  }
  return { status: r.status, data: r.ok ? ((await r.json()) as T) : null };
}

export async function exchangeCode(code: string) {
  const e = env();
  const r = await fetch(API + "/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: e.clientId, client_secret: e.secret, grant_type: "authorization_code", code, redirect_uri: redirectUri() }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!r.ok) throw new Error("discord_token");
  const tok = (await r.json()) as { access_token: string };
  const u = await fetch(API + "/users/@me", { headers: { Authorization: `Bearer ${tok.access_token}` }, signal: AbortSignal.timeout(10_000) });
  if (!u.ok) throw new Error("discord_user");
  return (await u.json()) as { id: string; username: string; global_name?: string | null; avatar?: string | null };
}

type Member = { roles: string[]; nick?: string | null; user: { id: string; username: string; global_name?: string | null; avatar?: string | null } };
type GuildRole = { id: string; name: string; permissions: string };

let rolesCache: { at: number; roles: GuildRole[]; owner: string } | null = null;
async function guildInfo() {
  if (rolesCache && Date.now() - rolesCache.at < 5 * 60_000) return rolesCache;
  const g = env().guild;
  const [roles, guild] = await Promise.all([bot<GuildRole[]>(`/guilds/${g}/roles`), bot<{ owner_id: string }>(`/guilds/${g}`)]);
  rolesCache = { at: Date.now(), roles: roles.data ?? [], owner: guild.data?.owner_id ?? "" };
  return rolesCache;
}

const RANK: Role[] = ["admin", "manager", "lead", "chatter"];
const ADMINISTRATOR = BigInt(8);

/**
 * Où en est cette personne sur le serveur : absente (`null`), présente sans rôle Mello (`role: null`), ou son rôle.
 * Rôle = le plus haut parmi ses rôles Discord dont le NOM est celui d'un rôle Mello (Admin, Manager, Team Leader,
 * Chatteur…). Le propriétaire du serveur, ou un rôle Discord « Administrateur », compte comme Admin.
 */
export async function memberStatus(discordId: string): Promise<{ role: Role | null; name: string; avatar: string | null } | null> {
  const r = await bot<Member>(`/guilds/${env().guild}/members/${discordId}`);
  if (r.status === 404) return null;
  if (!r.data) throw new Error("discord_member_" + r.status);
  const m = r.data;
  const info = await guildInfo();
  const mine = info.roles.filter((x) => m.roles.includes(x.id));
  let role: Role | null = null;
  const consider = (k: Role) => (role === null || RANK.indexOf(k) < RANK.indexOf(role)) && (role = k);
  if (info.owner === discordId || mine.some((x) => (BigInt(x.permissions) & ADMINISTRATOR) === ADMINISTRATOR)) consider("admin");
  for (const x of mine) {
    const n = x.name.trim().toLowerCase().replace(/^[^a-zà-ÿ0-9]+/i, "");
    for (const R of ROLES) if (R.discord.some((d) => n === d || n.startsWith(d + " "))) consider(R.k);
  }
  const name = m.nick || m.user.global_name || m.user.username;
  const avatar = m.user.avatar ? `https://cdn.discordapp.com/avatars/${m.user.id}/${m.user.avatar}.png?size=96` : null;
  return { role, name, avatar };
}
