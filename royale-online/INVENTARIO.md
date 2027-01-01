# Inventario del original (Multiplication Royale)

Hecho jugando: el original arrancado en local tal cual (`node tools/serve.mjs`), Chromium a 1366×657, partida nueva. El tutorial se jugó entero con clics y arrastres. Sin errores de página en todo el recorrido. Su carpeta sigue sin cambios (`git status` vacío).

- Capturas: `royale-igual/referencia/NN_nombre.jpg`. Los números de este documento son esos.
- Guiones para repetirlo: `royale-igual/pruebas/ref/` (`mando.mjs` abre servidor y navegador, `ayuda.mjs` juega solo, `di.sh` le manda órdenes, `pesos.py` pesa los dibujos).
- **Comprobado** = visto en pantalla o medido. Lo que solo se ha leído en el código lleva «(código)».
- Las capturas 80 a 88 usan una partida de prueba puesta en mi navegador, con 10.000 trofeos y nivel 20, porque varios modos se abren por nivel.
- KB = bytes/1024 de los archivos, sin comprimir.

## 1. Lo que más importa para copiarlo

1. **El original no baja los 84 MB de golpe.** Pide cada dibujo cuando se ve. Al abrir baja 626 KB de dibujos. El problema son unas pocas pantallas (§5): **Arenas** pide 4,2 MB al entrar y 20 MB si se baja hasta el final.
2. **Al abrir pesa más el programa que los dibujos**: 330 archivos y 6,2 MB (código 3.554 KB, `content/` 1.404 KB, estilos 623 KB). Todo junto y con gzip: 1.223 KB + 214 KB + 123 KB. Dentro va Firebase, 72 KB con gzip, que aquí sobra.
3. **En la batalla los muñecos no se bajan antes de salir.** El campo, las cartas y las torres aparecen cuando llegan; hasta entonces se ve un cuadro de color o una ficha con emoji (06, donde las cartas de la mano aún no tienen dibujo). Con la red del colegio se notará: hay que tenerlos pedidos antes.
4. **La CSP de MultiGalaxia la aguanta.** Probado con esa CSP: inicio, 12 pantallas y una batalla. Lo único bloqueado es la hoja de letras de Google (Lilita One y Nunito): hay que llevar las letras dentro. Latín: 11 KB y 39 KB.
5. **No hay pase de batalla.** No existe en el código ni en el contenido. Lo más parecido: Camino de trofeos (52), Camino del evento (57) y los caminos Online, Touchdown y 2 vs 2 (89, 90).
6. **Tampoco hay «maestrías» de cartas.** Lo que hay es el dominio de cada tabla, con estrellas (50).
7. **Sin ratón se puede jugar.** Probado: un clic (o la tecla 1-4) elige la carta y otro clic en el campo la pone. Arrastrar no hace falta. Con el teclado solo no se puede elegir el sitio del campo.
8. Portada propia no tiene: pantalla de carga con el logo (01), que es texto, y de ahí al inicio.

## 2. Pantallas, en el orden del recorrido

Cada pantalla es un archivo de `src/ui/screens/`, apuntada en `index.js`; la barra de arriba, la de abajo y el menú ☰ son `src/ui/components/shell.js`.

### Carga e inicio

| Captura | Pantalla y botones | Código |
|---|---|---|
| 01 | Logo, rueda y frase («Preparando el reino…») | `index.html`, `src/main.js` |
| 40 | **Inicio.** Arriba: nivel (perfil), oro +, gemas + (los dos + van a la tienda). Estandarte del jugador (perfil). Logros, Menú ☰, Cuenta. Desafíos del día. Bandeja de 4 cofres. Izquierda: Camino, Touchdown, Online. Derecha: Evento con cuenta atrás, Misiones, Clan. Centro: maqueta de la arena (va a Arenas) y barra de trofeos. Abajo: Mazo 1, **¡BATALLA!**, Modos | `home.js` |
| 40 | Barra de abajo: Tienda, Cartas, Batalla, Cofres, Misiones, con globitos | `shell.js` |
| 41 | **Menú ☰:** Mazos, Arenas, Perfil, Logros, Estadísticas, Colección, Ajustes y «Zona del profesor» | `shell.js` `openMoreMenu` |
| 39 | Ventanas de fiesta: subida de nivel, arena nueva, novedades. Salen en cola y en el inicio | `home.js` |

En las demás pantallas la barra de arriba añade los trofeos y el ☰.

### Tutorial (02 a 39)

Lo lleva `src/progression/tutorial.js` (pasos) y `src/ui/tutorial/{director,battleCoach}.js`; los bocadillos, `components/coach.js`. «Saltar tutorial» está siempre.

| Captura | Paso |
|---|---|
| 02, 04 | Bienvenida: 3 ventanas (`tuto-modal`) |
| 05 | El Profe Búho señala ¡BATALLA! Touchdown, Online y Clan, con candado |
| 06 a 13 | Práctica 1: torres, arrastrar carta, energía, princesa, rey. Victoria y premios |
| 14 a 20 | Práctica 2: carta con ×, multiplicación, potenciada, defender, Reina Dragona prestada y su poder |
| 21 | Práctica 3: el rival ya juega. Dura lo que una batalla (2:30) |
| 22 | «¡Ya puedes subir copas!» |
| 23 a 30 | Cofres: el reloj, **«Terminar ya por 6 gemas»**, el tiempo se adelanta solo, abrir, resumen |
| 31 a 34 | Regalo (Duendes Lanceros) y mejorar Aprendiz del Escudo: **fragmentos + 20 de oro** |
| 35, 36 | Mazo: 8 cartas, coste medio, cambiar una carta |
| 37, 38 | Paseo por Misiones, Tienda, trofeos y profe. **Regalo final de 30 gemas** |

Hablan de oro o gemas, y hay que cambiarlos: 25 (terminar ya), 33 (oro), 37 (misiones), 38 (regalo). Están en `director.js` líneas 11, 154, 244, 306 y 485, y en `tutorial.js` líneas 9, 188, 189, 213 y 219.

Otra lección pequeña sale una vez al abrir Tropa de torre, y «¿Cómo se juega?» al entrar en Touchdown.

### Pestañas y ventanas

| Captura | Pantalla y botones | Código |
|---|---|---|
| 42, 43, 79 | **Tienda:** ofertas del día (con regalo gratis), evento, cofres, cartas, personalización, lote, Touchdown y «Cambio de gemas». Ventana de compra con precio, Cancelar y ¡Comprar! | `shop.js`, `economy/shop.js`, `content/shop.json` |
| 44 | **Cartas › Mazos:** mazos 1, 2 y 3, coste medio, Mazo automático, Torres, Tropa de torre, Coste (ordenar y filtrar), cartas encontradas y por descubrir de cada arena. Al tocar una carta: Info y Usar o Cambiar | `cards.js`, `cardsDeck.js` |
| 88 | **Ficha de carta:** fragmentos, estadísticas, Mejorar (con su precio en oro), Cerrar | `cardsCollection.js`, `cards/cardSystem.js` |
| 45 | **Cartas › Colección:** 12 clases de adornos: avatares 79, marcos 74, fondos 53, títulos 83, emotes 126, torres 50, campos 20, marcos de carta 40, victoria 24, fiestas 33, Touchdown 10 y estadios 8 | `customize.js`, `cosmeticArt.js` |
| 46, 24 | **Cofres:** 4 huecos, ayuda y «Más cofres en la tienda». Ventana: reloj, Terminar ya (gemas), Reto exprés, Abrir | `chests.js`, `economy/chests.js` |
| 27 a 30 | **Abrir cofre:** tocar para abrir, para seguir, Saltar; resumen con Mejorar cartas y Continuar | `chestOpen.js` |
| 47 | **Misiones:** Diarias, Semanales, Colección, Combate, Matemáticas, Progreso, Especiales; Reclamar | `missions.js` |
| 48 | **Logros:** 106, de ellos 16 de Touchdown. Filtros: todos, por reclamar, conseguidos, en progreso | `achievements.js` |
| 49 | **Perfil:** lápiz para el nombre, accesos, avatar, marco, fondo, título, Sorpréndeme, Ver ficha | `profile.js` |
| 50 | **Mis progresos:** aciertos, tiempo, rachas y una ficha por tabla. Entrenar, Retos | `mathStats.js` |
| 51 | **Arenas:** las 20, con jefe, cartas y enemigos. Batalla libre aquí, Jefe, Carrera | `arenas.js` |
| 52 | **Camino de trofeos** hasta 10.000 | `trophyRoad.js` |
| 53 | **Tropa de torre:** 5 tropas; mejorar cuesta oro | `towerTroops.js` |
| 54 | **Ajustes:** cuenta, efectos, música, menos animaciones, ver tutorial, dificultad, forma de responder, repaso inteligente, progresos, nombre, guardar y cargar partida, empezar de cero, zona del profe, novedades y créditos | `settings.js` |
| 56 | **Desafíos del día:** 3 y premio por los 3 | `daily.js` |
| 57, 78 | **Evento:** Camino, Tienda de fichas, Misiones, Desafío online y Calendario. 8 eventos al año | `events.js`, `content/events_2_0.json` |

### Jugar

| Captura | Pantalla | Código |
|---|---|---|
| 58 | **Modos**, 14 a la vista | `play.js`, `content/game_modes.json` |
| 68 a 70b | **Batalla:** presentación, campo, 4 cartas y la siguiente, energía, emotes, bandera (rendirse), Pantalla completa. La pregunta sale al usar una carta con × | `battle.js`, `battle/battleHUD.js`, `battleRenderer.js`, `battleEngine.js`, `components/mathPrompt.js` |
| 71, 72 | **Victoria** y premios. Otra batalla, Seguir | `results.js` |
| 85 | **Derrota:** Revancha, Seguir | `results.js` |
| 67 | Batalla libre: rival, arena e interruptor de Elección | `play.js` |
| 82 | Elección: 4 parejas de cartas | `draft.js`, `src/draft/` |
| 83, 84 | Jefes: lista y batalla | `play.js`, `battle/bossController.js` |
| 86 | Supervivencia | `battle/modes/` |
| 81 | Carrera de arenas | `arenaRace.js` |
| 66, 87 | Entrenamiento: elegir tablas, respuesta y cantidad | `training.js` |
| 77 | Contrarreloj (y Racha perfecta y Tabla maestra, misma pantalla) | `mathChallenge.js` |
| 65, 73 a 76 | Touchdown: inicio, calentamiento (se puede saltar), partido, resultado | `touchdown*.js`, `battle/touchdown/` |
| 80 | Competitivo contra rivales IA | `competitive.js` |

Cuándo se abren: nivel 1, Subida de trofeos, Batalla libre, Elección, Entrenamiento, Touchdown y Online. Nivel 2, Contrarreloj, Tabla maestra y Desafíos. Nivel 3, Racha perfecta y Supervivencia. Nivel 4, Jefes. Nivel 5, Carrera. 10.000 trofeos, Competitivo.

### Lo que pide red o sesión

Sin su servidor, estas pantallas se abren con un aviso; Online y Clan explican los pasos de Firebase (63, 64): ese texto no puede quedar aquí.

| Captura | Pantalla | Sin servidor |
|---|---|---|
| 63 | Online (`online.js`, `onlineBattle.js`) | Solo el aviso |
| 62 | Cuenta con apodo y PIN (`account.js`) | Solo el aviso |
| 64 | Clan, chat, guerras (`clan.js`, `clanWarDecks.js`) | Solo el aviso; los mazos de guerra sí se abren |
| 89, 90 | Camino Online y Camino 2 vs 2 (`onlineRoad.js`, `duoRoad.js`) | Se ven enteros, a cero |
| 91 | Liga Online (`onlineLeague.js`) | Candado: 5.000 copas Online |
| 57 | Evento › Desafío online | Dice que hace falta Online |
| — | Partida 2 vs 2 (`duoBattle.js`) | No vista: necesita compañeros |

Todo lo demás funciona sin red una vez bajado. La única petición a otra web fueron las letras de Google.

### Zona del profe (59 a 61)

`teacher.js` y `teacher*.js`. Entra con PIN. El de fábrica está escrito en el código y es el mismo para todos: **aquí la puerta debe ser la cuenta de profe de MultiGalaxia**, no ese PIN.

| Pestaña | Qué hace | Aquí |
|---|---|---|
| Operaciones | Qué tablas y operaciones salen, dificultad, repaso, forma de responder, tiempo y ver ejemplos | Propio del juego: hay que poder ponerlo |
| Dificultad | Dificultad, bloquearla, adaptativo | Propio |
| Cofres | Cofres sin espera (modo clase) | Propio |
| Eventos | Encender, apagar o adelantar cada evento | Propio |
| Estadísticas, Datos | Resumen, mapa de tablas, CSV, cambiar PIN, borrar | Se parece a Seguimiento |
| Online, Alumnos, Clanes | Firebase, clases, cuentas, moderar | Lo hace MultiGalaxia |

## 3. Oro y gemas: dónde salen

- Empiezan con 300 de oro y 30 gemas (`progression.json`).
- **Una sola puerta, casi:** `economy/wallet.js` (`add`, `spend`). Dos sitios de clanes escriben el saldo por su cuenta si no encuentran el monedero (`progression/clans.js:184`, `clanWar.js:103`), y la migración de partidas viejas (`migrations.js:165`). (código)
- **Se gasta en** (código): mejorar carta (`cardSystem.js:135`), mejorar tropa de torre (`towerTroops.js:61`), tienda (`shop.js:350`), terminar un cofre (`chests.js:206`) y reintentar el desafío online (`eventChallengeSystem.js:187`).
- **Se gana en** (código): `rewards.js:357` (la mayoría), cada acierto al practicar (`mathPrompt.js:392`), cofres que no caben (`chests.js:174`), Touchdown y el fin del tutorial.
- **Se lee en pantalla** en: barra de arriba, tienda, cofres, abrir cofre, ficha de carta, tropa de torre, resultados, misiones, logros, caminos, evento, jefes, modos, desafíos y tutorial.
- Precio de mejorar hasta el nivel 12, del primer al último paso: común 20 a 5.100; mítica 400 a 20.000. Con un tope de 1.500 monedas al día para toda la web, esa tabla no vale tal cual.
- Una victoria de trofeos: 25 a 40 de oro; en la prueba dio 50 por el Festival de Invierno. Jefe: 150 a 250 y gemas.
- Las **fichas de evento** (copos) son otra moneda, del evento.

## 4. Qué guarda

Un solo JSON, en `localStorage` con la clave `mroyale:save_slot_1`, por `src/persistence/` (`localStorageAdapter.js` tiene 4 funciones: es el sitio del puente).

Al acabar el tutorial ocupa 10 KB. Lo mayor: `math` 2,0 KB, `touchdown` 1,0, `cosmetics` 0,9, `cards` 0,8, `missions` 0,7, `competitive` 0,7. Crece con la colección y las mates.

| Parte | Qué es | Quién debe mandar aquí |
|---|---|---|
| `wallet`, `chests`, `pendingChests`, `cards`, `towerTroops`, `shop` | Monedero, cofres, cartas y fragmentos, tienda | Servidor |
| `missions`, `achievements`, `daily`, `events`, `cosmetics` (lo que se tiene), `trophies`, `arenas`, `competitive`, `touchdown` | Progreso que da premios | Servidor en lo que paga |
| `decks`, `cosmetics` (lo puesto), `settings`, `flags` (tutorial), `battleHistory`, `stats`, `math` | Mazos, ajustes, tutorial, historia | La partida guardada |
| `profile.name`, `account`, `online`, `clan`, `clanWar` | Nombre, cuenta, clase, clan | Cuenta de MultiGalaxia |

Ajustes que el original trata como del ordenador y no del niño (`deviceFields.js`): PIN, cofres sin espera, dificultad bloqueada, operaciones, forma de responder, repaso y eventos apagados. Son los que deben venir del profe.

Claves sueltas aparte: configuración de Firebase, clases, clave de profe, mensajes denunciados y limpiezas. Con nuestro servidor sobran.

## 5. Dibujos: cuánto pesan

1.332 archivos y 80,4 MB (84 MB contados de mil en mil). Todos los que nombra `content/` existen.

| Carpeta | Archivos | MB |
|---|---|---|
| `sprites` (muñecos del campo) | 354 | 14,1 |
| `cards` | 163 | 11,3 |
| `cosmetics/emotes` | 126 | 8,4 |
| `arenas` (campo, cartel y maqueta de 20) | 60 | 8,3 |
| `cosmetics/backgrounds` | 45 | 6,7 |
| `touchdown` | 69 | 6,0 |
| `cosmetics/frames` | 66 | 4,0 |
| `towers` | 100 | 3,6 |
| `cosmetics/celebrations` | 56 | 3,4 |
| `bosses` | 40 | 2,4 |
| `music` (2 pistas ogg) | 2 | 2,2 |
| `cosmetics/card_frames`, `avatars`, `victory_effects`, `fx` | 143 | 6,0 |
| `competitive`, `clanwar`, `events`, `chests`, `tower_troops`, `avatars`, `icons`, `ui` | 108 | 4,2 |

Cada carta: 71 KB de ilustración y 70 KB de muñeco, de media.

### Lo que pide cada pantalla

Medido cada vez desde cero, con la partida del final del tutorial. Son los dibujos **además** de los 626 KB del inicio.

| Pantalla | Al entrar | Bajando hasta el final |
|---|---|---|
| **Arenas** | **62 dibujos, 4.238 KB** | **283, 20.191 KB** |
| **Touchdown** | **39, 4.361 KB** | igual |
| Logros | 5, 310 KB | 42, 2.986 KB |
| Camino de trofeos | 3, 166 KB | 37, 2.351 KB |
| Colección (solo la pestaña Avatares) | 11, 311 KB | 54, 1.617 KB |
| Tienda | 8, 451 KB | 21, 1.099 KB |
| Cartas | 15, 976 KB | igual (con más cartas encontradas, más) |
| Camino Online | 6, 310 KB | 16, 905 KB |
| Camino 2 vs 2 | 3, 125 KB | 12, 608 KB |
| Evento | 5, 331 KB | 6, 398 KB |
| Tropa de torre, Perfil | 240 KB, 181 KB | igual |
| Modos | 6 KB | igual |
| Cofres, Misiones, Ajustes, Desafíos, Progresos, Entrenar, Zona del profe | 0 | 0 |
| Carrera, con las 20 arenas abiertas | 17, 2.351 KB | no medido |

## 6. Carga por partes: las listas

### A. Para ver el inicio (626 KB, 19 dibujos)

- `icons/`: gold, gems, shop, deck, sword, chest, mission, trophy.
- `ui/home/`: icon_trophy_road, icon_missions. `touchdown/icon`. `events/tokens/token_copo` (la ficha del evento de ese día).
- Avatar puesto (`avatars/avatar_aprendiz`); `avatars/avatar_sabio_buho` (el Profe Búho, solo en el tutorial).
- `chests/`: los que se tengan (wood, silver).
- Primera carta del mazo (`cards/aprendiz_escudo`).
- Maqueta de la arena de ahora (123 KB) y de la siguiente (168 KB). La siguiente se ve muy pequeña: se puede pedir después.

### B. Tutorial entero, además de A (unos 3,7 MB; 2,4 sin la música)

| Cuándo | KB | Qué |
|---|---|---|
| Práctica 1 | 2.403 (1.310 son música) | `music/batalla_epica.ogg`; `arenas/reino_aprendices_field`; torres `aprendices_king` y `_princess`; tropa `arquera_vigia_front` y `_back`; cartas y muñecos de duendes_saltarines, buhos_mensajeros, gigante_bonachon, duendes_lanceros; 4 emotes (242); `victory_estrellas_hero`; `celebration_salto_a` y `_b`; `fx_star`, `fx_confetti` |
| Práctica 2 | 467 | arqueras_gemelas, reina_dragona, aprendiz_escudo y `goblin_travieso` (rival) |
| Práctica 3 | 437 | canon_contador, lluvia_flechas, mago_chispas, espalda de buhos_mensajeros, `avatar_caballero_dorado` |
| Cofre, carta y mazo | 401 | `silver_open`, abejas_zumbonas (sale por sorteo), espantapajaros, tetera, trompetero, `arquera_vigia`, `emote_uy` |

Mientras se leen las 3 ventanas de bienvenida da tiempo a pedir el campo, las torres y las 4 cartas de la Práctica 1.

### C. Una batalla

| Parte | KB |
|---|---|
| Campo | 63 a 147 |
| Dos aspectos de torre y tropa de torre | unos 60 por aspecto y 35 a 80 |
| Mi mazo, 8 ilustraciones y sus muñecos | inicial: 605 + 577. Las 8 más pesadas: 798 + 849 |
| Muñecos del rival | las 14 o 15 cartas de su arena: 817 a 1.194 |
| Emotes puestos, efecto y fiesta de victoria | unos 410 |
| Música | 1.310 y, con energía doble o tiempo extra, 910 más |

Medido, entrando de nuevo con la partida del tutorial y 15 s de batalla: 2.193 KB, 1.310 de ellos de música.

- **Antes de empezar:** campo, torres, tropas y el mazo propio (cartas y muñecos): cerca de 1,4 MB la primera vez; luego ya están.
- **Después, sin esperar:** muñecos del rival, emotes y victoria.
- **Música, lo último.** Si no llega suena la sintetizada del propio juego. (código: `audio.js`, `SAMPLE_MUSIC`.) La del menú y todos los sonidos ya son sintetizados: no bajan nada.

### D. Pantallas a vigilar

- **Arenas:** enseñar cada arena al acercarse a ella. Las imágenes ya llevan `loading="lazy"`, pero el navegador pide bastante por delante.
- **Touchdown:** al entrar baja los premios de toda la pantalla y 4 carteles de estadio de 235 a 338 KB.
- **Logros:** usa los emotes grandes como medallas.

Con 19 alumnos a la vez (cuenta, no medido): abrir el inicio, 19 × 0,6 = 12 MB de dibujos; recorrer Arenas hasta abajo, 19 × 20 = 380 MB.

## 7. Cosas del código que chocan con la web

- `router.js` apunta cada pantalla en el historial del navegador y usa «Atrás» para volver dentro del juego. En el marco hay que ver cómo se lleva con «volver al mapa».
- `location.reload()` en cargar partida, empezar de cero y cuentas. En un marco `srcdoc` hay que sustituirlo.
- Salir a media batalla cuenta como derrota al volver a abrir; en Online da un margen para volver.
- `window.__MR` deja todo el juego a mano, también el monedero. Publicado no debe estar, o no debe servir de nada.
- El original guarda el nombre que escribe el niño: aquí es el de la cuenta, y el lápiz sobra (49, 54).
- Hay textos que nombran Firebase, `docs/GUIA_ONLINE.md` y «dispositivo»: Online, Clan, Cuenta, zona del profe y Ajustes.

## 8. Lo que no se ha visto

- Batallas Online, 2 vs 2, liga, clan con gente, chat y guerras: piden el servidor.
- Competitivo, Jefes, Supervivencia y Carrera: se ha visto la pantalla y el arranque, no una partida entera.
- El partido de Touchdown se cerró rindiéndose; no se vio una victoria ni la Ronda de premio.
- Los otros 7 eventos, y el sonido, que no se ha escuchado.
- Otros tamaños de pantalla: aquí solo 1366×657.
- Cuánto tarda en un portátil flojo.
