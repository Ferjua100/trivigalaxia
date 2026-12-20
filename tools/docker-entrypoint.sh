#!/bin/sh
# Script de entrada del contenedor (lo usa el Dockerfile; no hace falta ejecutarlo a mano).
# Si el contenedor arranca como root: prepara la carpeta de datos para el usuario sin privilegios y
# ejecuta el servidor como ese usuario. Si ya arranca sin root: ejecuta el servidor tal cual.
set -e

DATA_DIR="${DATA_DIR:-/data}"
APP_USER="${APP_USER:-node}"

if [ "$(id -u)" = "0" ]; then
  mkdir -p "$DATA_DIR"
  # Los discos persistentes de muchas plataformas llegan como propiedad de root.
  if [ "$(stat -c %U "$DATA_DIR")" != "$APP_USER" ]; then
    chown -R "$APP_USER" "$DATA_DIR" || echo "Aviso: no se ha podido cambiar el propietario de $DATA_DIR" >&2
  fi
  exec setpriv --reuid="$APP_USER" --regid="$(id -g "$APP_USER")" --init-groups "$@"
fi

if [ ! -w "$DATA_DIR" ]; then
  echo "Error: el usuario $(id -un 2>/dev/null || id -u) no puede escribir en $DATA_DIR. Monta ahí un volumen con permisos de escritura." >&2
  exit 1
fi
exec "$@"
