// Frases propias de algunos guardianes (planeta → al entrar, al ganarle, si no se le ha dado ni un golpe). En su propio archivo y no en textos.js:
// una pestaña abierta con la versión anterior puede tener ya textos.js en memoria, y pedirle un nombre nuevo no enlazaría (docs/CLIENT.md §4.10 quater).

/** Lo que dicen los guardianes que tienen frases suyas; los demás, las de siempre (partida/jefe.js). */
const BOSS_LINES = {
  relojes: {
    intro: (n) => `¡Riiing! ¡Llegas justo a tiempo! Tic, tac, tic, tac… Tengo ${n} preguntas dando vueltas en la esfera.`,
    won: () => '¡Me has dejado sin cuerda! Desde hoy, en Tictac la hora la das tú.',
    none: () => '¡Tic, tac! No hay prisa: cuando des otra vuelta, aquí me encuentras.',
  },
  dinero: {
    intro: (n) => `¡Clin, clin! He ahorrado ${n} preguntas, moneda a moneda. ¿A que no me vacías?`,
    won: () => '¡Me has dejado sin una sola pregunta! Cuida bien de Hucha, que vale un tesoro.',
    none: () => '¡Clin, clin! Sigo llena de preguntas. Guarda fuerzas y vuelve cuando quieras.',
  },
  laboratorio: {
    intro: (n) => `¡Blup, blup! Todo listo para el experimento: ${n} preguntas burbujeando. ¿Qué crees que pasará?`,
    won: () => '¡Experimento terminado, y yo sin una gota! Probeta se queda en las mejores manos.',
    none: () => '¡Blup! A la primera no sale ni el mejor experimento. Piensa qué cambiarías y vuelve a probar.',
  },
  monumentos: {
    intro: (n) => `¡Alto ahí! Llevo siglos en pie y nadie cruza mi puerta sin contestar ${n} preguntas.`,
    won: () => '¡Puertas abiertas! Toma la llave de Maravilla y cuídala bien: lo antiguo es de todo el mundo.',
    none: () => '¡No se me ha movido ni una piedra! Las grandes obras se hacen poco a poco: vuelve cuando quieras.',
  },
  superheroes: {
    intro: (n) => `¡Tachán! Aquí está el Guardián de Súper, con una pesa de mil kilos y ${n} preguntas. ¿Puedes con todo?`,
    won: () => '¡Vale, vale, la pesa era de cartón! Toma mi capa: Súper ya tiene quien lo cuide.',
    none: () => '¡Ni una arruga en la capa! Los héroes también entrenan: vuelve cuando quieras.',
  },
  magia: {
    intro: (n) => `¡Nada por aquí, nada por allá…! ¡Y ${n} preguntas en la manga! A ver si me pillas el truco.`,
    won: () => '¿Flores? ¡Si yo quería un trueno! Me has pillado todos los trucos: Hechizo es tuyo.',
    none: () => '¡Chas! Ni un solo truco descubierto. Los magos ensayan mil veces: prueba otra vez cuando quieras.',
  },
  cine: {
    intro: (n) => `¡Shhh, que se apagan las luces! Hoy pongo ${n} preguntas y de aquí nadie se levanta antes del final.`,
    won: () => '¡Fin! Me has dejado plegada. Te guardo el mejor sitio: el del centro.',
    none: () => '¡Descanso! Ve a por palomitas y luego vemos la segunda parte.',
  },
  videojuegos: {
    intro: (n) => `¡Pip, pip! Nivel del guardián. Traigo ${n} preguntas, todas bien colocadas. ¿Empezamos?`,
    won: () => '¡Piiiu! Me has descolocado hasta la última pieza. ¡Nivel superado!',
    none: () => '¡Pop! Las tengo todas en su sitio. Prueba otra vez, que aquí no se acaban las vidas.',
  },
  musica: {
    intro: (n) => `¡Chist! Soy el Guardián de Compás y llevo el ritmo con la barriga. Tengo ${n} preguntas. ¡Un, dos, tres y…!`,
    won: () => '¡Bravo, bravísimo! Me has parado el metrónomo. La batuta es tuya: ahora diriges tú.',
    none: () => '¡No he perdido ni un compás! Afina las orejas y vuelve cuando quieras: habrá bis.',
  },
  personajes: {
    intro: (n) => `¡Pasa, pasa, cuelga el abrigo! Tengo ${n} preguntas en los ganchos y no me acuerdo de quién es cada una.`,
    won: () => '¡Todo devuelto a su dueño! Qué ligereza… Toma este gancho: es para tu sombrero.',
    none: () => '¡No se me ha caído ni una gorra! Fíjate bien en las pistas y vuelve cuando quieras.',
  },
  futbol: {
    intro: (n) => `¡Alto ahí! Soy el Guardián de Golazo, con los guantes más grandes del espacio. ¡A ver si me metes ${n} preguntas!`,
    won: () => '¡Golazo por toda la escuadra! Desde esta red te aplaudo: el planeta es tuyo.',
    none: () => '¡Las he parado todas! Coge carrerilla y vuelve a tirar cuando quieras.',
  },
  libros: {
    intro: (n) => `¡Achís! Cuánto polvo. Tengo ${n} preguntas entre las hojas, y nadie ha llegado nunca a mi última página.`,
    won: () => '¡La última página! Creía que no la vería nadie. Desde hoy, el final lo escribes tú.',
    none: () => '¡Te has quedado en el prólogo! Te guardo el sitio con la cinta: vuelve cuando quieras.',
  },
  fiesta: {
    intro: (n) => `¡Pasen y vean! Soy el Guardián de Fiesta y escondo ${n} preguntas detrás del antifaz. ¡Que suene el tambor!`,
    won: () => '¡Lluvia de confeti para ti! Me quito el antifaz: la fiesta es tuya.',
    none: () => '¡Sigo con el antifaz puesto! La fiesta no se acaba: vuelve a bailar cuando quieras.',
  },
};
/** @param {'intro'|'won'|'none'} when al entrar, al ganarle o si no se le ha dado ni un golpe @returns {string|undefined} */
export const bossLine = (pack, when, { total } = {}) => BOSS_LINES[pack?.id]?.[when]?.(total);
