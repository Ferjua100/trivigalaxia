# Emotes, las pantallas: encargo de la tarea siguiente

Manda `docs/EMOTES.md` (rama clan). Aquí va lo que hace falta para construirlo sin releer el servidor: qué funciones y qué mensajes hay, qué archivos se tocan, en qué orden y qué pruebas se piden. Las líneas son las de hoy en la rama clan: al unir las otras ramas se moverán.

**Está hecho** el servidor entero y los 22 dibujos con el choque. **Falta** todo lo que se ve: hoy, en el juego, nadie nota nada.

---

## 1. Antes de empezar

1. **Unir** `turno-claro`, `turno-ajedrez` y `volver-invitar`, que cambian las mesas de Clásicos, o `salida-14`, que ya las trae casi enteras. Ensayado en memoria con este cierre ya guardado (`e763fd5`): `salida-14` (`1e8f962`), `turno-claro` (`07e9314`), `turno-ajedrez` (`fdb20c0`), `filtro-ayuda`, `gigantes-rapidos` y `main` entran limpias; `copa-galaxia` (`38a86f8`) choca solo en `docs/TORNEO.md`; con `volver-invitar` (`aaa375e`) y `proximamente` sueltas chocan `docs/AJEDREZ.md`, `views/ajedrez/menu.js` y `views/clasicos.js`, y ya chocaban antes de los emotes: son los recuadros de los deberes. Ninguna toca los ejemplos; del servidor de las salas, solo `volver-invitar` (`tables-lib/invites.js` y `views.js`), y no choca. Sobre la unión no se han pasado pruebas.
2. **Leer**: EMOTES §3 a §10 · CLIENT §9.4 bis (los dibujos, con ejemplo) y §4.10 quater (pestañas de la versión anterior) · API §20.2.9 (mensajes) y §28 (rutas).
3. **Mirar** `/dev/emotes.html` (`node tools/dev-static.mjs 5985`): la rueda de ocho, la mesa con cuatro moviéndose y los 23 dibujos. Y la muestra que aprobó el dueño: `K/maquetas/emotes/`.
4. **Primero, el portátil**: 1366 × 768, con panel táctil y sin ratón, que es donde juegan. Después, el móvil de 360 px y la tableta. Nada obliga a arrastrar ni a mantener pulsado.
5. **Nombres nuevos, en archivos nuevos** (`ui/emotes.js`, `online/emote-news.js`). Las piezas que se reparten con `import()` (`views/clase/*`, `views/mis-clases/*`) no pueden pedir por su nombre algo que la versión publicada no tuviera: `import * as`. Lo vigila `tests/unit/aula-version-vistas.test.js`. `VIEWS_VERSION` y su foto se tocan solo al juntar.

---

## 2. Lo que ya hay

### 2.1 El catálogo y las reglas: `shared/emotes.js` (vale en el navegador)

| Nombre | Qué da |
|---|---|
| `DRAWN_EMOTES` · `findEmote(id)` | los 22 que existen · uno, o `null`. Cada uno: `id, name, hace, rarity, obtain, viejo` y, si toca, `pica` (los seis de EMOTES §8), `combo` (se contesta entre dos) y `clase`. `viejo` es el número del emoji de siempre: `EMOTES[viejo]` de `shared/constants.js` |
| `DEFAULT_WHEEL` · `WHEEL_SIZE` | los ocho de entrada · 8 |
| `valeAhora(emote, momento, horaDelServidor)` | ¿se puede mandar ahora? Si no, se ve apagado. **La única pregunta que hay que hacer.** No se copian las reglas en la pantalla |
| `comoSeConsigue(emote)` · `GRUPO` · `levelEmote(n)` | la frase de la ficha · cómo se llama su apartado en la mochila · el del nivel 10, 20 o 50 |
| `EMOTE_TIMES` | `everyMs` 3.000 · `sameMs` 6.000 · `highFiveMs` 12.000 · `calmMs` 4.000 |
| `EMOTE_VIEWS` · `CHEST_EMOTE_CHANCE` · `MUTE_MESSAGES` | `move, still, off` · 4, 10 y 25 % · cómo se llama «no ver» en cada sala |

### 2.2 Los dibujos: `/js/art/emotes/index.js`

| Función | Para qué |
|---|---|
| `emoteStill(id, { size, title })` | la rueda, la mochila y la tienda: una imagen, barata |
| `emoteEl(id, { size, moving, title })` | la burbuja. Trae `.ready` (promesa: ¿ha salido?), `.play()`, `.still()` y `.destroy()` |
| `emoteMs(id)` | cuánto se queda en pantalla: de 2,8 a 5 s. Con «menos movimiento», 2,5 |
| `loadEmote(id)` · `hasEmote(id)` | pedirlo antes · ¿esta versión lo tiene dibujado? |

- **`.destroy()` siempre** al quitarlo: solo se mueven cuatro a la vez (tres con menos de 600 px de ancho o 500 de alto) y, si no, no deja sitio al siguiente.
- La burbuja lleva la clase **`em-burbuja`** (recorta ella, no el dibujo), más su fondo, su borde y unos 8 px alrededor. Ojo: el juego usa `box-sizing: border-box`, así que con dibujo de 130 la burbuja mide unos 150.
- `moving: false` con el ajuste «Quietos». «Menos movimiento» ya lo mira la función.
- Sin `title` no se anuncia en voz.

### 2.3 Rutas (API §28)

| Ruta | |
|---|---|
| `GET /api/emotes` | `{ wheel, emotes: [{ id, owned, byTeacher?, progress?, price?, canAfford?, blocked? }], nearest, pending, count }` · `progress: { current, target, text: '7 de 10' }` · `blocked: { reason, message }` · `count: { owned, total }`, sin los de la clase. Un invitado recibe 401: usad `DEFAULT_WHEEL` |
| `PUT /api/emotes/wheel` `{ ids: [8] }` | `{ wheel }`. «Con calma», el noveno de entrada, también se puede poner |
| `POST /api/emotes/seen` `{ ids }` | después de enseñar uno ganado, comprado o de cofre. Si no, vuelve a salir |
| `/api/me` | `notices.emotes`: `{ ids, before }` o `null` · `settings.emotes` y `settings.emoteSounds` · `control.emotesOff` |
| `GET /api/shop` · `POST /api/shop/buy` | `emotes: [{ name, rarity, id, owned, price, canAfford }]` · `{ kind: 'emote', id }` |
| Abrir un cofre | puede traer `{ type: 'emote', id, name, rarity }` |
| `rewards.emotes` | en los premios de siempre |
| Panel | clave `emotes` del control del profe. A los alumnos les llega con `control_changed` |

### 2.4 Mensajes (API §20.2.9)

Lo de siempre con un campo más. **Se manda siempre también el emoji de siempre** (`i: viejo`; en Clásicos, el emoji mismo en `id`): es lo único que entiende un servidor anterior.

| Sala | Mandar | Llega | No ver a alguien |
|---|---|---|---|
| Trivial y duelos | `emote { kind: 'emote', i, em }` | `emote { playerId, kind, i, em?, with? }` | `room_mute { playerId, on }` |
| Crucigramas | `cw_emote { kind, i, em }` | `cw_emote { … }` | `cw_mute { playerId, on }` |
| El Gran Viaje | `bd_emote { kind, i, em }` | `bd_emote { … }` | `bd_mute { playerId, on }` |
| Clásicos | `tb_emote { kind, id: '😄', em }` | `tb_emote { from, kind, id, em?, with? }` | `tb_mute { id, on }`, ya hecho |

- **Chocar**: el mismo mensaje con `em: 'choca'` y `to: <a quién>`. Se reparte con `em: 'chocados'` y `with`.
- **A quién no ves**: `you.muted: [ids]`. Si no viene, a nadie. Un servidor anterior contesta `unknown_type`: se esconde el botón.
- **Errores**: `emote_locked`, `emote_late` y `emote_wait` **no se enseñan nunca**. `emotes_off` («Ahora los emotes y las frases están apagados.») y `rate_limited` (`details.retryAfterMs`), como hoy. En Clásicos, `tables.emote()` es una petición y falla con el error: hoy se enseña siempre (`clasicos/comun.js:137`, `mesa.js:167`, `ajedrez/mesa.js:187`).

### 2.5 El momento: `you.moment`

Viene en `room`, `cw_room`, `bd_room` y `tb_room`, y suelto, `moment`, en `cw_board`. A quien no puede mandar (quien mira, el profe en clase) no le llega: sin rueda, como hoy.

```js
const apagado = (id) => !valeAhora(findEmote(id), you.moment, ws.serverNow());
```

- Trae `calma`, `hasta` y `delante`, y casi siempre está vacío: `{}`.
- **La rueda no cambia nunca.** Los que pican se ven apagados mientras no valgan, sin decir por qué, y vuelven solos. Los demás y las frases, siempre. Apagado es `aria-disabled`, no `disabled`: si no, quien va con el teclado pierde el sitio.
- **Cuándo se vuelve a preguntar**: con cada instantánea, con cada `cw_board` y al pasar `moment.hasta` (un temporizador).
- Si no viene (servidor anterior), no se apaga ninguno.
- Ejemplos para las muestras y los tests: `public/dev/{clasicos,ajedrez,viaje}-ejemplos.js` y `clasicos-cinta.js` ya lo llevan.

---

## 3. Qué se construye, y en qué orden

### A. Una rueda y una burbuja, sin que se note (primero, y con su commit)

`public/js/ui/emotes.js` y `public/css/emotes-sala.css`, y las tres familias pasan a usarlos **con los emojis de hoy**. Las pruebas de siempre tienen que pasar sin cambiarlas, menos la de la calma de las cartas. Propuesta:

```js
EmoteWheel({ variant: 'full' | 'bar' | 'compact', wheel, moment, now, onEmote(emote), onPhrase(i) })   // → nodo con .update({ wheel, moment }), .sent(id), .close(), .destroy()
emoteBubbles({ anchor(id), name(id), me, zone })   // → { show(msg), clear(id), destroy() }: una por persona, la nueva quita la anterior
```

| Hoy | Qué pasa |
|---|---|
| `views/sala/comun.js` 44-130: `emoteText`, `floatEmote`, `EmoteTray` | se quedan llamando a lo nuevo, con sus nombres: los usan `sala/{juego,lobby,final}.js`, `cruci-sala/{juego,espera,final}.js`, `clasicos/comun.js` y `viaje-sala/comun.js` |
| `views/clasicos/comun.js` 136 (`emoteBar`) y `views/viaje-sala/comun.js` 74 (`EmoteBar`) | igual por fuera, `{ el, show, destroy }`; por dentro, lo nuevo |
| `views/clasicos-sala/paneles.js` 141 (`gesturePanel`, `mutePanel`), `mesa.js` 63, 164-171, 342, 406 y 520, `sitios.js` 62 | fuera el panel propio, `calmUntil` y `calmNow`. **Fuera también lo que ya está publicado**: mientras alguien calcula, la mesa esconde las frases y cinco emojis y dice «Mientras calcula, solo ánimos.» (`paneles.js` 13 y 140-146). Ya no: sale todo. Con ello se van `CALM_EMOTES` de `shared/clasicos/online.js` y lo que lo mira, `tests/unit/clasicos-contrato.test.js` 45 y `tests/unit/clasicos-mesa-navegador.test.js` 243 |
| `views/ajedrez/mesa.js` 51, 186-189 y 382 | fuera el suyo |
| `css/views/sala.css` 170-215 y 482-484, `cruci-sala.css`, `clasicos-mesa.css` 79, 92-95, 212 y 254, `ajedrez-mesa.css` 14, 42 y 78 | se quita lo que deje de usarse, con el nombre comprobado |

### B. Los dibujos en la rueda y en la burbuja

- **Rueda**: círculo de 264 px en el móvil, botón de 62 con `overflow: hidden`, dibujo de 48. «Frases», en el centro. En las esperas y los finales, en fila. Al señalar o con el foco, `emoteEl` a 48 px y **su nombre** a la vista; al salir, `.destroy()` y vuelve la imagen.
- Flechas para girar, Intro para mandar, Escape para cerrar y devolver el foco. Dianas de 44 px como poco.
- **Aro de 3 s** en los botones desde que vuelve el eco del propio (no desde el clic); en el que se acaba de mandar, 6 s.
- **Pedir los dibujos** al entrar en la sala, en un momento tranquilo: `emoteStill` de los ocho y `loadEmote` de «chocados». No al abrir la rueda.
- **Burbuja** de 130 px (110 en pantallas bajas) pegada a la cara. `await Promise.race([el.ready, 400 ms])`: si no ha salido, `.destroy()` y el emoji. Se quita a los `emoteMs(id)`. No tapa mano, tablero, pregunta ni botones, y no se toca, salvo «¡Chócala!». Si no cabe, al borde y con el nombre.
- **Sin `em`, el emoji pequeño de hoy**, nunca el dibujo de ese hueco (EMOTES §9). Con un `em` que no se conoce, el emoji.
- **Muchos a la vez**: en una clase llegan 140 seguidos. Se enseñan los que caben (4, o 3 en pequeño) y los demás se cuentan: «y 12 más».
- En voz: «Lucía manda: Lloro a mares», y como mucho una frase cada 2 s.

### C. Chocar y no ver

- «¡Chócala!» en la burbuja de los demás durante 12 s, aunque no se tenga ese emote. Al contestar: `chocados`, en el centro y con los dos nombres; en mitad de un turno, pequeño y entre las dos caras. **Un solo choque en pantalla** y los demás debajo: «Vega y 26 más».
- Tocar a una persona: «No ver los emotes de Leo» y volver a verlos. Falta en el Trivial, en los crucigramas y en El Gran Viaje. Donde ya se puede tocar a alguien para echarlo, va con eso.

### D. Los que mandan: `online/{room,cruci,board,tables}-client.js`

`emote()` con `em` y `to`, `mute(playerId, on)` donde falta, y el comentario de arriba al día (`room-client.js` 454, `cruci-client.js` 238, `board-client.js` 220, `tables-client.js` 226). `cruci-client` aplica el `moment` de `cw_board` a su `you`.

### E. La mochila, la tienda, los cofres y los premios

| Archivo | Qué |
|---|---|
| `views/coleccion.js` | pestaña «Mis emotes»: la rueda arriba (se cambia tocando un hueco y luego un emote; sin arrastrar), «El que tienes más cerca» (`nearest`), y todos por de dónde salen. Los que faltan, en silueta con su barra (`progress`) y «Ir a jugar». `blocked`: lo dice, como en los guías. Los de la clase, solo si vienen, y aparte |
| `views/tienda.js` | sección «Emotes», copiando la de los guías (40-48, 107-116, 218, 236, 316, 449, 505, 627, 654 y 708). Se mueven antes de comprar |
| `views/cofres.js` | 48-54 (lo ya visto), 186-216 (la tarjeta y su texto). Hoy sale «Sorpresa» |
| `ui/rewards.js` | `rewardsEmpty` y un paso para `rewards.emotes` |
| `online/emote-news.js` (nuevo) | copia de `online/guide-news.js`: uno, animado, con «Ponerlo en mi rueda»; varios, **en una sola ventana**. Se arranca en `online/global.js` 38 y lo llaman las mismas pantallas que `guideNews`: `resultados.js`, `cruci-partida/final.js`, `sala/final.js`, `cruci-sala/final.js`, `viaje-sala/final.js`, `torneo-sala/fin.js`, `clasicos-sala/final.js`, `ajedrez/final.js`, `deberes/premios.js`, `guias.js` y `tienda.js` |
| `views/niveles.js` | en 10, 20 y 50, además del premio, `levelEmote(n)` |

Con 22 dibujos, en la tienda y en los cofres solo está «Qué sueñito». La sección no puede quedar triste con uno: enseñad también dónde se ganan los demás.

### F. Ajustes, Panel y textos

| Archivo | Qué |
|---|---|
| `views/ajustes.js` 103-120 | «Emotes de los demás»: Moviéndose · Quietos · No verlos. «Sonido de los emotes» |
| `core/control.js` 23-37 | `emotesOn()` a partir de `emotesOff`; también en `NONE` y en `signature`, para que se repinte al cambiarlo |
| `views/panel-profe.js` 110, 123, 216 y 275 | «Emotes y frases en las partidas», como el de los sonidos |
| `views/adultos/control.js` 115-121 | «Así es el juego online»: hoy enseña los ocho emojis |
| `views/ayuda.js` 206 y 336 | «Solo hay emojis y frases ya preparadas». Los porcentajes de los cofres se dicen aquí |
| `views/privacidad.js` 28 y 122 | «emojis, frases…»: añadir los emotes. Lo demás sigue siendo verdad: nadie escribe |

Con el interruptor apagado: sin rueda, sin frases y sin burbujas en ninguna sala. La mochila y la tienda siguen, y lo dicen. La grada del torneo no cambia. En la clase, además, manda `config.emotes`, apagado de fábrica.

### G. Sonido

De 0,2 a 0,5 s con `audio/sfx.js`, sin archivos. Quien recibe, a la mitad, y uno cada 2 s como mucho. **Nunca** en la clase, en una pregunta con sonido ni mientras el juego lee en voz alta. Los de la muestra (`K/maquetas/emotes/toque.js` 11-12) son aproximados.

---

## 4. Pruebas que se piden

**Sin navegador**
- `ui/emotes.js`: la rueda enseña siempre los ocho y las frases, y apaga lo que diga `valeAhora`: con `calma`, hasta `hasta` y con `delante`; sin `moment`, nada apagado; sin `em`, el emoji pequeño.
- `clasicos-mesa`, `clasicos-portal`, `emotes-catalogo`, `emotes-dibujos` (falla si una hoja repite los prefijos `ho-`, `os-`, `pe-`, `en-`, `uf-`, `ca-`) y `aula-version-vistas`.

**Con navegador** (`PLAYWRIGHT_DIR`), de una en una, a 1366 × 768 y a 360 px:
1. En las cuatro familias: abrir, mandar, verlo en la otra pestaña, el aro, y nada tapado (mano, tablero, pregunta y botones). Dianas de 44 px y nada fuera de la pantalla.
2. Solo con teclado, y con el lector: nombre de cada botón y aviso al recibir.
3. **Calma**: tras un +4 y tras un fallo en el Trivial, los demás ven apagados los que pican y mandan lo que quieran de lo demás; quien lo ha sufrido, todos. Al pasar `hasta`, vuelven sin tocar nada.
4. Ganar: los que pican, apagados, también después de «Otra partida», hasta que empieza; el confeti, las veces que se quiera.
5. Chocar: a tiempo, tarde, dos a la vez y en una clase de 28, un solo choque.
6. No ver a alguien: deja de salir, y sigue así al salir y volver a entrar.
7. «Menos movimiento», «Quietos», «No verlos», sin sonido, letra grande y contraste alto.
8. Interruptor del Panel apagado a mitad de partida.
9. La mochila, la rueda cambiada y guardada, comprar «Qué sueñito», uno de cofre y la ventana de veinte a la vez.
10. Sin red para los dibujos: sale el emoji.

**Entre versiones**, con `PLAYWRIGHT_DIR` y `TG_PUBLICADA=/home/user/trivigalaxia`; sin esas variables se saltan:
- `emotes-navegador` y `emotes-versiones`, que ya están.
- Falta, y es de esta tarea: la pestaña **nueva** contra el servidor **publicado** (no hay `/api/emotes` ni `you.moment`): juega, manda y ve el emoji, sin avisos de error.

**A mano, antes de publicar**: un iPad y un iPhone de verdad, un portátil del colegio con cuatro a la vez, y dos o tres niños que digan qué entienden de cada uno sin leer el nombre.

---

## 5. Dónde es fácil equivocarse

1. **Copiar las reglas en la pantalla, o añadir alguna.** Se pregunta a `valeAhora` con lo que manda el servidor. El dueño ha dicho «No lo hagas muy estricto»: las de EMOTES §8 y ni una más.
2. **Empezar por los dibujos.** Primero una sola rueda y una sola burbuja con lo de hoy.
3. **Pintar como emote un mensaje sin `em`**: se salta los frenos.
4. **Enseñar `emote_wait`**: dice en alto que a alguien le ha ido mal.
5. **El choque de 27.**
6. **Olvidar `.destroy()`**: a la quinta burbuja ya no se mueve ninguna.
7. **Tapar la mano de cartas** en el móvil tumbado.
8. **Safari no vuelve a pedir un archivo que ha fallado** hasta recargar: hasta entonces, el emoji.

## 6. Avisos para la unión

- Un juego nuevo de Clásicos (`dibuja`) dice cuándo hay calma con `calm: { during(state), hurt(events, was, now), places(state) }` en `tables-lib/games.js`: `during`, el asiento de quien lo está pasando mal; `hurt`, los de quienes acaban de llevarse un disgusto. Los ejemplos, en `tables-lib/calm.js`. **Ya no** `after(suceso)` ni `hurtSeat`. Sin `calm` funciona, solo con la regla del final.
- Si cambia lo que manda una mesa, los ejemplos se rehacen: `node tests/clasicos-ejemplos-kit.js --escribir`, `node tests/ajedrez-ejemplos-kit.js --escribir` y `node tests/clasicos-cinta.js --escribir`.
- **El servidor no se publica sin las pantallas.** Con las de hoy, en la calma el 😄 no sale y nadie dice por qué; en las mesas sale el aviso «Ese emote ahora no toca.», y la de cartas sigue diciendo «Mientras calcula, solo ánimos.».
- El §28 de `docs/API.md` puede coincidir con el de otra rama.
- Vuelta atrás: los dos ajustes de emotes y el interruptor del Panel pueden volver a los de fábrica (EMOTES §12). Que esté en el plan de publicación.
