# Lo que hay que cambiar en el clan para que cuadre con el planeta

El contrato del planeta es `P/plan/PLANETA.md` y tiene que quedar en `docs/PLANETA.md` de la rama clan. No lo he puesto yo porque en `S/clan` se seguía escribiendo cuando cerré esta parte.

El segundo nivel (tierras libres, candados, casas por dentro y visitas) ya está contado aquí.

**Se hace en un minuto, cuando nadie escriba allí:** `python3 /tmp/claude-0/s/056496056383/scratchpad/planeta/pruebas/cierre/paraclan.py` comprueba que cada frase sigue en su sitio, y con `--pon` las cambia todas. Después, copiar `P/plan/PLANETA.md` a `S/clan/proyecto/docs/PLANETA.md`, y `pasos.json` y `catalogo.json` a `shared/planeta/` cuando se construya. Sin commit.

Lo que de verdad cambia cosas son cinco: **el filtro de qué partida cuenta** (hoy se consigue la energía sin jugar), **quién es persona activa** (los dos papeles decían cosas distintas), **la pantalla `#/clan`** (el planeta a pantalla completa), **la casa por dentro, que la clase puede visitar** (hay que decirlo en privacidad) y **el aviso que falta en los crucigramas de deberes**. El resto son palabras.

## En `docs/CLAN.md`

**1. Reglas de una página, punto 10** — Una sola palabra para cada cosa: es lo que ha visto el dueño.

- Dice: En pantalla, «clan», «planeta», «misión» y «rincón».
- Tiene que decir: En pantalla, «clan», «planeta», «tierra», «misión» y «mi casa».

**2. §3.1, primera fila**

- Dice: dar energía, su rincón, recoger premios
- Tiene que decir: dar energía, su casa, visitar las de la clase, recoger premios

**3. §3.1, tercera fila**

- Dice: decorar la zona común |
- Tiene que decir: decorar las tierras de todos |

**4. §4**

- Dice: plata hasta 4 zonas abiertas, oro de 5 a 14
- Tiene que decir: plata hasta 4 tierras abiertas, oro de 5 a 14

**5. §5.1, fila `game_end`** — Lo más importante de esta lista: es una trampa de verdad.

- Dice: y tiene 5 respuestas o más, o es de deberes, o es una Escalera con un peldaño al menos. Es el filtro que ya usan las misiones, más el mínimo |
- Tiene que decir: y tiene **5 respuestas o más, en todos los modos, también la Escalera**. Con «un peldaño al menos», los 15 rayos de la semana salían en 80 segundos contestando a voleo [medido] |

**6. §5.1, fila de crucigramas** — Un crucigrama ya resuelto se repetía en un momento.

- Dice: | `crossword_done`, `crossword_online` | siempre |
- Tiene que decir: | `crossword_done`, `crossword_online` | la primera vez que se termina ese crucigrama; si se repite, si ha puesto al menos la mitad por sí mismo (`earnsPrize`; el aviso ya trae `first`, `own` y `rows`). **Los de deberes también**: `finishTask` hoy no avisa y hay que añadirlo |

**7. §5.1, fila `chess_learn`** — 60 retos de una jugada contaban como 60 partidas.

- Dice: | siempre. `services/chess.js` lo emite
- Tiene que decir: | las lecciones, siempre; los retos de una jugada, **de cinco en cinco**. `services/chess.js` lo emite

**8. §5.1, al final**

- Dice: Cada evento trae su **familia** (`trivial`, `crosswords`, `classics`), que usan las misiones.
- Tiene que decir: Cada evento trae su **familia** (`trivial`, `crosswords`, `classics`), que usan las misiones. El filtro es **uno solo**, `cuenta()` en `shared/planeta/`, para la energía, las misiones, las temporadas y las decoraciones.

**9. §5.2, *Activa*** — PLANETA §1.1. Los dos papeles decían cosas distintas.

- Dice: *Activa*: ha terminado algo en los últimos 35 días.
- Tiene que decir: *Activa*: ha entrado en los últimos 35 días (`users.last_seen_at`) y, además, tiene el visto bueno, o ha terminado alguna partida alguna vez, o se ha unido hoy a la clase. El primer día nadie ha terminado nada, y diez cuentas de broma no alejan la meta.

**10. §5.2, al llenarse**

- Dice: y se avisa al planeta con `grown(groupId, step)`,
- Tiene que decir: y se avisa al planeta con `grown(groupId, step)`, una vez por cada paso si se llenan dos de golpe,

**11. §5.3** — En PLANETA no siempre es una decoración.

- Dice: - Cada paso regala **una decoración para la zona común y otra para el rincón de cada persona, la misma para todas**,
- Tiene que decir: - Cada paso regala **una decoración para la clase y algo para la casa de cada persona, lo mismo para todas** (una casa, una mascota, una decoración, una magia o un bote de pintura, y los muebles que tocan),

**12. §5.4, al empezar** — Es donde se ve que jugar hace crecer el planeta.

- Dice: - De lo suyo: **cinco rayos, los de esta semana**.
- Tiene que decir: - **Al acabar una partida, en los tres juegos, en la pantalla de resultados**: su rayo vuela al corazón y pone «¡Has dado energía al planeta!». Si ha ganado una decoración, sale grande y con «Ponerla en mi casa». Solo lo suyo (PLANETA §1.1).
- De lo suyo: **cinco rayos, los de esta semana**.

**13. §5.4, la barra**

- Dice: **No se mueve en directo**: se pone al día al entrar y de 5 en 5 por ciento.
- Tiene que decir: **No se mueve en directo** para los alumnos: se pone al día al entrar y de 5 en 5 por ciento. En la pizarra del profe, sí.

**14. §5.5, el planeta pregunta**

- Dice: quiénes han venido hoy, para los turnos |
- Tiene que decir: quiénes han entrado hoy (`users.last_seen_at`) y cuántas personas jugaron cada día, para los turnos |

**15. §6, premio de las misiones**

- Dice: y una decoración para la zona común. Cuál,
- Tiene que decir: y una decoración para la clase. Cuál,

**16. §9, pestaña del profe, punto 4** — Volver atrás es por tierra, para no borrar lo de los demás.

- Dice: a quiénes les toca decorar hoy, «Verlo» y «Dejarlo como ayer» (PLANETA). El profe lo tiene todo abierto y puede mover o quitar cualquier decoración, también en un rincón.
- Tiene que decir: «Lo nuevo de hoy» por tierras, quién decora hoy, quién no ha decorado aún en esta vuelta, «Parar los turnos», «Otros días» de cada tierra y «En la pizarra» (PLANETA §3.5). El profe lo tiene todo abierto y puede mover o quitar cualquier decoración, también en un jardín o dentro de una casa. **«Las casas»**: una foto de cada habitación que ha cambiado hoy, deshacer, cerrar una casa y el interruptor de las visitas.

**17. Tabla `clans`** — 1,5 × 5 personas da 7,5.

- Dice: energy       INTEGER NOT NULL DEFAULT 0,              -- la del paso en marcha
- Tiene que decir: energy       REAL    NOT NULL DEFAULT 0,              -- la del paso en marcha

**18. Tabla `clans`**

- Dice: step_cost    INTEGER NOT NULL,                        -- fijado
- Tiene que decir: step_cost    REAL    NOT NULL,                        -- fijado

**19. Tabla `clan_step_share`**

- Dice: energy       INTEGER NOT NULL,
  PRIMARY KEY (group_id, user_id)
- Tiene que decir: energy       REAL    NOT NULL,
  PRIMARY KEY (group_id, user_id)

**20. §18, `#/clan`** — En la caja de la maqueta el planeta medía 270 px de los 1366 de la pantalla.

- Dice: | `#/clan` | Planeta: el planeta, quiénes decoran hoy, «Mi rincón», la barra del corazón, los rayos de la semana y una misión. En ordenador, planeta, misiones y chat a la vez | `v=planeta` |
- Tiene que decir: | `#/clan` | **El planeta, a pantalla completa**, con su panel: el corazón y lo que viene, «Decorar» o «Mi casa», «Jugar» con los rayos de la semana, la luna, «Mi colección» y la misión en una tira. El chat va plegado en un botón redondo con su punto. Es la muestra del planeta (PLANETA §12) | `P/capturas/muestra-planeta-2.html` |

**21. §18, última fila**

- Dice: | zonas y rincón | De PLANETA | `v=zona`, `v=rincon` |
- Tiene que decir: | `#/clan/decorar`, `#/clan/luna`, `#/clan/jardin`, `#/clan/casa`, `#/clan/casa/<miembro>`, `#/clan/cosas` | De PLANETA §12 | la muestra del planeta |

**22. §21, privacidad, línea 91** — Las visitas a las casas son nuevas, y la página tiene que decirlo el mismo día que se publiquen.

- Dice: los compañeros con el visto bueno ven el **apodo, el avatar y la casita** de quien está en él, y lo que escribe.
- Tiene que decir: los compañeros con el visto bueno ven el **apodo, el avatar y la casa del juego, por fuera y por dentro**, de quien está en él, con las copas que haya puesto en ella y su fecha, y lo que escribe. Cada persona puede cerrar su casa.

**23. §19, entra alguien nuevo** — Con el código de una clase avanzada se conseguían 12 casas sin jugar.

- Dice: Recibe las decoraciones de los pasos que vengan; las de antes las reparte PLANETA |
- Tiene que decir: Recibe lo de los pasos que vengan; lo de antes, con el visto bueno y una partida terminada en esa clase (PLANETA §1.2) |

## En `S/clan/plan/PARTES.md`

**1. §2, parte 7**

- Dice: | **7** | **El planeta: la otra tarea** | Zonas, decoraciones, casitas, turnos | migración 620, `shared/planeta/`, `services/planet.js`, `views/clan/planeta*`, sus dibujos | grande |
- Tiene que decir: | **7** | **El planeta**, en seis trozos (7a a 7f): su reparto está en `../planeta/plan/PARTES.md` | Tierras libres, decoraciones, turnos, luna, casas por dentro, visitas, pizarra | migración 620, `shared/planeta/`, `services/planet.js` y `home.js`, `routes/planet.js`, `home.js` y `planetTeacher.js`, `public/js/planeta/` y `public/js/casa/`, `views/clan/planeta*`, `css/views/clan-planeta.css`, `public/img/planeta/` | grande |

**2. §2, lo que más se pisa** — Hoy no tienen dueño.

- Dice: `chrome.js` → 6 ·
- Tiene que decir: `chrome.js` → 6 · `server/index.js` → 0 (una línea: guardar para siempre `img/planeta/<versión>/`) · `services/crosswords.js` → 5 (avisar al terminar un crucigrama de deberes) · las pantallas de resultados → 6 (el hueco para la franja de energía) ·

**3. §3, segunda vuelta, punto 2**

- Dice: La 7 entrega antes que nada `pasos.json`, que es lo que necesita la 5.
- Tiene que decir: La 7a entrega antes que nada `shared/planeta/` (los números y `cuenta()`), que es lo que necesita la 5. La 7c, el motor, no depende de nadie y puede ir desde el principio.
