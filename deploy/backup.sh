#!/bin/sh
# Sauvegarde des données de prod : chaque dossier monté sous /src/<nom> devient
# /backups/<app>-<nom>-<date>.tgz. Les archives de plus de KEEP_DAYS jours sont supprimées.
#   sh backup.sh once   → une sauvegarde puis sortie (./deploy.ps1 backup, et avant chaque mise en prod)
#   sh backup.sh        → une sauvegarde toutes les INTERVAL secondes (service « backup » de compose.prod.yaml)
set -eu
APP="${APP:?variable APP manquante}"

run() {
  ts=$(date +%Y%m%d-%H%M%S)
  for d in /src/*/; do
    [ -d "$d" ] || continue
    name=$(basename "$d")
    out="/backups/${APP}-${name}-${ts}.tgz"
    tar czf "$out.tmp" -C "$d" . && mv "$out.tmp" "$out"
    echo "[backup] $(date -Iseconds) ${name} -> $(basename "$out") ($(du -h "$out" | cut -f1))"
  done
  find /backups -maxdepth 1 -name "${APP}-*.tgz" -mtime +"${KEEP_DAYS:-14}" -print -delete | sed 's/^/[backup] supprimée : /'
}

if [ "${1:-}" = "once" ]; then run; exit 0; fi
while true; do
  run || echo "[backup] $(date -Iseconds) échec de la sauvegarde"
  sleep "${INTERVAL:-86400}"
done
