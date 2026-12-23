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

(Se hace después, sobre el motor online con los formatos nuevos.)
