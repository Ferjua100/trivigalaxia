# El chat del clan y el control del profe

> **Ya no manda este plan: manda `proyecto/docs/CLAN.md`.** Se guarda por las razones y las medidas. Ha cambiado: 84 frases en vez de 167 · cambiar de horario borra lo hecho a mano, y «Siempre» incluye las vacaciones · en el chat valen todos los emotes menos los seis que pican · un freno para toda la clase y 40 mensajes al día por persona · lo dudoso se pregunta antes de mandarlo · si el profe pasa una semana sin mirar, su texto vuelve a frases · la tarjeta sin nadie se va a los 3 minutos · lo que el profe no ha mirado no caduca · modo de 1.º y 2.º · migraciones 590, 600, 610 y 620.

Diseño, sin construir. **[C]** = comprobado (leído en el código o medido en `K/pruebas/chat`). **[S]** = supuesto o propuesta.
Pantallas: `K/maquetas/profe/index.html` (se sirven con `node K/maquetas/clan-servir.mjs <puerto>`); capturas en `K/capturas/profe-*.png`. Frases: `K/plan/chat-frases.json`.

## 0. En diez líneas

1. Un chat por clase. Entra quien está en la clase **y tiene el visto bueno del profe**. El profe lo lee todo y la clase lo sabe.
2. De fábrica se escribe con 167 frases preparadas y emotes. El profe enciende en cada clase «También su texto», y se lo quita a quien quiera.
3. **Cualquier horario**: tardes, todos los días, siempre, solo a mano, o las horas que diga, también de madrugada. Ninguna hora está prohibida.
4. **«Abrir ahora» gana siempre al horario**: media hora, una, dos, o hasta que lo cierre. «Cerrar» es inmediato.
5. Cerrado se puede leer, no escribir. Pedir ayuda se puede siempre.
6. El filtro mira lo escrito en el servidor. Lo parado no sale y lo ve el profe. Lo dudoso sale y va a «Échale un ojo».
7. «Esto no me ha gustado»: quien lo pulsa deja de ver a esa persona hasta que el profe lo mire.
8. «¿Alguien para una partida de cartas?» lleva un botón «Unirme» de verdad.
9. Avisos: un punto. Sin sonido, sin ventanas, sin números.
10. El profe abre la pestaña y ve «Nada que mirar», o las dos cosas que hay que mirar.

## 1. Qué se aprovecha y qué es nuevo

| Ya existe [C] | Uso en el clan |
|---|---|
| `class_groups`, `class_group_members.message_ok_at`, `groups.approve`, `WaitingBox`, `approveDialog` | Quién entra al chat. El mismo visto bueno, no otro |
| `lib/messageFilter.js` | Mismo filtro, con las medidas como parámetro |
| Pausa de los mensajes secretos (`user_kv` `cw:messages`: 5 paradas en 1 h → 15 min) | La misma cuenta para los dos sitios |
| `crossword_message_quiet` | «No quiero ver nada de esta persona» vale en los dos sitios |
| `messageReviews.js`, `cw_message_alert`, `messageAlerts` de `/api/me` | Los avisos del clan entran por el mismo sitio y suman |
| `cruci-message.js`: `openCare`, `openReport`, `calma` | Las mismas ventanas |
| `routes/online.js`, que mira un código en todos los juegos; `roomInfo(code)` de cada hub | El botón «Unirme» |
| `holidaysOf`, `lib/dates.js`, reloj de `plans.js` | Vacaciones y hora de España |
| `services/control.js` | Interruptor general `clansOn` |

Nuevo: `services/clanChat.js`, `services/clanHours.js`, `realtime/clan.js`, `routes/clan.js`, `content/clan/frases.json`, una migración y las pantallas.

## 2. Quién entra

- Miembro de la clase, con visto bueno, con sesión y con `onlinePermission` distinto de `off`. **También para leer y para las frases.** Motivo [C]: cualquiera que tenga el código entra en la clase sin que nadie lo acepte, y el chat enseña los apodos de los demás.
- Sin visto bueno ve la puerta: «Tu profe todavía no ha dicho que eres de esta clase. En cuanto lo haga, entras.» El resto del clan (escudo, misiones) no lo necesita.
- Salir de la clase borra el visto bueno [C]: deja de ver el chat al momento. Si vuelve, espera otra vez.
- `clansOn` nace apagado, como hicieron los deberes que salen solos y el globo [C]. Lo comparten todas las cuentas de profe, y sirve para cerrar todos los chats de golpe. Es aparte de `messagesOn` (mensajes secretos).
- Por clase: `off` hasta que el profe pasa por «Preparar el clan» (una pantalla y un botón, `profe-primera`).

## 3. El horario

```
hours = { kind: 'slots' | 'always' | 'manual', holidays: false, slots: [{ days: [1..7], from: '21:30', to: '01:00' }] }
hand  = { open: true|false, until: ms | null } | null
```

- **De fábrica**: lunes a viernes, 17:00-20:00; en vacaciones y fiestas, cerrado. Se cambia en dos toques: «Horario» y el que quiera. Se guarda al tocarlo; «Listo» solo cierra la ventana.
- **Preajustes**: Por las tardes · Todos los días (10-21) · Siempre abierto · Solo cuando yo lo abra · Las horas que yo diga (hasta 6 ratos, de cuarto en cuarto).
- **Un rato que pasa de medianoche** pertenece al día en que empieza: «viernes 21:30-1:00» acaba el sábado a la 1:00. La pantalla pone «del día siguiente».
- **«Siempre» también cierra en vacaciones** salvo que se encienda «También en vacaciones y fiestas». La pantalla lo dice en la línea del horario.
- **La línea única** sale si toca algo entre las 22:00 y las 7:00 o es «siempre»: «Abierto a esas horas, puede que no mires hasta el día siguiente.» No pregunta, no pide confirmar y no sale en otro sitio.
- **Abrir ahora** (a cualquier hora, también en vacaciones): media hora, una hora, dos horas, hasta que yo lo cierre. Al acabar manda otra vez el horario. Si el rato a mano acaba dentro de un rato del horario, sigue abierto.
- **Cerrar**: inmediato. Se abre solo en el **siguiente** rato, no en lo que queda del de ahora. En «siempre» o «a mano» queda cerrado hasta que él lo abra. El aviso de abajo dice cuándo se abre y trae «Que no se abra».
- **Orden**: `clansOn` apagado → cerrado. Si no, manda lo hecho a mano mientras dure. Si no, el horario.
- **Reloj**: hora de España (`GAME_TIMEZONE`), nunca la del aparato. Un `setInterval` de 15 s compara el estado de las clases con chat y solo avisa por ws si cambia. Además **cada envío vuelve a mirar el estado**: aunque el reloj vaya tarde, a las 20:00:01 no entra nada.
- Al cerrar: a los 2 minutos antes, una línea dentro del chat, «El chat cierra a las 20:00.» A la hora, la caja de escribir se cambia por «Cerrado. Abre mañana a las 17:00. Puedes leer.» Lo que estuviera escribiendo se queda en su aparato.

[C] Prototipo `horario.mjs`: pasan los casos de invierno y verano, viernes a lunes, vacaciones, noche que cruza de día, siempre, abrir con y sin fin y cerrar hasta el siguiente rato. 0,025 ms por consulta. En el cambio de hora, un rato de 2:30 a 3:30 dura 30 minutos el 28 de marzo de 2027 y 90 el 31 de octubre de 2027. No hace falta arreglarlo.

## 4. Datos

La 580 es la última de la rama [C]. La mía: **`590_clan_chat.js`**. Si el escudo, las misiones o los emotes traen la suya, `600` en adelante; ninguna depende de esta.

```sql
CREATE TABLE clan_chat (              -- una fila por clase que ha preparado su clan
  group_id   INTEGER PRIMARY KEY REFERENCES class_groups(id) ON DELETE CASCADE,
  text_mode  TEXT NOT NULL DEFAULT 'phrases' CHECK (text_mode IN ('phrases','own')),
  hours      TEXT NOT NULL,           -- JSON del punto 3
  hand_open  INTEGER, hand_until INTEGER,
  teacher_seen_id INTEGER NOT NULL DEFAULT 0,
  pinned_id  INTEGER, pinned_until INTEGER,
  created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
);
CREATE TABLE clan_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind   TEXT NOT NULL CHECK (kind IN ('phrase','own','emote','game','teacher','system')),
  body   TEXT NOT NULL,               -- phrase: {"id","v"}; emote: id; game: {"game","code","id"}; own/teacher: texto; system: id
  status TEXT NOT NULL DEFAULT 'sent' CHECK (status IN ('sent','stopped','hidden','removed','self_removed')),
  reason TEXT, level TEXT,            -- lo que dijo el filtro
  look   INTEGER NOT NULL DEFAULT 0,  -- «Échale un ojo»
  reviewed_at INTEGER, removed_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_clan_messages_group ON clan_messages(group_id, id);
CREATE INDEX idx_clan_messages_user  ON clan_messages(user_id, id);
CREATE INDEX idx_clan_messages_open  ON clan_messages(group_id, id)
  WHERE reviewed_at IS NULL AND (look = 1 OR status IN ('stopped','hidden'));
CREATE TABLE clan_reports (
  message_id INTEGER NOT NULL REFERENCES clan_messages(id) ON DELETE CASCADE,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL, reviewed_at INTEGER,
  PRIMARY KEY (message_id, user_id)
);
CREATE TABLE clan_limits (            -- no cuelga de la membresía: salir y volver no lo quita
  group_id INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  own_off INTEGER NOT NULL DEFAULT 0,
  muted INTEGER NOT NULL DEFAULT 0, muted_until INTEGER,   -- muted=1 y until NULL: hasta que lo cambie
  PRIMARY KEY (group_id, user_id)
);
CREATE TABLE clan_reads (
  group_id INTEGER NOT NULL REFERENCES class_groups(id) ON DELETE CASCADE,
  user_id  INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  last_id INTEGER NOT NULL DEFAULT 0, dot_off INTEGER NOT NULL DEFAULT 0, welcomed_at INTEGER,
  PRIMARY KEY (group_id, user_id)
);
```

- **Peticiones de ayuda**: `clan_messages` con `status='stopped'`, `reason='help'` y `level`. No hace falta otra tabla.
- **Copia y borrado de la cuenta**: `accountData.js` recorre las claves foráneas a `users` [C], así que las tablas nuevas entran solas; hay que declararlas. Se exportan `clan_messages` (los suyos). Se ocultan `look`, `level`, `reviewed_at`. No se exporta `clan_reports` a quien escribió el mensaje. Borrar la cuenta borra sus mensajes en el acto y a los demás se les van de la pantalla (`clan_gone`).
- **Caducidad**, en la limpieza diaria: a los **30 días** se borra todo; los marcados, parados, quitados o con ayuda, a los **60**, como los mensajes secretos [C]. Tope de 5.000 por clase, del más viejo al más nuevo, sin tocar lo que espera revisión. Los niños ven 7 días.

### Tamaño y memoria, 30 clases de 30

[C] medido con datos de mentira:

| | |
|---|---|
| 150.000 mensajes (30 × 5.000) | 16,9 MB de disco |
| Abrir los últimos 50 | 0,08 ms |
| Guardar uno | 0,05 ms |
| Limpiar 30 clases | 18,5 ms |
| 900 conectados, 600 mensajes repartidos a 30 (18.000 envíos) | 0,9 ms de media, 9 ms el peor; 383 ms de procesador en total |
| Memoria del reparto | de 63 a 69 MB, con las 900 conexiones |

No hace falta guardar el historial en memoria. Se guarda solo: quién mira cada chat, el ritmo de cada uno y las últimas 3 cosas escritas por persona. [S] Menos de 2 MB. No he medido a la vez que se juegan partidas.

## 5. Por la red

**Quien no mira no recibe el contenido.** Al entrar en la pantalla el cliente manda `clan_watch`; al salir, `clan_leave`.

| Del cliente | |
|---|---|
| `clan_watch {groupId, after?}` | Empieza a mirar. Responde `clan_state` |
| `clan_leave {groupId}` | |
| `clan_say {groupId, kind, body, cid, rid}` | `cid` lo pone el cliente: un reintento no duplica |
| `clan_read {groupId, id}` | Como mucho cada 5 s |

| Del servidor | |
|---|---|
| `clan_state {open, by, until, next, mode, me:{own, muted, mutedUntil}, here}` | Al entrar y cuando cambia |
| `clan_msg {groupId, m}` | Solo a quien mira |
| `clan_gone {groupId, ids}` | Quitados, escondidos o de una cuenta borrada |
| `clan_game {id, state}` | Cambia una tarjeta de partida |
| `clan_unread {groupId}` | Solo el punto. A quien no mira, como mucho cada 10 s por clase |
| `clan_alert {groupId, kind}` | Solo al profe. **Sin nombres ni texto**, igual que `cw_message_alert` |

HTTP:

- Alumno: `GET /api/clan/:id/messages?before=&after=` (50), `POST …/report`, `POST …/help`, `DELETE …/messages/:id` (lo suyo).
- Profe: `GET /api/groups/:id/clan` (estado, atención y resumen), `PATCH …/clan` (horario y texto), `POST …/clan/open`, `POST …/clan/close`, `POST …/clan/review`, `PATCH …/clan/students/:userId`.

Al volver de un corte: `clan_watch` con `after` = el último que tiene. Si faltan más de 50, se recarga. Los errores llevan los campos de siempre (`code`, `message`, `rid`): `clan_closed`, `clan_muted`, `clan_slow`, `clan_phrases_only`, `clan_not_approved`; se reutilizan `message_stopped` y `message_help`. Una pestaña con la versión vieja no manda `clan_watch` y no recibe nada.

## 6. Ritmo

| Tope | |
|---|---|
| Por persona | 1 cada 2 s y 6 cada 30 s |
| Emotes | 4 cada 20 s; van dentro de los 6 |
| Lo mismo dos veces | Se para en 60 s: «Eso ya lo has dicho.» |
| Al día | 150 por persona y clase |
| Tarjetas de partida | 1 abierta por persona; 3 cada 10 min |
| Modo tranquilo, solo | Si la clase pasa de 20 mensajes en 30 s: 10 s entre mensajes durante 2 min. «Vamos un poco más despacio, que no da tiempo a leer.» |
| Largo | 100 caracteres, una línea |

Los emotes iguales seguidos se juntan en uno con «×3» y las caras de quienes lo mandan. Los topes avisan con una cuenta atrás en el botón, no con un error rojo. No cuentan como falta.

## 7. Las frases preparadas

167 en 12 temas. [C] Todas pasan el filtro, con el hueco relleno; ninguna pasa de 60 caracteres y los identificadores no se repiten. El mensaje guarda **el identificador**, no el texto: si una frase se cambia, cambia también en lo ya enviado; una retirada se marca `old` y no se borra.

**Huecos cerrados**, siempre de una lista: `{juego}`, `{cuando}`, `{n}` (1-100), `{dia}`, `{asignatura}`, `{pieza}`, `{letra}`, `{mapa}` (los que tiene abiertos quien escribe). **Nunca** un hueco con el nombre de alguien: con él, una frase buena sirve para señalar.

**Regla para añadir una**: si puesta debajo del mensaje de otra persona sirve para reírse de ella, fuera. Por eso no están «Jajaja», «Qué fácil», «Te he ganado», «Vaya», «¿En serio?» ni «A ver si aprendes».

- **Jugar juntos** (16): ¿Alguien para una partida de cartas? [cards] · ¿Alguien para un ajedrez? [chess] · ¿Alguien para El Gran Viaje? [board] · ¿Hacemos un crucigrama a dúo? [crosswords] · ¿Carrera de crucigramas? [crosswords] · ¿Jugamos al Trivial? [private] · ¿Montamos un torneo? [tournament] · ¿Quién juega a {juego} {cuando}? · ¿Jugamos {cuando}? · Falta una persona para empezar · Faltan dos personas para empezar · ¿Me enseñas a jugar a {juego}? · Te enseño a jugar a {juego} · ¿Otra partida? · ¿Me das la revancha? · Hoy me apetece {juego}
- **Contestar** (21): ¡Yo me apunto! · ¡Yo! · ¡Voy! · Vale · ¡Claro que sí! · Ahora no puedo · Hoy no puedo · {cuando}, sí · Espera, que acabo una cosa · Estoy en una partida, luego voy · Me voy a otro juego · Sí · No · No lo sé · Tal vez · Buena idea · A mí también me pasa · Yo pienso lo mismo · Yo pienso otra cosa · No lo he entendido, ¿me lo explicas? · ¡Entendido!
- **Hola y adiós** (14): ¡Hola! · ¡Hola, clan! · ¡Buenos días! · ¡Buenas tardes! · ¡Buenas noches! · ¿Qué tal estáis? · ¡Ya estoy aquí! · Vuelvo {cuando} · Me voy a cenar · Me voy a merendar · Hasta mañana · Hasta el lunes · ¡Buen fin de semana! · ¡Adiós, me lo he pasado genial!
- **Ánimo y enhorabuena** (15): ¡Mucho ánimo! · ¡Tú puedes! · ¡Vamos, clan! · ¡Mucha suerte! · ¡Enhorabuena! · ¡Qué bien lo has hecho! · ¡Menuda partida! · ¡Te lo has ganado! · Cada vez te sale mejor · La próxima sale seguro · Equivocarse también enseña · Respira hondo y otra vez · ¡Lo hemos conseguido entre todos! · Qué ilusión me hace por ti · ¡Me alegro mucho!
- **Gracias y perdón** (15): ¡Gracias! · Gracias por ayudarme · Gracias por jugar conmigo · Gracias por esperarme · De nada · Perdón · Perdona, no lo hice queriendo · Perdona, se me fue internet · No pasa nada · ¿Hacemos las paces? · ¿Estás bien? · Que te mejores · ¿Te ayudo? · Os echo de menos · ¡Te damos la bienvenida al clan!
- **Durante las partidas** (16): ¡He ganado! · Hoy no he ganado, pero ha sido divertido · ¡Ha estado muy igualada! · ¡Buena partida! · ¡Qué jugada! · ¡Qué emoción! · ¡Por los pelos! · He sacado {n} estrellas · He llegado al nivel {n} · ¡Tengo un cofre nuevo! · ¡He conseguido un emote nuevo! · ¡He abierto un planeta nuevo! · ¡He pasado el jefe del planeta! · ¡He llegado a la cima de la Escalera! · Me he quedado en el escalón {n} · Hoy he hecho el reto diario
- **Cartas y ajedrez** (12): ¡Última carta! · ¡Me he quedado con una! · ¡Menudo montón de cartas tengo! · Me tocó el color que quería · He acertado todas las cuentas · ¡Jaque mate! · ¡Tablas! · He aprendido a mover {pieza} · {pieza}: mi pieza favorita · He hecho un reto de ajedrez · ¿Qué abres primero en ajedrez? · Hay que pensar antes de mover
- **Crucigramas** (9): ¡He descubierto la palabra secreta! · Me falta una fila · No me sale el mapa de {mapa} · El mapa de {mapa} es muy bonito · ¡He terminado el mapa de {mapa}! · Ya he hecho el crucigrama del día · Una pista: empieza por {letra} · Usa la Llave en la más larga · ¿Me echáis una mano con una pista?
- **Deberes y cole** (15): ¿Qué deberes hay? · Los deberes son para el {dia} · Ya he hecho los deberes · Estoy con los deberes, luego vengo · Me cuesta un poco {asignatura} · ¿Alguien me explica {asignatura}? · Me ha encantado la clase de {asignatura} · Mañana toca {asignatura} · El {dia} hay examen de {asignatura} · ¡Qué bien me ha salido el examen! · Traed el chándal · Traed la flauta · Acordaos de la autorización · Mejor pregúntaselo a la profe o al profe · En el juego, mira en Mis clases
- **Nuestro clan** (11): ¡Somos un equipazo! · ¡Hemos subido de nivel! · Nos queda poco para la misión · ¿Vamos a por la misión? · Yo ayudo con {juego} · ¡Misión cumplida! · ¡Qué bonita está la sede! · Me gusta este escudo · Me gustan los dos · ¿Qué adorno ponemos? · ¡Ya he votado!
- **Cómo estoy hoy** (15): Hoy estoy feliz · Hoy tengo sueño · Hoy estoy de nervios · Hoy tengo un día regular · Me aburro un poco · Me duele la cabeza · ¡Tengo mucha energía! · ¡Es mi cumpleaños! · ¡Feliz cumpleaños! · ¡Se me ha caído un diente! · He visto una película muy buena · Estoy leyendo un libro muy chulo · Aquí llueve · Aquí hace sol · ¡Tengo hambre!
- **Fiestas** (8): ¡Feliz Navidad! · ¡Feliz año nuevo! · ¡Felices Reyes! · ¡Feliz carnaval! · ¡Felices vacaciones! · ¡Feliz día del libro! · ¡Feliz día de la paz! · ¡Buen verano!

- Las de fiestas salen solo en sus fechas: [S] desde 7 días antes hasta 2 después; vacaciones y verano, según el calendario de deberes.
- Se ocultan las de un juego que el profe ha apagado en el Panel.
- **Arriba, según lo último**: tras una tarjeta de partida salen «¡Yo me apunto!», «Ahora no puedo» y «En 10 minutos, sí»; tras un «¡Hola!», los saludos. Después, las 6 que más usa. Buscar por palabra filtra los temas.
- El profe no puede añadir frases en esta versión. Con «También su texto» o escribiendo él, no hace falta.

### Jugar juntos

- «¿Alguien para una partida de cartas?» pregunta «¿Creo la sala?». Con **«Sí, y aviso»** se crea la sala privada y sale la tarjeta. Con «Solo preguntar» sale la frase, y cuando alguien contesta «¡Yo me apunto!», a quien preguntó le sale «Crear la sala».
- También al revés: en cualquier sala de espera, botón **«Avisar a mi clan»**.
- **Tarjeta**: dibujo del juego, «Pipa7 busca gente para La Última Carta», «Faltan 2», botón «Unirme». El estado sale de `roomInfo(code)`: abierta, «Está llena», «Ya ha empezado», «Ya ha terminado». El servidor mira las tarjetas abiertas de los chats que alguien mira cada 5 s, y solo manda los cambios.
- La sala es la de siempre. [C] Entrar por código no exige ser amigos. El botón pasa el código por dentro y no lo enseña.
- Si el juego está apagado en el Panel o el alumno no tiene online, el botón no sale y se dice por qué.
- La tarjeta no la ve quien ha dicho «Esto no me ha gustado» a quien la manda. En la sala sí podrían coincidir, como hoy.

## 8. Texto libre y filtro

`checkChat(raw, {previous, names})` va en `lib/messageFilter.js`, junto a `checkMessage`, con las mismas listas. Cambia:

- **Medidas**: de 24 letras y 6 palabras a 100 caracteres. El filtro de hoy solo lee los 120 primeros [C]; pasa a ser parámetro, para que nada quede sin leer.
- **Letras, cifras y signos** normales, y emojis. Sin enlaces, correos, arrobas ni teléfonos: seis cifras seguidas, aunque lleven espacios o vengan en dos mensajes, se paran.
- **Se juntan los 3 últimos mensajes** de esa persona, para lo escrito a trozos.
- **Reglas nuevas de dejar fuera**: «contigo no juega nadie», «echad a…», «vete del clan», «todos menos…».
- **`look`**: nombre o apodo de un compañero junto a una palabra dudosa. **Se envía** y sale en «Échale un ojo». Los «nombres en clase» se usan solo por dentro: nunca se enseñan a los alumnos.

[C] medido. Son muestras pequeñas y escritas por mí: orientan, no garantizan.

| | Buenas paradas por error | Malas paradas | Malas enviadas, a «Échale un ojo» | Malas que pasan |
|---|---|---|---|---|
| Lista con la que lo ajusté (101 buenas, 40 malas) | 2 | 36 | 3 | 1 |
| Lista escrita después (30 buenas, 20 malas) | 1 | 12 | 6 | 2 |

En la segunda lista pasan 2 de 20 sin aviso: «Vives en la calle de la panadería, ¿no?» y «A ver si suspendes». **El filtro no entiende lo que lee**, y la pantalla del profe lo dice al encender el texto.

### Lo parado

- No sale. Quien lo escribe ve la ventana de siempre, con el motivo en sencillo, y puede cambiarlo.
- El profe lo ve en «Leer el chat», con borde de puntos. No entra en «Necesita tu atención», salvo ayuda, amenazas o la pausa.
- 5 en una hora → 15 minutos sin texto propio, aquí y en los mensajes secretos. Las frases siguen. Lo dice con calma: «Un descanso de 15 minutos para escribir. Las frases las tienes ahí.»

### Fallo que ya está publicado

[C] El filtro de hoy **no reconoce como petición de ayuda** «me voy a hacer daño», «me quiero cortar», «me hacen daño en el recreo», «un mayor me dice cosas raras» ni «me escapo de casa». Sí reconoce «quiero hacerme daño», «me quiero morir» o «me pegan en casa». Afecta ya a los mensajes secretos. Recomiendo arreglarlo **sin esperar al clan**, con sus pruebas.

## 9. «Esto no me ha gustado» y pedir ayuda

**Queja.** Mantener pulsado un mensaje, o su botón «···» → «Esto no me ha gustado» → listo. No pide motivo.

- Se va de su pantalla y no ve nada más de esa persona, ni aquí ni en los mensajes secretos, hasta que el profe lo mire. Lee: «Hecho. Ya no lo ves, y tu profe lo va a mirar. No se lo decimos a nadie más.»
- Con **dos quejas de personas distintas**, el mensaje se esconde a toda la clase hasta que el profe decida. Cada persona puede esconder así 3 al día; las siguientes quejas llegan igual al profe. Es para que no se use contra alguien.
- Quien lo escribió no se entera.
- El profe decide: «Quitar el mensaje», «Dejarlo» o «Silenciar a…».
- La consulta que decide cuánto dura ese silencio (`TEACHER_LOOKS`) hoy solo mira quejas de crucigramas y, si no las hay, amistad [C]. Hay que añadirle las de `clan_reports`; si no, entre compañeros que no son amigos el silencio se perdería.

**Ayuda.** El filtro la mira **antes que nada**: antes que el horario, el silencio, el ritmo o «solo frases».

- No sale al chat. A quien escribe se le abre `openCare`, la ventana de hoy. Al profe le llega el aviso, arriba y en naranja.
- Botón **«Quiero hablar con mi profe»**, siempre a la vista, también cerrado y silenciado. Sin escribir nada. Uno pendiente a la vez. «Se lo hemos dicho. Si es urgente, díselo ahora a una persona mayor que tengas cerca.»
- La ventana dice que el profe puede tardar en verlo. Nunca promete que alguien responde ahora.

## 10. Qué ve cada uno

| | Quien lo escribió | La clase | El profe |
|---|---|---|---|
| Parado por el filtro | «No se ha enviado», y por qué | Nada | El texto y el motivo, 60 días |
| Dos quejas | Todo normal | Desaparece | En «Necesita tu atención» |
| El profe lo quita | «Tu profe ha quitado este mensaje. Si no sabes por qué, pregúntaselo.» | Desaparece sin rastro | Tachado, 60 días. «Borrar del todo» lo elimina ya |
| Lo borra quien lo escribió | Desaparece | Desaparece | Lo sigue viendo: «Lo borró Leo» |
| Silenciado | «Tu profe te ha pausado el chat hasta mañana a las 8:00. Puedes leer.» | Nada | «Silenciado hasta…» |
| Solo frases | No le sale el teclado. «Ahora escribes con frases.» | Nada | «Solo frases» |

- **Silenciar**: una hora, hasta mañana (a las 8:00), hasta que yo lo cambie. No puede mandar nada, tampoco emotes ni tarjetas. Lee, y juega igual que siempre.
- Parar los mensajes secretos de un alumno en esa clase vale también para el texto propio del clan. Al revés, solo si el profe marca la casilla.

## 11. El profe, en menos de un minuto

Pestaña **«Clan»** en cada clase. Mete dentro la de «Mensajes» de hoy (pasa a ser el botón «Mensajes secretos»), para no tener seis pestañas.

1. **Cómo está**: abierto o cerrado, hasta cuándo, un botón para cambiarlo, el horario y cómo escriben.
2. **Necesita tu atención**: ayuda → amenazas → quejas. Con el mensaje anterior para entenderlo y los botones ahí mismo. Si no hay nada, «Nada que mirar».
3. **Échale un ojo**: como mucho 5, y «Todo bien» para todos a la vez. No suma en el número ni manda aviso.
4. Abajo: Leer el chat, Quién puede escribir, Mensajes secretos, Escudo, misiones y sede.

**Cuentas** [S]: un día normal, abrir la pestaña y leer «Nada que mirar», unos 5 s. Un día con una queja y dos de «ojo», unos 30 s. Una petición de ayuda lleva lo que lleve: ahí no se trata de ir rápido.

- En «Mis clases», cada clase dice en una línea cómo está el chat, con «Cerrar» o «Abrir ahora» ahí mismo (`profe-clases`).
- En Inicio, el aviso que ya existe: «Hay 2 cosas que mirar en 4.º A.» Sin nombres, por si está la pizarra encendida.
- **El profe puede escribir** a la clase, a cualquier hora y con el chat cerrado. Sale con otro fondo y «Aviso de tu profe». Puede fijar uno hasta mañana. Su texto pasa solo el filtro de enlaces y datos.
- **Si no mira**: el chat no se cierra solo. Con texto propio encendido y 7 días sin entrar, una línea en «Mis clases»: «Hace 7 días que no miras el chat de 4.º B.»

## 12. Casos

| Caso | Qué pasa |
|---|---|
| Alumno en dos clases | Dos clanes, dos chats, cada uno con su horario. Arriba, para elegir. Un silencio en una no toca la otra; la pausa del filtro sí es de la persona |
| Dos profes | Cada clase tiene **un** profe [C]. Otro profe ve solo las suyas. El Panel, incluido `clansOn`, es común |
| Una queja entre quienes comparten dos clases | No ve a esa persona en ninguna. La resuelve el profe de la clase donde pasó |
| Clase archivada | Hoy no se puede archivar [C], solo borrar: el chat se borra con ella. Si algún día se archiva: cerrado, se lee 30 días y caduca |
| La cuenta del profe deja de serlo | La clase deja de verse [C] y el chat también. El reloj no lo abre |
| Entra alguien nuevo | Ve desde que le dan el visto bueno, no lo de antes. Lo anterior se escribió sin saber que estaría |
| Vuelve quien se fue | Igual que alguien nuevo. Sus límites siguen puestos |
| Online apagado en la Zona de adultos | Ni lee ni escribe. «El juego online está apagado para ti. Se cambia en la Zona de adultos.» El profe lo ve en la lista |
| «Solo privadas» | Entra: es su clase |
| En mitad de una partida | Ni ventana ni sonido ni punto encima del tablero. El punto espera a salir. El chat no se abre dentro de una partida |
| En una sala de espera | Puede volver al chat; la tarjeta de su sala sigue viva |
| Modo clase o torneo del aula en marcha con esa clase [S: falta ver al construir cómo se sabe qué clase es; si no, se mira por alumno, que está dentro de la sala] | El chat se pausa solo hasta que acabe, aunque sea su hora: «Estáis en clase con el profe.» El profe puede quitar la pausa con «Abrir ahora» |
| La pizarra | Nunca enseña el chat, nombres ni avisos. En las pantallas de proyectar, los avisos del profe se callan |
| Mismo alumno en dos aparatos | Le sale en los dos |
| Se cierra mientras escribe | No se envía y no pierde lo escrito |
| Cambia el apodo | Sale el nuevo también en lo antiguo |

## 13. Avisos sin agobiar

- Un **punto** en la pestaña del clan. Sin número, sin sonido, sin ventanas, sin avisos al móvil. «No avisarme» por clase.
- Al entrar, una raya: «Nuevo desde tu última visita», y botón para bajar al final.
- «5 en el chat ahora», sin decir quiénes ni «escribiendo…» ni «visto».
- Ni monedas ni misiones por escribir. Ni rachas. Ni cuántos mensajes lleva cada uno, tampoco al profe por alumno.

## 14. Accesibilidad

- Lista de mensajes con `role="log"` y `aria-live="polite"`. Si llegan más de 3 en 5 s, se lee «4 mensajes nuevos» en vez de todos.
- Botón de escuchar en cada mensaje (`core/tts.js`), y cada frase preparada se puede oír antes de enviarla: hay niños de 6 años que aún leen despacio.
- Frases en botones de 48 px con el dibujo del tema. Todo con teclado; el menú «···» hace lo mismo que mantener pulsado.
- Los emotes llevan su nombre en texto. Con movimiento reducido salen quietos.
- Nada se dice solo con el color: lo quitado va tachado y con texto, y lo parado con borde de puntos y texto.
- Si la persona ha subido para leer algo, un mensaje nuevo no la baja.

## 15. Textos que hay que cambiar

**Privacidad** (`views/privacidad.js`)

| Hoy | Propuesta |
|---|---|
| L28 «Sin chat libre» | **«Chat solo con tu clase»**: «Entre jugadores, emojis y frases preparadas. En el clan de la clase se puede chatear si el profe lo enciende: con frases, o con sus palabras si también lo permite.» |
| L88-90 qué ve el profe | Añadir: «**El chat del clan**: todo lo que se escribe, también lo que el juego ha parado, lo que alguien ha marcado y lo que un alumno ha borrado.» |
| L91 «Los compañeros de clase no ven quién más está en ella…» | «Con el clan encendido, los compañeros con el visto bueno ven el **apodo y el avatar** de quien está en él y lo que escribe. Nunca ven los resultados, la nota ni el “nombre en clase” de nadie.» |
| L92 en adelante, qué se guarda | «Los mensajes del clan, **30 días** (60 si el juego los ha parado o alguien los ha marcado). Los alumnos ven los últimos 7.» |
| L99 al salir de la clase | «Deja de ver el chat al momento. Lo que escribió se queda hasta que caduque. Al borrar la cuenta, se borra ya.» |
| L122 «No hay chat libre» | «**En las partidas no se chatea**: emojis y frases ya preparadas.» |
| Nuevo, para niños | «Tu profe lee todo lo que se escribe en el clan. No pongas tu apellido, tu dirección, tu teléfono ni fotos de nadie.» |

**Ayuda** (`views/ayuda.js`)

| Dónde | Qué |
|---|---|
| L206 «Sin chat libre» | Título «En las partidas no hay chat»; añadir que en el clan sí, con la clase |
| L146 | La queja vale también en el clan |
| L314, Panel | Nuevo punto «Clanes de clase» |
| L327 | Que la pausa y «Esto no me ha gustado» son comunes |
| L336, Clásicos | «En la mesa no hay chat: solo emoticonos…» |
| Nueva tarjeta de profe | «El clan»: horario, abrir ahora, texto, silenciar y «el filtro no lo para todo» |

**Otros**

- `adultos/control.js` L117: igual que la L28. `adultos/info.js` L173: añadir el chat del clan con sus 30 y 60 días.
- **Unirse a una clase**: «Tu profe verá lo que escribas en el clan, y tus compañeros verán tu apodo.»
- **Primera vez en el chat**, una pantalla y «Entendido»: «Aquí estáis solo los de tu clase. Tu profe lo lee todo. Escribe como te gustaría que te escribieran. Si algo no te gusta, márcalo.»
- `README.md` L54 y `docs/SPEC.md` L27: «sin chat libre» → «sin chat con desconocidos».
- `docs/CLASES.md` L26: «Un alumno no ve a sus compañeros…» → solo los resultados. También CONTROL, CRUCIGRAMAS §12, API y CLIENT; y un `docs/CLAN.md` nuevo.

**A quien ya está en una clase se le cambia lo prometido**: hasta ahora se le dijo que sus compañeros no lo verían [C]. Por eso no sale en el clan hasta que pasa por la pantalla de primera vez (`welcomed_at`). [S] El colegio debería mirar si tiene que avisar a las familias; no lo he comprobado y no es algo que decida el juego.

## 16. Para encajar con las otras partes

- **Emotes**: aquí solo son `kind:'emote'` y un id. El servidor comprueba que quien lo manda lo tiene. Si se retira un emote, se ve su nombre.
- **Escudo, misiones y sede**: van bajo `clansOn`, pero **no dependen** de que el chat esté abierto ni del visto bueno. Pueden poner mensajes del sistema en el chat («¡Misión cumplida!»), como mucho uno al día y sin nombres. Para eso está `kind:'system'`, con el `user_id` del profe de la clase.
- **Pantalla del alumno**: necesita los estados abierto, cerrado, sin visto bueno, silenciado, solo frases, en pausa por clase y sin online.

## 17. Al construir

Orden: horario y datos → frases y ws → pestaña del profe → tarjetas de partida → texto libre. El texto libre, el último: con lo anterior ya se puede usar.

Pruebas que no pueden faltar: no escribir un segundo después de cerrar; abrir a mano a las 3:00 y en vacaciones; que un alumno sin visto bueno no reciba nada por ninguna vía; que la ayuda llegue cerrado, silenciado y en pausa; que ningún aviso al profe lleve nombre ni texto; que «nombre en clase» no salga nunca hacia un alumno; que salir y volver no quite un silencio; borrar la cuenta; dos quejas; y los listados del filtro como prueba fija.
