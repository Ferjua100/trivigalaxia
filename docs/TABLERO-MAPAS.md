# El Gran Viaje: varios mapas (decisión del dueño)

El dueño eligió el estilo «mapa estelar ilustrado» para el tablero y después pidió: **«puede haber varios mapas y que se sortee
entre ellos o los jugadores voten mapa»**.

- El modo tiene **varios mapas**. Cada mapa es un tablero distinto: su forma (por dónde se va, dónde están los atajos), su
  dibujo y su ambiente. Las reglas son las mismas en todos (docs/TABLERO.md §2).
- Al crear la sala se elige cómo sale el mapa: **sorteo**, **votación** de los jugadores o un mapa concreto. En clase lo decide
  el profe (o deja votar a la clase). La votación dura unos segundos, cada jugador toca un mapa y los empates se sortean.
- Para empezar, **tres mapas**, que salen de las tres direcciones de arte que ya se dibujaron: el mapa estelar (el elegido, el
  principal), el sistema solar con profundidad y el juguete de lujo. El código de las tres direcciones está guardado en
  /tmp/claude-0/s/056496056383/scratchpad/tablero/direcciones-guardadas/ por si el arte final las borra del proyecto.
- Consecuencia para el código: el arte y el motor tratan el mapa como **datos** (casillas con su posición, tipo y planeta;
  enlaces entre casillas; atajos; puerta a la Gran Estrella) más un **aspecto** (cómo se dibuja). Fichas, dado, emblemas,
  pasaporte y ceremonias son comunes a todos los mapas.
- Más adelante puede haber mapas de temporada (por ejemplo uno de Carnaval), que se ganan o salen solo esas semanas.
