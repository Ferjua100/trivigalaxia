// TriviGalaxia · Modo torneo · LA COPA GALAXIA: sus constantes y lo que alarga el torneo (docs/TORNEO.md §24). ./online.js lo repite entero.
//
// Va en su propio archivo por las pestañas abiertas desde antes de una actualización (docs/CLIENT.md §4.10 quater). La pestaña «Torneo» del Modo clase les
// llega nueva, con lo que arrastra (reglas.js, entre otros), y se encuentra en memoria el online.js de antes: pedirle por su nombre algo que no tenía dejaría
// el Modo clase sin abrir. Por eso reglas.js y esas pantallas piden lo de la Copa aquí, y aquí no se importa nada.

/**
 * La final por equipos, para que juegue toda la clase: quien ha ganado cada copa lleva uno. No es una de CUPS: ni se reparte, ni se sortea.
 *   client      desde qué TOURNAMENT_CLIENT se sabe pintar          minPeople, minTeams   con menos no se juega
 *   perTeam     ni con menos personas por equipo, contando a quien lo lleva: la luz del equipo sería la común desde la primera pregunta (minCrew)
 *   half        qué parte del equipo tiene que acertar para que se encienda su luz, sin contar a quien lo lleva
 *   minCrew     con menos en algún equipo, esa luz sería la de personas concretas: es la misma para todos (reglas.js, teamLights)
 *   likely      lo que se cuenta que acierta quien mejor va en el orden interno y quien peor va: solo para repartir (reglas.js, makeTeams)
 *   tries, near de cuántos repartos se elige, y cuántas luces por pregunta pueden separarse para que den igual
 */
export const GALAXY = Object.freeze({
  id: 'galaxia', name: 'Copa Galaxia', kinds: Object.freeze(['class']), client: 2, minPeople: 8, minTeams: 2, perTeam: 4, half: 0.5, minCrew: 3,
  likely: Object.freeze({ best: 0.9, worst: 0.55 }), tries: 6, near: 0.03,
});

/** Lo que alarga el torneo, sin redondear: los equipos, las preguntas, el desempate de una de cada tres y su escena en la ceremonia (§24.2). */
const MINUTES = Object.freeze({ 5: 2.6, 3: 1.9 });
export const galaxyMinutes = ({ questions, difficulty = 2, calm = false, short = false }) => MINUTES[questions] * (difficulty === 1 ? 1.19 : 1) * (calm ? 1.03 : 1) - (short ? 0.2 : 0);
