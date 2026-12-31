# Camino de niveles, premios por nivel y rangos

Contrato de esta mejora. Pedido por el dueño (un maestro de primaria): «¿Cómo se podría mejorar para que den ganas de subir
niveles?». Eligió tres cosas: **1) un Camino de niveles visible, 2) un premio distinto en cada nivel y 3) rangos con nombre
e insignia**. No ha pedido (no se hace ahora): nave o mascota que crece, una celebración nueva a pantalla completa, ventajas
de juego por nivel, ni rankings de la clase por nivel.

## 1. De dónde partimos

- 100 niveles (`MAX_LEVEL`). XP para pasar del nivel n al siguiente: `100 + 50·(n − 1)` (`shared/constants.js`).
- XP: 10 por acierto × multiplicador de dificultad, más 20 por partida terminada; también misiones y demás (léelo en el código).
- Cada nivel da 50 monedas y 1 gema; cada 5, un cofre de madera; y lo que el catálogo o el manifiesto ponga en ese nivel:
  avatares Dino (5), Astro (10) y Merlín (20); marco Estrellado (7); tema Selva (12); títulos en 3, 6, 12, 20, 35 y 50;
  Planeta Abisal (8). Del 21 al 100 casi no hay nada propio, y el niño no ve qué viene.
- Lo aplica `server/services/progression.js` (`levelBundle`, `addXp`) a través de `rewards.grant`.

## 2. Lo que tiene que quedar

### 2.1 Un premio distinto en cada nivel

- Una sola tabla, en `shared/levels.js`, dice qué da cada nivel del 2 al 100. El servidor paga con ella y el cliente la
  dibuja: no hay otra lista en ningún sitio.
- Cada nivel tiene un **premio principal** que se nombra y se dibuja (un avatar, un marco, un tema, un título, un lote de
  comodines, un cofre, una bolsa de monedas o de gemas, un planeta) y puede llevar acompañamiento (monedas, gema).
  Dos niveles seguidos no repiten la misma clase de premio principal.
- Cada 10 niveles se sube de rango y el premio es grande y exclusivo de ese nivel (un avatar propio del rango y un cofre bueno).
- Lo que ya se daba en un nivel se sigue dando en ese nivel (nadie pierde nada y los logros no cambian).
- Hacen falta cosméticos nuevos, que solo se consigan subiendo de nivel (`obtain: level(n)` en `shared/catalog.js`, que
  sigue siendo el catálogo): avatares (especies y accesorios nuevos dibujados como los de ahora, en SVG por parámetros),
  marcos, temas y títulos. Objetivo: que al menos 45 niveles den un cosmético y que los avatares más deseables estén
  repartidos (no todos al principio ni todos al final).
- Economía: lo que se reparte de más en monedas, gemas, comodines y cofres tiene que ser razonable frente a los precios de
  la tienda (planetas de 500 a 1.000 monedas, cofres, comodines). Se puede subir algo el premio en los niveles altos, que
  cuestan más. Nada de ventajas en las partidas.
- Ritmo: mide cuántas partidas cuesta cada nivel con el juego real. Los primeros niveles tienen que caer en la primera
  sesión, y ningún nivel debería costar muchísimo. Si los niveles altos son demasiado lentos se puede aplanar la curva,
  con una condición: **con la misma XP, nadie puede quedar en un nivel más bajo que hoy**. Quien suba por el cambio recibe
  sus premios (2.4).

### 2.2 Camino de niveles

- Pantalla nueva, ruta `/niveles`: el recorrido del 1 al 100 como un viaje por la galaxia, en diez tramos (uno por rango),
  con el premio de cada nivel a la vista. Lo conseguido se ve conseguido, el nivel actual destaca con su barra de XP y lo
  que falta se ve pero apagado. Al abrirla se coloca en el nivel del jugador. Tocar un nivel enseña su premio en grande
  (y, si es un cosmético que ya tiene, deja ponérselo).
- Tiene que ir fluida con 100 niveles en un ordenador de colegio y en un móvil, valer con teclado, con «texto grande»,
  alto contraste y movimiento reducido, y caber en 390 px de ancho.
- Entradas: la insignia de nivel de la cabecera, una tarjeta en Inicio («Siguiente premio: nivel 9 · avatar Dino · te
  faltan 40 de experiencia»), el perfil y, al acabar una partida (individual y online), una línea con lo que falta para el
  siguiente premio. Al subir de nivel se enseñan los premios nuevos (también comodines o lo que haya) y el siguiente.
- La tienda y la colección dicen «Se consigue en el nivel N» y llevan al Camino.

### 2.3 Rangos e insignias

- Diez rangos de diez niveles: Cadete (1-9), Explorador (10-19), Piloto (20-29) … Leyenda (90-100). Los nombres
  intermedios los decide el diseño. Están en `shared/levels.js` (`RANKS`, `rankFor(level)`).
- Los títulos que ya existen se llaman parecido («Piloto estelar» se da en el nivel 12): hay que evitar que un niño tenga
  un título de un rango más alto que el suyo. Se pueden renombrar títulos o cambiar el nivel en que se dan; los `id` no
  cambian y nadie pierde lo que tiene.
- Cada rango tiene una insignia dibujada (SVG, como el resto del arte) que se distingue a 20 px y luce a 120 px.
- La insignia (con el número de nivel donde quepa) sale junto al nombre del jugador allí donde se ven nombres de
  cuentas: cabecera, perfil, salas y batallas (sala de espera, clasificación, podio), clasificaciones, amigos, pizarra y
  podio del modo clase, y la lista de alumnos de «Mis clases». Los invitados no tienen nivel: sin insignia.
- Al subir de rango se dice («¡Nuevo rango: Explorador!»).

### 2.4 Los que ya juegan

- Al llegar la versión nueva, cada cuenta recibe **una sola vez** lo que la tabla nueva da de más por los niveles que ya
  tiene (lo que ya se le dio no se repite), y se le cuenta al entrar: «¡Novedad! El Camino de niveles» y un resumen.
- Tiene que ser a prueba de repeticiones: dos pestañas a la vez, reinicios a medias, copia de seguridad restaurada, volver
  a la versión anterior y otra vez a esta. Se guarda en la base hasta qué nivel se ha pagado.
- Cambia el orden si hace falta, pero los logros de nivel (5, 15, 30, 50) y las misiones siguen saltando igual.
- Las cuentas de profe tienen nivel como las demás.

## 3. Reglas del proyecto que tocan aquí

- Niños de 6 a 12 años: textos cortos, claros y amables, en español de España. Nada que avergüence a quien va más despacio.
- Sin dinero real. Sin datos personales nuevos.
- El cliente no tiene compilación (módulos ES, rutas con almohadilla). El arte es SVG hecho por código en `public/js/art`.
- Migraciones numeradas en `server/db/migrations` (la siguiente libre es la 500): seguras sobre una base con datos y repetibles.
- Lo que cambie en una vista pública que vean pestañas de la versión anterior no debe romperlas.
- Documenta en este archivo (§4 en adelante), y pon al día `docs/SPEC.md`, `docs/API.md` y `docs/CLIENT.md` donde cambie algo.

## 4. Interfaces

Las escribió el diseño antes de que empezaran el arte, el servidor y las pantallas, y **todo está hecho**: donde lo hecho se
aparta de lo que se pidió, lo dice una nota «Como quedó». Lo de `shared/` lo comprueba `tests/unit/niveles-tabla.test.js`; el
servidor, `tests/unit/niveles-migracion.test.js` y `tests/integration/niveles-*.test.js`; las insignias junto a los nombres,
`tests/unit/niveles-insignias.test.js`. El §6 cuenta lo que cambió en el cierre, tras la revisión.

### 4.1 Rangos (`RANKS` en `shared/levels.js`)

| # | id | Nombre | Niveles | Colores `[principal, sombra, brillo]` | `emblem` |
|---|---|---|---|---|---|
| 1 | `cadete` | Cadete | 1-9 | `#3DD6C6` `#12827B` `#DFFFFB` | `estrella` |
| 2 | `explorador` | Explorador | 10-19 | `#5FD68B` `#1F8A57` `#D8FFE8` | `brujula` |
| 3 | `piloto` | Piloto | 20-29 | `#4CC9F0` `#1D6FD1` `#DDF6FF` | `alas` |
| 4 | `navegante` | Navegante | 30-39 | `#7C8CFF` `#3B3FBF` `#E3E6FF` | `timon` |
| 5 | `capitan` | Capitán | 40-49 | `#B388FF` `#6A3FD1` `#F0E6FF` | `ancla` |
| 6 | `comandante` | Comandante | 50-59 | `#FF7EB6` `#C2307A` `#FFE3F0` | `galones` |
| 7 | `almirante` | Almirante | 60-69 | `#FF8A5B` `#C4421A` `#FFE9DD` | `laurel` |
| 8 | `guardian` | Guardián | 70-79 | `#FFC43D` `#B87A00` `#FFF4CC` | `escudo` |
| 9 | `supernova` | Supernova | 80-89 | `#F5FBFF` `#3EC6E0` `#FF5FA2` | `supernova` |
| 10 | `leyenda` | Leyenda | 90-100 | `#FFD700` `#B8860B` `#FFFFFF` | `corona` |

Cada rango es `{ index, id, name, from, to, colors, emblem }` (congelado). Se **estrena** rango al llegar a los niveles
10, 20… 90. Los invitados (`level: null`) no tienen rango: `rankFor(null)` es `null` y no se dibuja insignia.

### 4.2 `shared/levels.js` (hecho; se sirve en `/shared/levels.js`)

Importa `./constants.js` y `./catalog.js`; ninguno de los dos lo importa a él.

```js
import { RANKS, rankFor, rankById, rankUpAt, nextRankUp,
         LEVEL_TRACK, trackEntry, levelPrizes, nextPrize, PRIZE_TYPES, isCosmeticPrize,
         levelReward, legacyReward, LEGACY_REWARD, levelCatchUp,
         legacyXpToNext, legacyLevelFromXp } from '/shared/levels.js';   // en el servidor: '../../shared/levels.js'
```

| Exporta | Qué es |
|---|---|
| `RANKS` | los 10 rangos de 4.1, en orden |
| `rankFor(level)` → rango \| `null` | rango de un nivel (se ajusta a 1-100; `null`, `undefined` o no numérico → `null`) |
| `rankById(id)` → rango \| `null` | por id |
| `rankUpAt(level)` → rango \| `null` | el rango que se estrena justo en ese nivel (10, 20… 90); en los demás, `null` |
| `nextRankUp(level)` → `{ level, rank }` \| `null` | el siguiente cambio de rango; `null` de 90 en adelante |
| `LEVEL_TRACK` | array congelado de 99 entradas, niveles 2 a 100 en orden (ver abajo) |
| `trackEntry(level)` → entrada \| `null` | la entrada de un nivel |
| `levelPrizes(level, { packs })` → `{ level, rank, main, extras }` \| `null` | **lo que se enseña** de un nivel, con el planeta resuelto |
| `nextPrize(level, { packs })` → `{ ...premio, level, rank }` \| `null` | premio principal del nivel `level + 1`; `null` en el 100 |
| `levelReward(level, { packs })` → lote | **lo que paga el servidor** al llegar a ese nivel |
| `legacyReward(level, { packs })` → lote | lo que pagaba el juego antes (alias: `LEGACY_REWARD`) |
| `levelCatchUp(level)` → lote | la diferencia `levelReward − legacyReward` (nunca resta), para quien ya tenía ese nivel |
| `legacyXpToNext(level)`, `legacyLevelFromXp(xp)` | la curva de antes (`100 + 50·(n − 1)`), misma forma que `levelFromXp` |
| `PRIZE_TYPES` | `{ avatar: 'Avatar', frame: 'Marco', theme: 'Tema', title: 'Título', powerups: 'Comodines', chest: 'Cofre', coins: 'Monedas', gems: 'Gemas', planet: 'Planeta' }` |
| `isCosmeticPrize(premio)` | ¿es avatar, marco, tema o título? |

**Entrada de `LEVEL_TRACK`**: `{ level, rank, main, extras, bundle, fallback? }`

- `rank`: id del rango que se estrena en ese nivel, o `null`.
- `main`: el **premio principal**. `extras`: lo que lo acompaña, cada uno con la misma forma que `main`.
- `bundle`: `{ coins, gems, powerups, chests, items }`, todo lo que paga el nivel menos el planeta.
- `fallback`: solo en el nivel del planeta (el 8): la bolsa de monedas que hace de premio principal si el planeta no está.

**Un premio** es `{ type, text, ... }`. `text` es la frase corta para niños, ya hecha («Avatar Toby», «Marco Fugaz»,
«Título «Mente curiosa»», «Bolsa de 200 monedas», «3 gemas», «2 comodines Escudo», «Lote de 4 comodines», «Cofre de plata»).

| `type` | Campos además de `type` y `text` |
|---|---|
| `avatar`, `frame`, `theme`, `title` | `kind` (igual que `type`), `id`, `name`, `rarity`: los del catálogo |
| `coins`, `gems` | `amount` (el total que da el nivel de esa moneda) |
| `powerups` | `powerups: { id: n }`, `count` (total) |
| `chest` | `chest`: `'wood'` \| `'silver'` \| `'gold'` |
| `planet` | sin `packs`: nada más (`text` «Planeta nuevo»). Con `packs`: `packId`, `name`, `pack` (el objeto recibido), y `text` = nombre del planeta |

**Un lote** (`levelReward`, `legacyReward`, `levelCatchUp`) es `{ coins, gems, powerups: { id: n }, chests: [tipo], items: [{ kind, id }], packs: [id] }`:
vale tal cual para `rewards.grant`. Siempre es una copia nueva. Fuera de 2-100, vacío.

**`packs`** (opcional, en `levelPrizes`, `nextPrize`, `levelReward`, `legacyReward`): la lista de planetas, objetos con `id`,
`name` y `unlock`. En el servidor, `control.activePacks()`; en el cliente, los de `GET /api/packs`. El planeta de nivel sale de
ahí (`unlock: { type: 'level', value }`), no de la tabla: hoy es Planeta Abisal en el 8. Con `packs`, si la tabla anuncia planeta
y no hay ninguno (apagado por el profe), `main` es la bolsa de monedas; y un planeta en un nivel donde la tabla no lo anuncia
(los paquetes de prueba lo ponen en el 2) se paga igual y sale el primero en `extras`.

Ejemplos reales:

```js
rankFor(23)        // { index: 3, id: 'piloto', name: 'Piloto', from: 20, to: 29, colors: ['#4CC9F0', '#1D6FD1', '#DDF6FF'], emblem: 'alas' }
nextPrize(4)       // { type: 'avatar', kind: 'avatar', id: 'dino', name: 'Dino', rarity: 'raro', text: 'Avatar Dino', level: 5, rank: null }
nextPrize(9).rank  // 'explorador'
levelPrizes(12)    // { level: 12, rank: null, main: { type: 'theme', …, text: 'Tema Selva' },
                   //   extras: [{ type: 'title', …, text: 'Título «Explorador estelar»' }, { type: 'coins', amount: 50, text: 'Bolsa de 50 monedas' }, { type: 'gems', amount: 1, text: '1 gema' }] }
levelReward(10)    // { coins: 100, gems: 2, powerups: {}, chests: ['silver'], items: [{ kind: 'avatar', id: 'astro' }], packs: [] }
legacyReward(10)   // { coins: 50, gems: 1, powerups: {}, chests: ['wood'], items: [{ kind: 'avatar', id: 'astro' }], packs: [] }
levelCatchUp(10)   // { coins: 50, gems: 1, powerups: {}, chests: ['silver'], items: [], packs: [] }
levelReward(8, { packs }).packs   // ['oceanos']
```

### 4.3 `shared/constants.js` (hecho)

- `LEVEL_XP = { first: 60, step: 40, cap: 1500 }` y `xpToNext(level) = min(1500, 60 + 40·(level − 1))`. `levelFromXp` no cambia de forma.
- `ECONOMY.levelUpCoins` (50), `levelUpGems` (1) y `chestEveryLevels` (5) siguen: son lo mínimo que acompaña a cada nivel.
  Ya **no** son «lo que da un nivel»: quien los use para un texto (`views/ayuda.js`, `views/tienda.js`,
  `views/resultados/textos.js`) tiene que mirar la tabla. Hecho: la ayuda y la tienda ya no dicen cantidades, y el desglose de
  resultados pregunta a la tabla (`levelBase(nivel)` de `views/niveles/comun.js`).

### 4.4 `shared/catalog.js` (hecho: solo datos)

44 cosméticos nuevos con `obtain: level(n)`: 17 avatares, 10 marcos, 8 temas y 9 títulos. La lista con sus niveles está en 4.9.
En el cierre cambiaron de nombre (mismo `id`) siete de ellos, por ortografía o porque se confundían con otros: ver §6.
Títulos que cambian de **nombre** (mismo `id`, mismo nivel, nadie pierde nada): `novato` «Aprendiz espacial» (antes
«Explorador novato»), `piloto` «Explorador estelar» (nivel 12), `capitan` «Piloto galáctico» (20), `comandante`
«Navegante cósmico» (35), `leyenda` «Comandante del universo» (50). El texto de reserva `'Explorador novato'` de
`views/registro.js` y `views/perfil/social.js` ya es «Aprendiz espacial».

Una especie, un accesorio o un estilo de marco que el arte no conozca no rompe nada: `avatarEl` cae en la especie `alien` y en
`ninguno`, y `frameEl` en el aro. Es lo que ve una pestaña que se quedó abierta con la versión anterior.

### 4.5 Arte (hecho)

**Como quedó** (guía de uso en `docs/CLIENT.md` §9.2 y §9.7 bis; se ve todo en `/dev/art.html`, sección «Camino de niveles»):

- `title: ''` o `null` en `rankEl` y `prizeEl` deja el dibujo decorativo (`aria-hidden`). `PrizeArt` (`ui/rewards.js`), que es
  por donde lo piden las pantallas, lo pasa así salvo que se le dé un `title`: el nombre del premio va siempre escrito al lado.
- `rankEl` no pone el número si se le da un `size` en px menor de 28 (no se leería). Con `size: null` no sabe el tamaño: quien
  dimensiona por CSS solo pide número donde la insignia mide 32 px o más.
- `prizeEl` devuelve siempre un `<svg>` cuadrado (`viewBox 0 0 100 100`, clases `.tga-prize.tga-prize--<type>`); `rankEl`,
  `.tga-rank.tga-rank--<id>`. El premio «marco» lleva una silueta gris dentro del aro, para que se entienda que es un marco
  para tu avatar. Con `animated: true` se mueve también el planeta: en la rejilla de 100 niveles va sin animar.
- Nova lleva un halo de llamas por detrás, y el accesorio `aura` de Superlumi, la antena de Lumi (para que un alien blanco no
  parezca un fantasma).
- Regla nueva en `art.css`: lo que gira dentro de un avatar o un marco gira alrededor de su centro. De paso corrige el marco
  Cósmico y los rayos de los avatares legendarios con marco, que giraban alrededor de (65, 65).

Lo que se pidió:

`public/js/art/ranks.js`, reexportado desde `public/js/art/index.js`:

```js
/** Insignia de rango. Devuelve un <svg> cuadrado, como el resto del arte.
 * @param {number|string} levelOrRankId  nivel (1-100: su rango es rankFor) o id de rango ('piloto')
 * @param {{ size?: number|string|null, level?: boolean|number, animated?: boolean, title?: string }} o
 *   size = lado (por defecto 48; null = lo decide el CSS)
 *   level: true → lleva el número del nivel dado (solo si el primer parámetro es un nivel); un número → ese número;
 *          false o sin poner → sin número
 *   title: texto accesible; por defecto «Rango Piloto» o «Nivel 23 · Piloto»
 * Con un nivel no numérico o un id desconocido devuelve null (invitados: sin insignia). */
export function rankEl(levelOrRankId, { size = 48, level = false, animated = false, title } = {}) {}

/** Dibujo del premio principal de un nivel (o de un acompañamiento): recibe un premio de levelPrizes/nextPrize.
 * avatar → avatarEl · frame → frameEl · theme → muestra del tema con sus 5 colores · title → placa con cinta ·
 * coins → bolsa de monedas (más llena cuanto mayor `amount`) · gems → montón de gemas · powerups → sus iconos
 * (uno si es de una clase, abanico si es un lote) · chest → chestEl · planet → planetEl(prize.pack) o un planeta
 * con interrogación si no trae `pack`.
 * @param {{ size?: number|string|null, animated?: boolean, title?: string }} o   title por defecto: prize.text */
export function prizeEl(prize, { size = 96, animated = false, title } = {}) {}

export const RANK_EMBLEMS;   // ids de motivo que sabe dibujar (para pruebas y galería), como AVATAR_SPECIES
```

**Insignias de rango.** Se tienen que distinguir a 20 px sin leer nada: cada una cambia de **silueta** y de **color**
(los de `RANKS[i].colors`), y gana adornos al subir. A 120 px lucen con volumen, brillo y contorno como las medallas.
El número de nivel va en una chapa oscura abajo, con cifra clara (3 cifras en el 100), y a 20 px no se pone.

| Rango | Silueta | Motivo (`emblem`) |
|---|---|---|
| Cadete | chapa redonda sencilla | `estrella`: una estrella pequeña |
| Explorador | rombo de puntas redondeadas | `brujula`: aguja de brújula |
| Piloto | escudo con dos alas a los lados | `alas` |
| Navegante | rueda de timón (círculo con 8 cabillas) | `timon` |
| Capitán | escudo ancho con un galón arriba | `ancla` |
| Comandante | hexágono | `galones`: dos galones y una estrella |
| Almirante | escudo abrazado por dos ramas de laurel | `laurel` con estrella grande |
| Guardián | escudo grande de pico con gema en el centro | `escudo` |
| Supernova | estrella de 8 puntas con rayos | `supernova`: núcleo blanco, halo celeste y rosa |
| Leyenda | estrella con alas y corona, oro con un toque de arcoíris | `corona`; la única con destellos si `animated` |

**Especies nuevas** (en `SPECIES` de `avatars.js`, con sus anclas `a` como las demás):

| Especie | Avatar | Silueta y rasgos | Por qué gustará |
|---|---|---|---|
| `perro` | Toby (15) | Cabeza redonda color miel, hocico claro, orejas caídas grandes, una mancha en un ojo, nariz gorda y la lengua fuera. Con `hr` para que el casco de burbuja le quede bien | El animal más querido y no había ninguno; con casco es «el perro astronauta» |
| `capibara` | Capi (25) | Cabeza chata y alargada, más ancha que alta, hocico cuadrado, orejitas mínimas, ojos pequeños y separados con cara de calma total. Coronilla plana para apoyar la mandarina | Está de moda entre los niños y su cara de tranquilidad hace gracia |
| `estrella` | Polar (30), Nova (80) | Un personaje con forma de estrella de cinco puntas gorditas y redondeadas que llena el medallón, con la cara grande en el centro y brillo. Cuello marcado para la bufanda; con `llamas` se ve el halo por detrás | Es del tema del juego y «evoluciona»: la misma estrella vuelve más brillante 50 niveles después |
| `ajolote` | Lolo (35) | Cabeza ancha y rosa, sonrisa larguísima, ojitos negros muy separados y tres branquias plumosas a cada lado, que se mueven si `animated` | Lo conocen por los videojuegos y es puro mimo |
| `tiburon` | Tibu (45) | Cabeza de tiburón de frente con el morro redondo, aleta asomando por detrás, tripa blanca y una sonrisa enorme de dientes redondos | Un tiburón simpático con gafas de sol: nada de fauces ni de miedo |
| `koala` | Comandante Koa (50) | Cabeza gris, dos orejas enormes y peludas, nariz negra ovalada muy grande y ojos pequeños | El contraste: el jefe de la misión es un koala dormilón con auriculares |
| `rana` | Príncipe Croac (55) | Cabeza verde ancha con los dos ojos saltones encima, boca de lado a lado y mofletes. Hueco entre los ojos para la corona | El cuento del príncipe rana, que todos conocen |
| `lobo` | Lunar (70) | Lobo blanco azulado de frente: orejas altas en punta, mechones a los lados, hocico claro y ojos almendrados amables. Sin colmillos ni ceño | Es el guardián noble y bonachón; los lobos encantan de 8 a 12 años |
| `narval` | Narvi (75) | Cabeza redonda de ballena azul claro con un cuerno dorado en espiral hacia arriba, aletitas y tripa clara | «El unicornio del mar» |

**Accesorios nuevos** (en `EXTRAS`):

| Accesorio | Lo lleva | Dibujo |
|---|---|---|
| `mandarina` | Capi | Una mandarina con su hojita apoyada en la coronilla; se balancea un poco si `animated` |
| `gorra` | Capitana Vega | Gorra de plato: copa blanca, visera oscura, cinta del color de acento y una estrella dorada |
| `gafas-sol` | Tibu | Gafas de sol oscuras con reflejo y montura del color de acento |
| `auriculares` | Comandante Koa | Diadema por encima de la cabeza, un casco a cada lado y un micro pequeño |
| `bicornio` | Almirante Tinta | Sombrero de dos picos, oscuro, con ribete dorado y una estrella |
| `propulsor` | Turbo | Mochila cohete: dos toberas detrás de los hombros con llama (parpadea si `animated`) |
| `anillo` | Saturnina | Anillo de planeta inclinado alrededor de la cabeza (mitad por detrás, mitad por delante) con dos lunitas |
| `aura` | Superlumi | Corro de chispas de colores del arcoíris girando despacio alrededor de la cabeza y un destello arriba. Solo lo tiene el nivel 100 |

Los otros ocho avatares nuevos usan especies y accesorios que ya existen (Capitana Vega: `zorro` blanco; Almirante Tinta:
`pulpo`; Turbo: `pinguino`; Saturnina: `gato`; Drago Dorado: `dragon` con `corona`; Iris: `unicornio` con `alas`;
Superlumi: `alien`).

**Estilos de marco nuevos** (en `frameNodes` y `FRAME_STYLES`):

| Estilo | Marco | Dibujo |
|---|---|---|
| `comet` | Fugaz (2) | Aro fino y un cometa de cabeza brillante con la cola a lo largo de un tercio del aro; da vueltas si `animated`. Es el primer premio del juego: tiene que verse bonito |
| `paws` | Huellitas (17) | Aro con ocho huellas de patita alrededor, de dos tamaños |
| `gears` | Engranajes (22) | Aro metálico dentado y dos engranajes pequeños que giran si `animated` |
| `pixels` | Píxel (42) | Aro hecho de cuadraditos de cuatro colores, como un videojuego antiguo |
| `flowers` | Primavera (57) | Tallo verde con unas diez margaritas y hojitas |
| `galaxy` | Vía Láctea (97) | Dos brazos en espiral con polvo de estrellas que giran muy despacio |

Los marcos Esmeralda (`crystals`), Planetario (`orbit`), Boreal (`neon`) y Fuego azul (`flames`) son colores nuevos de
estilos que ya existen. Los **temas** son solo sus cinco colores: no piden arte.

Si hay que elegir, por este orden: insignias de rango y `prizeEl`; `comet`; `perro`, `capibara`, `estrella`; el resto.

### 4.6 Servidor (hecho)

**Como quedó** (detalle en `docs/API.md` §0.2 y §3, y en `docs/ARCHITECTURE.md`, servicio `progression`):

- El ajuste es `progression.settleLevels(userId)`; el motivo de monedero de lo que paga por niveles que ya se tenían es
  `level_<n>:camino` (en la zona de adultos, «Novedad del Camino · nivel N»), y el de una subida normal, `level_<n>`.
- Tras una vuelta a la versión anterior, la novedad puede llegar otra vez: entonces `fromLevel` es el nivel hasta el que la
  cuenta estaba pagada, y solo se guarda si de verdad recibió algo. Si la anterior seguía sin ver, se juntan en una.
- Los logros que salten durante el ajuste (el del nivel 15, por ejemplo) se conceden y salen como nuevos en Logros, pero sus
  monedas no van en `levelNews.rewards`: el monedero puede subir algo más de lo que dice el resumen.
- Mientras se pagan varios niveles de golpe, los desbloqueos automáticos por nivel esperan a su turno
  (`progression.unlockLevel`): cada cosmético y cada planeta sale en su nivel.
- `students[].level` también viaja en `GET /api/groups/:id/progress`.

Lo que se pidió:

**Migración `server/db/migrations/500_level_track.js`** (repetible: no hace nada si las columnas ya están):

| Columna | Tipo | Qué guarda |
|---|---|---|
| `users.levels_paid` | `INTEGER NOT NULL DEFAULT 0` | nivel hasta el que la cuenta está pagada con la tabla nueva. `0` = cuenta de antes del Camino, sin ajustar |
| `users.level_news` | `TEXT` (JSON), `NULL` por defecto | la novedad del Camino pendiente de enseñar; `NULL` = nada que contar |

Las cuentas que se crean con esta versión nacen con `levels_paid = 1` y sin novedad. Las que crea la versión anterior
(si se vuelve a ella un tiempo) nacen con el `0` por defecto, y al volver se ajustan como cualquier cuenta de antes.

**Reglas de pago** (todo dentro de una transacción; el planeta de nivel se sigue sacando de `control.activePacks()`):

1. *Ajuste*, siempre que `levels_paid < levelFromXp(xp).level` o `levels_paid = 0`: sea `nivel = levelFromXp(xp).level`
   y `antes = legacyLevelFromXp(xp).level` (siempre `antes ≤ nivel`). Para cada `n` de `max(levels_paid, 1) + 1` a `nivel`:
   si `n ≤ antes`, la versión anterior ya pagó ese nivel → `rewards.grant(levelCatchUp(n))`; si `n > antes`, es un nivel
   que regala la curva nueva → `rewards.grant(levelReward(n, { packs }))` y `events.emit('level_up', userId, { level: n })`,
   para que los logros de nivel y las misiones salten igual. Al final, `levels_paid = nivel`. Si la cuenta venía con
   `levels_paid = 0`, se guarda la novedad (abajo) aunque no haya recibido nada.
2. *Subir de nivel jugando* (`progression.addXp`): primero el ajuste, si falta; luego, por cada nivel nuevo,
   `rewards.grant(levelReward(n, { packs }), { reason: 'level_n' })`, `level_up`, y `levels_paid = n`.
3. El ajuste se hace **al entrar** (primera petición con sesión, antes de `checkUnlocks` y de lo del día nuevo: si no,
   `checkUnlocks` se adelanta, da los cosméticos de nivel por su cuenta y el resumen sale sin ellos) y al principio de `addXp`.
4. Repetir no paga dos veces: lo que manda es `levels_paid`, que se lee y se escribe en la misma transacción que el
   pago y viaja con la base (dos pestañas, reinicio a medias, copia restaurada). Los cosméticos y planetas ya eran
   idempotentes. Volver a la versión anterior y regresar: lo que aquella pagó (niveles hasta `antes`) solo recibe la
   diferencia. Queda un caso conocido y pequeño: si durante la vuelta atrás la versión anterior paga con su curva un nivel
   que esta ya había pagado, ese nivel cobra otra vez sus 50 monedas y 1 gema. No se puede evitar desde aquí.
5. `rewards.levelUps[].rewards` gana la clave `powerups` (`{ id: n }`): queda `{ coins, gems, powerups, chests, items, packs }`.
   El rango no viaja: el cliente lo saca con `rankUpAt(level)`.

**Lo que ve el cliente:**

- `GET /api/me` → `user.level`, `user.xpInLevel`, `user.xpToNext` como hoy (con la curva nueva). El rango no se envía en
  ninguna respuesta: es `rankFor(level)`.
- `GET /api/me` → `notices.levelNews`: `null` o

  ```json
  {"fromLevel":12,"toLevel":14,"rewards":{"coins":350,"gems":5,"powerups":{"double":1,"skip":1,"fifty":2},"chests":["silver"],"items":[{"kind":"frame","id":"fugaz"},{"kind":"title","id":"trotaplanetas"}],"packs":[]},"at":"2026-12-23T10:00:00.000Z"}
  ```

  Es el caso real de una cuenta con 4000 XP. `fromLevel` = nivel que tenía con la curva de antes; `toLevel` = el de ahora;
  `rewards` = lo que recibió de verdad en el ajuste (los objetos que ya tenía no salen). Se registra con `ctx.registry.addMeNotice('levelNews', …)`.
- `POST /api/me/level-news/seen` → `{"ok":true}`. Borra la novedad. Sin cuerpo; repetirlo no falla.
- `GET /api/shop` y la colección ya traen `howTo` («Se consigue al llegar al nivel N.») y `progress` para lo de nivel.

**`level` de otros jugadores** (siempre con ese nombre: número, o `null` en invitados):

| Dónde | Campo | Estado |
|---|---|---|
| Perfil público `{ id, username, level, … }`: `GET /api/leaderboards` y `/:type` (`entries[]`, `me`), `GET /api/friends` (`friends[]`, `incoming[]`, `outgoing[]`), `GET /api/friends/search`, bloqueados, `GET /api/profile/:username`, invitaciones y `friends_update` por WebSocket | `level` | ya viaja |
| Sala online (WebSocket), sala de espera, marcador, pizarra y podio del modo clase | `room.players[].level` | ya viaja |
| Clasificación final de la sala | `room.results.ranking[].level` | **falta**: añadirlo en `resultLine` (`server/realtime/lib/results.js`). El podio (`results.podium`) son ids de `room.players` |
| Informe guardado del modo clase, `GET /api/class-reports/:id` | `report.players[].level` | **falta**: el nivel al acabar la clase. Los informes antiguos no lo llevan: sin insignia |
| «Mis clases», `GET /api/groups/:id` | `members[].level` | ya viaja |
| Seguimiento del grupo, `GET /api/groups/:id/progress` | `students[].level` | **falta** (opcional: solo si la tabla de seguimiento enseña la insignia) |

**Tests que ya fallan por el cambio de curva, de nombres o por el marco del nivel 2** y hay que poner al día con el servidor:
`tests/unit/base-progression.test.js` (2), `base-users.test.js` (1), `eco-services.test.js` (1),
`tests/integration/base-me.test.js` (2) y `eco-shop.test.js` (1). Están al día.

### 4.7 Pantallas (hecho)

**Como quedó** (guía en `docs/CLIENT.md` §10.5): la pantalla es `views/niveles.js`; las piezas que usan las demás pantallas
(tarjeta y línea «Siguiente premio», el rango del perfil, la ventana de la novedad) están en `views/niveles/comun.js`, y sus
estilos, también los de la insignia de la barra superior, en `css/views/niveles.css`. La novedad se enseña en Inicio, una vez.
En la tienda y la colección, lo de nivel dice «Se consigue en el nivel N del Camino de niveles.» y su botón lleva a
`#/niveles?nivel=N`. En el móvil la insignia de la barra superior no cabe: el número de nivel del avatar toma el color del
rango y al Camino se entra desde Inicio y desde el perfil.

Tras la revisión (§6): la ventana del premio nunca es más alta que la pantalla y sus botones están siempre a la vista (en un
portátil, el dibujo a un lado y el texto al otro); el Camino cabe entero sin desplazar la página desde 657 px de alto (la
ventana de un navegador en un portátil de 1366×768), con una parte de arriba más compacta hasta 784 px (así vale también a pantalla completa en 1366×768); en el móvil hay
un botón fijo para volver arriba; lo que queda a más de cinco niveles no se cuenta («Te espera en el rango Leyenda»); y la
novedad se da por vista al cerrarla, no al aparecer.

Lo que se pidió:

- Ruta `#/niveles`. Parámetros tras `?`: `nivel` (1-100: se coloca en ese nivel y abre su detalle; sin él, en el del
  jugador) y `volver` (ruta a la que vuelve el botón de atrás, como en el resto del juego). Ejemplo: `#/niveles?nivel=15&volver=/tienda`.
- Para pintar: `levelPrizes(n, { packs })` por nivel, `rankFor`, `rankEl`, `prizeEl`, `nextPrize(me.level, { packs })`,
  `nextRankUp(me.level)`. Lo que falta para el siguiente premio es `me.xpToNext − me.xpInLevel`.
- Un nivel está conseguido si `n ≤ me.level`. Si su cosmético está en la colección se puede poner con
  `POST /api/inventory/equip`.
- La novedad: si `notices.levelNews` no es `null`, se enseña «¡Novedad! El Camino de niveles» con su resumen y se llama a
  `POST /api/me/level-news/seen`.
- Al subir de nivel: los premios de `levelUps[].rewards` (ahora también `powerups`), el rango nuevo si `rankUpAt(level)`
  («¡Nuevo rango: Explorador!») y `nextPrize(level)`.

### 4.8 Ritmo y economía medidos

Medido con el servidor real (20 partidas por caso, niño que tarda 7 s por pregunta): XP media de una partida.

| Curso | Aciertos | Partida rápida | Contrarreloj | Supervivencia | Campaña |
|---|---|---|---|---|---|
| 1.º | 55 % | 81 | 59 | 70 | 61 |
| 1.º | 75 % | 128 | 107 | 124 | 91 |
| 1.º | 90 % | 154 | 152 | 434 | 110 |
| 3.º | 55 % | 87 | 95 | 81 | 89 |
| 3.º | 75 % | 138 | 129 | 205 | 111 |
| 3.º | 90 % | 185 | 198 | 475 | 151 |
| 5.º | 55 % | 120 | 125 | 93 | 102 |
| 5.º | 75 % | 176 | 160 | 238 | 166 |
| 5.º | 90 % | 232 | 231 | 680 | 180 |

Una partida típica son unas **140 XP** (de 60 a 230) y unas 40 monedas (de 12 a 80). Aparte, las tres misiones del día dan
unas 100 XP y 150 monedas, y las tres de la semana, unas 330 XP y 7 gemas. No medido con el servidor: batallas online
(mismas 10 XP por acierto y 20 por terminar: una batalla de 7 preguntas da menos que una partida rápida).

**El modo clase** da desde el cierre la misma experiencia que cualquier partida: 10 XP por acierto y 20 por terminar, sin
multiplicador de dificultad (antes, 5 por acierto: una clase de 5 preguntas daba 45 XP como mucho y nadie llegaba al nivel 2).
Una clase de 10 preguntas con 7 u 8 aciertos son unas 95 XP; una de 5 preguntas con 4 aciertos, 60 (justo el nivel 2).

| Nivel | XP ahora | Partidas ahora | XP antes | Partidas antes |
|---|---|---|---|---|
| 1 → 2 | 60 | menos de 1 | 100 | 1 |
| 4 → 5 | 180 | 1 | 250 | 2 |
| 9 → 10 | 380 | 3 | 500 | 4 |
| 19 → 20 | 780 | 6 | 1000 | 7 |
| 29 → 30 | 1180 | 8 | 1500 | 11 |
| 49 → 50 | 1500 | 11 | 2500 | 18 |
| 99 → 100 | 1500 | 11 | 5000 | 36 |

Para llegar al 100 hacen falta 121 860 XP (antes, 252 450): unas 870 partidas en vez de 1800. En un curso de 35 semanas
(cuentas hechas con las medias de arriba, no medidas con niños):

| Quién | XP por semana | Al acabar el curso |
|---|---|---|
| Solo juega en clase, una partida de 10 preguntas a la semana | unas 95 | nivel 12, Explorador |
| Solo juega en clase, dos o tres partidas a la semana | 190-285 | nivel 18 a 22, Explorador o Piloto |
| Además juega por su cuenta un rato a la semana (unas cinco partidas) | unas 700 | nivel 35, Navegante |
| Juega tres ratos por semana | unas 2100 | nivel 67, Almirante (de Comandante a Guardián según lo que acierte) |
| Juega a diario y hace sus misiones | unas 5500 | nivel 100 en cinco o seis meses |

Con la XP que ya tienen, las cuentas de hoy suben: del 5 al 6, del 10 al 11, del 20 al 22, del 30 al 34, del 50 al 61.

El Camino entero reparte 9875 monedas (antes 4950), 199 gemas (antes 99), 78 comodines (antes ninguno) y 29 cofres
(10 de madera, 9 de plata y 10 de oro; antes 20 de madera). Todos los planetas de monedas juntos cuestan 13 500; ningún
nivel, salvo el 100, da en mano más monedas que el planeta más barato (500), ni tantas gemas como cuesta un cofre de oro (15).

**Contando lo que llevan dentro los cofres.** Esas cifras son lo que el nivel da en mano. Un revisor abrió 100 000 cofres de
cada clase con `server/data/loot.js`: de media, el de madera da 80 monedas; el de plata, 210; y el de oro, 450 monedas y 5,5
gemas (más algún comodín y, a veces, un cosmético). Con eso el Camino entero viene a repartir unas 17 000 monedas y 250 gemas
(antes, unas 6550 y 99): unas 10 500 monedas y 150 gemas más que antes, repartidas en 870 partidas. Los niveles de rango del 50
al 90 dan un cofre de oro, que en la tienda cuesta 15 gemas, además de sus 5 gemas. Medido por el mismo revisor con 3600
partidas reales (con la tabla de antes del cierre, que daba más monedas en mano y menos cofres de oro): los niveles y sus cofres
pasan de ser el 7-9 % de las monedas que entran al 15-19 %, y el total de monedas que gana un niño sube un 9-12 %. Tras el
cierre no se ha vuelto a medir con partidas; la cuenta de arriba está hecha con la tabla nueva.

### 4.9 El Camino, nivel a nivel

Generada desde `LEVEL_TRACK`: si no coincide con el código, manda el código.

| Nivel | XP para llegar | Premio principal | Además |
|---|---|---|---|
| 2 | 60 | Marco Fugaz | 50 monedas, 1 gema |
| 3 | 100 | Título «Mente curiosa» | 50 monedas, 1 gema |
| 4 | 140 | Lote de 2 comodines (1 Doble, 1 Saltar) | 50 monedas, 1 gema |
| 5 | 180 | Avatar Dino | Cofre de madera, 50 monedas, 1 gema |
| 6 | 220 | Título «Cadete espacial» | 50 monedas, 1 gema |
| 7 | 260 | Marco Estrellado | 50 monedas, 1 gema |
| 8 | 300 | Planeta de nivel (hoy, Planeta Abisal) | 150 monedas, 1 gema |
| 9 | 340 | 3 gemas | 50 monedas |
| | | **Rango Explorador (10-19)** | |
| 10 | 380 | **Avatar Astro** | Cofre de plata, 100 monedas, 2 gemas |
| 11 | 420 | Bolsa de 150 monedas | 1 gema |
| 12 | 460 | Tema Selva | Título «Explorador estelar», 50 monedas, 1 gema |
| 13 | 500 | 2 comodines 50/50 | 50 monedas, 1 gema |
| 14 | 540 | Título «Trotaplanetas» | 50 monedas, 1 gema |
| 15 | 580 | Avatar Toby | Cofre de madera, 50 monedas, 1 gema |
| 16 | 620 | 4 gemas | 50 monedas |
| 17 | 660 | Marco Huellitas | 50 monedas, 1 gema |
| 18 | 700 | Cofre de plata | 50 monedas, 1 gema |
| 19 | 740 | Lote de 3 comodines (1 Congelar, 1 Doble, 1 Saltar) | 50 monedas, 1 gema |
| | | **Rango Piloto (20-29)** | |
| 20 | 780 | **Avatar Merlín** | Título «Piloto galáctico», Cofre de plata, 100 monedas, 2 gemas |
| 21 | 820 | Bolsa de 200 monedas | 1 gema |
| 22 | 860 | Marco Engranajes | 50 monedas, 1 gema |
| 23 | 900 | 3 comodines Congelar | 50 monedas, 1 gema |
| 24 | 940 | Título «Saltalunas» | 50 monedas, 1 gema |
| 25 | 980 | Avatar Capi | Cofre de madera, 50 monedas, 1 gema |
| 26 | 1020 | 5 gemas | 50 monedas |
| 27 | 1060 | Tema Desierto de Marte | 50 monedas, 1 gema |
| 28 | 1100 | Cofre de plata | 50 monedas, 1 gema |
| 29 | 1140 | Lote de 3 comodines (1 50/50, 1 Escudo, 1 Saltar) | 50 monedas, 1 gema |
| | | **Rango Navegante (30-39)** | |
| 30 | 1180 | **Avatar Polar** | Cofre de plata, 150 monedas, 3 gemas |
| 31 | 1220 | Bolsa de 250 monedas | 1 gema |
| 32 | 1260 | Tema Medianoche | 50 monedas, 1 gema |
| 33 | 1300 | 2 comodines Escudo | 50 monedas, 1 gema |
| 34 | 1340 | Título «Cazacometas» | 50 monedas, 1 gema |
| 35 | 1380 | Avatar Lolo | Título «Navegante cósmico», Cofre de madera, 50 monedas, 1 gema |
| 36 | 1420 | 6 gemas | 50 monedas |
| 37 | 1460 | Marco Esmeralda | 50 monedas, 1 gema |
| 38 | 1500 | Cofre de plata | 50 monedas, 1 gema |
| 39 | 1500 | Lote de 4 comodines (2 50/50, 1 Escudo, 1 Saltar) | 50 monedas, 1 gema |
| | | **Rango Capitán (40-49)** | |
| 40 | 1500 | **Avatar Capitana Vega** | Cofre de plata, 150 monedas, 3 gemas |
| 41 | 1500 | Bolsa de 300 monedas | 1 gema |
| 42 | 1500 | Marco Píxel | 50 monedas, 1 gema |
| 43 | 1500 | 3 comodines Doble | 50 monedas, 1 gema |
| 44 | 1500 | Título «Turboneuronas» | 50 monedas, 1 gema |
| 45 | 1500 | Avatar Tibu | Cofre de madera, 50 monedas, 1 gema |
| 46 | 1500 | 7 gemas | 50 monedas |
| 47 | 1500 | Tema Menta | 50 monedas, 1 gema |
| 48 | 1500 | Cofre de plata | 50 monedas, 1 gema |
| 49 | 1500 | Lote de 4 comodines (1 Congelar, 1 Doble, 1 Escudo, 1 Saltar) | 50 monedas, 1 gema |
| | | **Rango Comandante (50-59)** | |
| 50 | 1500 | **Avatar Comandante Koa** | Título «Comandante del universo», Cofre de oro, 200 monedas, 5 gemas |
| 51 | 1500 | Bolsa de 350 monedas | 1 gema |
| 52 | 1500 | Tema Nebulosa rosa | 50 monedas, 1 gema |
| 53 | 1500 | 3 comodines Escudo | 50 monedas, 1 gema |
| 54 | 1500 | Título «Enciclopedia con patas» | 50 monedas, 1 gema |
| 55 | 1500 | Avatar Príncipe Croac | Cofre de madera, 50 monedas, 1 gema |
| 56 | 1500 | 8 gemas | 50 monedas |
| 57 | 1500 | Marco Primavera | 50 monedas, 1 gema |
| 58 | 1500 | Cofre de plata | 50 monedas, 1 gema |
| 59 | 1500 | Lote de 5 comodines (1 50/50, 2 Congelar, 1 Doble, 1 Escudo) | 50 monedas, 1 gema |
| | | **Rango Almirante (60-69)** | |
| 60 | 1500 | **Avatar Almirante Tinta** | Cofre de oro, 200 monedas, 5 gemas |
| 61 | 1500 | Bolsa de 400 monedas | 1 gema |
| 62 | 1500 | Marco Planetario | 50 monedas, 1 gema |
| 63 | 1500 | Lote de 4 comodines (3 50/50, 1 Escudo) | 50 monedas, 1 gema |
| 64 | 1500 | Título «Lumbrera cósmica» | 50 monedas, 1 gema |
| 65 | 1500 | Avatar Turbo | Cofre de madera, 50 monedas, 1 gema |
| 66 | 1500 | 9 gemas | 50 monedas |
| 67 | 1500 | Tema Rayos y truenos | 50 monedas, 1 gema |
| 68 | 1500 | Cofre de oro | 50 monedas, 1 gema |
| 69 | 1500 | Lote de 5 comodines (2 50/50, 1 Congelar, 1 Doble, 1 Escudo) | 50 monedas, 1 gema |
| | | **Rango Guardián (70-79)** | |
| 70 | 1500 | **Avatar Lunar** | Cofre de oro, 250 monedas, 5 gemas |
| 71 | 1500 | Bolsa de 450 monedas | 1 gema |
| 72 | 1500 | Tema Arrecife de coral | 50 monedas, 1 gema |
| 73 | 1500 | Lote de 5 comodines (3 Congelar, 1 Escudo, 1 Saltar) | 50 monedas, 1 gema |
| 74 | 1500 | Título «As de la galaxia» | 50 monedas, 1 gema |
| 75 | 1500 | Avatar Narvi | Cofre de madera, 50 monedas, 1 gema |
| 76 | 1500 | 10 gemas | 50 monedas |
| 77 | 1500 | Marco Luces del norte | 50 monedas, 1 gema |
| 78 | 1500 | Cofre de oro | 50 monedas, 1 gema |
| 79 | 1500 | Lote de 6 comodines (2 50/50, 1 Congelar, 1 Doble, 1 Escudo, 1 Saltar) | 50 monedas, 1 gema |
| | | **Rango Supernova (80-89)** | |
| 80 | 1500 | **Avatar Nova** | Cofre de oro, 250 monedas, 5 gemas |
| 81 | 1500 | Bolsa de 475 monedas | 1 gema |
| 82 | 1500 | Marco Fuego azul | 50 monedas, 1 gema |
| 83 | 1500 | Lote de 4 comodines (3 Escudo, 1 Saltar) | 50 monedas, 1 gema |
| 84 | 1500 | Título «Supermente» | 50 monedas, 1 gema |
| 85 | 1500 | Avatar Saturnina | Cofre de madera, 50 monedas, 1 gema |
| 86 | 1500 | 11 gemas | 50 monedas |
| 87 | 1500 | Tema Isla del tesoro | 50 monedas, 1 gema |
| 88 | 1500 | Cofre de oro | 50 monedas, 1 gema |
| 89 | 1500 | Lote de 6 comodines (1 50/50, 1 Congelar, 2 Doble, 1 Escudo, 1 Saltar) | 50 monedas, 1 gema |
| | | **Rango Leyenda (90-100)** | |
| 90 | 1500 | **Avatar Drago Dorado** | Cofre de oro, 300 monedas, 5 gemas |
| 91 | 1500 | Bolsa de 500 monedas | 1 gema |
| 92 | 1500 | Tema Big Bang | 50 monedas, 1 gema |
| 93 | 1500 | Lote de 4 comodines (3 Doble, 1 Escudo) | 50 monedas, 1 gema |
| 94 | 1500 | Título «Leyenda viva» | 50 monedas, 1 gema |
| 95 | 1500 | Avatar Iris | Cofre de madera, 50 monedas, 1 gema |
| 96 | 1500 | 12 gemas | 50 monedas |
| 97 | 1500 | Marco Vía Láctea | 50 monedas, 1 gema |
| 98 | 1500 | Cofre de oro | 50 monedas, 1 gema |
| 99 | 1500 | Lote de 10 comodines (2 50/50, 2 Congelar, 2 Doble, 2 Escudo, 2 Saltar) | 50 monedas, 1 gema |
| 100 | 1500 | Avatar Superlumi | Cofre de oro, 1000 monedas, 10 gemas |

### 4.10 Insignias de rango junto a los nombres (hecho)

Pieza: `RankBadge(level, { pin, size, number, animated, class })` y `rankLabel(level)` en `public/js/ui/rank.js` (también desde
`/js/ui/index.js`). Dibuja `rankEl` y devuelve `null` si no hay nivel (invitados, respuestas o informes de antes del Camino),
así que se pone siempre sin preguntar. Con lector de pantalla dice «rango Explorador, nivel 12».
`Leaderboard` y `Podium` (`ui/leaderboard.js`) la ponen solos si la entrada trae `level`. Test: `tests/unit/niveles-insignias.test.js`.

**Dónde va: prendida en la esquina de abajo a la derecha del avatar** (`pin: true` → `.rank-pin`, `game.css`), no en la línea
del nombre. Mide el 42 % del avatar y nunca menos de 20 px. Solo lleva el número del nivel en el podio (donde mide 32 px o más).

| Pantalla | Sitio | Tamaño | Número |
|---|---|---|---|
| Sala de espera (`sala/lobby.js`): fichas de jugador | avatar de la ficha | 25-29 px | no (debajo ya pone «Nivel 12 · Liga Plata») |
| Sala de espera: ventana «Invitar amigos» · compañeros del alumno en modo clase | avatar | 20-22 px | no |
| Cuenta atrás («¡Rivales encontrados!», `sala/juego.js`) | avatar | 38 px (24 en móvil) | no |
| Clasificación en vivo de la partida (`RankList`, `sala/comun.js`): tira, panel y tabla | avatar | 20-22 px | no |
| Final de sala y de batalla: podio · resto de puestos | avatar | 31-47 px · 20-22 px | sí · no |
| Clasificaciones: podio · filas · «tu puesto» | avatar | 30-50 px · 20-22 px | sí · no |
| Amigos: tarjetas, solicitudes, enviadas y búsqueda · Online: amigos conectados | avatar | 20-26 px | no |
| Pizarra del modo clase: alumnos que entran y lista «Alumnos» | avatar | 20-24 px | no |
| Pizarra: clasificación entre preguntas · podio · «siguientes puestos» | avatar | 20-29 px | **no** (`Podium({ rankNumber: false })`) |
| Informe de una clase (`clase/informe.js`, «Por alumno») | junto a la etiqueta «Con cuenta» (ahí no hay avatares) | 20 px | no |
| «Mis clases»: lista de alumnos y cabecera de la ficha (`StudentAvatar`) | avatar | 20-22 px | no (debajo pone «Nivel 12») |

Sin insignia a propósito: quién falta por contestar en la pizarra (`clase-who`: 30 nombres en fichas de 27 px, y ahí se mira
quién contesta, no su rango), «Quién puede necesitar ayuda» del informe (no se junta el rango con «necesita ayuda»), el
menú de opciones de un jugador, los avisos y frases con el nombre dentro, y las tablas de «Mis clases» cuya respuesta no
trae `level` (seguimiento, deberes, premios: `StudentAvatar` la pondrá sola si un día lo trae).

Decisiones:

- En el avatar y no en la línea del nombre: es lo único que no desplaza ni recorta nunca un nombre de 16 letras y se ve
  siempre, también a 390 px y con 30 alumnos en la pizarra. Tras el nombre, o le quitaba 26 px (y cortaba nombres que hoy
  caben) o había que esconderla cuando no cabía, y entonces justo los niños de nombre largo se quedaban sin insignia.
  Comprobado en el navegador: quitar todas las insignias de una pantalla no mueve ni un elemento.
- Es el mismo sitio que usa la barra superior en el móvil: el niño aprende una sola vez dónde mirar.
- En la pizarra, discreta: del tamaño mínimo y sin número, ni siquiera en el podio. La clasificación de la clase sigue
  ordenada por puntos de la partida; no hay ninguna lista ordenada por nivel o rango.
- En la pizarra el profe las puede quitar: «Qué se proyecta» (el ojo de la barra) → «Mostrar las insignias de rango». Se guarda
  en ese ordenador con las demás opciones de proyección (`loadViewPrefs().badges`), pone la clase `clase-proj--sin-insignias`
  en la raíz de la pizarra y vale para todas sus pantallas. Comprobado: 20 insignias a la vista → 0, y ningún alumno se mueve.
- Las vistas importan `'/js/ui/rank.js'` directamente, y `rank.js` carga `/shared/levels.js` con un `import()` que puede
  fallar: una pestaña abierta con la versión anterior (su catálogo no casa con la tabla nueva y su arte no tiene `rankEl`)
  sigue funcionando, sin insignias. Por lo mismo no se han añadido exportaciones nuevas a `sala/comun.js`.
- El nivel de la insignia es el de `room.players[].level`; en el final, si falta, el de `results.ranking[].level`.

## 5. Decisiones

Cada una, con su porqué en una línea.

**Curva**

- `xpToNext(n) = min(1500, 60 + 40·(n − 1))`: cada nivel cuesta menos que antes (`100 + 50·(n − 1)`), así que con la misma XP nadie baja; lo demuestra el test recorriendo toda la XP de 0 a 254 450.
- El primer nivel cuesta 60 XP: es lo que saca de media en una partida individual un niño de 1.º que acierta la mitad, así que casi todos suben de nivel en su primera partida (y en su primera clase, con 4 aciertos de 5: por eso el modo clase da ya 10 XP por acierto, §6).
- Ningún nivel pasa de 1500 XP (unas 11 partidas): antes el último pedía 5000 (36 partidas) y llegar al 100 eran 1800 partidas, más de lo que juega un niño en toda primaria.
- Se cambia toda la curva y no solo los niveles altos: una sola fórmula, y la subida de las cuentas de hoy (uno a cuatro niveles) sirve de regalo de bienvenida al Camino.
- La curva de antes se queda en `shared/levels.js` (`legacyXpToNext`): hace falta para saber qué niveles pagó ya la versión anterior.

**Rangos**

- Cadete, Explorador, Piloto, Navegante, Capitán, Comandante, Almirante, Guardián, Supernova, Leyenda: una tripulación que asciende y, arriba, tres nombres de leyenda; todos palabras que un niño de 6 años entiende.
- Cada rango tiene un color y una silueta de insignia propios: a 20 px no se puede leer, hay que reconocerla por la forma. Ninguno es gris: en este juego el gris es lo apagado o bloqueado, y Cadete (turquesa) no puede parecer «sin rango».
- El rango no se guarda ni viaja por la red: es `rankFor(level)`, un solo sitio donde está escrito.

**Títulos y rangos**

- Los títulos conflictivos cambian de nombre y no de nivel: el contrato pide que lo que se daba en un nivel se siga dando ahí, y así el título del nivel 20 pasa a celebrar el rango que se estrena («Piloto galáctico»).
- Regla, con test: un título solo nombra un rango si se consigue en un nivel de ese rango o más alto; ningún título de logro o de liga nombra rangos.
- «Explorador novato» (el título con el que se nace) pasa a «Aprendiz espacial»: un Cadete no puede llamarse Explorador.
- El logro del nivel 50 pasa a llamarse «Medio Camino» (antes «Leyenda del universo», cuando el rango Leyenda no llega hasta el 90). Mismo `id` (`nivel-50`), mismo premio y salta igual: solo cambia el nombre.

**Tabla de premios**

- Cada tramo de diez niveles repite el mismo ritmo (monedas, marco o tema, comodines, título, avatar, gemas, tema o marco, cofre, lote de comodines, avatar de rango): el niño aprende pronto que «en el 5 y en el 0 hay avatar». El ritmo se repite; las cantidades, no (ver la regla siguiente).
- Avatar cada cinco niveles, del 5 al 100: es el premio que más se desea y así nunca queda a más de cinco niveles.
- 51 niveles con cosmético (se pedían 45) y nunca más de cuatro seguidos sin uno.
- Cada nivel conserva las 50 monedas y la gema de siempre como acompañamiento: así la tabla nueva siempre da lo de antes o más y la diferencia para quien ya juega nunca es negativa.
- El cofre de madera de cada cinco niveles sigue en los acabados en 5; en los de rango lo sustituye uno mejor (plata hasta el 40, oro desde el 50).
- El planeta sigue saliendo del manifiesto; la tabla solo dice «aquí va el planeta» (nivel 8) y lleva una bolsa de 150 monedas que hace de premio principal si el profe lo tiene apagado.
- Los premios crecen con el nivel y no se repiten al pie de la letra, porque los niveles altos cuestan más partidas: cada bolsa de monedas y cada bolsa de gemas es mayor que la anterior, los comodines valen cada tramo lo mismo o más a precio de tienda, y el cofre del 8 es de plata hasta el 58 y de oro desde el 68. Con test (`los premios crecen con el nivel`).
- Los comodines son los cinco de la tienda, nunca más de tres de una clase en un nivel: ya se regalaban en cofres y recompensas diarias y no dan ventaja nueva en las partidas. El nivel acabado en 9 es siempre un lote surtido (así no hay una bolsa de monedas a cada lado del nivel de rango). En modo clase y reto diario no se usan: quien solo juega en clase tiene dos niveles de cada diez que le sirven de poco.
- El nivel 2 da un marco: en la primera partida ya hay algo que ponerse.
- El nivel 100 da a Superlumi (la mascota), 1000 monedas, 10 gemas y cofre de oro: el final tiene que notarse.

**Cosméticos nuevos**

- Nueve especies nuevas (perro, capibara, estrella, ajolote, tiburón, koala, rana, lobo, narval) y ocho avatares con especies que ya existen: lo nuevo donde más ilusión hace y el resto sin coste de dibujo.
- Los avatares de rango llevan el rango en el nombre o en el tema (Capitana Vega, Comandante Koa, Almirante Tinta, Lunar el guardián, Nova, Drago Dorado): se nota que es «el del rango».
- Nada de armas, monstruos ni caras de enfado: el tiburón sonríe y el lobo es bonachón.
- Hay personajes femeninos, masculinos y sin género (Capitana Vega, Iris, Saturnina, Nova, Príncipe Croac, Toby, Capi).
- Temas y títulos son solo datos (cinco colores, un nombre): dan muchos premios distintos sin pedir arte.
- Seis estilos de marco nuevos y cuatro marcos que son colores nuevos de estilos que ya hay.

**Economía**

- El Camino entero da en mano 4925 monedas y 100 gemas más que antes en 99 niveles (de media, por nivel, lo que una partida buena), y contando lo que llevan dentro sus cofres, unas 10 500 monedas y 150 gemas más (§4.8).
- Ningún nivel menos el 100 da en mano más monedas que el planeta más barato ni tantas gemas como cuesta un cofre de oro: subir de nivel ayuda, pero la tienda sigue costando partidas. (Los niveles de rango del 50 en adelante y los acabados en 8 desde el 68 dan un cofre de oro, que vale 15 gemas en la tienda: es su premio.)
- Los límites están como números en el test: si alguien toca la tabla y se pasa, falla.

**Los que ya juegan**

- Se guarda en la base «hasta qué nivel está pagada la cuenta con la tabla nueva» (`users.levels_paid`), en la misma transacción que el pago: es lo único que aguanta dos pestañas, reinicios y copias restauradas.
- `levelCatchUp(n)` está en `shared/levels.js` y no en el servidor: la diferencia la define y la prueba quien define la tabla.
- Los niveles que alguien gana solo por el cambio de curva se pagan enteros y emiten `level_up`: nunca se le pagaron y los logros de nivel tienen que saltar.
- La novedad se guarda en la base (`users.level_news`) hasta que el niño la ve, y se da por vista cuando cierra la ventana, no cuando aparece: si cierra o recarga la pestaña con ella delante, vuelve a salir.

## 6. El cierre: lo que cambió tras la revisión

Tres revisores (servidor y actualización, navegador, contenido) probaron lo hecho. Esto es lo que se cambió, lo que se dejó
como estaba y por qué. Los guiones y sus salidas están fuera del repositorio.

**Pestañas que se quedan abiertas al actualizar** (lo más grave; no era del Camino, venía de las preguntas con sonido que se
publican a la vez). Una pestaña abierta con la versión anterior no podía jugar después: «Esta pantalla se ha mareado», y
«Reintentar» fallaba igual. En esta rama se resolvió con un archivo propio (`core/stale.js`) que recargaba la pestaña sola; la
versión publicada lo resolvió a la vez de otra manera, y **al juntar las dos se ha dejado solo la suya** (§7): cuando esa pestaña
abre una pantalla que aún no había visitado ve «Hay una versión nueva del juego» y, al pulsar «Recargar», aparece en esa
pantalla ya con el juego nuevo. No se pierde nada: la partida a medias, el sitio en la sala y el resultado sin enseñar se
recuperan solos. Las pantallas que la pestaña ya tenía cargadas (una partida o una clase en marcha) siguen como estaban hasta
que se sale de ellas.

**La tabla de premios** (§4.9). Del 38 al 99 se repetía al pie de la letra y algunos premios encogían al subir. Cambios: el
nivel acabado en 9 es siempre un lote de comodines, creciente (antes, bolsa de monedas en el 29, 49, 69 y 89, igual que la
del nivel de después del rango); las gemas no se repiten (3, 4, 5, 6, 7, 8, 9, 10, 11 y 12); los comodines de los acabados en 3
y en 9 valen cada tramo lo mismo o más; el cofre del 68, el 78 y el 88 es de oro; y la bolsa del 81 es de 475 monedas (había
tres de 500). Los niveles 2 a 15 no cambian y ningún nivel da menos gemas ni peor cofre que antes del cierre. No se han añadido cosméticos: la propuesta de
un título o un tema más por tramo desde el 40 queda para otra vez.

**La experiencia del modo clase** pasa de 5 a 10 XP por acierto (`ONLINE_RULES.classXpPerCorrect`), la de cualquier partida.
Las monedas de la clase no cambian. Es una regla de antes del Camino y la decide el dueño: se vuelve atrás con ese número.

**Cadete, en turquesa**, y el interruptor de la pizarra para quitar las insignias (§4.10).

**La celebración al subir de nivel** enseña en grande el premio principal («Tu premio · Avatar Astro»), por encima de las
monedas que lo acompañan y del «Siguiente premio»; si es una bolsa de monedas o de gemas, se ven sus contadores. El nivel 100
dice «¡Nivel 100: fin del Camino!». No se ofrece ponérselo desde ahí: se hace en el Camino o en la colección.

**La ventana del premio y el Camino en un portátil** (§4.7). **Textos**: «Ya llevas el avatar Toby» (faltaba el artículo);
lo lejano no se cuenta en niveles; «de experiencia» en las frases y «XP» solo como unidad junto a las barras; «¡Una partida
más!» en Inicio solo cuando faltan 250 o menos.

**Nombres** (mismo `id`): Comandante Koko → **Comandante Koa** (sonaba igual que Coco, el oso del principio); Nébula →
**Saturnina** (no se confunde con el tema Nebulosa rosa ni recuerda a un personaje de cine); Aurora → **Iris** y el marco
Boreal → **Luces del norte** (había tres «auroras»); Súper Lumi → **Superlumi** (el prefijo va unido y sin tilde); el título
Estrella fugaz → **Cazacometas** (ya había un marco Fugaz); Crack de la galaxia → **As de la galaxia**. La escarapela del
sombrero de Almirante Tinta es celeste (roja con estrella dorada recordaba a una insignia militar de verdad).

**Lo que se deja como estaba, y por qué**

- Los nombres de los rangos. Explorador, Capitán y Guardián solo tienen forma masculina y el juego no sabe (ni debe saber) si
  juega una niña o un niño. «Explorador» lo pide el contrato (§2.3): lo decide el dueño. Alternativas sin género:
  Astronauta, Timonel, Centinela; y los títulos «Astronauta estelar», «Piloto de la galaxia», «Navegante del cosmos».
- «Te faltan 1.380 de experiencia»: se deja el número exacto, que casa con la barra de al lado. Decirlo en partidas («unas 10
  partidas») sería una media que a un niño que va despacio le saldría el doble.
- La línea «Rango Capitán en el nivel 40» de la tarjeta «Tu rango» sigue oculta en los portátiles (se ve en pantallas grandes
  y en el móvil): cada renglón de arriba le quita alto al camino, y el rango que viene se ve en la fila de rangos y en el camino.
- Con «texto grande» y letra para dislexia a la vez, en el móvil, algún nombre de rango no cabe en su botón de la fila de
  rangos, y con texto grande a 1366×768 la página se desplaza. No se ha tocado.
- Los apodos largos se cortaban en la sala de espera de la pizarra («Vera_C…»): ya pasaba en la versión publicada (las
  insignias van prendidas al avatar y no le quitan sitio al nombre). Arreglado al juntar (§8): con ratón, el botón de sacar a
  un alumno ya no le quita sitio al nombre mientras no se ve. En una pizarra táctil sigue como estaba.
- La novedad de una cuenta de nivel 1 que no recibe nada: la ventana lo cuenta bien («Estás en el nivel 1 · Mira todo lo que
  te espera en el Camino»), sin lista vacía.
- Las insignias de Capitán y Comandante se parecen en gris a 20 px, y la de Almirante pierde los laureles a ese tamaño: son
  rangos vecinos y con color se distinguen. Superlumi es el avatar más sencillo de los 17. Sin tocar.
- Pingu y Bolt, avatares de antes de esta mejora, son también nombres de personajes con dueño. No se han tocado porque ya
  hay niños que los tienen; conviene que el dueño lo sepa.
- Una clase en marcha durante la actualización enseñaba en su sala el nivel que cada alumno tenía antes. Arreglado al juntar
  (§8): al recuperar la sala, el nivel se vuelve a calcular con la experiencia de cada cuenta.

## 7. La unión con la versión publicada

Mientras se hacía el Camino, la versión publicada siguió su marcha: el aviso de versión nueva para las pestañas abiertas,
«Elegir planetas» en Inicio, el «Volver» del modo clase y el Planeta Banderas solo con banderas reales. Al juntar las dos:

- **Pestañas que se quedan abiertas al actualizar: queda un solo mecanismo, el de la versión publicada** (`shared/version.js` →
  `VIEWS_VERSION`; `docs/CLIENT.md` §4.10 quater). El de esta rama se ha retirado entero: `public/js/core/stale.js`, su
  importación al principio de 53 vistas, `CLIENT_EPOCH` y `__tgEpoch` en `routes.js` y su test. Lo que cambia para quien está
  delante: la pestaña ya no se recarga sola; ve «Hay una versión nueva del juego» y pulsa «Recargar».
- **`VIEWS_VERSION` sube de `'2'` a `'3'`**, y hace falta: 14 vistas usan módulos comunes que la versión publicada no tiene
  (`/js/ui/rank.js`, `/shared/levels.js`, `/js/core/sounds-wanted.js`) y el Camino pide a `ui/index.js` tres piezas nuevas
  (`RankMedal`, `PrizeArt`, `useLevelsCss`).
- **Inicio** lleva las dos cosas: `div.inicio-hero__cta` contiene `div.inicio-hero__play` (¡JUGAR! y, debajo, el enlace
  `a.inicio-pick` «Elegir planetas») y `div.niv-home` (la tarjeta «Siguiente premio» y el próximo destino de la Campaña).
  Se ven en dos renglones alineados, «¡JUGAR! | premio» y «Elegir planetas | Próximo destino», y apilados si el héroe es
  estrecho (móvil, y ventanas de 1100 a 1270 px de ancho). ¡JUGAR! conserva el ancho que tenía en la versión publicada y el
  nombre del premio nunca se corta (`css/views/inicio.css`, `.niv-home-host`; `docs/CLIENT.md` §10.5).
- **Migraciones**: la última publicada es la `490_question_sounds` y el Camino añade la `500_level_track` (solo dos columnas en
  `users`). Probado sobre una base creada con la versión publicada: se aplica al arrancar y las cuentas se ponen al día al entrar.

Cómo se comprobó que no se perdía nada de ninguna de las dos: archivo por archivo con git (los 50 que solo tocó la versión
publicada son idénticos a los suyos salvo `shared/version.js`; los 125 que solo tocó esta rama, idénticos salvo la línea de
`stale.js` y los comentarios que la nombraban; los 11 que tocaron las dos, a mano); todas las importaciones del cliente con el
enlazador de módulos del motor (195 archivos, 3.310 nombres); y, en Chromium, pestañas abiertas con la versión publicada antes de
cambiar el servidor por este: una niña en Inicio que abre la Tienda, otra a media partida que la termina, y un profe que abre
un informe, una clase de «Mis clases» y unos deberes nuevos.

Tests que quedan de guardia: `tests/unit/aula-version-vistas.test.js` (todo lo que el cliente importa existe; si una pantalla
usa algo nuevo de los módulos comunes hay que subir `VIEWS_VERSION`) y `tests/integration/aula-pestana-anterior.test.js` (lo que
contesta el servidor a una pestaña de otra versión).

**Lo que el aviso no cubre** (ya pasaba en la versión publicada): el servidor solo filtra las pantallas de primer nivel. Las
piezas que una pantalla reparte con `import()` (`clase/*.js`, `mis-clases/*.js`, `registro/codigo.js`, `inicio/descanso.js`) le
llegan nuevas a una pestaña anterior. Hoy enlazan y funcionan con el núcleo de la versión publicada, y desde el cierre lo
vigila un test con la foto de la versión publicada (`tests/fixtures/vistas-publicada.json`), que hay que rehacer después de
publicar (§8 y `docs/CLIENT.md` §4.10 quater).

## 8. Estado para publicar

Cómo queda la versión que junta el Camino de niveles con la publicada, qué se ha probado y cómo, qué no, y qué hacer el día de
publicar. Los guiones, sus salidas y las bases de prueba están fuera del repositorio.

### 8.1 Lo que se arregló al juntar

- **Inicio**: «¡JUGAR!» salía cortado entre 1100 y 1300 px de ancho al convivir con la tarjeta del premio. Ahora ¡JUGAR! conserva
  su ancho y las tarjetas se reparten el resto (§7).
- **Recargar en la corrección de la última pregunta** (antes de «Ver resultados») decía «No tienes ninguna partida en marcha» y
  el niño se quedaba sin ver sus premios, que ya estaban cobrados. Ahora va a los resultados y los enseña una vez. Ya pasaba en
  la versión publicada.
- **Una clase en marcha durante la actualización** enseñaba el nivel de antes en la sala; ahora, el nuevo.
- **La novedad cuando el niño ya ha jugado antes de verla**: decía «¡Has subido del nivel 9 al 10!» con la insignia del 10 aunque
  ya fuera por el 11. Ahora la insignia es la del nivel que tiene y la frase dice «¡Del nivel 9 al 10, y ya vas por el 11!».
- **La misma partida abierta en dos pestañas** (una duplicada): al terminar, las dos enseñaban la celebración. Ahora solo la
  primera que recibe el final; la otra va a los resultados sin repetirla. Nunca se cobró dos veces.
- **La Ayuda** contaba que la página «se recarga sola» tras una actualización; ahora cuenta el aviso y el botón «Recargar».
- **Pizarra del modo clase**: los nombres se cortaban a unas seis letras («Vera_C…») en la sala de espera. Con ratón ya caben
  enteros los de hasta unas 12 letras en un portátil y casi todos en una pizarra de 1920 px con 25 alumnos (los de 15 letras
  aún se cortan). En pantallas táctiles sigue como estaba.
- **Barra de arriba en un móvil estrecho con «texto grande»** (360 px): la racha pisaba el avatar y tapaba el nivel. Ahora el
  avatar no se encoge y, donde no cabe todo, se quitan los «+» de las monedas y las gemas (tocarlas sigue llevando a la tienda).
- **Tests nuevos de guardia**: `VIEWS_VERSION` y el aviso del servidor, las piezas que una pantalla reparte con `import()` frente
  a la foto de la versión publicada (§7), y el nivel al recuperar una sala.

### 8.2 Qué se ha probado y cómo

- **Batería completa**: 987 tests, pasan 986. El que falla (DEP-1, «si la base no se puede escribir…») falla solo en la carpeta
  de trabajo, porque allí los tests corren con un usuario que puede escribir en cualquier sitio; no es del juego.
  Validador de contenido (`node tools/validate-packs.mjs`): 81 de 81 archivos, 13.692 preguntas.
- **Ensayo de la actualización con procesos reales** (la versión publicada con datos de un colegio, apagarla y arrancar esta
  sobre la misma carpeta de datos): un profe y seis alumnos de 1.º a 6.º. Cada cuenta recibe su ajuste una sola vez y nadie pierde
  nada. Ejemplos medidos: una alumna con 2300 de experiencia pasa del nivel 9 al 10 y recibe 200 monedas, 4 gemas, 2 comodines,
  un cofre de plata, el avatar Astro y el marco Fugaz; un alumno de 6.º con 31.650 pasa del 35 al 39 y recibe 950 monedas, 22 gemas,
  19 comodines, 6 cofres de plata y 13 objetos; una niña de 1.º con 90 pasa del 1 al 2 y recibe 50 monedas, 1 gema y un marco.
  Una clase en marcha vuelve en pausa en la misma pregunta y se termina; una partida y unos deberes a medias siguen donde estaban.
- **Copia de seguridad**: descargada desde la Zona de adultos, restaurada en una carpeta vacía; todos entran y nadie cobra otra vez.
- **Volver a la versión publicada y regresar**: funciona y nadie pierde nada, con lo que ya cuenta `docs/DEPLOY.md` §9.2 (un nivel
  jugado allí se paga otra vez a la manera de antes: medido, 50 monedas y 1 gema).
- **Pestañas abiertas con la versión publicada** (Chromium, con el service worker): 12 en el ensayo y varias más en las
  revisiones. Al abrir una pantalla que no tenían, las 23 navegaciones del ensayo dan «Hay una versión nueva del juego» y «Recargar» las deja en esa pantalla con el
  juego nuevo. Una pestaña con la partida y los resultados ya en memoria juega otra partida contra el servidor nuevo y enseña
  la subida de nivel con las pantallas de antes, sin errores. La pizarra y los alumnos de una clase se reconectan solos.
- **Pantallas**: Inicio medido en 11 cuentas × 8 tamaños (de 360×640 a 1920×1080) y otra vez al cerrar en 3 × 8; partidas enteras
  jugadas con clics (unir, ordenar, escribir, con imagen y con sonido), subida de nivel y de rango en 1366×657 y 390×844, sala
  privada con dos navegadores, pizarra con 7 cuentas y 2 invitados, y con 25 alumnos.
- **Recarga al final de la partida**: 14 casos y 166 comprobaciones en los siete modos, repetidas al cerrar con todo junto.
- **Importaciones del cliente**: todas, con el enlazador de módulos del motor; y las 13 piezas que se reparten con `import()`,
  contra la foto de la versión publicada.

### 8.3 Qué no se ha probado

- Solo Chromium sin pantalla. Ni Firefox, ni Safari, ni una tableta, un Chromebook o una pizarra táctil de verdad.
- Un despliegue real en Render: todo se ha hecho en un ordenador, con el mismo programa y los mismos datos, pero sin su proxy.
- Que el sonido se oiga (sin altavoz): solo que las preguntas con sonido salen y se contestan.
- Un corte de más de 15 minutos entre apagar y arrancar (ahí las salas y partidas a medias caducan, como siempre).
- Una batalla rápida o una sala privada en plena pregunta durante la actualización (lo cubren los tests, no el ensayo).
- Navegadores antiguos sin «consultas de contenedor» (anteriores a 2022-2023): deberían ver Inicio apilado, como en el móvil.
- En una pestaña de la versión publicada, el código de recuperación de la Zona de adultos y el aviso de descanso: comprobados
  con el enlazador, no en el navegador.
- Una pestaña de la versión publicada que escribe a mano `#/niveles` ve «Planeta no encontrado» en vez del aviso: lo decide el
  programa que esa pestaña ya tiene y no se puede cambiar desde aquí. Ningún enlace suyo lleva allí; «Ir al inicio» funciona.
- Se dejan como están (leves): Inicio entre 1100 y 1270 px de ancho es unos 45 px más alto que antes (el premio se ve sin
  desplazar); con 3 planetas o más, sus nombres se acortan en un móvil de 360 px («Elegir planetas» se lee entero); un apodo
  de 15 letras se sigue cortando en la pizarra de un portátil; si se recarga a media celebración, vuelve a empezar.

### 8.4 El día de publicar

1. **Copia de seguridad antes**: Zona de adultos › Copia de seguridad › descargar, y guárdala fuera del servidor
   (`docs/DEPLOY.md` §9.1). Una copia hecha después no sirve para volver a la versión anterior.
2. **Elige un rato sin clase en marcha** si puedes. Si la hay no se pierde: vuelve en pausa y sigue cuando lo diga el profe.
3. **Sube la versión a GitHub** (GitHub Desktop: «Commit to main» y «Push origin»). **Render la despliega solo** en unos minutos;
   el juego se corta alrededor de un minuto. No hay que tocar ninguna variable ni ejecutar nada.
4. **Comprueba que ha arrancado**: en Render, pestaña «Logs», tienen que salir `migración aplicada: 500_level_track` (solo esta
   vez) y `TriviGalaxia escuchando`.
5. **Entra con tu cuenta y recarga con Ctrl+F5** (en un Mac, Cmd+Mayús+R). Tienes que ver «¡Novedad! El Camino de niveles», la
   insignia de rango junto a tu nombre y, en Inicio, la tarjeta «Siguiente premio» junto a ¡JUGAR!.
6. **Lo que verán los alumnos**:
   - Quien tenga el juego abierto sigue donde estaba. Si está en una partida o en una clase, verá «Estamos actualizando el
     juego» un momento y luego sigue solo.
   - La primera vez que abra otra pantalla verá **«Hay una versión nueva del juego»** con el botón **«Recargar»**. Lo pulsa y
     sigue, sin perder nada. Si algo se viera raro, **Ctrl+F5** (o cerrar la pestaña y volver a entrar).
   - Al llegar a Inicio, una vez: **«¡Novedad! El Camino de niveles»**, con su rango, los niveles que ha subido (de uno a cuatro)
     y sus regalos. Conviene avisar a la clase de que es un regalo por lo que ya habían jugado.
   - Desde entonces: un premio en cada nivel, el Camino (desde la insignia de arriba, Inicio o el perfil) y las insignias de
     rango junto a los nombres, también en la pizarra (se pueden quitar en «Qué se proyecta»).
7. **Después de publicar**, para la versión siguiente: rehacer la foto de la versión publicada y subirla
   (`node --experimental-vm-modules --no-warnings tests/enlaces-kit.js --publicada > tests/fixtures/vistas-publicada.json`,
   `docs/CLIENT.md` §4.10 quater).
8. **Si hubiera que volver atrás**: se puede (publicar otra vez la versión anterior); nadie pierde nada, pero allí los niveles se
   ven como antes y los objetos del Camino no se pueden poner hasta volver a esta (`docs/DEPLOY.md` §9.2).
