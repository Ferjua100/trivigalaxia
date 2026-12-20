#!/bin/sh
# Script de entrada del contenedor (lo usa el Dockerfile; no hace falta ejecutarlo a mano).
# Si el contenedor arranca como root: prepara la carpeta de datos para el usuario sin privilegios y
# ejecuta el servidor como ese usuario. Si ya arranca sin root: ejecuta el servidor tal cual.
set -e

DATA_DIR="${DATA_DIR:-/data}"
APP_USER="${APP_USER:-node}"

if [ "$(id -u)" = "0" ]; then
  mkdir -p "$DATA_DIR"
  # Los discos persistentes de muchas plataformas llegan como propiedad de root, y lo que se copia
  # desde una consola de root (restaurar una copia de seguridad con `docker compose cp`, la Shell de
  # Render, `fly ssh console`, `railway ssh`...) también. Se mira la carpeta Y todo lo de dentro: si
  # trivigalaxia.db fuera de root, el servidor no podría escribirla y no arrancaría.
  find "$DATA_DIR" ! -user "$APP_USER" -exec chown "$APP_USER" {} + \
    || echo "Aviso: no se ha podido cambiar el propietario de todo lo que hay en $DATA_DIR" >&2
  exec setpriv --reuid="$APP_USER" --regid="$(id -g "$APP_USER")" --init-groups "$@"
fi

if [ ! -w "$DATA_DIR" ]; then
  echo "Error: el usuario $(id -un 2>/dev/null || id -u) no puede escribir en $DATA_DIR. Monta ahí un volumen con permisos de escritura." >&2
  exit 1
fi
exec "$@"
