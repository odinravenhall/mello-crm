"use client";

import { useState } from "react";
import { Clapperboard, Plus, Trash2, Users } from "lucide-react";
import { Thumb, VaultPicker, type VaultItem } from "../medias/vault";
import { Empty, Err, Head, Loading, Page, pl, useAct, usePl, type PlModel } from "./PlUi";

type Story = { id: number; account_id: number; vault_id: number; vkind: VaultItem["kind"]; caption: string | null; active: boolean };

// Planification → Stories : la banque de stories de chaque modèle, publiées sur son profil selon le planning.
export function PlStories({ canEdit }: { canEdit: boolean }) {
  const { data, err, reload } = usePl<{ stories: Story[]; models: PlModel[] }>("stories");
  const [acc, setAcc] = useState<number | null>(null);
  const [pick, setPick] = useState(false);
  const [caption, setCaption] = useState("");
  const act = useAct();
  if (!data) return <Page><Head title="Stories" sub="" /><Loading err={err} /></Page>;
  const models = data.models.filter((m) => m.on);
  const a = acc ?? models[0]?.id ?? null;
  const list = data.stories.filter((s) => s.account_id === a);
  return (
    <Page>
      <Head title="Stories" sub="Ta banque de stories, publiées selon le planning." info="Ta banque de stories, publiées toutes seules selon le planning (une par jour au plus, avec la chance réglée dans Réglages). Elles partent sur le profil Telegram de la modèle, visibles 24 h." />
      {!models.length ? (
        <Empty icon={Users} title="Crée d’abord une modèle" text="Une story appartient à une modèle." action={{ label: "Aller aux modèles", href: "/planning-modeles" }} />
      ) : (
        <>
          <div className="sq-segbar self-start">{models.map((m) => <button key={m.id} className="sq-seg" data-on={a === m.id} onClick={() => setAcc(m.id)}>{m.name}<b className="ml-1 text-[10.5px]">{data.stories.filter((s) => s.account_id === m.id).length}</b></button>)}</div>
          {canEdit ? (
            <section className="sg-card flex flex-wrap items-end gap-2">
              <label className="min-w-[240px] flex-1"><span className="sq-label">Légende (facultative)</span><input className="sq-field" value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Nouveau post dans mon canal 🔥" /></label>
              <button className="sq-btn" onClick={() => setPick(true)}><Plus className="size-4" /> Ajouter une story</button>
            </section>
          ) : null}
          <Err text={act.err} />
          {list.length ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5">
              {list.map((s) => (
                <div key={s.id} className="flex flex-col gap-1.5" style={{ opacity: s.active ? 1 : 0.5 }}>
                  <Thumb acc={s.account_id} it={{ id: s.vault_id, kind: s.vkind, has_thumb: true, duration: null } as unknown as VaultItem} />
                  <span className="line-clamp-2 text-[12px]" style={{ color: "var(--sg-mute)" }}>{s.caption || "Sans légende"}</span>
                  {canEdit ? (
                    <span className="flex gap-1">
                      <button className="sq-tool" onClick={() => act.run("t", () => pl("story", { acc: s.account_id, id: s.id, caption: s.caption, active: !s.active })).then(reload)}>{s.active ? "Couper" : "Remettre"}</button>
                      <button className="sq-tool" onClick={() => act.run("r", () => pl("story", { acc: s.account_id, id: s.id, remove: true })).then(reload)}><Trash2 className="size-4" /></button>
                    </span>
                  ) : null}
                </div>
              ))}
            </div>
          ) : <Empty icon={Clapperboard} title="Aucune story" text="Ajoute des photos ou vidéos de ses Médias (format vertical de préférence)." />}
          {pick && a ? <VaultPicker acc={a} title="Ajouter une story" kinds={["photo", "video"]} onClose={() => setPick(false)} onPick={(it) => { setPick(false); act.run("add", () => pl("story", { acc: a, vaultId: it.id, caption })).then(() => { setCaption(""); reload(); }); }} /> : null}
        </>
      )}
    </Page>
  );
}
