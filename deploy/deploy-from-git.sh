#!/usr/bin/env bash
# Déploiement de Mello CRM depuis GitHub (odinravenhall/mello-crm, branche main).
# Lancé AUTOMATIQUEMENT par GitHub Actions après chaque push sur main (clé SSH dédiée, limitée à ce script).
# À la main seulement en cas d'urgence : bash /opt/mello-crm/deploy/deploy-from-git.sh
# Tout est dans main() : bash lit la fonction en entier avant de la lancer (le fichier peut changer pendant le git reset).
set -euo pipefail

main() {
  local APP=/opt/mello-crm
  cd "$APP"

  # Un seul déploiement à la fois
  exec 9>/tmp/mello-deploy.lock
  flock 9

  mkdir -p data backups
  # Sauvegarde de la base Postgres avant chaque mise à jour (les 10 dernières sont gardées)
  if docker compose ps --status running --services 2>/dev/null | grep -qx db; then
    local OUT="backups/mello-deploy-$(date +%Y%m%d-%H%M%S).sql.gz"
    if timeout 300 docker compose exec -T db pg_dump -U mello -d mello | gzip > "$OUT"; then
      ls -t backups/mello-deploy-*.sql.gz 2>/dev/null | tail -n +11 | xargs -r rm -f
    else
      rm -f "$OUT"; echo "Sauvegarde impossible : déploiement arrêté." >&2; exit 1
    fi
  fi

  # Code = exactement ce qu'il y a sur GitHub (.env, data/ et backups/ ne sont pas suivis : jamais touchés)
  git fetch --quiet origin main
  git reset --hard origin/main
  echo "Version : $(git log -1 --format='%h · %s · %an')"

  # Construction puis remplacement (si la construction échoue, l'ancienne version reste en ligne)
  docker compose build
  docker compose up -d --remove-orphans
  docker image prune -f >/dev/null 2>&1 || true
  sleep 5
  docker compose ps --format '{{.Name}} {{.Status}}'
  echo "Déployé."
}

main "$@"
exit 0
