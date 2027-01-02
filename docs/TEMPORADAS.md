# Temporadas

Contrato de las temporadas. Lo decidido por el dueño (un maestro de primaria) está en §1; lo demás lo irá fijando el diseño.

> El contenido del Planeta Fiesta está cerrado (§2). El sistema de temporadas se construye en la rama `carnaval`, sobre el
> Camino de niveles (`docs/NIVELES.md`) y con la Escalera estelar ya publicada. No se publica hasta que el dueño lo diga.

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
- **Alta**: `content/packs.manifest.json` (orden 37, `"unlock": { "type": "season", "value": "carnaval" }`), arte del planeta y de su jefe
  («Guardián de Fiesta») en `public/js/art/planeta-fiesta.js`, que llama `planets.js`; frases del jefe en `partida/jefe-frases.js` e idea para casa
  en `shared/home-ideas.js`. La Campaña (10 niveles, el 10 es el jefe) sale sola de las preguntas. Con él son 37 planetas, 370 niveles y 1.110 estrellas.
- **Escondido hasta su temporada.** Un planeta con `unlock.type: 'season'` se carga y se comprueba al arrancar, pero `server/services/packs.js` no lo sirve:
  no sale en `/api/packs`, tienda, oferta, cofres, Campaña, salas, clase, deberes, Panel del profe ni en los totales, tampoco para la cuenta de profe;
  comprarlo, regalarlo o jugarlo da 404. Sus dibujos y sonidos sí están en el servidor, con nombres que no dicen nada.
  - **Para abrirlo**: `services.packs.openSeasons(['carnaval'])`. Recibe TODAS las temporadas abiertas o ya pasadas (si se quita una de la lista, su planeta
    se vuelve a esconder, aunque quien lo ganó lo recupera al volver). Lo tiene que llamar el calendario al arrancar y al cambiar de día. Devuelve si algo ha cambiado,
    para avisar a los clientes. No se guarda en la base: manda el calendario.
  - **Abrir no lo regala**: queda «De temporada», sin precio y sin botón de comprar. Lo da `services.rewards.grant(userId, { packs: ['fiesta'] })`, que es
    lo que hará el escalón 10. La muestra para probarlo y su vuelta a la tienda por monedas son del sistema de §3.
  - **El día que se abra** cambian a 37 el rótulo de la portada (`public/js/views/portada.js`) y las menciones a «36 planetas» de README, `docs/API.md`, `docs/CONTROL.md` y `docs/IMAGENES.md`.
    `tests/unit/recuentos.test.js` comprueba que la portada diga los que se ven.
- **Revisión**: cuatro revisiones (una por dificultad) cambiaron 37 preguntas y el cierre sustituyó otras 20 que repetían una
  idea de este planeta o de otro (más una de contar a la que se le cambió el dibujo). Lo que se repite a propósito: una pareja
  de las de unir puede coincidir con una pregunta de texto, y de una misma fiesta se pregunta más de una cosa.
- **Al unirlo con los 36 planetas** (enero de 2027): comparadas las 600 con las 33.019 de los demás (`tools/similar-questions.mjs`, una búsqueda de parecidas y una lectura
  de todas las festivas) y cambiadas 66 que repetían la idea de otra, con el mismo id, dificultad y tipo. Otras dos se retocaron sin cambiar de idea.
- **Comprobado**: `node tools/validate-packs.mjs` (0 errores y 0 avisos en `fiesta`), `tools/sounds/comprobar.py fiesta` (12 bien) y
  la batería de tests. Jugado en el navegador: partidas rápidas en las cuatro dificultades, niveles de Campaña y el jefe.
- **Segundo repaso** (independiente): las 20 preguntas del cierre resueltas a ciegas (20 de 20) y los datos dudosos
  contrastados; 9 preguntas retocadas (entre ellas, fuera la cita de la letra de «Uno de enero…», que tiene autor). Jugadas
  58 partidas y 584 preguntas más, también a 390×844 y 820×1180: ningún atasco (el del cierre era del guion de prueba, que
  confundía la opción «El día siguiente» con el botón). Pendiente: confirmar la grafía «Nouruz» en fundeu.es; `fiesta-4-036`
  (Carnaval de Negros y Blancos) se mantiene con explicación nueva y tiene recambio anotado en
  `pruebas/repaso-datos/NOTAS.txt`.
- **Sin hacer**: nadie ha **oído** los sonidos (los comprueba un programa) ni ha jugado en un móvil de verdad; conviene que una persona
  escuche los 20 antes de la temporada.

## 3. Encargo del sistema (fijado antes del diseño)

1. **Calendario.** Las temporadas son datos (`shared/seasons.js` o equivalente): id, nombre, tema, planeta, primer y último día
   (días de juego de Europe/Madrid), premios. **Carnaval: del lunes 25 de enero al domingo 28 de febrero de 2027** (5 semanas; el
   martes de Carnaval es el 9 de febrero). Solo se declaran temporadas terminadas; las que falten (Primavera, Fin de curso,
   Halloween, Navidad) se añadirán con una entrada de datos, un planeta y sus premios, sin tocar el motor. Entre temporadas no hay
   huecos raros: se ve la siguiente si está declarada («Empieza en 12 días») o nada.
2. **Puntos.** Se ganan con cualquier partida que ya dé experiencia (solo, online, clase, deberes, Escalera, Campaña, Repaso) y con
   las misiones del día. Los concede el servidor, una sola vez por partida. Cuenta el esfuerzo, no solo el acierto. Tope diario
   suave para que nadie termine en dos tardes ni haga falta jugar a diario.
3. **Camino de 20 escalones.** Alcanzable con unos 15 minutos, tres o cuatro días por semana, en las 5 semanas: se comprueba
   con una simulación (también para quien juega poco y para quien falta una semana). El planeta, en el escalón 10. Los premios
   exclusivos (avatar, marco, título, tema de fondo) repartidos, y monedas, gemas, comodines y cofres entre medias. Los premios
   se cobran solos al llegar, como en el Camino de niveles, y se ven todos de antemano.
4. **Probar el planeta.** Mientras dura la temporada cualquiera juega una muestra del planeta aunque no lo tenga (el diseño decide
   cómo, sin que nadie lo confunda con tenerlo). Quien lo gana lo conserva para siempre, con su progreso. Después de la temporada,
   vuelve a la tienda por monedas en una fecha declarada en los datos.
5. **Final.** Al acabar: resumen de lo conseguido una vez, insignia de recuerdo en el perfil para quien participó (con tres
   aspectos según hasta dónde llegó, sin que ninguno sea un reproche). Los puntos no se convierten ni se pierden premios ganados.
   Una partida empezada antes de medianoche del último día y acabada después cuenta (el diseño fija el margen).
6. **Meta de clase.** Por cada clase de «Mis clases»: aciertos sumados entre todos durante la temporada, con una meta proporcional
   al número de alumnos, premio igual para todos al llegar y aviso en Inicio, en «Mis clases» y en la pizarra. Ni el alumno ni la
   pizarra ven quién aporta más o menos. El profe sí puede ver, en su lista de siempre, por qué escalón va cada alumno, para animar
   a quien se haya quedado atrás. Hay que cerrar los casos raros: alumno en dos clases, que entra o sale a mitad, clase de uno.
7. **Panel del profe.** Interruptor «Temporadas» para todo el juego (como los demás): apagado, no se ve ni se gana nada y al
   encenderlo sigue todo donde estaba. El planeta se apaga aparte, como los otros. Si el planeta está apagado, su escalón se
   concede igual y aparece cuando el profe lo encienda.
8. **Pantallas.** Una pantalla de temporada con aspecto propio (Carnaval: confeti, farolillos, máscaras), entrada en Inicio con la
   cuenta atrás, avance al acabar cada partida sin alargar la pantalla de resultados, insignia en el perfil. Legible para un niño de
   6 años, en móvil, tableta y ordenador, con «menos movimiento» respetado.
9. **No se hace.** Nada de dinero ni pase de pago. Ninguna clasificación de temporada. Nada que meta prisa de mala manera (ni «¡última
   oportunidad!» ni avisos de pérdida). No se reinicia ni se quita nada.
10. **Actualización.** Se publica antes de que empiece la temporada: hasta el 25 de enero solo se ve «Empieza en N días». El planeta
    no se compra ni se regala antes. Las cuentas que ya existen no pierden ni ganan nada al actualizar. Volver a la versión publicada
    no debe romper nada.

## 4. Diseño (lo rellena el diseño y se mantiene al día)

> Punto de partida (2-ene-2027): Fiesta está unido a la versión 28 en la rama `carnaval`, escondido con `openSeasons` (§2). Los dos tests que fallaban por su precio ya no dependen
> de él: no se vende. Falta todo el sistema de §3.
