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
};
/** @param {'intro'|'won'|'none'} when al entrar, al ganarle o si no se le ha dado ni un golpe @returns {string|undefined} */
export const bossLine = (pack, when, { total } = {}) => BOSS_LINES[pack?.id]?.[when]?.(total);
