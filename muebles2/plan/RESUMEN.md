# Segunda tanda de muebles y recompensas: cierre (2-ene-2027)

Las 110 piezas están dibujadas, recortadas y con su regla. **No están en el juego**: entran después del planeta. No se ha publicado nada.

## Lo listo
- **Dibujos:** `piezas/`, 110 archivos webp, 4 MB. Son 64 muebles, 16 mascotas, 4 vistas de ventana, 18 avatares y 8 marcos. Costaron 7,5 créditos.
- **Reglas:** `plan/piezas.json` (datos) y `plan/CATALOGO.md` (todo explicado, con la simulación).
- **Láminas para mirar:** `capturas/`. La mejor para verlo todo de una vez: `capturas/todas-112.png`.

## Torneos y en línea (13 piezas)
**Torneos, del Trivial o de ajedrez**
| cuánto | piezas |
|---|---|
| 1 terminado, en cualquier puesto | La bola de espejos, La ardilla caballero |
| 2 terminados | La armadura, La foca |
| 3 terminados | La galaxia (vista de ventana) |
| Ganar una copa | El laurel de campeones (marco) |

**En línea, a cualquier juego** (cuentan hasta 3 partidas al día)
| partidas | pieza |
|---|---|
| 2 | La lámpara globo |
| 3 | El escenario |
| 5 | La cabina azul |
| 7 | El columpio de colores |
| 9 | La diana de colores |
| 10 | El marciano de tres ojos |
| 12 | La capibara con naranja |

Todas, menos el laurel, se consiguen también con partidas de lo que sea (de 26 a 54). El laurel es la única de las 110 que pide ganar.

## Las otras 97
Jugando, 92: planetas 37, Operation Royale 7, Birds 7, ajedrez 6, Dibuja y adivina 6, crucigramas 4, El Gran Viaje 4, semanas jugadas 4, cartas 3, Escalera 3, partidas de lo que sea 3, y 2 de cada uno de estos: Contrarreloj y Supervivencia, campaña, reto del día y Repaso.
Con la clase, 5: clan 3 y deberes 2. Tienda, ninguna.

## Revisado en este cierre
- Miradas las 110. Las de casa, mascotas, avatares y la mitad de los marcos, sobre claro y oscuro; las vistas solo sobre claro y los otros cuatro marcos sobre oscuro y sobre azul claro. Ninguna cortada, con halo ni con letras o marcas. El escudo del portero es liso.
- `piezas.json` y los archivos casan uno a uno: 110 y 110, sin ids ni nombres repetidos, tampoco con el planeta, la tienda ni Carnaval.
- Contadores: buscados uno a uno en el código. Existen todos menos `pl:royale`, `pl:birds` y `pl:online`; los otros `pl:` llegan con el planeta.
- La simulación, repetida: sale idéntica, también tras los cambios.
- Los 11 muebles con asiento o mesa, probados con una mascota encima en una lámina (no en la habitación de verdad). Los 8 marcos, con un avatar dentro: encajan.

**Corregido**
- «Intenta acertar por lo menos la mitad» parecía una obligación. Ahora dice «Las que aciertas cuentan más», igual que el resto del planeta (37 piezas).
- «Repasa y aprende» no decía cuándo cuenta. Ahora: «quita 5 preguntas de tu lista. Cada una se quita al acertarla 2 veces seguidas».
- Las del clan: «Completa 1 misión del clan con tu clase».
- Con el Repaso cerrado, las de deberes decían «este juego está cerrado». Ahora dicen que las tareas siguen valiendo.
- «El rey león» es el título de una película: «El león con corona». El elefante lleva gorra, no boina.
- La mascota flotaba sobre la maleta.

## Lo que falta para meterlo en el juego (después del planeta)
| archivo | qué |
|---|---|
| `public/img/planeta/v2/` y `tools/planeta/` | Los dibujos de casa, mascotas y vistas, con los pliegos rehechos |
| `shared/planeta/catalogo.js` | Las 84 piezas de casa, mascotas y vistas |
| `shared/planeta/cuenta.js` | `pl:royale`, `pl:birds` y `pl:online` |
| `server/services/home.js` | Reglas `clan` y `copas`; `siCerrado` (en `modos`, basta uno apagado, y `a+b` pide los dos) y más juegos en `INTERRUPTOR`; tope de 3 en línea al día; recuperar las últimas de Birds al estrenar; guardar la vista elegida |
| `shared/planeta/comprobar.js` y la pantalla de la casa | Elegir la vista de la ventana |
| `shared/catalog.js`, `server/services/shop.js`, `server/services/achievements.js` | Los 18 avatares y 8 marcos, con una forma nueva de conseguirlos, como se hizo con Birds |
| `public/js/art/avatars.js` y un archivo de marcos junto a `marcos-ilustrados.js` | Pintar avatares y marcos desde imagen. El hueco es el 61 % del marco: hay que encoger el avatar (`huecos.json`) |
| Ventana de premios | Enseñar juntas las que lleguen a la vez, no una ventana por pieza |
| `tests/` y `docs/PLANETA.md` | Pruebas de cada regla nueva y el contrato |

**Conviene adelantar una cosa:** los tres contadores nuevos, ya con el planeta. Operation Royale y en línea empiezan en cero y lo jugado antes no se recupera. Es un encargo para el equipo de `planeta1`; aquí no se ha tocado.

## Ritmo esperado
Simulado, con supuestos sin medir (2 a 4 partidas por día de clase, 2 torneos en el curso). Si llegan el 8 de febrero, lo normal:
| | al llegar | en junio |
|---|---|---|
| 1 día por semana | 13 | 89 de 110 |
| 2 días por semana | 30 | 105 de 110 |
| Falta 3 de cada 10 días y juega una partida | 5 | 27 de 110 |

Con 1 día por semana salen unas 6 cosas por semana, contando los muebles del planeta.

## A tener en cuenta
- «Partidas de lo que quieras» cuenta también las del Trivial de menos de 5 respuestas: alguien podría sumar partidas muy cortas.
- El profe puede poner Dibuja y adivina en «nunca» para su clase sin apagar el juego: hay que tratarlo como cerrado.
- Las del Repaso (Las escobas y El topo explorador) piden haber fallado antes 5 y 12 preguntas. Quien falla muy poco tardará más.
- Asientos y mesas: falta verlos en la habitación de verdad.

## Decisión para el maestro
Solo una: **¿llegan las 110 a la vez o por tandas?** Propuesta: todas a la vez, unas 4 semanas después del planeta. Así nadie pierde nada y quien ya ha jugado recibe varias el primer día.
