// Médias (le « coffre » de chaque modèle) : photos, vidéos et audios rangés par catégorie,
// envoyés depuis le chat (gratuits ou en PPV) et par l'envoi groupé. Les fichiers restent sur le disque du service.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { execFile } = require("node:child_process");

const DATA = process.env.DATA_DIR || "/data";
const DIR = path.join(DATA, "vault");
const THUMBS = path.join(DIR, "t");
fs.mkdirSync(THUMBS, { recursive: true });

const SCHEMA = `
create table if not exists vault_categories (
  id serial primary key,
  account_id int not null references tg_accounts(id) on delete cascade,
  name text not null,
  position int not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists vault_items (
  id serial primary key,
  account_id int not null references tg_accounts(id) on delete cascade,
  category_id int references vault_categories(id) on delete set null,
  kind text not null,
  file text not null,
  mime text,
  size bigint,
  width int,
  height int,
  duration int,
  has_thumb boolean not null default false,
  title text,
  created_by int,
  created_by_name text,
  created_at timestamptz not null default now()
);
create index if not exists vault_items_acc on vault_items(account_id, created_at desc);
alter table tg_ppv add column if not exists vault_id int;
`;

const run = (cmd, args) => new Promise((ok) => execFile(cmd, args, { timeout: 60_000 }, (e, out) => ok(e ? null : String(out))));
const kindOf = (type, name) => {
  const t = String(type || "");
  if (t.startsWith("image/")) return "photo";
  if (t.startsWith("video/")) return "video";
  if (t.startsWith("audio/")) return "audio";
  const e = String(name || "").toLowerCase().split(".").pop();
  if (["jpg", "jpeg", "png", "webp", "heic"].includes(e)) return "photo";
  if (["mp4", "mov", "m4v", "webm"].includes(e)) return "video";
  if (["mp3", "ogg", "oga", "m4a", "wav", "opus"].includes(e)) return "audio";
  return null;
};

module.exports = function vault({ sql }) {
  let sharp = null;
  try { sharp = require("sharp"); } catch {}

  async function list(acc) {
    const cats = await sql`select c.id, c.name, c.position, count(i.id)::int as n from vault_categories c
      left join vault_items i on i.category_id = c.id where c.account_id = ${acc} group by c.id order by c.position, c.id`;
    const items = await sql`select i.id, i.category_id, i.kind, i.mime, i.size::float8 as size, i.width, i.height, i.duration, i.has_thumb, i.title,
        i.created_by_name, i.created_at,
        (select count(*)::int from tg_ppv p where p.vault_id = i.id and p.msg_id is not null) as ppv_sent,
        (select count(*)::int from tg_ppv p where p.vault_id = i.id and p.paid_at is not null) as ppv_paid,
        (select coalesce(sum(stars), 0)::int from tg_ppv p where p.vault_id = i.id and p.paid_at is not null) as stars
      from vault_items i where i.account_id = ${acc} order by i.created_at desc limit 2000`;
    return { categories: cats, items };
  }

  async function upload(acc, buf, { name, type, cat, title }, by) {
    if (!buf?.length) throw new Error("Fichier vide");
    const kind = kindOf(type, name);
    if (!kind) throw new Error("Seulement des photos, des vidéos ou des audios.");
    const [a] = await sql`select 1 from tg_accounts where id = ${acc}`;
    if (!a) throw new Error("Modèle introuvable");
    const catId = Number(cat) || null;
    if (catId) {
      const [c] = await sql`select 1 from vault_categories where id = ${catId} and account_id = ${acc}`;
      if (!c) throw new Error("Catégorie introuvable");
    }
    const ext = (String(name || "").match(/\.(\w{2,5})$/)?.[1] || { photo: "jpg", video: "mp4", audio: "mp3" }[kind]).toLowerCase();
    const [{ id }] = await sql`insert into vault_items (account_id, category_id, kind, file, mime, size, title, created_by, created_by_name)
      values (${acc}, ${catId}, ${kind}, '', ${type || null}, ${buf.length}, ${String(title || "").trim().slice(0, 120) || null}, ${by?.id ?? null}, ${by?.name ?? null}) returning id`;
    const file = `${id}.${ext}`;
    fs.writeFileSync(path.join(DIR, file), buf);
    let width = null, height = null, duration = null, thumb = false;
    const t = path.join(THUMBS, `${id}.jpg`);
    try {
      if (kind === "photo" && sharp) {
        const img = sharp(buf).rotate();
        const meta = await sharp(buf).metadata();
        [width, height] = (meta.orientation || 1) >= 5 ? [meta.height, meta.width] : [meta.width, meta.height];
        await img.resize(480, 480, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 78 }).toFile(t);
        thumb = true;
      } else if (kind === "video") {
        const probe = await run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", path.join(DIR, file)]);
        if (probe) {
          const j = JSON.parse(probe);
          width = j.streams?.[0]?.width ?? null;
          height = j.streams?.[0]?.height ?? null;
          duration = j.format?.duration ? Math.round(Number(j.format.duration)) : null;
        }
        const at = duration && duration > 2 ? "1" : "0";
        await run("ffmpeg", ["-y", "-ss", at, "-i", path.join(DIR, file), "-frames:v", "1", "-vf", "scale='min(480,iw)':-2", "-q:v", "5", t]);
        thumb = fs.existsSync(t);
      } else if (kind === "audio") {
        const probe = await run("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "json", path.join(DIR, file)]);
        if (probe) duration = Math.round(Number(JSON.parse(probe).format?.duration || 0)) || null;
      }
    } catch (e) {
      console.error("coffre vignette", id, e?.message);
    }
    await sql`update vault_items set file = ${file}, width = ${width}, height = ${height}, duration = ${duration}, has_thumb = ${thumb} where id = ${id}`;
    return { ok: true, id };
  }

  async function item(acc, id) {
    const [i] = await sql`select * from vault_items where id = ${Number(id)} and account_id = ${acc}`;
    if (!i || !i.file) throw new Error("Média introuvable dans le coffre");
    const p = path.join(DIR, i.file);
    if (!fs.existsSync(p)) throw new Error("Fichier du média perdu");
    return { ...i, path: p };
  }
  function thumbPath(id) {
    const t = path.join(THUMBS, `${Number(id)}.jpg`);
    return fs.existsSync(t) ? t : null;
  }

  async function edit(acc, id, b) {
    if ("title" in b) await sql`update vault_items set title = ${String(b.title || "").trim().slice(0, 120) || null} where id = ${Number(id)} and account_id = ${acc}`;
    if ("cat" in b) {
      const cat = Number(b.cat) || null;
      if (cat) {
        const [c] = await sql`select 1 from vault_categories where id = ${cat} and account_id = ${acc}`;
        if (!c) throw new Error("Catégorie introuvable");
      }
      await sql`update vault_items set category_id = ${cat} where id = ${Number(id)} and account_id = ${acc}`;
    }
    return { ok: true };
  }
  async function remove(acc, id) {
    const [i] = await sql`delete from vault_items where id = ${Number(id)} and account_id = ${acc} returning file`;
    if (i?.file) fs.rmSync(path.join(DIR, i.file), { force: true });
    fs.rmSync(path.join(THUMBS, `${Number(id)}.jpg`), { force: true });
    return { ok: true };
  }
  async function category(acc, b) {
    if (b.remove) {
      await sql`delete from vault_categories where id = ${Number(b.id)} and account_id = ${acc}`;
      return { ok: true };
    }
    const name = String(b.name || "").trim().slice(0, 40);
    if (!name) throw new Error("Donne un nom à la catégorie");
    if (b.id) await sql`update vault_categories set name = ${name} where id = ${Number(b.id)} and account_id = ${acc}`;
    else await sql`insert into vault_categories (account_id, name, position) values (${acc}, ${name}, (select coalesce(max(position), 0) + 1 from vault_categories where account_id = ${acc}))`;
    return { ok: true };
  }

  return { SCHEMA, DIR, list, upload, item, thumbPath, edit, remove, category, kindOf };
};
