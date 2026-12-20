# Cómo poner TriviGalaxia en marcha

Esta guía está escrita para alguien que **no es programador**. Sigue los pasos en orden y copia los
comandos tal cual. Si algo no sale como dice la guía, mira el apartado [Si algo falla](#10-si-algo-falla).

## Índice

1. [Lo que hay que saber antes de empezar](#1-lo-que-hay-que-saber-antes-de-empezar)
2. [¿Qué opción elijo?](#2-qué-opción-elijo)
3. [Opción A: en un ordenador del colegio o de casa (red local, gratis)](#3-opción-a-en-un-ordenador-del-colegio-o-de-casa-red-local-gratis)
4. [Opción B (recomendada para internet): Render](#4-opción-b-recomendada-para-internet-render)
5. [Opción C: Railway](#5-opción-c-railway)
6. [Opción D: Fly.io](#6-opción-d-flyio)
7. [Opción E: servidor propio (VPS) con Docker](#7-opción-e-servidor-propio-vps-con-docker)
8. [Dominio propio y HTTPS](#8-dominio-propio-y-https)
9. [Mantenimiento: copias de seguridad, actualizar, contraseñas, estadísticas](#9-mantenimiento)
10. [Si algo falla](#10-si-algo-falla)
11. [Referencia: variables de entorno](#11-referencia-variables-de-entorno)

---

## 1. Lo que hay que saber antes de empezar

- TriviGalaxia es **un solo programa** (el «servidor») que se enciende en un ordenador. Los jugadores
  entran con el navegador (Chrome, Edge, Firefox, Safari); **no instalan nada**.
- Todo lo que se guarda (cuentas, monedas, progreso, paquetes de preguntas propios) está en **un
  único archivo**: `trivigalaxia.db`, dentro de la «carpeta de datos». Si ese archivo se pierde, se
  pierde todo. Por eso existen las [copias de seguridad](#91-copias-de-seguridad).
- Solo puede haber **un servidor encendido** por cada carpeta de datos. No actives «varias
  instancias» ni «autoescalado» en ninguna plataforma: las salas online viven en la memoria de ese
  único programa.
- El juego no usa correo electrónico ni datos personales, no tiene anuncios ni pagos.

## 2. ¿Qué opción elijo?

| Quiero... | Opción | Dificultad | Coste aproximado |
|---|---|---|---|
| Jugar en clase o en casa, todos en la misma wifi | **A. Red local** | Fácil | Gratis |
| Que se pueda jugar desde cualquier sitio por internet, sin complicarme | **B. Render** (recomendada) | Fácil, todo con el ratón | Unos 7–8 $ al mes |
| Lo mismo, algo más barato si se usa poco | **C. Railway** | Fácil | Desde unos 5 $ al mes |
| Lo más barato en la nube y no me asusta escribir comandos | **D. Fly.io** | Media | Unos 3–5 $ al mes |
| Ya tengo un servidor o quiero controlarlo todo | **E. VPS con Docker** | Media-alta | Unos 4–6 € al mes |

> **Sobre los precios**: son orientativos y de cuando se escribió esta guía. **Las plataformas los
> cambian a menudo**: compruébalos siempre en su página antes de contratar nada. Todas cobran con
> tarjeta y se pueden cancelar cuando quieras. Un dominio propio (opcional) cuesta aparte unos
> 10–15 € al año.

**Si dudas**: empieza por la **opción A** para probar el juego hoy mismo sin gastar nada. Cuando
quieras que los niños jueguen también desde casa, pasa a la **opción B**.

Para un colegio basta la máquina más pequeña de cualquiera de estas plataformas (512 MB de memoria).

---

## 3. Opción A: en un ordenador del colegio o de casa (red local, gratis)

Un ordenador hace de servidor y los demás (ordenadores, tabletas, pizarra digital) entran por la wifi
o el cable de la misma red. No hace falta internet para jugar.

### 3.1 Preparar el ordenador que hará de servidor (solo la primera vez)

1. **Instala Node.js**: entra en <https://nodejs.org>, descarga la versión **LTS** (22 o superior) e
   instálala con las opciones que vienen marcadas.
2. **Copia la carpeta del juego** (`trivigalaxia`) a ese ordenador, por ejemplo en `Documentos`.
3. **Abre una terminal dentro de esa carpeta**:
   - **Windows**: abre la carpeta en el Explorador, haz clic en la barra de direcciones, escribe
     `cmd` y pulsa Intro.
   - **Mac**: abre la app «Terminal», escribe `cd ` (con un espacio detrás), arrastra la carpeta a la
     ventana y pulsa Intro.
   - **Linux**: clic derecho dentro de la carpeta → «Abrir en una terminal».
4. Escribe este comando y pulsa Intro. Tarda un minuto y solo hay que hacerlo una vez:

   ```
   npm install
   ```

### 3.2 Encender el juego (cada vez)

En la terminal, dentro de la carpeta del juego:

```
npm start
```

Cuando aparezca `TriviGalaxia escuchando en http://0.0.0.0:3000`, ya está. **No cierres esa ventana**:
si se cierra, el juego se apaga (los datos no se pierden). Para apagarlo a propósito pulsa `Ctrl + C`.

En ese mismo ordenador ya puedes jugar en <http://localhost:3000>.

> La primera vez, Windows puede preguntar si permites a «Node.js» comunicarse por la red: marca
> **Redes privadas** y pulsa **Permitir**. Si dices que no, los demás ordenadores no podrán entrar.

### 3.3 Entrar desde los demás ordenadores

1. Averigua la **dirección IP** del ordenador servidor:
   - **Windows**: en otra terminal escribe `ipconfig` y busca «Dirección IPv4» (algo como `192.168.1.20`).
   - **Mac**: Ajustes del Sistema → Red → Wi-Fi (o Ethernet) → Detalles → «Dirección IP».
   - **Linux**: en una terminal, `hostname -I`.
2. En los demás dispositivos abre el navegador y escribe esa dirección seguida de `:3000`:

   ```
   http://192.168.1.20:3000
   ```

   Consejo: escríbela en la pizarra o crea un marcador en los ordenadores del aula.

### 3.4 Cosas a tener en cuenta en un colegio

- Todos los dispositivos deben estar en **la misma red**. Algunas wifis de centros o de «invitados»
  impiden que los dispositivos se vean entre sí («aislamiento de clientes»): si desde otro ordenador
  la página no carga, pide al coordinador TIC que lo permita o conecta el servidor por cable.
- La IP puede **cambiar** de un día para otro. Si la dirección de ayer no funciona, repite el paso
  3.3 (o pide al coordinador TIC una «IP fija» para ese ordenador).
- Desactiva la **suspensión** del ordenador servidor mientras se juega: si se duerme, se corta la partida.
- En red local **no cambies `NODE_ENV` a `production`**: sin HTTPS nadie podría iniciar sesión (ver
  [Si algo falla](#10-si-algo-falla)). Con `npm start`, tal cual, funciona bien.
- «Instalar como app» y jugar sin conexión solo están disponibles con HTTPS (opciones B a E).
- Los datos se guardan en la carpeta `data` dentro de la del juego. **Copia esa carpeta de vez en
  cuando** (mejor con el método del apartado [9.1](#91-copias-de-seguridad)).
- Para usar otro puerto (por ejemplo el 8080): en Windows, `set PORT=8080` y después `npm start`;
  en Mac y Linux, `PORT=8080 npm start`.

---

## 4. Opción B (recomendada para internet): Render

[Render](https://render.com) enciende el juego en internet con dirección `https://` incluida, lo
reinicia si se cae y lo actualiza solo. Todo se hace desde el navegador. El archivo `render.yaml`
del proyecto ya le dice a Render todo lo que necesita.

**Coste aproximado**: plan «Starter» (unos 7 $ al mes) más el disco de 1 GB (unos 0,25 $ al mes).
El plan gratuito **no sirve**: no tiene disco permanente y las cuentas se borrarían en cada reinicio.
Comprueba los precios actuales en <https://render.com/pricing>.

### 4.1 Subir el proyecto a GitHub (solo la primera vez)

Render lee el proyecto desde GitHub, una web para guardar código.

1. Crea una cuenta gratuita en <https://github.com>.
2. Instala **GitHub Desktop** (<https://desktop.github.com>) e inicia sesión con esa cuenta.
3. En GitHub Desktop: **File → Add local repository** y elige la carpeta `trivigalaxia`. Si dice que
   no es un repositorio, pulsa **create a repository** y luego **Create repository**.
4. Pulsa **Publish repository**. Deja marcada la casilla **Keep this code private** y publica.

No te preocupes por los datos: las carpetas `data` y `node_modules` no se suben (ya está configurado).

### 4.2 Crear el servicio en Render

1. Crea una cuenta en <https://render.com> (puedes entrar con tu cuenta de GitHub).
2. Arriba a la derecha: **New → Blueprint**.
3. Conecta tu cuenta de GitHub cuando lo pida y elige el repositorio `trivigalaxia`.
4. Render mostrará lo que va a crear: un servicio web `trivigalaxia` con un disco
   `trivigalaxia-data`. En **ADMIN_USERS** escribe el apodo que usarás tú en el juego (o déjalo
   vacío). Pulsa **Apply**.
5. Espera unos minutos a que termine (el estado pasa a **Live**).
6. Arriba verás la dirección del juego, algo como `https://trivigalaxia-xxxx.onrender.com`. Esa es
   la que hay que dar a los jugadores.

Si el nombre `trivigalaxia` ya está cogido, Render añade letras al final; no pasa nada.

### 4.3 Día a día en Render

- **Ver si va bien**: pestaña **Logs** del servicio. Debe aparecer `TriviGalaxia escuchando...`.
- **Actualizar el juego**: ver [9.2](#92-actualizar-el-juego).
- **Ejecutar las herramientas** (copias, restablecer contraseñas...): pestaña **Shell** del servicio;
  ahí se escriben los comandos del apartado [9](#9-mantenimiento).
- Render hace además **copias diarias automáticas del disco** («snapshots») que se pueden restaurar
  desde la pestaña **Disks**.

---

## 5. Opción C: Railway

[Railway](https://railway.com) es parecido a Render. Cobra por uso: el plan «Hobby» cuesta unos 5 $
al mes e incluye ese mismo importe de consumo, que para este juego suele bastar. Comprueba los precios
en <https://railway.com/pricing>.

1. Sube el proyecto a GitHub como en el apartado [4.1](#41-subir-el-proyecto-a-github-solo-la-primera-vez).
2. En Railway: **New Project → Deploy from GitHub repo** y elige `trivigalaxia`. Railway detecta el
   archivo `railway.json` y construye el juego con el `Dockerfile`.
3. **Añade el disco** (imprescindible): clic derecho sobre el servicio → **Attach Volume** (o
   **New → Volume**) y, como ruta de montaje («Mount path»), escribe exactamente `/data`.
4. En la pestaña **Variables** del servicio añade:
   - `TRUST_PROXY` = `1`
   - `ADMIN_USERS` = tu apodo (opcional)
5. En **Settings → Networking** pulsa **Generate Domain**. Si pregunta por el puerto, elige el que
   propone (el juego usa el puerto que Railway le indica). Esa es la dirección `https://` del juego.
6. En **Settings**, comprueba que el número de réplicas es **1**.

Para ejecutar las herramientas del apartado [9](#9-mantenimiento) necesitas el programa de Railway
para la terminal (<https://docs.railway.com/guides/cli>): `railway link` dentro de la carpeta del
proyecto y después `railway ssh` para abrir una terminal dentro del servidor.

---

## 6. Opción D: Fly.io

[Fly.io](https://fly.io) es de las opciones más baratas, pero se maneja con comandos. Coste
aproximado: una máquina pequeña de 512 MB (unos 3–4 $ al mes) más el disco de 1 GB (unos 0,15 $ al
mes). Comprueba los precios en <https://fly.io/pricing>.

1. Instala el programa `fly` siguiendo <https://fly.io/docs/flyctl/install/> y crea tu cuenta:

   ```
   fly auth signup
   ```

2. Abre una terminal en la carpeta del juego (como en el paso 3 del apartado 3.1) y escribe:

   ```
   fly launch --copy-config --no-deploy
   ```

   Te preguntará un nombre para la aplicación (tiene que ser único, por ejemplo
   `trivigalaxia-colegio-sol`) y la región (`mad` es Madrid). Si pregunta si quieres bases de datos
   u otros extras, di que **no**.

3. Crea el disco donde se guardan los datos, en la misma región:

   ```
   fly volumes create trivigalaxia_data --size 1 --region mad
   ```

4. (Opcional) Indica tu apodo de administrador:

   ```
   fly secrets set ADMIN_USERS=TuApodo
   ```

5. Publica el juego:

   ```
   fly deploy
   ```

   Al terminar te dirá la dirección: `https://<nombre>.fly.dev`.

**Importante**: deja siempre **una sola máquina**. Si Fly creó dos, escribe `fly scale count 1`.

Las herramientas del apartado [9](#9-mantenimiento) se ejecutan así:

```
fly ssh console -C "node tools/backup-db.mjs"
```

---

## 7. Opción E: servidor propio (VPS) con Docker

Para quien ya tiene un servidor Linux (Hetzner, OVH, DigitalOcean, un ordenador del centro...) con
Docker instalado (<https://docs.docker.com/engine/install/>).

1. Copia la carpeta del proyecto al servidor y entra en ella.
2. Enciende el juego:

   ```
   docker compose up -d --build
   ```

   Queda en `http://<IP-del-servidor>:3000`, se reinicia solo si se cae o si se reinicia el servidor,
   y guarda los datos en un volumen de Docker llamado `trivigalaxia-data`.

3. **Con dominio y HTTPS automático** (recomendado si es para internet). Haz que tu dominio apunte
   a la IP del servidor (ver [apartado 8](#8-dominio-propio-y-https)), abre los puertos 80 y 443, y
   crea junto a `docker-compose.yml` un archivo llamado `.env` con este contenido (cambia el dominio
   y el apodo):

   ```
   DOMAIN=juego.micolegio.es
   COOKIE_SECURE=true
   TRUST_PROXY=1
   APP_BIND=127.0.0.1
   ADMIN_USERS=TuApodo
   ```

   y enciéndelo con:

   ```
   docker compose --profile https up -d --build
   ```

   El certificado HTTPS se pide y se renueva solo.

Comandos útiles: `docker compose logs -f app` (ver qué pasa), `docker compose ps` (estado; debe
poner `healthy`), `docker compose down` (apagar; los datos no se borran).

> Sin HTTPS deja `COOKIE_SECURE=false` (es el valor por defecto de `docker-compose.yml`). Con HTTPS
> ponlo en `true`.

Sin Docker también se puede: instala Node.js 22, ejecuta `npm ci --omit=dev` y arranca con
`NODE_ENV=production DATA_DIR=/var/lib/trivigalaxia node server/index.js` detrás de un proxy con
HTTPS (Caddy o nginx; el WebSocket va por la misma dirección y puerto, en la ruta `/ws`).

---

## 8. Dominio propio y HTTPS

- **Render, Railway y Fly.io** ya dan una dirección con HTTPS (`https://...onrender.com`,
  `...up.railway.app`, `...fly.dev`). No hay que hacer nada más para jugar.
- **Si quieres una dirección propia** (por ejemplo `juego.micolegio.es`):
  1. Compra el dominio en un registrador (o usa un subdominio del dominio del colegio: pídeselo a
     quien lo gestione).
  2. En la plataforma, busca **Custom Domains** (Render: *Settings → Custom Domains*; Railway:
     *Settings → Networking → Custom Domain*; Fly.io: `fly certs add juego.micolegio.es`) y añade tu dominio.
  3. La plataforma te dirá qué **registro DNS** crear (normalmente uno de tipo `CNAME`). Créalo en
     el panel de tu registrador, copiando los valores tal cual.
  4. Espera (de unos minutos a unas horas). El certificado HTTPS se crea y se renueva solo.
- **En un VPS**: crea un registro DNS de tipo `A` que apunte tu dominio a la IP del servidor y usa
  el perfil `https` del [apartado 7](#7-opción-e-servidor-propio-vps-con-docker).
- **En red local** (opción A) no hace falta dominio ni HTTPS.

Con HTTPS, el servidor debe tener `NODE_ENV=production` (ya viene así en Docker y en las
plataformas) para que la sesión viaje protegida.

---

## 9. Mantenimiento

Las herramientas están en la carpeta `tools` y se ejecutan **en el ordenador o servidor donde está
el juego**. Según la opción elegida, el comando se escribe en un sitio distinto:

| Opción | Dónde se escribe | Cómo queda el comando |
|---|---|---|
| A. Red local | terminal en la carpeta del juego | `node tools/backup-db.mjs` |
| B. Render | pestaña **Shell** del servicio | `node tools/backup-db.mjs` |
| C. Railway | `railway ssh` | `node tools/backup-db.mjs` |
| D. Fly.io | terminal de tu ordenador | `fly ssh console -C "node tools/backup-db.mjs"` |
| E. Docker | terminal del servidor | `docker compose exec -u node app node tools/backup-db.mjs` |

En los ejemplos de abajo se muestra el comando «pelado»; adáptalo según esta tabla.

### 9.1 Copias de seguridad

```
node tools/backup-db.mjs
```

- Se puede hacer **con el juego encendido y gente jugando**: la copia siempre queda bien.
- Crea un archivo `trivigalaxia-AAAAMMDD-HHMMSS.db` en la carpeta `backups` (dentro de la carpeta
  de datos), comprueba que está sano y conserva las **14 copias más recientes**.
- Opciones: `--keep 30` (guardar 30 copias; `0` = no borrar ninguna) y `--out /otra/carpeta`
  (guardarlas en otro sitio, por ejemplo un disco USB o una carpeta sincronizada con la nube).

**No copies el archivo `trivigalaxia.db` «a mano» con el juego encendido**: puede quedar a medias.
Usa siempre la herramienta.

**Guarda copias fuera del servidor.** Una copia que está en el mismo disco no sirve si el disco se
estropea:

- Red local: copia la carpeta `data/backups` a un USB o a la nube.
- Docker: `docker compose cp app:/data/backups ./copias`
- Fly.io: `fly ssh sftp get /data/backups/<nombre-del-archivo>.db`
- Render: hace copias diarias del disco por su cuenta (pestaña **Disks**).

**Hazlas con regularidad** (por ejemplo cada semana, y siempre antes de actualizar). En un servidor
Linux se puede automatizar cada noche con `cron`:

```
0 3 * * * cd /ruta/a/trivigalaxia && docker compose exec -T -u node app node tools/backup-db.mjs
```

**Restaurar una copia**:

1. Apaga el juego.
2. En la carpeta de datos, borra (o aparta) `trivigalaxia.db` y, si existen, `trivigalaxia.db-wal`
   y `trivigalaxia.db-shm`.
3. Copia ahí el archivo de la copia y cámbiale el nombre a `trivigalaxia.db`.
4. Enciende el juego.

### 9.2 Actualizar el juego

**Haz antes una copia de seguridad.** Los datos no se tocan al actualizar: están en la carpeta de
datos (o en el disco/volumen), aparte del programa.

- **Red local**: apaga el juego (`Ctrl + C`), sustituye los archivos del juego por los nuevos **sin
  borrar la carpeta `data`**, ejecuta `npm install` y vuelve a encender con `npm start`.
- **Render y Railway**: copia los archivos nuevos sobre tu carpeta, abre GitHub Desktop, escribe un
  resumen (por ejemplo «Actualización»), pulsa **Commit to main** y luego **Push origin**. La
  plataforma se actualiza sola en unos minutos.
- **Fly.io**: en la carpeta del juego, `fly deploy`.
- **Docker**: en la carpeta del juego, `docker compose up -d --build`.

Durante la actualización el juego se corta alrededor de un minuto y las partidas online en curso se
pierden: hazlo cuando no haya nadie jugando.

### 9.3 Restablecer una contraseña

Lo normal es que cada jugador recupere su cuenta él mismo con su **código de recuperación** (el que
se le enseñó al registrarse) desde la pantalla de entrada. Si ha perdido también el código:

```
node tools/reset-password.mjs Apodo
```

Le pone una contraseña nueva al azar y la muestra en pantalla (por ejemplo `cometa-panda-47`).
Variantes:

| Comando | Qué hace |
|---|---|
| `node tools/reset-password.mjs Apodo "mi clave nueva"` | pone esa contraseña (entre 6 y 64 caracteres) |
| `node tools/reset-password.mjs Apodo --new-code` | además crea un código de recuperación nuevo y lo muestra |
| `node tools/reset-password.mjs Apodo --clear-pin` | además quita el PIN de la zona de adultos (si la familia lo ha olvidado) |

No hace falta apagar el juego. Las sesiones abiertas de esa cuenta se cierran: tendrá que entrar con
la contraseña nueva.

### 9.4 Ver cómo va el servidor

```
node tools/stats.mjs
```

Muestra cuántas cuentas hay, cuántas han jugado hoy y esta semana, partidas, planetas más jugados y
el tamaño de la base de datos (`--json` para verlo en formato JSON).

Los apodos escritos en la variable `ADMIN_USERS` (separados por comas) pueden consultar además las
estadísticas en vivo del servidor (jugadores conectados, salas activas...): entra en el juego con
esa cuenta y abre en el mismo navegador `https://tu-direccion/api/admin/stats`.

Para saber si el servidor está vivo desde fuera, abre `https://tu-direccion/healthz`: debe responder
`{"ok":true,...}`.

---

## 10. Si algo falla

| Qué pasa | Causa probable y solución |
|---|---|
| **Al entrar con la cuenta, vuelve una y otra vez a la pantalla de entrada** | Estás usando `http://` con `NODE_ENV=production`. En ese modo la sesión solo viaja por HTTPS. Solución: usa la dirección `https://`, o pon `COOKIE_SECURE=false` si de verdad juegas sin HTTPS (red local). |
| Desde otros ordenadores de la red la página no carga | El cortafuegos del ordenador servidor bloquea a Node.js (permítelo en «redes privadas»), la IP ha cambiado, o la wifi aísla los dispositivos entre sí (apartado 3.4). |
| `npm install` da errores | Comprueba que Node.js es la versión 22 o superior: `node --version`. |
| «`EADDRINUSE`» o «el puerto 3000 está en uso» | Ya hay otro programa (o el propio juego) usando ese puerto. Cierra el otro o usa otro puerto (apartado 3.4). |
| Tras actualizar o reiniciar en la nube **han desaparecido todas las cuentas** | El servicio no tiene disco permanente o no está montado en `/data`. Revisa el disco (Render), el volumen con «Mount path» `/data` (Railway) o `fly volumes list` (Fly.io). |
| El servicio no arranca y el registro dice que no puede escribir en `/data` | El disco no admite escritura para el usuario del juego. Con la imagen Docker del proyecto se corrige solo al arrancar; si has cambiado el usuario del contenedor, deja el de por defecto. |
| Las partidas online se cortan cada poco | La plataforma está apagando la máquina cuando no hay visitas, o hay más de una máquina. Deja **una** máquina siempre encendida (en Fly.io: `fly scale count 1`; el `fly.toml` ya trae `auto_stop_machines = "off"`). |
| El servidor no arranca en producción por «un módulo no se pudo cargar» | Falta algún archivo del juego o está dañado: vuelve a copiar el proyecto completo. |

Para ver los mensajes del servidor: la ventana de la terminal (red local), la pestaña **Logs**
(Render, Railway), `fly logs` (Fly.io) o `docker compose logs -f app` (Docker).

---

## 11. Referencia: variables de entorno

Todas son opcionales. Están explicadas una a una en el archivo [`.env.example`](../.env.example).
Las que más se usan:

| Variable | Para qué sirve | Valor habitual |
|---|---|---|
| `PORT` | puerto del servidor | `3000` (en la nube lo pone la plataforma) |
| `DATA_DIR` | carpeta de la base de datos | `./data` en local, `/data` en Docker y en la nube |
| `NODE_ENV` | `production` en un servidor con HTTPS | `production` en Docker y en la nube |
| `ADMIN_USERS` | apodos con acceso a las estadísticas del servidor | tu apodo |
| `COOKIE_SECURE` | `false` para poder iniciar sesión sin HTTPS | sin definir (se decide solo) |
| `TRUST_PROXY` | `1` cuando hay un proxy delante (Render, Railway, Fly.io, Caddy) | `1` en la nube |

En local, para usar un archivo `.env`: copia `.env.example` como `.env`, cámbialo a tu gusto y
arranca con `node --env-file=.env server/index.js`.

### Para quien mantenga la imagen Docker

- Imagen en dos etapas sobre `node:22-bookworm-slim`. `better-sqlite3` trae binarios ya compilados
  para Linux x64 y arm64, así que no se instala compilador; la primera etapa comprueba que el módulo
  carga y, si no, la construcción falla.
- Datos en el volumen `/data`. Comprobación de salud contra `/healthz`. Puerto 3000 (o `PORT`).
- El servidor se ejecuta como el usuario sin privilegios `node`. El contenedor arranca como root
  únicamente para que `tools/docker-entrypoint.sh` pueda dar la carpeta `/data` a ese usuario (muchas
  plataformas montan los discos como propiedad de root) y enseguida suelta los privilegios. También
  funciona arrancándolo directamente sin root (`--user node`) si `/data` es escribible.
- La imagen incluye `server/`, `shared/`, `content/`, `public/` y `tools/` (el servidor usa el
  validador de planetas de `tools/` al arrancar).
