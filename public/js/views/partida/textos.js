// TriviGalaxia — textos de la pantalla de partida (frases cortas, cálidas, en español de España).

import { DIFFICULTIES, SOLO_MODES, ADVENTURE } from '/shared/constants.js';
import { fmtNumber, pick } from '/js/core/dom.js';
import { ladderIcon } from '/js/art/escalera.js';
import { line } from '/js/art/guias/frases/index.js';

/** Nombre del modo de cara al jugador («Campaña», nunca «Aventura»). */
export const modeName = (mode) => SOLO_MODES[mode]?.name ?? 'Partida';

/** Contrarreloj: lo más que puede durar la partida, en minutos. */
const MAX_MINUTES = SOLO_MODES.timeattack.maxSeconds / 60;

/** Lo que cambia el reloj: «+2 s», «−3 s», «+0,7 s»… o '' si no cambia. */
export function fmtDelta(ms) {
  const s = Math.round(Math.abs(ms ?? 0) / 100) / 10;
  return s ? `${ms > 0 ? '+' : '−'}${String(s).replace('.', ',')} s` : '';
}

/** Icono del arte para cada modo. */
export const MODE_ICONS = { classic: 'rayo', timeattack: 'cronometro', survival: 'corazon', ladder: 'flecha-arriba', adventure: 'aventura', daily: 'calendario', review: 'cerebro', homework: 'mochila', assignment: 'mochila' };

/**
 * Icono de un modo como nodo, para un Chip o una cabecera: el dibujo propio del modo si lo tiene (la Escalera estelar), o el
 * nombre del icono de siempre (que `Chip`, `Button` y `artIcon` ya saben pintar).
 */
export const modeIcon = (mode) => (mode === 'ladder' ? withClass(ladderIcon({ size: null }), 'icon-art') : (MODE_ICONS[mode] ?? 'jugar'));
const withClass = (el, cls) => { el.classList.add(cls); return el; };

/** «Planeta Númerix» → «Númerix». */
export const shortPlanet = (pack) => String(pack?.name ?? '').replace(/^Planeta\s+/i, '') || 'la galaxia';

/** Nombre del jefe de un planeta. */
export const bossName = (pack) => `Guardián de ${shortPlanet(pack)}`;

/** Título y regla de la partida para la tarjeta de «prepárate». */
export function introFor(game, pack) {
  const a = game.adventure;
  switch (game.mode) {
    case 'timeattack': return { title: '¡Contrarreloj!', text: `Tienes ${Math.round((game.clock?.totalMs ?? 60000) / 1000)} segundos. Cada acierto suma 2 segundos; cada fallo resta 3. Como mucho, ${MAX_MINUTES} minutos.` };
    case 'survival': return { title: '¡Supervivencia!', text: `Tienes ${game.maxLives ?? 3} vidas. Cada 5 aciertos sube la dificultad. ¿Hasta dónde llegas?` };
    case 'adventure':
      if (a?.boss) return { title: `¡${bossName(pack)}!`, text: `${game.total ?? ADVENTURE.bossQuestions} preguntas y ${game.maxLives ?? 3} vidas. ¡Tú puedes!` };
      return { title: `Nivel ${a?.level ?? ''} · ${pack?.name ?? 'Campaña'}`, text: `${game.total ?? ADVENTURE.questionsPerLevel} preguntas. Con 5 aciertos superas el nivel; con 8, ¡tres estrellas!` };
    case 'daily': return { title: 'Reto diario', text: `Las mismas ${game.total ?? 10} preguntas para todos. Hoy se juega sin comodines.` };
    case 'review': return { title: 'Repaso', text: 'Vuelven las preguntas que se te resistieron. ¡Esta vez salen!' };
    case 'homework': {
      const hw = game.homework, left = hw.totalQuestions - hw.answeredBefore;
      const text = hw.answeredBefore > 0 ? `¡Seguimos donde lo dejaste! Te ${left === 1 ? 'falta 1 pregunta' : `faltan ${left} preguntas`}. Sin reloj: piensa con calma.`
        : `${left} preguntas sin reloj: piensa con calma. Si paras, tus respuestas se guardan.`;
      return { title: hw.title, text };
    }
    default: return { title: game.trial ? 'Prueba del día' : 'Partida rápida', text: `${game.total ?? 10} preguntas. ¡Cuanto más rápido aciertes, más puntos!` };
  }
}

/** Frases de ánimo de Lumi. Con otro guía salen las suyas (docs/GUIAS.md §9). */
export const CHEERS = {
  start: ['¡Vamos allá!', '¡A por todas!', '¡Tú puedes!'],
  correct: ['¡Así se hace!', '¡Qué bien!', '¡Lo sabías!', '¡Toma ya!'],
  streak: ['¡Estás en racha!', '¡Imparable!', '¡Qué máquina!'],
  wrong: ['¡Casi! La próxima sale.', 'No pasa nada, ¡seguimos!', '¡Ánimo! Así se aprende.', 'Uy, por poco.'],
  timeout: ['¡Se nos fue el tiempo!', 'El reloj corre mucho, ¡ánimo!'],
  shield: ['¡El escudo te ha salvado!', '¡Otra oportunidad!'],
  lastLife: ['¡Última vida! Con calma.', 'Respira hondo. ¡Tú puedes!'],
  // en un torneo (docs/TORNEO.md §13.8)
  duel: ['¡Duelo de los buenos!', '¡Vais a brillar!', '¿Preparo las luces?'],
  lost: ['¡Qué bien has jugado!', 'Ha sido un duelo precioso.', '¡Choca esa antena!'],
  rally: ['Sigo contigo. Vamos paso a paso.', 'Cada duelo es una hoja en blanco.', 'Me encanta que sigas.'],
  crowd: ['¡Qué nervios! ¡Y no juego yo!', 'Aplaudo con las dos antenas.', '¡Vamos, vamos!'],
};
export const cheer = (kind) => line(kind, CHEERS[kind] ?? CHEERS.start);

/** Lo que sale un momento al fallar en los deberes: va cambiando y no dice «casi» si no ha sido por poco. */
const WRONG = ['Mira cómo es', 'Esta se resiste', 'Vamos a verla', 'Ahora la aprendes'];
export const cheerWrong = (number = 1) => WRONG[Math.max(0, number - 1) % WRONG.length];

/** «2 de 4 parejas» cuando al unir u ordenar está bien una parte (si no, null). `q`: la pregunta contestada. */
export function sharePart(q, result) {
  const n = (q?.t === 'match' ? q.left : q?.t === 'order' ? q.items : null)?.length;
  if (!n || result.correct || !(result.share > 0)) return null;
  const right = Math.round(result.share * n);
  return `${right} de ${n} ${q.t === 'match' ? 'parejas' : 'en su sitio'}`;
}

/** Título de la explicación tras responder (nunca humilla). `calm`: sin reloj (deberes); ahí, sin contestar es que se ha pasado. */
export function explainTitle(result, q, { calm = false } = {}) {
  const part = sharePart(q, result);
  if (part) return `${result.timedOut ? 'Se acabó el tiempo. ' : ''}${part}${result.points > 0 ? `: +${fmtNumber(result.points)}` : ''}`;
  if (result.near) return '¡Casi! Fíjate en cómo se escribe:';
  if (result.correct) return result.secondChance ? '¡A la segunda va la vencida!' : pick(['¡Correcto!', '¡Muy bien!', '¡Eso es!']);
  if (result.timedOut) return calm ? 'Sin contestar. Mira:' : 'Se acabó el tiempo. Mira:';
  if (['write', 'tap', 'clock', 'pay'].includes(q?.t)) return 'No pasa nada. Mira:';      // «¡Casi!», solo cuando de verdad ha faltado una letra; en un mapa, un reloj o un pago no hay «casi»
  return pick(['¡Casi! Mira:', '¡Por poco! Fíjate:', 'No pasa nada. Mira:']);
}

/** Aviso con gracia cuando la dificultad cambia. */
export function difficultyNotice(change, level, mode) {
  const name = DIFFICULTIES[level]?.name ?? '';
  if (change > 0 && level === 4) return mode === 'survival' ? '¡Nivel Experto! Preguntas para retarse. ¡A por ellas!' : '¡Increíble! Subimos a nivel Experto: preguntas para retarse.';
  if (change > 0) return mode === 'survival' ? `¡Sube la dificultad! Ahora: ${name}.` : `¡Vas genial! Subimos a nivel ${name}.`;
  return `Cogemos carrerilla: ahora, nivel ${name}.`;
}

const NO_FIFTY = { truefalse: 'en verdadero o falso', match: 'para unir parejas', order: 'para ordenar', write: 'si hay que escribir la respuesta', tap: 'para tocar el mapa', clock: 'para poner el reloj', pay: 'para pagar' };

/** Motivo por el que un comodín no se puede usar ahora (o null si se puede). */
export function powerupBlock(id, { game, question, busy }) {
  const p = game.powerups;
  if (!p.allowed) return 'En el reto diario no hay comodines.';
  if ((p.inventory?.[id] ?? 0) <= 0) return 'No te queda ninguno. Puedes conseguir más en la tienda.';
  if (!question || busy) return 'Espera a la siguiente pregunta.';
  if (p.usedOnQuestion || question.powerup) return 'Solo un comodín por pregunta.';
  if (p.remainingInGame <= 0) return 'Ya has usado los 3 comodines de esta partida.';
  if (id === 'freeze' && game.clock?.roomMs < 1000) return `Has llegado al tiempo máximo (${MAX_MINUTES} minutos): congelar ya no da más segundos.`;
  if (id === 'fifty' && question.t !== 'multiple') return `El 50/50 no vale ${NO_FIFTY[question.t] ?? 'en esta pregunta'}.`;
  if (id === 'fifty' && (question.eliminated?.length ?? 0) > 0) return 'Aquí ya hay opciones tachadas.';
  return null;
}
