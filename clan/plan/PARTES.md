# Clan y emotes: reparto, orden y publicación

Contratos: `docs/CLAN.md`, `docs/EMOTES.md` (rama clan) y `docs/PLANETA.md` (lo escribe la tarea del planeta, en `../planeta`). Aquí solo va quién hace qué, en qué orden y qué sale primero. **Construirlo está aprobado por el dueño (26-dic), encima de los deberes nuevos y en el orden de §4. Publicar necesita su permiso, cada vez. El planeta se decide aparte, con su muestra.** Aún no hay nada construido.

## 1. Antes de empezar

1. **Traer a la rama clan lo último de `deberes` (99ba565) y de `main` (16fbac2, el arreglo de Safari).** Sale de d4a7858, que es de antes de los dos.
2. **Traer antes las ramas que tocan los mismos archivos**, porque los emotes cambian las mismas mesas. Leído en git el 26-dic a las 15:20:

| Rama | Toca | Choca con |
|---|---|---|
| `turno-claro` | `clasicos-sala/mesa.js`, `mano.js`, `sitios.js`, `voz.js` | parte 8 |
| `turno-ajedrez` | `ajedrez/mesa.js`, `piezas.js`, `voz.js` | parte 8 |
| `volver-invitar`, `proximamente` | `ajedrez/*`, `clasicos-sala/espera.js`, su CSS | partes 6 y 8 |
| `dibuja` (juego nuevo, en diseño; sale de `proximamente`) | su mesa y su sala | parte 8: que use desde el principio la rueda común |
| `filtro-ayuda` | `lib/messageFilter.js` | parte 2: **empieza encima de ella**. El prototipo ya va montado sobre su lista |

3. **Todo va encima de los deberes nuevos** (decidido por el dueño): se publican antes o a la vez que los emotes.

## 2. Las partes

**Un archivo, un dueño.** Quien necesite algo de un archivo ajeno lo pide; no lo toca.

| | Parte | Hace | Archivos suyos | Tamaño |
|---|---|---|---|---|
| **0** | **Cimientos** (una persona, antes que nadie) | Migraciones 590 y 610 (la 600 sale antes, en la primera vuelta; se aplican por nombre) · constantes · **quién entra y quién recibe** · interruptores del Panel · el visto bueno «mensajes o clanes» · aviso de que alguien ya no está · datos y borrado de cuenta · evento `chess_learn` · tope de conexiones · rutas y pantallas vacías, ya registradas | `migrations/`, `shared/clan.js`, `services/clanAccess.js`, `control.js`, `groups.js`, `messageReviews.js`, `users.js`, `adults.js`, `accountData.js`, `events.js`, `chess.js`, `realtime/gateway.js`, `routes/index.js`, `routes/me.js`, `core/routes.js`, `core/control.js`, `views/adultos/control.js` | mediana |
| **1** | Servidor del chat | Horario, mensajes, freno, tarjetas, quejas, ayuda, silencios, caducidad | `services/clanChat.js`, `clanHours.js`, `complaints.js`, `crosswordMessages.js`, `realtime/clan.js`, `routes/clanChat.js`, `routes/clanTeacher.js` | grande |
| **2** | Filtro | `checkChat` y su lista fija de casos | `lib/messageFilter.js`, `tests/unit/clan-filter.test.js` | pequeña |
| **3** | Chat del alumno | Mensajes, frases por temas, emotes, escribir, cerrado, pausa, pequeños | `views/clan/chat*.js`, `content/clan/frases.json`, `css/views/clan-chat.css` | mediana |
| **4** | Pantallas del profe | Pestaña «Clan», horario, abrir ahora, leer, silenciar, preparar, avisos | `views/mis-clases/` (menos `alumno.js` y `unirse.js`), `views/inicio/` (solo el aviso) | grande |
| **5** | Servidor del clan | Energía y pasos (con los números de `shared/planeta/pasos.json`, que son de la 7), misiones, votación, premios | `services/clan.js`, `clanEnergy.js`, `clanMissions.js`, `clanVotes.js`, `data/clanMissions.js`, `routes/clan.js` | mediana |
| **6** | Entrada y pantallas del clan | Escudo en la barra, portal, bienvenida, portada, misiones, gente, votar | `views/clan.js`, `views/clan/` (menos chat y planeta), `art/clan/`, `ui/chrome.js`, `views/juegos*`, `mis-clases/alumno.js` y `unirse.js`, `shared/guides.js`, `css/views/clan.css` | mediana |
| **7** | **El planeta: la otra tarea** | Zonas, decoraciones, casitas, turnos | migración 620, `shared/planeta/`, `services/planet.js`, `views/clan/planeta*`, sus dibujos | grande |
| **8** | Emotes en el juego | Catálogo, servicio, rueda y burbuja únicas, calma, chocar, mochila, tienda, cofres, ajustes | `shared/emotes.js`, `services/emotes.js`, `chests.js`, `shop.js`, `routes/emotes.js`, `ui/emotes.js`, `views/sala/`, `clasicos-sala/`, `ajedrez/mesa.js` y `espera.js`, `coleccion.js`, `tienda*`, `cofres.js`, `ajustes.js`, y en el servidor `realtime/lib`, `tables-lib`, `crosswords-lib`, `board-lib`, `classics.js`, `shared/clasicos/online.js` | grande |
| **9** | Dibujos de los emotes | 6 para salir y 28 después | `art/emotes/`, `css/emotes.css` | grande, y va aparte |
| **10** | Textos y cierre | Privacidad, ayuda, documentos · pestaña vieja, vuelta atrás, navegador · unión | `views/privacidad.js`, `ayuda*`, `adultos/info.js`, `README`, `docs/`, `shared/version.js` | mediana |

Lo que más fácil se pisa, y de quién es: `chrome.js` → 6 · `mis-clases/` → 4 · `control.js`, `accountData.js` y `gateway.js` → 0 · `crosswordMessages.js` → 1 · `messageFilter.js` → 2 · las mesas y las salas → 8 · privacidad y ayuda → 10 · `version.js` → solo en la unión.

**La parte 2 empieza con la lista final de `filtro-ayuda`**, que aún se está ampliando: se copia a `K/pruebas/cierre/filtro-ayuda/` y se pasa `filtro.mjs`. Hoy el prototipo pasa el anexo B con la versión guardada (01ba4e5) y con la de trabajo de las 15:19 [medido]. Por sí sola, la guardada no reconoce cuatro de los 25 casos de ayuda («me quiero cortar», «un mayor me dice cosas raras», «me escapo de casa» y «me siento sola») y la de trabajo, dos: la primera y la última. En el clan los recoge `checkChat`; en los mensajes secretos, no.

**Se dicen entre partes** solo lo que está en CLAN §3.2 (permisos), §5.5 (planeta), §16 (rutas y mensajes) y EMOTES §12 (`emotes.has(userId, id)`) y §8 (los que llevan `pica` no valen en el chat).

## 3. En qué orden

Tres vueltas, una por publicación. Cada una acaba con la parte **10** de lo suyo y dos revisiones: una jugando como la clase y otra intentando romperlo.

**Primera: los emotes.** No esperan al clan.
1. **0 de los emotes**: migración 600, `shared/emotes.js`, el interruptor «Emotes y frases en las partidas», `accountData.js` y la ruta. Es corta.
2. A la vez, **8** y **9**. La 8 empieza juntando las tres ruedas de hoy en una, sin cambiar nada a la vista, y después pone los dibujos.

**Segunda: el clan con el chat de frases.**
1. **0, sola.** Al acabar, las pruebas de permisos de CLAN §24 (las 5 primeras) ya se pueden correr contra rutas vacías.
2. A la vez, **1**, **2** y **5** (sin misiones). La 2 va ya, porque el texto del profe la necesita; el de los alumnos sigue escondido (`CLAN.chat.ownReady: false`). La 7 entrega antes que nada `pasos.json`, que es lo que necesita la 5.
3. A la vez, **3**, **4**, **6** y, si el dueño ha aprobado su muestra, **7**. Tienen maqueta: se copia de `K/maquetas`.

**Tercera: misiones y su propio texto.**
1. A la vez, las misiones de **5** y otra pasada a la **2**: que alguien que no haya hecho el filtro escriba 50 frases buenas y 50 malas, y lo que se cuele entre en la lista fija.
2. Después, lo que falta en **3**, **4** y **6**: la caja de escribir, «También su texto» y la pestaña de misiones.

## 4. Qué se publica, y cuándo

| | Qué sale | Antes hay que |
|---|---|---|
| **1. Ya** | Que el filtro de los mensajes secretos reconozca quien pide ayuda. **En marcha** en la rama `filtro-ayuda` | Batería y permiso |
| **2** | Los deberes nuevos | Lo que ya les falta |
| **3** | **Emotes, con 22**: los 16 hechos y los 6 de entrada. No necesitan el clan | Partes 8 y 9. **Probarlos en un iPad y un iPhone de verdad** |
| **4. Clan 1** | Escudo y nombre · chat con frases y emotes · **cualquier horario y «Abrir ahora»** · pestaña del profe · el planeta con sus primeras zonas y la casita · privacidad y ayuda nuevas, **el mismo día** | Partes 0 a 4, 5 (sin misiones), 6, 7 y 10 · medir 900 conexiones por la pasarela |
| **5. Clan 2** | Las 4 misiones · **«También su texto»** | La segunda pasada del filtro. El interruptor no sale hasta que pase el anexo B entero |
| **6** | Los otros 28 emotes, en dos tandas. La segunda, con lo que pidan los niños | Dibujos |

- **Si el planeta tarda, el chat no lo espera**: puede salir con el escudo. La energía se cuenta desde el primer día (parte 5), así que cuando llegue el planeta aparecerá ya crecido.
- Cada publicación sube `VIEWS_VERSION` y pasa el ensayo de publicada → nueva → publicada → nueva, como las anteriores.
- Todo nace apagado (`clansOn`), salvo los emotes. Se puede publicar y encenderlo después, con una sola clase de prueba.

## 5. Dónde es fácil equivocarse

1. **Mandar a la lista de memoria en vez de a `audience()`.** Es el fallo que enseñaría el chat a quien ya no está en la clase.
2. **Que quien escribió se entere de una queja**: por `clan_gone`, por el historial o por «Descargar mis datos».
3. **Mirar el horario antes que la petición de ayuda.** La ayuda va siempre la primera.
4. **Olvidar que «Siempre» incluye las vacaciones**, o que cambiar de horario borra lo hecho a mano.
5. **Un número de más**: «8 dentro», «17 han votado», «tú, 12 mensajes». Ninguno sale en ninguna pantalla.
6. **Tres ruedas de emotes en vez de una.** Primero se juntan las que hay; luego se dibuja la nueva.
7. **Publicar el clan sin los textos de privacidad.** Hoy se promete que los compañeros no se ven.
8. **Contar por días del calendario.** Jugarán en clase uno o dos días por semana: la energía va por partidas de la semana, los turnos para decorar por días en que la clase juega, y «una semana sin mirar» son siete días naturales de curso, sin contar las vacaciones, y salta al octavo.
