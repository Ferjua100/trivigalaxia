> **DECIDIDO POR EL DUEÑO (1-ene): SIN TOPE de gasto en la tienda de Royale.** No construir el tope de 300 monedas/día que aparece más abajo. Cofres con espera y fragmentos a la venta, como el original.

# Las monedas de Torres de la Galaxia

Qué pasa con el oro y las gemas del juego original cuando solo quedan las monedas de MultiGalaxia.
Todo lo demás (menús, tutorial, cofres, misiones, tienda, cartas) se queda como está.

Las rutas de «Original» son de `/home/user/ferjua100/multiplication-royale`. Las demás, del proyecto MultiGalaxia.

## 1. La idea en cinco líneas

1. El niño ve **un solo dinero**: sus monedas de MultiGalaxia, las mismas de toda la web. Fuera el contador de gemas.
2. **10 de oro del original = 1 moneda.** Vale para premios, precios y mejoras.
3. **1 gema que se ganaba = 1 moneda. 1 gema que se gastaba = 2 monedas.**
   El original cambia 1 gema por 20-24 de oro, o sea unas 2 monedas. Al ganar damos 1 para que no sobren (con 2, a las 12 semanas sobraban 3.597 en vez de 2.167).
4. Lo que se repite (batallas, cofres, misiones del día) da como mucho **400 monedas al día**, igual que Birds. Todo cuenta dentro de las 1.500 diarias de la web.
5. En tienda y prisas se gastan como mucho **300 monedas al día**. Mejorar cartas no tiene tope: lo frenan los fragmentos.

Con esto las cartas llegan **al mismo ritmo que en el original** (§4). Nada se compra con dinero real. Las **gemas de MultiGalaxia no se usan aquí ni se tocan**.

## 2. El truco para cambiar lo menos posible

Por dentro el original llama `gold` y `gems` a su dinero en decenas de sitios. No hay que reescribirlos todos:

- **`gold` pasa a significar «monedas de MultiGalaxia»** y **`gems` desaparece de los datos**.
- Un guion convierte una sola vez los `content/*.json`:
  - premio `{gold:a, gems:b}` → `{gold: a/10 + b}`, redondeado y nunca menos de 1;
  - precio `{gold:a}` → `a/10`; precio `{gems:b}` → `{gold: 2·b}`;
  - horquillas `[mín, máx]`: lo mismo con cada extremo.
- Las pastillas de premio solo pintan las gemas **si las hay** (`src/ui/screens/missions.js:72-73`; igual en `events`, `onlineLeagueView` y `cosmeticReveal`). Sin gemas en los datos, la pastilla verde desaparece sola y queda una.
- Los multiplicadores de los eventos («25 % más de oro») siguen y se aplican antes de los topes.
- Hay que tocar a mano lo que nombra las gemas o lee su precio: está en la §3.

Lo que no sale bien al dividir entre 10 (daría 0 o 1) se pone a mano:

| Premio | Original (oro) | Ahora (monedas) |
|---|---|---|
| Batalla: ganar / empatar / perder | 25-40 / 15-25 / 8-15 | 6 / 4 / 2 |
| Batalla libre: ganar / empatar / perder | 18-30 / 10-18 / 5-10 | 5 / 3 / 1 |
| Touchdown: ganar / empatar / perder | 30-45 / 18-25 / 10-15 | 7 / 4 / 2 |
| Competitivo: ganar / empatar / perder | 40-60 / 20-30 / 12-20 | 8 / 4 / 2 |
| Liga en línea: ganar / empatar | 50 / 15 (5 al día) | 8 / 2 (5 al día) |
| Operación bien | 1 | 1 |
| Entrenamiento | 15-25 (5 al día) | 4 (5 al día) + 1 por acierto, máx. 20 |
| Oleada de supervivencia | 6-10 | 1 |
| Reto de mates | 30-50 | 4 |
| Reto diario | 40-60 | 5 |
| Carrera: etapa / final | 40-70 / 200-300 + 10-20 gemas | 5 / 25 |
| Jefe vencido | 150-250 + 5-10 gemas | 25 |
| Pizarra del entrenador | 40-60 | 5 |

En la simulación solo están probadas la batalla de trofeos y la operación; las demás van a la misma escala y **no están simuladas**. El tope de 400 las frena a todas.

## 3. Todos los sitios, uno por uno

### 3.1 Dónde se gana

| Sitio | Código o datos | Original | Ahora |
|---|---|---|---|
| Empezar | `saveManager.js:32`, `progression.json` | 300 oro, 30 gemas | Nada: la cuenta de MultiGalaxia ya tiene sus monedas |
| Batallas y aciertos | `battleResults.js:86-345`, `rewards.json` | tabla §2 | tabla §2 |
| Cofres | `chests.js`, `rewards.js`, `rewards.json` | §5 | §5 |
| Cofre que no cabe | `chests.js` | la mitad del oro | la mitad en monedas |
| Reto del cofre perfecto | `chestOpen.js` | +10 % de oro | +10 % de monedas |
| Camino de trofeos | `arenas.js:158`, `progression.json` (56 premios) | 48.600 oro, 1.250 gemas | 6.110 en total, una vez |
| Niveles de jugador (35) | `playerLevel.js:65` | 18.425 oro, 533 gemas | 2.375 en total, una vez |
| Logros | `achievements.js:170` | 11.550 oro, 6.233 gemas | 7.388 en total, una vez |
| Logros de Touchdown | `touchdown.json` | 600 oro, 655 gemas | 715 en total, una vez |
| Jefes | `bosses.json` | 16.050 oro, 1.165 gemas | 2.770 en total. La 1.ª vez entero; repetir, tabla §2 |
| Misiones | `missions.js:265`, `missions.json` | 8.694 oro, 734 gemas | entre 10 y 1 a 1; las permanentes, 1.164 en total |
| Regalo diario de la tienda | `shop.json` `gift_daily` | 50 oro + 1 gema | 6 monedas |
| Retos diarios | `daily.js:35,43,165-169`, `game_modes.json` | 60 / 120 + 4 gemas; 5 gemas por todo | 6 / 16; 5 por todo |
| Retos de mates y entrenamiento | `math/challenges.js:74,88` (oro escrito en el código) | 10-40; hasta 30 | tabla §2 |
| Tutorial: regalo para mejorar | `tutorial.js:216-222` | justo lo que falta | igual: justo lo que falta |
| Tutorial: final | `tutorial.js:12` (30 gemas) | 30 gemas | 30 monedas |
| Touchdown: camino | `touchdownSystem.js:115,228` | 3.800 oro, 60 gemas | 440, una vez |
| Touchdown: ronda de premio | `touchdownSystem.js:335-339`, `touchdownMath.js:79` | ×1 a ×2 | igual: ×1 a ×2 |
| Touchdown: pizarra sin cofre | `touchdownMissions.js:268,313-340` | 15 gemas | 15 monedas |
| Dos contra dos | `duoSystem.js:45,112` | camino 12.260 oro, 260 gemas | 1.486, una vez |
| Camino en línea (clásico y Touchdown) | `onlineRoadSystem.js:90` | 19.850 oro, 460 gemas cada uno | 4.890 entre los dos, una vez |
| Liga en línea | `onlineLeagueSystem.js:95,121` | temporada 4.550 oro, 110 gemas | entre 10 y 1 a 1 |
| Competitivo | `competitiveSystem.js:38,210`, `leagues.json` | final 16.700 oro, 515 gemas; 1.ª vez 980 gemas | entre 10 y 1 a 1 |
| Guerra de clanes | `clanWar.js:102`, `clanWarLogic.js:18-19` | 1.000/600/400 oro + gemas; resto 250 | 120 / 70 / 45; resto 25 |
| Donar en el clan | `clans.js:183`, `clanLogic.js:15` | 5 / 40 / 120 oro | 1 / 4 / 12 |
| Eventos: camino, desafío | `eventsSystem.js`, `events*.json` | varios miles de oro | entre 10 y 1 a 1 |
| Eventos: fichas que sobran | `goldPerToken` 5 | 5 oro por ficha | 1 moneda por cada 2 fichas (calcular sobre el total, no ficha a ficha) |
| Adorno repetido | `cosmetics.js:235`, `cosmeticReveal.js:31-41` | 60 / 150 / 400 / 900+10 / 1.500+25 | 6 / 15 / 40 / 100 / 175 |
| Regalo «actualización 2.0» | `migrations.js:19,165` | 50 gemas y un cofre | No sale: era para partidas antiguas |

### 3.2 Dónde se gasta

| Sitio | Código o datos | Original | Ahora |
|---|---|---|---|
| Mejorar carta | `cardSystem.js:124-135` | oro + fragmentos | monedas + los mismos fragmentos |
| Mejorar tropa de torre | `towerTroops.js:52-61` | solo oro | monedas |
| Abrir un cofre ya | `chests.js` `gemCostForSeconds` | 1 gema cada 10 min | 2 monedas cada 10 min |
| Tienda: cofres | `shop.json` | madera 120, plata 300, oro 900; mágico 90 gemas, épico 160, legendario 400 | 12, 30, 90; 180, 320, 800 |
| Tienda: fragmentos | `shop.json` | 200 / 480 / 1.000 oro; 150 / 250 gemas | 20 / 48 / 100; 300 / 500 |
| Tienda: adornos | `shop.json` | 25 / 50 / 90 / 160 / 280 gemas | 50 / 100 / 180 / 320 / 560, con los mismos descuentos |
| Tienda: lotes del día | `shop.json` | 300 / 600 oro, 30 gemas, plata 250 | 30 / 60, 60, 25 |
| Tienda: cofre Estadio | `touchdown.json` | 90 gemas | 180 |
| Tienda: ofertas de evento | `events*.json` | 60-100 gemas o 2.100 oro | 120-200 o 210 |
| Tienda: cambiar gemas por oro | `shop.json` `gems_gold_s/m/l`, `deal_gold_bonus` | 20 / 50 / 100 gemas | **Se quita**: ya no hay nada que cambiar |
| Reintentar el desafío de evento | `eventChallengeSystem.js:187` | 10 gemas | 20 monedas |

Mejorar una carta, del nivel 1 al 12, en monedas:

| Rareza | Cada subida | Total |
|---|---|---|
| Común | 2, 5, 10, 20, 40, 70, 110, 180, 260, 360, 510 | 1.567 |
| Especial | 4, 8, 16, 30, 55, 90, 140, 220, 340, 480, 670 | 2.053 |
| Épica | 10, 20, 40, 70, 110, 160, 220, 330, 480, 670, 940 | 3.050 |
| Legendaria | 25, 50, 90, 140, 200, 280, 380, 550, 780, 1.090, 1.530 | 5.115 |
| Mítica | 40, 80, 130, 200, 280, 380, 500, 720, 1.020, 1.430, 2.000 | 6.780 |
| Tropa de torre | 6, 15, 30, 50, 80, 120, 170, 250, 360, 500, 700 | 2.281 |

Las 163 cartas al máximo costarían 476.480 monedas: siempre queda algo por mejorar.

### 3.3 Pantallas y textos

| Pantalla | Archivo | Qué cambia |
|---|---|---|
| Barra de arriba | `shell.js:293-296,340` | Se quita el contador de gemas. El de oro enseña las monedas. Su «+» lleva hoy al cambio de gemas; ahora, al regalo diario (`FOCUS_ALIAS` en `shop.js`) |
| Tienda | `shop.js:27-28,106-118,133,158,174-211,243,251,314-377` | «Oro» → «monedas». Fuera la sección «Gemas → Oro» y el botón «Cambiar gemas» (queda «¡A ganar más!»). «Cosméticos por gemas» → «Cosméticos». «Compras de hoy: 0/3» sigue. El aviso doble «¿Seguro?» salta por encima de 300 monedas (antes 150 gemas) |
| Tienda, frase de padres | `shop.js` | «Las monedas se ganan jugando: ¡nunca se paga con dinero de verdad!» |
| Cofres | `chests.js:68-113,177,198,310-331` | «¿Usar gemas?» → «¿Usar monedas?». «¡Te faltan gemas!» → «¡Te faltan monedas!». El mismo cuadro y los mismos botones |
| Abrir cofre | `chestOpen.js:64,101,169,258-259,345` | Sale una tarjeta de monedas en vez de una de oro y otra de gemas |
| Mejorar carta y tropa | `cardView.js:471,559`, `towerTroops.js:66,106,161-163,211,237-254`, `cardsDeck.js:527` | «oro» → «monedas» |
| Inicio | `home.js:224-268` | Una pastilla. El aviso «Regalo de bienvenida: 50 gemas» (`354-389`) no sale |
| Jugar, resultados | `play.js:64-73,208-210`, `results.js:172,380-404,473`, `touchdownResults.js:193-228` | Igual, con monedas. «+1 por acierto» se queda |
| Preguntas de mates | `mathPrompt.js:373-392` | «oro» → «monedas» |
| Misiones, logros, diario, carrera, entrenar | `missions.js:72-73,101,144-149`, `achievements.js:112-119`, `daily.js`, `arenaRace.js:121-132`, `training.js:120,235` | La pastilla de gemas desaparece sola |
| Competitivo y en línea | `competitive.js:106-159`, `competitiveFx.js:118-120`, `onlineLeagueView.js:89-90,324`, `onlineRoad.js:154` | Una pastilla; las copas no cambian |
| Clan y guerra | `clan.js:477,737,1115,1278,1295`, `clanView.js:177`, `clanWarView.js:35-36,128,179,186` | «oro» → «monedas» |
| Eventos | `events.js:117,307,336-349,447-476`, `teacherEvents.js:66` | «(1 ficha = 5 de oro)» → «(2 fichas = 1 moneda)» |
| Touchdown | `touchdown.js:105,203-217,331,371`, `touchdownMath.js:104` | «oro» y «gemas» → «monedas» |
| Personalizar | `customize.js:22-96,248`, `cosmeticReveal.js:31-41` | Precio en monedas |
| Zona del profesor | `teacher.js:123-124,304` | Enseña las monedas; no puede regalarlas desde aquí |
| Tutorial | `tutorial/director.js:11,154,225,245,306,401-402,490` | **Los mismos pasos.** «¡Dan oro, gemas y cofres!» → «¡Dan monedas y cofres!»; «cambias oro y gemas por cartas y cofres» → «cambias monedas por cartas y cofres»; final: 30 monedas |

Textos de los datos: títulos y descripciones de `shop.json` («Bolsa de oro», «Cambio de gemas», «Oro con descuento»: se van), `rewards.json:118,198`, `touchdown.json:797,863,1223`, `missions.json:856`, `events.json:89,349,392,416…` y `events_2_0.json` («Bolsa de oro» → «Bolsa de monedas»; «Oro del día» y «Gemas del día» → las dos «Monedas del día», 15 y 5), `events.json:778` («los jefes dan más gemas») y `events_festival_reinos.json:10`.

### 3.4 Dibujos

| Dibujo | Qué se hace |
|---|---|
| `assets/icons/gold.webp` | Se cambia por la **moneda de la web** (`coinEl()` de `public/js/art/icons.js`), con el mismo nombre: cambia en todas las pantallas a la vez. Donde el código escribe el emoji del saco, va este dibujo |
| `assets/icons/gems.webp`, `gemIcon.js` | Dejan de usarse |
| Estilos `.tb-gems`, `.rp-gems`, `.btn-gems`, `--gem` | Se pueden dejar: no estorban |
| `fx_coin.webp`, `fx_gem.webp`, «Lluvia de Gemas», «Montaña de oro» | **Se quedan**: son adornos |
| Cofre de oro, liga Oro, Balón de Oro, logros de oro, cristales de los campos, gema de la rareza | **Se quedan**: son nombres o decoración, no dinero |
| Problemas de mates con «gemas entre magos» (`word_problem.js`) | **Se quedan** |

Lo he probado en el original sin tocarlo, solo escondiendo las gemas: la barra de arriba queda bien a 1366×657 y a 390×844, sin huecos raros y sin errores. Capturas: `pruebas/barra-1366-despues.png` y `barra-390-despues.png` (sale la bienvenida del tutorial encima y la barra borrosa; las medidas están tomadas de la página).

Un choque de nombres: la web ya tiene cofres de madera, plata y oro. Dentro del juego se llaman igual que en el original; fuera se dice «cofre de cartas».

## 4. Las cuentas: qué pasa con un alumno

El guion (`pruebas/simular-monedas.mjs`) usa los módulos **de verdad** del original: cofres, cartas, misiones, logros, camino, niveles, tienda. Lo que es supuesto mío: 5 operaciones por batalla, 80 % de aciertos, 55 % ganadas, 2 min 30 s de batalla y 45 s de menús, solo Subida de trofeos. No son datos de alumnos reales.

**Alumno de 1-2 días por semana** (45 min cada día, 18 días en 12 semanas; media de 30):

| | 1 semana | 4 semanas | 12 semanas |
|---|---|---|---|
| Cartas conseguidas (de 163) | 9 | 26 | 53 |
| Mejoras hechas | 16 | 65 | 118 |
| Nivel medio del mazo | 3,0 | 5,9 | 7,2 |
| Cofres abiertos / no cabían | 4 / 3 | 29 / 19 | 87 / 52 |
| Monedas ganadas | 385 | 2.545 | 6.745 |
| Gastadas en mejorar | 93 | 1.251 | 4.577 |
| Le sobran | 292 | 1.294 | 2.167 |

**Alumno diario** (45 min, 7 días; media de 6):

| | 1 semana | 4 semanas | 12 semanas |
|---|---|---|---|
| Cartas conseguidas | 30 | 72 | 149 |
| Mejoras hechas | 73 | 161 | 322 |
| Nivel medio del mazo | 5,9 | 7,9 | 9,2 |
| Monedas ganadas | 2.856 | 9.729 | 34.405 |
| Gastadas en mejorar | 1.327 | 7.898 | 34.272 |
| Le sobran | 1.529 | 1.831 | 134 |

**El original, con su oro y sus gemas,** da casi lo mismo: 52 cartas y 119 mejoras a las 12 semanas el de 1-2 días (media de 20); 149 y 265 el diario (media de 8). Las cartas llegan igual; el diario mejora algo más que antes (322 frente a 265).

**Alumno al que le cuesta** (40 % ganadas, 60 % de aciertos, 1-2 días): 9 / 19 / 38 cartas y 15 / 54 / 100 mejoras. Avanza y no se queda sin monedas (le sobran 1.351).

### ¿Inunda de monedas los demás juegos?

No. Gana unas 500-550 por hora antes de gastar; el Trivial da 720-1.300 (UNION.md). Después de mejorar sus cartas, al de 1-2 días le quedan unas 160 por hora y al diario casi nada. Pero **si no mejora nada**, se las puede llevar a otros juegos: por eso están los 400 al día y las 1.500 de la web.

### ¿Se traga las monedas de los demás juegos?

Mejorando cartas, no: al de 1-2 días le sobran, y el diario pediría unas 2.100 en 12 semanas. **La tienda sí podría.** He simulado al peor caso de 1-2 días, el que compra todo lo que ve y paga todas las prisas, con dinero ilimitado:

| Tope de tienda y prisas | Se llevaría de otros juegos en 12 semanas |
|---|---|
| Sin tope (como el original) | 24.676 |
| 600 al día | 13.131 |
| **300 al día** (la primera compra del día puede pasar de 300) | **6.711** |

Según UNION.md, a un alumno de una vez por semana le sobran 47.400 al curso. Si el curso son unas 36 semanas, son unas 15.800 cada 12. Con tope de 300 le queda más de la mitad; sin tope se queda a cero. Además, comprar sin freno casi no adelanta: 60 cartas en vez de 56.

Dos cosas que hay que saber:

- El **diario** que además compra y mete prisa a todo sí gastaría muchísimo, aun con el tope (49.007 de fuera en 12 semanas, media de 5), porque con más cofres tiene más que mejorar. Solo le pasa si tiene ese dinero. No propongo topar las mejoras: son el corazón del juego. Es lo primero que miraría tras las primeras semanas.
- Cuando se llega al tope, la tienda dice «¡Vuelve mañana!», el mismo texto que ya usa el original.

### El día que gana mucho

Lo que se da **una sola vez** (camino, niveles, logros, jefe nuevo) no cuenta en los 400, pero sí en las 1.500 de la web. Al diario le tocó un día de 2.339, casi todo por el premio de las 10.000 copas. Para que nadie pierda un premio único, lo que no quepa **se guarda y entra al día siguiente**: «200 monedas te llegan mañana». El cofre o el adorno se da al momento. Al de 1-2 días no le pasó nunca (su mejor día, 679).

## 5. Los cofres y las esperas

**Propuesta: todo igual que en el original.** Cuatro huecos, los relojes corren a la vez y el Reto exprés (5 multiplicaciones; cada acierto quita un 10 % de la espera) sigue gratis. Solo cambia con qué se paga la prisa.

| Cofre | Espera | Dentro, antes (oro + gemas) | Dentro, ahora | Abrirlo ya: antes → ahora |
|---|---|---|---|---|
| Madera | 15 min | 20-40 | 2-4 | 2 gemas → 4 monedas |
| Plata | 1 h | 40-80 + 0-2 | 4-10 | 6 → 12 |
| Oro | 3 h | 100-180 + 2-5 | 12-23 | 18 → 36 |
| Mágico | 6 h | 180-300 + 5-10 | 23-40 | 36 → 72 |
| Épico | 8 h | 250-400 + 8-15 | 33-55 | 48 → 96 |
| Legendario | 12 h | 400-700 + 15-25 | 55-95 | 72 → 144 |
| Mítico | 24 h | 600-1.000 + 25-40 | 85-140 | 144 → 288 |
| Balón | 30 min | 30-60 + 0-1 | 3-7 | 3 → 6 |
| Estadio | 4 h | 150-300 + 3-8 | 18-38 | 24 → 48 |
| Campeón | 12 h | 400-700 + 15-25 | 55-95 | 72 → 144 |

Los tres cofres del modo Competitivo se abren al momento, como ahora: 250-450 + 5-10 → 30-55; 500-900 + 15-25 → 65-115; 900-1.400 + 25-40 → 115-180. Los comprados en la tienda también llegan listos.

Las cartas de dentro no cambian: salen las mismas y con la misma suerte. El precio baja según queda menos tiempo, como ahora. Meter prisa no es negocio: cuesta tanto o más que las monedas de dentro; se paga por las cartas.

**El problema de nuestros alumnos.** El que juega 1-2 días encuentra la cofrera llena muchas veces: en 12 semanas, 52 de 139 cofres no caben y se cambian por monedas. El original ya trae un interruptor del profesor que quita las esperas (`settings.chestTimers`). Comparado:

| 1-2 días, 12 semanas | Con esperas | Sin esperas |
|---|---|---|
| Cofres abiertos | 87 | 140 |
| Cofres que no cabían | 52 | 0 |
| Cartas | 53 | 57 |
| Mejoras | 118 | 130 |
| Le sobran | 2.167 | 55 |

Quitarlas tampoco rompe la economía. Con esperas y usando el Reto exprés se pierden 43. Recomiendo salir **con esperas**, porque has pedido todo igual, y dejar el interruptor en la Zona del profesor.

## 6. Qué decide el servidor

Regla: **el navegador enseña; el servidor cobra, paga y sortea.** El original lo hace todo en el navegador y guarda ahí la partida; así cualquiera se pondría monedas.

- **El servidor guarda** cartas, niveles, fragmentos, cofres y sus horas, copas, premios ya cobrados, compras de hoy, tope de hoy y monedas pendientes para mañana.
- **Se reutilizan los módulos del original** (premios, cofres, cartas, misiones, logros): funcionan en el servidor sin pantalla; la simulación los ejecuta así. Las monedas entran por `rewards.grant(..., { gameCoins: true })` y salen por `wallet.spendCoins`, que ya existen.
- **El servidor sortea** lo que hay en el cofre al abrirlo y lo deja guardado. Recargar no cambia el resultado.
- **Las horas son las del servidor** y el día, el de Madrid. Cambiar el reloj del portátil no sirve.

Para no cobrar ni pagar dos veces:

| Caso | Cómo se evita |
|---|---|
| Doble clic en «Mejorar», «Comprar» o «Abrir ya» | Cada toque lleva una clave. Si llega otra vez la misma, se devuelve la misma respuesta y no se cobra |
| Dos pestañas mejoran la misma carta | El navegador manda el nivel que ve; si ya no es ese, no se cobra |
| El final de la batalla llega dos veces | Número de partida: se paga una vez |
| Premio único reclamado otra vez | Motivo único por alumno: `camino:300`, `logro:x`, `nivel:5`, `jefe:x`, `mision:x:día` |
| Se corta a mitad | Cobrar y entregar van en la misma operación de la base de datos: o las dos o ninguna |
| Cofre abierto dos veces | Al abrirlo cambia de estado; la segunda vez devuelve lo que ya salió |
| Precio cambiado en el navegador | El navegador dice qué quiere; el precio lo pone el servidor |

Las pantallas del original esperan la respuesta al instante. Solo en estos puntos habrá que esperar al servidor, con el botón apagado mientras: mejorar carta o tropa, abrir cofre, meter prisa, comprar, reclamar premio, regalo del tutorial y fin de partida.

**Lo que no se puede asegurar:** que una batalla contra la máquina se haya ganado de verdad. Lo mínimo es lo de Birds: número de partida, tiempo mínimo, corregir las operaciones y topes. El tope de 400 limita el daño. Lo seguro es repetir el combate en el servidor; está probado en `scratchpad/royale/plan/CUENTA.md` §5.

**Comprobar al construirlo:** misma orden enviada dos veces; dos pestañas a la vez; cortar la red al comprar; saldo justo y saldo una moneda por debajo; cambio de día; premio único con las 1.500 ya hechas; que ningún `gems` quede en los datos convertidos; que no salga «oro» ni «gemas» como dinero en ninguna pantalla.

## 7. Antes y ahora

| | Antes | Ahora |
|---|---|---|
| Dinero del juego | Oro y gemas | Las monedas de MultiGalaxia |
| Arriba en la pantalla | Dos contadores | Uno |
| Ganar una batalla | 25-40 de oro | 6 monedas, y 1 por cada operación bien |
| Mejorar una carta común al nivel 2 | 20 de oro | 2 monedas |
| Cofres, esperas y Reto exprés | — | Igual |
| Abrir ya un cofre de 3 horas | 18 gemas | 36 monedas |
| Cartas | Salen en los cofres | Igual, con la misma suerte |
| Tienda | Oro y gemas | Monedas; sin la parte de cambiar gemas por oro |
| Un adorno normal | 50 gemas | 100 monedas |
| Tutorial | Mismos pasos, regala 30 gemas | Mismos pasos, regala 30 monedas |
| Cuánto se puede ganar al día | Sin límite | 400 jugando, más los premios únicos |
| Cuánto se puede gastar al día en la tienda | Sin límite, salvo 3 adornos | 300 monedas y los mismos 3 adornos |
| Ritmo de las cartas | 52 en 12 semanas | 53 en 12 semanas |

## 8. Lo que solo tú puedes decidir

1. **¿Cofres con espera o sin espera?** Recomiendo **con espera**, como el tuyo, y que puedas quitarla para tu clase con un botón. Quien juega una vez por semana pierde más de un tercio de los cofres (los cambia por monedas).
2. **¿Ponemos tope de 300 monedas al día en la tienda?** El tuyo no lo tiene. Recomiendo **sí**: sin él, un niño puede gastarse aquí todo lo que gana en los demás juegos.
3. **¿La tienda sigue vendiendo fragmentos de cartas?** Dijiste que las cartas salgan en los cofres, y ahora que todo igual. Recomiendo **dejarla igual**: en la simulación, comprarlos no dio más cartas (53 y 53). Las cartas siguen saliendo casi todas de los cofres.
