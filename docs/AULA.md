# Arreglos para el aula

Contrato de los cuatro arreglos que ha aprobado el dueño. Lo que diga aquí manda sobre SPEC.md; al terminar, SPEC, API,
ARCHITECTURE, CLIENT, DEPLOY, README, la Ayuda y la Privacidad deben contar lo mismo.

## 1. Copia de seguridad en tu ordenador

- **Dónde:** Zona de adultos, apartado propio **«Copia de seguridad»**. Un botón «Descargar copia» y, debajo, cuándo se descargó la última
  (fecha, o «Todavía no has descargado ninguna»).
- **Quién:** solo una cuenta de **profe** con la sesión de adulto abierta, y se vuelve a pedir la contraseña de adultos en ese momento
  (cuenta en los mismos límites que al entrar). Otra cuenta: 403 y el apartado no sale.
- **Qué lleva:** todo lo que haría falta para volver a poner el juego en marcha (la base completa y lo que esté guardado fuera de ella,
  como las fotos de los paquetes, si las hay). **No** lleva la clave de las contraseñas visibles (`clave-contrasenas.key`), ni archivos `.env`,
  ni sesiones abiertas (se vacían en la copia: al restaurar, todos entran de nuevo con su contraseña de siempre).
- **Cómo:** se reutiliza la copia en caliente de `tools/backup-db.mjs` (integridad comprobada, sitio en disco comprobado). El trabajo
  pesado no puede parar el juego: nada que bloquee el bucle de eventos con una base grande. Una copia a la vez; límite de 6 cada hora. El archivo
  temporal se borra siempre (al acabar, si se corta la descarga, si falla y al arrancar si quedó alguno) y nunca queda en una dirección pública ni
  adivinable. Las copias que ya hay en `DATA_DIR/backups` no se tocan.
- **Nombre:** `trivigalaxia-AAAA-MM-DD-HHMM` y la extensión que toque.
- **Restaurar:** `node tools/restore-db.mjs <archivo>`, con el juego parado: comprueba que es una copia de TriviGalaxia entera y no más nueva que el
  programa, guarda antes lo que hay (nunca borra) y la pone en su sitio. Sin restaurar desde la web: subir una base de datos por el navegador
  sería una puerta peligrosa. DEPLOY.md explica cómo hacerlo en Render en pasos sencillos.
- **Textos:** la pantalla avisa de que el archivo lleva los datos de todos los alumnos: guardarlo en un sitio privado, no enviarlo por correo ni
  dejarlo en un ordenador compartido.

## 2. Que un niño no deje fuera al profe

Hoy 10 contraseñas de adultos equivocadas desde una conexión (todo el colegio comparte una), o 30 en total, dejan fuera a todos.

- **Cuentas de profe:** sus intentos no dependen de los fallos de los demás. Ni el límite por conexión ni el total les afectan, y sus fallos
  no suman en ellos. Solo cuenta el límite de su propia cuenta (5 seguidas, espera de 15 minutos que se dobla), que no cambia.
- **Las demás cuentas y el registro de profe:** siguen con los tres límites de ahora. Si toca esperar por culpa de la conexión o del total, el mensaje
  dice que con una cuenta de profe se puede entrar sin esperar.
- Una cuenta que deja de ser de profe pierde la ventaja en ese momento; hacerse profe exige la contraseña de adultos, así que ningún niño puede
  conseguirla. No puede abrir un camino para probar contraseñas más deprisa que hoy en las cuentas normales.
- Vale para todas las comprobaciones de la contraseña de adultos (entrar, cambiarla, borrar la cuenta, copia de seguridad…).

## 3. Tope en Contrarreloj

- La partida dura **como mucho 3 minutos** desde que arranca el reloj (`SOLO_MODES.timeattack.maxSeconds = 180`), con comodines incluidos. Los
  60 segundos iniciales, +2 s por acierto y −3 s por fallo no cambian.
- El reloj nunca enseña más tiempo del que queda de verdad hasta el tope. Cuando un acierto ya no puede sumar los 2 segundos enteros, se
  enseña lo que suma de verdad, y al llegar al tope el juego lo dice una sola vez, corto y en positivo: «¡Tiempo máximo! Ya no se suman segundos».
- «Congelar» también queda dentro del tope: si ya no puede dar nada, no se gasta y se explica por qué.
- Partida a medias al actualizar: se le aplica el tope sin cortarla de golpe (como mínimo le queda lo que marcaba su reloj, hasta 60 s más).
- Los récords, premios y logros ya conseguidos no se tocan. Los logros de Contrarreloj tienen que seguir siendo alcanzables.
- Preparar partida, Ayuda y resultados lo cuentan («como mucho, 3 minutos»).

## 4. Las clases no se cortan al actualizar

Hoy, al publicar una mejora, el servidor se apaga (SIGTERM) y se cierran todas las salas. Las salas viven en memoria (`server/realtime/lib/hub.js`).

- **Al apagarse ordenadamente:** cada sala viva (clase, privada y batalla rápida; en espera, en juego, en pausa o terminada hace poco) se guarda
  en la base, en una tabla nueva (migración **480**), con todo lo necesario para seguir: configuración, preguntas elegidas enteras (el contenido puede
  cambiar con la mejora), opciones ya barajadas, marcadores, respuestas dadas, expulsados, entrada cerrada, mando de la sala, tiempo que
  quedaba. A los conectados se les dice que es una actualización y no se les saca de la sala.
- **Al arrancar:** antes de aceptar conexiones se recuperan, con el mismo código, los mismos asientos e identidades (cuentas e invitados), y se borra
  lo guardado en la misma transacción: una sala nunca se recupera dos veces ni da premios, trofeos, informe o historial dos veces.
- **Clase:** vuelve **en pausa**. Al profe le sale en la pizarra que el juego se ha actualizado, cuántos alumnos han vuelto, y un botón para seguir. Nada
  avanza sin él. Si había una pregunta abierta, las respuestas ya dadas valen y el resto tiene al menos 10 segundos al seguir.
- **Privada y batalla rápida:** siguen solas cuando han vuelto todos los que estaban o a los 30 segundos, con al menos 10 segundos si había una pregunta
  abierta. Quien no vuelva sigue las reglas de siempre (y nadie pierde trofeos por haberse caído a causa de la actualización).
- **Tiempo para volver tras un arranque:** 3 minutos para los alumnos y el profe de una clase. Las pestañas se reconectan solas, sin recargar.
- **La cola** de Batalla rápida: quien estaba buscando vuelve a la cola solo al reconectar.
- **Si algo falla:** una sala que no se puede recuperar, o guardada hace más de 15 minutos, termina como hoy (una clase con algo jugado guarda su
  informe y sus premios) y se borra; nunca impide arrancar. Un corte brusco (sin apagado ordenado) sigue perdiendo las salas: no es objetivo.
- **Las mesas de Clásicos** (docs/CLASICOS.md §15) siguen esta misma regla, con su tabla (`classic_saved_tables`, migración 565): vuelven con las mismas cartas, el mismo turno y la misma operación, en pausa
  hasta que están todos o pasan 30 segundos.
- **Privacidad:** lo guardado (nombres de invitados incluidos) solo existe mientras el servidor está apagado. No va en la copia de seguridad que se
  descarga, y al restaurar una copia no se recupera ninguna sala.
- **Versiones:** lo guardado lleva número de versión. Una pestaña abierta con el juego anterior tiene que poder seguir en su sala mientras el
  protocolo no cambie. Al salir de la sala hacia una pantalla que no había abierto, esa pestaña ve «Hay una versión nueva del
  juego» con el botón «Recargar», y al pulsarlo aparece en esa pantalla con el juego nuevo (`shared/version.js`,
  docs/CLIENT.md §4.10 quater). Al recuperar una sala, el nivel de cada jugador con cuenta se vuelve a calcular con su experiencia
  (`applyChanges` en `server/realtime/lib/restart.js`): si la actualización cambia la curva de niveles, la insignia de rango sale ya
  con el nivel nuevo (`tests/integration/niveles-reinicio.test.js`).

## 5. Un torneo con la clase

El contrato es docs/TORNEO.md (§15, en el aula; §9, caídas y reinicios). Lo que conviene saber:

- **Se crea** en «Modo clase», pestaña «Torneo». Con «Tenemos hasta las…» el juego elige las rondas que caben. En Normal, unos 19 minutos con 25 alumnos; en Corto, unos 10. Son minutos **calculados con personas inventadas**, no medidos con niños.
- **La pizarra es la conexión del profe.** Si se cae, el torneo sigue solo; se para únicamente en la espera y en la ceremonia, y a los 3 minutos sin nadie la ceremonia también termina.
- **Una tableta que se apaga**: en 10 segundos se la da por ausente y su rival sigue. Con cuenta, basta entrar en otra. Sin cuenta, el código y **el mismo nombre**.
- **Quien llega tarde** entra en la ronda siguiente. Si las copas ya han empezado, juega por el cielo de la clase.
- **La barra de abajo** (se esconde sola): pausa (`Espacio`), siguiente (`→`), silencio (`S`), leer otra vez (`L`), una ronda menos, ir ya a la Gran Final, cerrar la entrada, quiénes están y acabar. Si el torneo lleva la Copa Galaxia, también quitarla o ponerla.
  Si alguien puede necesitar ayuda sale un punto con un número; el nombre, solo al abrirlo.
- **Suena el timbre**: «Ir ya a la Gran Final» (unos 4 minutos) o «Acabar ya» (1 minuto). Siempre hay cielo y se cobra lo jugado.
- **La Copa Galaxia** es una final por equipos, después de la Gran Final. Se pone al crear el torneo, con su interruptor; de salida está apagada, y hacen falta ocho personas. Quien ha ganado cada copa lleva un equipo, y el resto de la clase se reparte. En cada pregunta hay dos luces: una si acierta quien lleva el equipo y otra si acierta al menos la mitad del equipo. La última vale doble. El juego hace los equipos para que estén igualados.
  Alarga el torneo unos 3 minutos (unos 4 en Fácil y con calma). Se quita y se pone en la barra. Con hora de acabar, es lo primero que se cae si no da tiempo; la barra lo dice.
- **El informe** va por orden alfabético, con aciertos y luces, sin puestos. Si alguien pregunta qué copa es mejor: ninguna, el nombre se sortea.
- **Al actualizar el juego** a mitad, el torneo vuelve en pausa, con «Han vuelto 18 de 25» y «Seguir», igual que una clase (§4).
