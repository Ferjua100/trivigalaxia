# Crucigramas y elección de juego

Contrato. §1-§5 es el encargo; el diseño rellena §6 en adelante y lo mantiene al día.

## 1. Lo que ha pedido el dueño (un maestro de primaria)

- Tras iniciar sesión se elige juego: **Trivial** (todo lo que hay hoy) o **Crucigramas** (y más adelante otros). Cada uno abre un
  menú completamente distinto, pero comparten cuenta, logros, recompensas y **amigos**.
- Crucigramas «mucho más elaborados»: **varios mapas, por niveles, con temáticas específicas que no tengan que ver con las preguntas
  que ya hay**; muchos crucigramas; **uno diario**; **online**; **enviar un crucigrama a un amigo**.
- Pidió que fuera «como CodyCross». Se hace un juego de ese género con identidad propia: ver §2.

## 2. Identidad propia (límite)

- Lo que se usa es un pasatiempo clásico, el **acróstico**: todas las palabras van en horizontal, una por pista, y una columna marcada
  forma la **palabra secreta** del tema. También son del género los mapas por temas, las ayudas para destapar letras y el diario.
- No se copia de ningún juego existente: ni nombre, ni personaje, ni nombres o dibujos de sus mundos, ni pistas, ni pantallas, colores,
  música o iconos. El guía es **Lumi**, el estilo es el de TriviGalaxia y los mapas son los de §3.

## 3. Los doce mapas

| # | id | Mapa | De qué van las palabras |
|---|---|---|---|
| 1 | `barrio` | El barrio | calles, tiendas, vecinos, plaza, oficios de cada día |
| 2 | `campamento` | El campamento | tiendas de campaña, fogata, excursiones, orientación, noche al aire libre |
| 3 | `atracciones` | El parque de atracciones | montaña rusa, taquilla, algodón de azúcar, espejos, colas y vértigo |
| 4 | `pirata` | La isla pirata | tesoro, mapa, tripulación, brújula, loro, tormentas |
| 5 | `abuela` | La casa de la abuela | objetos antiguos, costura, recetas, álbumes, muebles, costumbres |
| 6 | `hotel` | El Gran Hotel | recepción, maletas, ascensor, pasillos, botones, desayuno, viajeros |
| 7 | `teatro` | El teatro | telón, ensayo, focos, vestuario, taquilla, público, títeres, magia |
| 8 | `detectives` | La agencia de detectives | pistas, huellas, lupa, disfraces, mensajes en clave, sospechosos |
| 9 | `puerto` | El puerto | faro, redes, grúas, lonja, amarres, gaviotas, marineros |
| 10 | `jardin` | El jardín secreto | verja, semillas, estanque, herramientas, bichos, laberinto |
| 11 | `jugueteria` | La juguetería | peonzas, trenes, peluches, juegos de mesa, cuerda, muñecas, construcciones |
| 12 | `robots` | La ciudad de los robots | tornillos, engranajes, antenas, pilas, trabajos de robots, inventos imaginados |

- **20 crucigramas por mapa (240)**, en cuatro zonas de 5, de menos a más. Más **un crucigrama diario durante al menos un año**, igual
  para todos, y una reserva para jugar online.
- Las pistas son nuevas. No se reutiliza ni se parafrasea ninguna pregunta de `content/`.

## 4. Formato del banco de palabras (cerrado: lo usan a la vez quien escribe y quien programa)

Un archivo por mapa, `content/crosswords/<id>.json`:

```json
{ "id": "pirata", "words": [
  { "w": "BRÚJULA", "z": 2, "e": "Su aguja siempre señala el norte", "h": "Sin ella, en alta mar el capitán no sabría hacia dónde navega", "x": "Se inventó en China.", "img": "dibujo:brujula" }
], "secrets": [
  { "w": "TESORO", "z": 1, "t": "¡El cofre estaba lleno de monedas!" }
] }
```

- `w`: la respuesta, **una sola palabra** (sin espacios ni guiones), 3 a 10 letras, en mayúsculas y con sus tildes. En el tablero se
  juega sin tildes ni diéresis; la **Ñ es letra propia**. Al resolverla se enseña con tilde.
- `z`: a partir de qué edad se conoce la palabra. 1 = 1.º-2.º, 2 = 3.º-4.º, 3 = 5.º-6.º.
- `e`: pista **fácil** (1.º a 3.º): directa, corta (≤ 60 letras). `h`: pista **de reto** (4.º a 6.º): más ingeniosa o indirecta (≤ 80).
  Las dos tienen que llevar a esa palabra **y no a otra con el mismo número de letras**. Ninguna contiene la palabra ni su familia.
- `x` (opcional): curiosidad de una frase que sale al acertar. `img` (opcional): dibujo del catálogo (`tools/images/CATALOGO.md`) como
  pista para los pequeños; solo si se reconoce sin dudas.
- `secrets`: palabras secretas del tema, 4 a 9 letras, con `t`, la frase de Lumi al descubrirla. No están en `words`.
- Por mapa: **220 palabras** (unas 80 / 80 / 60 por `z`) y **30 secretas**. Variedad de letras: la palabra secreta necesita filas que
  contengan cualquier letra, así que al menos 6 palabras con cada una de B, D, F, G, H, J, M, P, T, V, Z y 3 con Ñ, Q, X, Y (K y W si salen solas).
- Español de España, para niños: sin marcas, personas reales, violencia, alcohol, tabaco ni miedo. Sin datos que caduquen.

## 5. Decisiones del encargo

1. **Cómo se juega.** Tablero de filas, una pista por fila, columna secreta iluminada. Se elige fila, se escribe con teclado en
   pantalla o físico y la palabra se comprueba al completarla. Sin reloj ni vidas: equivocarse no castiga, solo borra las letras malas.
   Las letras de la palabra secreta se van llenando solas al acertar filas, y se puede adivinar antes por un premio.
2. **Ayudas** (con las monedas de siempre y algunas gratis): destapar una letra, destapar la columna secreta de una fila, quitar letras
   que no están. Nunca hace falta pagar para terminar un crucigrama: hay siempre una salida gratis.
3. **Estrellas** (1 a 3) por usar pocas ayudas, no por ir rápido. Las zonas y los mapas se abren jugando, sin comprar nada.
4. **Edad.** Un niño de 1.º y otro de 6.º tienen los dos su sitio en el mismo mapa: el curso decide la pista (fácil o de reto) y se puede
   cambiar en Ajustes. Lectura en voz alta de la pista como en el Trivial.
5. **Compartido con el Trivial:** cuenta, monedas, gemas, experiencia, nivel y rango, racha diaria, logros (con algunos nuevos de
   crucigramas), misiones, cofres, avatares, tienda, amigos. Las recompensas las paga el servidor una sola vez y a un ritmo parecido
   al del Trivial por minuto jugado.
6. **Diario.** El mismo para todos, cambia con el día de juego (Europe/Madrid), con su racha y un calendario del mes para ver los hechos.
   Los atrasados se pueden jugar sin racha.
7. **Online.** «Carrera» (2 a 6 jugadores, el mismo crucigrama) y «A dúo» (dos amigos rellenan el mismo tablero a la vez), en salas con
   código; y buscar rival para una carrera de dos. Sin bots ni chat libre. Se respetan los permisos de juego online de cada
   alumno, los cortes por actualización (docs/AULA.md) y los interruptores del profe.
8. **Enviar a un amigo.** Desde cualquier crucigrama terminado o el diario: «Enviar a…» a un amigo de la lista. Juega el mismo cuando
   quiera; al acabar, los dos ven el resultado del otro y pueden responder con un gesto predefinido. Sin texto libre. Con tope de
   envíos al día y caducidad.
9. **La solución no viaja al navegador** hasta que se acierta la palabra o se destapa la letra.
10. **Elección de juego.** Al entrar, «¿A qué jugamos hoy?» con una tarjeta por juego y lo pendiente de cada uno. Se puede cambiar de juego
    en cualquier momento desde el menú. Las invitaciones, códigos de sala o clase y enlaces directos no pasan por ella. Nada de lo
    que hay hoy en el Trivial cambia de sitio ni necesita más toques que ahora, salvo esa pantalla. Queda preparado para más juegos.
11. **Panel del profe.** Interruptor «Crucigramas» para todo el juego y otro para su online, como los que ya hay. Usar los crucigramas en el modo
    clase o en los deberes queda para después: no se promete en pantalla.
12. **Aspecto.** Cada mapa tiene su propia ilustración, paleta y ambiente, y el camino de niveles se recorre dentro de ella. Tiene que verse a la
    altura del resto del juego en móvil (390×844), tableta y ordenador (1366×768), con «menos movimiento», letra grande y alto contraste.

## 6. Diseño
