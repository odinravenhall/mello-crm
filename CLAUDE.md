# Mello CRM

CRM Telegram interne (copie de Moby), en ligne sur https://mellocrm.fun (VPS de Lyon, `ssh vps-lyon`, dossier /opt/mello-crm).

## Mettre à jour le site
Seulement par GitHub (odinravenhall/mello-crm, branche main) : `git pull` → modifier → `git commit` → `git pull --rebase` → `git push`.
Chaque push sur main lance GitHub Actions, qui exécute `deploy/deploy-from-git.sh` sur le VPS (sauvegarde Postgres, `git reset --hard origin/main`, `docker compose build` + `up`). Suivre avec `gh run watch`.
Jamais d'envoi de fichiers à la main sur le VPS, jamais de `push --force`.
⚠️ L'agence pousse aussi depuis le VPS (/opt/mello-crm, clé d'écriture) : TOUJOURS `git pull` avant de travailler et `git pull --rebase` avant de pousser, jamais écraser ses commits. Depuis le 10/12/2026, `main` est protégée sur GitHub (règle « Protéger main » : pas de push forcé, pas de suppression). `.env`, `data/` et `backups/` restent sur le serveur, hors du dépôt.

## Repères
- `web/` : site Next.js 16 ; `tg/` : service Telegram (GramJS). Tout nouveau fichier `tg/*.js` va dans la ligne COPY de `tg/Dockerfile`.
- Plan et relevés de Moby : PLAN.md, MOBY-AUDIT.md, MOBY-ECARTS.md.
- Pourboires (09/12/2026, `tg/tips.js`) : le CRM envoie une PAGE de pourboire en dollars (`/p?t=<jeton>`, `web/src/app/p`) derrière
  « 👉 TIPS ICI 👈 », sans aperçu de lien. Le fan choisit son montant, la page crée le lien en étoiles de ce montant
  (payload `tip:<id>:<étoiles>`). jusqu’à 1 000 $ (50 000 ⭐ acceptés par Telegram, vérifié) ; 1 ⭐ ≈ 0,02 $ payé par le fan, ≈ 0,013 $ touché. Si le bot PPV a sa Mini App principale
  (BotFather → Configure Mini App, adresse https://mellocrm.fun/p), le lien est `t.me/<bot>?startapp=<jeton>` (détecté par
  `getMe.has_main_web_app`), sinon le lien web.
