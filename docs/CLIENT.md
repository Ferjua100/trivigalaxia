# MultiGalaxia — Guía del cliente

> **El nombre.** La web es `GAME_NAME` (MultiGalaxia) y su juego de preguntas, `TRIVIA_NAME` (TriviGalaxia; en el registro de juegos, `gameById('trivia').name`). Los dos están en
> `shared/constants.js` y no se escriben a mano en ninguna pantalla: lo vigila `tests/unit/nombre.test.js`, que también compara lo que no puede importarlos (`index.html`,
> el manifiesto, `sw.js` y los iconos). Por dentro todo sigue siendo `trivigalaxia`: base de datos, copias, cachés, `healthz` y formatos de archivo.

Referencia **única y definitiva** para construir todas las pantallas del juego con las piezas de `public/`:
núcleo, sistema de diseño, componentes, arte, sonido y efectos.
Sin compilación: HTML + CSS + módulos ES nativos. Sin frameworks, sin CDNs, CSP estricta
(nada de `<script>` en línea, ni `on*=""`, ni `eval`; `element.style` sí).

- **Míralo antes de escribir nada**: `#/dev/kit` (galería viva de componentes), `#/dev/maqueta-inicio` y
  `#/dev/maqueta-partida` (dos pantallas completas de referencia, hechas solo con piezas del sistema) y
  `/dev/art.html` (todo el arte). Sus fuentes (`public/js/views/dev-*.js`) son ejemplos reales de vista.
- Cada módulo lleva en su cabecera un resumen de uso con ejemplos: si dudas, abre el archivo.
- La API del servidor está en `docs/API.md`; las reglas del juego, en `docs/SPEC.md`.

Índice: [1 Arrancar, probar y capturar](#1-arrancar-probar-y-capturar) · [2 Mapa de archivos](#2-mapa-de-archivos) ·
[3 Cómo hacer una pantalla](#3-cómo-hacer-una-pantalla) · [4 Núcleo](#4-núcleo-publicjscore) ·
[5 Sistema de diseño (CSS)](#5-sistema-de-diseño-css) · [6 Componentes](#6-componentes-publicjsui) ·
[7 Sonido](#7-sonido-publicjsaudio) · [8 Efectos](#8-efectos-publicjsfx) · [9 Arte](#9-arte-publicjsart) ·
[10 Composición de pantallas](#10-composición-de-pantallas) · [11 Recetas](#11-recetas) · [12 Haz / no hagas](#12-haz--no-hagas) ·
[13 Accesibilidad y rendimiento](#13-accesibilidad-y-rendimiento-obligatorio) ·
[14 PWA y service worker](#14-pwa-y-service-worker) · [15 Pendientes](#15-pendientes-y-límites-conocidos)

---

## 1. Arrancar, probar y capturar

```bash
node tools/dev-static.mjs 4201          # ÚNICO servidor de desarrollo: public/ en /, shared/ en /shared, content/ en /content
# http://localhost:4201/#/dev/kit              galería de componentes
# http://localhost:4201/#/dev/maqueta-inicio   maqueta del inicio (hub)
# http://localhost:4201/#/dev/maqueta-partida  maqueta de la partida  (?demo=acierto|fallo|tiempo responde sola)
# http://localhost:4201/dev/art.html           galería de arte (?only=avatars,planets,lumi,logo,icons,scenes,niveles&bg=dark|light&anim=0)
```

`tools/dev-static.mjs [puerto] [--no-stubs] [--strict-csp]` es solo para desarrollar sin el servidor del juego:

- Fallback a `index.html` para rutas sin extensión; `Cache-Control: no-store` en todo (siempre ves lo último).
- Misma CSP que el servidor real (`style-src 'self' 'unsafe-inline'`); con `--strict-csp` quita también `'unsafe-inline'`
  de los estilos (todo el cliente funciona igual: es la prueba de que nadie escribe `style=""` ni `<style>`).
- `GET /api/me` → `200 { user: null, notices: {}, newDay: null, devStatic: true, serverTime }`; cualquier otra
  `/api/*` → `503 { error: { code: 'no_server' } }`.
- Si se pide una vista que aún no existe (`/js/views/<x>.js`) devuelve un módulo vacío, y el router enseña la
  pantalla «en construcción» (con `--no-stubs` devuelve 404; el router la enseña igualmente).

**Sesión simulada** (para ver pantallas con sesión sin servidor): botón «Simular sesión» del kit, o en consola
`TG.session.devMock(true, { coins: 5000 })` / `TG.session.devMock(false)`. El jugador de mentira (`Astro_Dev`)
tiene la misma forma que `user` de `GET /api/me`. `devMock(true, {}, { persist: false })` lo deja solo en memoria
(así lo hacen las maquetas, que no ensucian `localStorage`).

**Consola**: `window.TG = { router, store, prefs, api, ws, keys, tts, settings, session, audio, sfx, music,
starfield, particles, chrome, toast, fx }` (solo para depurar; en el código, importa los módulos).

**Service worker**: en desarrollo no molesta (siempre red primero, §14); `/?sw=off` lo desregistra y vacía cachés.

Lo que el servidor real debe servir para que el cliente funcione: `public/` en `/`, `shared/` en `/shared`
(el cliente importa `/shared/constants.js` y `/shared/catalog.js`), fallback a `index.html`, y `/sw.js` sin
caché larga.

### 1.1 Capturar y revisar tu pantalla (obligatorio antes de darla por buena)

Playwright está preinstalado (no lo instales). Guion mínimo, que además falla si hay errores de consola o desborde horizontal:

```js
// node captura.mjs '#/tienda'
import { chromium } from 'playwright';            // si no resuelve: '/opt/node22/lib/node_modules/playwright/index.mjs'
const ruta = process.argv[2] ?? '#/dev/kit';
const browser = await chromium.launch();
for (const [w, h] of [[1366, 768], [1920, 1080], [820, 1180], [390, 844]]) {
  const page = await (await browser.newContext({ viewport: { width: w, height: h } })).newPage();
  const errores = [];
  page.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
  page.on('pageerror', (e) => errores.push(e.message));
  await page.addInitScript(() => localStorage.setItem('tg:dev:mock-me', '{}'));     // con sesión simulada (quítalo para ver la portada)
  await page.goto(`http://localhost:4201/?sw=off${ruta}`);
  await page.waitForTimeout(1500);
  const desborde = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  await page.screenshot({ path: `captura-${w}.png` });
  console.log(w, desborde ? 'DESBORDE HORIZONTAL' : 'ok', errores.length ? errores : '(consola limpia)');
}
await browser.close();
```

Abre las capturas y míralas con ojo crítico en los 4 tamaños: 1366×768 (portátil escolar: **lo importante cabe sin
desplazarse**), 1920×1080, 820×1180 (tablet) y 390×844 (móvil). Compáralas con las dos maquetas: si tu pantalla parece
«una web» al lado de ellas, aún no está.

## 2. Mapa de archivos

```
public/
  index.html               armazón: #bg-canvas, #app (#chrome-top, main#view, #chrome-nav), #overlay-root,
                           #toast-root, #fx-canvas, #fx-layer, #boot (telón de arranque), <noscript>
  manifest.webmanifest · sw.js · icons/ (icon.svg, logo.svg, PNG 192/512, maskable, apple-touch-icon)
  fonts/                   Fredoka y Nunito variables (latin + latin-ext)
  css/  tokens.css         variables, @font-face, modos dislexia / alto contraste / texto grande
        base.css           reset, tipografía, utilidades (.row, .col, .grid, .t-*, .sr-only...)
        layout.css         armazón, .view, barra superior, navegación, cabecera de pantalla, pantallas de respaldo
        components.css     botones, paneles, modales, avisos, pestañas, campos, carga, vacío...
        game.css           progreso, monedas, temporizadores, respuestas, racha, vidas, estrellas, podio, recompensas
        hub.css            escenario, tarjetas de modo, misiones, recompensa diaria, HUD de partida, veredicto
        picture.css        preguntas con imagen: hueco de la imagen, miniaturas, visor, tarjeta y respuestas (docs/IMAGENES.md)
        maps.css           tocar el mapa: el marco, las zonas, sus marcas y las miniaturas (docs/MAPAS.md)
        hands.css          poner el reloj y pagar: esfera, agujas, cifras, monedero, bandeja, miniaturas y su reparto en cada pantalla (docs/HACER.md)
        listen.css         botón de oír un sonido en listas, informes y editor (docs/SONIDO.md)
        soundbox.css       botón grande de escuchar en la tarjeta de la pregunta
        question-report.css «Avisar»: el botón de avisar de una pregunta y su recuadro (docs/AVISOS.md)
        animations.css     @keyframes tg-*, clases .anim-*, capas de efectos, reglas de «reducir movimiento»
        kit.css            SOLO para #/dev/kit (lo carga y lo quita esa vista)
        views/             CSS PROPIO DE CADA PANTALLA: views/<vista>.css, cargado con useCss() (§3.5)
  js/   app.js             arranque
        core/              dom, store, theme, settings, keys, tts, api, ws, router, routes, session, control, games (los juegos que hay), art, fallback
                           listen (oír un sonido), sounds-wanted, launch,
                           maps (baja y guarda los mapas que se tocan)
        ui/                componentes (index.js los reexporta todos) + chrome.js
        audio/             engine, sfx, music
        fx/                starfield, particles, screen (index.js los reexporta)
        views/             UNA PANTALLA POR ARCHIVO · dev-kit.js, dev-maqueta-inicio.js, dev-maqueta-partida.js (referencias)
                           y sus piezas en subcarpetas (partida/, resultados/, escalera/ = la Escalera estelar, §10.2…)
        art/               arte SVG por código (§9) + art.css
  dev/                     galería de arte (art.html, art.js, art.css) y muestras sin servidor: guías, tablero, crucigramas, poner el reloj y pagar (hacer.html) y torneo (torneo.html, lo de quien juega; torneo-pizarra.html, la pizarra: con ?n=25, un torneo entero, y con &galaxia=on, la Copa Galaxia)
tools/dev-static.mjs       servidor estático de desarrollo (el único)
tools/gen-art-icons.mjs    regenera public/icons/* desde el arte (con dev-static en marcha)
```

Imports: usa rutas absolutas (`/js/ui/index.js`, `/shared/constants.js`) o relativas; ambas valen.

## 3. Cómo hacer una pantalla

### 3.1 Crea `public/js/views/<archivo>.js`

La tabla de rutas ya existe (`core/routes.js`, §4.9) y apunta a un archivo por pantalla. **Basta con crear el
archivo**; mientras no exista, la app muestra «en construcción» y sigue funcionando.

```js
// public/js/views/tienda.js   →  #/tienda
import { h } from '/js/core/dom.js';
import { ScreenHeader, Panel, Button, Price, toast, confirmDialog, showRewards, SkeletonRows } from '/js/ui/index.js';
import { avatarEl } from '/js/art/index.js';

export default async function view(ctx) {
  const lista = h('div.grid.grid--auto', SkeletonRows({ rows: 4 }));
  const el = h('section',                       // el router le añade la clase .view
    ScreenHeader({ title: 'Tienda', icon: 'tienda', back: '/inicio' }),
    lista);

  ctx.api.get('/shop', { signal: ctx.signal })   // signal: se cancela sola al salir de la pantalla
    .then((shop) => pintar(shop))
    .catch((e) => { if (e.name !== 'AbortError') toast.error(ctx.api.messageOf(e)); });

  async function comprar(item, boton) {
    if (!await confirmDialog({ title: `¿Comprar ${item.name}?`, confirmLabel: 'Comprar' })) return;
    const antes = { xp: ctx.session.me.xp, coins: ctx.session.me.coins, gems: ctx.session.me.gems };
    const res = await ctx.api.post('/shop/buy', { kind: item.kind, id: item.id });
    ctx.sfx.play('buy');
    await showRewards(res.rewards, { before: antes, render: { item: ({ id }) => avatarEl(id, { size: 140 }) } });
    await ctx.session.refresh();                 // store.me al día → la barra superior se actualiza sola
  }
  function pintar(shop) { /* ... lista.replaceChildren(...) ... */ }

  ctx.keys({ Escape: () => ctx.back('/inicio') });
  return { el, onShow() { /* foco, tts... (las animaciones de entrada, NO: ver §10.4) */ }, destroy() { /* limpieza extra */ } };
}
```

### 3.2 Contrato exacto de una vista

- El módulo exporta **por defecto** una función `view(ctx)` (puede ser `async`). También se acepta `export function view`.
- Devuelve **un `Node`** o **`{ el: Node, destroy?(), onShow?() }`**.
  - `onShow()` se llama cuando termina la transición de entrada: foco, voz, abrir un diálogo. **Nunca** animaciones de entrada
    (la pantalla ya se ve y se vería dos veces); esas se lanzan al construir la vista, ver §10.4.
  - Al salir, en este orden: se aborta `ctx.signal` → se ejecutan los `ctx.onCleanup` (y se quitan los
    `ctx.on`, `ctx.keys`, `ctx.timeout`, `ctx.interval`) → `destroy()` → el nodo sale del DOM.
- El router añade al nodo raíz la clase `.view` (columna centrada con márgenes) y `data-route="<nombre>"`.
  Modificadores que puedes poner tú: `.view--narrow` (34rem, formularios), `.view--medium` (52rem),
  `.view--wide` (92rem), `.view--full` (sin márgenes ni ancho máximo: partida, modo clase),
  `.view--center` (centrado vertical).
- Si la vista lanza un error se muestra una pantalla de error amable (con «Reintentar»), nunca una pantalla en blanco.
- Mientras carga un módulo lento aparece una barra fina arriba (`#view.is-loading`). Para cargas de datos usa
  `Skeleton`/`SkeletonRows`/`LoadingScreen({ inline: true })` dentro de la vista y **devuelve el nodo enseguida**
  (no esperes a la red antes de devolverlo).

### 3.3 El objeto `ctx`

| Campo | Qué es |
|---|---|
| `params` | parámetros de ruta ya decodificados: `#/planeta/:id` → `{ id: 'mates' }` |
| `query` | lo que va tras `?` en el hash: `#/entrar?volver=/tienda` → `{ volver: '/tienda' }` |
| `path` | ruta actual (`'/planeta/mates'`) |
| `route` | `{ name, pattern, auth, title, chrome, nav, music, transition, ... }` (lo registrado) |
| `direction` | `'forward'` \| `'back'` \| `'replace'` |
| `navigate(to, opts)` | `navigate('/tienda')`, `navigate('/planeta/:id', { params: { id } })`. `opts: { replace, transition: 'pop'\|'fade'\|'slide'\|'hyperspace'\|'none', params, query, force }`. Devuelve `Promise<boolean>` (false si una guarda de salida lo impidió) |
| `leaving` | `true` si ya se está abriendo otra pantalla. Antes de que una pantalla se vaya **sola** a otra parte (le han cerrado la sala, por ejemplo) hay que mirarlo: si no, puede adelantarse a lo que el jugador acaba de pedir. Desde fuera, `router.coming` |
| `back(fallback = '/')` | vuelve atrás; si la app se abrió directamente aquí, va a `fallback` |
| `signal` | `AbortSignal` que se aborta al salir. Pásalo a `api.get(..., { signal })`, `wait(ms, signal)`, `animate(el, kf, { signal })` |
| `onCleanup(fn)` | registra limpieza |
| `on(target, tipo, fn, opts)` | `addEventListener` que se quita solo |
| `keys(mapa, opts)` | atajos de teclado que mueren con la vista (§4.5) |
| `timeout(fn, ms)` / `interval(fn, ms)` | temporizadores que se cancelan solos |
| `setTitle(texto)` | título del documento («texto · MultiGalaxia») |
| `setLeaveGuard(fn)` | `fn({ to })` → `true`/`false` (o promesa). `false` = no salir (p. ej. partida en curso: pregunta con `confirmDialog`) |
| `store`, `api`, `ws` | singletons del núcleo (§4) |
| `session`, `settings`, `prefs` | sesión, ajustes y preferencias locales |
| `sfx`, `music`, `tts` | sonido y voz |
| `particles`, `fx` | `fx = { shake, flash, floatText, hyperspace, particles, starfield }` |
| `chrome` | barra superior y navegación del centro del juego (§6.14) |

### 3.4 Qué hace la app sola (no lo repitas en tu vista)

- **Guardas**: ruta `auth: 'user'` sin sesión → redirige a `/` con `?volver=<ruta>`; `auth: 'guest'` con sesión → `/inicio`.
  Tras entrar/registrarse llama a `ctx.session.setMe(res.user)` y navega a `ctx.query.volver ?? '/inicio'`.
- **Cromo**: en rutas `chrome: 'hub'` aparecen la barra superior (avatar, nivel, monedas, gemas) y la navegación
  (inferior en móvil/tablet, raíl lateral en escritorio ≥ 1024 px), atadas a `store.me`.
- **Música**: según `route.music` (`'menu'` por defecto, `'juego'`, `'jefe'`; `false` = la vista decide con `ctx.music.play`).
- **Al cambiar de pantalla**: se cierran los modales, se calla la voz (`tts.cancel()`), el título se anuncia a lectores de
  pantalla y el scroll va arriba. El foco pasa al elemento de tu vista marcado con `data-autofocus` (o, si no hay, a `<main>`).
  Al **volver atrás** se restauran el scroll y el foco en el elemento que lo tenía (si tiene `id` o `data-focus-key="..."`).
- **401 `unauthorized`** en cualquier petición → se cierra la sesión local, aviso y vuelta a la portada.
- **Sin conexión** → banda «Sin conexión. Reintentando…» y aviso al recuperarla. **429** → aviso «vas muy deprisa».
- **Tema**: se aplica el de `me.equipped.theme`. **Ajustes** de la cuenta (`me.settings`) se mezclan con los locales.

### 3.5 Registrar una ruta nueva y CSS propio de la pantalla

- **Ruta**: casi todas están ya en `ROUTES` (`public/js/core/routes.js`, tabla en §4.9). Para añadir una, una línea:
  `['/mi-ruta/:id', 'mi-vista', { title: 'Mi pantalla', chrome: 'hub', nav: 'inicio' }]` → carga `js/views/mi-vista.js`.
  Opciones: `auth: 'user'` (por defecto) | `'guest'` | `'any'`; `chrome: 'hub'` (barra superior + navegación) | `'none'`;
  `nav` (id de `NAV_ITEMS` que se marca activo); `music: 'menu'|'juego'|'jefe'|false`; `transition`; `title`.
- **CSS de la pantalla**: el aspecto de las piezas ya está en `css/*.css`; tu pantalla solo necesita **colocarlas**
  (rejillas, tamaños, posiciones). Ponlo en `public/css/views/<vista>.css`, con todas las clases prefijadas por la vista
  (`.tienda-grid`, `.tienda-item`...), y cárgalo al principio:

  ```js
  import { h, useCss } from '/js/core/dom.js';
  export default async function view(ctx) {
    await useCss('/css/views/tienda.css');        // una sola vez; las siguientes llamadas no hacen nada
    ...
  }
  ```
  Ejemplo completo: `css/views/dev-maquetas.css`. Nunca toques `tokens.css`/`components.css` para un caso de tu pantalla;
  si falta una variante de un componente, añádela al componente (y a esta guía).

---

## 4. Núcleo (`public/js/core/`)

### 4.1 `dom.js`

```js
import { h, s, frag, mount, clear, append, on, uid, cx, toNode, focusables, centerOf, useCss,
         animate, fx, EASE, reducedMotion, nextFrame, wait, countUp,
         fmtNumber, fmtSigned, fmtCompact, fmtTime, fmtDuration, fmtOrdinal, fmtPercent, plural,
         clamp, lerp, rand, pick } from '/js/core/dom.js';
```

| Función | Uso |
|---|---|
| `h(tag, props?, ...children)` | Crea HTML. `tag` admite clases e id: `h('div.panel.panel--glass#caja')`. `props`: `class` (cadena, array u objeto `{ activo: bool }`), `dataset: {}`, `style: { '--x': 1, color: 'red' }`, `aria: { label, hidden, live... }`, `'on:click': fn` (cualquier evento), `ref: (el) => ...`, `attrs: {}`, y cualquier atributo/propiedad (`type`, `href`, `hidden`, `disabled`, `tabindex`...). Los hijos pueden ser nodos, cadenas, números o arrays; `null`/`false` se ignoran. **Las cadenas son siempre texto** (nunca HTML). `h('p', 'hola')` vale sin props |
| `s(tag, props?, ...children)` | Igual, en el espacio de nombres SVG |
| `frag(...children)` | `DocumentFragment` |
| `mount(parent, ...nodes)` | sustituye el contenido de `parent`; devuelve `parent` |
| `clear(el)` · `append(parent, ...nodes)` | vaciar · añadir |
| `on(target, type, fn, opts)` | `addEventListener`; devuelve la función que lo quita |
| `uid(prefix = 'tg')` | id único para `aria-labelledby`, `for`... |
| `cx(...partes)` | une clases: `cx('a', cond && 'b', { c: true })` |
| `animate(el, keyframes, opts)` | WAAPI que **respeta «reducir movimiento»** (salta al estado final). `opts: { duration, delay, easing, fill = 'both', iterations, signal }`; `easing` = nombre de `EASE` (`'out'`, `'in'`, `'inOut'`, `'back'`, `'spring'`, `'bounce'`, `'elastic'`) o CSS. Devuelve `Animation` con `.finished` que nunca rechaza |
| `fx.popIn(el, o)`, `fx.popOut`, `fx.fadeIn`, `fx.fadeOut`, `fx.slideUp`, `fx.bump` («boing»), `fx.wiggle` («no»), `fx.stagger(els, { step = 55, delay })` | atajos; devuelven promesa |
| `reducedMotion()` | `true` si `<html>` tiene `.reduce-motion` |
| `nextFrame()` · `wait(ms, signal?)` | promesas; `wait` rechaza con `AbortError` si se aborta |
| `countUp(el, from, to, ms = 800, { format = fmtNumber, onTick(v) })` | anima un número dentro de `el`; promesa |
| `fmtNumber(1234)` → `'1.234'` · `fmtSigned(150)` → `'+150'` · `fmtCompact(12500)` → `'12,5 k'` | números |
| `fmtTime(75)` → `'1:15'` · `fmtDuration(65000)` → `'1 min 5 s'` · `fmtOrdinal(2)` → `'2.º'` · `fmtPercent(.756)` → `'76 %'` · `plural(1, 'moneda', 'monedas')` | tiempo y texto |
| `centerOf(elOPunto)` → `{ x, y }` · `focusables(contenedor)` · `toNode(x)` | utilidades |
| `useCss(href)` → promesa | carga una hoja de estilos una sola vez (CSS propio de una pantalla, §3.5) |

### 4.2 `store.js` — estado reactivo y preferencias

```js
import { store, prefs, createStore, PREF_DEFAULTS } from '/js/core/store.js';
store.get('me');  store.set('me', jugador);  store.patch('me', { coins: 320 });
store.update('me', (me) => ({ ...me, coins: me.coins + 5 }));
const off = store.subscribe('me', (valor, anterior, clave) => pintar(valor), { immediate: true });  // '*' = todas
```

Claves del núcleo: `me` (jugador o `null`), `meta` (resto de `GET /api/me`: `{ notices, newDay, day, week,
nextDayInMs, serverTime }`), `online` (boolean), `ws` (`'idle'|'connecting'|'open'|'reconnecting'|'closed'`),
`route` (`{ path, params, query, name }`). Puedes usar claves propias (p. ej. `store.set('partida', {...})` para
pasar datos de `/partida` a `/resultados`).

`prefs` (localStorage `tg:prefs:v1`, sincronizado entre pestañas): `prefs.get(clave?)`, `prefs.set(clave, valor)` o
`prefs.set({ ... })`, `prefs.subscribe((actual, anterior) => ...)`, `prefs.reset()`. Claves: `sfxVolume` (0..1),
`musicVolume` (0..1), `sfxOn`, `musicOn`, `voice`, `reduceMotion` (`'auto'|true|false`), `dyslexia`, `highContrast`,
`largeText`, `lastMode`, `lastDifficulty`, `lastPacks`.

### 4.3 `theme.js`

```js
import { applyTheme, currentTheme, mix, lighten, darken, rgba, inkOn, contrast, luminance, hexToRgb, rgbToHex } from '/js/core/theme.js';
applyTheme('aurora');                  // id de THEMES (shared/catalog.js)
applyTheme(findItem('theme', id));     // definición { id, name, colors: [fondo, medio, neb1, neb2, acento] }
applyTheme(['#0B1030', '#1B1F5E', '#6C4DF6', '#22D3EE', '#FFD166']);   // 5 colores sueltos
```

Cambia variables en `:root` (`--bg-deep`, `--bg-mid`, `--neb-1`, `--neb-2`, `--accent` y derivadas: `--accent-hi/lo/ink/glow`,
`--neb-*-hi/lo`, `--surface*`), actualiza `<meta name="theme-color">` y `data-theme`, y lanza `window` → `'tg:theme'`
(el fondo estelar se repinta). Para una **vista previa** en la tienda: `applyTheme(id)` y al salir
`applyTheme(ctx.session.me.equipped.theme)`.

### 4.4 `settings.js` — ajustes del jugador

```js
import { settings } from '/js/core/settings.js';
settings.get('musicVolume');  settings.all();
settings.set('dyslexia', true);  settings.set({ sfxVolume: .6, musicOn: false });  settings.toggle('highContrast');
const off = settings.subscribe((todos, cambiados) => ...);
settings.reducedMotion          // efectivo (ajuste o sistema)
settings.fromServer(me.settings);          // formato del servidor → local (lo hace session)
await ctx.session.saveSettings();          // local → PATCH /api/me/settings (usa settings.toServer())
```

Claves: `sfxVolume`, `musicVolume` (0..1), `sfxOn`, `musicOn`, `voice`, `reduceMotion` (`'auto'|true|false`), `dyslexia`,
`highContrast`, `largeText`. Se guardan en `prefs` y se aplican al instante como **clases en `<html>`**
(`.reduce-motion`, `.allow-motion`, `.dyslexia`, `.high-contrast`, `.large-text`) y como volúmenes del motor de audio.
Evento `window` → `'tg:settings'`. La pantalla de ajustes solo tiene que llamar a `settings.set(...)` y, con sesión,
a `session.saveSettings()` (acepta extras: `saveSettings({ difficulty: 2, lastMode: 'classic' })`).

Los de los emotes son solo de la cuenta, no de `settings`: `me.settings.emotes` (`'move'`, `'still'` u `'off'`: los de los demás) y `me.settings.emoteSounds`.
Se guardan con `saveSettings({ emotes: 'still' })`. Sin cuenta, como si fueran `'move'` y `true`.

### 4.5 `keys.js` — atajos de teclado

```js
ctx.keys({ '1': () => grid.press(0), Enter: siguiente, Escape: () => ctx.back(), 'mod+k': buscar });   // en una vista
import { keys } from '/js/core/keys.js';
const off = keys.bind({ ArrowLeft: anterior }, { allowInInputs: false, repeat: false });  off();
keys.label('mod+k');   // 'Ctrl K' / '⌘ K' para enseñarlo en pantalla
```

Nombres de `KeyboardEvent.key` sin distinguir mayúsculas (`'Enter'`, `'Escape'`, `'ArrowLeft'`, `' '` o `'Space'`, `'a'`, `'1'`);
modificadores `shift+`, `alt+`, `mod+` (Ctrl o ⌘). No saltan al escribir en un campo (salvo `Escape`) ni bajo un modal
abierto (los modales abren su propia capa con `keys.pushLayer()`). Si el manejador devuelve `false` no se hace `preventDefault`.
Los de `ctx.keys()` que pone una pantalla **mientras se abre** van a la capa de abajo (`{ base: true }`): si la anterior tenía una
ventana abierta (el día nuevo en `#/juegos`), esa ventana se cierra al llegar y no se los lleva. Una pieza que los pone con `keys.bind()` al montarse
(la mesa de cartas, la de ajedrez) pasa ella misma `{ base: true }`.
`AnswerGrid` (1-4) y `TrueFalse` (V/F) ya traen sus teclas: no las registres otra vez.

### 4.6 `tts.js` — lectura en voz alta

```js
ctx.tts.speak('¿Cuántas patas tiene una araña?');        // solo si el ajuste «voz» está activo
ctx.tts.speak(texto, { force: true });                    // botón 🔊: habla aunque el ajuste esté apagado
ctx.tts.speakQuestion(pregunta, ['Seis', 'Ocho', 'Diez', 'Cuatro']);   // enunciado + «Uno: Seis. Dos: Ocho. ...»
ctx.tts.speakQuestion(pregunta, opciones, { pictures: true });         // respuestas con imagen: enunciado + «Mira las imágenes»
ctx.tts.cancel();   tts.supported;  tts.enabled;  tts.speaking;  tts.hasSpanishVoice;
const off = tts.onChange((hablando) => ...);
```

Voz es-ES si existe (si no, la predeterminada con `lang = 'es-ES'`), velocidad 0,92. `speak(text, { force, interrupt = true,
rate, pitch, onEnd })` devuelve `true` si empezó. El router llama a `cancel()` al cambiar de pantalla.
`speakQuestion` lee las opciones **con números** («Uno… Dos… Tres… Cuatro», no letras: las letras sueltas se leen mal y no
coinciden con las teclas 1-4) y, si las opciones son «Verdadero» y «Falso», dice solo «¿Verdadero o falso?», sin enumerarlas. En los deberes, con `{ shapes: true }`, nombra la forma del botón: «Triángulo: 306».

### 4.7 `api.js` — cliente REST

```js
import { api, ApiError } from '/js/core/api.js';
const packs = await api.get('/packs', { query: { owned: 1 }, signal: ctx.signal });
const res = await api.post('/shop/buy', { kind: 'avatar', id: 'robo' });
await api.patch('/me/grade', { grade: 4 });   await api.put(ruta, cuerpo);   await api.del(ruta);
try { ... } catch (e) {
  if (e.name === 'AbortError') return;                       // la vista se cerró
  if (api.is(e, 'not_enough_coins')) ...;                    // por código
  if (e.details?.field === 'username') campo.setError(e.message);
  else toast.error(api.messageOf(e));                        // mensaje siempre apto para un niño
}
```

- Rutas relativas a `/api`. JSON, `credentials: 'same-origin'`, `cache: 'no-store'`.
- `opts: { query, signal, timeout = 12000, retries (solo GET; 2 por defecto), headers, silent401 = false, silent429 = false }`
  (`silent429: true` no lanza el aviso global «vas muy deprisa» cuando la vista ya explica la espera, p. ej. la contraseña de adultos bloqueada).
- `ApiError { status, code, message, details, path, isNetwork, retryAfter }`. `code` es el del servidor
  (`docs/API.md §0.1`) o, sin respuesta, `'network'` / `'timeout'` (`isNetwork === true` → ofrece «Reintentar»).
  `details` es el `details` del servidor (`{ field }`, `{ retryAfterSeconds }`) o `null`.
- **Reintentos**: solo `GET` y solo ante fallo de red/tiempo (espera creciente). `POST/PUT/PATCH/DELETE` jamás se repiten.
- Eventos `window`: `'tg:unauthorized'` (401 con `code: 'unauthorized'`; un 401 de `invalid_credentials` no lo dispara),
  `'tg:offline'` / `'tg:online'` (también `store.online`), `'tg:rate-limited'` (`detail.retryAfter`).
- **Sin conexión**: tras un fallo de red, `api` sondea el servidor con `GET /healthz` (que no pasa por la caché del service
  worker) con espera creciente (2 s → 15 s) hasta que contesta, y entonces emite `'tg:online'`. `api.probe()` → `Promise<boolean>`
  fuerza una comprobación ya (la app la lanza, por ejemplo, cuando el WebSocket vuelve a abrirse).

### 4.8 `ws.js` — WebSocket

```js
import { ws, createSocket } from '/js/core/ws.js';     // `ws` = socket compartido contra /ws (también ctx.ws)
ws.connect();                         // jugador con sesión (cookie). Idempotente
ws.connectAsGuest();                  // invitado del modo clase: /ws?guest=1; recuerda el token y reconecta como el mismo
ws.connectAsUser();                   // vuelve a la identidad de la cuenta si antes fue invitado
const off = ws.on('room', (msg) => pintar(msg));       // msg = objeto completo { t: 'room', ... }; '*' = todos
ctx.onCleanup(off);
ws.send('answer', { i: 2 });          // envía { t: 'answer', i: 2 }; si no hay conexión se encola y sale al reconectar
ws.send('emote', { e: 'gg' }, { queue: false });        // sin cola (se pierde si no hay conexión)
const msg = await ws.once('joined', 5000);              // promesa con tiempo límite
ws.onStatus((estado, anterior, info) => ..., { immediate: true });   // 'idle'|'connecting'|'open'|'reconnecting'|'closed'
ws.hello                              // último saludo: { user, guest: { id, token } | null, connId, serverTime }
ws.serverNow();  ws.toLocal(serverMs);  ws.msUntil(deadlineDelServidor);  ws.clockOffset;  ws.rtt;
ws.reconnect();                       // p. ej. tras iniciar sesión
ws.close();                           // cierre limpio (no reconecta)
```

- Agnóstico del protocolo: mensajes JSON `{ t: tipo, ...datos }`. Los errores del servidor llegan como
  `ws.on('error', ({ code, message, re, rid }) => ...)`.
- Reconexión con espera creciente (0,5 → 15 s, con azar), al volver a la pestaña y al recuperar la red. Cola de salida
  de hasta 50 mensajes / 15 s. Cierres 1008, 4001, 4002, 4003, 4401, 4403 se consideran definitivos (`'closed'`, no insiste).
- **Con prisa**: si `ws.hurry()` devuelve `true` (lo pone `online/room-client.js`: hay sala o cola), entre intentos pasan 2 s como mucho y el
  que en 8 s ni abre ni falla se deja; así durante 15 min. Sin partida a medias, la espera de siempre.
- `ws.restarting`: `true` desde que el servidor avisa de que se reinicia (`restartType`, `server_restarting`) o cierra con 1001 hasta que se vuelve
  a abrir (entonces `info.restarted` es `true` y el reloj se mide de nuevo). Cuando solo se ha caído la red es `false`.
- **Reloj**: `ping`/`pong` cada 20 s (`{t:'ping',c}` → `{t:'pong',c,now}`) corrige el desfase con la mitad del viaje;
  además cualquier mensaje con `now`/`serverTime`/`ts` numérico da una primera estimación. Para temporizadores:
  `ring.start(ms, { endsAt: ws.toLocal(deadline) })`.
- `store.ws` refleja el estado (para un indicador de conexión).
- La dirección lleva `formats=1&sounds=0|1` (`soundsWanted()` de `core/sounds-wanted.js`). Al encender «Preguntas con sonido», `online/global.js` reconecta, salvo en plena partida.
- `createSocket({ url, path, query, typeKey, timeKeys, pingType, pongType, pingIntervalMs, queueMax, queueMaxAgeMs, storeKey, restartType, onRetry })`
  crea otro socket independiente con la misma API.

### 4.9 `router.js` y `routes.js`

```js
import { router } from '/js/core/router.js';
router.navigate('/planeta/:id', { params: { id: 'mates' }, transition: 'hyperspace' });
router.back('/inicio');   router.reload();   router.href('/sala/:code', { params: { code } });   // '#/sala/AB2CD'
router.current            // { path, params, query, name, pattern, route, direction, notFound }
const off = router.onChange((info) => ...);
router.register('/mi-ruta/:id', () => import('/js/views/mi.js'), { name: 'mi', auth: 'user', title: 'Mi pantalla', chrome: 'hub', nav: 'inicio' });
router.setTransition('mia', async ({ outEl, inEl, swap, direction }) => { /* ... */ swap(); /* exactamente una vez */ });
router.preload('/crucigramas/jugar/x');   // baja ya su módulo, sin abrirla: solo lo que casi seguro viene después. Promesa<boolean>; los fallos se callan
```

Patrones: `/a/:id`, `/a/:id?` (opcional), `/a/*` (resto en `params.rest`). Enlaces normales `<a href="#/tienda">` funcionan.
Transiciones incluidas: `'pop'` (por defecto), `'fade'`, `'slide'` (respeta la dirección), `'hyperspace'`, `'none'`.

`router.configure({ ... })` (lo llama `app.js`): además de `isAuthed`, `guestHome`, `userHome`, `notFound`, `placeholder`,
`errorView` y `extendCtx`, admite:

- `resolveAuth()` → promesa: se espera antes de aplicar las guardas de sesión (la app reintenta ahí `GET /api/me` si aún no sabe
  si hay sesión).
- `authUnknown()` → `true` si no se sabe si hay sesión porque el servidor no contesta (`session.unknown`). Una ruta que no es
  `auth: 'any'` no manda entonces a la portada: pinta `errorView` de «Sin conexión», que reintenta solo al volver la red. Con `'any'` hace lo
  mismo si la ruta lleva `known: true` (las de salas: sin saber si hay sesión, un alumno con cuenta entraría como invitado).
- `isDev()` → `true` en desarrollo. Las rutas registradas con `dev: true` (`/dev/kit` y las maquetas) **solo existen en
  desarrollo**; en producción dan 404.

Otras reglas del router:

- `registerRoutes` pone `opts.module` (la URL del archivo de la vista). Si el `import()` de una vista falla, el router pregunta
  por ese archivo con `HEAD`: un 404 de verdad es «vista inexistente» (`placeholder`); cualquier otro fallo es «sin conexión»
  (`errorView` con reintento automático), nunca una pantalla en blanco.
- **Gana siempre la última navegación**: si se pide A → B → A deprisa, se pinta A aunque B tarde más en cargar.
- Con una guarda de salida (`ctx.setLeaveGuard`), la dirección **no cambia** mientras se pregunta; si la guarda dice que no, se
  queda la de la pantalla actual. La entrada que ha añadido un enlace también se deshace: la pantalla no queda dos veces en el historial.
- `history.state.k` es el **lugar** de cada entrada en el historial: tras un «atrás», la siguiente pantalla ocupa el de la que se pierde.
  Si no, al deshacer un «atrás» (la guarda ha dicho que no) se contarían pasos de más y la dirección se quedaría en otra pantalla.
  `history.state.from` es la ruta desde la que se abrió, y sigue ahí al recargar. Quien cambie la dirección a mano, que conserve los dos:
  `history.replaceState(history.state, '', …)`.
- **Direcciones sin «#»**: el servidor sirve `index.html` en cualquier ruta sin extensión, y `app.js` convierte al arrancar
  una dirección sin «#» en la misma con «#» (`/unirse/CÓDIGO` → `#/unirse/CÓDIGO`, `/unirse` → `#/unirse`). Así en el aula
  la pizarra del modo clase proyecta `dominio/unirse` y el QR lleva a `dominio/unirse/CÓDIGO`.

**Tabla de rutas** (`core/routes.js`; `[patrón, archivo de vista, opciones]`). Por defecto `auth: 'user'`, `chrome: 'none'`,
`music: 'menu'`.

| Ruta | Vista (`js/views/…`) | Notas |
|---|---|---|
| `/` | `portada.js` | solo invitados |
| `/registro`, `/entrar`, `/recuperar` | `registro.js`, `entrar.js`, `recuperar.js` | solo invitados. El asistente de `/registro` tiene 6 pasos: **¿Quién?** («Alumno o alumna» / «Profe: es una cuenta de profe»; con «Profe» aparece el campo «Contraseña de adultos del juego» y se envía `teacher: true` + `adultPassword` en `POST /api/auth/register`; si `GET /api/auth/register-options` dice `teacher.available: false`, se explica que falta configurarla y solo se puede seguir como alumno), Apodo, Contraseña, Curso (para profes, «¿Con qué curso trabajas?»), Avatar y Código. Los errores con `details.field` `adultPassword`/`teacher` (o `adult_password_locked`) vuelven al primer paso. La contraseña de adultos nunca se guarda en el borrador (sessionStorage) |
| `/unirse`, `/unirse/:code` | `unirse.js` | cualquiera |
| `/juegos` | `juegos.js` | pantalla completa, sin menú: «¿A qué jugamos hoy?» (§4.10 quinquies) |
| `/crucigramas/…` | `cruci-*.js` | el otro juego: docs/CRUCIGRAMAS.md §6.9; gigantes y nivel experto, §13.11. `/crucigramas/mapas/:map?nivel=experto` abre ese mapa en experto (si aún no lo tiene abierto, sale el normal). Los ocho últimos mapas tienen de fondo una imagen de `/img/crucigramas/`, que solo se pide al entrar en ellos (docs/CRUCIGRAMAS.md, «Arte») |
| `/clasicos/…` | `clasicos*.js` | los juegos de mesa: docs/CLASICOS.md §2.2. `/clasicos` (menú), `/clasicos/mias`, `/clasicos/:juego/crear`, `/clasicos/:juego/rapida` y `/clasicos/mesa/:code` (espera, mesa y final; `?mirar=1`, sin sentarse) |
| `/torres`, `/torres/batalla` | `royale.js` | Operation Royale, entero, en un marco: docs/ROYALE.md §3 |
| `/birds` | `birds.js` | Multiplica Birds, en su marco: docs/BIRDS.md §3. Baja `/birds/` solo al entrar |
| `/inicio` | `inicio.js` | hub, el del Trivial |
| `/jugar`, `/jugar/:mode` | `modos.js`, `preparar.js` | hub. «Mis paquetes» solo sale a los profes; un alumno con paquetes de antes tiene un enlace al pie. En `preparar.js`, el apartado «De tu profe» (`teacherPacks` de `GET /api/packs`) va junto a los planetas y se elige igual; `?paquete=custom:<id>` lo trae ya elegido (desde la tienda) |
| `/aventura`, `/planeta/:id` | `aventura.js`, `planeta.js` | hub; planeta entra con hiperespacio |
| `/online`, `/clasificaciones`, `/amigos` | `online.js`, `clasificaciones.js`, `amigos.js` | hub. En `/online` la tarjeta **Modo clase** depende de la cuenta de profe (`GET /api/online` → `isTeacher`): sin ella sale **apagada y sin candado** (clase `.online-mode--profe-off`, «Para profes: se activa en la Zona de adultos»; no debe parecer un premio) y lleva a `/clase`, que lo explica. «¿Te han dado un código?» es para todos |
| `/tienda`, `/cofres` | `tienda.js`, `cofres.js` | hub. `/tienda?juego=birds` abre lo de Multiplica Birds (docs/BIRDS.md §6). `/tienda?seccion=profe` abre «De tu profe»: los paquetes de `teacherPacks` (`GET /api/shop`). Un alumno no ve la sección si no hay ninguno; un profe ve cómo la ven sus alumnos, sin comprar. Se compran con la misma ventana y celebración que lo demás, y los gratis, sin preguntar. Se pone al día sola (`onPacksChanged`): si el precio cambia con la ventana abierta, se avisa y no se cobra el nuevo sin verlo |
| `/guias` | `guias.js` | hub, dentro del Perfil: elegir quién acompaña (docs/GUIAS.md §6) |
| `/coleccion`, `/logros`, `/perfil`, `/perfil/:username`, `/estadisticas` | `coleccion.js`, `logros.js`, `perfil.js`, `estadisticas.js` | hub. `/coleccion?juego=birds` o `torres` abre lo de ese juego. `/coleccion?tipo=emotes` abre «Mis emotes» y `&articulo=<id>` la ficha de uno (docs/EMOTES.md §6): la pestaña está en `coleccion/emotes.js`, la rueda para colocarlos en `coleccion/rueda.js`, de qué juego sale cada uno en `coleccion/origen.js` y su dibujo, con el emoji si no llega, en `coleccion/dibujo.js` |
| `/niveles` | `niveles.js` | hub (marca «Perfil»). El Camino de niveles (§10.5). `?nivel=15` se coloca en ese nivel y abre su premio; `?volver=/tienda` es la ruta a la que vuelve su botón de atrás |
| `/ruleta`, `/recompensa-diaria`, `/misiones` | `ruleta.js`, `recompensa-diaria.js`, `misiones.js` | hub |
| `/paquetes`, `/paquetes/:id` | `paquetes.js`, `paquete-editor.js` | hub / pantalla completa. Solo los profes crean y editan (`canEdit` de `GET /api/custom-packs`). Cada tarjeta lleva «En la tienda» (`StoreStrip` de `paquetes/tienda.js`: interruptor, precio, cuántos lo tienen o qué falta) y `openStoreDialog` para el precio. Borrar uno vendido avisa de cuántos recuperan sus monedas. Un alumno ve los suyos de antes en solo lectura: preguntas, descargar y borrar. **Imágenes** (docs/IMAGENES.md §5 y §8, css `paquete-imagen.css`): `openImagePicker` de `paquetes/selector.js` elige un dibujo (`paquetes/biblioteca.js`: carga y buscador) o una foto (`paquetes/foto.js`: la endereza, la reduce a 1000 px y 150 KB y la sube). **Sonidos** (docs/SONIDO.md §5, css `paquete-sonido.css`): `openSoundPicker` de `paquetes/sonidos.js` graba la voz, abre un archivo o elige un sonido del juego; `paquetes/sonido.js` tiene lo que no se ve (micrófono, recorte, volumen y conversión a WAV) y `paquetes/onda.js` dibuja la onda. **Los ocho tipos de pregunta**: en §6.9, «El editor de preguntas» `/paquetes/12?pregunta=345` abre esa pregunta: así se llega desde un aviso |
| `/repaso`, `/reto-diario` | `repaso.js`, `reto-diario.js` | hub |
| `/partida` | `partida.js` | pantalla completa, `music: false`, hiperespacio. Si la partida es una Escalera estelar, la juega `escalera/juego.js` (§10.2) |
| `/resultados` | `resultados.js` | `music: false` |
| `/online/cola` | `cola.js` | música `'juego'`. Batalla rápida **solo entre personas, sin bots** (decisión del dueño): radar con huecos que se encienden según `queue.waiting`, cronómetro de espera (`queue.since`) y «Cancelar». Buscando solo (`startsAt: null`) dice que solo estás tú y ofrece «Mientras tanto puedes invitar a un amigo a una sala privada» con el botón **Crear sala privada** (`rc.createRoom('private')` → `/sala/:code`; el servidor la saca de la cola). Con 2 o más: «¡Sois N buscando batalla!» y barra con cuenta atrás hasta `queue.startsAt`. No hay aviso de robots ni marcas de bot en la sala. Si el juego se actualiza, lo dice y sigue buscando sin perder el turno (§4.10 ter) |
| `/sala/:code` | `sala.js` | cualquiera, `music: false`. Si el juego se actualiza, nadie sale de la pantalla (§4.10 ter) |
| `/torneo`, `/torneo/:code` | `torneo.js`, `torneo-sala.js` | crear un torneo con amigos · la sala de quien juega, de clase o con amigos, `music: false`; sus piezas, en `torneo-sala/` (docs/TORNEO.md §12.2; la Copa Galaxia, `torneo-sala/galaxia.js`, §24) |
| `/clase/torneo/:code` | `torneo-pizarra.js` | la pizarra de un torneo de clase. Es solo la puerta: la pantalla es `clase/torneo-pizarra.js` y sus piezas, `clase/torneo/` (docs/TORNEO.md §12.3; la Copa Galaxia, `clase/torneo/galaxia.js`, §24) |
| `/clase`, `/clase/:code` | `clase.js` | `/clase/:code` cualquiera. `/clase` (panel, `clase/panel.js`) es **solo para cuentas de profe** (`me.isTeacher`, decisión del dueño): sin ella pinta `TeacherGate` (explicación amable, «Ir a la Zona de adultos», «Tengo un código», «Volver» y, si la cuenta tuvo clases, sus informes). Con ella, «Planetas del juego» lista los 22 (`GET /api/online` → `classPacks`, sin candados, con buscador y «Elegir todos»). Si el servidor contesta `teacher_required`, el panel cambia a la explicación. La flecha de volver lleva texto («Volver», `ScreenHeader({ backText })`) porque esta pantalla no tiene menú lateral |
| `/mis-clases`, `/mis-clases/unirse/:code?`, `/mis-clases/:id`, `/mis-clases/:id/deberes/nuevo`, `/mis-clases/:id/deberes/:hid` | `mis-clases.js` | reparte según `me.isTeacher`: pantallas del profe en `mis-clases/profe-*.js` (css `mis-clases-profe.css`, prefijo `.mcp-`) y las del alumno en `mis-clases/alumno*.js` y `unirse.js` (css `mis-clases.css`). Parámetros y entradas: docs/CLASES.md §5. Monedas de premio (`profe-premios.js`): `openGiftDialog` («Dar monedas», en la clase y en la ficha) y `GiftHistory` («Últimos premios», en la pestaña Alumnos). La ficha enlaza con la contraseña nueva: `/adultos?seccion=cuentas&alumno=<apodo>` |
| `/mis-clases/:id/deberes/nuevo` · `/mis-clases/:id/deberes/n/:aid` · `/mis-clases/:id/alumno/:uid` | `mis-clases.js` | **los deberes nuevos, para el profe** (docs/DEBERES.md §13 y §14): mandar (`mis-clases/mandar.js` y `mandar/`), los resultados (`nuevos-resultados.js`) y la ficha con su informe para la familia (`nuevos-ficha.js`, `nuevos-informe.js`). Con `?ver=juego` la ficha es la de siempre (`profe-ficha.js`). Css: `mandar.css` y `deberes-profe.css` |
| `/deberes`, `/deberes/:id` | `deberes.js` | **los deberes, para quien los hace** (docs/DEBERES.md §15): la agenda, con los de antes y los nuevos, y el camino de paradas con su cofre; sus piezas, en `deberes/` (css `deberes.css`). Las paradas se juegan en `/partida` y en `/crucigramas/jugar/h-<parada>` |
| `/pizarra/deberes/:aid` | `pizarra-deberes.js` | «Repasamos juntos»: lo que se resiste, en grande y sin nombres, para la pizarra (docs/DEBERES.md §13.5) |
| `/pizarra/deberes/:aid/crucigrama` · `/pizarra/crucigrama/:cid?clase=` | `pizarra-crucigrama.js` | **un crucigrama para toda la clase** (docs/DEBERES.md §13.7): el tablero de `ui/cruci-board.js` en grande, corregido aquí mismo (`pizarra-crucigrama/juntos.js`, puro), sin guardar nada. Css: `pizarra-crucigrama.css` |
| `/mis-clases/:id/crucigrama` | `mis-clases/crucigrama-clase.js` | escribir «palabra · pista» y llevarlo a la pizarra. La lista de filas es `WordsEditor` (`mis-clases/mandar/palabras.js`), la misma que en la parada «Crucigrama» de mandar |
| `/panel` | `panel-profe.js` | **Panel del profe** (css `panel-profe.css`, prefijo `.pnl-`; contrato: docs/CONTROL.md): interruptores de planetas, modos, dificultades, preguntas con sonido y los dos de Deberes, apagados de salida (`GET`/`PATCH /api/teacher/control`; `control.plansOn()` y `control.globeOn()` en `core/control.js`) y de los paquetes que están o han estado en la tienda (`PATCH /api/teacher/store-packs/:id`). Cada toque se ve al momento y se guarda solo; varios seguidos se agrupan y, si falla, vuelve atrás con un aviso. Si otro profe cambia algo se pone al día sin rehacer la pantalla ni perder el foco. Sin cuenta de profe pinta la explicación, con «Ir a Inicio». Se entra desde Inicio, Mis clases y Ayuda |
| `/panel/preguntas` | `avisos-profe.js` | **Preguntas avisadas** (css `avisos-profe.css`, prefijo `.avp-`; docs/AVISOS.md §8), solo para profes: «Por mirar» y «Editadas y apagadas» (`?ver=editadas`). «Editar» abre `avisos-profe/editar.js` |
| `/tutorial`, `/adultos` | `tutorial.js`, `adultos.js` | `/adultos` › **Juego online** tiene el ajuste **«Cuenta de profe»** (`adultos/control.js`, `TeacherPanel`: interruptor + explicación; `PATCH /api/adults/teacher { enabled }` y comprobación en `me.isTeacher`) para convertir cuentas que ya existen. La entrada (`adultos/entrada.js`) mira `GET /api/adults/status`: con `configured: false` enseña «Falta configurar la contraseña de adultos en el servidor» con los pasos para quien lo gestiona (`ADULT_PASSWORD`; en Render, Environment → Add Environment Variable) y «Comprobar de nuevo»; si hay `lockedUntil`, una cuenta atrás que explica el motivo según `lockScope` (o `details.scope` del 429): esta cuenta, esta conexión o pausa general (en las dos últimas añade que con una cuenta de profe se entra sin esperar, porque a los profes solo les afecta la de su cuenta); si no, un campo de contraseña (`AdultPasswordField`, con el ojo) y «Entrar» → `POST /api/adults/unlock { password }`, con «te quedan N intentos» y «¿La has olvidado?» (enlace a `/ayuda?seccion=familias`). Al caducar la sesión, `passwordDialog` la vuelve a pedir sin cambiar de pantalla. **Cuenta** (`adultos/cuenta.js`): «Cambiar la contraseña de adultos» (actual + nueva dos veces, `POST /api/adults/adult-password`, avisa de que vale para todos y cierra las demás sesiones de adulto). **Cuentas** (`adultos/cuentas.js`, decisión del dueño): lista de todas las cuentas de alumno (`GET /api/adults/accounts`) con buscador (con espera; por usuario y, para un profe, también por nombre en clase), filtro por curso (`Segmented`), orden (`Segmented` + botón de sentido) y páginas de 25; casillas por fila y «todas las de esta página» (la selección se mantiene entre páginas; la propia cuenta sale con candado y sin casilla); «Borrar…» abre un diálogo con cuántas y cuáles y pide escribir BORRAR → `POST /api/adults/accounts/delete { userIds, confirm: 'BORRAR' }`. Filtro por clase para profes (`select.adultos-select`, con `GET /api/groups`). «Contraseña» en cada fila: puntos y «Ver» si la puso un adulto (`POST …/passwords/view`; se oculta a los 30 s, al cambiar de sección —`sec.leave()`—, al ocultar la pestaña y al caducar la sesión de adulto) o «La eligió el alumno». «Poner nueva» (`adultos/clave.js`): escribirla o «Proponer una» (`shared/passwords.js`: dos palabras y dos cifras) → `POST /api/adults/accounts/:id/password`. «Tarjetas de acceso» (`adultos/tarjetas.js`) con los marcados: explica a quién se le cambia, crea las que faltan y enseña la hoja para imprimir (`.adultos-print` en `<body>` mientras está abierta). **Copia de seguridad** (`adultos/copia.js`, solo con `me.isTeacher`; aparece y desaparece al cambiar «Cuenta de profe»): pide la contraseña de adultos en un diálogo, pregunta cada segundo cómo va y lanza la descarga normal del navegador (`<a download>`, sin pasar por un `Blob`); si no arranca sola en 4 s, sale «Guardar el archivo» (API §17.3). `?seccion=<id>` abre esa sección tras poner la contraseña de adultos; `&alumno=<apodo>` enseña además la contraseña de ese alumno (o abre la nueva) y `&clase=<id>` elige la clase. Ya no hay puerta, PIN ni `PinPad` en la zona |
| `/codigo-secreto` | `registro-codigo.js` | con sesión; enseña el código de recuperación recién creado (tras `/registro` o `/recuperar`; sin código pendiente va a `/inicio`) |
| `/ajustes`, `/ayuda`, `/privacidad` | `ajustes.js`, `ayuda.js`, `privacidad.js` | cualquiera |
| `/dev/kit` | `dev-kit.js` | cualquiera |
| `/dev/maqueta-inicio`, `/dev/maqueta-partida` | `dev-maqueta-inicio.js`, `dev-maqueta-partida.js` | cualquiera; maquetas de referencia (§10) |

Si necesitas otra ruta o cambiar opciones, edita `ROUTES` en `core/routes.js` (una línea) o llama a `router.register` desde tu módulo.
`NAV_ITEMS` (mismo archivo) define la navegación principal: inicio, aventura (se muestra como **«Campaña»**; `aventura`/`adventure`
son solo ids internos), jugar, online, tienda, perfil. Cada elemento es `{ id, label, href, icon }` con `icon` = nombre de `icon()`.

### 4.10 `session.js`

```js
ctx.session.me            // = store.me (o null)        ctx.session.authed
await ctx.session.load();                // GET /api/me → store.me + store.meta. Nunca lanza
ctx.session.setMe(res.user);             // tras registro / login / recuperación
await ctx.session.refresh();             // tras cualquier acción que cambie monedas, XP, equipados...
ctx.session.patch({ coins: 320 });       // retoque local inmediato (optimista)
await ctx.session.saveSettings(extra);   // PATCH /api/me/settings
await ctx.session.logout();              // POST /api/auth/logout + limpia. No navega: luego ctx.navigate('/')
ctx.session.levelNews                    // novedad del Camino de niveles pendiente de enseñar ({ fromLevel, toLevel, rewards, at }) o null
ctx.session.levelNewsSeen();             // ya se ha enseñado: la quita de store.meta y llama a POST /api/me/level-news/seen. No lanza
ctx.session.devMock(true, overrides, { persist: true });   // jugador simulado (solo sin servidor)   ctx.session.mocked
```

- `session.load(opts)` pide `GET /api/me?optional=1` (sin sesión el servidor contesta `200` con `user: null`, sin errores en la
  consola). **Solo un `401` real deja al jugador sin sesión**: ante un fallo de red, un tiempo agotado o un 5xx se conserva el
  jugador que hubiera (un tropiezo de la red no cierra la sesión). Si aún no había ninguno, `session.unknown` queda a `true` y
  el router pinta «Sin conexión» con reintento en vez de mandar a la portada.
- `store.meta.control`: lo que el profe ha apagado. No lo leas a mano: §4.10 bis.
- `session.isDev`: `true` en desarrollo (servidor estático de desarrollo o jugador simulado); es lo que usa `router.configure({ isDev })`.
- La app pone en marcha sola el contador del **aviso de descanso** (`views/inicio/descanso.js`, `trackPlay`) en cuanto hay
  sesión, en cualquier pantalla. Para enseñarlo en una pausa natural: `if (breakDue(ctx.session.me)) await showBreak(ctx);`
  (no se abre si hay otro modal o una secuencia de premios en pantalla, y entonces devuelve `false`).

`store.me` es el `user` del servidor (`docs/API.md`, `GET /api/me`): `{ id, username, grade, coins, gems, xp, level, xpInLevel,
xpToNext, trophies, bestTrophies, league, equipped: { avatar, frame, theme, title }, streak, stars, ownedPacks, powerups, settings,
flags, permissions, isAdmin, isTeacher }`. `isTeacher` (cuenta de profe: se crea al registrarse con la contraseña de adultos o se activa en la zona de adultos) decide si se ve el
panel del modo clase. Para reaccionar a cambios: `ctx.onCleanup(ctx.store.subscribe('me', pintar, { immediate: true }))`.

### 4.10 bis `control.js` — lo que el profe ha apagado

Reglas en docs/CONTROL.md §1. El servidor manda (403 `locked`); esto sirve para no enseñar lo que no se puede usar.

```js
import { control, onControl, onPacksChanged, offReason } from '/js/core/control.js';
control.modeOn('survival')     control.packOn('mates')     control.difficultyOn(3)
control.difficulties()         // las que se pueden elegir, p. ej. [1, 2]
control.effective(4)           // la encendida más alta que no la supere ('auto' se queda igual)
control.reportsOn()            // ¿sale «Avisar» a los alumnos? Sin `reportsOff`, sí
control.clansOn()              // ¿los clanes de clase? Sin `clansOff`, sí. Si uno tiene clan lo dice `notices.clans` (core/clan.js, docs/CLAN.md §18)
control.emotesOn()             // ¿hay emotes y frases en las partidas? Sin `emotesOff`, sí
onControl(ctx, repintar);      // al cambiar DE VERDAD, una vez por tanda de clics; se quita sola con la vista
onPacksChanged(ctx, recargar); // ha cambiado algo de los paquetes de la tienda (o se ha recuperado la conexión): volver a pedirlos
offReason(error)               // 'mode_off' | 'pack_off' | 'difficulty_off' | 'sounds_off' | 'reports_off' | null
```

- **Toda pantalla que ofrezca un modo, un planeta o una dificultad** pregunta a `control` al pintar y se apunta con `onControl`. Al
  avisar, cambia solo lo necesario: sin perder lo que el jugador llevaba elegido, sin volver a animar la entrada y sin tocar una partida.
- **Modos apagados en una lista** (Jugar, Online, Inicio, Ayuda): se ocultan, la rejilla se adapta y debajo va una `RestingLine` (§6.6).
  **Si se entra por la dirección**: `RestingState`. En la navegación: `nav.setHidden('aventura', true)` (lo hace ya `chrome.js`).
- **Planetas**: el que el jugador tiene va en gris con `RestingTag()` y no se puede elegir (la API lo manda con `off: true`); el que no tiene, no sale.
- Llega con `GET /api/me` y al momento con `control_changed` (`online/global.js`, que además refresca la sesión). Tras un corte de red se pone al día solo.
- **Paquetes de los profes**: su aspecto viaja con ellos (`teacherPacks` en `/packs`, `/shop`, la partida y su resumen). `asPacks(teacherPacks)`
  (`views/modos/comun.js`) los convierte en algo que `planetEl` y los selectores tratan como un planeta más, con `id` `custom:<n>`. No están en
  `control`: quien los enseña los recarga **sin esqueleto ni animación** en `onPacksChanged`, que espera un poco al azar para que una clase entera no pida a la vez.
- **Monedas de premio** (`online/gifts.js`): lo que falta por celebrar está en `store.meta.notices.gifts`. Sale una vez, todo junto, y nunca encima de
  una partida, una sala, los resultados, una ventana abierta, un texto a medio escribir ni la celebración del día nuevo (`store.greeting`).
- Los `403` con motivo ya los explica `core/launch.js` al empezar partida (y refresca la sesión); en el resto, `offReason(e)` y el mensaje del servidor.

### 4.10 sexies `access.js` — lo que está abierto por ser profe

Reglas en docs/CONTROL.md §1.6. El servidor lo decide y lo marca con `byTeacher: true`; aquí no se pregunta nunca por `me.isTeacher` para abrir algo.

```js
import { OPEN_BY_TEACHER, isMine, playablePacks } from '/js/core/access.js';
OPEN_BY_TEACHER          // 'Abierto por ser profe': siempre estas palabras
isMine(x)                // owned y no byTeacher: para CONTAR («conseguidos», «te faltan»…)
playablePacks(me)        // ids de los planetas que puede JUGAR (openPacks ?? ownedPacks)
```

- Para saber si algo se puede **usar** basta el campo de siempre (`owned`, `open`, `unlocked`): si lleva `byTeacher`, llega en `true`.

### 4.10 ter `online/room-client.js` — la sala, y qué hacer cuando el juego se actualiza

`import { roomClient as rc } from '/js/online/room-client.js'`: el único cliente de salas (su cabecera lista estado, eventos y mensajes).
Cuando se publica una mejora, las salas siguen después donde estaban (docs/AULA.md §4, API §20.2.18). Para las pantallas:

- **`rc.updating`** es `{ since, code, queue }` desde el aviso hasta que llega la sala, y `null` el resto del tiempo. Se anuncia con `'updating'`.
  La última instantánea **se conserva**: no cambies de pantalla ni vacíes nada. Lo que estaba en vuelo, y lo que se pida mientras tanto, se
  rechaza con `code: 'server_restarting'` y un mensaje que se puede enseñar tal cual.
- **Mientras dura**: en la partida, `GameScreen.hold()` (alumno y profe) para relojes y barras, bloquea las respuestas sin borrar lo que
  estuviera a medias y pone el mismo panel que la pausa. Fuera de la partida, una banda. Los textos comunes están en `UPDATING`
  (`views/sala/comun.js`). Pasado un minuto, el texto lo reconoce y el alumno tiene un botón «Salir».
- **Al volver**: la instantánea trae `paused` con `pausedReason: 'server_restarted'` y `room.restart`. El profe ve cuántos han vuelto y «Seguir»; el
  alumno, que se espera a su profe; en una privada o una batalla, la cuenta atrás hasta `resumesAt`. Fuera de la partida, el profe lo ve en la banda.
- **Una respuesta enviada que no llegó** se manda otra vez sola al seguir. Si solo se había acabado el tiempo, el niño continúa con lo que tenía.
- **Safari recuerda los archivos que fallaron**: si un módulo no llega (una publicación, un corte), Safari no lo vuelve a pedir aunque se reintente;
  Chrome y Firefox, sí. Por eso `errorView` reintenta una vez sin recargar y, si la misma pantalla vuelve a fallar con el servidor contestando, recarga la
  página: sola, una vez cada dos minutos como mucho; con «Reintentar», siempre (`core/fallback.js`; prueba: `sin-conexion-navegador.test.js`).
- **Un archivo de la pantalla que ni llega ni falla**: a los 15 s sale «Esta pantalla tarda en cargar» (`loadInTime`, en `core/router.js`). Si llega, se abre
  sola; si no, a los 15 s se recarga la página, con el mismo tope de una vez cada dos minutos. El navegador no vuelve a pedirlo de otra manera.
- **Recargar durante el corte**: la página sale de la copia del service worker (§14), pone «Sin conexión» y en 5 s como mucho desde que vuelve el
  juego se abre otra vez la sala, con el mismo sitio.
- **Salir durante el corte** (`leaveRoom()`, `queueLeave()`) se cumple ya y se le dice al servidor en cuanto vuelve.
- **Si la sala no se ha podido recuperar** llega `room_closed` con `server_closing`: aviso claro y salida.
- **Un duelo de torneo** (`rc.room.mode === 'duel'`) solo lo pinta la sala del torneo. Si otra pantalla se lo encuentra, `roomTarget(room)` de `online/room-path.js` dice adónde llevar. Una `session` sin sala no lo borra: solo
  `room_closed` o un `to_state`.

### 4.10 ter bis `online/tournament-client.js` — el torneo

`import { tournaments } from '/js/online/tournament-client.js'`: `tour`, `you` y `people` son lo último de `to_state` y `to_people`; se anuncia con `'state'`, `'people'`, `'pulse'`, `'moment'`… (la lista, en su cabecera). El duelo sigue en
`room-client.js`: la pantalla mira los dos. Lo que se pinta igual en el móvil y en la pizarra sale de `ui/torneo/escenas.js` (`telon`, `cielo`, `sorteo`, `regla`, `copa` y `momento`; cada una devuelve `{ el, stop }`) y las piezas pequeñas, de
`ui/torneo/piezas.js`. La pregunta es la de siempre, `views/sala/juego.js`, con `env.duel`; sin él, esa pantalla no cambia nada. `online/tournament-global.js` pone, en cualquier pantalla, las invitaciones y la banda para volver (`online/vuelta.js`, una sola para el torneo y las mesas de Clásicos).
Los archivos de avisos preguntan a `online/global.js`: `busyPlaying()` (¿está en algo que no se interrumpe?), `onBusy(fn)` (acaba de empezar: la invitación que hubiera puesta se guarda), sin repetir: si la misma persona te vuelve a invitar a la misma sala, mesa o torneo, solo queda la última (`dropOld`), porque el servidor anula la anterior y `studying(clave, sí)`, con lo que una pantalla
que no es una partida, como una lección, pide lo mismo; quien lo pone tiene que quitarlo al salir.
También lo miran los que esperan a una pantalla tranquila: los deberes nuevos (`views/deberes/avisos.js`, y su aviso ya puesto se quita con `onBusy`), los premios del profe (`gifts.js`), los guías nuevos (`guide-news.js`) y los emotes nuevos (`emote-news.js`).

### 4.10 quater `VIEWS_VERSION` — pestañas que se quedaron abiertas con la versión anterior

El juego no se compila y sus archivos no llevan la versión en el nombre. Cuando se publica una mejora, una pestaña que siguiera
abierta tiene **en memoria** el núcleo, los componentes y las vistas que ya había abierto (de antes), y descargaría **nuevas** las
vistas que aún no había visitado. Esa mezcla no la ha probado nadie, y si la vista nueva pide por su nombre a un módulo viejo
algo que no tenía, ni se abre («Esta pantalla se ha mareado», y «Reintentar» falla igual: pasó con las preguntas con sonido).

Hay **un solo mecanismo** para evitarlo, el de la versión de las pantallas:

- `shared/version.js` exporta `VIEWS_VERSION` (ahora `'23'`: guías, `'6'`; El Gran Viaje, `'7'`; tocar el mapa, `'8'`; crucigramas gigantes y experto, `'9'`; poner el reloj y pagar, `'10'`, docs/HACER.md; los ocho mapas nuevos de crucigramas, `'11'`; y el modo torneo, docs/TORNEO.md, los Clásicos, docs/CLASICOS.md, y crear en el editor las de mapa, reloj y pagar, `'12'`, que se publican juntos; el ajedrez, `'13'`; los deberes por paradas, docs/DEBERES.md, `'14'`; «Dibuja y adivina», docs/DIBUJA.md, `'15'`; los planetas y mapas nuevos, `'16'`; el torneo de ajedrez, docs/TORNEO-AJEDREZ.md, `'17'`; la Copa Galaxia, docs/TORNEO.md §24, `'18'`; los emotes, docs/EMOTES.md, `'19'`; el nombre MultiGalaxia, el mapa de juegos y Torres, `'20'`; las fotos de animales y los planetas Súper, Hechizo, Palomitas y Píxel, `'21'`; y Multiplica Birds, docs/BIRDS.md, y los planetas Compás, Personajes Célebres, Golazo y Libros, `'22'`; y Operation Royale en el sitio de Torres, docs/ROYALE.md, la carga de Birds y de Operation Royale con mala red, los dos a toda la pantalla en el móvil, y crear las cuentas de una clase, docs/CONTROL.md §1.5 bis, `'23'`) y `core/routes.js` pide cada pantalla con ella:
  `/js/views/<archivo>.js?v=23`.
- **Si una pantalla se quita**, su nombre va a `RETIRED_VIEWS` (`server/index.js`): la pestaña anterior que la pida ve «Hay una versión nueva» y no «en construcción».
- El servidor (`mountStatic` en `server/index.js`) solo sirve `/js/views/<archivo>.js` a quien la pide con la versión de ahora. A
  quien la pide con otra, o sin ninguna, le contesta con un módulo de dos líneas que pinta `NewVersion()` (`ui/update.js`, §6):
  **«Hay una versión nueva del juego · Recarga la página para seguir jugando. No pierdes nada.»** y el botón **«Recargar»**. Ese
  módulo solo importa `NewVersion` de `/js/ui/index.js`, que cualquier pestaña tiene ya en memoria, y se sirve con `no-cache`.
- La página **no se recarga sola**: lo hace quien está delante al pulsar «Recargar» (`reloadGame()`: vacía las copias del service
  worker y recarga). La dirección no cambia, así que aparece en la pantalla a la que iba, ya con el juego nuevo. No se pierde nada:
  la partida a medias (`GET /api/games/current`), el sitio en la sala (§4.10 ter) y el resultado sin enseñar (`recallLastResult()`;
  también si recarga en la corrección de la última pregunta: `endedMeanwhile()` en `views/partida.js` lo lleva a `#/resultados`)
  se recuperan solos. Un niño que termina una partida en una pestaña anterior ve el aviso en lugar de los resultados; al recargar
  salen los resultados y sus premios.
- Las pantallas que la pestaña ya tenía cargadas (una partida o una clase en marcha) **no** se tocan: siguen con su versión hasta
  que se sale de ellas, y el servidor las sigue entendiendo (`formats` y `sounds`, API.md §0.5 y §0.6).
- Vale igual al volver a una versión anterior: las pestañas de la nueva piden `?v=6` y el servidor antiguo les da el mismo aviso.

**Cuándo subir `VIEWS_VERSION`**: cuando una pantalla (`public/js/views/`) use algo que antes no existía en los módulos comunes
(`core/`, `ui/`, `art/`, `shared/`…), sea un archivo nuevo o un nombre nuevo. Solo hay que cambiar el número de `shared/version.js`:
ni las vistas ni el servidor lo llevan escrito. Lo vigila `tests/unit/aula-version-vistas.test.js` con una foto de lo que exportaban
los módulos comunes cuando se puso la versión de ahora (`tests/fixtures/vistas-version.json`); si una pantalla pide algo que no
está en la foto, falla y dice qué. Al subir la versión se rehace la foto:

```bash
node --experimental-vm-modules --no-warnings tests/enlaces-kit.js --foto > tests/fixtures/vistas-version.json
```

El mismo test comprueba, con el enlazador de módulos del propio motor, que **todo lo que el cliente importa existe** (el archivo y
el nombre que se le pide) y que ninguna pantalla de primer nivel se importa fuera de `routes.js` (sin `?v=` recibiría el aviso,
también en una pestaña nueva: lo que compartan dos pantallas va a una subcarpeta o a `ui/`). Lo que contesta el servidor lo prueba
`tests/integration/aula-pestana-anterior.test.js`.

**Lo que el filtro no cubre.** El servidor solo filtra las pantallas de primer nivel. Las piezas de una pantalla
(`views/<pantalla>/…`) se sirven sin versión, porque las importa su pantalla, que ya ha pasado el filtro. Pero hay piezas que una
pantalla **reparte con `import()`**, y esas le llegan nuevas a una pestaña anterior que tenga la pantalla madre en memoria:

| La pide (ya en memoria, de antes) | Lo que llega nuevo |
|---|---|
| `views/clase.js` | `clase/panel.js`, `clase/proyector.js`, `clase/informe.js` |
| `views/mis-clases.js` | `mis-clases/alumno.js`, `unirse.js`, `profe-lista.js`, `profe-clase.js`, `profe-deberes.js`, `profe-informe.js` |
| `views/adultos/cuenta.js` | `registro/codigo.js` |
| `app.js` | `views/inicio/descanso.js` (al entrar con una cuenta) |
| `ui/question-report.js` | `avisos-profe/editar.js` («Editar esta pregunta», con cuenta de profe) |

Para esas piezas, y para todo lo que importan, sigue valiendo la regla de antes: **lo que pidan por su nombre a un módulo que ya
existía en la versión publicada tiene que existir también en la versión publicada de ese módulo**. Lo nuevo se pide a un archivo
nuevo (`MapThumb` a `/js/ui/map.js` y `RankBadge` a `/js/ui/rank.js`, y no a `ui/index.js`; `SoundLine` y `ListenButton` a `/js/ui/listen.js`) o con `import * as`,
y tiene que funcionar si no está (`rank.js`: sin `rankEl` en el arte no hay insignias). Lo vigila el último test de
`tests/unit/aula-version-vistas.test.js` con **la foto de la versión publicada** (`tests/fixtures/vistas-publicada.json`: de cada
módulo, lo que exporta, lo que importa y lo que reparte con `import()`): recorre cada pieza repartida y todo lo que arrastra, y
falla si alguna pide por su nombre, a un módulo que ya existía, algo que la versión publicada no exportaba. Esa foto se rehace
**justo después de publicar**, con la carpeta de lo publicado (o sin carpeta, si es esta misma):

```bash
node --experimental-vm-modules --no-warnings tests/enlaces-kit.js --publicada [carpeta] > tests/fixtures/vistas-publicada.json
```

Mientras no se rehaga, el test compara con la versión de antes: es más estricto de la cuenta, nunca menos. Lo que no puede ver es
el comportamiento (una pieza nueva que enlaza pero usa de otra manera un módulo viejo): eso se prueba en el navegador con una
pestaña de la versión publicada. Al juntar el Camino de niveles con la versión publicada se simuló con el enlazador
cada pieza repartida en cada combinación de pantallas en memoria (755 descargas, ninguna sin enlazar) y se probó en Chromium con
pestañas de la versión publicada: informe de una clase, una clase de «Mis clases», deberes nuevos y unirse a una clase.

En el resto de vistas quedan precauciones de cuando esto se resolvía de otra manera (un `core/stale.js` que recargaba la pestaña,
retirado al juntar con la versión publicada): `soundsWanted` en `/js/core/sounds-wanted.js` en vez de en `settings.js`, los
`import * as comun` de `paquetes/`, `RUTA_CAMINO`, los `import('/shared/levels.js').catch(…)` de Inicio y Ayuda. Con el filtro ya no
hacen falta, porque una pestaña anterior no llega a descargar esas vistas, pero son correctas y se han dejado.

### 4.10 quinquies `games.js` — los juegos de la aplicación

Cinco juegos (TriviGalaxia, Crucigramas, Clásicos, Operation Royale y Multiplica Birds) con la misma cuenta. El registro es `GAMES`; el contrato, docs/CRUCIGRAMAS.md §6.8, lo de los Clásicos, docs/CLASICOS.md §2, lo de Operation Royale, docs/ROYALE.md, y lo de Multiplica Birds, docs/BIRDS.md.

- **De quién es una ruta**: `game: 'trivia' | 'crosswords' | 'classics' | 'torres' | 'birds'` en `routes.js`. Sin `game` es compartida (tienda, perfil, logros, amigos, ajustes…) y se queda el menú del juego en el que se estaba.
- **En una pantalla compartida no escribas `#/inicio` ni `#/jugar`**: «atrás» con `ctx.back('/inicio')` o `ctx.back('/online')`, que ya van al juego de ahora (`backPath`), y «¡A jugar!» con `playPath()`.
- **Al entrar** se va a `entryPath()`: `#/juegos`, o directo al único juego que haya. Una dirección concreta, un código o `?volver=` nunca pasan por ahí.
- **Un juego apagado o sin contenido** no se abre: el router pregunta a `blockedPath()` (opción `detour`) y va al inicio del Trivial con un aviso. Lo que está en marcha se termina.
- **`#/juegos`** es el mapa de juegos: docs/MAPA-JUEGOS.md, también para añadir un juego. Qué sale en «Seguir jugando» y en «Hoy», `views/juegos/pendiente.js`.
- **En el mapa todavía no hay juego**: `currentGame()` es `MAP`, con su menú (Mapa, Colección, Tienda, Amigos y Perfil), y `backPath()` devuelve `/juegos`. Al entrar en un juego pasa a ser ese.
- **El día nuevo sale al entrar, antes de elegir juego**: `#/juegos` lo enseña en su `onShow` (`greetNewDay()`, `views/juegos/dia-nuevo.js`): los días que ha venido y el premio de hoy, que se recoge ahí mismo con Intro. Quien cierra sin recogerlo lo sigue teniendo en «Tu premio de hoy». Si un regalo del profe se ha abierto antes, espera detrás; al acabar, el foco vuelve a «Seguir jugando». A quien da clase no le sale. El aviso se guarda en el dispositivo (`views/inicio/dia-pendiente.js`): quien entra por una dirección concreta sin pasar por `#/juegos` lo ve en el primer inicio que abra, el de cualquiera de los juegos (`greetDay()`, `views/inicio/saludo.js`).
- **Lo común en el inicio de otro juego**: `CommonPrizes(ctx)` (`views/inicio/premios.js`): premio de hoy, misiones, cofres y logros, con sus avisos.
- **Ayudas de crucigramas como premio** (cofres, misiones, regalos del profe): `ui/help-prize.js` tiene el dibujo, el nombre y lo que hace cada una.

### 4.10 sexies Clásicos (`views/clasicos*`, `online/tables-client.js`)

- `online/tables-client.js` (`tables`) es lo único que habla con el servidor: `room` es siempre el último `tb_room`, y las pantallas se pintan con él entero. Tira los que traen un `seq` menor y repite lo que
  estuviera a medias tras un corte, con el mismo `rid`. No se adelanta nada en la pantalla: la jugada se ve cuando la mesa la da por buena.
- `views/clasicos-sala.js` es el armazón y cambia entre `espera.js`, `mesa.js` y `final.js`. Lo que se abre solo (los dibujos de la primera vez) espera a `onShow`: al cambiar de pantalla se cierran los avisos.
- **Volver** (docs/CLASICOS.md §2.6): `volver(ctx, ruta)` y `BackTo(ctx, ruta, texto)`, en `views/clasicos/volver.js`. No uses `ctx.navigate` para volver: deja en el historial la pantalla que se cierra, y el «atrás» la abre otra vez.
- **Nada de `shared/clasicos/calculo.js` en `public/`**: ahí están los resultados, los trucos y los peldaños. Lo vigila `tests/unit/clasicos-contrato.test.js`.
- **Ajedrez** (docs/AJEDREZ.md §14): sus pantallas están en `views/ajedrez/`; los `views/ajedrez*.js` son de una línea y solo abren la suya. `clasicos-crear`, `-cola` y `-sala` eligen por el nombre del juego (`room.game`).
  `mountBoard` (`views/ajedrez/tablero.js`) es el único tablero: mesa, final, repasar, lecciones y retos. El cliente usa las reglas de `shared/clasicos/ajedrez/` para enseñar a dónde se puede ir; quien da por buena una jugada es el servidor.
- En la mesa de ajedrez **nada de `:has()` que dependa de lo que hay dentro del tablero**: cada marca que se pone haría repasar los estilos de toda la sala. Se marca con una clase o un `data-` desde el código (`data-juego`, `.con-botones`).
- Lo que se promete antes de salir o de terminar sale de `ifLeaves()` (`views/ajedrez/voz.js`), que echa la misma cuenta que el servidor. No se escribe a mano en otro sitio.
- Muestra de la mesa de ajedrez: `/dev/ajedrez-mesa.html`, con los ejemplos de `dev/ajedrez-ejemplos.js`. Las direcciones que admite, en la cabecera de `dev/ajedrez-mesa.js`.
- **Dibuja y adivina** (docs/DIBUJA.md §14): sus pantallas están en `views/dibuja/` y las del profe, en `views/mis-clases/profe-dibuja/`. La mesa la monta la sala común (`mountDibuja`), y la tinta va por fuera de `tb_room`, con
  `createRed` (`views/dibuja/red.js`). La hoja no se mueve mientras se dibuja, y no hay ninguna palabra del banco en `public/` ni en `shared/`. Para mirarlo con una clase que juega sola: `node tests/dibuja-robots.mjs --libres 1`.
- Muestras sin servidor: `/dev/clasicos.html` (las pantallas) y `/dev/clasicos-mesa.html` (la mesa, con los 33 ejemplos de `dev/clasicos-ejemplos.js`), con `node tools/dev-static.mjs`.

### 4.11 `art.js` y `fallback.js`

- `core/art.js` es el puente del núcleo con el arte: `art` (todo `/js/art/index.js`), `safeArt('avatarEl', 'lumi', { size: 64 })`
  → nodo o `null` sin lanzar nunca (para componentes que deben sobrevivir a un dato raro), `isArtIcon(nombre)` y `loadArt()`
  (se resuelve al instante; queda por compatibilidad). **En las vistas importa el arte directamente**:
  `import { avatarEl, planetEl, icon } from '/js/art/index.js'`.
- `fallback.js`: `placeholderView` («en construcción»), `notFoundView` (404 con Lumi), `errorView(error, ctx)`. No hace falta usarlas a mano.

### 4.12 Eventos globales y atributos de `<html>`

| Evento `window` | Cuándo / `detail` |
|---|---|
| `tg:theme` | tras `applyTheme` — `{ id, name, colors }` |
| `tg:settings` | tras cambiar ajustes — todos + `reduceMotionEffective` |
| `tg:unauthorized` | 401 `unauthorized` — `{ path }` |
| `tg:offline` / `tg:online` | conexión perdida / recuperada |
| `tg:rate-limited` | 429 — `{ retryAfter }` |

`<html>`: clases `.reduce-motion`, `.allow-motion`, `.dyslexia`, `.high-contrast`, `.large-text`, `.reports-off` (el profe ha quitado «Avisar»; la pone `ui/question-report.js`); `data-theme="<id>"`,
`data-chrome="hub|none"`, `data-route="<nombre de la ruta>"` (útil para CSS por pantalla).

---

## 5. Sistema de diseño (CSS)

Dirección de arte: aventura espacial luminosa. Superficies translúcidas sobre el fondo de estrellas, botones con
relieve 3D «de juguete», tipografía redonda (Fredoka para títulos y números, Nunito para texto), acento dorado.

### 5.1 Variables (`css/tokens.css`) — úsalas siempre, nunca colores sueltos

| Grupo | Variables |
|---|---|
| Tema (cambian con `applyTheme`) | `--bg-deep`, `--bg-mid`, `--neb-1`, `--neb-2`, `--accent` + `--accent-hi`, `--accent-lo`, `--accent-ink` (texto sobre acento), `--accent-glow`, `--neb-1-hi/lo`, `--neb-2-hi/lo` |
| Superficies | `--surface` (panel cristal), `--surface-2` (elevado/hover), `--surface-solid` (opaco), `--surface-sunk` (huecos), `--line`, `--line-strong` |
| Texto | `--text`, `--text-dim` (AA), `--text-mute` (solo texto grande) · sobre papel: `--ink`, `--ink-dim`, `--paper`, `--paper-2`, `--paper-3` |
| Semánticos (cada uno con `-hi` y `-lo`) | `--brand`, `--ok`, `--bad`, `--warn`, `--info`, `--coin`, `--gem`, `--xp`, `--star`, `--expert` (dificultad Experto; sobre papel `--expert-paper`) · `--heart`, `--fire` |
| Respuestas | `--ans-a` ▲ rosa, `--ans-b` ◆ azul, `--ans-c` ● naranja, `--ans-d` ■ verde azulado (con `-hi`/`-lo`) |
| Rarezas | `--rar-comun`, `--rar-raro`, `--rar-epico`, `--rar-legendario` |
| Tipografía | `--font-display`, `--font-body`, escala fluida `--fs-2xs` … `--fs-3xl`, `--fs-hero`; `--lh-tight/snug/body` |
| Espaciado | `--sp-1` (.25rem) `--sp-2` (.5) `--sp-3` (.75) `--sp-4` (1) `--sp-5` (1.5) `--sp-6` (2) `--sp-7` (3) `--sp-8` (4) · `--gutter` · `--content-max` · `--tap` (3rem, toque mínimo) |
| Radios | `--r-xs`, `--r-sm`, `--r-md`, `--r-lg`, `--r-xl`, `--r-2xl`, `--r-pill` |
| Sombras | `--sh-1`, `--sh-2`, `--sh-3`, `--sh-inset-hi`, `--sh-inset-lo`, `--text-shadow`, `--lip` (grosor del relieve), `--focus-ring` |
| Capas | `--z-bg` 0, `--z-app` 1, `--z-sticky` 10, `--z-nav` 20, `--z-topbar` 30, `--z-overlay` 100, `--z-modal` 110, `--z-rewards` 150, `--z-toast` 200, `--z-tooltip` 250, `--z-fx` 300, `--z-transition` 400, `--z-boot` 500 |
| Movimiento | `--t-instant` 80ms, `--t-fast` 140, `--t-med` 260, `--t-slow` 440, `--t-xslow` 800 · curvas `--e-out`, `--e-in`, `--e-in-out`, `--e-back` (se pasa y vuelve), `--e-back-in` (anticipación), `--e-spring`, `--e-bounce`, `--e-elastic` (con `linear()` donde se admite) |
| Armazón | `--topbar-h`, `--nav-h`, `--nav-w`, `--safe-t/b/l/r` |

### 5.2 Utilidades (`css/base.css`)

- Composición: `.row` (fila con hueco; `.row--wrap`, `.row--center`, `.row--between`), `.col` (`.col--center`), `.stack`
  (hijos separados en vertical), `.grid` + `.grid--2/3/4` o `.grid--auto` (columnas automáticas; ancho mínimo con
  `style: { '--col': '12rem' }`), `.grow`, `.gap-1`.
- Texto: `.t-hero`, `.t-title`, `.t-heading`, `.t-subtitle`, `.t-body`, `.t-small`, `.t-tiny`, `.t-label` (versalitas),
  `.t-num` (cifras tabulares), `.t-dim`, `.t-accent`, `.t-center`, `.t-gradient` (degradado del tema).
- `.sr-only` (solo lectores de pantalla), `.emoji` (emoji bien alineado), `.hide-mobile` / `.only-mobile` (corte en 40rem),
  `.no-scroll`, `.on-paper` (contenido sobre fondo claro: invierte colores de texto y chips).
- `.section`, `.section__head`, `.section__title` (bloque con título dentro de una vista; mejor el componente `Section`, §6.17).
- `svg.icon-art` (lo ponen `iconNode`/`artIcon`): icono del arte dimensionado a `1.3em` del texto que lo rodea.
- `.kbd` (tecla de atajo; `.kbd--auto` se oculta en pantallas táctiles).

### 5.3 Animaciones (`css/animations.css`)

Clases: `.anim-pop-in`, `.anim-slide-up`, `.anim-fade-in`, `.anim-drop-in`, `.anim-float` (flotar), `.anim-breathe`,
`.anim-heartbeat`, `.anim-wobble`, `.anim-spin`; `.stagger` en un contenedor escalona la entrada de sus hijos
(hasta 12; para listas largas usa `fx.stagger(nodos)` de `dom.js`). Keyframes reutilizables `tg-*` (`tg-pop-in`, `tg-bump`, `tg-float`, `tg-glow-pulse`,
`tg-sheen`, `tg-shimmer`…). Regla de oro: **solo `transform` y `opacity`**. Con `.reduce-motion` todas las animaciones y
transiciones CSS quedan anuladas automáticamente (no tienes que hacer nada), y `animate()` de `dom.js` también.

### 5.4 Modos de accesibilidad

`.dyslexia` cambia fuentes a Verdana/sistema y aumenta interlineado, espaciado entre letras y palabras; `.high-contrast`
vuelve opacas las superficies, sube bordes y texto y atenúa el fondo; `.large-text` aumenta el tamaño base. Todo cuelga de
variables: si usas los tokens, tu pantalla los respeta sin más.

### 5.5 Coherencia visual (lo que hace que todo parezca del mismo juego)

| Aspecto | Regla |
|---|---|
| Radios | chips y píldoras `--r-pill` · casillas pequeñas `--r-md` · filas y botones `--r-lg` · tarjetas y paneles `--r-xl` · escenario y tarjeta de pregunta `--r-2xl` |
| Relieve | todo lo pulsable tiene «labio» inferior (`--lip`, sombra dura del tono `-lo`) y brillo superior (`inset 0 2px 0 rgba(255,255,255,.4)`); al pulsar se hunde. Lo no pulsable (paneles, filas) no lleva labio |
| Sombras | suaves y azuladas (`--sh-1/2/3`, base `rgba(3,5,25,…)`); nunca negras puras ni difusas enormes |
| Bordes | líneas translúcidas de 1,5–2 px (`--line`, `--line-strong`); el arte usa contorno del propio tono oscurecido, nunca negro |
| Color | superficies frías y profundas (azules/violetas del tema) + UN acento cálido (`--accent`) para la acción principal de cada pantalla. Los colores vivos (rosa, azul, naranja, verde azulado) se reservan para respuestas y tarjetas de modo |
| Tipografía | Fredoka (`--font-display`) para títulos, botones y cifras; Nunito (`--font-body`, peso 700–800) para leer. Cifras siempre con `font-variant-numeric: tabular-nums` (`.t-num`) |
| Iconos | nombres de `icon()` (§9.6) en navegación, botones, cabeceras, filas; glifos internos solo dentro de los componentes; **ningún emoji del sistema en la interfaz** |

### 5.6 Responsive

Móvil primero. Cortes usados: 40rem (640 px), 64rem (1024 px: aparece el raíl lateral). Tamaños probados: 390×844,
820×1180, 1366×768, 1920×1080 y, con la barra del navegador, 1366×657, 1366×600, 1280×585 y 1536×730. Usa `clamp()` y las variables fluidas; evita anchos fijos. Zona táctil mínima `--tap`.

---

## 6. Componentes (`public/js/ui/`)

```js
import { Button, Panel, toast, showRewards /* ... */ } from '/js/ui/index.js';
```

Cada componente es una **función que devuelve un nodo**; los métodos cuelgan del propio nodo (`bar.setValue(.5)`).
**Iconos**: donde un parámetro se llama `icon`, `art`, `hero`… acepta, por este orden: **un nodo** (arte SVG), el nombre de un
glifo interno (`'back'`, `'check'`…, §6.16), **el nombre de un icono del arte** (`'tienda'`, `'ajustes'`, `'fifty'`…, lista en §9.6) o,
como último recurso, un texto/emoji. Usa siempre nombres de icono: `Button({ label: 'Tienda', icon: 'tienda' })`.
Todos los componentes aceptan `class` para añadir clases.

### 6.1 Botones — `button.js`

| Firma | Notas |
|---|---|
| `Button({ label, sub, variant = 'primary', size = 'md', icon, iconRight, onClick, href, block, shine, round, disabled, loading, type = 'button', ariaLabel, title, class, dataset, attrs, sound, badge })` | `variant`: `'primary'` (acento del tema) `'secondary'` `'info'` `'success'` `'danger'` `'paper'` `'ghost'`. `size`: `'sm'|'md'|'lg'|'xl'`. Si `onClick` devuelve una promesa, queda «cargando» hasta que termine (evita dobles clics). `sound`: nombre de `sfx` o `false` (por defecto `'click'`) |
| `IconButton({ icon, label, ...lo de Button })` | solo icono; `label` = texto accesible (obligatorio); `round: true` circular |
| `PlayButton({ label = '¡JUGAR!', sub, icon, onClick, ... })` | el gigante del inicio: late y le cruza un destello. Uno por pantalla como mucho. Queda de cine con `icon: rocketEl({ size: null, animated: true })` |
| `LinkButton({ label, onClick, href, sound })` | acción terciaria con pinta de enlace |
| `BackButton({ onClick, href, label = 'Volver' })` | flecha «atrás» |

Métodos del nodo: `setLoading(bool)`, `setDisabled(bool)`, `setLabel(texto)`, `setIcon(icono)`, `press()` (animación + `onClick`, para atajos).
Constantes: `BUTTON_VARIANTS`, `BUTTON_SIZES`.

Zona táctil: **todo control mide como mínimo 44 px** de alto, también `size: 'sm'` (`.btn--sm`), las opciones de `Segmented`
(`.segmented__opt`) y `LinkButton` (`.link-btn`). No los encojas con CSS propio por debajo de eso.

### 6.2 Paneles y tarjetas — `panel.js`

- `Panel({ variant = 'glass', pad = 'md', title, icon, actions, glow, tag = 'section', class, style, aria }, ...hijos)`.
  `variant`: `'glass'` (cristal) `'solid'` `'sunk'` (hundido) `'paper'` (blanca, texto oscuro) `'accent'` `'wood'` (madera espacial)
  `'metal'` (casco de nave) `'neon'`. `pad`: `'none'|'sm'|'md'|'lg'`. Propiedad `.body` (contenedor de los hijos).
- `Card({ ...Panel, onClick, href, selected, locked, disabled, ribbon, sound = 'click', ariaLabel }, ...hijos)`: tarjeta entera
  clicable (botón o enlace) con elevación al pasar el ratón. Método `setSelected(bool)`.

### 6.3 Modales y diálogos — `modal.js`

```js
const m = openModal({ title: 'Ajustes', content: nodo, actions: [Button({ label: 'Vale', onClick: () => m.close('ok') })], hero: lumi });
const resultado = await m.closed;          // lo pasado a close(); undefined si se descartó (Escape, clic fuera, ✕)
if (await confirmDialog({ title: '¿Salir de la partida?', message: 'Perderás lo ganado.', confirmLabel: 'Salir', cancelLabel: 'Seguir', danger: true })) ...
await alertDialog({ title: '¡Planeta desbloqueado!', message: '...', hero: planetEl(pack, { size: 120 }), okLabel: '¡Vamos!' });
```

- `Modal(o)` (sin abrir) / `openModal(o)`: `o = { title, content, actions, hero, size: 'sm'|'md'|'lg'|'xl', align: 'center'|'left',
  dismissible = true, closeButton, onClose(resultado), sound, class, role }` → `{ el, open(), close(resultado), closed, isOpen, body,
  setTitle(t), setActions(nodos) }`.
- `confirmDialog({ title, message, confirmLabel = 'Sí', cancelLabel = 'No', danger, hero, icon, size = 'sm', focus })` → `Promise<boolean>`.
  `focus: 'cancel'`: el foco nace en «cancelar» sin pintar el aviso de peligro (con `danger` ya nace ahí), para lo que no se deshace.
- `alertDialog({ title, message, okLabel = '¡Vale!', hero, icon, size = 'sm', variant })` → promesa.
- `closeAllModals()`, `anyModalOpen()`.
- Al abrirse, el foco va a lo marcado con `data-autofocus` (`TextField({ autofocus: true })`) o, si no hay, al primer botón del pie. Si quien lo abre ya lo
  ha puesto dentro, se respeta: en un diálogo con un campo que se confirma con Intro, el foco tiene que ir al campo y no a «Cancelar».
- **Más alta que la pantalla**: la ventana entera baja por su telón y `.modal__actions` se queda pegado abajo, siempre a la vista. No le pongas un `sticky` ni un
  `max-height` propios. El pie toma el `background-color` de la ventana: si la tuya lleva solo un degradado, dale también un color liso. `modal.js` pone `--modal-pie`
  (el alto del pie) para que lo que recibe el foco no quede detrás. Lo que se pulsa para seguir va en `actions`, no al final de `content`.
- Incluye trampa de foco, `Escape` (también con el foco fuera: se quitó lo que lo tenía), fondo `inert`, devolución del foco, `role="dialog"`/`aria-modal`, sonido y apilado.

### 6.4 Avisos — `toast.js`

`toast(mensaje, { type: 'info'|'success'|'error'|'warn'|'coin'|'plain', icon, duration = 3600 (0 = fijo), action: { label, onClick },
sound, id })` → función para cerrarlo. Atajos `toast.success/error/warn/info(msg, o)`, `toast.clear()`. Con `id`, un aviso nuevo
sustituye al anterior del mismo id (no se apilan repetidos).

Posición: arriba (bajo la barra superior en las pantallas con cromo). **Con un modal abierto** y en las pantallas de **partida,
sala, clase y tutorial**, los avisos van **abajo** y **no capturan toques** (`pointer-events: none`), para no tapar el
temporizador ni los botones del diálogo; solo su botón de acción (`action`), si lo llevan, se puede pulsar.

### 6.5 Pestañas y tooltip — `tabs.js`

- `Tabs({ tabs: [{ id, label, icon, badge, content: nodo | () => nodo (perezoso) }], value, onChange(id), fill, label, class })`.
  Métodos `select(id)`, `setBadge(id, nodo|null)`; propiedad `value`. Roles `tablist/tab/tabpanel`, flechas, Inicio/Fin.
- `tooltip(target, texto | () => texto, { delay = 350 })` → función que lo quita. Aparece con ratón o foco.

### 6.6 Progreso, carga y vacío — `progress.js`

| Firma | Métodos |
|---|---|
| `ProgressBar({ value: 0..1, color: 'accent'\|'ok'\|'xp'\|'info'\|'bad'\|'warn'\|'coin'\|<CSS>, size: 'sm'\|'md'\|'lg', label, striped, shine = true, ariaLabel, animateIn })` | `setValue(v, { animate = true })`, `setLabel(t)`, `value` |
| `XpBar({ totalXp (o bien level + xpInLevel + xpToNext), size: 'compact'\|'md'\|'lg', showNumbers = true })` | `set(datos, { animate })`, `animateTo(totalXp, { onLevelUp(level), sound = true, msPerLevel = 900 })` → promesa (llena, sube de nivel y sigue), `level`, `totalXp` |
| `RankMedal(level, { size = null, number, animated, class })` | insignia de rango **en grande** (barra superior, perfil, Camino, subida de rango): la misma de `RankBadge` (§6.11), que dibuja `rankEl` (§9.7 bis), sin tamaño fijo. `size: null` = la dimensiona tu CSS. `null` sin nivel (invitados) |
| `useLevelsCss()` | carga `css/views/niveles.css` (una vez): lo llaman las piezas del Camino que salen fuera de su pantalla (§10.5) |
| `Skeleton({ variant: 'text'\|'circle'\|'card'\|'block', width, height, lines })` · `SkeletonRows({ rows = 4 })` | marcadores de carga |
| `Spinner({ size: 'sm'\|'md'\|'lg' })` | planeta con órbita |
| `LoadingScreen({ title = 'Cargando...', art, tips: [], progress: 0..1\|null, inline })` | Lumi pensando por defecto (`art` la sustituye). `setProgress(v)`, `setTitle(t)`, `remove()` (con fundido), `el.done` |
| `EmptyState({ kind, size = 200, art, title, text, action })` | estado vacío. `kind` = escena de Lumi de `emptyStateEl` (`'amigos'`, `'misiones'`, `'conexion'`, `'resultados'`, `'coleccion'`, `'ranking'`, `'error'`, `'generico'`); `art` (nodo) la sustituye |
| `RestingState(ctx, { title, text, actions, size })` · `RestingLine(ctx, [nombres])` · `RestingTag()` (`resting.js`) | «Descansando»: lo que ha apagado el profe (§4.10 bis). Pantalla entera con Lumi dormida, línea al pie de una lista (o `null`) y etiqueta de un planeta en gris. A un profe le llevan al Panel |

### 6.7 Monedas, gemas y contadores — `currency.js`

- `Currency({ kind: 'coin'|'gem'|'trophy'|'star'|'streak'|'xp', value = 0, size: 'sm'|'md'|'lg', plain, onClick, href, plus, compact, icon, label })`;
  `CoinCounter(o)`, `GemCounter(o)`. Con `onClick` se convierte en botón con «+».
  Monedas y gemas usan el arte ilustrado (`coinEl`/`gemEl`) en todos los tamaños.
  Métodos: `setValue(n, { animate = true, sound = false })`, `add(n, opts)`, `bump()`, `collect(desde, cantidad, { count })` → promesa
  (vuelan monedas desde `desde` hasta el contador y el número va subiendo), `value`, `target` (nodo destino para `particles.flyCoins`).
- `Price({ kind: 'coin'|'gem', amount, old (tachado), short (no te llega: en rojo) })` para botones y tarjetas de tienda.
- Los contadores de la barra superior: `ctx.chrome.topbar.coins` y `.gems`.

### 6.8 Tiempo — `timers.js`

```js
const ring = TimerRing({ size: '6rem', warnAt: 5, onEnd: () => seAcabo(), onSecond: (s) => {}, sound: true });
ring.start(20000);                                         // 20 s desde ya
ring.start(20000, { endsAt: ws.toLocal(deadline) });       // sincronizado con el servidor
ring.pause(); ring.resume(); ring.stop(); ring.freeze(10000); ring.addTime(+2000); ring.remaining;
```

- `TimerRing({ size, seconds, warnAt = 5, onEnd, onSecond, sound: true | 'all' | false, label })`: anillo SVG que pasa de verde a
  ámbar y rojo y late al final. `sound: true` solo suena en la urgencia y al acabar; `'all'` hace tic cada segundo.
- `TimeBar({ icon = 'cronometro', showNumber, warnAt, onEnd, onSecond, sound, format })`: barra horizontal con **la misma API**.
- `await countdown321({ from = 3, goText = '¡YA!', stepMs = 800, signal })`: 3-2-1-¡YA! a pantalla completa con sonido.
- `start(ms, { hold })`: el anillo espera quieto, azul y sin tics mientras quede más de `hold` ms (el sonido de la pregunta aún suena); `waiting` lo dice.
- Para al salir de la vista: `ctx.onCleanup(() => ring.stop())`.
- En Contrarreloj, cada respuesta trae el reloj del servidor: la partida solo llama a `start` si el tiempo ha cambiado de verdad y con el total más
  alto que ha llegado a marcar, para que el anillo no salte. `game.clock.roomMs === 0` = tope de la partida (aviso una sola vez, `memo.maxTold`).

### 6.9 Pregunta y respuestas — `trivia.js`

```js
const card = QuestionCard({ text, number: 3, total: 10, category: 'Planeta Númerix', categoryIcon: planetEl(pack, { size: 30, animated: false }), difficulty: 2, onSpeak: () => tts.speakQuestion(text, opciones, { force: true }) });
const grid = AnswerGrid({ options: ['Seis', 'Ocho', 'Diez', 'Cuatro'], onSelect: (i) => enviar(i) });
// ... llega la corrección del servidor:
grid.reveal({ correct: 1, chosen: grid.chosen });          // anima acierto/fallo (+ confeti de chispas si acierta)
card.showExplanation('Las arañas tienen 8 patas.', { correct: true });
// siguiente pregunta:
await card.setQuestion({ text, number: 4, total: 10, ... });   grid.setOptions([...]);

// Con imagen (`q.image` y `q.optionImages` llegan tal cual del servidor; `null` si no hay). Las tres llamadas, siempre:
layout.setMedia(q);                                        // cómo se reparte la pantalla
card.setQuestion({ text: q.q, image: q.image, ... });      // también QuestionCard({ image })
grid.setOptions(q.options, { images: q.optionImages });    // también AnswerGrid({ images })
```

- `AnswerGrid({ options, onSelect(i), layout: 'grid'|'stack'|'compact'|'shapes', keyHint = true, sound = true, animateIn = true, keys = true })`.
  `onSelect` se llama **una vez**; la elegida queda «seleccionada» y el resto bloqueadas hasta `reveal`.
  `images` = 4 imágenes en vez de texto: el texto queda como etiqueta accesible y sale debajo al corregir.
  Métodos: `setOptions(opts, { animate, images })`, `select(i)`, `press(i)`, `reveal({ correct, chosen, texts, sound })` (`texts`: los nombres de verdad de unos dibujos que iban sin nombre, el `result.texts` del servidor; `sound: true` hace sonar
  acierto/fallo/tiempo; por defecto **no** suena para que la vista elija `sfx.play('correct', { combo })`), `eliminate([i, j])` (50/50),
  `lock()`, `unlock()`; propiedades `buttons`, `chosen`.
  Las teclas **1-4** funcionan solas mientras la rejilla está en pantalla (`keys: false` las desactiva).
  **Elegir y confirmar** (`mark: true`, lo usa la Escalera estelar): tocar una respuesta la **marca** (estado `marked`: contorno
  dorado, sigue pulsable), tocar otra la cambia y tocar la misma la quita; no se llama a `onSelect`, sino a `onMark(i | null)`.
  `mark(i | null)` la pone o la quita sin sonar ni avisar (recarga de la página), `marked` dice cuál es y `commit()` la convierte en
  la elegida (bloquea el resto, como un `onSelect` de siempre) y devuelve su índice. `eliminate()` de una marcada la desmarca y avisa.
  `markSound` = efecto al marcar (`'select'`). Sin `mark`, la rejilla se comporta exactamente igual que antes.
  `layout: 'shapes'` = solo color + forma (mando del modo clase).
- `AnswerButton({ index: 0..3, text, onSelect, keyHint, state, shape })` suelto; `setState(estado)`, `state`.
  Estados (`ANSWER_STATES`): `'idle'`, `'selected'`, `'correct'`, `'wrong'`, `'dim'`, `'eliminated'`, `'disabled'`.
  Cada respuesta lleva **color + forma** (▲ ◆ ● ■: `ANSWER_SHAPES`, `ANSWER_SHAPE_NAMES`) para no depender del color.
- `TrueFalse({ onSelect(boolean), labels = ['Verdadero', 'Falso'], keyHint = true, sound, keys = true })`:
  `reveal({ correct, chosen })`, `reset()`, `lock()`, `unlock()`, `press(boolean)`, `chosen`. Teclas **V / F**.
- `QuestionCard({ text, number, total, category, categoryIcon, difficulty: 1|2|3|4, align, onSpeak, slot, projector, chips, image, zoom })`:
  `setQuestion(q, { animate = true })` → promesa, `showExplanation(texto, { correct: true|false|null, title, say, report })`, `hideExplanation()`, `textEl`.
  `report` es un nodo que va en el renglón del título, a la derecha: el de `ReportButton` (abajo).
  `image` va bajo el enunciado y al tocarla se amplía (`zoom: false` lo quita; con `projector` no se amplía). `closeZoom()` cierra el visor:
  llámalo al contestar o al acabarse el tiempo (`showExplanation` ya lo hace). `projector: true` = texto enorme para el modo clase. La categoría sale como chip con su planeta; la dificultad, como chip con
  tres puntos (verde/ámbar/rojo; Experto, cuatro violetas); la explicación la «dice» Lumi (contenta si acertaste, de ánimo si no). Si la pantalla ya enseña
  el progreso con `QuestionProgress`, no pases `number`/`total`.
- **Cifras con su signo**: el enunciado, las respuestas, las tarjetas y la explicación pasan por `juntas()` (`ui/juntas.js`), que cambia el espacio de «8,50 €», «20 %» o «13,4 s» por uno
  que no se parte, solo al pintar. El texto que se compara, se manda o se lee en voz alta no cambia. Las respuestas solo parten con guion las palabras de 10 letras o más.
- `DifficultyChip(1|2|3|4)` (chip «Fácil/Media/Difícil/Experto» con puntos) y `DifficultyIcon(1|2|3|4|'auto')` (barras tipo
  cobertura; `'auto'` = cerebro) para selectores: `Segmented({ options: [{ value: 1, label: 'Fácil', icon: DifficultyIcon(1) }, ...] })`.
  **Experto (4, decisión del dueño)**: color propio violeta (`--expert`, sobre papel `--expert-paper`) y una barra (o punto) más:
  cuatro, todas encendidas, la última más alta que Difícil. Nunca escribas la lista de dificultades a mano: usa `DIFFICULTY_IDS`
  (y `DIFFICULTIES[d]`) de `/shared/constants.js`. Selectores con las cinco opciones (Fácil, Media, Difícil, Experto y Automática):
  `DifficultyPicker`/`difficultyOptions` de `views/modos/comun.js` (preparar, planeta), `diffChoices()` de `views/clase/comun.js`
  (panel del profe y proyector), la sala privada (`sala/lobby.js`) y Ajustes. Las cinco caben en una fila también a 390 px y en
  el panel lateral de «preparar» porque la Automática se rotula siempre «Auto» (la explicación de debajo dice «Automática»).

#### «Avisar» — `question-report.js` + `css/question-report.css` (docs/AVISOS.md §7)

```js
import { ReportButton } from '/js/ui/question-report.js';                       // de su archivo, no de ui/index.js
card.showExplanation(r.explanation, { correct, report: ReportButton({ ctx, questionId: r.reportId ?? q.id, packId: q.packId, rev: r.reportRev }) });
h('div.report-row', h('p', x.explanation), ReportButton({ ctx, questionId: x.reportId ?? x.id, packId: x.packId, rev: x.reportRev, compact: true }));      // en las listas del final
```

- **Toda pantalla que enseñe la solución de una pregunta de un planeta** lo pone, y solo a quien la ha contestado. Da `null` sin sesión, sin `id` y en lo que no es de un planeta
  (cuentas y palabras de crucigrama). `onlyTeacher`: lo que se proyecta.
- **`rev` y `reportId` vienen con la solución** (docs/API.md §28), no con la pregunta: hay que pasarlos siempre. Sin `rev`, quien ve la de antes del cambio del profe la volvería a poner por mirar.
- **No mira el interruptor al crearse**: con él apagado el nodo existe y `.reports-off` lo esconde. Así aparece y desaparece en vivo sin que la pantalla haga nada.
- **No añade alto.** Se pinta fino y se toca en 44 px (`::after`). Si por él el título se parte en dos renglones, `fit()` lo pone abajo, sobre el borde del recuadro: siempre con su texto. Ya avisada, la bandera pasa a ser un visto.
- El recuadro vive en `#overlay-root` y busca el sitio más pegado al botón que no tape `KEEP_OFF` (el botón de seguir y la respuesta buena). **Una pantalla con otro botón de seguir lo añade a esa lista.**
- Abierto, se queda con todas las teclas (escucha en `window`, en captura): al juego no le llega ninguna. Se cierra solo, sin mandar, si el botón deja de verse, si algo más se lleva el foco o si se abre
  una ventana. Al avisar, el foco vuelve a «Siguiente»; con Escape, a donde estaba.
- Con cuenta de profe, arriba «Editar esta pregunta» (`import()` de `views/avisos-profe/editar.js`) y «Apagarla». Nada de lo que enseña lleva nombres ni cuántos avisos hay.
- Pruebas: `avisos-boton-navegador` (medidas en siete tamaños y los ocho tipos, teclado, fallos, profe) y `avisos-pantallas-navegador` (dónde sale). Las muestras de `/dev` que la usan cargan su CSS.

#### Imágenes — `picture.js` + `css/picture.css`

Una imagen es `{ src, alt, w, h }`. El hueco se reserva con `w`/`h` (nada salta al cargar) y, si `src` es `null` o no carga, sale el `alt` en su sitio.

| Firma | Qué es |
|---|---|
| `Picture(img, { alt, decorative, lazy, class })` | la imagen en un hueco que ocupa el ancho que le den |
| `PictureThumb(img, { alt, decorative, size: 'xs'\|'sm'\|'md'\|'lg', zoom, class })` | miniatura para listas; `zoom: true` la hace botón que la amplía |
| `withThumb(nodo, img, opts)` | miniatura delante del enunciado; sin imagen devuelve el nodo tal cual |
| `OptionThumbs({ images, labels, correct, chosen, size, only, captions, class })` | las respuestas con imagen en pequeño, con su forma y la correcta marcada |
| `openPicture(img, { onClose })` | visor: se cierra con Escape, con la X o tocando la imagen, y devuelve el foco. El reloj sigue |
| `openPictures(columns, { onClose })` | los dibujos de las tarjetas de unir y ordenar, en grande y juntos. `columns`: listas de `{ image, text }`. Lo abre la lupa de la fila de «Comprobar», que solo sale si alguna tarjeta lleva dibujo (`pictures` en `boardShell`); se cierra solo al corregir |
| `openViewer(o)` · `closePicture()` (`ui/viewer.js`) | la base de los dos de arriba y del mapa en grande: un `Modal` a pantalla grande · cierra el que haya abierto. `card.closeZoom()` hace lo mismo: se llama al acabarse el tiempo y al llegar la corrección, para que nada la tape. Todo visor nuevo se abre con `openViewer()` |
| `preloadPictures(srcs)` | pide ya las imágenes de la pregunta que viene (`room.preload` de las salas) |
| `glide(nodos, cambio)` | hace el cambio y desliza las imágenes de su sitio viejo al nuevo |

En un móvil bajo (360×640) la tarjeta va sin etiquetas y, si las respuestas son cortas («La B», «26 grados»), `setMedia(q)` pone `has-short` y salen de dos en dos: lo que se gana es para el dibujo o la explicación. Sin dibujo pone además `has-text`, y en el móvil (hasta 56rem de alto) se junta todo para que se vean las cuatro respuestas, también con la tira de puntos de una sala. Con letra grande o para dislexia, siguen de una en una. Las de ordenar con dibujo y cuatro o cinco tarjetas hacen lo mismo mientras se contesta (`css/formats.css`); al corregir, en lista.

En informes, `optionMark(q, i)` de `views/clase/comun.js` da la forma de la respuesta con su miniatura si la tiene.

#### El sonido de la pregunta — `soundbox.js` + `css/soundbox.css`

La tarjeta lleva dentro el botón grande de escuchar (`SoundBox`); se le pasa el sonido tal cual llega del servidor (`null` si no hay) y suena cuando la pantalla lo dice:

```js
const card = QuestionCard({ ..., onCannotHear: () => cambiarla() });          // sin onCannotHear no hay «Ahora no puedo oír»
card.setQuestion({ text: q.q, sound: q.sound, soundId: q.seq, canSkipSound: q.canSkipSound, soundTimed: () => ring.waitMs, soundTyping: q.t === 'write' });
ring.start(total, { endsAt, hold: q.leadMs > 0 ? total : undefined });        // el reloj espera al sonido (§6.8)
card.sound.auto().then((how) => { if (how !== 'stopped') leerEnVozAlta(); }); // primero el sonido y luego la voz: nunca a la vez
card.showExplanation(explicacion, { correct, say: result.say });              // «Se oía: «…»»; desde aquí el botón se queda para repetir
```

- `auto()` no suena si el juego está en silencio (efectos y música apagados, o a cero): lo dice y ofrece «Activar el sonido». Pulsar el botón siempre suena.
- `state`: `idle`, `loading`, `playing`, `blocked` (el navegador pide un toque), `broken` (no baja, tras un reintento), `muted` o `gone` (el archivo ya no existe).
- `soundTimed`: función que dice cuántos ms faltan para que corra el reloj. Sin ella no se habla del tiempo.
- `auto()` se llama con la pantalla ya puesta (tras `onShow`): al entrar en una vista, el router para lo que suene.
- Teclas **O** (o el cero), y **Alt+O** mientras se escribe la respuesta: ya vienen puestas. `soundRemote: true` es el alumno en clase: «Escucha la pizarra» y «Oírlo aquí».
- `room.preloadSounds` se pasa a `listen.preload()`, menos en los alumnos de una clase. En solitario el servidor no dice cuál viene.

#### Oír un sonido fuera de la partida — `listen.js` + `css/listen.css`

`core/listen.js` es el único sitio por el que suena el sonido de una pregunta: uno a la vez, con la música bajita y la lectura en voz alta callada. El router lo para al
cambiar de pantalla.

| Firma | Qué es |
|---|---|
| `listen.play(src, { key })` | promesa: `'ended'`, `'stopped'`, `'blocked'` (el navegador pide un toque) o `'broken'` (no baja) |
| `listen.stop(key?)`, `listen.is(key)`, `listen.progress`, `listen.onChange(fn)` | parar, saber si es ese, lo que lleva (0 a 1) y enterarse |
| `listen.preload(srcs)`, `listen.muted` | baja los que vienen, una vez cada uno; si el juego está en silencio |
| `ListenButton({ src, name, label, size, variant })` | botón redondo de oír y parar; con `label`, lleva texto. `setSrc(src, name)`, `isPlaying()` |
| `SoundLine(q)` | «Se oye: «Canta un gallo»» con su botón, para listas e informes; `null` si la pregunta no lleva sonido |

#### Unir, ordenar y escribir — `formats.js` (`match.js`, `order.js`, `write.js`) + `css/formats.css`

Reglas y forma de los datos: `docs/FORMATOS.md` y `docs/API.md` §0.5. Se les da la pregunta **tal cual llega del servidor** y ellas saben qué pintar.

```js
const fmt = FormatBoard({ onSelect: (respuesta) => enviar(respuesta), onChange: (respuesta) => {} });   // vale para todos los formatos nuevos
const w = isNewFormat(q.t) ? fmt : q.t === 'truefalse' ? tf : grid;      // cuál toca (las otras, hidden)
if (!knowsQuestion(q)) return root.replaceChildren(NewVersion());        // tipo que esta versión no conoce: ni se enseña ni se gasta
layout.setMedia(q);                        // pone has-format y data-format: las tarjetas se reparten el alto que haya
fmt.setQuestion(q, { value: hecho });      // `value`: lo que ya tenía hecho (al recargar)
enviar(fmt.value());                       // se acabó el tiempo: lo hecho hasta ahora, o null si no hay nada
fmt.reveal({ correct: r.correctAnswer, chosen: r.answer, ok: r.correct, near: r.near, texts: r.texts });
```

| Firma | Qué es |
|---|---|
| `FormatBoard({ onSelect(r), onChange(r\|null), readOnly, hint = 'auto'\|true\|false, keys = true, sound = true, animateIn = true, autofocus = true, class })` | la pieza que toque según `q.t`; cambia sola |
| `MatchBoard(o)`, `OrderBoard(o)`, `WriteBox(o)` | cada una suelta, con las mismas opciones y métodos (y `question` para empezar) |
| `FormatAnswer(q, { correct, chosen, ok, size = 'xs' })` | la solución en pequeño para listas; con `chosen` (aunque sea `null`) marca ✓/✗ y lo que puso. Con preguntas internas `correct` sobra |
| `withTexts(q, texts)` | la pregunta con los nombres de verdad de sus dibujos (`texts` de la corrección), para listas y resúmenes |
| `knowsQuestion(q)`, `isNewFormat(t)` | ¿sabe esta versión enseñarla?, ¿es de unir, ordenar, escribir, tocar, poner el reloj o pagar? |
| `NewVersion({ text })`, `askReload()`, `isOutdated(err)`, `reloadGame()` (`update.js`) | aviso «Hay una versión nueva del juego» en pantalla o en ventana, y el 409 `client_outdated` |
| `tts.speakFormat(q, { force })` | lee el enunciado y las tarjetas; de las que llevan dibujo no dice el nombre. En las de tocar, poner el reloj y pagar, solo el enunciado |

- Métodos: `setQuestion(q, { animate, value })`, `value()`, `setValue(v)`, `check()` (como pulsar «Comprobar»), `reset()`, `lock()`, `unlock()`,
  `reveal({ correct, chosen, ok, near, texts, tallies, total, who, animate, sound })` (`who`: el nombre de quien ha contestado, si lo mira otra persona). Propiedades: `complete`, `checkBtn`, `actions`.
- `onSelect` se llama **una vez**, al comprobar; la pieza queda bloqueada y «Comprobar» cargando hasta `reveal`, `unlock` o `setQuestion`.
- `actions` es el nodo con «Empezar otra vez» y «Comprobar». Va dentro de la pieza, pero se puede poner en otro sitio (la partida lo lleva al pie de `GameLayout`).
- `readOnly: true` (pizarra): 1-4 a la izquierda, A-D a la derecha y en las de ordenar, en grande y sin tocar. En escribir solo sale «Se escribe en cada pantalla».
  `reveal({ correct, tallies: [n, ...], total })` enseña la solución sin juzgar y cuántos acertaron cada pareja o puesto.
- `reset()` borra lo hecho y deja seguir (escudo: segunda oportunidad).
- Teclas: unir, `1-4` y `A-D`; ordenar, `A-E`; flechas entre tarjetas; `Intro` comprueba. En pagar, reloj y mapa, donde «Comprobar» queda lejos de las piezas, también `C`, que se ve en el botón (`checkKey`, en `formats-base.js`). En escribir número, las cifras entran aunque el campo no tenga el foco.
- Fuera de `GameLayout`, el alto de las tarjetas se ajusta con `--card-min` y `--card-gap`. Colores de pareja: `--pair-1`…`--pair-5`, siempre con su número.
- Con el teclado del móvil abierto, el `.gplay` lleva `is-keyboard` y se recoge.

#### Tocar el mapa — `map.js` (cuentas en `map-view.js`, descarga en `core/maps.js`) + `css/maps.css`

Reglas y datos: `docs/MAPAS.md`. Es la cuarta pieza de `FormatBoard` (`t: 'tap'`), así que una pantalla que ya usa `FormatBoard` y `FormatAnswer` no tiene que hacer nada más.

```js
const board = MapBoard({ question: q, onSelect: (zona) => enviar(zona) });              // zona = número opaco, o null
board.reveal({ correct: [8], chosen: 5, texts: { 8: 'Aragón', 5: 'Navarra' } });
board.reveal({ correct: [8], chosen: null, texts, votes: { 8: 14, 5: 3 } });             // pizarra: cuántos han tocado cada zona
MapThumb(q, { correct: [8], chosen: 5, names, size: 'sm', zoom: true });                 // miniatura; con `zoom`, se abre en grande
withMap(nodo, q, { correct, names });                                                    // el enunciado con su miniatura al lado
```

- Métodos y propiedades, los de las demás piezas; además `frame` (el marco), `map` (el mapa ya bajado) y `view` (lo que se ve).
- **Tocar**: `readTouch()` decide. Con el ratón vale lo que hay debajo y, si es diminuto (menos de 28 px) o lo hay pegado, además se acerca el mapa: un panel táctil no apunta mejor que un dedo. Con el dedo, si está entre una zona pequeña y otra, el mapa se acerca solo y lo dice («Toca otra vez» o «¿Es esta? Si no, toca otra»).
- **Acercar**: pellizco, rueda, botones de 44 px (salen solo si hay zonas pequeñas) y teclas `+`, `-` y `0`. Con el mapa entero, el dedo sigue desplazando la página.
- **Teclado**: una sola parada del tabulador; flechas, Re Pág, Av Pág, Inicio, Fin e Intro. Cada paso se anuncia con `sayZone()`.
- **Corregir**: bandera si se acierta; si no, la brújula salta de lo tocado a la buena. `placeTags()` busca sitio a los nombres para que no se pisen ni se salgan. `note` es el texto de debajo cuando no se saben los nombres (ficha del alumno).
- **Tamaño**: `setMedia(q)` pone `--map-ar` (ancho entre alto) y `maps.css` reparte la pantalla: de pie, a lo ancho; tumbado, el enunciado a la izquierda y el mapa a la derecha, de arriba abajo. En otra pantalla, el alto máximo se pone con `--map-max`.
- **Avisos**: `preloadPictures()` acepta también direcciones `/maps/….json`. Las piezas que se reparten con `import()` (clase, mis clases) piden `MapThumb` y `withMap` a `/js/ui/map.js`, nunca a `ui/index.js` (§4.10 quater); para ellas está `views/clase/dibujo.js`.
- **Marcar varias** (editor): con `many: true` cada toque pone o quita una zona, que queda en verde con su nombre; no hay «Comprobar». Los nombres se le dan en `question.names`. `onChange([n, …])`, `value()` y `setValue([n, …])` van con listas; `lookAt(n)` acerca el mapa a una zona, `label` cambia lo que dice el lector de pantalla y `keys: false` deja libres las teclas del resto de la página.
- El mapa de «Pruébalo aquí» (Ayuda y `#/dev/kit`) es `views/ayuda/mapa.js` y no pide nada al servidor.

#### Poner el reloj y pagar — `clock.js` y `pay.js` + `css/hands.css`

Reglas, datos y frases: `docs/HACER.md`. Son la quinta y la sexta pieza de `FormatBoard` (`t: 'clock'` y `t: 'pay'`): la pantalla que ya usa `FormatBoard` y `FormatAnswer` solo tiene que pasar `texts` (la solución) y, en la pizarra, `votes` (el reparto entero, no `zones`). Muestra: `node tools/dev-static.mjs 4201` y `/dev/hacer.html` (las opciones, en la cabecera de `hacer.js`); en el tablero, `/dev/viaje-sala.html?ver=pregunta&tipo=reloj|digital|pagar`.

```js
const board = ClockBoard({ question: q, onSelect: (minutos) => enviar(minutos) });      // q.hands = { face, step, from, say }; minutos desde las 12
const board = PayBoard({ question: q, onSelect: (piezas) => enviar(piezas) });          // q.hands = { purse: [[200, 2], …], total }; [200, 100, 20]
board.reveal({ correct, chosen: 265, texts });                                          // texts = la solución que manda el servidor (solutionOf)
board.reveal({ correct, chosen: null, texts, votes: rev.distribution });                // pizarra (readOnly): cuántos han puesto cada cosa
HandsThumb(q, { answer: 320, size: 'sm', zoom: true });                                 // miniatura del reloj o de las monedas; con `zoom`, se abre en grande
withHands(nodo, q, { correct });                                                        // el enunciado con la respuesta en pequeño al lado (listas del profe)
```

| Archivo | Qué hay |
|---|---|
| `clock.js`, `clock-face.js` | la pieza (agujas y digital) y sus dibujos. Las cuentas de girar, engranar e imantar son de `/shared/hands.js` |
| `pay.js`, `coins.js`, `pay-fit.js` | la pieza, los dibujos de monedas, billetes y caja, y las cuentas de los tamaños (puras, con su prueba) |
| `hands-parts.js` | la frase de la corrección (`sayVerdict`), el reparto (`TallyList`) y los botones que siguen si se dejan apretados (`holdable`) |
| `hands-thumb.js` | `HandsThumb`, `withHands` y lo que pinta `FormatAnswer`. Lo que se reparte con `import()` lo pide aquí, nunca a `ui/index.js` (§4.10 quater) |

- **Agujas**: se cogen en cualquier punto de su círculo; a las 12:00, arriba está la larga y más abajo la corta (`grabbedHand`). Un toque en la esfera lleva la elegida. La captura del puntero hace que valga soltar fuera; un segundo dedo no hace nada, y la página solo deja de desplazarse encima del reloj (`touch-action`). Las vueltas se cuentan: pasar de las 12 cambia la hora.
- **Monedas**: tocar pone y quita; arrastrar es la otra manera (hasta 24 px es un toque: los dedos pequeños tiemblan). En el monedero ninguna baja de 44 px. En la bandeja van separadas; si falta sitio, las iguales se juntan en abanico y, si aun así no caben, encogen hasta 33.
- **Teclado y lector**: agujas y cifras son `slider` y `spinbutton` (flechas, Re Pág, Av Pág e Inicio; las cifras también se escriben); los montones, botones (`Intro`, `+`, `-`, `Supr` y flechas). Con `say: 'place'` se dice dónde están las agujas, no la hora; con `total: false` no se dice ni se ve la suma. No hay que añadir avisos que lo digan.
- **Corregir**: las agujas giran hasta la buena y se quedan en gris las que se habían puesto, siempre con ✓ y ✗. En el dinero, la suma, la frase y «Una forma buena», o la caja registradora si está bien. Sonidos: `clockTick`, `clockWind`, `chime`, `coinLift`, `coinDrop`, `coinBack`, `noteDrop` y `cashbox`. Con menos movimiento, todo aparece ya en su sitio.
- **Tamaño**: `setMedia(q)` pone `is-hands` en el `.gplay`; el reloj y el monedero se quedan con el sitio que sobra (`cqw`/`cqh`). De pie, debajo del enunciado; tumbado, a la derecha. En un móvil bajo, los botones van en las esquinas de la esfera. La clase (`.clase-play`) y el tablero (`.via-q`) tienen sus reglas al final de `hands.css`. En otra pantalla, el máximo se pone con `--clk-max` y `--pay-h`.
- `QuestionCard` ya no parte «3,40 €» en dos renglones.

#### El editor de preguntas — `views/paquetes/` + `css/views/paquete-editor.css` y `paquete-hacer.css`

Los tres tipos de hacer se crean **haciéndolos**, con las mismas piezas con las que se juegan. El editor no dibuja mapas, relojes ni monedas.

| Archivo | Qué hay |
|---|---|
| `tipos.js` | `TYPES` (nombre, pista y ejemplo de los ocho), `TypeArt(t)` (el dibujito) y `TypePicker()` (`radiogroup` con flechas) |
| `tocar.js`, `mapas.js` | `TapBox`: seis mapas a mano, la galería con buscador (`openMapPicker`, que también encuentra «Teruel» en Provincias), el mapa con `many`, la lista de nombres y «Estás aquí». `loadMaps()` pide `GET /api/custom-maps` una sola vez y solo al elegir este tipo |
| `reloj.js` | `ClockBox`: `ClockBoard` para poner la hora, o escribirla; esfera, salto, varias horas y «Contar minutos». Si la hora no cabe en el salto elegido, el salto baja solo y lo dice |
| `pagar.js` | `PayBox`: precio, forma (justo, cambio o menos monedas), monederos preparados y sus piezas con + y −. Dice al momento si se puede pagar |
| `formulario.js` | los errores, cada uno en su campo. En los tres de hacer, el foco va primero a la respuesta: si falla y el enunciado está vacío no se pide la pregunta, porque sale sola al arreglarla |
| `propuestas.js` | `propose(borrador) → { q, x }`: el enunciado y la explicación que salen de la respuesta. Sin pantalla |
| `borrador.js` | del dato guardado a lo que se está escribiendo y al cuerpo de la API (`toDraft`, `toPayload`, `samePrint`, `restore`), y `keepOf()`: lo que conserva la pregunta siguiente |
| `jugable.js` | `drawable(borrador)` para la vista previa y «Probar»; `shown(q)`: una de mapa guardada lleva en `map` la **clave**, y las piezas quieren el dibujo (`mapView`) |

**Editar una pregunta del juego** — `avisos-profe/editar.js` (docs/AVISOS.md §8) usa estas mismas piezas, no el formulario: `openQuestionEditor(ctx, { id, onDone(item) })` devuelve la ventana, con `closed` (promesa), `dirty` (hay algo
escrito) y `leave()` (pregunta si se deja). `onDone` llega con la ventana ya cerrada. Quien la abra desde una pantalla con guarda de salida mira `dirty`. Lo que no se puede cambiar lo quita la opción `fixed`: `true` en `PairsBox`, `ItemsBox`,
`WriteBox`, `ClockBox` y `PayBox` (ni otro número de tarjetas, ni otro reloj, ni otro monedero), y en `TapBox`, la lista de zonas del `Item`.

- Una caja nueva cumple `box.paint()`, `box.clear()`, `box.place(campo, posición, mensaje, opciones) → nodo | null` (el error, junto a su campo) y `box.focusFirst()`, y avisa con `onChange()`.
- **Propuestas**: mientras el texto siga siendo el propuesto (`autoQ`, `autoX`), cambia con la respuesta. En cuanto alguien lo toca, no se vuelve a cambiar.
- **Un mapa nuevo** del servidor sale solo en la galería. **Un tipo nuevo**: `TYPES`, su caja, `OWN` y `toPayload` de `borrador.js`, `propuestas.js`, `jugable.js` y la plantilla de `importar.js`.
- Pruebas: `tests/unit/editor-tipos-cliente.test.js` y `tests/integration/editor-tipos-navegador.test.js`.

### 6.10 Estado de partida y perfil — `status.js`

| Firma | Métodos |
|---|---|
| `ComboMeter({ value = 0, label = 'Racha', showBonus = true })` | `set(n, { sound = true })`, `value`. La llama se enciende en `SCORING.comboStart` y crece |
| `Hearts({ max = 3, value = max, size })` | `set(n, { sound = true })` (anima el corazón que se rompe o vuelve), `value` |
| `Stars({ value = 0, max = 3, size, arc })` | `set(n)`, `reveal(n, { sound = true, interval = 420, burst = true })` → promesa (una a una), `value` |
| `LeagueBadge({ league: id \| objeto, trophies, size, showName, animated, shield })` | copa ilustrada de la liga (`trophyEl`) con nombre y trofeos; `shield: true` = escudo plano |
| `RarityTag('comun'\|'raro'\|'epico'\|'legendario')` | etiqueta de rareza |
| `Badge({ count, text, dot, variant: 'alert'\|'new'\|'accent' })` | contador de avisos (0 lo oculta, >99 → 99+), «NUEVO» o punto; `set(count)` |
| `Chip({ icon, label, variant: 'accent'\|'ok'\|'bad'\|'info' })` | etiqueta pequeña (`icon`: nombre de icono o nodo, p. ej. un planeta de 30 px) |
| `PowerupButton({ id \| { name, icon, desc }, count, onUse(id), disabled, icon })` | comodín del HUD (datos de `POWERUPS`; usa el icono del arte si está). `setCount(n)`, `setDisabled(b)`, `setActive(b)`, `use()` |

### 6.11 Clasificación — `leaderboard.js`

```js
Leaderboard({ entries: [{ rank: 1, name: 'Luna', score: 1840, avatar: avatarEl('lumi'), sub: 'Capitana', isMe: false, delta: +2 }],
              podium: true, me: { rank: 57, name: 'Tú', score: 320, avatar }, scoreIcon: 'trophy', scoreLabel: 'trofeos', empty: nodo })
Podium({ entries: top3, animate: true, scoreIcon: 'star' })
```

`Leaderboard` → `<div>` con podio + `<ol>`; `setEntries(entries, me)` repinta y destaca las filas que cambian de puesto.
`me` se añade al final tras «···» si no está entre las mostradas. `scoreIcon`: `'trophy'|'star'|'coin'|nodo`. Sin entradas muestra
`EmptyState({ kind: 'ranking' })` (o tu `empty`).
Entrada con `href` (p. ej. `'#/perfil/Luna'`): el nombre pasa a ser un enlace que ocupa toda la fila (y la columna del podio); el podio marca `is-me`.
Entrada con `level` (nivel de la cuenta; los invitados no tienen): lleva su **insignia de rango** prendida en la esquina del avatar; en el
podio, con el número del nivel (`Podium({ rankNumber: false })` → sin él: la pizarra del modo clase).

#### Insignia de rango junto a un nombre — `rank.js` (docs/NIVELES.md §4.10)

```js
import { RankBadge, rankLabel } from '/js/ui/rank.js';     // desde una vista, así (y no desde index.js): ver abajo
h('span.fila__avatar', avatarEl(...), RankBadge(user.level, { pin: true }))   // prendida en la esquina del avatar
RankBadge(level, { size: 'sm' | 'md' | 'lg' | 'xl' | px | medida CSS | null, number: false, animated: false, class })   // suelta
```

- Devuelve el `<svg>` de `rankEl` con la clase `.rank-badge`, o `null` si `level` no es un número (invitados, respuestas antiguas): se
  puede poner siempre. Con lector de pantalla dice «rango Explorador, nivel 12» (`rankLabel(level)`).
- **Junto a un nombre va con `pin: true`**, como hija de la caja del avatar, que tiene que ser `position: relative`: se coloca abajo a la
  derecha, mide el 42 % del avatar y nunca menos de 20 px (`.rank-pin`, `game.css`). Así no desplaza ni recorta nombres largos. Para la
  insignia en grande (barra superior, perfil, Camino) está `RankMedal` (`progress.js`).
- `number: true` añade la chapa con el número del nivel: solo donde la insignia mida 32 px o más.
- Las vistas la importan de `'/js/ui/rank.js'`: las piezas que una pantalla reparte con `import()` (`clase/`, `mis-clases/`) le llegan
  nuevas a una pestaña abierta con la versión anterior (§4.10 quater), que ya tiene cargado su `index.js` sin esta pieza. En esa
  pestaña, sencillamente, no hay insignias.

### 6.12 Controles — `inputs.js`

| Firma | Métodos |
|---|---|
| `Segmented({ options: [{ value, label, icon, sub, disabled }], value, onChange(v), label, size: 'sm'\|'md'\|'lg', fill })` | `setValue(v)`, `value`. Grupo de radio con flechas (dificultad, curso...) |
| `Switch({ checked, onChange(bool), label, sub, disabled, ariaLabel, sound = true })` | `setChecked(b)`, `checked` |
| `Slider({ value, min = 0, max = 1, step = .05, label, icon, onInput(v), onChange(v), format(v), showValue = true, ariaLabel, disabled })` | `setValue(v)`, `value`, `input` |
| `TextField({ label, value, placeholder, type, name, maxLength, minLength, autocomplete, inputmode, icon, hint, onInput, onChange, onEnter, affix, autofocus, transform, reveal, spellcheck, disabled })` | `value` (get/set), `setError(msg)`, `setOk(msg)`, `setHint(msg)`, `clearState()`, `focus()`, `input` |
| `CodeInput({ length = ROOM.codeLength, alphabet = ROOM.codeAlphabet, value, onComplete(codigo), onChange(parcial), label, hint, autofocus })` | código de sala en casillas (pegar lo reparte). `value`, `clear()`, `focus()`, `setError/setOk/setHint` |
| `PinPad({ length = 4, label, hint, masked = true, onComplete(pin), onChange })` | teclado numérico (ya no lo usa la zona de adultos; queda en el kit); también teclado físico. `value`, `clear()`, `setError`, `setHint`, `focus()` |
| `Stepper({ value, min = 0, max = 99, step = 1, values: [lista cerrada], onChange(v), label, format })` | − valor +; mantener pulsado repite. `setValue`, `value` |
| `SettingRow({ icon, label, sub, control, stack })` | fila de ajuste (icono + textos + control) |

### 6.13 Composición de pantalla — `layout.js`

- `ScreenHeader({ title, subtitle, icon, back: true | '/ruta' | fn | false, backLabel, backText, actions: [nodos], center, level = 1 })`:
  cabecera con «atrás» (`back: '/inicio'` = volver, con esa ruta de respaldo). `backText: 'Volver'` pone ese texto visible junto a la
  flecha (botón secundario pequeño; para pantallas sin menú lateral, p. ej. el panel del modo clase). `setTitle(t)`, `setSubtitle(t)`.
- `TopBar({ name, level, xpRatio, avatar, coins, gems, onProfile, onCoins, onGems, extra })`: propiedades `coins`, `gems` (contadores);
  `setPlayer({ name, level, xpRatio, avatar })`. (La del centro del juego ya la pone `chrome`; úsala suelta en pantallas completas.)
- `MainNav({ items: [{ id, label, icon, href, badge }], active, brand, foot, onSelect, label })`: `setActive(id)`, `setBadge(id, n)`, `setHidden(id, sí/no)`.
- `Placeholder({ shape: 'box'|'circle'|'avatar'|'planet', size, label, colors })`: hueco para arte que falte.
- `SpeechBubble({ text, tail: 'left'|'right'|'bottom'|'top' })`: bocadillo para la mascota; `setText(t)`.

### 6.14 Cromo del centro del juego — `chrome.js`

```js
ctx.chrome.topbar.coins                      // contador de monedas (destino de las monedas voladoras)
await ctx.chrome.topbar.coins.collect(botonEl, 120);
ctx.chrome.nav.setBadge('tienda', 2);        // globo de avisos en la navegación (ids de NAV_ITEMS)
ctx.chrome.setExtra([nodo, ...]);            // hueco de la barra superior (días que ha venido, misiones, avisos...)
ctx.chrome.visible
```

Se muestra solo en rutas `chrome: 'hub'` con sesión y se pinta desde `store.me` (basta `session.refresh()` o `session.patch()`).
Junto al jugador va la **insignia de su rango con el nivel** (`a.topbar__rank`, `RankMedal`): es un enlace a `#/niveles`. Por debajo
de 640 px no cabe: allí el número de nivel del avatar toma el color del rango (`.topbar__level[data-rank]`) y al Camino se entra
desde Inicio y desde el perfil. Sus estilos están en `css/views/niveles.css`.

### 6.15 Recompensas — `rewards.js`

```js
const antes = { xp: me.xp, coins: me.coins, gems: me.gems };     // totales ANTES de la acción
const res = await ctx.api.post('/chests/open', { id });
await showRewards(res.rewards, {
  before: antes,
  render: { pack: (id) => planetEl(packs[id], { size: 150, animated: true }) },   // el planeta necesita sus datos: pásalo tú
  packName: (id) => packs[id]?.name,
});
await ctx.session.refresh();
```

- `showRewards(rewards, { before, render, packName, title = '¡Recompensas!', finalLabel = '¡Genial!', skippable = true, onStep(step, i, total), gemsKicker, signal })`
  → `Promise<boolean>` (false si no había nada que enseñar).
  `gemsKicker`: rótulo del paso de las gemas (por defecto «¡Gemas para ti!»; la ruleta pasa «¡Qué suerte!», porque allí sí son de
  azar). `signal`: un `AbortSignal`; al abortarlo la secuencia se cierra al momento, sin sonidos, y la promesa resuelve `true`
  (la sala online lo usa para que los premios no tapen la partida siguiente).
  Los **planetas que se abren al subir de nivel** (`levelUps[].rewards.packs`) se celebran solos, junto a los de `rewards.packs`
  (sin repetir); quien pinte un resumen estático debe sumarlos también. Presenta el objeto `rewards` uniforme (SPEC §7 / `docs/API.md §0.2`) por pasos
  a pantalla completa: monedas → gemas → XP con barra → **subidas de nivel a pantalla completa** (con lo que da cada nivel) → logros →
  misiones → comodines → cofres → objetos → planetas. Se avanza con clic, Intro o Espacio; «Saltar» la cierra.
  **No modifica `store.me`**: después, `session.refresh()`.
- **Los guías y los emotes no son un paso de `showRewards`**: se celebran detrás, en su ventana, con `await guideNews(rewards, { signal })` y
  `await emoteNews(rewards, { signal })` (`/js/online/emote-news.js`). Si se olvida, no se pierden: salen en la siguiente pantalla tranquila.
- Arte: **por defecto ya usa el de `/js/art`** (avatares, marcos, cofres, iconos de comodín, Lumi en la subida de nivel; temas con una
  bola de sus colores). `render: { item({ kind, id, def }), pack(id), chest(id), achievement(a), powerup(id), mascot() }` sustituye
  cualquier pieza (si tu función devuelve `null` se usa la de por defecto). Lo único que conviene pasar siempre es `render.pack`
  y `packName`, porque el planeta se dibuja a partir de sus datos (`GET /api/packs`).
- **Subir de nivel con el Camino de niveles** (docs/NIVELES.md): cada paso de nivel enseña lo que da ese nivel (`levelUps[].rewards`:
  monedas, gemas, **comodines**, cofres, objetos con su dibujo y planeta); si con él se estrena rango (`rankUpAt(level)`), la roseta se
  cambia por la insignia del rango y el título es «¡Nuevo rango: Explorador!»; y la última subida añade «Siguiente premio · nivel N»
  (`nextPrize`). `opts.packs` (la lista de `GET /api/packs`) hace que ese siguiente premio nombre el planeta de nivel.
  **El premio principal del nivel va en grande** (`.rewards__prize`: «Tu premio · Avatar Astro», con su dibujo), por encima de
  las monedas y de lo que venga después, si de verdad se ha recibido en esa subida (un avatar, marco, tema o título, un cofre,
  un lote de comodines o el planeta); una bolsa de monedas o de gemas se ve en sus contadores. Con él la roseta se encoge
  (`.levelup--with-prize`) para que todo quepa en un portátil. El nivel 100 dice «¡Nivel 100: fin del Camino!».
- `PrizeArt(premio, { size = 96, animated, title })` → dibujo de un premio del Camino (los de `levelPrizes` / `nextPrize` de
  `/shared/levels.js`): es `prizeEl` del arte (§9.7 bis), siempre un `<svg>` cuadrado. Sin `title` es decorativo (`aria-hidden`):
  ponlo solo si el nombre del premio no está escrito al lado.
- `rewardsEmpty(rewards)` → boolean.
- `RewardChips(rewards, { size: 'sm'|'md', class })`: resumen estático en fila (monedas, gemas, XP, comodines, cofres) para resultados,
  misiones, tienda.
- `RewardCard({ art, amount, title, sub, rarity, isNew, size: 'md'|'sm' })`: tarjeta suelta (`art`: nodo o nombre de icono).
  Los logros se pintan con `badgeEl(icono, nivel)`; los cofres, con `chestEl`. `ChestPlaceholder` solo es el respaldo interno.

### 6.16 Iconos en componentes — `glyphs.js`

- `iconNode(x)`: el resolvedor que usan todos los componentes (nodo → glifo interno → **icono del arte** → texto). No sueles llamarlo.
- `artIcon(nombre, { title, mono, color, class })` → icono del arte a `1.3em` del texto (clase `icon-art`), para ponerlo dentro de
  un párrafo, un aviso o un título tuyo: `h('p', artIcon('reloj', { mono: true }), ' Nuevas misiones en 6 h')`.
- `glyph(nombre, { size, title, class })` → `<svg>` plano de 1em para el HUD. Nombres (`GLYPHS`): `coin gem star starEmpty heart heartEmpty
  flame bolt trophy crown tri diamond circle square check cross back next up down close plus minus backspace lock sound mute music speak
  clock info warn gear dots robot`. `coin` y `gem` devuelven ya la moneda y la gema ilustradas. Los glifos se quedan para lo que va muy
  pequeño dentro de un componente (estrellas, corazones, llama, flechas); **para tu interfaz usa nombres de `icon()`**.

### 6.17 Piezas del centro del juego — `hub.js` (maqueta: `#/dev/maqueta-inicio`)

| Firma | Qué es / métodos |
|---|---|
| `Stage({ backdrop: [nodos], tone: 'night'\|'dawn'\|'aurora', pad: 'md'\|'lg'\|'none', class, tag, aria }, ...contenido)` | **Escenario**: «ventana al espacio» con profundidad para la zona protagonista de una pantalla (héroe del inicio, cabecera de un planeta, sala de espera). `backdrop` son nodos decorativos (un `planetEl` enorme, un cohete) que tú posicionas en absoluto y que el marco recorta; el contenido va delante. Propiedades `.back`, `.body` |
| `Section({ title, icon, action, level = 2, class }, ...contenido)` | bloque con título e icono; `action` = nodo a la derecha («Ver todas») |
| `ModeCard({ title, sub, art, tone, size: 'md'\|'lg'\|'row', progress: 0..1, progressLabel, badge, locked, lockText, onLocked, href, onClick, sound, ariaLabel })` | **Tarjeta de modo**: grande, de color, con relieve y arte que sobresale por arriba (deja ~1,4rem libres encima). `tone` (`MODE_TONES`): `violet pink blue teal` (texto blanco) · `cyan green gold orange` (texto oscuro); el contraste AA ya está resuelto. `art`: nodo SVG con `size: null` o nombre de icono. `locked` la apaga y muestra el candado con `lockText`. Métodos `setSub(t)`, `setBadge(t)`, `setProgress(v)` |
| `MissionRow({ icon, title, value, goal, reward \| rewardNode, claimed, onClaim(row, boton), claimLabel = 'Recoger' })` | **Misión**: icono, título, barra y premio (`reward` = objeto rewards → `RewardChips`). Al completarse cambia el premio por el botón «Recoger»; tras `onClaim` (puede ser `async`) queda marcada. `setProgress(v)`, `setClaimed(b)`, `state` (`'progress'\|'ready'\|'claimed'`), `button` |
| `DailyStrip({ days: [{ coins \| gems \| chest, art, label }], today, claimed, onClaim(i, casilla) })` | **Recompensa diaria**: tira de casillas; pasadas con ✓, la de hoy dorada y latiendo (es un botón), la última destacada. `setClaimed()`, `todayEl`, `claimed`. Con `DAILY_LOGIN_REWARDS` de `shared/constants.js`: `days: DAILY_LOGIN_REWARDS` |
| `StatTile({ icon, value, label, tone: 'accent'\|'ok'\|'info'\|'xp'\|'bad' })` | casilla de dato (perfil, resultados, estadísticas). `setValue(v)` |

```js
ModeCard({ title: 'Campaña', sub: 'Planeta 3 de 36', tone: 'violet', art: planetEl(pack, { size: null, animated: false }), progress: 3 / 36, href: '#/aventura' })
MissionRow({ icon: 'fuego', title: 'Acierta 5 seguidas', value: 3, goal: 5, reward: { coins: 80 },
  onClaim: async (row, btn) => { const r = await ctx.api.post(`/missions/${id}/claim`); await ctx.chrome.topbar.coins.collect(btn, r.rewards.coins); await ctx.session.refresh(); } })
```

### 6.18 Piezas de la partida — `hud.js` (maqueta: `#/dev/maqueta-partida`)

| Firma | Qué es / métodos |
|---|---|
| `GameLayout({ hud, main: [nodos], bottom: [nodos], side: nodo, foot: nodo, class })` | **Composición completa de una pantalla de partida**: devuélvela tal cual desde la vista (es un `section.view--full`). Columna central (58–70rem) con tarjeta y respuestas, pie (comodines / «Siguiente») y hueco lateral para la mascota que solo aparece en pantallas ≥ 78rem. En pantallas bajas se compacta sola para que **también quepa la explicación sin desplazarse**: el reparto por alto está en un solo sitio (§6.18 bis). Propiedades `.col`, `.bottom`, `.side`; `fit()` mide ya si cabe; `fit: false` si la vista se recoge a su manera (la Escalera). `setMedia(q)` al pintar cada pregunta: si lleva imagen, la tarjeta y las respuestas se reparten el alto y no hay que desplazarse. Si no usas `GameLayout` (pizarra), `setMedia(elemento, q)` hace lo mismo. Si una pregunta no cabe en la ventana se recoge sola (`is-snug`, `is-tight`); en un móvil, si ni así, el pie se vuelve opaco (`is-cut`) |
| `GameHud({ left: [nodos], center: nodo, right: [nodos] })` | **Cabecera de partida**: izquierda (pausa + `QuestionProgress`), centro (`TimerRing({ size: '5.6rem' })`, encajado en un zócalo que sobresale por abajo), derecha (`ComboMeter`, `Hearts`, `ScoreCounter`). En móvil se compacta sola (la tira de progreso pasa arriba). `.left`, `.center`, `.right` |
| `QuestionProgress({ total = 10, index = 0, results: [true\|false...], label = true })` | una pastilla por pregunta: verde = acertada, rosa y más baja = fallada (no depende solo del color), dorada latiendo = actual; un resultado `'done'` la pinta en gris (contestada en otro rato: deberes a medias). `mark(i, ok)`, `setCurrent(i)`, `reset({ total, index, results })`, `index`, `total`, `results` |
| `ScoreCounter({ value = 0, label = 'Puntos', icon = 'star' })` | marcador que cuenta hacia arriba. `set(n, { animate })`, `add(n, { from: elemento })` → promesa (salen estrellas volando desde `from` hasta el marcador), `value`, `target` |
| `PowerupBar({ items: [PowerupButton...], label = 'Comodines', showLabel = true })` | bandeja de comodines (`role="toolbar"`) |
| `showVerdict(ok, { text, points, bonus, at, duration = 1150, burst = true })` → promesa | **Veredicto a lo grande**: palabra con rebote («¡Brillante!», «¡Eso es!»…; al fallar, «¡Casi!» suave y breve; `ok = null` → «¡Tiempo!»), con `+puntos` y el extra (`'Racha ×4'`, `'¡Doble!'`) debajo. `at`: elemento sobre cuya parte alta aparece (la tarjeta de pregunta). No suena: la vista elige el `sfx` |

### 6.18 bis La pregunta en una pantalla baja — `css/hub.css`, «PANTALLAS BAJAS: el reparto por alto»

En un portátil del cole, con la barra del navegador puesta, quedan 585-730 px de alto. A la vez tienen que verse el reloj, el enunciado, las
respuestas, los comodines y el botón; y al corregir, la buena y su explicación.

- **Un solo sitio.** Cuánto encoge cada cosa se decide en ese bloque de `hub.css`, con variables `--g-…` en `.gplay`. Cada pieza lee la suya y
  detrás lleva lo que mide cuando sobra alto: `padding-block: var(--g-card, 1.6rem 2rem)`. En un monitor, una tableta o un móvil no hay
  variables puestas y nada cambia. **No añadas `@media (max-height: …)` a la hoja de una pieza**: cambia su variable, o crea una y apúntala en la lista del comentario.
- **Se hereda.** Todo lo que pinta con `GameLayout` lo tiene hecho: partida, Campaña, deberes, salas, clase, torneo y «Probar paquete».
- **Tres motivos para encoger**, que se suman: la ventana es baja (hasta 744 px y hasta 616); la pregunta no cabe (`is-snug`, `is-tight`: los pone
  `fit()`, que mide); y ya se ha contestado (`.qcard.is-explained`): con `is-tight` quedan solo la buena y la tuya. Con
  `is-tight` se guarda también la fila de puestos de la sala. Lo que se toca no baja de 44 px.
- **La última red**: si aun así no cabe, al corregir la partida baja lo justo para que ni la buena ni la explicación queden detrás de «Siguiente»
  (`showNext()`, en `views/partida.js`). Cuenta dónde va a quedar cada cosa (`offsetTop`), no dónde se pinta en ese instante: las respuestas con
  dibujo aún vienen deslizándose (`glide()`) y, medidas por su recuadro, la página bajaba de menos. Mientras corre el tiempo no se baja nada.
- **La Escalera** lleva además el público y los premios y se recoge a su manera (`data-fit` 1-3, `views/escalera.css`); al corregir, si no cabe, también
  deja solo la buena y la tuya.
- **Y a pantalla completa (F11) quedan 768 px**, 48rem: solo 38 más que con la ventana más alta de esas. En las demás pantallas (registro, inicio,
  preparar, resultados, crucigramas, ventanas…) el bloque del portátil llega hasta `max-height: 49rem`. Si paras antes, a 768 vuelve el reparto
  grande y el botón se sale. Una tableta tumbada de 1024×768 también entra: si no le va bien, `(min-width: 75rem)`.
- **La pizarra del Modo clase** no usa `GameLayout`: se recoge en `views/clase.css`, en sus dos bloques por alto (hasta 1088 px y hasta 832). Los
  mandos (`.clase-controls`, `.clase-lobby__foot`, `.clase-final__foot`) van pegados abajo con fondo opaco. Si no caben todos los nombres de quienes
  faltan, se ven primero los que faltan; en una sola columna y poco alto se quitan y queda «12 / 28 han respondido». Con
  monedas, reloj y mapa el enunciado va en la columna estrecha: su letra sale también del alto (`vh`), para que quepa entero, y las piezas se
  acomodan a lo que queda (`.clase-play .pay { contain: size }`, `hands.css`).

---

### 6.19 Un juego a toda la pantalla en el móvil — `pantalla-completa.js` + `css/pantalla-completa.css`

Para un juego apaisado (16:9) metido en un marco. Lo usan Multiplica Birds y Operation Royale. No está en `ui/index.js`.

```js
await useCss('/css/pantalla-completa.css');
const pantalla = pantallaCompleta(ctx, { alCambiar: () => marco?.contentWindow?.focus() });
pantalla.barra?.prepend(volver);      // null con ratón: ahí no hay barra ni botón
const el = h('section.view--full.pc.mijuego', pantalla.barra, h('div.pc__juego', marco));      // el marco, al 100 %
```

- **La barra** (botones de 44 px o más) va donde el juego deja hueco: a la izquierda en pantallas alargadas, arriba en las demás. Nunca encima. La muesca y la barra de abajo ya las descuenta `.app`.
- **Se mira qué sabe hacer el navegador, no qué aparato es.** Si hay `requestFullscreen`: pantalla completa de verdad y `orientation.lock('landscape')`; si no se puede tumbar, se gira la página. Si no hay, o la rechaza: solo se gira, y tumbado no sale el botón, porque no haría nada.
- **Girar** es `html.pc-grande` con el móvil de pie: `body` entero a 90°, con sus ventanas, sus avisos y los márgenes `--safe-*`. Dentro del marco, el navegador da el toque ya traducido. En una página girada, `getBoundingClientRect()` sigue siendo de la pantalla.
- **`{ gira: false }`**, para un juego que ya sabe ponerse de pie (Operation Royale): ni se tumba ni se gira, y donde no hay pantalla completa no hay botón. **`muestra(si)`** pone y quita la barra, para quien la lleva encima del juego.
- **Se sale** con el botón, con el gesto o el botón atrás del aparato (el juego sigue) y al irse a otra pantalla.
- **`consejo(sitio)`** enseña «Compartir › Añadir a pantalla de inicio» una vez por aparato (`tg:pantalla-inicio`), solo si el navegador no deja y no se ha abierto ya desde ahí. De pie va encima del juego; tumbado, donde está el título (al 12 % del alto), para no tapar botones. Llámalo en un menú, y `quitaConsejo()` al pasar a otra cosa.
- Corta en `document` `touchstart`, `touchend`, `mousedown` y `mouseup`: Phaser los escucha en la página y tomaría un toque en un botón o una ventana por uno en el juego. Los eventos `pointer*` y `click` no se tocan.

| Navegador | Qué hay (datos de MDN y código de WebKit, 1-1-2027) |
|---|---|
| iPhone | Ninguna versión deja poner en pantalla completa algo que no sea un vídeo |
| iPad | Desde 16.4 (antes, con `webkit`). El sistema pone un botón suyo para salir, arriba a la izquierda, y un gesto rápido hacia abajo con un dedo la quita: la página no lo puede evitar. El juego sigue y el botón vuelve a salir |
| Android (Chrome) | Sí, y se tumba aunque el giro esté bloqueado |

## 7. Sonido (`public/js/audio/`)

100 % sintetizado con WebAudio (sin archivos). El audio arranca con el **primer gesto** del usuario; antes, todo es silencio
(sin avisos del navegador). Con la pestaña oculta se suspende. Volúmenes independientes de efectos y música (ajustes).
Mezcla: buses → compresor → limitador (medido sin saturación ni clics).

### 7.1 `sfx.js`

```js
ctx.sfx.play('click');
ctx.sfx.play('correct', { combo: 4 });      // 0..10: sube de tono con la racha
ctx.sfx.play('star', { index: 2 });         // 0, 1, 2 → notas ascendentes
ctx.sfx.play('countdown', { n: 3 });        // 3, 2, 1; n: 0 = «¡ya!»
ctx.sfx.play('coin', { pitch: 2, delay: .1, volume: .7 });
const stop = sfx.wheel(4200, { ticks: 38, onTick: (i) => {}, final: true });   // ruleta que se frena
sfx.names                                    // todos los nombres
```

| Grupo | Efectos |
|---|---|
| Interfaz | `click`, `clickBig`, `hover`, `nav`, `back`, `modalOpen`, `modalClose`, `toggleOn`, `toggleOff`, `select`, `key`, `pop`, `toast`, `notify`, `error`, `whoosh`, `silbato`, `hyperspace` |
| Partida | `correct` (`{ combo }`), `wrong` (suave, nunca humillante), `reveal`, `tick`, `tickUrgent`, `timeUp`, `countdown` (`{ n }`), `combo` (`{ level }`), `heartLose`, `rival` (el rival responde), `emote` (`{ em, volume }`: cada emote tiene sus notas, `EMOTE_TUNES`; sin `em`, un «pop»), `join`, `leave` |
| Comodines | `powerup`, `freeze`, `shield` |
| Premios | `coin` (`{ pitch }`), `coinRain`, `gem`, `xp`, `xpFill` (`{ ratio }`), `levelUp`, `star` (`{ index }`), `chestDrum` (redoble), `chestOpen` (destello), `wheelTick`, `wheelStop`, `achievement`, `buy`, `unlock` |
| Final | `win`, `lose` (amable), `draw` |

Opciones comunes: `{ delay: segundos, volume: 0..1 }`. El mismo efecto no se repite más rápido que su intervalo mínimo (anti-metralleta).

**Cuándo usar cada uno** (✔ = ya lo hace solo el componente indicado: **no lo dupliques**)

| Momento | Efecto | Quién lo dispara |
|---|---|---|
| Pulsar cualquier botón / tarjeta | `click` | ✔ `Button`, `Card`, `ModeCard`, `Currency` con `onClick` (cámbialo con `sound: 'nombre'` o `sound: false`) |
| Pulsar el botón principal de la pantalla (¡JUGAR!, «Empezar») | `clickBig` | ✔ `PlayButton` y botones `xl`; en otro botón: `Button({ sound: 'clickBig' })` |
| Cambiar de sección en la navegación · volver atrás | `nav` · `back` | ✔ `MainNav` · ✔ `BackButton` |
| Abrir / cerrar un modal | `modalOpen` · `modalClose` | ✔ `Modal` |
| Interruptor · opción de un grupo · tecla de PIN/código | `toggleOn`/`toggleOff` · `select` · `key` | ✔ `Switch` · ✔ `Segmented`, `Tabs`, `Stepper` · ✔ `PinPad`, `CodeInput`, `Slider` |
| Aviso · aviso importante (te retan, misión lista) · error de formulario o acción bloqueada | `toast` · `notify` · `error` | ✔ `toast()` según `type` · tú: `sfx.play('notify')` · ✔ `toast.error`, `ModeCard` bloqueada, `setError` |
| Aparece algo con «pop» (insignia, burbuja) · barrido de pantalla · salto entre planetas | `pop` · `whoosh` · `hyperspace` | tú · tú · ✔ transición `'hyperspace'` |
| El jugador elige respuesta | `click` | ✔ `AnswerGrid`, `TrueFalse` |
| Se descubre la respuesta (pausa dramática) | `reveal` | tú (opcional, justo antes de `grid.reveal`) |
| **Acierto** | `correct` con `{ combo: racha }` (sube de tono con la racha) | **tú**, al corregir (`grid.reveal` no suena salvo `sound: true`) |
| **Fallo** | `wrong` (suave, nunca humillante) | **tú**, al corregir |
| La racha entra o sube de nivel | `combo` | ✔ `ComboMeter.set` |
| Segundos normales · últimos 5 s · tiempo agotado | `tick` · `tickUrgent` · `timeUp` | ✔ `TimerRing`/`TimeBar` (`sound: true` = solo urgencia y fin) |
| 3, 2, 1, ¡YA! | `countdown` `{ n }` | ✔ `countdown321()` |
| Pierde una vida | `heartLose` | ✔ `Hearts.set` |
| Usar comodín · congelar · escudo | `powerup` · `freeze` · `shield` | ✔ `PowerupButton.use()` |
| Un rival responde · alguien entra / sale de la sala | `rival` · `join` / `leave` | tú, al llegar el mensaje del WebSocket |
| Emotes: el propio y los de los demás | `emote` `{ em, volume }` | ✔ `ui/emotes.js` (§9.4 ter): el suyo entero, los demás a la mitad y uno cada 2 s |
| Monedas que llegan al contador · lluvia de monedas · gema | `coin` · `coinRain` · `gem` | ✔ `Currency.collect` · tú con `particles.coinRain()` · ✔ `showRewards` |
| XP · barra de XP llenándose · subida de nivel | `xp` · `xpFill` · `levelUp` | ✔ `XpBar.animateTo` y `showRewards` (`xp`, `levelUp`); `xpFill` es para una barra tuya que se llena despacio |
| Estrellas de fin de nivel (1.ª, 2.ª, 3.ª) | `star` `{ index }` | ✔ `Stars.reveal` |
| Cofre: redoble · apertura | `chestDrum` · `chestOpen` | ✔ `showRewards`; en `/cofres`, tú |
| Ruleta girando · se para | `wheelTick` · `wheelStop` | tú: `sfx.wheel(ms, { ticks })` lo hace todo |
| Logro o misión conseguidos · compra · desbloqueo (planeta, objeto) | `achievement` · `buy` · `unlock` | ✔ `showRewards` (logros y objetos nuevos); tú al recoger una misión, comprar o desbloquear fuera de esa secuencia |
| Fin de partida: victoria · derrota · empate | `win` · `lose` (amable) · `draw` | tú, junto con `music.play('victoria', { then: 'menu' })` si ganó |
| Pasar el ratón por algo importante | `hover` | tú (con moderación; muy bajito) |

### 7.2 `music.js`

```js
ctx.music.play('juego');                         // 'menu' | 'juego' | 'jefe' | 'victoria'
ctx.music.play('jefe', { fade: 1.5 });           // funde con la anterior
ctx.music.play('victoria', { then: 'menu' });    // 'victoria' es corta y sin bucle; luego pasa a `then`
ctx.music.stop({ fade: 0.8 });   music.current;  music.tracks;
```

Secuenciador propio: acordes + bajo + arpegio + melodía pentatónica (forma A A' B A'', distinta en cada vuelta) + percusión suave,
con reverberación y eco (la reverberación se prepara medio segundo después del primer clic, para que ese clic no se atasque). `menu` tranquila y espacial; `juego` animada; `jefe` tensa pero divertida; `victoria` fanfarria corta.
La app pone la música según la ruta (§3.4); en pantallas con `music: false` (partida, resultados, sala) decide la vista.

### 7.3 `engine.js`

`audio.unlocked`, `audio.onUnlock(fn)`, `audio.setVolume('sfx'|'music', 0..1)` (lo llaman los ajustes), `audio.supported`, `audio.ready`,
`audio.ctx`, `audio.graph`, `audio.renderOffline(segundos, (t0) => ...)` → `{ buffer, peak, rms }` (pruebas de mezcla).

---

## 8. Efectos (`public/js/fx/`)

```js
import { starfield, particles, shake, flash, floatText, hyperspace } from '/js/fx/index.js';   // o ctx.particles / ctx.fx
```

### 8.1 `particles` (canvas a pantalla completa por encima de todo; no intercepta clics)

Los puntos aceptan un `Element` (su centro) o `{ x, y }` en coordenadas de ventana.

| Función | Opciones |
|---|---|
| `particles.confetti(opts)` | sin punto: lluvia desde arriba; con `{ x, y }` o `{ at: el }`: cañón. `{ count = 90, spread = 75, angle = -90, power = 1, colors }` |
| `particles.starBurst(at, opts)` | explosión de estrellas + onda. `{ count = 14, power = 1, color }` |
| `particles.sparks(at, opts)` | chispas pequeñas. `{ count = 12, color, power = 1 }` |
| `particles.ring(at, opts)` | onda expansiva. `{ color, radius = 120, width = 8, duration = .55 }` |
| `particles.coinRain(opts)` | lluvia de monedas. `{ count = 36, kind = 'coin', duration = 1.6 }` |
| `particles.flyCoins(from, to, opts)` → promesa | **monedas voladoras** hasta un contador. `{ count = 10, kind: 'coin'\|'gem'\|'xp'\|'star'\|'heart', size = 30, duration = .75, stagger = .045, onArrive(i, total), scatter = 70 }` |
| `particles.fireworks(opts)` | fuegos artificiales. `{ bursts = 4, interval = .32, onBurst(i, x, y) }` |
| `particles.clear()` · `particles.count` · `particles.kinds` | |

Con «reducir movimiento» los efectos decorativos no hacen nada y `flyCoins` resuelve al instante llamando a `onArrive`.
Máximo 700 partículas vivas; el bucle solo corre mientras hay alguna.

### 8.2 Pantalla — `screen.js`

- `shake(target = vista actual, { intensity = 7, duration = 380 })`: sacudida suave (al fallar; nunca agresiva).
- `flash({ color = '#fff', opacity = .6, duration = 420 })`: destello a pantalla completa.
- `floatText(texto, at, { color, size: 'sm'|'md'|'lg'|'xl', rise = 70, duration = 1100, icon })`: «+150» que sube y se desvanece.
- `hyperspace({ duration = 900 })` → `{ peak, done }`: salto al hiperespacio. Cambia el contenido en `await hs.peak`.
  Como transición de ruta: `navigate(ruta, { transition: 'hyperspace' })`.

### 8.3 `starfield` (fondo)

Lo arranca `app.js` sobre `#bg-canvas`: 3 capas de estrellas con parallax y centelleo, nebulosas con los colores del tema,
estrellas fugaces y ligero parallax con el ratón. Se pausa con la pestaña oculta y queda estático con «reducir movimiento».
`starfield.setIntensity(0..1)` (atenúalo durante una pregunta si distrae), `starfield.warp(0..1, ms)`, `starfield.setColors([5 colores])`,
`starfield.running`. No pintes fondos opacos en tus vistas: deja ver el espacio.

---

## 9. Arte (`public/js/art/`)

Todo el arte del juego es **SVG generado por código** (sin imágenes, sin librerías): funciones puras que devuelven un
`SVGSVGElement` listo para insertar. Un solo punto de entrada:

```js
import { avatarEl, frameEl, planetEl, bossEl, createMascot, lumiEl, logoEl, appIconEl, icon, listIcons, hasIcon, coinEl, gemEl,
         rocketEl, ufoEl, podiumEl, emptyStateEl, trophyEl, chestEl, wheelEl, medalEl, badgeEl,
         LUMI_MOODS, EMPTY_KINDS, BOSS_MOODS, PLANET_STYLES } from '/js/art/index.js';

card.append(avatarEl(user.equipped.avatar, { size: 72, frame: user.equipped.frame, title: user.username }));
```

`/js/art/art.css` (animaciones, poses de Lumi, bocadillo) ya está enlazado en `index.html`. Galería: `/dev/art.html` y la
sección «Arte» de `#/dev/kit`.

**Dónde usa ya el sistema cada pieza** (no lo repitas): avatar con marco en la barra superior (`chrome`), moneda y gema en
contadores y precios, iconos en la navegación y en cualquier `icon:`, cofres / insignias / Lumi en `showRewards`, Lumi en
`LoadingScreen`, `EmptyState({ kind })`, la explicación de `QuestionCard`, el 404 y la pantalla de error, copa de liga en
`LeagueBadge`, logotipo en el raíl lateral y en el arranque.

### 9.1 Convenciones comunes

| Tema | Regla |
|---|---|
| Dependencias | Los módulos solo dependen de `./core.js` entre sí y de `/shared/catalog.js` (avatares, marcos) y `/shared/constants.js` (ligas). El servidor debe servir `shared/` en `/shared`. No dependen de `public/css` ni de `public/js/core|ui`. |
| CSP | Nunca se escribe `style=""` ni `<style>`: solo atributos SVG y clases de `art.css` (Lumi usa `element.style.setProperty` para sus variables, permitido). |
| `size` | Ancho en px (número), cadena CSS (`'4rem'`) o `null` = sin `width/height` (lo dimensiona tu CSS; el `viewBox` mantiene la proporción). El alto se calcula con la proporción del `viewBox`. |
| `title` | Con `title` el SVG lleva `role="img"`, `aria-label` y `<title>`. Sin él es decorativo (`aria-hidden="true"`). Pon `title` cuando la pieza sea la única que transmite la información (p. ej. avatar sin nombre al lado). |
| `animated` | Activa las animaciones propias (solo `transform`/`opacity`). Por defecto `false`, salvo `planetEl` (`true`) y `createMascot` (siempre vivo). |
| Reducir movimiento | `art.css` anula TODAS las animaciones del arte con `@media (prefers-reduced-motion: reduce)` y con la clase global `.reduce-motion` en `<html>`. Las piezas quedan en su pose de reposo (nada desaparece). |
| Pausar | Clase `.tga-paused` en el `<svg>` o en un antepasado → `animation-play-state: paused` (útil en listas fuera de pantalla). |
| Ids | Cada instancia genera sus `<defs>` con ids únicos (`tga…`): puedes pintar cientos de piezas en la misma página sin colisiones. No clones con `cloneNode` y luego modifiques ids. |
| Clases | Todos los SVG llevan `.tg-art` (`display:inline-block; vertical-align:middle; flex:none; max-width:100%`) más una propia: `.tga-avatar`, `.tga-frame`, `.tga-planet`, `.tga-boss`, `.tg-lumi`, `.tga-logo`, `.tga-appicon`, `.tga-icon`, `.tga-coin`, `.tga-gem`, `.tga-chest`, `.tga-rocket`, `.tga-ufo`, `.tga-podium`, `.tga-empty`, `.tga-trophy`, `.tga-wheel`, `.tga-medal`, `.tga-badge`. |
| Anidar | Un SVG de arte puede ir dentro de otro SVG (así funcionan `podiumEl` y `emptyStateEl`): créalo con `size: null` y ponle `x`, `y`, `width`, `height`. |
| Luz y estilo | Luz arriba‑izquierda, contorno del mismo tono oscurecido (nunca negro), brillo especular blanco, destello de 4 puntas como «firma». Si dibujas algo nuevo, usa los ayudantes de `core.js` (`ink`, `tint`, `shade`, `spark`, `eye`). |
| Fondo | Todo se lee sobre fondo espacial oscuro y sobre fondo claro. Las 4 formas de respuesta (`triangulo`, `rombo`, `circulo`, `cuadrado`) son blancas: van SIEMPRE sobre el color del botón de respuesta. |
| Rendimiento | Avatar ≈ 3–6 kB de DOM (medio 4,3 · máx 5,8), icono ≈ 1 kB, planeta ≈ 9 kB, Lumi ≈ 14 kB, estado vacío ≈ 19 kB. En rejillas grandes usa `animated: false` (o `.tga-paused` fuera de pantalla): un planeta animado mueve 3–5 capas. |

### 9.2 Avatares y marcos — `avatars.js`

```js
avatarEl(idOrDef, { size = 96, frame = null, animated = false, title }) → SVGSVGElement
frameEl(idOrDef, { size = 96, animated = false, title })                 → SVGSVGElement
avatarWithFrame(avatar, frame, opts)                                     → avatarEl(avatar, { ...opts, frame })
AVATAR_SPECIES, AVATAR_EXTRAS, FRAME_STYLES                              // listas soportadas
```

- `idOrDef`: id de `AVATARS` / `FRAMES` (`shared/catalog.js`) o la definición `{ species, colors:[cuerpo, detalle, acento], extra, rarity }` / `{ style, colors, rarity }`. Un id desconocido cae en el primero del catálogo; especie o accesorio desconocidos → `alien` / `ninguno`.
- 28 especies: alien, robot, gato, pulpo, oso, zorro, conejo, pinguino, dragon, buho, panda, dinosaurio, astronauta, leon, unicornio, ninja, mago, pirata, fenix y, para los avatares del Camino de niveles, perro, capibara, estrella, ajolote, tiburon, koala, rana, lobo, narval. 25 accesorios: antena, tres-ojos, casco, bufanda, helice, alas, gafas, corona, antifaz, estrellas, cinta, llamas, cristales, sombrero, parche, capa, ninguno y, del Camino, mandarina, gorra, gafas-sol, auriculares, bicornio, propulsor, anillo, aura.
- 14 estilos de marco (`FRAME_STYLES`): ring, flames, crystals, stars, rainbow, neon, laurel, orbit y, del Camino, comet, paws, gears, pixels, flowers, galaxy.
- El busto va dentro de un medallón circular cuyo fondo se elige solo para contrastar con el cuerpo. `rarity: 'epico'` añade aura y destellos; `'legendario'` añade rayos, aura dorada, destellos y aro de oro.
- **Sin marco** el `viewBox` es `0 0 100 100` y el medallón ocupa todo el lado. **Con marco** (o `frameEl`) es `-15 -15 130 130`: el medallón ocupa el 73 % central y los adornos del marco (llamas, cristales, laurel, órbita…) usan el resto. Para alinear avatares con y sin marco en una lista, dales a los enmarcados `size × 1.3`.
- `frameEl` es transparente por dentro (hueco ≈ 74 % del lado): sirve para enmarcar otra cosa circular.
- `animated`: parpadeo y balanceo suave del personaje, llamas/hélice/destellos del accesorio y animación del marco (neón, órbita, arcoíris…).

```js
avatarEl('michi', { size: 64 });
avatarEl(player.avatarId, { size: 120, frame: player.frameId, animated: true, title: player.name });
frameEl('oro', { size: 96 });
```

### 9.3 Planetas y jefes — `planets.js`

```js
planetEl(packMeta, { size = 160, locked = false, animated = true, face = false, title }) → SVGSVGElement
bossEl(packMeta, { size = 200, mood = 'desafiante', animated = false, title })           → SVGSVGElement
PLANET_STYLES   // ['rings','stripes','continents','spots','gas','craters','crystals','lava','ice']
BOSS_MOODS      // ['desafiante','danado','vencido']
```

- `packMeta`: una entrada de `content/packs.manifest.json` (`{ id, colors:[c1,c2,c3], style, … }`). La textura es determinista por `id` (mismo planeta siempre igual). Estilo desconocido → `spots`.
- `viewBox 0 0 200 200`. La esfera está centrada y mide ≈ 2/3 del lado (radio 66; 54 si lleva anillos) para dejar sitio a anillos, lunas y adornos: si quieres que la esfera mida N px, pide `size ≈ N × 1.5`. **El emoji del planeta no se dibuja**: superponlo tú si lo necesitas.
- `animated` (por defecto `true`): la superficie rota en bucle, las lunas orbitan por delante y por detrás. En mapas con muchos planetas usa `animated: false` en los que no estén en foco.
- `locked`: versión apagada y desaturada con candado dorado (sin animación de superficie).
- `face`: añade una carita simpática al planeta (para selección de mundo o tutorial).
- `bossEl`: guardián del planeta (criatura redondeada con corona, generada con los colores y el estilo del pack). `mood`: `'desafiante'` (ceño travieso), `'danado'` (tirita, gota de sudor, ojo guiñado), `'vencido'` (ojos en X, lengua fuera, bandera blanca, corona caída). Alias: `defiant`, `hurt`/`dañado`, `defeated`. Nunca asusta.

```js
planetEl(pack, { size: 180, title: pack.name });
planetEl(pack, { size: 120, locked: true, animated: false });
bossEl(pack, { size: 220, mood: hp > 0.5 ? 'desafiante' : hp > 0 ? 'danado' : 'vencido', animated: true });
```

### 9.4 Lumi, la mascota — `mascot.js`

**En una pantalla de juego no se usa a Lumi directamente**: `guideEl()` y `createGuide()` (mismas opciones, también en `art/index.js`) pintan al guía que haya elegido quien juega, y `guideMapEl()` le pone el gorro del mapa. `lumiEl`/`createMascot`, solo donde debe salir ella siempre: docs/GUIAS.md §2.3. En las pantallas de preguntas, `perchGuide(ctx, lumi, card, layout.side)` (`ui/guides.js`) lo asoma por la tarjeta cuando no cabe el hueco lateral.

```js
createMascot({ size = 200, mood = 'idle', title = 'Lumi', bubble = 'right', flip = false })
  → { el, svg, mood, setMood(mood, revertMs = 0), say(text, ms?), hush(), setFlip(on), destroy() }
lumiEl({ size = 120, mood = 'idle', animated = false, title }) → SVGSVGElement   // suelto, sin bocadillo
LUMI_MOODS  // ['idle','happy','cheer','think','sad-soft','surprised','wave','sleep','celebrate','point']
```

- `el` es un `<div class="tg-lumi-wrap">` (ancho = `size`, proporción 12:13) que contiene el SVG y el bocadillo; insértalo donde quieras. `svg` es el SVG interno.
- `setMood(mood)` cambia de estado con transición elástica. `setMood('happy', 1500)` vuelve solo al estado anterior a los 1,5 s (ideal para reaccionar a un acierto). Alias: `sad`, `animo`, `alegre`, `pensar`, `celebrar`, `saludo`, `dormir`, `sorpresa`, `senalar`, `reposo`. Desconocido → `idle`.
- Estados: `idle` flota y parpadea · `happy` salta con ojos en arco · `cheer` brazos arriba y estrellitas · `think` mano en la barbilla, mira arriba, puntos suspensivos · `sad-soft` ánimo («casi»), nunca llanto · `surprised` · `wave` saluda · `sleep` zetas · `celebrate` gira y lanza confeti · `point` señala a su izquierda (derecha de la pantalla; usa `flip`/`setFlip(true)` para que señale al otro lado).
- `say(text, ms)` muestra un bocadillo de cómic (`role="status"`, `aria-live="polite"`); devuelve una `Promise` que se resuelve al ocultarse. Sin `ms` dura según la longitud del texto; `ms = 0` lo deja fijo hasta `hush()`. `bubble`: `'right'` (por defecto, a la derecha de la cabeza), `'left'` o `'top'`. El bocadillo sobresale del `el`: deja sitio (≈ 220 px) en ese lado.
- `destroy()` limpia temporizadores y quita el nodo.
- `lumiEl` es la versión estática (pose del estado sin moverse) para sitios pequeños; con `animated: true` se anima igual que la mascota.
- `viewBox 0 0 240 260`. Legible desde 40 px.

```js
const lumi = createMascot({ size: 180, mood: 'wave' });
home.append(lumi.el);
await lumi.say('¡Hola! ¿Jugamos?');
lumi.setMood('idle');
onCorrect = () => lumi.setMood('cheer', 1600);
onWrong = () => { lumi.setMood('sad-soft', 1800); lumi.say('¡Casi! La próxima seguro.'); };
```

### 9.4 bis Emotes — `emotes/` + `/css/emotes.css`

Los dibujos animados que se mandan en las partidas (docs/EMOTES.md; cuáles hay y cuándo valen, `shared/emotes.js`). No salen por `art/index.js`: se importan
directamente. Cargar `emotes/index.js` no baja ningún dibujo: los suyos, los de los guías que salen en ellos y la hoja de estilos se piden al usar el primero.

```js
import { emoteEl, emoteStill, emoteMs, loadEmote } from '/js/art/emotes/index.js';

const e = emoteEl('hola', { title: 'Nora manda: ¡Hola, hola!' });      // 130 px. El nodo, al momento; se rellena y arranca al llegar
bubble.append(e);
if (!await Promise.race([e.ready, wait(400)])) { e.destroy(); bubble.append(EMOTES[old]); }      // no ha llegado, o tarda: el emoji de siempre
await wait(emoteMs('hola')); e.destroy();
```

| | |
|---|---|
| `emoteEl(id, { size = 130, moving = true, title })` | `<svg>` con `.play()` (desde el principio; `false` si se queda quieto), `.still()` (su postura), `.destroy()` (se quita de la página y deja el sitio a otro: **llámalo siempre al acabar**) y `.ready` (promesa: `false` si no existe o no ha llegado; nunca falla). `size: null` lo dimensiona tu CSS. Sin `title` es un adorno |
| `emoteStill(id, { size = 48, title })` | `<img>` en su postura, también con `.ready`: para la rueda, la mochila y el chat. Se dibuja una vez y se guarda |
| `emoteMs(id, { moving })` | lo que hay que dejarlo: vueltas enteras, de 2,8 a 5 s. Quieto, 2,5 s |
| `loadEmote(id)` | lo va pidiendo sin pintar nada; `true` cuando se puede usar |
| `hasEmote(id)` · `EMOTE_IDS` | los que tienen dibujo. `chocados` es el choque entre dos: no se manda, sale al contestar a `choca` |
| `drawEmote(id)` | uno nuevo, en marcha y sin tope. Solo para galerías y láminas |

- **La burbuja**: ponle la clase `em-burbuja` (está en `emotes.css`) al nodo que lo lleva dentro, con tu fondo, tu borde y unos 8 px de aire. Recorta ella, con sus esquinas redondas, y no el
  dibujo: lo que se asoma un instante no se corta antes de llegar al borde. El botón redondo de la rueda también tiene que recortar (`overflow: hidden`): el dibujo es cuadrado.
- **Se mueven cuatro a la vez como mucho**, tres en pantallas de menos de 600 px de ancho o 500 de alto. El que no cabe sale quieto y ahí se queda, aunque luego haya sitio, hasta otro `play()`.
- **«Menos movimiento»**, el del juego o el del aparato: siempre quietos. Con el ajuste «Quietos», pásales `moving: false`.
- **La rueda**: ocho `emoteStill()`, y al pasar el ratón o el foco se cambia esa por un `emoteEl(id, { size: 48 })`. La primera vez cuestan (las ocho, de 0,7 a 1 s en el ordenador de
  pruebas, muy cargado) y después salen al momento: pídelas al entrar en la sala, no al abrir la rueda.
- **Si un archivo no llega** sale el emoji y la próxima vez se vuelve a pedir. En Safari, no hasta que se recarga la página (§4.10 ter).
- Pesan 41 KB comprimidos los 23, en tres archivos (`primeros.js`, `gente.js`, `juegos.js`), la caja de dibujo (`kit.js`) y la hoja.

**Dibujar otro**: una función con su id en uno de los tres archivos (o en uno nuevo) que devuelva `lienzo(id, d, piezas, nombre)`, 260 × 260; su línea en la tabla de `index.js`; su bloque en
`emotes.css`, con prefijo propio y `--t`, lo que dura una vuelta; y `dibujo: 1` en `shared/emotes.js`. **Lo que el CSS deja sin animar es la postura quieta**: la de la rueda, que se tiene que
entender a 48 px, sin leer el nombre. Si la retocas, el movimiento no cambia mientras cada `@keyframes` que mueva esa pieza diga su principio y su final (lo vigila el test). Las reglas para que en Safari se vea igual están en la cabecera de `kit.js`; con las 320 piezas y los 40 movimientos como mucho, las vigila
`tests/unit/emotes-dibujos.test.js`. Para verlo: `/dev/emotes.html?emote=hola&px=260`, y despacio con `&t=0,0.1,0.2,0.3`.

### 9.4 ter La rueda y la burbuja — `ui/emotes.js` + `/css/emotes-sala.css`

Las mismas para todas las salas. Se importan directamente, no salen por `ui/index.js`. La hoja va detrás de `views/sala.css`.

| | |
|---|---|
| `roomEmotes(sala, { variant, anchor, avoid, soft, quiet, faceOf })` | las dos, enganchadas a una sala: `{ el, show(msg), tap(id), muteButton(id), destroy() }`. Es lo que hay dentro de `roomTray` (Trivial, duelos y crucigramas, `views/sala/comun.js`), `EmoteBar` (`views/viaje-sala/comun.js`) y `emoteBar` (Clásicos, `views/clasicos/comun.js`). `sala`: `{ you, people(), emote({ viejo, id, to }), phrase(i), mute(id, sí), on(fn) → quitar }` |
| `EmoteWheel({ variant, wheel, moment, now, quiet, onEmote, onPhrase })` | solo la rueda: un nodo con `.update({ wheel, moment })`, `.close()` y `.destroy()`. `variant`: `bar` (los ocho en fila y «Frases»), `compact` (un botón redondo que la abre) o `panel` (sin botón, para la ventana que pone cada mesa). Sin `wheel`, los de quien juega; con `null`, los emojis de siempre. `onEmote(emote)` recibe `{ viejo, id }`, y con los emojis no hay `id` |
| `emoteBubbles({ anchor(id), name(id), me(), muted(id), avoid, soft, quiet, moment(), clap(id), big, look, make, one })` | solo las burbujas: `{ show(msg), clear(id), destroy() }`. Una por persona, y la nueva quita la anterior. `show` recibe el mensaje tal cual llega y dice si lo ha enseñado |
| `emotesSwitch(fn)` | `fn(encendidos)` ahora y cada vez que cambia el interruptor del Panel → quitar. Las tres de arriba ya lo usan; es para el botón que ponga cada mesa |
| `prepareEmotes()` | va pidiendo los dibujos en un momento tranquilo. Lo llaman las burbujas al nacer |
| `tableSends(emote)` | `{ onEmote, onPhrase }` para las mesas de Clásicos, que mandan el emoji o la frase tal cual |
| `emoteText(msg)` | el emoji o la frase de un mensaje, o `null` |

- **Cuándo se puede mandar cada uno** lo dicen `valeAhora()` y `fraseVale()` (`shared/emotes.js`) con `you.moment`. La rueda no tiene reglas suyas: apaga con `aria-disabled` lo que ahora no vale y lo
  vuelve a encender sola al pasar `moment.hasta`. Sin `moment` (un servidor anterior) no apaga nada. Con `moment.solo`, en Dibuja y adivina, lo que no vale no sale, y se añaden los tres ánimos que tiene todo el mundo.
- **Dónde va la burbuja.** Pegada a `anchor(id)`, que es **la cara, no la ficha entera**. Nunca encima de un botón, un campo o lo que diga `avoid`: selectores de lo que hace falta para jugar (o una función que los da, si
  cambia con la pantalla). `soft`, igual, es lo que mejor no tapar: el marcador, los puntos, las filas de una clasificación. Se respeta si hay sitio; si no, la burbuja
  sale pequeña. Si junto a la cara no cabe, va a un hueco cercano; si no hay ninguno, encoge, se tumba y tapa lo menos posible. El nombre lo lleva siempre. Mira cada 0,4 s si ha cambiado lo de debajo. **Al hacer una pantalla nueva, pon en `avoid` la pregunta, el tablero, la mano y el reloj.**
- **El dibujo tiene 0,4 s para llegar.** Si no llega, sale el emoji que trae el mensaje, y también si `em` no se conoce o no viene.
- **`quiet()`**: `true` donde no puede sonar (la sala de clase, una pregunta con sonido). Lo de no pisar la lectura en voz alta ya lo mira.
- **`tap(id)`** es un botón invisible que va dentro de la ficha de una persona (con `position: relative`) y abre «No ver los emotes de…». `muteButton(id)`, el mismo botón para una ventana que ya exista, como la de echar.
  Si el servidor no conoce el mensaje, desaparecen los dos.
- **Llama a `destroy()`** al irte de la pantalla: tiene un temporizador y burbujas en marcha.
- **Medidas**: `.sala-tray--compact` es una tira junto al botón desde 48 rem, para no tapar las respuestas en los portátiles, y el círculo por debajo. Si tu botón está en otra esquina, cambia el sitio de `.sala-tray__body` en la hoja de tu sala, con la misma especificidad.
- **Los ocho de cada cual**: `myWheel()` y `saveWheel(ids)`, y `onWheel(fn)`, que avisa al guardarla (así cambia la que esté a la vista en un final), de `online/emote-wheel.js`. Sin cuenta o con un servidor anterior, los de entrada.

### 9.5 Logotipo e icono de la app — `logo.js`

```js
logoEl({ size = 480, variant = 'horizontal', animated = false, brand = 'multi', title }) → SVGSVGElement
appIconEl({ size = 128, maskable = false, title })                                             → SVGSVGElement
```

- `logoEl`: lettering propio dibujado con trazos (no depende de ninguna fuente). `brand: 'multi'` es el de la web y `'trivi'`, el del juego de preguntas (lo lleva su menú); sin `title` dice su nombre. `variant: 'horizontal'` (≈ 4,8:1) o `'stacked'` (dos líneas, ≈ 1,7:1). `size` es el ANCHO. `animated`: las letras entran rebotando una a una y luego se mecen; la estrella destella y el planeta se balancea.
- `appIconEl`: icono cuadrado (`viewBox 0 0 512 512`), Lumi como planeta con anillo. `maskable: true` → fondo a sangre y motivo dentro de la zona segura.
- Archivos generados (definitivos) en `public/icons/`: `icon.svg` (favicon), `logo.svg` (logotipo horizontal estático: lo usa el telón de arranque de `index.html` como `<img>`), `icon-192.png`, `icon-512.png`, `icon-maskable-192.png`, `icon-maskable-512.png` y `apple-touch-icon.png` (180, sin transparencia). Se regeneran con `node tools/gen-art-icons.mjs [puerto]` (con `tools/dev-static.mjs` en marcha en ese puerto).

### 9.6 Iconos, moneda y gema — `icons.js`

```js
icon(name, { size = 24, mono = false, color, title, open = false }) → SVGSVGElement
listIcons() → string[]      hasIcon(name) → boolean
coinEl({ size = 64, animated = false, title }) → SVGSVGElement     // moneda grande ilustrada
gemEl({ size = 64, animated = false, title })  → SVGSVGElement     // gema grande ilustrada
```

- Trazo grueso redondeado y relleno a dos tonos, `viewBox 0 0 24 24`. Cada icono tiene su color propio; `color` lo sustituye. `mono: true` lo pinta con `currentColor` (para botones de un solo color o estados deshabilitados). Nombre desconocido → icono `ayuda`.
- `open` solo afecta a los cofres (`cofre-*`): versión abierta.
- **En los componentes no hace falta llamar a `icon()`**: pasa el nombre (`Button({ icon: 'tienda' })`, `Panel({ icon: 'misiones' })`, `toast(msg, { icon: 'candado' })`).
- Nombres canónicos (todos a la vista en la sección «Arte» de `#/dev/kit`):
  `moneda, gema, estrella, estrella-vacia, trofeo, corazon, corazon-vacio, rayo, reloj, cronometro, candado, candado-abierto, check, cruz, flecha-derecha, flecha-atras, flecha-arriba, flecha-abajo, ajustes, sonido-on, sonido-off, musica-on, musica-off, altavoz-voz, microfono, casa, jugar, tienda, mochila, misiones, logros, ranking, amigos, perfil, online, sala, clase, aventura, calendario, cerebro, ruleta, regalo, fuego, escudo, 50-50, copo, x2, saltar, siguiente, pausa, editar, borrar, anadir, compartir, copiar, info, ayuda, salir, adultos, robot, corona, bandera, descargar, subir, buscar, recargar, menu, ojo, ojo-off, sin-conexion, pantalla-completa, planeta, triangulo, rombo, circulo, cuadrado, cofre-madera, cofre-plata, cofre-oro`
- Alias: `xp→estrella`, `coleccion→mochila`, `medalla→logros`, `podio→ranking`, `globo→online`, `llave→sala`, `pizarra→clase`, `cohete→aventura`, `repaso→cerebro`, `racha→fuego`, `tijeras|cincuenta→50-50`, `congelar→copo`, `doble→x2`, `añadir|mas→anadir`, `cerrar→cruz`, `escudo-familia→adultos`, `bot→robot`, `bandera-equipo|equipo→bandera`, `vida→corazon`, `flecha-izquierda|atras|volver→flecha-atras`, `coin→moneda`, `gem→gema`, `star→estrella`, `lupa→buscar`, `papelera→borrar`, `lapiz→editar`, `engranaje→ajustes`, `reintentar→recargar`, `voz→altavoz-voz`, `play→jugar`, `home|inicio→casa`, `cofre→cofre-madera`.
- Comodines por id de `POWERUPS`: `fifty→50-50`, `freeze→copo`, `double→x2`, `shield→escudo`, `skip→saltar`. Es decir: `icon(powerup.id)` funciona.
- Formas de respuesta: `triangulo`, `rombo`, `circulo`, `cuadrado` (blancas, sin contorno; sobre el color del botón).
- `coinEl` / `gemEl`: para contadores grandes, recompensas y tienda (`animated`: la moneda gira de canto de vez en cuando, la gema late y destella). Los contadores (`Currency`, `Price`, `RewardChips`) ya las usan; no hace falta ponerlas a mano.

```js
btn.append(icon('ajustes', { size: 28, title: 'Ajustes' }));
chip.append(icon('moneda', { size: 22 }), String(coins));
disabledBtn.append(icon('jugar', { mono: true }));
reward.append(coinEl({ size: 96, animated: true }));
```

### 9.7 Escenas — `scenes.js`

```js
rocketEl({ size = 200, animated = false, title, colors = ['#FFFFFF','#FF5D73','#4CC9F0'], flame = true })
ufoEl({ size = 200, animated = false, title, color = '#8B5CF6', beam = true })
podiumEl({ first, second, third, size = 360, animated = false, title })
emptyStateEl(kind, { size = 220, animated = false, title })        EMPTY_KINDS
trophyEl(leagueId, { size = 160, animated = false, title })
chestEl(chestId, { open = false, size = 160, animated = false, title })
wheelEl(sectors, { size = 320, animated = false, title })  → svg con .rotor, .angleFor(i), .sectorCount
medalEl(tier, { size = 96, animated = false, title })
badgeEl(emoji, tier, { size = 96, locked = false, animated = false, title })
```

| Pieza | viewBox (proporción) | Notas |
|---|---|---|
| `rocketEl` | `0 0 200 240` | Apunta hacia arriba; gíralo con CSS en un contenedor para ponerlo en diagonal. `colors`: [cuerpo, morro/aletas, cristal]. `animated`: llama viva y flotación. `flame: false` lo deja aparcado. |
| `ufoEl` | `0 0 220 200` | Platillo con pasajero menta. `beam: false` quita el rayo. `animated`: luces alternas, flotación y rayo pulsante. |
| `podiumEl` | `0 0 360 296` | `first/second/third`: nodos (lo normal: `avatarEl(id, { size: null, frame })`). Sin nodo dibuja un hueco punteado con «?». Con `first` aparece una corona flotante. |
| `emptyStateEl` | `0 0 260 200` | Lumi en una «ventana al espacio» con un objeto alusivo. `kind`: `amigos` (saluda, siluetas con +), `misiones` (contento, lista completa), `conexion` (ánimo, wifi tachado), `resultados` (pensando, lupa y ?), `coleccion` (señala la mochila), `ranking` (anima, podio), `error` (sorpresa, platillo averiado), `generico`. Alias: `sin-amigos`, `sin-misiones`, `sin-conexion`/`offline`, `sin-resultados`/`buscar`, `inventario`, `clasificacion`, `fallo`, `vacio`. Pon tú el texto debajo. |
| `trophyEl` | `0 0 200 220` | `leagueId`: id de `LEAGUES` o la definición. La copa toma el color de la liga y gana adornos con el rango: bronce (lisa) → plata (destellos) → oro (laurel) → platino (alas, halo, gemas) → diamante (diamante flotante) → leyenda (corona, rayos, degradado). Legible a 32 px. |
| `chestEl` | `0 0 200 180` | `chestId`: `'wood' | 'silver' | 'gold'` (ids de `CHESTS`; alias `madera`, `plata`, `oro`). `open: true` muestra el tesoro con resplandor. `animated`: cerrado se sacude de vez en cuando y late el cierre; abierto pulsa el resplandor. Para la apertura: sustituye el nodo cerrado por el abierto (con un `scale` de rebote en tu contenedor). |
| `wheelEl` | `0 0 400 430` | Ver abajo. |
| `medalEl` | `0 0 120 150` | `tier`: `'bronce' | 'plata' | 'oro'` (alias `bronze/silver/gold`, `3/2/1`). Muestra el puesto (3, 2, 1). `animated`: se balancea colgada de la cinta. |
| `badgeEl` | `0 0 120 130` | `emoji`: nombre de `icon()` (preferido: `'fuego'`, `'cerebro'`, `'estrella'`…) o emoji del logro. `tier`: `'bronce' | 'plata' | 'oro'` (borde metálico + cinta con 1/2/3 estrellas) o `null` (insignia violeta sin nivel). `locked: true`: gris, símbolo apagado y candado. |

#### Ruleta

```js
const sectors = [
  { label: '50', icon: 'moneda' }, { label: '1', icon: 'gema' }, { label: '100', icon: 'moneda' }, { label: '50/50', icon: 'fifty' },
  { label: '200', icon: 'moneda' }, { label: '3', icon: 'gema' }, { label: 'x2', icon: 'double' }, { label: 'Cofre', icon: 'cofre-oro' },
];
const wheel = wheelEl(sectors, { size: 360, animated: true, title: 'Ruleta diaria' });
host.append(wheel);
// girar hasta el sector ganador `i` (lo decide el servidor): 5 vueltas + ángulo del sector
let turns = 0;
function spinTo(i) {
  turns += 5;
  wheel.rotor.style.transition = 'transform 4s cubic-bezier(.12,.72,.1,1)';
  wheel.rotor.style.transform = `rotate(${turns * 360 + wheel.angleFor(i)}deg)`;
}
```

- `sectors`: array (normalmente 8; admite otros tamaños) de `{ label?, icon?, color? }`. `icon` puede ser un nombre de `icon()` o un emoji. Colores alternos por defecto; `color` los fuerza. Etiquetas cortas (≤ 5 caracteres) se leen mejor.
- En reposo el sector 0 queda centrado bajo el puntero (arriba) y siguen en sentido horario. `wheel.angleFor(i)` = grados (0–359) que dejan el sector `i` bajo el puntero. El puntero, el aro y el buje no giran.
- La ruleta **no gira sola**: rota `wheel.rotor` (un `<g>` cuyo origen de transformación es su centro). Con «reducir movimiento», aplica la rotación final sin transición.
- `animated`: solo parpadean las bombillas del aro.

#### Ejemplos

```js
podiumEl({ first: avatarEl(a.avatar, { size: null, frame: a.frame }), second: avatarEl(b.avatar, { size: null }), third: avatarEl(c.avatar, { size: null }), size: 420, animated: true });
empty.append(emptyStateEl('amigos', { size: 240, animated: true }));
leagueChip.append(trophyEl(leagueFor(trophies).id, { size: 40 }));
modal.append(chestEl('gold', { size: 220, open: true, animated: true }));
list.append(badgeEl(ach.emoji, ach.tier, { size: 72, locked: !ach.done, title: ach.name }));
```

### 9.7 bis Rangos y premios del Camino de niveles — `ranks.js`

```js
rankEl(levelOrRankId, { size = 48, level = false, animated = false, title }) → SVGSVGElement | null
prizeEl(prize, { size = 96, animated = false, title })                        → SVGSVGElement
RANK_EMBLEMS                                                                  // motivos de insignia soportados
```

Los rangos y los premios están en `/shared/levels.js` (docs/NIVELES.md §4); aquí solo se dibujan. Los dos devuelven un SVG
cuadrado (`viewBox="0 0 100 100"`), con las clases `.tga-rank.tga-rank--<id del rango>` y `.tga-prize.tga-prize--<type>`.

- `rankEl(23)` es la insignia del rango de ese nivel (Piloto) y `rankEl('piloto')` la de ese rango. Con un nivel no numérico
  (`null`: invitados) o un id desconocido devuelve `null`. Cada rango cambia de silueta y de color (los de `RANKS[i].colors`):
  se distinguen a 20 px, también en gris.
- `level: true` añade abajo la chapa con el número del nivel dado (`level: 27` pone ese número). Se lee de 32 px para arriba;
  con un `size` en px menor de 28 no se dibuja. Si el tamaño lo pone tu CSS (`size: null`), no la pidas en insignias pequeñas.
- `title`: por defecto «Nivel 23 · Piloto» (si se dio un nivel o un número) o «Rango Piloto». Con `''` o `null` es decorativa.
- `animated` solo se nota en Supernova y Leyenda (destellos).
- `prizeEl` recibe un premio de `levelPrizes` / `nextPrize`: `avatar` → su avatar · `frame` → el marco con una silueta dentro ·
  `theme` → una pantallita con sus cinco colores · `title` → cinta del color de su rareza con la corona · `coins` → bolsa de
  monedas (cinco tamaños: hasta 149, 150, 250, 400 y 1000) · `gems` → montón de gemas (una por gema, hasta diez) ·
  `powerups` → una carta con su icono, o un abanico si es un lote, y «×N» · `chest` → su cofre · `planet` → el planeta de
  `prize.pack`, o uno con interrogación si no lo trae. `title` es por defecto `prize.text`; con `''` o `null`, decorativo.

```js
fila.append(rankEl(user.level, { size: 20 }));                          // junto a un nombre (invitados: null, no añade nada)
cabecera.append(rankEl(me.level, { size: 44, level: true }));           // con el número de nivel
casilla.append(prizeEl(levelPrizes(n, { packs }).main, { size: 72 }));  // el premio de un nivel del Camino
```

### 9.8 `core.js` (por si necesitas dibujar algo nuevo con el mismo estilo)

`el, g, P, C, E, R` (constructores SVG; relleno `null` = sin relleno, `undefined` = hereda del `<g>`), `stroke(color, ancho, más)`, `root(viewBox, { size, title, cls })`, `defs()` → `{ el, lin(stops, x1, y1, x2, y2, user), rad(stops, cx, cy, r, user), clip(forma), sym(nodo) }` (devuelven `url(#id)` con id único), `use(id)`, color: `tint, shade, ink, mix, lum, withL, hsl, fromHsl, rgb, hex`, azar determinista: `hash, rng(semilla)`, formas: `starD, sparkD, spark, polar, eye, cheeks`, `resolve(lista, idODef)`, `uid()`.

Regla de animación: una clase de animación nunca va en un nodo que tenga atributo `transform`; envuélvelo (`<g transform="…"><g class="tga-…">…`).

Utilidades de `art.css` reutilizables dentro de tus propios SVG: `tga-twinkle` (destello), `tga-float`, `tga-bob`, `tga-beat`, `tga-pulse`, `tga-pulse-soft`, `tga-wob`, `tga-pop`, `tga-spin-slow|mid|self`, retardos `tga-d1…tga-d5`, `tga-paused`.

### 9.8 bis Escalera estelar — `escalera.js` + `escalera.css`

No sale por `art/index.js`: se importa directamente, y sus animaciones (clases `tga-esc-*`) van en su propia hoja.

```js
import { ladderIcon, ladderCardEl, rungEl, stationEl, summitEl, climberEl, lifelineIcon, citizenEl, crowdEl, recordMedalEl,
         recordTier, CITIZENS, LADDER_SFX, LADDER_LUMI, LADDER_ART_CSS } from '/js/art/escalera.js';
await useCss(LADDER_ART_CSS);
```

| Pieza | Qué es | Dónde se usa |
|---|---|---|
| `ladderIcon({ size })` | icono del modo (48×48) | cabeceras, chips, Ayuda, Panel del profe |
| `ladderCardEl({ size, animated })` | ilustración de la tarjeta (200×200) | «Jugar»: `modeArt('ladder', { card: true })` |
| `rungEl({ lit, current })` · `stationEl({ lit })` · `summitEl({ lit })` | peldaño, estación (5 y 10) y cima (15); 96 de ancho los tres | `LadderPanel` y `LadderMini`. **`lit` y `current` cambian el dibujo**: se vuelve a pedir la pieza, no basta con una clase |
| `climberEl({ animated })` | la nave que marca por dónde vas | escalera, barra plegada, resultados |
| `lifelineIcon(id, { used })` | `half`, `crowd`, `lumi` | botones de los comodines, preparar, Ayuda, resultados |
| `citizenEl(i, { mood })` · `crowdEl({ mood, moods })` | los seis habitantes de la galaxia, sueltos o en su grada | `CrowdPanel` usa `citizenEl` (`crowdEl` queda disponible) |
| `recordMedalEl({ step })` · `recordTier(step)` | medalla del récord: bronce 1-4, plata 5-9, oro 10-14, cima 15 | `recordIcon('ladder', rec)` de `modos/comun.js`: tarjeta de «Jugar», preparar y resultados |
| `LADDER_SFX` · `LADDER_LUMI` | efecto de `sfx.js` y gesto de Lumi de cada momento | `escalera/juego.js` |

Contrato completo: `docs/ESCALERA.md` §4.13. Galería: `/dev/art.html?only=escalera`.

### 9.9 Tamaños recomendados

| Pieza | Dónde | Tamaño |
|---|---|---|
| Avatar | fila de lista / clasificación · tarjeta de jugador · perfil y resultados | 40–48 · 64–84 · 120–160 px (con marco: × 1,3) |
| Planeta | chip de categoría · tarjeta · mapa de campaña · decorado de un `Stage` | 30 · 96–140 · 140–200 · 300–420 px (recortado por el marco) |
| Lumi | explicación / avisos · junto a un texto · protagonista | 54 · 110–140 · 170–220 px |
| Icono | texto y chips · botones · navegación · casillas de misión | 1.3em (`artIcon`) · lo pone el botón · 32–37 px · 32 px |
| Cofre / copa / insignia | fila · tarjeta · momento de premio | 40–64 · 84–120 · 160–240 px |

---

## 10. Composición de pantallas

Dos maquetas completas marcan el nivel y la estructura. **Ábrelas y léelas** (`public/js/views/dev-maqueta-*.js`,
`public/css/views/dev-maquetas.css`): tu pantalla debe poder ponerse al lado sin desentonar.

### 10.1 Pantallas del centro del juego (con cromo) — modelo `#/dev/maqueta-inicio`

```
[raíl]  [ barra superior: jugador · días · avisos · monedas · gemas ]         ← lo pone la app (chrome: 'hub')
        ┌────────────── Stage (héroe) ─────────────┐  ┌─ Panel ─────────┐
        │ Lumi | título + bocadillo                 │  │ Recompensa diaria│
        │ [ ¡JUGAR! ]            [próximo destino]  │  │ DailyStrip       │
        └───────────────────────────────────────────┘  ├─ Panel ─────────┤
        [ModeCard] [ModeCard] [ModeCard] [ModeCard]     │ Misiones de hoy  │
                                                        │ MissionRow × 3   │
```

- Raíz `section.view--wide` con una rejilla: `minmax(0, 1fr) minmax(19.5rem, 23rem)` desde 68,75rem (1100 px); por debajo, una
  columna (entre 44 y 68,75rem los paneles laterales van de dos en dos). Separación entre bloques `--sp-5`.
- **Una zona protagonista por pantalla** (un `Stage` o una cabecera `ScreenHeader` + contenido), **una acción principal**
  (el único botón `primary` grande) y lo demás en paneles `glass` y tarjetas.
- A 1366×768 quedan ~1264×704 px útiles: lo importante (acción principal, 4 modos, premio del día) **cabe sin desplazarse**.
- Tarjetas de modo: 4 por fila desde 44rem, 2 por fila en móvil. Deja 1,4–1,9rem de separación vertical por el arte que sobresale.
- Paneles laterales con `pad: 'sm'`, título con icono y, como mucho, una acción terciaria (`LinkButton`).
- El hueco de la barra superior (`ctx.chrome.setExtra([...])`) es para 1–2 píldoras de la pantalla (días que ha venido, avisos); límpialo al salir.
- Las pantallas interiores (tienda, colección, misiones…) empiezan con `ScreenHeader({ title, icon, back })` y siguen con
  `Tabs` / rejilla `.grid.grid--auto` de `Card` / lista de filas. Ancho: `.view` (72rem) o `.view--wide` (92rem) para rejillas.

### 10.2 Pantallas de partida (pantalla completa) — modelo `#/dev/maqueta-partida`

```
[⏸ 4/10 ▬▬▬▬▭▭▭▭▭▭]            ( 20 )            [🔥 3 racha] [★ 345 puntos]      ← GameHud
              ┌──────────────── QuestionCard ────────────────┐
              │ [planeta · categoría] [dificultad]           │
              │        ¿Enunciado de la pregunta?        (🔊) │
              └───────────────────────────────────────────────┘
              [▲ respuesta A        ] [◆ respuesta B        ]                      ← AnswerGrid
 (Lumi)       [● respuesta C        ] [■ respuesta D        ]
                    [ comodines ]   →  tras corregir:  [ Siguiente ]
```

- Usa `GameLayout({ hud, main: [card, grid], bottom: [PowerupBar, botonSiguiente], side: lumi.el })`: ya resuelve anchos,
  centrado vertical en pantallas altas, pantallas bajas (§6.18 bis) y móvil (respuestas en una columna, HUD compacto).
- **Secuencia al responder** (la misma en todos los modos; ver el archivo de la maqueta):
  1. `onSelect` → parar el reloj; pausa dramática de ~450 ms (la elegida late).
  2. `grid.reveal({ correct, chosen })`.
  3. Acierto: `sfx.play('correct', { combo })` · `showVerdict(true, { points, bonus, at: card })` · `combo.set(n)` ·
     `progress.mark(i, true)` · `score.add(points, { from: grid.buttons[i] })` · Lumi `'cheer'` (o `'celebrate'` con racha ≥ 5).
     Fallo: `sfx.play('wrong')` · `fx.shake(card, { intensity: 5 })` · `showVerdict(false, { at: card })` · `combo.set(0)` ·
     `progress.mark(i, false)` · Lumi `'sad-soft'`. Tiempo agotado: `sfx.play('timeUp')` · `showVerdict(null, { at: card })`.
  4. ~600 ms después: `card.showExplanation(texto, { correct })`, se cambia la bandeja de comodines por «Siguiente»
     (con el foco puesto; `Enter` avanza).
- Atenúa el fondo durante la partida: `ctx.fx.starfield.setIntensity(.55)` (y vuelve a `1` en `onCleanup`).
- Pausa / salida siempre con `confirmDialog` (y `ctx.setLeaveGuard` en partidas reales). `Escape` = pausa.

#### Escalera estelar (modo `ladder`) — `js/views/escalera/` + `css/views/escalera.css`

Contrato del modo en `docs/ESCALERA.md` (§4.12 las pantallas). No tiene ruta: entra por `#/partida`, y `partida.js`, en cuanto sabe
que la partida es una Escalera, entrega la pantalla (su nodo raíz, la partida y los planetas ya cargados) a
`ladderGame(ctx, { root, state, packs, from, body, whenShown })` de `views/escalera/juego.js`. Los módulos van en subcarpeta porque
el servidor solo sirve `/js/views/<archivo>.js` con `?v=` (los de las subcarpetas se importan sin él).

```
[⏸ 7/15 ▬▬▬▬▬▬▭▭▭…]     ESCALERA ESTELAR · sin reloj        [🪙 32 llevas]      ← GameHud (sin anillo)
 (Lumi) «Si aciertas esta, llegas a una estación espacial.»                     ┌─ Escalera estelar ─┐
 ┌──────────────── QuestionCard ────────────────┐                               │ 15 ★ La cima   225 │
 │ [planeta] [dificultad] [Peldaño 7: 40 monedas]│                               │ …                  │
 │          ¿Enunciado de la pregunta?       (🔊) │                               │ 10 ⛭ Estación   75 │
 └────────────────────────────────────────────────┘                             │ 7  ahora        40 │ ← el que se juega
 [ el público: 4 barras con número y forma ]   (solo si se ha usado)            │ 6 🚀            32 ✓│ ← la nave, en el último superado
 [▲ respuesta 1 ] [◆ respuesta 2 ]   ← AnswerGrid({ mark: true })               │ 5  ⛭ Estación   25 ✓│
 [● respuesta 3 ] [■ respuesta 4 ]                                              │ …   Salida         │
 [Mitad][El público][Llamada a Lumi]  [¡Confirmo!]  [Me planto]                 │ Te llevas seguro 25│
                                                                                └────────────────────┘
```

| Archivo | Qué es |
|---|---|
| `escalera/juego.js` | la partida: fases `intro → question (sin marcar \| marcada) → sending (suspense) → feedback → ended`; red con reintentos, `resync` con lo que diga el servidor, pausa, plantarse y guarda de salida (salir con algún peldaño es plantarse y lleva a resultados) |
| `escalera/escalera.js` | `LadderPanel(game.ladder)` (15 peldaños, estaciones, cima y la nave; `update`, `set`, `climbTo(n)`, `fallTo(n)`), `LadderBar({ onOpen })` (plegada: «Peldaño 6 · llevas 32 · ahora 40 · estación 25») y `LadderMini` (para resultados) |
| `escalera/publico.js` | `CrowdPanel()`: `show(votes, { eliminated, animate, sfx })`, `clear()`. Cada barra lleva el número y la forma de su botón, y el dato va escrito para lectores de pantalla («La 2, rombo: 61 de cada 100») |
| `escalera/pausa.js` | `openLadderPause(ctx, { ladder, canWalk })` → `'resume' \| 'walk' \| 'leave'` |
| `escalera/textos.js` | todas las frases (Lumi, comodines, avisos de plantarse y de salir, barra, reglas de «preparar») |
| `resultados/escalera.js` | `LadderResult(summary)` (el bloque del modo), `describeLadder(summary)` y `ladderResultCss()` |

- **Elegir y confirmar**: marcar es solo del cliente (se recuerda en `sessionStorage` junto al `seq`, en la memoria de
  `partida/memoria.js`); `«¡Confirmo!»` hace `grid.commit()` y `POST …/answer`. El suspense son `LADDER.suspenseMs[tramo]` contados
  desde el toque (con «menos movimiento», ninguno); mientras, la pantalla lleva `.is-suspense`.
- **Comodines** (`POST …/lifeline`): tres botones `.esc-aid` con `lifelineIcon` (gastado = apagado, nombre tachado y «Ya gastado.»
  en su `aria-label`). Lo que enseñaron se repinta al recargar desde `question.lifelines`: «Mitad» tacha (`grid.eliminate`), «El
  público» es el `CrowdPanel`, y la respuesta de Lumi se queda fija en su bocadillo (`.is-call`) hasta confirmar; si dice cuál es,
  el botón se resalta (`.esc-hinted`, «Lumi dice que es esta») pero no se marca.
- **Dónde va la escalera**: a la derecha con `(min-width: 64rem) and (orientation: landscape)`; en el resto, plegada en la barra,
  que abre la escalera entera en un modal (`.esc-sheet`). `game.ladder.coinsLeftToday` recorta lo que se promete («hoy no caben
  más en tu hucha»).
- **Teclado**: 1-4 marcan (la misma otra vez, la quita; el foco pasa a «¡Confirmo!»), Intro o Espacio confirman y pasan a la
  siguiente (sobre la respuesta marcada, la confirman), Esc o P abren la pausa. Lectura en voz alta: la pregunta y solo las
  respuestas en pie, el público («de cada 100»), lo que dice Lumi, y los avisos de plantarse y de salir. Tras gastar un comodín con
  el teclado, el foco pasa a la primera respuesta en pie.
- **Partida a medias**: «Dejarla» en `modos.js` dice el peldaño y el premio con `overview.current.ladder` (`{ step, coins }`) y el
  mismo texto que el aviso de salir (`leaveDialog`); si había algún peldaño, enseña los resultados. Al reanudar ya corregida en otro
  dispositivo, las tachadas salen de `lastQuestion.eliminated`.
- **La partida en curso se pide con la versión de las pantallas**: `GET /games/current` lleva `views: VIEWS_VERSION` (`partida.js`,
  `escalera/juego.js` y `core/launch.js`). Sin ella, con una Escalera a medias el servidor contesta `client_outdated`: así una pestaña
  anterior que ya tenía la pantalla de partida en memoria enseña «Hay una versión nueva del juego» en vez de pintarla mal.
- **Todas las jugadas llevan `gameId`** (`call` en `partida.js` y en `escalera/juego.js`; «Dejarla» de `modos.js` y «Empezar otra» de
  `core/launch.js`), y `abandon` lleva además `views: VIEWS_VERSION`. Con `not_current` la pantalla se pone al día (`resync`); si la
  partida en marcha es otra, pasa a ella con un aviso.
- **Que quepa** (`fit()` en `escalera/juego.js`): mide `scrollHeight` frente al alto de la ventana y sube `data-fit` (1-3) en `.esc`
  hasta que la pregunta entera cabe; los estilos de cada paso están en `escalera.css` («Si no cabe, la pantalla se recoge por
  pasos»). En el paso 2 el público pasa a barras tumbadas en dos filas (`--axis: x` le dice a `publico.js` en qué eje animarlas).
  En móviles pequeños, al marcar una respuesta la página baja hasta «¡Confirmo!» (`revealConfirm`). **No se mide mientras la
  pantalla está entrando** (`shown`): su animación de entrada la hace medir unos píxeles de más y, al recargar con la pregunta a la
  vista, la dejaba recogida del todo sin hacer falta; se mide al terminar (`onShow` → `fitSoon(true)`).
- **Lo nuevo de `/shared/constants.js` se pide con `import * as`** en `modos/comun.js` y `escalera/textos.js` (con valores de
  relleno si falta): esos dos archivos cuelgan de piezas que otras pantallas reparten con `import()` (`mis-clases/…`,
  `adultos/info.js`), y esas piezas llegan nuevas a una pestaña abierta con la versión anterior, que tiene en memoria un
  `constants.js` sin la Escalera. Pedido por su nombre, allí no se abrían. Las pantallas del modo (`escalera/juego.js` y demás) sí
  lo piden por su nombre: solo se llega a ellas desde pantallas con versión.
- **Avisos**: al salir con «atrás», el guardián de salida cierra antes cualquier otro aviso abierto (`closeAllModals`: el de «Me
  planto», la escalera entera, la pausa), para que no queden dos apilados.
- **Altavoz de la tarjeta** (`escalera.css`): en móvil va a la izquierda; en pantallas anchas, al corregir (`.partida.is-next`) se
  aparta a `right: 3rem` para no tapar la insignia ✓/✗ de la respuesta de la derecha (con la imagen al lado se queda en su sitio).
- **Lo que hay a la vista** (`nowQ`, `viewL()`): cabecera, escalera y barra pintan la pregunta sin corregir que hay en pantalla; al
  leer la corrección de la N siguen en N aunque `game.ladder.question` ya sea N + 1. `barParts` / `barLabel` (`textos.js`) tienen
  tres formas: pregunta a la vista, leyendo la corrección («siguiente») y al terminar («te llevas»).
- **Recarga con la partida recién cerrada**: `partida.js` (`endedMeanwhile`) compara el recuerdo de la pestaña (`pendingMemo`) con
  `GET /games/last` y enseña esos resultados, salvo que esa pestaña ya los haya enseñado (`wasResultSeen`: se dejó desde «Jugar»,
  que borra el recuerdo con `clearMemo`). `gameGone` (aquí y en la Escalera) no borra el recuerdo hasta saber cómo acabó la partida.
- **Toques seguidos en el mismo sitio** (`onTapDown` / `onTapClick` / `settle` en `escalera/juego.js`): lo que acaba de aparecer o
  de moverse bajo el dedo («Siguiente pregunta» donde estaba «¡Confirmo!», las respuestas de la pregunta nueva) no atiende toques
  durante 350 ms (si solo se ha movido, porque la página baja sola, únicamente los repetidos en el mismo sitio), ni los de una racha
  de tres o más toques en el mismo punto (con menos de 1,2 s entre uno y otro) que empezó antes del cambio («Siguiente pregunta» acaba
  cediendo a los 2,5 s, para que no parezca rota). Solo toques y clics (`event.detail > 0`); el teclado no pasa por ahí.
- **Foco**: marcar con una tecla lleva el foco a «¡Confirmo!» también si estaba en otra respuesta; al quitar la marca vuelve a esa
  respuesta; al pasar de pregunta va al enunciado; tras un comodín, a la primera respuesta que sigue en pie. Los avisos de
  plantarse y de salir nacen con el foco en «Sigo jugando» (`confirmDialog({ focus: 'cancel' })`, opción nueva de `ui/modal.js`).
- **Conexión cortada al gastar un comodín**: `lifelineAfterCut` pregunta al servidor y
  enseña el efecto si se gastó. **Al volver a la pestaña**: `softSync`, que no pisa una jugada hecha entretanto (`moves`).
  **«Atrás» en el suspense**: el aviso de salir espera a la corrección (`leaveAsked`).
- **Lo que cabe hoy en la hucha**: la respuesta que cierra la partida trae `coinsLeftToday` con el premio ya descontado; para decir
  «te llevas X» al caer o al plantarse se usa el valor de antes de esa jugada.
- **Otras pantallas**: tarjeta en `modos.js` (ilustración `modeArt('ladder', { card: true })`; récord = peldaño más alto,
  `recordLine('ladder')` con su medalla, `recordIcon('ladder', rec)`), `preparar.js` (`MODES.ladder` con
  tres reglas, `difficultyInfo(…, { mode: 'ladder' })` = «Las 15 preguntas son de nivel…» (Automática: «empieza en… y sube cada 5 preguntas»), sin reloj y premio de la cima, los
  tres comodines en vez del inventario, aviso con `teacherPacks[].ladderCount`), Ayuda, Panel del profe y Estadísticas
  («Peldaño más alto»). Icono del modo como nodo: `modeIcon('ladder')` (`partida/textos.js`) o `modeIconEl` (`perfil/social.js`).

### 10.3 Medidas y mínimos

| Cosa | Valor |
|---|---|
| Márgenes laterales de pantalla | `--gutter` (14–32 px, fluido). No pegues nada al borde |
| Separación entre bloques · dentro de un panel · entre filas de una lista | `--sp-5` · `--sp-3`/`--sp-4` · `.5rem` |
| Zona táctil mínima | `--tap` = 48 px (los botones `sm`, de 37 px, solo para acciones secundarias dentro de filas; lo importante, `md` o más) |
| Botones (alto) | `sm` 2,3rem · `md` 3,1rem · `lg` 3,8rem · `xl` 5rem · `PlayButton` 5,4rem. Acción principal ≥ `lg` |
| Respuestas | alto ≥ 4,1rem (66 px); texto 1,2–1,65rem; siempre color + forma |
| Texto | cuerpo ≥ `--fs-md` (16 px); secundario ≥ `--fs-sm`; `--fs-xs`/`--fs-2xs` solo etiquetas y contadores. Líneas de lectura ≤ 60 caracteres |
| Anchos de vista | `.view--narrow` 34rem (formularios) · `.view--medium` 52rem · `.view` 72rem · `.view--wide` 92rem · `.view--full` |
| Rejillas | `.grid.grid--auto` con `--col` 11–14rem para tarjetas; `.grid--2/3/4` fijas; listas en una columna hasta 52rem |
| Cortes | 40rem (móvil) · 44rem (tablet) · 64rem (aparece el raíl lateral) · 68,75rem (dos columnas en el hub) · 78rem (hueco lateral de partida) |
| Alturas a vigilar | 768 px (portátil escolar): cabecera + contenido clave sin desplazarse |

### 10.4 Movimiento con intención

- **Lo que el niño ya está viendo no se vuelve a ocultar para animarlo** (se ve como un parpadeo: aparece, desaparece, aparece).
- Entrada de pantalla: `fx.stagger([...bloques], { step: 60 })` **al construir la vista** (o al pintar los datos), nunca en `onShow`.
  Si la vista aún no está montada, el router la lanza en el mismo fotograma en que la monta (`flushEntrances`); si ya se ve (los
  datos sustituyen al esqueleto), los bloques se quedan visibles y solo se asientan (`fx.settle`). Para un nodo suelto con otro
  efecto: `fx.enter(nodo, 'popIn' | 'fadeIn' | 'slideUp', opts)`. Al cambiar de pestaña dentro de una vista: `fx.settle(panel)`.
- Todo lo pulsable responde **al instante** (hundirse en ≤ 80 ms) y vuelve con rebote (`--e-spring`); los componentes ya lo hacen.
- Premios: anticipación → explosión → asentamiento (`showVerdict`, `showRewards`, `Stars.reveal`, `Currency.collect`).
  Nunca cambies un número «en seco»: `countUp`, `Currency.setValue`, `ScoreCounter.add`.
- Vida en reposo: una o dos cosas que respiran por pantalla (Lumi, el botón principal, el planeta del decorado). Más es ruido.
- Lumi reacciona a lo que pasa (`setMood(m, ms)` vuelve solo): acierto `'cheer'`, fallo `'sad-soft'`, espera `'think'`, premio `'celebrate'`.

---

### 10.5 El Camino de niveles — `views/niveles.js`, `views/niveles/comun.js`, `css/views/niveles.css`

Contrato en `docs/NIVELES.md`. Rangos y premios salen **solo** de `/shared/levels.js`; aquí no hay ninguna lista propia.

```
[ ← Camino de niveles ]                                              [ Mi nivel ]
┌ .niv-me ───────────────┐ ┌ .niv-goal (lo que da ganas de jugar) ───────────────────┐
│ insignia · Rango       │ │ dibujo del SIGUIENTE PREMIO · nivel · «te faltan 40   │
│ Nivel 9 · barra de XP  │ │ de experiencia» · barra                [ ¡A jugar! ]  │
└────────────────────────┘ └────────────────────────────────────────────────────────┘
[Cadete][Explorador][Piloto] … [Leyenda]      .niv-ranks: los 10 rangos con su premio gordo; saltan a su tramo
┌ .niv-road ──────────────────────────────────────────────────────────────────────────┐
│ (Cadete · 1-9)              ┊ (Explorador · 10-19)                                   │   franjas de rango con rótulo fijo
│   [premio]      [premio]    ┊            [premio]                                    │
│ ①───②───③───④ … ⑨ ━━━━ ⑩ · · · ⑪ · · · ⑫            senda: hecha (color del rango), llenándose con la XP, por hacer
│       [premio]      [Tú]    ┊  [PREMIO DE RANGO]                                     │
└──────────────────────────────────────────────────────────────────────────────────────┘
```

- **Dos orientaciones con el mismo DOM**: desde 720 px de ancho (`45rem`) el camino va en horizontal dentro de su propio marco (se
  desliza con el dedo, arrastrando con el ratón, con la rueda, con las flechas de los lados o con la barra); por debajo va en
  vertical con la página. La vista solo calcula dos números por nivel (`--x`, `--y`, en unidades) y el CSS los multiplica por `--u`
  (`font-size` de `.niv-road`): en horizontal `--u` sale del alto de la ventana, para que **todo quepa sin desplazarse en un
  portátil de 1366×768, también en la ventana de un navegador con sus barras (unos 657 px de alto)** (la vista mide lo que ocupa
  el resto y lo deja en `--niv-rest`); en vertical, del ancho, para que quepa en 390 px también con «texto grande».
  Por debajo de 800 px de alto, «Te faltan…» y su barra van en un solo renglón (si no, la tarjeta crecía según el nivel); hasta
  784 px lo de arriba se compacta (sin «Tu rango», sin «Y además», rangos en una línea). `--u` no baja de `.72rem`:
  en ventanas de menos de 650 px de alto la página se desplaza un poco, y entonces la rueda sobre el camino primero lleva la
  página a su tope y desde ahí mueve el camino. Medido en 1366×768, 1366×657, 1280×720, 1024×768, 1024×657, 1536×730 y 1920×1080
  con cuentas de nivel 1, 9, 37, 49 y 100: sin desplazamiento.
- **En el móvil** el camino va hacia abajo y se abre en tu nivel: un botón fijo (`.niv-totop`) sube de un toque a tu rango y tu
  siguiente premio.
- **Estados** de un nivel (`li.niv-node[data-state]`): `done` (disco del color del rango y ✓), `now` (además, la ficha «Tú» con el
  avatar), `next` (dorado, «¡Siguiente!») y `todo` (apagado: dibujo desaturado y borde discontinuo). Los niveles de rango
  (`.niv-node--rank`: 10, 20… y el 100) son más grandes y **no se apagan**: se ven brillar a lo lejos.
- **Tocar un nivel** abre su premio en grande (`openModal`, `.niv-detail-modal`): dibujo, rareza, qué es, el rango que se estrena,
  lo que trae además y lo que falta (de cerca, «Te faltan 3 niveles»; a más de cinco, «Te espera en el rango Leyenda»: a quien
  empieza no se le dice «te faltan 99»). La ventana nunca es más alta que la pantalla y sus botones están siempre a la vista: lo
  que no quepa se desplaza por dentro; en pantallas anchas y bajas (portátil) el dibujo va a un lado y el texto al otro. Con ←/→ (o las flechas) se pasa de nivel sin cerrar. Si es un cosmético que ya se tiene (`GET /api/inventory`),
  el botón es «Ponerme este avatar / marco / tema / título» (`POST /api/inventory/equip` + `session.patch({ equipped })`).
- **Teclado**: el camino es una sola parada de tabulación (foco «itinerante»); ←/→/↑/↓ cambian de nivel, Re Pág/Av Pág saltan diez,
  Inicio/Fin van a los extremos, Intro abre. `J` = jugar, `Escape` = volver.
- **Rendimiento con 100 niveles**: el dibujo de cada premio se crea solo cuando su nivel se acerca a la pantalla
  (`IntersectionObserver`, margen de 500 px) y por tandas de 6 ms por fotograma; ninguno está animado. En marcha solo hay tres
  animaciones (el premio de arriba, la ficha «Tú» y el aro del siguiente nivel) y todas son de `transform`/`opacity`.

**Piezas fuera de la pantalla** (`views/niveles/comun.js`; estilos en `css/views/niveles.css`, que cargan solas):

| Pieza | Dónde se usa |
|---|---|
| `NextPrizeCard(ctx, { packs, back, class })` → `a.niv-next` (`.set(me, packs)`) | Inicio, en el héroe, junto a ¡JUGAR! (`.niv-next--hero`). El reparto lo hace `css/views/inicio.css` (`.niv-home-host`), midiendo el héroe (`container: inicio-hero`) y no la ventana: con 36.25rem o más, dos renglones, «¡JUGAR! \| premio» y «Elegir planetas \| Próximo destino» (el destino, como pastilla: solo rótulo y planeta); por debajo, todo apilado. `inicio.js` pone la clase `has-pick` en `.inicio-hero__cta` cuando hay enlace «Elegir planetas»; sin él, ¡JUGAR! ocupa los dos renglones. El nombre del premio nunca se corta: baja a dos renglones |
| `NextPrizeLine(me, { packs, back, kicker })` → `a.niv-line` o `null` | Resultados (bajo «Has ganado») y final de una batalla online |
| `ProfileLevel(ctx, { back })` → `a.niv-profile` · `profileRank(level)` | Tu perfil (rango, barra y siguiente premio) · el perfil de otro jugador (insignia sobre el avatar y «Explorador · nivel 12») |
| `showLevelNews(ctx, news, { packs, toCamino })` | La ventana «¡Novedad! El Camino de niveles» para quien ya jugaba: la abre Inicio tras el saludo del día (o el propio Camino si se llega antes a él), la da por vista en el servidor **al cerrarse** (si se cierra o recarga la pestaña con ella delante, vuelve a salir) y resuelve `'camino'` si se pulsa «Ver mi Camino» |
| `nextPrizeInfo(me, packs)`, `levelPacks(ctx)`, `activePacks(packs)`, `caminoHref({ level, back })`, `prizeLabel(premio)`, `leftText(n)`, `levelBase(level)` | datos y textos |

La tienda y la colección dicen «Se consigue en el nivel N del Camino de niveles» y su botón («Verlo en el Camino») abre
`#/niveles?nivel=N&volver=/tienda` (`comoSeConsigue(regla, volver)` de `tienda/piezas.js`).

**Pestañas de la versión anterior.** Ver §4.10 quater: una pestaña que se quedó abierta antes de una actualización ve «Hay una
versión nueva del juego» en cuanto pide una pantalla que no tenía cargada. Además (precaución anterior a ese filtro, que se ha
dejado), las vistas que ya existían (`inicio.js`, `resultados.js`, `perfil.js`, `sala/final.js`,
`ayuda.js`) no importan de forma fija nada del Camino: lo piden con `import('/js/views/niveles/comun.js').catch(() => null)` (o
`import('/shared/levels.js')`), y `tienda/piezas.js` mira si la ruta `/niveles` existe (`RUTA_CAMINO`).

## 11. Recetas

**Pantalla de pregunta (esqueleto; versión completa y jugable en `js/views/dev-maqueta-partida.js`)**

```js
const progress = QuestionProgress({ total: 10, index: 0 }), score = ScoreCounter(), combo = ComboMeter();
const ring = TimerRing({ size: '5.6rem', seconds: 20, onEnd: () => corregir(null) });
const card = QuestionCard({ text, category: pack.name, categoryIcon: planetEl(pack, { size: 30, animated: false }), difficulty, onSpeak });
const grid = AnswerGrid({ options, onSelect: (i) => corregir(i) });
const next = Button({ label: 'Siguiente', iconRight: 'next', size: 'lg', onClick: siguiente }); next.hidden = true;
const el = GameLayout({ hud: GameHud({ left: [pausa, progress], center: ring, right: [combo, score] }), main: [card, grid], bottom: [PowerupBar({ items }), next] });

async function corregir(i) {
  ring.stop();
  const r = await ctx.api.post(`/games/${id}/answer`, { index: i });
  grid.reveal({ correct: r.correctIndex, chosen: i });
  if (r.correct) { ctx.sfx.play('correct', { combo: r.streak }); combo.set(r.streak); progress.mark(n, true); showVerdict(true, { points: r.points, at: card }); score.add(r.points, { from: grid.buttons[i] }); }
  else { ctx.sfx.play(i == null ? 'timeUp' : 'wrong'); combo.set(0); progress.mark(n, false); showVerdict(i == null ? null : false, { at: card }); if (i != null) ctx.fx.shake(card, { intensity: 5 }); }
  card.showExplanation(r.explanation, { correct: r.correct }); next.hidden = false; next.focus();
}
ctx.setLeaveGuard(() => confirmDialog({ title: '¿Salir de la partida?', message: 'Perderás lo que llevas.', confirmLabel: 'Salir', cancelLabel: 'Seguir jugando', danger: true }));
ctx.onCleanup(() => ring.stop());
return { el, onShow: () => ring.start(20000) };
```

**Monedas que vuelan a la barra superior**: `await ctx.chrome.topbar.coins.collect(botonEl, 120); await ctx.session.refresh();`
(en pantallas sin cromo, crea tu `CoinCounter` y usa `contador.collect(...)`).

**Fin de partida**: `music.play('victoria', { then: 'menu' })`, `Stars({ arc: true }).reveal(n)`, `particles.confetti()`,
`await showRewards(res.rewards, { before })`, `session.refresh()`.

**Mascota con bocadillo**: `const lumi = createMascot({ size: 140, mood: 'wave' }); h('div.row', lumi.el, SpeechBubble({ text: '¡Hola!', tail: 'left' }))`
(el bocadillo maqueta contigo y se adapta al ancho); para una frase suelta sobre la marcha, `lumi.say('¡Así se hace!', 1800)`. Acuérdate de `ctx.onCleanup(() => lumi.destroy())`.

**Carga de datos**: devuelve el nodo con `SkeletonRows()` y sustitúyelo al llegar la respuesta; en error, `EmptyState({ kind: 'conexion', title:
'No hemos podido cargar', action: Button({ label: 'Reintentar', icon: 'recargar', onClick: cargar }) })`; sin datos, `EmptyState({ kind: 'amigos' | 'misiones' | 'coleccion' | 'ranking' | 'resultados', ... })`.

**Formulario**: `TextField` con `onEnter`, valida al enviar, `campo.setError(e.message)` si `e.details?.field` coincide; botón con
`onClick` asíncrono (se pone «cargando» solo).

## 12. Haz / no hagas

| Haz | No hagas |
|---|---|
| Compón con piezas del kit y mira las maquetas antes de empezar | Maquetar con `div`s sueltos, tablas o listas con viñetas: parecerá una web o un panel de administración |
| Una zona protagonista y **una** acción principal por pantalla | Tres botones dorados compitiendo, o todo del mismo tamaño |
| Iconos por nombre (`icon: 'tienda'`) y arte real (avatares, planetas, Lumi, cofres) | Emojis del sistema en la interfaz (cambian en cada dispositivo) o `Placeholder` en una pantalla terminada |
| «Campaña» de cara al jugador | Escribir «Aventura» en ningún texto visible (es solo el id interno) |
| Colores y medidas con variables (`var(--accent)`, `var(--sp-4)`, `var(--r-xl)`) | Colores `#hex` sueltos, `px` fijos para tamaños de texto, anchos fijos que rompen en móvil |
| Dejar ver el fondo estelar; superficies `glass`/`sunk` translúcidas | Fondos opacos a pantalla completa, `backdrop-filter`, sombras negras |
| Animar con `animate()`/`fx.*`/clases `.anim-*` (solo `transform` y `opacity`) | Animar `width/height/top/left/box-shadow` en bucle, o `setInterval` para animar |
| Responder al instante a cada toque (sonido + movimiento) y celebrar los aciertos | Cambiar números en seco, o dejar un botón sin respuesta mientras llega la red (usa `onClick` asíncrono: se pone «cargando» solo) |
| Mensajes amables y cortos; al fallar, ánimo («¡Casi!», «La próxima sale») | Rojo agresivo, «Incorrecto», «Error 500», sacudidas fuertes, sonidos de bocina |
| Devolver el nodo de la vista enseguida y cargar datos con `Skeleton`/`LoadingScreen({ inline: true })` | `await` de la red antes de devolver la vista (pantalla en blanco) |
| `ctx.api`, `ctx.on`, `ctx.keys`, `ctx.timeout`, `ctx.onCleanup` (se limpian solos) | `fetch` a mano, `addEventListener` en `window` sin quitar, temporizadores vivos al salir |
| `Button`/`Card`/`ModeCard` para todo lo pulsable; `IconButton({ label })` con nombre accesible | `div` con `click`, iconos sin texto alternativo, quitar el anillo de foco |
| CSS de la pantalla en `css/views/<vista>.css` con prefijo propio | Tocar `tokens.css`/`components.css` para un caso particular, `<style>` generados o `style=""` en cadenas HTML |
| Probar a 1366×768, 1920×1080, 820×1180 y 390×844, con teclado, con «reducir movimiento» y con consola limpia | Darla por buena habiéndola visto solo en tu tamaño de ventana |
| `textContent`/hijos de `h()` para cualquier texto de jugadores (nombres, paquetes) | `innerHTML` con datos del servidor |

## 13. Accesibilidad y rendimiento (obligatorio)

- Todo se puede usar con teclado: usa `Button`/`Card`/controles del kit (nunca `div` con clic). Foco visible ya incluido
  (`--focus-ring`); no lo quites.
- Nombres accesibles: `IconButton({ label })`, `aria: { label }` en lo que solo tenga icono; los SVG decorativos llevan `aria-hidden`.
- Nunca dependas solo del color (las respuestas llevan forma; errores con icono y texto).
- Contraste AA: texto normal con `--text` o `--text-dim` sobre superficies del tema; sobre papel, `--ink`/`--ink-dim`.
  `--text-mute` solo para texto grande o decorativo.
- Movimiento: usa `animate()`/`fx.*` de `dom.js` o clases `.anim-*` (ya respetan `.reduce-motion`). Si animas a mano con
  `requestAnimationFrame`, comprueba `reducedMotion()`.
- Anuncios para lector de pantalla: `role="status"`/`aria-live="polite"` en textos que cambian (la tarjeta de pregunta ya lo hace con la explicación).
- Rendimiento: anima solo `transform`/`opacity`; nada de `backdrop-filter` ni sombras enormes animadas; limpia temporizadores y
  suscripciones con `ctx.onCleanup`; no dejes bucles `requestAnimationFrame` vivos al salir.
- Textos: español de España, tuteo, frases cortas, tono amable; los fallos nunca humillan («¡Casi!», «La próxima sale»).

## 14. PWA y service worker

- `manifest.webmanifest` (standalone, cualquier orientación, iconos 192/512 + maskable). Los iconos de `public/icons/` son los
  **definitivos**, generados desde el arte (`appIconEl`, `logoEl`) con `tools/gen-art-icons.mjs` (§9.5).
- `sw.js`: **siempre red primero** (`cache: 'no-cache'`, revalida con el servidor) y la caché solo como respaldo sin conexión
  (o si la red pasa 6 s sin contestar a **nada** habiendo copia). Cada respuesta buena sustituye la copia, salvo si es la misma (su `ETag`): volver a escribirlo todo en cada visita era casi la mitad de su trabajo; `skipWaiting` + `clients.claim`; al cambiar
  `VERSION` se borran las cachés antiguas. `/api`, `/ws` y `/sw.js` nunca pasan por la caché, ni `/img/q`, `/img/foto` o `/snd/` (de esos se ocupa la del navegador: no cambian nunca). Resultado: jamás se queda en una versión
  vieja, y sin red la app abre con lo último que vio. En la primera visita todo se descarga antes de que mande el service worker: `app.js` le pasa
  la lista de lo cargado (mensaje `keep`) y lo guarda. Si aun así falta el programa, sale un aviso que se recarga solo. Escape de emergencia: `/?sw=off`.
- **Arranque de una vez**: el servidor sigue los `import` de `app.js`, la portada, elegir juego y el inicio (`server/lib/preloads.js`; en producción, una vez, al
  arrancar) y sirve `index.html` con la lista entera de `<link rel="modulepreload">`, en el sitio del de `app.js`. Sin ella, el navegador va descubriendo unos 130
  archivos en una docena de tandas. No hay nada que mantener a mano: quien añade un `import` ya está en la lista. Las direcciones son las mismas que usan
  los `import`, también el `?v=` de las pantallas: con otra se bajarían dos veces (lo vigila `tests/unit/portatil-rapido.test.js`).
  La lista es solo para Chrome y los que son como él (`wantsPreloads`). **A Safari no se le da**: lo que está en ella lo coge de su memoria sin preguntar
  si ha cambiado, y tras publicar abría la página con 130 archivos de antes y 7 de ahora. Tampoco a un service worker anterior a la lista (pide `/index.html` a
  secas; el de ahora, `/index.html?precarga=1`): a los 6 s da la copia guardada, y con la red lenta mezclaba versiones. `tools/dev-static.mjs` no pone la lista.
- `app.js` lo registra tras `load` y comprueba actualizaciones al volver a la pestaña (cada 10 min como mucho).

## 15. Pendientes y límites conocidos

- Los emojis de los datos compartidos (`POWERUPS[id].icon`, `SOLO_MODES[id].icon`, `pack.emoji`, `EMOTES`) **no se pintan** en la interfaz:
  usa `icon(powerup.id)`, el arte del modo y `planetEl(pack)`. Los `EMOTES` del chat rápido sí son emojis (dependen del sistema).
- `badgeEl` y `wheelEl` aceptan emojis, pero para un acabado idéntico en todos los dispositivos pásales nombres de `icon()`.
- La música es generativa: suena distinta en cada vuelta; no hay pista específica para «online» o «clase» (usa `'juego'`).
- TTS depende de las voces instaladas en el dispositivo (`tts.hasSpanishVoice`); en algunos Chromebook no hay voz es-ES sin conexión.
- El tema `hielo` tiene acento casi blanco: el botón principal pierde algo de fuerza (sigue cumpliendo contraste).
- En 1920×1080 las maquetas crecen un punto pero no llenan toda la altura: en pantallas muy grandes sobra aire por abajo.
- Los PNG de 512 px pesan ≈ 300 kB (degradados); se pueden optimizar si hiciera falta.
- Rendimiento medido en Chromium sin cabeza a 1366×768: 60 fps en las dos maquetas (también durante la secuencia de acierto) y
  56–60 fps en el kit entero (12.000 nodos). Conviene probar en un portátil escolar real.

## 16. Torneo de ajedrez (`docs/TORNEO-AJEDREZ.md`)

- **Rutas**: `/ajedrez/torneo/nuevo` (crear) · `/ajedrez/torneo/:code` (quien juega) · `/ajedrez/torneo/:code/mandos` (docente) · `/ajedrez/torneo/:code/pizarra` (pizarra; con `?sola=1`, una sola pantalla: entra como docente y lleva la barra que se esconde).
- **Cliente**: `chessTournament` de `/js/online/chess-tournament-client.js` (estado, gente, tableros en pequeño con su reloj, y las peticiones `ct_…` como promesas). Los avisos globales («¡Empieza la ronda 3!», invitaciones y la banda de vuelta) son de `/js/online/chess-tournament-global.js`, que arranca `online/global.js`.
- **Volver**: una mesa de torneo (`batch`) no sale nunca como «¡Tu partida sigue en marcha!»; sale «¡Tu torneo de ajedrez sigue en marcha!», que lleva a la pantalla del torneo. Al cargar en otra pantalla se sabe por `notices.chessTournament` de `GET /api/me`. `/clasicos/mesa/:code` de una mesa de torneo redirige a la pantalla del torneo.
- **Versión**: `?ajedrez=1` en el WebSocket y en `/api/online` (`shared/clasicos/ajedrez/version.js`). `VIEWS_VERSION` es 18.
- **Piezas comunes**: `/js/ui/torneo-ajedrez/piezas.js` (mini tablero, cuadro, medallas, calendario) y `/js/art/torneo/copa-ajedrez.js`. Lo que comparten la pizarra y los mandos (la sala, la barra, el calendario) está en `views/torneo-ajedrez/barra.js`: una pantalla de primer nivel no importa otra.
- **Hoy** no se adivina: `tour.days[].today` lo dice el servidor, y las tarjetas usan el reloj del servidor (`ws.serverNow()`).

## 17. El clan de la clase (`docs/CLAN.md`)

- **Rutas**: `/clan`, `/clan/chat`, `/clan/misiones`, `/clan/gente` y `/clan/voto`, todas en `views/clan.js`, que carga su pieza de `views/clan/`. En el ordenador la portada lleva el chat al lado. La puerta es `ClanLink()` (`ui/clan-entrada.js`) y solo está si hay clan.
- **El docente**: pestaña «Clan» de cada clase, `views/mis-clases/profe-clan.js` y `views/mis-clases/clan/`.
- **Una ventana al entrar en una vista** se abre en su `onShow()`, no al pintar: al cambiar de pantalla el router cierra las que haya abiertas.
