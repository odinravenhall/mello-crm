// Scripts (étape 6) : des conversations prêtes à dérouler, étape par étape, dans le chat.
// Un script appartient à une modèle (ses médias viennent de son coffre). Chaque étape : un message, et au besoin
// un média du coffre, gratuit ou payant en étoiles, avec une condition (« seulement si le fan a payé le PPV d'avant »).
// Le chatteur garde la main : il relit, modifie le texte, puis Envoyer ou Passer. Rien ne part tout seul.
"use strict";

const SCHEMA = `
create table if not exists script_folders (
  id serial primary key,
  account_id int not null references tg_accounts(id) on delete cascade,
  name text not null,
  position int not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists scripts (
  id serial primary key,
  account_id int not null references tg_accounts(id) on delete cascade,
  folder_id int references script_folders(id) on delete set null,
  name text not null,
  description text,
  created_by int,
  created_by_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists script_steps (
  id serial primary key,
  script_id int not null references scripts(id) on delete cascade,
  position int not null,
  text text,
  vault_id int,
  stars int not null default 0,
  cond text not null default 'always'
);
create index if not exists script_steps_script on script_steps(script_id, position);
-- Comme Moby : une catégorie libre, le mode « Séquence » (les étapes s'enchaînent, sinon le chatteur choisit l'étape)
-- et une note interne par étape (visible par l'équipe seulement, jamais envoyée).
alter table scripts add column if not exists category text;
alter table scripts add column if not exists sequence boolean not null default true;
alter table script_steps add column if not exists note text;
create table if not exists script_runs (
  id serial primary key,
  script_id int not null references scripts(id) on delete cascade,
  account_id int not null,
  user_id text not null,
  step int not null default 0,
  status text not null default 'active',
  started_by int,
  started_by_name text,
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists script_runs_fan on script_runs(account_id, user_id);
create table if not exists script_sends (
  id serial primary key,
  run_id int not null references script_runs(id) on delete cascade,
  script_id int not null,
  step_id int,
  account_id int not null,
  user_id text not null,
  msg_id bigint,
  ppv_id int,
  sent_by int,
  sent_by_name text,
  sent_at timestamptz not null default now()
);
create index if not exists script_sends_script on script_sends(script_id);
`;

const CONDS = ["always", "paid", "unpaid"];

module.exports = function scripts({ sql, chat, vault }) {
  // ---------- Écran Scripts ----------
  async function list(acc) {
    const folders = await sql`select id, name, position from script_folders where account_id = ${acc} order by position, id`;
    const rows = await sql`select s.id, s.folder_id, s.name, s.description, s.category, s.sequence, s.created_by_name, s.updated_at,
        (select count(*)::int from script_runs r where r.script_id = s.id) as uses,
        (select count(*)::int from script_runs r where r.script_id = s.id and r.status = 'done') as done,
        (select count(*)::int from script_sends x join tg_ppv p on p.id = x.ppv_id where x.script_id = s.id) as ppv_sent,
        (select count(*)::int from script_sends x join tg_ppv p on p.id = x.ppv_id where x.script_id = s.id and p.paid_at is not null) as ppv_paid,
        (select coalesce(sum(p.stars), 0)::int from script_sends x join tg_ppv p on p.id = x.ppv_id where x.script_id = s.id and p.paid_at is not null) as stars,
        (select count(distinct x.run_id)::int from script_sends x join tg_ppv p on p.id = x.ppv_id where x.script_id = s.id and p.paid_at is not null) as buyers
      from scripts s where s.account_id = ${acc} order by s.updated_at desc`;
    const steps = rows.length
      ? await sql`select id, script_id, position, text, vault_id, stars, cond, note from script_steps where script_id = any(${rows.map((r) => r.id)}::int[]) order by script_id, position`
      : [];
    return { folders, scripts: rows.map((r) => ({ ...r, steps: steps.filter((s) => s.script_id === r.id) })) };
  }

  async function folder(acc, b) {
    if (b.remove) {
      await sql`delete from script_folders where id = ${Number(b.id)} and account_id = ${acc}`;
      return { ok: true };
    }
    const name = String(b.name || "").trim().slice(0, 40);
    if (!name) throw new Error("Donne un nom au dossier");
    if (b.id) await sql`update script_folders set name = ${name} where id = ${Number(b.id)} and account_id = ${acc}`;
    else await sql`insert into script_folders (account_id, name, position) values (${acc}, ${name}, (select coalesce(max(position), 0) + 1 from script_folders where account_id = ${acc}))`;
    return { ok: true };
  }

  async function checkSteps(acc, steps) {
    if (!Array.isArray(steps) || !steps.length) throw new Error("Ajoute au moins une étape");
    if (steps.length > 60) throw new Error("60 étapes au plus");
    const ids = [...new Set(steps.map((s) => Number(s.vault_id)).filter(Boolean))];
    const items = ids.length ? await sql`select id, kind from vault_items where account_id = ${acc} and id = any(${ids}::int[])` : [];
    return steps.map((s, i) => {
      const text = String(s.text || "").trim().slice(0, 4096);
      const vaultId = Number(s.vault_id) || null;
      const it = vaultId ? items.find((x) => x.id === vaultId) : null;
      if (vaultId && !it) throw new Error(`Étape ${i + 1} : ce média n’est plus dans le coffre`);
      const stars = vaultId ? Math.round(Number(s.stars) || 0) : 0;
      if (stars && !(stars >= 1 && stars <= 10000)) throw new Error(`Étape ${i + 1} : prix entre 1 et 10 000 ⭐`);
      if (stars && it.kind === "audio") throw new Error(`Étape ${i + 1} : un audio ne peut pas être payant`);
      if (!text && !vaultId) throw new Error(`Étape ${i + 1} est vide`);
      const note = String(s.note || "").trim().slice(0, 500) || null;
      return { id: Number(s.id) || null, text: text || null, vaultId, stars, cond: CONDS.includes(s.cond) ? s.cond : "always", note };
    });
  }

  async function save(acc, b, by) {
    const name = String(b.name || "").trim().slice(0, 80);
    if (!name) throw new Error("Donne un nom au script");
    const steps = await checkSteps(acc, b.steps);
    const folderId = Number(b.folder) || null;
    if (folderId) {
      const [f] = await sql`select 1 from script_folders where id = ${folderId} and account_id = ${acc}`;
      if (!f) throw new Error("Dossier introuvable");
    }
    const desc = String(b.description || "").trim().slice(0, 300) || null;
    const category = String(b.category || "").trim().slice(0, 40) || null;
    const sequence = b.sequence !== false;
    return sql.begin(async (tx) => {
      let id = Number(b.id) || null;
      if (id) {
        const [s] = await tx`update scripts set name = ${name}, description = ${desc}, folder_id = ${folderId}, category = ${category}, sequence = ${sequence}, updated_at = now()
          where id = ${id} and account_id = ${acc} returning id`;
        if (!s) throw new Error("Script introuvable");
      } else {
        [{ id }] = await tx`insert into scripts (account_id, folder_id, name, description, category, sequence, created_by, created_by_name)
          values (${acc}, ${folderId}, ${name}, ${desc}, ${category}, ${sequence}, ${by?.id ?? null}, ${by?.name ?? null}) returning id`;
      }
      // Les étapes gardées conservent leur numéro (et donc leurs statistiques) ; les autres sont retirées.
      const keep = steps.map((s) => s.id).filter(Boolean);
      await tx`delete from script_steps where script_id = ${id} and not (id = any(${keep}::int[]))`;
      for (let i = 0; i < steps.length; i++) {
        const s = steps[i];
        const [u] = s.id
          ? await tx`update script_steps set position = ${i}, text = ${s.text}, vault_id = ${s.vaultId}, stars = ${s.stars}, cond = ${s.cond}, note = ${s.note}
              where id = ${s.id} and script_id = ${id} returning id`
          : [];
        if (!u) await tx`insert into script_steps (script_id, position, text, vault_id, stars, cond, note) values (${id}, ${i}, ${s.text}, ${s.vaultId}, ${s.stars}, ${s.cond}, ${s.note})`;
      }
      // Un fan qui était plus loin que la nouvelle fin a fini le script.
      await tx`update script_runs set status = 'done', finished_at = now() where script_id = ${id} and status <> 'done' and step >= ${steps.length}`;
      return { ok: true, id };
    });
  }

  async function remove(acc, id) {
    await sql`delete from scripts where id = ${Number(id)} and account_id = ${acc}`;
    return { ok: true };
  }

  async function move(acc, id, folder) {
    const folderId = Number(folder) || null;
    if (folderId) {
      const [f] = await sql`select 1 from script_folders where id = ${folderId} and account_id = ${acc}`;
      if (!f) throw new Error("Dossier introuvable");
    }
    await sql`update scripts set folder_id = ${folderId} where id = ${Number(id)} and account_id = ${acc}`;
    return { ok: true };
  }

  // Copier vers la même modèle (doublon) ou vers une autre. Les médias ne suivent pas d'un coffre à l'autre :
  // vers une autre modèle, les étapes gardent leur texte et leur prix, le média est à rechoisir.
  async function copy(acc, id, to, by) {
    to = Number(to) || acc;
    const [s] = await sql`select * from scripts where id = ${Number(id)} and account_id = ${acc}`;
    if (!s) throw new Error("Script introuvable");
    const steps = await sql`select * from script_steps where script_id = ${s.id} order by position`;
    const same = to === acc;
    return sql.begin(async (tx) => {
      const [{ id: nid }] = await tx`insert into scripts (account_id, folder_id, name, description, category, sequence, created_by, created_by_name)
        values (${to}, ${same ? s.folder_id : null}, ${s.name + (same ? " (copie)" : "")}, ${s.description}, ${s.category}, ${s.sequence}, ${by?.id ?? null}, ${by?.name ?? null}) returning id`;
      for (const st of steps) {
        const text = st.text || (same ? null : "(média à rechoisir dans le coffre)");
        await tx`insert into script_steps (script_id, position, text, vault_id, stars, cond, note)
          values (${nid}, ${st.position}, ${text}, ${same ? st.vault_id : null}, ${same ? st.stars : 0}, ${st.cond}, ${st.note})`;
      }
      return { ok: true, id: nid, missing: same ? 0 : steps.filter((x) => x.vault_id).length };
    });
  }

  // Le détail d'un script : combien de fans arrivent à chaque étape, et ce que rapporte chaque PPV.
  async function stats(acc, id) {
    const [s] = await sql`select id from scripts where id = ${Number(id)} and account_id = ${acc}`;
    if (!s) throw new Error("Script introuvable");
    const steps = await sql`select st.id, st.position,
        count(x.id)::int as sent,
        count(p.id)::int as ppv_sent,
        count(p.paid_at)::int as ppv_paid,
        coalesce(sum(p.stars) filter (where p.paid_at is not null), 0)::int as stars
      from script_steps st left join script_sends x on x.step_id = st.id left join tg_ppv p on p.id = x.ppv_id
      where st.script_id = ${s.id} group by st.id order by st.position`;
    const runs = await sql`select r.id, r.user_id, r.step, r.status, r.started_by_name, r.started_at, r.updated_at,
        coalesce(nullif(concat_ws(' ', f.first_name, f.last_name), ''), '@' || f.username, 'Fan') as fan,
        (select coalesce(sum(p.stars), 0)::int from script_sends x join tg_ppv p on p.id = x.ppv_id where x.run_id = r.id and p.paid_at is not null) as stars
      from script_runs r left join tg_fans f on f.account_id = r.account_id and f.user_id = r.user_id
      where r.script_id = ${s.id} order by r.updated_at desc limit 200`;
    return { steps, runs };
  }

  // ---------- Dans le chat ----------
  // Où en est le fan : ses scripts (en cours, en pause, finis) et ce qu'on peut lui lancer.
  async function fanState(acc, uid) {
    const runs = await sql`select r.id, r.script_id, r.step, r.status, r.started_by_name, r.started_at, r.updated_at, s.name, s.sequence,
        (select count(*)::int from script_steps st where st.script_id = r.script_id) as total
      from script_runs r join scripts s on s.id = r.script_id
      where r.account_id = ${acc} and r.user_id = ${uid} order by (r.status = 'done'), r.updated_at desc limit 30`;
    const out = [];
    for (const r of runs) {
      let step = null, lastPaid = null;
      if (r.status !== "done") {
        [step] = await sql`select id, position, text, vault_id, stars, cond, note from script_steps where script_id = ${r.script_id} order by position offset ${r.step} limit 1`;
        // Hors séquence, le chatteur choisit l'étape : on lui donne la liste.
        if (!r.sequence) r.steps = await sql`select position, left(coalesce(text, ''), 60) as text, vault_id, stars from script_steps where script_id = ${r.script_id} order by position`;
        const [last] = await sql`select p.paid_at from script_sends x join tg_ppv p on p.id = x.ppv_id where x.run_id = ${r.id} order by x.id desc limit 1`;
        lastPaid = last ? !!last.paid_at : null;
        if (step?.vault_id) {
          const [it] = await sql`select id, kind, has_thumb, duration, title from vault_items where id = ${step.vault_id}`;
          step.item = it || null;
        }
      }
      out.push({ ...r, current: step, lastPaid });
    }
    const avail = await sql`select s.id, s.name, s.folder_id, f.name as folder, (select count(*)::int from script_steps st where st.script_id = s.id) as total
      from scripts s left join script_folders f on f.id = s.folder_id where s.account_id = ${acc} order by f.position nulls last, s.name`;
    return { runs: out, scripts: avail.filter((x) => x.total > 0) };
  }

  async function runOf(acc, uid, id) {
    const [r] = await sql`select * from script_runs where id = ${Number(id)} and account_id = ${acc} and user_id = ${uid}`;
    if (!r) throw new Error("Ce script n’est plus en cours pour ce fan");
    return r;
  }
  async function stepAt(scriptId, n) {
    const [st] = await sql`select * from script_steps where script_id = ${scriptId} order by position offset ${n} limit 1`;
    return st || null;
  }
  async function advance(r, n) {
    const [{ total }] = await sql`select count(*)::int as total from script_steps where script_id = ${r.script_id}`;
    const next = Math.max(0, n);
    if (next >= total) await sql`update script_runs set step = ${total}, status = 'done', finished_at = now(), updated_at = now() where id = ${r.id}`;
    else await sql`update script_runs set step = ${next}, status = 'active', updated_at = now() where id = ${r.id}`;
  }

  async function act(acc, uid, b, by) {
    if (b.start) {
      const [s] = await sql`select id from scripts where id = ${Number(b.start)} and account_id = ${acc}`;
      if (!s) throw new Error("Script introuvable");
      const [cur] = await sql`select id from script_runs where script_id = ${s.id} and account_id = ${acc} and user_id = ${uid} and status <> 'done'`;
      if (cur) {
        await sql`update script_runs set status = 'active', updated_at = now() where id = ${cur.id}`;
        return { ok: true, run: cur.id };
      }
      const [{ id }] = await sql`insert into script_runs (script_id, account_id, user_id, started_by, started_by_name)
        values (${s.id}, ${acc}, ${uid}, ${by?.id ?? null}, ${by?.name ?? null}) returning id`;
      return { ok: true, run: id };
    }
    const r = await runOf(acc, uid, b.run);
    if (b.action === "pause") { await sql`update script_runs set status = 'paused', updated_at = now() where id = ${r.id} and status = 'active'`; return { ok: true }; }
    if (b.action === "resume") { await sql`update script_runs set status = 'active', updated_at = now() where id = ${r.id} and status = 'paused'`; return { ok: true }; }
    if (b.action === "stop") { await sql`update script_runs set status = 'done', finished_at = now(), updated_at = now() where id = ${r.id}`; return { ok: true }; }
    if (b.action === "restart") { await advance(r, 0); return { ok: true }; }
    if (r.status === "done") throw new Error("Ce script est déjà fini pour ce fan");
    if (b.action === "back") { await advance(r, r.step - 1); return { ok: true }; }
    if (b.action === "skip") { await advance(r, r.step + 1); return { ok: true }; }
    if (b.action === "goto") { await advance(r, Math.max(0, Number(b.to) || 0)); return { ok: true }; }
    if (b.action !== "send") throw new Error("Action inconnue");
    const st = await stepAt(r.script_id, r.step);
    if (!st || (b.step && Number(b.step) !== st.id)) throw new Error("L’étape a changé entre-temps, recharge le script");
    // Le texte peut avoir été retouché par le chatteur avant l'envoi.
    const text = String(b.text ?? st.text ?? "").trim();
    let res;
    if (st.vault_id) res = await chat.sendVault(acc, uid, st.vault_id, { stars: st.stars, caption: text }, by);
    else if (text) res = await chat.sendText(acc, uid, text, by);
    else throw new Error("Étape vide");
    await sql`insert into script_sends (run_id, script_id, step_id, account_id, user_id, msg_id, ppv_id, sent_by, sent_by_name)
      values (${r.id}, ${r.script_id}, ${st.id}, ${acc}, ${uid}, ${res?.msgId ?? null}, ${res?.ppv ?? null}, ${by?.id ?? null}, ${by?.name ?? null})`;
    await advance(r, r.step + 1);
    return { ok: true };
  }

  return { SCHEMA, list, folder, save, remove, move, copy, stats, fanState, act };
};
