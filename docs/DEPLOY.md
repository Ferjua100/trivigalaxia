# Cómo poner MultiGalaxia en marcha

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
9. [Mantenimiento: copias de seguridad, actualizar, contraseñas y contraseña de adultos, estadísticas](#9-mantenimiento)
10. [Si algo falla](#10-si-algo-falla)
11. [Referencia: variables de entorno](#11-referencia-variables-de-entorno)

---

## 1. Lo que hay que saber antes de empezar

- MultiGalaxia es **un solo programa** (el «servidor») que se enciende en un ordenador. Los jugadores
  entran con el navegador (Chrome, Edge, Firefox, Safari); **no instalan nada**.
- Todo lo que se guarda (cuentas, monedas, progreso, paquetes de preguntas propios) está en **un
  único archivo**: `trivigalaxia.db`, dentro de la «carpeta de datos». Si ese archivo se pierde, se
  pierde todo. Por eso existen las [copias de seguridad](#91-copias-de-seguridad).
- El nombre se ve en todas las pantallas. Por dentro (la dirección, el repositorio, la carpeta, el archivo de datos y sus copias)
  sigue poniendo `trivigalaxia`, que es como se llamaba antes: **no lo cambies**, o se dejaría de encontrar lo guardado.
- Solo puede haber **un servidor encendido** por cada carpeta de datos. No actives «varias
  instancias» ni «autoescalado» en ninguna plataforma: las salas online viven en la memoria de ese
  único programa.
- El juego no usa correo electrónico ni datos personales, no tiene anuncios ni pagos.
- **La contraseña de adultos** (decisión del dueño). Una sola persona adulta (la familia o el profe)
  gestiona todos los jugadores de su instalación con **una contraseña de adultos de 8 a 64 caracteres**
  (mejor una frase, por ejemplo `cometas-de-cuarto-B-2027`) que se pone en la variable `ADULT_PASSWORD`.
  Con ella se entra en la Zona de adultos **desde cualquier cuenta** y se crean **cuentas de profe** al
  registrarse. Una vez dentro se puede cambiar (**Cuenta › Cambiar la contraseña de adultos**). Si la
  cambias desde la zona, esa se queda aunque reinicies (la variable ya no la pisa); si no la has cambiado
  desde la zona, poner otra en `ADULT_PASSWORD` y reiniciar la cambia. Es un
  **secreto**: se escribe en el panel de la plataforma o en tu archivo `.env`, **nunca** en el código ni en
  ningún archivo que subas a GitHub (el repositorio puede ser público). Cada opción de abajo dice dónde
  ponerla; si la olvidas, mira [9.3](#93-restablecer-una-contraseña-o-la-contraseña-de-adultos). **Sin ella,
  nadie puede entrar en la Zona de adultos ni crear cuentas de profe** (el juego lo explica en pantalla).
  Con menos de 8 o más de 64 caracteres el servidor no arranca y su registro explica por qué (sin
  enseñar el valor).
- **¿Venías del PIN de 4 cifras?** `ADULT_MASTER_PIN` ya no se usa: el PIN guardado se borra solo al
  actualizar. Pon `ADULT_PASSWORD` y, cuando quieras, borra `ADULT_MASTER_PIN` (si sigue puesta, el juego
  arranca igual y solo avisa en el registro).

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

Cuando aparezca `MultiGalaxia escuchando en http://0.0.0.0:3000`, ya está. **No cierres esa ventana**:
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
- **Contraseña de adultos** (apartado 1): lo más cómodo es copiar `.env.example` como `.env`, escribir
  tu contraseña en la línea `ADULT_PASSWORD=` y arrancar con `node --env-file=.env server/index.js` en vez
  de `npm start`. También vale escribirla antes de arrancar: en Windows, `set ADULT_PASSWORD=tu-frase` y
  después `npm start`; en Mac y Linux, `ADULT_PASSWORD='tu-frase' npm start`. Solo hace falta la primera
  vez: queda guardada (cifrada) en la base de datos.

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
   `trivigalaxia-data`, y te pedirá dos valores. En **ADULT_PASSWORD** escribe la contraseña de adultos
   (de 8 a 64 caracteres que solo sepas tú; ver el apartado 1). Render la guarda como secreto: no aparece
   en GitHub. Deja **ADMIN_USERS** vacío de momento (cuando hayas creado tu cuenta en el juego podrás
   ponerlo: ver [9.4](#94-ver-cómo-va-el-servidor)). Pulsa **Apply**.
5. **Si ya tenías el servicio creado** (por ejemplo, al actualizar desde la versión con PIN): abre el
   servicio en Render → pestaña **Environment** → **Add Environment Variable** → en *Key* escribe
   `ADULT_PASSWORD` y en *Value* tu contraseña → **Save Changes**. Render reinicia el juego solo. En esa
   misma pestaña ya puedes **borrar `ADULT_MASTER_PIN`** (icono de la papelera junto a la variable →
   **Save Changes**): ya no se usa. Hasta que pongas `ADULT_PASSWORD`, la Zona de adultos dice «Falta
   configurar la contraseña de adultos en el servidor».
6. Espera unos minutos a que termine (el estado pasa a **Live**).
7. Arriba verás la dirección del juego, algo como `https://trivigalaxia-xxxx.onrender.com`. Esa es
   la que hay que dar a los jugadores.

Si el nombre `trivigalaxia` ya está cogido, Render añade letras al final; no pasa nada.

### 4.3 Día a día en Render

- **Ver si va bien**: pestaña **Logs** del servicio. Debe aparecer `MultiGalaxia escuchando...`.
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
   - `ADULT_PASSWORD` = la contraseña de adultos (de 8 a 64 caracteres que solo sepas tú; ver el
     apartado 1). Se escribe solo aquí, en el panel: `railway.json` está en GitHub y no admite variables.
     Si tenías `ADULT_MASTER_PIN`, bórrala: ya no se usa.
   - `ADMIN_USERS` = tu apodo (opcional, y solo **después** de haber creado esa cuenta en el juego:
     ver [9.4](#94-ver-cómo-va-el-servidor))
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

4. Pon la contraseña de adultos (apartado 1) como secreto de Fly, cambiando `tu-frase` por la tuya
   (no la escribas en `fly.toml`, que está en GitHub). Si venías del PIN, quita el secreto antiguo:

   ```
   fly secrets set ADULT_PASSWORD="tu-frase"
   fly secrets unset ADULT_MASTER_PIN
   ```

   (Opcional, y mejor después de publicar el juego y crear tu cuenta en él: ver
   [9.4](#94-ver-cómo-va-el-servidor)) Indica tu apodo de administrador:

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

   Para la contraseña de adultos (apartado 1), crea junto a `docker-compose.yml` un archivo `.env`
   con la línea `ADULT_PASSWORD=tu-frase` antes de encenderlo, o añádela al `.env` del paso siguiente.
   `docker-compose.yml` ya la lee de ahí; el `.env` no se sube a ningún sitio. Si tenías
   `ADULT_MASTER_PIN`, bórrala del `.env`.

3. **Con dominio y HTTPS automático** (recomendado si es para internet). Haz que tu dominio apunte
   a la IP del servidor (ver [apartado 8](#8-dominio-propio-y-https)), abre los puertos 80 y 443, y
   crea junto a `docker-compose.yml` un archivo llamado `.env` con este contenido (cambia el dominio
   y el apodo; la línea `ADMIN_USERS` añádela cuando ya hayas creado esa cuenta en el juego, ver
   [9.4](#94-ver-cómo-va-el-servidor)):

   ```
   DOMAIN=juego.micolegio.es
   COOKIE_SECURE=true
   TRUST_PROXY=1
   APP_BIND=127.0.0.1
   ADMIN_USERS=TuApodo
   ADULT_PASSWORD=tu-frase-de-adultos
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
`NODE_ENV=production TRUST_PROXY=1 DATA_DIR=/var/lib/trivigalaxia node server/index.js` (con
`ADULT_PASSWORD` en el entorno del servicio, por ejemplo en un `EnvironmentFile=` de systemd que solo
pueda leer root) detrás de un
proxy con HTTPS (el WebSocket va por la misma dirección y puerto, en la ruta `/ws`). La carpeta de
datos debe ser del usuario que ejecuta el juego.

- **Caddy**: `caddy reverse-proxy --from juego.micolegio.es --to 127.0.0.1:3000` ya hace todo lo necesario.
- **nginx**: su configuración por defecto **no sirve tal cual**: cambia la cabecera `Host` y no deja
  pasar el WebSocket, así que el juego rechazaría todos los inicios de sesión («Esta petición viene
  de otro sitio») y el modo online no conectaría. Usa este bloque dentro de tu `server { ... }` con HTTPS:

  ```
  location / {
      proxy_pass http://127.0.0.1:3000;
      proxy_http_version 1.1;
      proxy_set_header Host $host;
      proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
      proxy_set_header X-Forwarded-Proto $scheme;
      proxy_set_header Upgrade $http_upgrade;
      proxy_set_header Connection "upgrade";
      proxy_read_timeout 120s;
  }
  ```

  Si por lo que sea el proxy no puede conservar `Host`, pon en el juego
  `ALLOWED_ORIGINS=https://juego.micolegio.es` (tu dirección exacta).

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

**Lo más fácil: el botón del juego.** Entra con una **cuenta de profe** y abre **Zona de adultos › Copia de
seguridad › Descargar copia**. Te vuelve a pedir la contraseña de adultos y, en unos segundos, el navegador guarda un
archivo `trivigalaxia-AAAA-MM-DD-HHMM.db` en tu carpeta de descargas. No hace falta terminal, vale en todas las
opciones y se puede hacer **con gente jugando**.

- Ese único archivo lo lleva todo: cuentas, progreso, clases, deberes, informes y paquetes con sus fotos. **No** lleva la
  clave de las contraseñas visibles (más abajo), ni la configuración del servidor, ni sesiones abiertas.
- **Lleva los datos de todos los alumnos.** Guárdalo en un sitio privado (un USB tuyo, tu ordenador con contraseña). No
  lo mandes por correo ni lo dejes en un ordenador compartido, y borra las copias viejas.
- **Hazlo con regularidad** (por ejemplo, cada mes) y **siempre antes de actualizar**. La pantalla dice cuándo se descargó
  la última.
- Para prepararla hace falta sitio en el disco del servidor durante unos instantes (lo mismo que ocupan los datos). Si no
  cabe, lo dice y no toca nada: borra copias antiguas de `backups` o amplía el disco. El archivo temporal se borra siempre.
- Una copia a la vez y 6 por hora como mucho. Si la descarga se corta, el archivo a medias no sirve: bórralo y pide otra.

**Restaurar una copia.** No se puede desde la web, a propósito: subir una base de datos por el navegador sería una puerta
peligrosa. Se hace con una herramienta que comprueba que el archivo está entero, que es de MultiGalaxia y que no es de una
versión más nueva que la instalada. Los datos que había **no se borran**: quedan al lado como
`trivigalaxia-antes-de-restaurar-AAAAMMDD-HHMMSS.db`. Hazlo cuando no haya nadie jugando. Después, todos vuelven a entrar con
la contraseña que tenían el día de la copia, y la contraseña de adultos también es la de ese día (si no la recuerdas,
[9.3](#93-restablecer-una-contraseña-o-la-contraseña-de-adultos)).

*Opción A (red local).* Apaga el juego (`Ctrl + C`) y, en la carpeta del juego:

```
node tools/restore-db.mjs "/ruta/a/trivigalaxia-2026-12-23-1030.db"
```

Cuando diga «Copia restaurada», enciéndelo con `npm start`.

*Opción B (Render), paso a paso.* En Render la consola solo existe con el juego encendido, así que la copia se deja
preparada y se pone al reiniciar. **Estos pasos están comprobados en un ordenador, pero no en un servicio de Render de
verdad**: los que dependen de su web (1 y 2) siguen su documentación y pueden cambiar de sitio. Antes de necesitarlo de
verdad, haz un ensayo.

1. **Prepara el acceso para subir archivos** (solo la primera vez). En la terminal de tu ordenador escribe
   `ssh-keygen -t ed25519` y pulsa Intro a todo; luego copia el contenido del archivo acabado en `.pub` que te indica en
   Render: menú de tu cuenta → **Account Settings → SSH Public Keys → Add SSH Public Key**.
2. **Sube la copia.** En el servicio, botón **Connect → SSH**: ahí sale una dirección como
   `srv-xxxx@ssh.frankfurt.render.com`. En la terminal de tu ordenador, desde la carpeta donde está el archivo:

   ```
   scp -s trivigalaxia-2026-12-23-1030.db srv-xxxx@ssh.frankfurt.render.com:/data/copia.db
   ```

3. **Compruébala y déjala preparada.** En la pestaña **Shell** del servicio:

   ```
   node tools/restore-db.mjs /data/copia.db --al-reiniciar
   ```

   Tiene que decir «Copia comprobada» y cuántas cuentas lleva. Todavía no ha cambiado nada.
4. **Reinicia**: menú **Manual Deploy → Restart service**.
5. Entra y mira que está todo. En **Logs** debe salir «Copia de seguridad restaurada». Después, para liberar sitio, borra en la
   **Shell** el archivo subido (`rm /data/copia.db`) y, cuando estés seguro, la base apartada (`ls /data` la enseña).

En el disco tienen que caber a la vez los datos de ahora y **dos veces** la copia (la subida y la preparada). Si `scp` no
conecta, Render recomienda también Magic Wormhole, que se instala en la Shell con `apt update && apt install -y magic-wormhole`
(hace falta en los dos ordenadores). Y si solo quieres volver a un día reciente, quizá te baste con la copia diaria del disco
que hace Render: pestaña **Disks** del servicio.

*Las demás opciones.* Si la copia está en tu ordenador, súbela a la carpeta de datos; prepárala, y reinicia:

| Opción | 1. Subir la copia | 2. Prepararla | 3. Reiniciar |
|---|---|---|---|
| C. Railway | ver debajo | en `railway ssh`: `node tools/restore-db.mjs /data/copia.db --al-reiniciar` | pestaña **Deployments**: menú «⋮» del despliegue activo → **Restart** |
| D. Fly.io | `fly ssh sftp shell` y dentro `put <archivo>.db /data/copia.db` | `fly ssh console -C "node tools/restore-db.mjs /data/copia.db --al-reiniciar"` | `fly apps restart` |
| E. Docker | `docker compose cp ./<archivo>.db app:/data/copia.db` | `docker compose exec app node tools/restore-db.mjs /data/copia.db --al-reiniciar` | `docker compose restart app` |

- En Railway no hay una forma sencilla de subir un archivo: restaura desde una copia que ya esté en `/data/backups`.
- Las copias que ya están en el servidor se restauran igual, sin subir nada: `/data/backups/<archivo>.db`.
- Vale también una copia comprimida (`.db.gz`).
- Da igual que los archivos queden como propiedad de root: la imagen Docker se los devuelve al usuario del juego al arrancar.
- **Sin la herramienta** también funciona: pon la copia (sin comprimir) en la carpeta de datos con el nombre `restaurar.db` y
  reinicia. El juego la comprueba al arrancar; si no vale, sigue con los datos de siempre, la renombra a
  `restaurar.db.no-valida` y lo explica en el registro.

**Copias en el servidor, desde la terminal.** Además del botón, esta herramienta guarda copias en el propio servidor y se
puede programar:

```
node tools/backup-db.mjs
```

- Se puede hacer con el juego encendido y gente jugando: copia la base entera de una vez (con una base muy grande, el juego
  puede ir un poco más lento esos segundos).
- Crea un archivo `trivigalaxia-AAAAMMDD-HHMMSS.db` en la carpeta `backups` (dentro de la carpeta
  de datos), comprueba que está sano y conserva las **14 copias más recientes**. Mientras se hace, el
  archivo se llama `...db.partial`: si la copia se corta o sale mal, nunca queda con el nombre de una
  copia buena (lo que deje una copia cortada de golpe lo quita la siguiente).
- Antes de empezar comprueba que **la copia cabe en el disco**. Si no cabe, no copia nada y lo dice: borra copias
  antiguas (guarda antes fuera las que quieras conservar) o usa `--out`. Cada copia ocupa lo mismo que la base de datos: con
  muchas fotos de profes (hasta 250 MB) y un disco de 1 GB, usa `--keep 2`.
- Opciones: `--keep 30` (guardar 30 copias; `0` = no borrar ninguna) y `--out /otra/carpeta`
  (guardarlas en otro sitio, por ejemplo un disco USB o una carpeta sincronizada con la nube).

En un servidor Linux se puede automatizar cada noche con `cron`:

```
0 3 * * * cd /ruta/a/trivigalaxia && docker compose exec -T -u node app node tools/backup-db.mjs
```

**Una copia que está en el mismo disco no sirve si el disco se estropea.** Descarga de vez en cuando una con el botón, o
llévate las del servidor: en red local, copia la carpeta `data/backups` a un USB; con Docker,
`docker compose cp app:/data/backups ./copias`; en Fly.io, `fly ssh sftp get /data/backups/<nombre-del-archivo>.db`. Render hace
además copias diarias del disco por su cuenta (pestaña **Disks**).

**No copies el archivo `trivigalaxia.db` «a mano» con el juego encendido**: puede quedar a medias. Usa el botón o la herramienta.

**La clave de las contraseñas que pone el profe.** Las contraseñas que un adulto pone desde **Zona de
adultos › Cuentas** se guardan cifradas para poder volver a verlas (las que eligen los alumnos, no). La
clave está en un archivo aparte de la carpeta de datos, **`clave-contrasenas.key`**, que el juego crea solo.

- **No va en las copias**, ni en las del botón ni en las de `tools/backup-db.mjs`, a propósito: con una copia sola no se pueden leer. Aun
  así, **guarda las copias como algo privado**: las contraseñas que propone el juego (dos palabras y dos
  cifras) son fáciles para que un niño las escriba, y alguien con una copia y un programa para probar
  combinaciones puede acabar adivinándolas. Probando desde la pantalla de entrada no puede: hay límite de intentos.
- Si restauras una copia **en el mismo servidor**, la clave sigue ahí y todo se ve igual.
- Si te llevas una copia **a otro servidor**, los alumnos entran con la contraseña de siempre, pero en
  Cuentas saldrá «No se puede ver». Ponles una nueva, o copia también `clave-contrasenas.key` a la
  carpeta de datos nueva antes de arrancar el juego (guárdala separada de las copias, y no se la mandes a nadie).
- Lo que copia **la carpeta o el disco entero** (las copias diarias de Render, por ejemplo) sí lleva la
  base de datos y la clave juntas: quien tenga las dos puede leer esas contraseñas. Trátalas como algo privado.
- Si el juego avisa en el registro de que hay contraseñas «guardadas con otra clave», es que falta el archivo de
  antes. Si lo tienes, ponlo en la carpeta de datos con el juego parado; si no, pon contraseñas nuevas.

### 9.2 Actualizar el juego

**Haz antes una copia de seguridad** (Zona de adultos › Copia de seguridad, [9.1](#91-copias-de-seguridad)). Los datos no se tocan al actualizar: están en la carpeta de
datos (o en el disco/volumen), aparte del programa.

- **Red local**: apaga el juego (`Ctrl + C`), sustituye los archivos del juego por los nuevos **sin
  borrar la carpeta `data`**, ejecuta `npm install` y vuelve a encender con `npm start`.
- **Render y Railway**: copia los archivos nuevos sobre tu carpeta, abre GitHub Desktop, escribe un
  resumen (por ejemplo «Actualización»), pulsa **Commit to main** y luego **Push origin**. La
  plataforma se actualiza sola en unos minutos.
- **Fly.io**: en la carpeta del juego, `fly deploy`.
- **Docker**: en la carpeta del juego, `docker compose up -d --build`.

**Las pestañas que estén abiertas** cuando actualizas no hay que cerrarlas. Quien esté jugando una partida o en una clase sigue
donde estaba; y la primera vez que abra otra pantalla verá **«Hay una versión nueva del juego»** con un botón **«Recargar»**: al
pulsarlo aparece en esa pantalla con el juego nuevo, sin perder nada (si acababa de terminar una partida, salen sus resultados y
sus premios). Avisa a la clase de que es normal y de que basta con pulsar el botón. Si alguien viera algo raro después de una
actualización, que recargue la página (F5).

Si algún día vuelves a una versión anterior a la de las contraseñas visibles, los alumnos entran igual. Lo único
que cambia es que «Descargar los datos» de un alumno incluiría su contraseña **cifrada** (sin la clave no se lee).

Si vuelves a una versión anterior a la de las preguntas con sonido, una partida que se quedara parada en una de ellas no se
puede contestar: se abandona y se empieza otra. Las preguntas con sonido de los paquetes de profe, de los deberes y de una clase
que estuviera en marcha salen allí **mudas** (en la clase, usa «Saltar»); los sonidos no se pierden y vuelven al actualizar de nuevo.
Una copia de seguridad de la versión nueva no se puede restaurar en la anterior: guarda una de antes de actualizar. Y si allí
cambias algo en el Panel del profe, al actualizar de nuevo mira si «Preguntas con sonido» sigue como lo tenías, porque vuelve a
estar encendido.

**Dibuja y adivina** (docs/DIBUJA.md). Si vuelves a la versión 14, la anterior a este juego, **borra antes los dibujos avisados**: aquella versión no los
conoce y los pondría en «Descargar los datos» de quien dibujó y de quien avisó. Con el juego nuevo todavía puesto, míralos y pulsa «Visto. Borrar el aviso»
en cada clase o, desde la terminal del servidor, y con el juego apagado:

```
node -e "new (require('better-sqlite3'))(process.argv[1]).exec('DELETE FROM draw_reports')" <carpeta de datos>/trivigalaxia.db
```

Las partidas de dibujar que estuvieran a medias se pierden, y se le dice a quien jugaba. Lo demás no cambia.

**Camino de niveles** (docs/NIVELES.md). Al actualizar a la versión que lo trae no hay que hacer nada: la primera vez que entra
cada cuenta que ya jugaba se le ajusta **una sola vez** (sube algún nivel, porque los niveles cuestan menos, y recibe lo que la
tabla nueva de premios da de más por los niveles que ya tenía), y el juego se lo cuenta («¡Novedad! El Camino de niveles»). Queda
apuntado en la base de datos, así que viaja con las copias de seguridad: restaurar una copia no lo paga dos veces.

Si vuelves a una versión anterior a la del Camino de niveles, se puede jugar y no se pierde nada, pero allí:

- Los niveles van con la regla de antes: los alumnos se ven en un nivel algo más bajo (uno a cuatro niveles, según lo que hayan
  jugado) y, al seguir jugando, esa versión les **vuelve a pagar a su manera** (50 monedas y 1 gema por nivel, y un cofre de madera
  cada 5) los niveles que esta ya les había pagado. Eso no tiene arreglo desde aquí: al actualizar de nuevo no se les quita.
- Los avatares, marcos, temas y títulos que se ganan en el Camino no existen: quien lleve uno puesto se ve con el básico, y si se lo
  quita no puede volver a ponérselo hasta que actualices otra vez. No los pierde.
- Las cuentas que se creen allí y lo que allí se juegue se ponen al día solas al actualizar de nuevo: cada cuenta cobra entonces
  solo lo que le falte (la diferencia por los niveles que le pagó la versión anterior y el premio entero de los demás), y se le cuenta.
- Como siempre, una copia de seguridad hecha con la versión nueva no se puede restaurar en la anterior.

**Guías** (docs/GUIAS.md). Al actualizar a la versión que los trae no hay que hacer nada: cada cuenta recibe, la primera vez que entra, los
que ya tuviera ganados. Si vuelves a una versión anterior a la de los guías, se juega igual y todo el mundo ve a Lumi. No se pierde nada:
los que cada cuenta tenía, el elegido y la compra de Tuerca esperan guardados, y al actualizar de nuevo se da lo que se haya ganado
entretanto (menos Suspiro: lo jugado en Halloween con la versión anterior no cuenta).

**El Gran Viaje** (docs/TABLERO-ONLINE.md). Al actualizar no hay que hacer nada: aparece en «Online», con su interruptor en el Panel del
profe. Si vuelves a una versión anterior a la que lo trae, ese modo no está y todo lo demás sigue igual. Las salas que estuvieran a medias
se pierden si pasan más de 15 minutos hasta actualizar de nuevo. Si lo tenías apagado y allí cambias algún interruptor, al volver mira
si sigue apagado: esa versión no lo conoce y no lo guarda. Mejor volver atrás en un rato sin nadie jugando: quien estuviera en una partida ve
«Estamos actualizando el juego» hasta que salga o actualices de nuevo.

**El modo torneo** (docs/TORNEO.md). Al actualizar no hay que hacer nada: crea dos tablas (migración 560), sale en «Online» y en el «Modo clase», y el de amigos tiene su interruptor en el Panel del profe. Si vuelves a una versión
anterior a la que lo trae, ese modo no está y lo demás sigue igual: las copas y las estampas esperan guardadas. Un torneo que estuviera a medias **se pierde** (esa versión lo descarta al arrancar), así que mejor volver atrás en un rato sin nadie
jugando. Las monedas y la XP ganadas se quedan, y los informes de torneo se abren, aunque esa versión los enseña como los de una clase de preguntas (con algún dato vacío). A los niños no se les dice que su torneo se ha perdido. En el
registro salen entonces líneas `ERROR … sala no válida` (dos por torneo y dos por duelo): son normales, no es que la vuelta atrás haya fallado. Si lo tenías apagado y allí
cambias algún interruptor del Panel del profe, al actualizar de nuevo vuelve encendido: míralo.

**Escalera estelar** (docs/ESCALERA.md). Al actualizar a la versión que la trae no hay que hacer nada: aparece como un modo más
en «Jugar», con su interruptor en el Panel del profe, y no cambia nada de lo que ya había.

Si vuelves a una versión anterior a la de la Escalera estelar, se puede jugar a todo lo demás y no se pierde nada, pero ten en
cuenta esto:

- **Las Escaleras que estén a medias se quedan guardadas aparte** y esperan: la versión anterior no las ve. El niño no verá
  «Tienes una partida a medias», puede jugar a lo demás y, cuando actualices de nuevo, su Escalera sigue donde estaba (misma
  pregunta, mismos comodines). Si para entonces lleva más de media hora parada, se cierra sola como plantada y **cobra el premio
  de su peldaño**. Esto funciona cuando el juego se apaga de la forma normal (un despliegue, `Ctrl + C`, `docker compose`…).
- **Si el juego se apagó de golpe** (un apagón, un fallo del servidor) y justo después vuelves a la versión anterior, eso no ha
  podido hacerse: allí, cada Escalera a medias da error al abrirla, no deja empezar otra partida hasta que el niño pulsa
  «Dejarla» (sale un aviso de error, pero la cierra) y se pierde **sin premio**. Para evitarlo, arranca una vez la versión nueva
  y apágala de la forma normal antes de volver atrás.
- **Un niño con la Escalera abierta en su pestaña** mientras cambias de versión verá, al contestar, «La partida se ha cerrado».
  No pierde nada: su Escalera está guardada como se ha dicho arriba, pero no puede seguirla hasta que actualices de nuevo.
  Mejor volver atrás en un rato sin niños jugando.
- El modo no existe allí: no sale en «Jugar». Sus logros y su récord no se ven, pero no se pierden.
- **El interruptor del Panel del profe**: si tenías la Escalera estelar apagada y, con la versión anterior puesta, cambias
  cualquier cosa en el Panel del profe, al actualizar de nuevo **vuelve a estar encendida**. Mira si sigue como la tenías.
- Como siempre, una copia de seguridad hecha con la versión nueva no se puede restaurar en la anterior.

**Crucigramas y mensajes secretos** (docs/CRUCIGRAMAS.md). Antes de actualizar, descarga una copia de seguridad desde el panel. Al
actualizar a la versión que los trae no hay que hacer nada más ni se toca nada de lo que ya había. Ten en cuenta esto:

- Al entrar, todo el mundo ve «¿A qué jugamos hoy?», con TriviGalaxia y Crucigramas. **Crucigramas nace encendido**, también para jugar
  con otros y para enviarse mensajes preparados entre amigos. Si no lo quieres todavía, apágalo en el Panel del profe.
- **«Mensajes escritos por los alumnos» nace apagado.** Antes de encenderlo, mira en Mis clases que en cada clase estén solo tus
  alumnos y cierra la entrada.
- Quien tuviera el juego abierto sigue con lo suyo; al cambiar de pantalla ve «Hay una versión nueva del juego» y solo tiene que recargar.

Si vuelves a una versión anterior a la de los crucigramas, se puede jugar a todo lo demás y no se pierde nada, pero allí:

- **La copia de seguridad del panel no funciona**: dice «No se ha podido hacer la copia», y repetir no sirve. Descarga una **antes de volver
  atrás**. Con la versión anterior ya puesta sí funciona `node tools/backup-db.mjs`, en el servidor. (Desde esta versión en adelante,
  la copia del panel también sale tras volver atrás.)
- Los crucigramas, las ayudas, los envíos y los mensajes no se ven, pero esperan guardados: al actualizar de nuevo siguen ahí.
- **Los interruptores del Panel del profe**: si allí cambias cualquier cosa, al actualizar de nuevo los de los crucigramas vuelven
  encendidos y el de los mensajes escritos, apagado. Mira si siguen como los tenías.
- Si allí se cambia un ajuste de un alumno (la letra grande, por ejemplo), «Pistas de los crucigramas» vuelve a lo de fábrica.
- Quien tuviera abierto «¿A qué jugamos hoy?» verá «Planeta no encontrado», con un botón para ir al inicio.
- Como siempre, una copia de seguridad hecha con la versión nueva no se puede restaurar en la anterior.

**Crucigramas gigantes y nivel experto** (docs/CRUCIGRAMAS.md §13). Al actualizar no hay que hacer nada: quien ya tuviera un mapa completo los
encuentra abiertos la primera vez que entra, y nada de lo que llevaba cambia. No tienen interruptor propio: van con el de Crucigramas.

Si vuelves a una versión anterior a la que los trae, se puede jugar a todo lo demás y no se pierde nada, pero allí:

- Los gigantes y el nivel experto no se ven. Lo hecho y lo que estuviera a medias espera guardado, y al actualizar de nuevo sigue donde estaba.
- Los marcos de los gigantes no existen: quien lleve uno puesto se ve sin marco, y si se lo quita no puede volver a ponérselo hasta que
  actualices otra vez. No los pierde.
- Sus dos logros tampoco salen, pero no se pierden. Las monedas, las gemas y los cofres que dieron siguen ahí.
- Quien tuviera uno abierto en su pestaña mientras cambias de versión verá que ese crucigrama ya no está. Sus letras están guardadas.
- Esta vez, una copia de seguridad hecha con la versión nueva sí se puede restaurar en la inmediatamente anterior. Aun así, guarda una de antes.

**Clásicos: «La Última Carta»** (docs/CLASICOS.md). Antes de actualizar, descarga una copia de seguridad desde el panel. Al actualizar no hay que hacer nada más ni se toca nada de lo que ya había:

- En «¿A qué jugamos hoy?» sale un juego más. **Clásicos nace encendido**, y es un juego en línea: solo entra quien puede jugar en línea. Si no lo quieres todavía, apágalo en el Panel del profe.
- Quien tuviera el juego abierto sigue con lo suyo. Al cambiar de pantalla, o al poner el código de una mesa, ve «Hay una versión nueva del juego» y solo tiene que recargar.

Si vuelves a una versión anterior a la que los trae, se puede jugar a todo lo demás y no se pierde nada, pero allí:

- **Vuelve atrás sin nadie jugando a los Clásicos.** Las mesas que estén en marcha se guardan al apagar, y la versión anterior no las conoce: se cierran, y además lo guardado, con los nombres de quien jugaba, iría en
  las copias de seguridad que hagas con ella. **Hazlo siempre, por si acaso, nada más volver atrás y
  antes de descargar copias o de borrar cuentas** (si allí se borra la cuenta de un niño, su nombre sigue en esa tabla). Vacíala desde la consola del servidor, en la carpeta del juego:
  `node -e "new (require('better-sqlite3'))((process.env.DATA_DIR || './data') + '/trivigalaxia.db').exec('DELETE FROM classic_saved_tables')"`.
- Las partidas, los cálculos y los reversos no se ven, pero esperan guardados: al actualizar de nuevo siguen ahí. Los logros de Clásicos tampoco salen y no se pierden.
- Los marcos «Cuatro colores» y «Cuentas claras» y los tres títulos no existen: quien lleve uno puesto se ve sin él hasta que actualices otra vez.
- **El interruptor del Panel del profe**: si allí cambias cualquier cosa, al actualizar de nuevo Clásicos vuelve encendido. Mira si sigue como lo tenías.
- Si allí se cambia un ajuste de un alumno, el dibujo de sus cartas vuelve al de fábrica.
- Una copia de seguridad hecha con la versión nueva no se puede restaurar en la anterior.

**Ajedrez** (docs/AJEDREZ.md), dentro de Clásicos. Al actualizar no hay que hacer nada: crea dos tablas (migración 570) y sale encendido, con su interruptor en el Panel del profe, debajo del de Clásicos. La Última Carta tiene ahora también el suyo.
Las lecciones y los retos los puede hacer cualquiera; para jugar con otra persona hace falta el permiso de siempre. Quien tuviera el juego abierto ve «Hay una versión nueva del juego» y solo tiene que recargar.

Si vuelves a una versión anterior a la que lo trae, el ajedrez no está y lo demás sigue igual: lo aprendido y las partidas guardadas esperan. Una partida a medias en ese momento se pierde, así que hazlo sin nadie jugando y, después, vacía las
mesas guardadas como se explica en «Clásicos». El marco «Escaques» y el título «Buen ojo» no se ven hasta que actualices otra vez. Si allí cambias algún interruptor, al actualizar de nuevo el ajedrez y La Última Carta vuelven encendidos: míralo.
Quien tenga la página abierta desde antes de volver atrás **debe recargarla**: si no, al tocar el ajedrez lee «Pantalla en construcción. ¡Vuelve muy pronto!». No se pierde nada.

**Deberes nuevos** (docs/DEBERES.md). Al actualizar no hay que hacer nada: crea sus tablas (migración 580) y no cambia ninguna de las que había. Da igual si vienes de la versión del ajedrez o de una anterior: se ponen solas todas las que falten, en su orden.
Los deberes que ya estaban mandados se hacen y se corrigen como siempre, y salen en la misma lista que los nuevos. En el Panel del profe hay dos interruptores más, **apagados**: «Deberes que salen solos» y «El globo de la clase».
Quien tuviera el juego abierto ve «Hay una versión nueva del juego» y solo tiene que recargar.

Si vuelves a una versión anterior a la que los trae, no se pierde nada, pero allí:

- **Los deberes nuevos no se ven**, ni en la clase ni para los alumnos. Al actualizar de nuevo están como estaban, con lo que cada cual llevara hecho. Avisa a la clase si tenían alguno para esos días.
- **Apaga la versión nueva con normalidad y espera a que acabe.** Así las paradas a medias se guardan aparte. Si se cayó de golpe, arráncala otra vez y vuelve a pararla bien antes de poner la anterior.
  En Render: reinicia el servicio, espera a que esté en marcha y entonces vuelve a la versión de antes. Si te lo saltas, a quien tuviera una parada a medias no le dejará empezar otra partida
  (ni dejar esa) durante un cuarto de hora. Después se arregla solo y no pierde nada.
- **Los que salen solos no salen** mientras tanto.
- **Si allí cambias algún interruptor**, al actualizar de nuevo «Deberes que salen solos» y «El globo de la clase» vuelven apagados: míralo.
- Si allí se borra una cuenta, se borran también sus deberes nuevos y su ajedrez.
- Una copia de seguridad hecha con la versión nueva no se puede restaurar en la anterior. Haz una antes de actualizar.

**Los días que has venido** (docs/SPEC.md §6). Al actualizar no hay que hacer nada (migración 585): ya no se cuentan los días seguidos, sino los días que se ha venido, y cada cuenta empieza con el mayor de su racha, su mejor racha y los días en que consta que jugó. Nadie pierde nada.
El primer día que entren, muchos cobrarán de golpe lo que ya tenían ganado por esos días (el planeta, los logros). El premio de hoy sale solo al entrar, antes de elegir juego; a las cuentas de profe no les sale.
Si vuelves a la versión anterior, allí se sigue contando desde ese número, y al actualizar de nuevo manda el mayor de los dos.

**El Gran Viaje: solo contesta quien tira, y un minuto para decidir** (docs/TABLERO-ONLINE.md §13). Al actualizar no hay que hacer nada y las salas a medias siguen. **Mejor actualizar sin nadie en una partida del tablero**: a quien le pille dentro, su pantalla de antes le sigue invitando
a contestar en el turno de los demás y, al tocar, le dice «Ahora juega otra persona.». En su turno juega bien, y se le pasa al recargar la página (F5).

**Planeta Brújula** (docs/MAPAS.md). Al actualizar no hay que hacer nada: el planeta aparece solo. Quien tuviera el juego
abierto sigue con lo suyo, sin preguntas de tocar el mapa hasta que recargue; en una sala, eso vale para todos mientras quede alguien sin recargar.

Si vuelves a una versión anterior a la del Planeta Brújula (la de los mapas), se puede jugar a todo lo demás y no se pierde nada, pero allí:

- **Vuelve atrás sin ninguna clase en marcha.** Una clase con preguntas de tocar el mapa se cierra y **pierde su informe**.
- **Vuelve atrás sin ninguna partida de El Gran Viaje que lleve el Planeta Brújula.** Si la versión a la que vuelves ya trae El Gran Viaje,
  la sala se recupera, pero ese planeta allí no existe: contestar en él da error, quien llega a él pierde el turno y su emblema no se puede
  ganar. Si ya ha pasado, salid de la sala o actualiza pronto de nuevo: al volver, la partida se arregla sola. Si esa versión no trae
  El Gran Viaje, vale lo dicho en su apartado.
- **Los deberes con preguntas de tocar el mapa no se abren**: ni los alumnos pueden hacerlos ni tú ver el informe o su CSV (sale un error).
  Quien los tuviera a medias ve «Hay una versión nueva», y recargar no lo arregla. Al actualizar de nuevo siguen enteros, con lo que
  cada uno llevara hecho.
- Una partida suelta parada en un mapa no se puede seguir: hay que abandonarla.
- El Planeta Brújula no sale en la tienda, pero sigue siendo de quien lo compró: al actualizar de nuevo vuelve a tenerlo.

**Planetas Tictac y Hucha.** Al actualizar no hay que hacer nada: aparecen solos, a 500 monedas, y nadie pierde nivel, estrellas ni logros.
Si vuelves a la versión de antes, dejan de salir y siguen siendo de quien los compró. Una partida suelta parada en una pregunta suya hay que
abandonarla, y vale lo dicho arriba para las salas de El Gran Viaje que los lleven. Los deberes ya puestos con sus preguntas se pueden seguir
haciendo, pero sin sus dibujos ni sus sonidos hasta que actualices otra vez.

**Planetas Probeta y Maravilla.** Igual que Tictac y Hucha, a 500 y a 600 monedas, también si vuelves a la versión de antes.

**Planetas Súper y Hechizo.** Igual que Tictac y Hucha, a 600 monedas cada uno, también si vuelves a la versión de antes.

**Planetas Palomitas y Píxel.** Igual que Súper y Hechizo, también a 600 monedas cada uno.

**Planetas Compás, Personajes Célebres, Golazo y Libros.** Igual que Súper y Hechizo, también a 600 monedas cada uno.

**Planeta Fiesta.** Viene con el juego, pero no se ve, no se compra ni se regala hasta que se abra la temporada de Carnaval (docs/TEMPORADAS.md §2). El servidor lo dice al arrancar: «planetas que esperan a su temporada: fiesta».

**Poner el reloj y pagar** (docs/HACER.md). Al actualizar no hay que hacer nada ni cambia la base de datos. Quien tuviera el juego abierto sigue con lo suyo,
sin esas preguntas hasta que recargue; en una sala, eso vale para todos mientras quede alguien sin recargar.

Si vuelves a la versión anterior, se puede jugar a todo lo demás y no se pierde lo guardado (comprobado con una base de datos de prueba), pero allí:

- **Vuelve atrás sin ninguna clase ni sala en marcha.** Las que lleven alguna de estas preguntas se cierran, y la clase **pierde su informe**.
- **Tampoco con una partida de El Gran Viaje parada en una de ellas**: la sala se recupera, pero contestar da error hasta que se acabe el tiempo. Al actualizar de nuevo, esa misma pregunta ya se puede contestar.
- **Los deberes que las lleven no se pueden terminar**, y al profe le sale un error al abrir su informe o su CSV. También falla el CSV de un informe de clase que las tenga.
  Al actualizar de nuevo todo se abre como antes, con lo que cada uno llevara hecho.
- Una partida suelta parada en una de ellas no se puede seguir: si se recarga, sale con las respuestas en blanco. Se deja desde **Jugar**, con «Dejarla», y no se pierde nada más.

Durante la actualización el juego se corta alrededor de un minuto. **Las preguntas con reloj siguen contando durante el corte**:
a quien tenga a la vista una pregunta de una partida con tiempo (Partida rápida, Supervivencia, Campaña…) se le puede acabar el
tiempo de esa pregunta mientras el juego está apagado, y la Contrarreloj gasta su minuto igual. La partida no se pierde, pero esa
pregunta cuenta como no contestada (en Supervivencia, una vida). Por eso conviene actualizar cuando no haya niños jugando. La
Escalera estelar no tiene reloj: sigue tal cual. Las partidas online en curso no se pierden: se guardan al
apagarse y siguen al volver, sin recargar la página (una clase vuelve en pausa y sigue cuando lo dice el profe). Solo terminan, con lo
jugado hasta ahí, si el corte dura más de 15 minutos. Con un apagón o un fallo del servidor sí se pierden.

**Si vienes de la versión con el PIN de 4 cifras** (`ADULT_MASTER_PIN`): en el panel de la plataforma
añade la variable `ADULT_PASSWORD` (en Render: servicio → **Environment** → **Add Environment Variable**
→ *Key* `ADULT_PASSWORD`, *Value* tu frase de 8 a 64 caracteres → **Save Changes**) y borra
`ADULT_MASTER_PIN` (papelera → **Save Changes**). Puedes hacerlo antes o después de subir la
actualización: el juego arranca igual, pero hasta que esté `ADULT_PASSWORD` nadie puede entrar en la
Zona de adultos ni crear cuentas de profe. Las cuentas y sus datos no se tocan.

**El clan de la clase** (docs/CLAN.md). Al actualizar no hay que hacer nada: crea trece tablas vacías (migraciones 590 y 610) y nace apagado en todas las clases; lo enciende cada profe en Mis clases, pestaña «Clan». Si vuelves a una versión anterior a la que lo trae, allí no hay clan y lo demás sigue igual. No se pierde nada: las tablas esperan, y borrar una cuenta o una clase borra también lo suyo de ellas. Tres cosas:

- si un profe cambia algo del Panel mientras tanto, el interruptor «Clanes de clase» vuelve encendido; cada clase sigue como la dejó su profe;
- lo caducado del chat no se borra hasta que vuelve la versión nueva, que limpia al arrancar;
- «Descargar mis datos» (pide la contraseña de adultos) enseñaría al alumno si un mensaje suyo del clan está escondido, por qué y si su profe lo ha mirado. La versión nueva no lo enseña.

### 9.3 Restablecer una contraseña o la contraseña de adultos

Lo normal es que cada jugador recupere su cuenta él mismo con su **código de recuperación** (el que
se le enseñó al registrarse) desde la pantalla de entrada, o que el profe mire o cambie su contraseña en
**Zona de adultos › Cuentas**. Si no se puede ninguna de las dos cosas:

```
node tools/reset-password.mjs Apodo
```

Le pone una contraseña nueva al azar y la muestra en pantalla (por ejemplo `cometa-panda-47`).
Variantes:

| Comando | Qué hace |
|---|---|
| `node tools/reset-password.mjs Apodo "mi clave nueva"` | pone esa contraseña (entre 6 y 64 caracteres) |
| `node tools/reset-password.mjs Apodo --new-code` | además crea un código de recuperación nuevo y lo muestra |

No hace falta apagar el juego. Las sesiones abiertas de esa cuenta se cierran (si tenía el juego
online abierto, se le corta en menos de un minuto): tendrá que entrar con la contraseña nueva.
La que pone esta herramienta no se puede volver a ver en Cuentas: apúntala.

**Si has olvidado la contraseña de adultos de la instalación** (la de `ADULT_PASSWORD`, que quizá
cambiaste después desde la zona):

```
node tools/reset-adult-password.mjs
```

Vuelve a poner como contraseña de adultos el valor de la variable `ADULT_PASSWORD` (la contraseña **no**
se escribe en el comando, que quedaría en el historial: se toma de la variable; si escribes algo detrás
del comando, se niega). En Render, Railway y Fly.io la consola del servicio (en Render, pestaña
**Shell**) ya tiene la variable que pusiste en el panel; en local, arranca la herramienta igual que el
juego (`node --env-file=.env tools/reset-adult-password.mjs`); con Docker,
`docker compose exec -u node app node tools/reset-adult-password.mjs`. Si ya no recuerdas ni el valor de
la variable, cámbialo primero en el panel de la plataforma (o en `.env`), deja que se reinicie y después
ejecuta la herramienta.

No hace falta apagar el juego: el servidor lee la contraseña guardada cada vez que alguien la escribe,
así que vale al momento. También quita los bloqueos por fallos de cada cuenta. Las sesiones de adulto que
hubiera abiertas se cierran solas en 10 minutos como mucho.

Si alguien intenta adivinarla, el juego lo frena solo: 5 fallos seguidos bloquean esa cuenta 15 minutos,
10 fallos por hora desde una misma conexión la paran a ella, y 30 en total ponen la entrada en pausa 15
minutos para todos menos los profes (en los mensajes del servidor aparece «Zona de adultos: 30 contraseñas de
adultos equivocadas…»). A una cuenta de profe solo la paran sus propios fallos, así que los de un niño no la dejan
fuera de la zona (si se bloquea, también sale un aviso en esos mensajes). Los intentos de crear una cuenta de profe con una contraseña equivocada cuentan igual.
Si ves ese aviso y no has sido tú, cambia la contraseña desde la zona.

### 9.4 Ver cómo va el servidor

```
node tools/stats.mjs
```

Muestra cuántas cuentas hay, cuántas han jugado hoy y esta semana, partidas, planetas más jugados y
el tamaño de la base de datos (`--json` para verlo en formato JSON).

Los apodos escritos en la variable `ADMIN_USERS` (separados por comas) pueden consultar además las
estadísticas en vivo del servidor (jugadores conectados, salas activas...): entra en el juego con
esa cuenta y abre la **Zona de adultos → Servidor** (o, en el mismo navegador,
`https://tu-direccion/api/admin/stats` para verlas en JSON).

**Orden para activarlo**: primero crea la cuenta en el juego (regístrate con tu apodo) y **después**
añade ese apodo a `ADMIN_USERS` y reinicia. Ser administrador va por apodo, así que un apodo de la
lista que todavía no tiene cuenta queda **reservado**: nadie puede registrarlo desde la web (si no,
cualquiera que se adelantase sería administrador), y el registro dice que ya está cogido. Si ya lo
pusiste antes de crear la cuenta, el registro de arranque lo avisa («ADMIN_USERS: el apodo … queda
reservado»): quítalo de `ADMIN_USERS`, reinicia, regístrate y vuelve a ponerlo.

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
| El servicio no arranca y el registro dice que no puede escribir en `/data` o en `trivigalaxia.db` | La carpeta o algún archivo de dentro (por ejemplo una copia restaurada desde una consola de root) no es del usuario del juego. Con la imagen Docker del proyecto se corrige solo al arrancar, carpeta y archivos; si has cambiado el usuario del contenedor, deja el de por defecto. Sin Docker: `chown -R <usuario> <carpeta de datos>`. |
| Tras restaurar, el registro dice «restaurar.db no es una copia válida» | El archivo estaba incompleto, no era una copia del juego o la hizo una versión más nueva (el registro dice cuál de las tres). El juego sigue con los datos de antes; repite los pasos del apartado [9.1](#91-copias-de-seguridad). |
| En la Zona de adultos no sale «Copia de seguridad» | Solo sale con una **cuenta de profe**. Se activa en la propia zona: **Juego online › Cuenta de profe**. |
| «La copia no cabe en el disco del servidor» | Mira qué ocupa: `ls -lh /data /data/backups`. Borra copias antiguas que ya tengas guardadas fuera, o amplía el disco. Los datos del juego no corren peligro. |
| Al jugar muchos a la vez desde el mismo colegio sale «Demasiados intentos» | Todo el colegio sale a internet por la misma IP. Los jugadores con sesión ya no comparten límite, pero si pasa al entrar o registrarse, sube los límites con las variables `RATE_LIMIT_...` (apartado [11](#11-referencia-variables-de-entorno)). |
| Detrás de nginx nadie puede entrar («Esta petición viene de otro sitio») o el online no conecta | Falta conservar la cabecera `Host` o las cabeceras del WebSocket: usa el bloque de nginx del [apartado 7](#7-opción-e-servidor-propio-vps-con-docker). |
| Las partidas online se cortan cada poco | La plataforma está apagando la máquina cuando no hay visitas, o hay más de una máquina. Deja **una** máquina siempre encendida (en Fly.io: `fly scale count 1`; el `fly.toml` ya trae `auto_stop_machines = "off"`). |
| El servidor no arranca y dice «ADULT_PASSWORD no vale: tiene que tener entre 8 y 64 caracteres» | La contraseña de adultos es demasiado corta, demasiado larga o tiene un salto de línea. Corrígela en el panel de la plataforma (o en `.env`) o déjala vacía. |
| La Zona de adultos dice «Falta configurar la contraseña de adultos en el servidor» | No hay `ADULT_PASSWORD` (ni una guardada de antes). Añádela en el panel (en Render: **Environment → Add Environment Variable**) y deja que el servicio se reinicie. Mientras falte tampoco se pueden crear cuentas de profe. |
| En el registro sale «ADULT_MASTER_PIN ya no se usa» | Es un aviso, no un error: el PIN de 4 cifras se ha sustituido por la contraseña de adultos. Pon `ADULT_PASSWORD` y borra `ADULT_MASTER_PIN` del panel o del `.env`. |
| Has cambiado `ADULT_PASSWORD` y la contraseña de adultos sigue siendo la de antes | Es a propósito si alguien la cambió desde la zona (Cuenta › Cambiar la contraseña de adultos): ese cambio se mantiene y la variable no lo pisa (si nadie la cambió desde la zona, la nueva variable vale al reiniciar). Para imponer la de la variable, usa `node tools/reset-adult-password.mjs` ([9.3](#93-restablecer-una-contraseña-o-la-contraseña-de-adultos)). |
| La Zona de adultos dice «demasiadas contraseñas equivocadas desde esta conexión» o que la entrada «está en pausa» | Alguien ha probado muchas contraseñas equivocadas (quizá un peque intentando adivinarla). Toda la casa o el colegio comparte la misma conexión, así que el bloqueo es para todos los dispositivos de esa red, menos si se entra con una **cuenta de profe**, que no tiene que esperar. Si no tienes ninguna: espera a que acabe la cuenta atrás (como mucho 1 hora) o reinicia el servicio, que lo borra. `tools/reset-adult-password.mjs` no lo quita. Si crees que alguien la conoce, cámbiala después desde la zona. |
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
| `ROYALE_LINEA` | `1` abre el juego en línea de Operation Royale y `0` lo cierra, diga lo que diga la versión. Para pruebas (`docs/ROYALE-EN-LINEA.md` §1) | sin poner: lo que diga la versión |
| `MALLOC_ARENA_MAX` | cuánta memoria deja apartada el sistema para cada hilo. Con 512 MB, sin él el servidor podía quedarse sin sitio cuando varias clases entran seguidas | `2`, ya puesto en el `Dockerfile`; sin Docker, ponlo tú |
| `NODE_ENV` | `production` en un servidor con HTTPS | `production` en Docker y en la nube |
| `ADULT_PASSWORD` | **secreto**: contraseña de adultos inicial (8 a 64 caracteres), la misma para toda la instalación: abre la Zona de adultos desde cualquier cuenta y permite crear cuentas de profe (apartado 1). Se cambia después desde la zona (la variable no pisa ese cambio) o, si nunca se cambió desde la zona, poniendo otra en la variable y reiniciando. Sin ella no se puede entrar en la zona. Nunca en el código ni en GitHub | tu frase, en el panel o en `.env` |
| `ADULT_MASTER_PIN` | **ya no se usa** (era el PIN de 4 cifras). Si sigue puesta, el juego arranca y avisa en el registro: bórrala | — |
| `ADMIN_USERS` | apodos con acceso a las estadísticas del servidor (créalos en el juego antes de ponerlos: los que no existen quedan reservados) | tu apodo |
| `COOKIE_SECURE` | `false` para poder iniciar sesión sin HTTPS | sin definir (se decide solo) |
| `TRUST_PROXY` | `1` cuando hay un proxy delante (Render, Railway, Fly.io, Caddy, nginx) | `1` en la nube |
| `PRIVACY_CONTROLLER` | quién es el responsable de los datos (el colegio, la asociación o la persona que aloja el juego); sale en la página de **Privacidad** | p. ej. `CEIP Las Acacias` |
| `PRIVACY_CONTACT` | cómo contactar para temas de privacidad (correo o dirección); sale en la página de **Privacidad** | p. ej. `privacidad@micolegio.es` |
| `ALLOWED_ORIGINS` | otras direcciones desde las que se admite el juego, si el proxy no conserva el `Host` | vacío |
| `RATE_LIMIT_LOGIN_IP`, `RATE_LIMIT_REGISTER_IP`, `RATE_LIMIT_API_IP`... | máximo de cada límite de frecuencia (ver `.env.example`); súbelos si un colegio grande sale por una sola IP | sin definir |

En local, para usar un archivo `.env`: copia `.env.example` como `.env`, cámbialo a tu gusto y
arranca con `node --env-file=.env server/index.js`.

### Para quien mantenga la imagen Docker

- Imagen en dos etapas sobre `node:22-bookworm-slim`. `better-sqlite3` trae binarios ya compilados
  para Linux x64 y arm64, así que no se instala compilador; la primera etapa comprueba que el módulo
  carga y, si no, la construcción falla.
- Datos en el volumen `/data`. Comprobación de salud contra `/healthz`. Puerto 3000 (o `PORT`).
- El servidor se ejecuta como el usuario sin privilegios `node`. El contenedor arranca como root
  únicamente para que `tools/docker-entrypoint.sh` pueda dar la carpeta `/data` y todo lo que hay
  dentro a ese usuario (muchas plataformas montan los discos como propiedad de root, y lo que se copia
  desde sus consolas también es de root) y enseguida suelta los privilegios. También
  funciona arrancándolo directamente sin root (`--user node`) si `/data` es escribible.
- La imagen incluye `server/`, `shared/`, `content/`, `public/` y `tools/` (el servidor usa el
  validador de planetas de `tools/` al arrancar), y una carpeta `/root/.ssh` vacía, que Render pide para dejar entrar por SSH.
- `Procfile` (`web: node server/index.js`) es para plataformas tipo Heroku o Dokku que arrancan Node
  sin Docker. Ahí hay que definir `NODE_ENV=production`, `TRUST_PROXY=1` y un `DATA_DIR` en un disco
  **permanente**: sin él, la base de datos se pierde en cada despliegue (Heroku, por ejemplo, no tiene
  disco permanente y no sirve). El puerto lo pone la plataforma con `PORT`.
- Coherencia entre ficheros: puerto `3000` por defecto (o el `PORT` que ponga la plataforma: Render y
  Railway lo inyectan y el servidor lo usa), carpeta de datos `/data` (`DATA_DIR` en el `Dockerfile`,
  `render.yaml`, `fly.toml` y `docker-compose.yml`; en Railway, el volumen se monta a mano en `/data`)
  y comprobación de salud en `GET /healthz` (`HEALTHCHECK` del `Dockerfile`, `healthCheckPath` de
  Render, `healthcheckPath` de Railway y `[[http_service.checks]]` de Fly.io).
