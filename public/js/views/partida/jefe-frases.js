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
};
/** @param {'intro'|'won'|'none'} when al entrar, al ganarle o si no se le ha dado ni un golpe @returns {string|undefined} */
export const bossLine = (pack, when, { total } = {}) => BOSS_LINES[pack?.id]?.[when]?.(total);
