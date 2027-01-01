# Multiplication Royale, IGUAL que el original, dentro de MultiGalaxia
Palabras del dueño (1-ene-2027), tras probar «Torres de la Galaxia» publicada: «Y lo de torres de galaxia no se parece en nada al que te pasé. Quiero todo igual, incluso el menú, con el tutorial… solo se cambiará lo de las monedas y las gemas».
ESTO ANULA royale/plan/PLAN.md (§3 «se quita», mazos recortados, aspecto de TriviGalaxia, 30 cartas, 3 campos) y todo lo que Torres cambió: ese rediseño NO le ha gustado.

Original (SOLO LEER): /home/user/ferjua100/multiplication-royale. Adaptar lo mínimo, como se hizo con Multiplica Birds (docs/BIRDS.md de la rama: copia + parches pequeños + puente + partida en la cuenta + carga por partes). Ese es el modelo que SÍ le gustó: seguirlo.

Igual que el original: su menú y su inicio, logo, música, sonidos, tutorial, todas las cartas, mazos, campos, jefes, combate, modos (Touchdown, Elección, eventos, entrenamientos…), camino de trofeos, pase, misiones, logros, maestrías, adornos, victorias, textos, sus operaciones, ajustes. Se ve y se juega como allí. El nombre, el suyo (en un solo sitio, por si cambia).
Solo cambia:
1. ORO y GEMAS fuera: se usan las MONEDAS de MultiGalaxia. Mejorar cartas cuesta monedas. Las cartas salen en los cofres (ya dicho por el dueño el 31-dic). Nada se compra con dinero real. Tope de la web: 1.500 monedas al día entre todos los juegos (Birds tiene 400 dentro). Cobros y sorteos, en el servidor.
2. LA CUENTA: se entra con la de MultiGalaxia (sin otro apodo, PIN ni Firebase); la partida se guarda en la cuenta, no en el ordenador.
3. Lo imprescindible para funcionar en la web: CSP, volver al mapa, carga por partes (84 MB de dibujos: NADIE puede bajarlos de golpe), jugar en portátil sin ratón sin cambiar el aspecto, interruptor del profe.
4. EN LÍNEA: mismas pantallas y modos, pero con nuestro servidor (ver plan/ONLINE.md de royale/). En esta entrega puede decir «Muy pronto» donde haga falta, sin botones muertos ni romper el menú. Sin bots que se hagan pasar por niños.
5. Clan y chat del original: el menú los enseña; cómo encajan con el clan de clase de MultiGalaxia se propone en el plan, sin construirlo ahora. Nada de teléfonos de ayuda.
6. Zona del profe: lo que ya hace MultiGalaxia no se duplica; lo propio del juego (qué tablas salen) debe poder ponerse.

Sustituye a Torres de la Galaxia en el mapa (mismo sitio). Torres no guardaba monedas ni progreso: no se pierde nada, pero comprobarlo. Lo que tenga Torres en otras piezas (registro, rutas, favoritos, «último juego», ajuste del profe) se reaprovecha con el id que ya existe si así no se pierde nada.
Quién juega: 19 alumnos de 3.º, portátiles SIN ratón (1366×657 primero; también 1280×585, 1536×730 y 390×844). Servidor de 512 MB.
Repositorio PÚBLICO: nada secreto; ni correos, nombres reales, PIN, configuración de Firebase ni modelos de IA en los archivos.
Commits locales con:
Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_018UMTYGqb2nLoGcRVHkNBip
SIN push ni publicar. Máquina con más trabajos: pocos procesos, cada orden por debajo de 2 minutos, </dev/null, parar solo lo propio por PID. DISCO CASI LLENO (2,9 GB): no copies los 84 MB más de una vez; nada de node_modules; borra lo temporal.
Carpeta: royale-igual/proyecto, rama royale-igual (desde salida-22, que ya trae Birds y los cofres comunes).
- 01-ene 12:42 UTC: enseñado avance de Royale (inicio y comparación). Cofres CON espera y tienda de fragmentos IGUAL (por «todo igual»); preguntado el tope de 300 monedas/día en su tienda.

## DECIDIDO POR EL DUEÑO (1-ene): «Sin tope» — MANDA SOBRE plan/MONEDAS.md
- La tienda de Royale NO tiene tope de gasto diario: se quita el de 300 monedas/día de MONEDAS.md (§8.2 y donde salga). Solo limita el saldo de la cuenta.
- Esto es del GASTO. El tope de monedas GANADAS al día de toda la web (1.500, rewards.grant) no cambia.
- Cofres CON espera y tienda con fragmentos, iguales que el original.

## DECIDIDO POR EL DUEÑO (1-ene, 2.ª tanda) — MANDA SOBRE LO ANTERIOR
1. **NOMBRE: «Operation Royale»** (antes «Multiplication Royale»). Cambiarlo en TODO lo que se ve: logo (también si es imagen), carga, menú, tutorial, título de la página, mapa de juegos, avisos, Panel del profe, tienda, documentos. Nombres internos (carpetas, claves, ids, `royale`) se quedan. El logo, con el mismo estilo que el original, solo cambia la palabra. NO generar con Higgsfield: hacerlo con letra/SVG o retocando la imagen. Que una prueba busque restos del nombre viejo en lo que se ve.
2. **Tienda común:** un apartado «Operation Royale» que lleva directo a la tienda de Royale (con su vuelta). La tienda propia de Royale se queda, con el mismo saldo.

## CLANES: DECIDIDO POR EL DUEÑO (1-ene): «Clanes propios y común»
- **Clan de la clase (común):** los 19 juntos; chat (frases y, si el profe lo activa, texto libre), misiones y planeta; suma jugando a cualquier juego.
- **Clanes de Royale (propios):** equipos dentro de la clase creados por alumnos, con las pantallas del original: donar cartas, retarse, guerras. Llegan con el en línea de Royale, no en la primera versión («Muy pronto» mientras).
- El chat de escribir, SOLO en el de la clase. En los de Royale, frases preparadas.
- El profe ve, cambia y borra los clanes de Royale y pasa a un alumno de un equipo a otro.
- Solo misma clase. Que en pantalla se distingan bien los dos.

## AVISO (13:56 UTC): lo publicado (main, /home/user/trivigalaxia) es ya la versión 22, commit 9a5c839d
Lleva arreglos de la salida 22 y «Seguir jugando» (último juego) que esta rama no tiene. En el CIERRE: unir `main` en royale-igual, subir VIEWS_VERSION a 23 y rehacer vistas-version y vistas-publicada (con la 22). Comprobar que «Seguir jugando» recuerda Operation Royale y que quien tenía Torres como último juego no se queda con un botón roto.

## Resuelto (1-ene, 16:3x UTC)
Duda 1 (profe): el dueño ya dijo «que la cuenta de profe tenga todo desbloqueado para enseñarlo», y hoy lo ha vuelto a dar por normal en Birds → en Operation Royale, con cuenta de profe, TODO ABIERTO (cartas, campos, modos, adornos), sin ganar ni gastar, con el tutorial a mano para verlo cuando quiera. Por hacer tras el cierre.
Duda 2 (Empezar de cero): preguntada.
Duda 2, DECIDIDA POR EL DUEÑO (1-ene): «Quitar a los alumnos» → el botón «Empezar de cero» no sale a los alumnos (y el servidor no lo acepta de ellos). Solo el profe puede hacerlo, para un alumno concreto, desde su panel, con doble aviso. Las monedas de una sola vez no se vuelven a cobrar.
