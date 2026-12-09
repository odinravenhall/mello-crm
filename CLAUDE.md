# Mello CRM

CRM Telegram interne (copie de Moby), en ligne sur https://mellocrm.fun (VPS de Lyon, `ssh vps-lyon`, dossier /opt/mello-crm).

## Mettre à jour le site
Seulement par GitHub (odinravenhall/mello-crm, branche main) : `git pull` → modifier → `git commit` → `git pull --rebase` → `git push`.
Chaque push sur main lance GitHub Actions, qui exécute `deploy/deploy-from-git.sh` sur le VPS (sauvegarde Postgres, `git reset --hard origin/main`, `docker compose build` + `up`). Suivre avec `gh run watch`.
Jamais d'envoi de fichiers à la main sur le VPS, jamais de `push --force`. `.env`, `data/` et `backups/` restent sur le serveur, hors du dépôt.

## Repères
- `web/` : site Next.js 16 ; `tg/` : service Telegram (GramJS). Tout nouveau fichier `tg/*.js` va dans la ligne COPY de `tg/Dockerfile`.
- Plan et relevés de Moby : PLAN.md, MOBY-AUDIT.md, MOBY-ECARTS.md.
