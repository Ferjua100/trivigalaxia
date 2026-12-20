# TriviGalaxia · Guía del cliente — Arte

Todo el arte del juego es **SVG generado por código** (sin imágenes, sin librerías). Vive en
`public/js/art/` y son funciones puras que devuelven un `SVGSVGElement` listo para insertar.

```html
<!-- index.html (ya enlazado): IMPRESCINDIBLE para animaciones, poses de Lumi y bocadillo -->
<link rel="stylesheet" href="/js/art/art.css">
```

```js
import { avatarEl, planetEl, bossEl, createMascot, lumiEl, logoEl, icon, coinEl, gemEl,
         trophyEl, chestEl, wheelEl, medalEl, badgeEl, podiumEl, emptyStateEl, rocketEl, ufoEl } from '/js/art/index.js';

header.append(icon('moneda', { size: 28 }), logoEl({ size: 360, animated: true }));
card.append(avatarEl(user.avatar, { size: 72, frame: user.frame, title: user.name }));
```

Galería con todas las piezas: `node tools/dev-static-art.mjs 4202` → `http://127.0.0.1:4202/dev/art.html`
(parámetros: `?only=avatars,planets&bg=dark|light&anim=0&sizes=256,128,64,32`).

## 1. Convenciones comunes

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

## 2. Avatares y marcos — `avatars.js`

```js
avatarEl(idOrDef, { size = 96, frame = null, animated = false, title }) → SVGSVGElement
frameEl(idOrDef, { size = 96, animated = false, title })                 → SVGSVGElement
avatarWithFrame(avatar, frame, opts)                                     → avatarEl(avatar, { ...opts, frame })
AVATAR_SPECIES, AVATAR_EXTRAS, FRAME_STYLES                              // listas soportadas
```

- `idOrDef`: id de `AVATARS` / `FRAMES` (`shared/catalog.js`) o la definición `{ species, colors:[cuerpo, detalle, acento], extra, rarity }` / `{ style, colors, rarity }`. Un id desconocido cae en el primero del catálogo; especie o accesorio desconocidos → `alien` / `ninguno`.
- 19 especies: alien, robot, gato, pulpo, oso, zorro, conejo, pinguino, dragon, buho, panda, dinosaurio, astronauta, leon, unicornio, ninja, mago, pirata, fenix. 17 accesorios: antena, tres-ojos, casco, bufanda, helice, alas, gafas, corona, antifaz, estrellas, cinta, llamas, cristales, sombrero, parche, capa, ninguno.
- El busto va dentro de un medallón circular cuyo fondo se elige solo para contrastar con el cuerpo. `rarity: 'epico'` añade aura y destellos; `'legendario'` añade rayos, aura dorada, destellos y aro de oro.
- **Sin marco** el `viewBox` es `0 0 100 100` y el medallón ocupa todo el lado. **Con marco** (o `frameEl`) es `-15 -15 130 130`: el medallón ocupa el 73 % central y los adornos del marco (llamas, cristales, laurel, órbita…) usan el resto. Para alinear avatares con y sin marco en una lista, dales a los enmarcados `size × 1.3`.
- `frameEl` es transparente por dentro (hueco ≈ 74 % del lado): sirve para enmarcar otra cosa circular.
- `animated`: parpadeo y balanceo suave del personaje, llamas/hélice/destellos del accesorio y animación del marco (neón, órbita, arcoíris…).

```js
avatarEl('michi', { size: 64 });
avatarEl(player.avatarId, { size: 120, frame: player.frameId, animated: true, title: player.name });
frameEl('oro', { size: 96 });
```

## 3. Planetas y jefes — `planets.js`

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

## 4. Lumi, la mascota — `mascot.js`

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

## 5. Logotipo e icono de la app — `logo.js`

```js
logoEl({ size = 480, variant = 'horizontal', animated = false, title = 'TriviGalaxia' }) → SVGSVGElement
appIconEl({ size = 128, maskable = false, title })                                       → SVGSVGElement
```

- `logoEl`: lettering propio dibujado con trazos (no depende de ninguna fuente). `variant: 'horizontal'` (≈ 4,4:1) o `'stacked'` (dos líneas, ≈ 1,7:1). `size` es el ANCHO. `animated`: las letras entran rebotando una a una y luego se mecen; la estrella destella y el planeta se balancea.
- `appIconEl`: icono cuadrado (`viewBox 0 0 512 512`), Lumi como planeta con anillo. `maskable: true` → fondo a sangre y motivo dentro de la zona segura.
- Iconos generados (definitivos) en `public/icons/`: `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `icon-maskable-192.png`, `apple-touch-icon.png` (180, sin transparencia) y `favicon.svg`. Se regeneran con `node tools/gen-art-icons.mjs` (con `tools/dev-static-art.mjs` en marcha).

## 6. Iconos, moneda y gema — `icons.js`

```js
icon(name, { size = 24, mono = false, color, title, open = false }) → SVGSVGElement
listIcons() → string[]      hasIcon(name) → boolean
coinEl({ size = 64, animated = false, title }) → SVGSVGElement     // moneda grande ilustrada
gemEl({ size = 64, animated = false, title })  → SVGSVGElement     // gema grande ilustrada
```

- Trazo grueso redondeado y relleno a dos tonos, `viewBox 0 0 24 24`. Cada icono tiene su color propio; `color` lo sustituye. `mono: true` lo pinta con `currentColor` (para botones de un solo color o estados deshabilitados). Nombre desconocido → icono `ayuda`.
- `open` solo afecta a los cofres (`cofre-*`): versión abierta.
- Nombres canónicos (78):
  `moneda, gema, estrella, estrella-vacia, trofeo, corazon, corazon-vacio, rayo, reloj, cronometro, candado, candado-abierto, check, cruz, flecha-derecha, flecha-atras, flecha-arriba, flecha-abajo, ajustes, sonido-on, sonido-off, musica-on, musica-off, altavoz-voz, casa, jugar, tienda, mochila, misiones, logros, ranking, amigos, perfil, online, sala, clase, aventura, calendario, cerebro, ruleta, regalo, fuego, escudo, 50-50, copo, x2, saltar, siguiente, pausa, editar, borrar, anadir, compartir, copiar, info, ayuda, salir, adultos, robot, corona, bandera, descargar, subir, buscar, recargar, menu, ojo, ojo-off, sin-conexion, pantalla-completa, planeta, triangulo, rombo, circulo, cuadrado, cofre-madera, cofre-plata, cofre-oro`
- Alias: `xp→estrella`, `coleccion→mochila`, `medalla→logros`, `podio→ranking`, `globo→online`, `llave→sala`, `pizarra→clase`, `cohete→aventura`, `repaso→cerebro`, `racha→fuego`, `tijeras|cincuenta→50-50`, `congelar→copo`, `doble→x2`, `añadir|mas→anadir`, `cerrar→cruz`, `escudo-familia→adultos`, `bot→robot`, `bandera-equipo|equipo→bandera`, `vida→corazon`, `flecha-izquierda|atras|volver→flecha-atras`, `coin→moneda`, `gem→gema`, `star→estrella`, `lupa→buscar`, `papelera→borrar`, `lapiz→editar`, `engranaje→ajustes`, `reintentar→recargar`, `voz→altavoz-voz`, `play→jugar`, `home|inicio→casa`, `cofre→cofre-madera`.
- Comodines por id de `POWERUPS`: `fifty→50-50`, `freeze→copo`, `double→x2`, `shield→escudo`, `skip→saltar`. Es decir: `icon(powerup.id)` funciona.
- Formas de respuesta: `triangulo`, `rombo`, `circulo`, `cuadrado` (blancas, sin contorno; sobre el color del botón).
- `coinEl` / `gemEl`: para contadores grandes, recompensas y tienda (`animated`: la moneda gira de canto de vez en cuando, la gema late y destella). En la barra superior usa `icon('moneda')` / `icon('gema')` a 24–32 px.

```js
btn.append(icon('ajustes', { size: 28, title: 'Ajustes' }));
chip.append(icon('moneda', { size: 22 }), String(coins));
disabledBtn.append(icon('jugar', { mono: true }));
reward.append(coinEl({ size: 96, animated: true }));
```

## 7. Escenas — `scenes.js`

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
| `badgeEl` | `0 0 120 130` | `emoji`: emoji del logro o nombre de `icon()`. `tier`: `'bronce' | 'plata' | 'oro'` (borde metálico + cinta con 1/2/3 estrellas) o `null` (insignia violeta sin nivel). `locked: true`: gris, símbolo apagado y candado. |

### Ruleta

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

### Ejemplos

```js
podiumEl({ first: avatarEl(a.avatar, { size: null, frame: a.frame }), second: avatarEl(b.avatar, { size: null }), third: avatarEl(c.avatar, { size: null }), size: 420, animated: true });
empty.append(emptyStateEl('amigos', { size: 240, animated: true }));
leagueChip.append(trophyEl(leagueFor(trophies).id, { size: 40 }));
modal.append(chestEl('gold', { size: 220, open: true, animated: true }));
list.append(badgeEl(ach.emoji, ach.tier, { size: 72, locked: !ach.done, title: ach.name }));
```

## 8. `core.js` (por si necesitas dibujar algo nuevo con el mismo estilo)

`el, g, P, C, E, R` (constructores SVG; relleno `null` = sin relleno, `undefined` = hereda del `<g>`), `stroke(color, ancho, más)`, `root(viewBox, { size, title, cls })`, `defs()` → `{ el, lin(stops, x1, y1, x2, y2, user), rad(stops, cx, cy, r, user), clip(forma), sym(nodo) }` (devuelven `url(#id)` con id único), `use(id)`, color: `tint, shade, ink, mix, lum, withL, hsl, fromHsl, rgb, hex`, azar determinista: `hash, rng(semilla)`, formas: `starD, sparkD, spark, polar, eye, cheeks`, `resolve(lista, idODef)`, `uid()`.

Regla de animación: una clase de animación nunca va en un nodo que tenga atributo `transform`; envuélvelo (`<g transform="…"><g class="tga-…">…`).

Utilidades de `art.css` reutilizables dentro de tus propios SVG: `tga-twinkle` (destello), `tga-float`, `tga-bob`, `tga-beat`, `tga-pulse`, `tga-pulse-soft`, `tga-wob`, `tga-pop`, `tga-spin-slow|mid|self`, retardos `tga-d1…tga-d5`, `tga-paused`.

## 9. Archivos

```
public/js/art/index.js      punto de entrada (reexporta todo)
public/js/art/core.js       utilidades SVG, color, formas base
public/js/art/avatars.js    avatarEl, frameEl, avatarWithFrame
public/js/art/planets.js    planetEl, bossEl
public/js/art/mascot.js     createMascot, lumiEl (Lumi)
public/js/art/logo.js       logoEl, appIconEl
public/js/art/icons.js      icon, listIcons, hasIcon, coinEl, gemEl
public/js/art/chest.js      chestEl (lo reexportan scenes.js e icons.js)
public/js/art/scenes.js     rocketEl, ufoEl, podiumEl, emptyStateEl, trophyEl, chestEl, wheelEl, medalEl, badgeEl
public/js/art/art.css       animaciones y estilos del arte (enlazar en index.html)
public/dev/art.html|js|css  galería de prueba (solo desarrollo)
public/icons/*              iconos de la app generados desde appIconEl
tools/dev-static-art.mjs    servidor estático de la galería (CSP estricta), puerto 4202
tools/gen-art-icons.mjs     regenera public/icons/*
```

## 10. Pendientes y notas

- `public/icons/icon.svg` (referenciado por `index.html` y `manifest.webmanifest`) no es de este módulo: conviene apuntar el favicon a `/icons/favicon.svg` (mismo dibujo que los PNG) o copiarlo sobre `icon.svg`.
- Los PNG de 512 px pesan ≈ 300 kB (degradados): se pueden pasar por un optimizador si hiciera falta.
- Los emojis de `badgeEl` y de `wheelEl` (cuando no se usa un nombre de icono) dependen de la fuente de emojis del sistema; para un acabado idéntico en todos los dispositivos usa nombres de `icon()`.
- No hay sonido ni partículas de pantalla completa aquí: el confeti a pantalla completa y el fondo estelar son del núcleo (`public/js/core|ui`).
- La transición animada cofre cerrado → abierto y el giro de la ruleta los orquesta quien los usa (ver notas de cada pieza).
