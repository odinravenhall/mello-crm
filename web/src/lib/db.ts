import "server-only";
import postgres from "postgres";

// Base PostgreSQL de Mello. Le schéma est créé (et complété) au premier appel : pas d'outil de migration à part.
const g = globalThis as unknown as { __mello_sql?: postgres.Sql; __mello_ready?: Promise<void> };
export const sql = (g.__mello_sql ??= postgres(process.env.DATABASE_URL || "postgres://mello:mello@localhost:5432/mello", { max: 10, idle_timeout: 30 }));

const SCHEMA = `
create table if not exists users (
  id serial primary key,
  discord_id text unique not null,
  name text not null,
  username text,
  avatar text,
  role text not null default 'chatter',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  last_seen timestamptz
);
create table if not exists sessions (
  token_hash text primary key,
  user_id int not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  checked_at timestamptz not null default now()
);
create index if not exists sessions_user on sessions(user_id);
create table if not exists settings (
  key text primary key,
  value jsonb not null
);
-- Équipe (étape 4) : un tag libre, et les modèles de chacun (toutes, ou une liste).
alter table users add column if not exists tag text;
alter table users add column if not exists all_models boolean not null default false;
create table if not exists user_models (
  user_id int not null references users(id) on delete cascade,
  account_id int not null,
  primary key (user_id, account_id)
);
-- Droits de chaque rôle, quand ils ont été changés dans Équipe (sinon : ceux de départ, lib/rights.ts).
create table if not exists role_rights (
  role text primary key,
  rights text[] not null,
  updated_at timestamptz not null default now(),
  updated_by text
);
-- API (étape 6) : clés pour lire les chiffres (ou agir) depuis un autre outil. Seule l'empreinte est gardée.
create table if not exists api_keys (
  id serial primary key,
  name text not null,
  prefix text not null,
  hash text unique not null,
  scope text not null default 'read',
  models int[],
  created_by_name text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
-- Messagerie de l'équipe (la bulle en bas à droite, comme Moby) : un fil commun à toute l'équipe.
create table if not exists team_messages (
  id serial primary key,
  user_id int not null references users(id) on delete cascade,
  text text not null,
  created_at timestamptz not null default now()
);
create index if not exists team_messages_at on team_messages(created_at desc);
alter table users add column if not exists team_read_id int not null default 0;
-- Listes automatiques (la table est créée par le service Telegram).
do $$ begin
  if to_regclass('fan_lists') is not null then
    alter table fan_lists add column if not exists auto_min int;
    alter table fan_lists add column if not exists auto_max int;
    alter table fan_lists add column if not exists account_id int;
  end if;
end $$;
`;

export function ready() {
  return (g.__mello_ready ??= sql.unsafe(SCHEMA).then(() => undefined).catch((e) => {
    g.__mello_ready = undefined;
    throw e;
  }));
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  await ready();
  const [r] = await sql<{ value: T }[]>`select value from settings where key = ${key}`;
  return r ? r.value : fallback;
}
export async function setSetting(key: string, value: unknown) {
  await ready();
  await sql`insert into settings (key, value) values (${key}, ${sql.json(value as never)})
            on conflict (key) do update set value = excluded.value`;
}
