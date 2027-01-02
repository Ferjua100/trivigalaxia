# TriviGalaxia — imagen de producción.
#   docker build -t trivigalaxia .
#   docker run -d --name trivigalaxia -p 3000:3000 -v trivigalaxia-data:/data trivigalaxia
# La base de datos (SQLite) vive en /data: monta SIEMPRE un volumen ahí o se perderá al actualizar.

# ---------- Etapa 1: dependencias ----------
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
# better-sqlite3 trae sus binarios ya compilados (prebuilds para linux x64 y arm64), así que no hace
# falta python ni compilador. Dejamos solo el binario de esta plataforma, quitamos el código fuente
# de SQLite que no se usa al ejecutar y comprobamos que el módulo carga: si no cargase, la
# construcción falla AQUÍ y no al arrancar el servidor.
# --ignore-scripts: ninguna dependencia necesita scripts de instalación, y algunas versiones de npm
# intentaban compilar better-sqlite3 con node-gyp (sin Python en la imagen) en lugar de usar su binario.
RUN npm ci --omit=dev --no-audit --no-fund --ignore-scripts \
 && keep="linux-$(node -p process.arch).node" \
 && find node_modules/better-sqlite3/prebuilds -type f ! -name "$keep" -delete \
 && rm -rf node_modules/better-sqlite3/deps node_modules/better-sqlite3/src \
 && node -e "const D = require('better-sqlite3'); const db = new D(':memory:'); console.log('SQLite', db.prepare('select sqlite_version() AS v').get().v); db.close()"

# ---------- Etapa 2: imagen final ----------
FROM node:22-bookworm-slim AS runtime
# MALLOC_ARENA_MAX: sin él, varias clases entrando a la vez dejaban apartada más memoria de los 512 MB (docs/ROYALE-EN-LINEA.md).
ENV NODE_ENV=production \
    MALLOC_ARENA_MAX=2 \
    PORT=3000 \
    HOST=0.0.0.0 \
    DATA_DIR=/data
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY server ./server
COPY shared ./shared
COPY content ./content
COPY public ./public
# tools/ hace falta al ejecutar: el servidor reutiliza el validador de planetas, y ahí están las
# utilidades de copia de seguridad, restaurar, estadísticas y restablecer contraseñas.
COPY tools ./tools

# El sed quita los finales de línea de Windows por si el proyecto se copió desde uno: con ellos el
# script de entrada no arrancaría.
# /root/.ssh (vacía): Render la exige para dejar entrar por SSH, que es como se sube una copia para restaurarla.
RUN mkdir -p /data \
 && mkdir -p -m 700 /root/.ssh \
 && chown node:node /data \
 && sed -i 's/\r$//' tools/docker-entrypoint.sh \
 && chmod 0755 tools/docker-entrypoint.sh

VOLUME ["/data"]
EXPOSE 3000

# El servidor NUNCA se ejecuta como root. El contenedor arranca como root solo para que el script de
# entrada pueda dar la carpeta /data y lo que hay dentro al usuario «node» (Fly.io, Railway y otros
# montan los discos como propiedad de root, y lo que se copia desde sus consolas también es de root)
# y, acto seguido, suelta los privilegios con setpriv. Si prefieres que el
# contenedor arranque ya sin root (`docker run --user node`, `runAsNonRoot` en Kubernetes), también
# funciona: en ese caso el script no toca nada y /data debe poder escribirlo ese usuario.
ENTRYPOINT ["/app/tools/docker-entrypoint.sh"]
CMD ["node", "server/index.js"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/healthz').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
