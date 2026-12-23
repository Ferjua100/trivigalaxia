# Temporadas

Contrato de las temporadas. Lo decidido por el dueño (un maestro de primaria) está en §1; lo demás lo irá fijando el diseño.

> **Aviso.** Esta rama solo prepara el contenido del primer planeta de temporada. El sistema de temporadas (puntos, camino,
> fechas, meta de clase y el desbloqueo «por temporada») se construye después, sobre el Camino de niveles
> (`docs/NIVELES.md`). Hasta entonces el planeta **no se publica**: su `unlock` del manifiesto es provisional.

## 1. Decidido por el dueño

- **Qué es una temporada.** Unas 5 o 6 semanas con un tema. Se ganan puntos de temporada jugando a cualquier cosa (también en
  clase y con los deberes); las misiones del día dan un extra. Hay un camino de temporada de unos 20 escalones con premios que
  solo existen en esa temporada (avatar, marco, título, tema de fondo), una cuenta atrás, y al terminar cada alumno conserva lo
  conseguido y recibe una insignia de recuerdo en el perfil.
- **Planeta temático.** Cada temporada tiene un planeta propio, **completo como los demás** (400 preguntas en las cuatro
  dificultades, con imágenes y sonidos donde encajen, y su Campaña con 10 niveles y jefe). Se gana a mitad del camino (hacia el
  escalón 10) y **se queda para siempre**. Durante la temporada cualquiera lo puede probar aunque no lo tenga. Quien se lo
  pierda podrá conseguirlo meses después en la tienda, por monedas. El profe lo usa en el modo clase y en los deberes desde
  el primer día y lo puede apagar en el Panel del profe.
- **Temas.** Invierno = **Navidad**. Otoño = **Halloween**. Además: Carnaval (Planeta Fiesta), Primavera y Día del Libro
  (Planeta Cuentos), Fin de curso (Planeta Viajes) y Vuelta al cole.
- **Primera temporada: Carnaval**, a la vuelta de las vacaciones de Navidad (finales de enero de 2027; el martes de Carnaval
  es el 9 de febrero de 2027). Navidad y Halloween quedan para sus fechas (diciembre y octubre).
- **Fechas por calendario.** Cada temporada empieza y acaba sola. En el Panel del profe se pueden apagar las temporadas.
- **Meta de clase desde la primera temporada.** Cada clase de «Mis clases» tiene su meta («entre todos, 1.000 aciertos esta
  temporada») con premio para todos. Cuenta el esfuerzo de todos; no se ve quién aporta más ni menos.
- **Para niños.** Alcanzable con unos 15 minutos, tres o cuatro días por semana. Sin dinero ni pases de pago. En vacaciones la
  temporada dura más o cuenta el doble. Los premios vuelven (un año después o en la tienda).
- **Lo que no se hace.** No se reinician niveles ni monedas. No hay clasificación de temporada entre los alumnos de una clase.

## 2. Planeta Fiesta (temporada de Carnaval)

- `id: fiesta`, «Planeta Fiesta», asignatura «Fiestas y tradiciones». Carnaval, disfraces y máscaras; fiestas populares de
  España (Fallas, San Fermín sin toros, Feria de Abril, La Tomatina, castells, hogueras de San Juan, romerías, gigantes y
  cabezudos, moros y cristianos, fiestas de cada comunidad); fiestas del mundo (Año Nuevo chino, Holi, Diwali, Día de Muertos
  solo como fiesta de colores y flores, Carnaval de Río y de Venecia, Hanami, San Patricio, Acción de Gracias…); música,
  bailes, instrumentos y trajes típicos; comidas de fiesta; cumpleaños, juegos y tradiciones de celebración (piñatas, fuegos
  artificiales, farolillos, cabalgatas); calendario y origen de las fiestas.
- Navidad y Halloween tienen su propio planeta: aquí, como mucho, alguna mención suelta. No se repite lo que ya preguntan
  Curiosix, Armonía, Atlas, Iberia, Sabor ni Mito.
- Tono: alegre y respetuoso. Las fiestas religiosas (Semana Santa, Ramadán, Janucá, Diwali) se cuentan como tradiciones, sin
  juzgar ni comparar. Nada de alcohol, de maltrato animal (ni corridas ni encierros como espectáculo), ni de miedo.
- Datos que caducan o que cambian de un año a otro (fechas móviles, récords de asistencia): se preguntan de forma que no
  caduquen («en primavera», «en febrero o marzo»).

**Cómo ha quedado** (contenido cerrado; falta el sistema de temporadas de §3):

- **600 preguntas**: 400 de texto (100 por dificultad, 18-20 de verdadero o falso en cada una), 100 con imagen (40 / 30 / 20 / 10;
  con `oi`, 17 / 12 / 6 / 2), 80 de unir, ordenar y escribir (20 por dificultad: 10 de unir y 10 entre ordenar y escribir; en total
  40 de unir, 19 de ordenar y 21 de escribir) y 20 con sonido (7 / 6 / 4 / 3; 12 sonidos propios en `tools/sounds/recetas/fiesta.json`
  y 8 de la biblioteca). Ids seguidos: 001-100, 101…, 201-220 y 301… en cada dificultad.
- **Alta**: `content/packs.manifest.json` (orden 24, 900 monedas, **provisional** hasta que exista el desbloqueo por temporada), arte
  del planeta y de su jefe («Guardián de Fiesta») en `public/js/art/planets.js`. La Campaña (10 niveles, el 10 es el jefe) sale sola
  de las preguntas. Con él son 24 planetas, 240 niveles, 720 estrellas y 14.292 preguntas.
- **Revisión**: cuatro revisiones (una por dificultad) cambiaron 37 preguntas y el cierre sustituyó otras 20 que repetían una
  idea de este planeta o de otro (más una de contar a la que se le cambió el dibujo). Lo que se repite a propósito: una pareja
  de las de unir puede coincidir con una pregunta de texto, y de una misma fiesta se pregunta más de una cosa.
- **Comprobado**: `node tools/validate-packs.mjs` (0 errores y 0 avisos en `fiesta`), `tools/sounds/comprobar.py fiesta` (12 bien) y
  la batería de tests. Jugado en el navegador: partidas rápidas en las cuatro dificultades, niveles de Campaña y el jefe.
- **Segundo repaso** (independiente): las 20 preguntas del cierre resueltas a ciegas (20 de 20) y los datos dudosos
  contrastados; 9 preguntas retocadas (entre ellas, fuera la cita de la letra de «Uno de enero…», que tiene autor). Jugadas
  58 partidas y 584 preguntas más, también a 390×844 y 820×1180: ningún atasco (el del cierre era del guion de prueba, que
  confundía la opción «El día siguiente» con el botón). Pendiente: confirmar la grafía «Nouruz» en fundeu.es; `fiesta-4-036`
  (Carnaval de Negros y Blancos) se mantiene con explicación nueva y tiene recambio anotado en
  `pruebas/repaso-datos/NOTAS.txt`; `fiesta-3-218` lee «(en de mayo)» en el lector de pantalla.
- **Sin hacer**: nadie ha **oído** los sonidos (los comprueba un programa) ni ha jugado en un móvil de verdad; conviene que una persona
  escuche los 20 antes de la temporada. El rótulo «23 planetas» de la portada (`public/js/views/portada.js`) y las menciones a
  «23 planetas» de `docs/API.md`, `docs/CLASES.md`, `docs/CONTROL.md` y `docs/IMAGENES.md` §7 se cambian al publicar.

## 3. Diseño del sistema (pendiente)
