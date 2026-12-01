#!/usr/bin/env bash
# Despliegue de Meet en el CT 141 (services.mypalbin.com).
#
# Uso, desde el portátil:
#   git push --no-verify deploy main && ssh meet /opt/meet-deploy.sh
#
# --no-verify salta el hook de Git LFS: el repo bare del CT no sirve LFS por SSH.
# Las imágenes LFS se descargan aquí desde el fork público de GitHub.
#
# Qué hace:
#   1. Guarda el commit actual de /opt/livekit-meet para poder volver atrás.
#   2. Pone /opt/livekit-meet en el commit de `main` recibido en /opt/meet.git.
#   3. Compila la imagen `meet` mientras la versión anterior sigue sirviendo.
#   4. Cambia el contenedor (unos segundos sin servicio; LiveKit no se toca).
#   5. Comprueba que la portada responde 200; si no, vuelve al commit anterior.
#
# Esta copia vive en el repo (deploy/deploy.sh); la que se ejecuta está en
# /opt/meet-deploy.sh del CT. Si cambias una, copia la otra.
set -euo pipefail

APP=/opt/livekit-meet
BARE=/opt/meet.git
COMPOSE_DIR=/opt/livekit

cd "$APP"
git remote get-url deploy >/dev/null 2>&1 || git remote add deploy "$BARE"
git fetch -q deploy main

previous=$(git rev-parse HEAD)
target=$(git rev-parse deploy/main)
echo "Actual:  $previous"
echo "Destino: $target"

rebuild() {
  cd "$COMPOSE_DIR"
  docker-compose build meet
  docker-compose up -d meet
}

healthy() {
  for _ in $(seq 1 30); do
    code=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3000/ || true)
    [ "$code" = "200" ] && return 0
    sleep 2
  done
  return 1
}

LFS_URL=https://github.com/afanjul/meet.git/info/lfs

checkout() {
  git -C "$APP" checkout -q -f -B main "$1"
  git -C "$APP" -c lfs.url="$LFS_URL" lfs pull
}

checkout "$target"
rebuild
if healthy; then
  echo "OK: desplegado $(git -C "$APP" log --oneline -1)"
else
  echo "ERROR: la portada no responde 200. Volviendo a $previous" >&2
  checkout "$previous"
  rebuild
  healthy && echo "Restaurado $previous" >&2
  exit 1
fi
