# El en línea de Multiplication Royale, igual que el original

Marcas: **[probado]** = ejecutado con el prototipo · **[leído]** = visto en el código · **[propuesta]** = sin construir.
Prototipo: `royale-igual/pruebas/red/`. El juego original no se ha tocado (solo leído) y en el proyecto no hay nada.

## 1. En corto

- **Sí conviene hacer nuestro propio SDK pequeño con la forma del de Firebase.** El juego habla con Firebase por un solo archivo, `src/vendor/firebase.js`. Se cambia ese archivo y las pantallas en línea siguen siendo las suyas, sin reescribirlas.
- El servidor guarda el mismo árbol de datos y aplica **las reglas del original** (`database.rules.json`), leídas por un lector propio.
- Las 249 pruebas de red del original pasan contra nuestro servidor sin cambiarlas. **[probado]**
- Una batalla entera entre dos navegadores, 216 s, acabó igual en los dos y en el servidor. **[probado]**
- Firebase no comprobaba quién gana de verdad. Nosotros sí: un **árbitro** juega la misma batalla en el servidor.
- 15 batallas a la vez (30 alumnos) costaron unos 31 MB y el 13,5 % de un núcleo. **[probado]**
- Falta por hacer: entrar con la cuenta de MultiGalaxia, los premios y meterlo en el servidor de verdad.

## 2. Comparado con el plan anterior

| | Plan anterior (`royale/plan/ONLINE.md`) | Este |
|---|---|---|
| Qué se cambia | El transporte de la batalla | El archivo del SDK |
| Salas, cola, sesión, menú | Se rehacían | Los del original |
| Liga, desafíos, clanes, guerras, clase | Fuera | Dentro, con sus pantallas |
| Reglas | Nuevas, escritas a mano | Las del original |
| Quién decide el resultado | Árbitro en el servidor | Árbitro en el servidor |
| Lo peor | Mucho que rehacer; no queda igual | Hay que mantener el lector de reglas y el almacén (unas 500 líneas muy apretadas entre todo) |

Del anterior se conserva el árbitro y el motor en Node. Lo demás queda sustituido.

## 3. Cómo va

| Pieza | Qué hace |
|---|---|
| `sdk.js` + `arbol.js` (navegador) | `ref, onValue, onChild…, get, set, update, push, transaction, onDisconnect, query, serverTimestamp` y la hora del servidor. 19 KB (6,8 comprimido) en vez de 254 KB (74) |
| `red.js` (servidor) | Se engancha a la pasarela ws de la web. Mensajes `ry_hola`, `ry`, `ry_t` (trozos, por el tope de 16 KB) |
| `almacen.js` | El árbol en memoria, quién escucha qué, transacciones |
| `reglas.js` | Lee las reglas sin `eval`: 243 expresiones, 90 ms al arrancar, 5,3 MB |
| `arbitro.js` | Juega cada batalla en el servidor y decide (§5) |
| `guarda.js` | Guarda en SQLite (§7) |

**Cambios que pide el original [probado]:** cambiar `src/vendor/firebase.js`; en `createMatchRuntime`, `isHost: false`, para que mande el servidor y no un alumno; y en `content/online_config.json`, `inputDelayTicks` de 10 a 12 y `adaptive: 0` (§6).
**Cambio pendiente [propuesta]:** la entrada con la cuenta (§4).

## 4. Cuenta y clase [propuesta]

- **Cuenta:** la pasarela ya sabe quién es por la cookie. El `uid` del juego pasa a ser `u<id>`. Sin apodo nuevo, PIN ni Firebase. El nombre que se ve es el de MultiGalaxia.
- **Ojo con el nombre:** el original admite de 2 a 12 letras, números y espacios. Los nombres de la web que no quepan hay que recortarlos en el servidor, y probarlo.
- **Clase:** la de «Mis clases». No se teclea código; por dentro se usa uno propio de Royale, porque el alfabeto del original no admite la L y el de MultiGalaxia sí. Con dos clases, se elige. **Sin clase**, la pantalla lo explica, como ya hace el original.
- **Permisos:** se respeta `onlinePermission`. `off`: en línea cerrado. `private-only`: solo retos a compañeros de clase. Además, el interruptor del profe del propio juego.
- **Profe:** el de la clase entra como moderador sin clave.
- **Sobran:** `accounts`, `nicks`, `accountPins`, `sessions` y `saves`. Los cubre la cuenta de la web; no se abren.

## 5. Trampas

El árbitro lee las mismas órdenes que los jugadores, juega la batalla y se queda con **su** resultado. Batallas enteras, aceleradas ×12. **[probado]**

| Trampa | Qué pasa |
|---|---|
| Energía infinita | El servidor corrige su pantalla (6 veces); pierde; su final falso se rechaza |
| «He ganado» | Rechazado |
| «El otro se ha ido» sin ser verdad | Rechazado |
| Mandar una copia falsa de la partida | Rechazada |
| Cambiar una orden ya dada u ordenar en el pasado | Rechazado |
| Mazo con una carta que no tiene | Rechazado |

**No se evita:**
- Ver la mano del rival: los dos ordenadores juegan la batalla entera.
- Decir que se acertó la multiplicación sin acertarla: la corrige el navegador, como en el original.
- Perder a propósito con un amigo. Lo frenan los topes diarios.

**Niveles y mazo:** el árbitro debe leerlos de la partida guardada en la cuenta, no de lo que mande el navegador. En el prototipo la lista de cartas era inventada. **[propuesta]**
**Premios:** los paga el servidor al acabar el árbitro, una vez por sala, con las cifras de `MONEDAS.md`. Los contadores de liga, copas, guerra y desafíos los escribe hoy el navegador (con los límites de las reglas): también deben salir del árbitro. **[propuesta]**

## 6. Memoria, red y 19 alumnos

A velocidad normal, con la pasarela de la web, su límite de mensajes y el árbitro. El proceso era solo el juego, **no la web entera**. **[probado]**

| | 9 batallas (18 alumnos) | 15 batallas (30) |
|---|---|---|
| Memoria | 73 → 104-109 MB | 79 → 110 MB |
| Un núcleo | 11,1 % | 13,5 % |
| Peor espera de un jugador | 0 s | 0,6 s |
| Batallas descuadradas | 0 | 0 |

- El plan anterior midió 187 MB con la web arrancada. Sumando, serían unos 220 MB de 512. **Es una suma, no una medida.**
- Con 19 alumnos: 9 batallas y uno espera, o una de 2 contra 2 y siete de dos con uno esperando. Sin bots disfrazados: sigue buscando, y el original ya le recuerda que puede jugar contra la IA en otros modos.
- **Cada alumno** mandó unos 217 KB y recibió 146 KB en una batalla entera, en 1.453 mensajes.

**Con mala wifi** (4 batallas de 25 s; cada trayecto con retraso):

| Retraso por trayecto | Ajuste | Espera normal / peor |
|---|---|---|
| 30-60 ms | 10 ticks | 0 / 0,8 s |
| 60-120 ms | 10 ticks | 7,4 / 14 s |
| 60-120 ms | 14 ticks | 1,3 / 2,7 s |
| 60-120 ms | 12 ticks y cupo de mensajes propio | 1,2 / 3,3 s |

Por eso: **12 ticks** (0,4 s desde que se suelta la carta) y un **cupo propio de mensajes** para el juego en la pasarela (hoy hay 60 cada 5 s para todo). Hay que medirlo en Render antes de cerrarlo.

## 7. Qué se guarda

| Dónde | Qué |
|---|---|
| Solo en memoria | quién está, colas, retos, salas, batallas, parejas de 2 contra 2 |
| SQLite, cada 2 s si cambia | clases, fichas de jugador, clanes, guerras, liga, desafíos terminados, tablas de la clase, silenciados |

**Una actualización en plena partida [probado]:** al apagar se guarda también lo del momento (8 ms). El servidor volvió a los 4,7 s, la batalla siguió sola, sin descuadres, y ningún jugador vio «el rival se ha ido». El árbitro rehízo la batalla desde las órdenes. Parar en seco (sin apagado limpio) pierde las batallas abiertas y hasta 2 s de lo demás.

Cuelga del aviso de reinicio que ya tiene la web (`restart.js`). Al borrar una cuenta o una clase hay que borrar también sus nodos: **por hacer**. Las salas acabadas se quitan; falta poner la limpieza.

## 8. Clan y chat

Hoy MultiGalaxia **no tiene clan ni chat**: `docs/CLAN.md` es un contrato sin construir. Allí el clan **es la clase**. En el original hay **varios clanes por clase**, y las guerras son entre ellos. No son lo mismo y no chocan. **[leído]**

**Propuesta:**
1. Los clanes del original se quedan con sus pantallas: crear, buscar, donar cartas, guerras y ligas. Son equipos dentro de la clase y solo existen en este juego.
2. **Un solo chat libre en toda la web: el de MultiGalaxia, cuando exista.** El del original empieza en **«solo frases rápidas»**, un modo que ya trae. Así no hay dos chats que vigilar.
3. Cuando exista el de MultiGalaxia, el botón de escribir del juego abrirá ese, con sus normas: visto bueno, horario y lectura del profe.
4. El profe puede apagarlo del todo (`off`, también del original), silenciar, borrar y ver denuncias.
5. El nombre del clan es texto libre de un niño: pasa por el filtro del juego **y** por el de MultiGalaxia.
6. Las donaciones las apunta el servidor: quitan y dan cartas a la vez en las dos partidas. El oro de donar pasa a lo que diga `MONEDAS.md`.
7. Nada de teléfonos de ayuda.

Las guerras necesitan **dos clanes en la clase** y van de lunes a viernes, hora UTC. En una clase de 19 conviene que el profe anime a hacer dos o tres.

**Zona del profe:** se quedan las tablas que salen, los interruptores del juego, la liga, la guerra y moderar los clanes. Crear clases, cuentas y claves ya lo hace MultiGalaxia: esas partes se quitan de la vista.

## 9. Partes y orden

| | Parte | Archivos | Depende de |
|---|---|---|---|
| A | Almacén, reglas, SDK y sus pruebas | `server/realtime/royale/{almacen,reglas,red}.js`, `arbol.js`, `sdk.js` | — |
| B | Entrar con la cuenta y la clase; permisos; profe | `red.js`, entrada de `online.js`, «Mis clases» | A |
| C | Árbitro, con mazo y niveles de la cuenta | `arbitro.js` | A, partida en la cuenta |
| D | Guardar en SQLite, reinicio, borrar cuenta y limpieza | `guarda.js`, migración, `accountData.js` | A |
| E | Premios y contadores desde el árbitro | servicio de monedas | C, D, `MONEDAS.md` |
| F | Abrir por pasos (abajo) | interruptores | B-E |
| G | Clanes: frases rápidas, donaciones en el servidor, moderar | `clanService` y servidor | D, E |

A va primero y sola. Después, B, C y D a la vez. Luego E.

**Abrir por pasos, sin botones muertos** (lo cerrado dice «Muy pronto»):
1. Esta entrega: todo en «Muy pronto», con el menú igual.
2. Reto y buscar rival: Clásico, Touchdown y Elección.
3. 2 contra 2.
4. Liga, camino en línea y desafíos.
5. Clanes y guerras.

Antes del paso 2, probarlo con la clase entera un día y mirar memoria y esperas.

## 10. Qué se ha probado

**Pruebas de red del original** (35 archivos, sin cambiarlos): **249 pasan, 0 fallan.** Cubren partida, búsqueda, retos, 2 contra 2, Elección, liga, desafíos, clanes, guerras, clase y cuentas.

**Comparado con el emulador oficial de Firebase:** en esa misma pasada, 51.098 escrituras y 1.580 escuchas. Salieron **2 respuestas distintas**, las dos en la misma baja de un 2 contra 2. Esa regla espera 15 s sin noticias, y el comparador llegó 18 s tarde, así que su reloj ya era otro. En una pasada anterior, con menos carga, 5.591 escrituras y 0 distintas.

**Con árbitro:** 2 contra 2, Elección, desafíos, guerras y liga también pasan. 4 salas de prueba no las abrió porque su mazo no era válido: en la versión buena hay que decidir qué ve el alumno en ese caso.

**En navegador** (Chromium, pruebas del original):

| Recorrido | Resultado |
|---|---|
| Sala, retos, Clásico, Touchdown, recarga y vuelta | Entero, bien |
| 2 contra 2 con cuatro navegadores, cortes y bajas | Entero, bien |
| Amistosa; Elección; clanes, donaciones, chat y profe | Enteros, bien |
| Batalla entera con árbitro, 1366×657 | Bien: 29 cartas cada uno, mismo ganador y misma huella en los tres |
| Liga (`componline`) | **No acaba.** La prueba espera «Temporada del Pantano» y desde el 28 de diciembre toca la de las Dunas. Todo lo anterior a ese punto pasa; el resto no se ha visto |
| Guerras (`clanwars`) | **No acaba.** Falla dos veces al contar los mazos nada más abrir la pestaña; con una espera antes de contar, sigue. Entonces pasan la batalla, los puntos y la clasificación, y se corta al cerrar la semana |
| Desafíos (`events`) | Entero, bien, a la tercera. Las dos primeras se cortó por tiempo en dos sitios distintos, con la máquina muy cargada. No he buscado más la causa |

## 11. Fallos encontrados y problemas

- Arreglado en el prototipo: si el servidor tardaba en volver, el SDK dejaba de intentarlo. Se vio en la prueba del reinicio.
- Arreglado: un envío demasiado grande se perdía en silencio. Ahora se trocea o se rechaza.
- Con la máquina muy cargada, un tirón del árbitro llegó a 323 ms al rehacer una batalla tras reiniciar. Hay que hacerlo a trozos para no frenar a los demás.
- En la batalla entera, un jugador esperó 9,7 s en total y el otro 1,9 s, con el ajuste original (retraso que se adapta) y la máquina muy cargada.
- A 1366×657 la batalla se ve con un hueco a la derecha, y en la pantalla de resultados el consejo queda bajo los botones (`capturas/batalla/`). No lo he comparado con el original sin nuestro servidor: es cosa de la parte de pantallas.

## 12. Sin comprobar

- Safari (WebKit), portátiles de verdad, Render y la wifi del colegio.
- Dentro del servidor completo de MultiGalaxia, con cuentas de verdad.
- El cierre de la semana de guerra y el de la temporada de liga, en navegador.
- Borrar cuentas y clases, y cuánto crece la base de datos en un curso.
- 30 alumnos en navegadores: la carga se hizo con jugadores sin pantalla.

## 13. Repetir las pruebas

Desde `royale-igual/pruebas/red/`:

```
node arranca.mjs 9000                              # servidor de prueba
ARBITRO=1 node arranca.mjs 9002                    # con árbitro
T=400 TT=390000 ./pasa.sh match league duo_flow    # pruebas de red del original
PUERTO=9001 ./navega.sh online two_v_two           # en navegador (con otro servidor en el 9001)
node nav/batalla.mjs                               # batalla entera (servidor 9002)
node trampas.mjs        node carga.mjs 9 50        node reinicio.mjs
```

El emulador oficial se ha borrado por el disco: el comparador (`oraculo/`) necesita bajarlo otra vez.
