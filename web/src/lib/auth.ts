import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ready, sql } from "./db";
import { memberStatus } from "./discord";
import { ALL_RIGHTS, rightsOf, type Right } from "./rights";

export const COOKIE = "mello_session";
const DAYS = 30;
const RECHECK_MS = 10 * 60_000;

/** models : les comptes (modèles) que la personne voit ; null = toutes. */
export type Me = { id: number; discordId: string; name: string; avatar: string | null; role: string; rights: Right[]; models: number[] | null };

/** Les droits d'un rôle : ceux réglés dans Équipe, sinon ceux de départ. L'admin garde toujours tout. */
export async function roleRights(role: string): Promise<Right[]> {
  if (role === "admin") return ALL_RIGHTS;
  await ready();
  const [r] = await sql<{ rights: string[] }[]>`select rights from role_rights where role = ${role}`;
  if (!r) return rightsOf(role);
  return r.rights.filter((x): x is Right => (ALL_RIGHTS as string[]).includes(x));
}

/** La personne peut-elle voir ce compte (modèle) ? */
export const seesModel = (me: Pick<Me, "models">, acc: number) => me.models === null || me.models.includes(acc);

export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

export async function openSession(userId: number) {
  await ready();
  const token = randomBytes(32).toString("base64url");
  await sql`insert into sessions (token_hash, user_id, expires_at) values (${hashToken(token)}, ${userId}, now() + ${DAYS + " days"}::interval)`;
  (await cookies()).set(COOKIE, token, { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: DAYS * 86400 });
}

export async function closeSession() {
  const jar = await cookies();
  const t = jar.get(COOKIE)?.value;
  if (t) await sql`delete from sessions where token_hash = ${hashToken(t)}`.catch(() => {});
  jar.delete(COOKIE);
}

/** La personne connectée, ou null. Toutes les 10 min, le bot revérifie qu'elle est toujours sur le serveur avec un rôle. */
export async function getMe(): Promise<Me | null> {
  const t = (await cookies()).get(COOKIE)?.value;
  if (!t) return null;
  await ready();
  const h = hashToken(t);
  const [row] = await sql<{ id: number; discord_id: string; name: string; avatar: string | null; role: string; active: boolean; all_models: boolean; checked_at: Date }[]>`
    select u.id, u.discord_id, u.name, u.avatar, u.role, u.active, u.all_models, s.checked_at
    from sessions s join users u on u.id = s.user_id
    where s.token_hash = ${h} and s.expires_at > now()`;
  if (!row || !row.active) return null;
  let { role, name, avatar } = row;
  if (Date.now() - new Date(row.checked_at).getTime() > RECHECK_MS) {
    try {
      const m = await memberStatus(row.discord_id);
      if (!m || !m.role) {
        await sql`delete from sessions where user_id = ${row.id}`;
        return null;
      }
      ({ role, name, avatar } = { role: m.role, name: m.name, avatar: m.avatar });
      await sql`update users set role = ${role}, name = ${name}, avatar = ${avatar}, last_seen = now() where id = ${row.id}`;
    } catch {
      // Discord ne répond pas : on garde l'état connu, on réessaiera au prochain passage.
    }
    await sql`update sessions set checked_at = now() where token_hash = ${h}`;
  }
  // Admin et Manager voient toutes les modèles ; les autres, celles qu'on leur attribue dans Équipe (ou toutes si coché).
  let models: number[] | null = null;
  if (role !== "admin" && role !== "manager" && !row.all_models) {
    const ms = await sql<{ account_id: number }[]>`select account_id from user_models where user_id = ${row.id}`;
    models = ms.map((m) => m.account_id);
  }
  return { id: row.id, discordId: row.discord_id, name, avatar, role, rights: await roleRights(role), models };
}

export async function requireMe(): Promise<Me> {
  const me = await getMe();
  if (!me) redirect("/connexion");
  return me;
}
