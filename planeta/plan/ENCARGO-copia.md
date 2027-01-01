# El planeta del clan (26-dic-2026)

## Lo que ha pedido el dueño (un maestro), con sus palabras
Vio la primera lámina de la sede (una islita verde con 10 niveles) y dijo: **«pero que el planeta se vea mejor y se pueda ir ampliando mucho, consiguiendo decoraciones y sea chulísimo»**.
Preguntado después, decidió:
- **Quién decora:** «Rincón propio y zona común»: cada alumno tiene su casita con jardín y la decora con lo que consigue; las zonas comunes las decora cada día una persona distinta de la clase, por turnos. El profe puede mover o quitar cualquier cosa. Todas las decoraciones están ya hechas: nadie sube ni escribe nada.
- **Dibujos:** con Higgsfield, hasta 20 créditos. Gastados 16,5. **Solo los pide la sesión principal**: si falta algo, apúntalo; no uses Higgsfield.
- De antes (S/clan/ENCARGO.md): el clan es la clase; estilo de los emotes aprobado; chat con horario del profe; escudo y nombre, misiones de clan y nivel de la sede. Este planeta SUSTITUYE a la sede de 10 niveles de S/clan/plan/CLAN.md §3; lo demás del clan sigue (S/clan/proyecto/docs/CLAN.md cuando exista; lo está cerrando otro agente).
Nada está construido: ahora se diseña y se hace una muestra que el dueño pueda girar con el dedo. Construirlo y publicarlo necesita su permiso.

## La idea (punto de partida; mejórala)
**Cada clase tiene un planeta vivo.** Cada partida que termina cualquiera, de cualquier juego, da energía a su **corazón** (está dibujado en el centro). Cuando se llena, el planeta crece: se abre una zona, mejora un edificio o aparece algo en el cielo. Es redondo de verdad: se gira con el dedo, se ve de cerca (una zona) o entero desde el espacio, y crece a la vista: empieza siendo una bolita con una cápsula.
**15 zonas × 3 etapas = 45 pasos**, y varios más en el cielo (isla flotante, estación, anillo, ballena espacial, cometa…). Después no se acaba: decoraciones, temporadas.

| id | Zona | Edificio y sus tres etapas | Juego al que lleva (si lleva a alguno) |
|---|---|---|---|
| pradera | La pradera | cápsula y tienda → base → torre de control | |
| bosque | El bosque encantado | la casa del árbol | |
| playa | La playa | cabaña → faro → gran faro | |
| nieve | La montaña nevada | iglú → observatorio → gran observatorio | Trivial |
| otono | Las colinas de los libros | puesto de libros → biblioteca → torre de libros | Crucigramas |
| jardin | El jardín real | carpa → fuerte → castillo de piezas de ajedrez | Clásicos |
| desierto | El desierto | cohetito → lanzadera → puerto espacial | Online, El Gran Viaje |
| feria | La feria | tiovivo → noria → gran noria | |
| volcan | El volcán | huevo de dragón → cría → dragón | |
| cristal | Las cuevas de cristal | gruta → arco → palacio | |
| jungla | La selva | ruinas → templo → templo dorado | |
| nubes | Las nubes | casita → casa del arcoíris → palacio | |
| mar | El fondo del mar | submarino → cúpula → ciudad submarina | |
| dulces | El país de los dulces | carrito → casa de jengibre → castillo | |
| futuro | La ciudad del futuro | taller → casa robot → torre | |

**La luna de las casitas** gira alrededor: cada alumno de la clase tiene allí su casa y su jardín. La luna es tan grande como haga falta para la clase.

## Los dibujos (P/piezas/*.webp, con transparencia; tamaños en P/piezas.json; originales en P/sprites/*.png)
- `t-<zona>` + `t-luna`, `t-barrio` (suelo de la luna de las casitas): tiras de 1952 × 505. **Todas tienen la misma geometría**: borde delantero del suelo en y=360 (ahí empieza la tierra) y roca hasta y=505. La hierba donde se apoyan las cosas va de y≈290 a y≈355: lo del fondo, más arriba; lo de delante, más abajo; nada por debajo de 360.
- `ed-<zona>-1|2|3`: edificios. `casa-*`: 17 casas (tejado, seta, iglu, capsula, arbol, playa, torre, caracol, calabaza, libro, invernadero, barco, roca, magdalena, nube, colina, caravana). `d-*`: 104 decoraciones. `m-*`: 16 mascotas. `s-*`: 9 cosas del cielo. `nucleo`: el corazón (no está perfectamente centrado: recórtalo en círculo).
- No uses `x-*` (descartadas: una casa se parecía a un personaje conocido).
- P/gen/v1…v5.jpg y P/capturas/q-*.png: vista general. P/maqueta/prueba2.html: prueba que ya funciona (canvas): la tira se curva dibujándola en rebanadas finas giradas, con los bordes fundidos con la zona vecina; edificios de pie sobre el borde. Servidor de muestra: `node P/servir.mjs <puerto>` (sirve P/).

## Normas de diseño
- Primaria, 6-12 años. Que uno de 6 lo entienda sin leer. Español de España.
- **Nunca se ve quién aporta más o menos**, ni cuántas decoraciones tiene cada uno, ni visitas contadas. Nadie se queda con la casa vacía ni «abandonada», aunque no juegue. Nada caduca, nada se rompe, nada baja.
- **Que nadie pueda hacer daño con las decoraciones**: sitios fijos (no libres), sin letras ni números sueltos, nada se borra (vuelve al almacén), y el profe puede volver a como estaba ayer con un toque.
- Ganar cosas por jugar, probar, repasar, ayudar y ser constante; no solo por ganar ni por ser rápido. Sin dinero de verdad y sin prisas.
- La cuenta de profe lo tiene todo abierto para enseñarlo.
- Tableta vieja y móvil barato: tiene que ir fino. «Menos movimiento», teclado, lectores de pantalla y botones de 44 px.
- No imitar juegos ni personajes conocidos.
