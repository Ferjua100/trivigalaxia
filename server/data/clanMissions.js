// Las misiones de toda la clase (docs/CLAN.md §6). Aquí, qué piden y con qué se cuentan; cuándo entran, se rebajan y se pagan, en services/clanMissions.js.
//
//   slot     su hueco: hay una larga ('big') y una corta ('short') a la vez
//   per      meta de cada parte, por persona activa
//   parts    (ctx, groupId) => ids de sus partes al empezarla. Una parte es una llave de PARTS o el id de un planeta
//   gives    (evento, datos) => { [parte]: cuánto } o null      qué es una partida terminada lo dice gameOf(), también aquí
import { gameOf } from '../../shared/clan.js';
import { TRIVIA_NAME } from '../../shared/constants.js';

const PLANETS = 8;            // los de «La vuelta a la galaxia»
const NUMBERS = 'mates';      // Númerix: sus aciertos también son cuentas

const fixed = (...ids) => () => ids;
/** Los ocho planetas encendidos que tiene más gente de la clase; si empatan, en el orden del juego. */
function planetsOf(ctx, groupId) {
  const { packs, groups, control } = ctx.services, owners = new Map(control.activePacks().map(({ id }) => [id, 0]));
  for (const userId of groups.memberIds(groupId)) for (const id of packs.ownedIds(userId)) if (owners.has(id)) owners.set(id, owners.get(id) + 1);
  return [...owners].sort((a, b) => b[1] - a[1]).slice(0, PLANETS).map(([id]) => id);
}

/** En este orden entran la primera vez. */
export const CLAN_MISSIONS = Object.freeze([
  { id: 'triatlon', slot: 'big', name: 'Triatlón de juegos', per: 1, parts: fixed('trivial', 'crosswords', 'classics'), gives: (type, d) => { const game = gameOf(type, d); return game && { [game]: 1 }; } },
  { id: 'galaxia', slot: 'big', name: 'La vuelta a la galaxia', per: 1.5, parts: planetsOf, gives: (type, d) => (type === 'answer' && d.correct ? { [d.packId]: 1 } : null) },
  { id: 'cabeza', slot: 'short', name: 'Cabeza y cartas', per: 15, parts: fixed('calc'), gives: (type, d) => ((type === 'calc_answer' && d.ok) || (type === 'answer' && d.correct && d.packId === NUMBERS) ? { calc: 1 } : null) },
  { id: 'repaso', slot: 'short', name: 'Repaso en equipo', per: 2, parts: fixed('review'), gives: (type, d) => (type === 'review_done' && d.cleared ? { review: d.cleared } : null) },
].map(Object.freeze));
export const MISSION_SLOTS = Object.freeze(['big', 'short']);
/** Lo que puede sumar en alguna, además de las partidas terminadas (GAME_ENDS). */
export const MISSION_EVENTS = Object.freeze(['answer', 'calc_answer', 'review_done']);

/** Dónde se hacen cuentas, por orden: [modo del Panel, pantalla]. */
const CALC_PLACES = [['cards', '#/clasicos/cartas/crear'], ['birds', '#/birds'], ['torres', '#/torres']];
const calcPlace = (control) => CALC_PLACES.find(([mode]) => control.isModeOn(mode) && (mode !== 'cards' || control.isModeOn('classics')))?.[1] ?? (control.isPackOn(NUMBERS) ? `#/planeta/${NUMBERS}` : null);
/** Cómo se llama cada parte y adónde lleva. `href` null: ahora está apagada. */
const PARTS = {
  trivial: { label: TRIVIA_NAME, href: () => '#/jugar' },
  crosswords: { label: 'Crucigramas', href: ({ control, crosswordContent }) => (control.isModeOn('crosswords') && crosswordContent?.available ? '#/crucigramas' : null) },
  classics: { label: 'Clásicos', href: ({ control }) => (control.isModeOn('classics') && ['cards', 'chess', 'draw'].some(control.isModeOn) ? '#/clasicos' : null) },
  review: { label: 'Preguntas que ahora os salen', href: ({ control }) => (control.isModeOn('review') ? '#/repaso' : null) },
  calc: { label: 'Operaciones bien hechas', href: ({ control }) => calcPlace(control) },
};
/** @returns {{ label: string, href: string|null }} */
export function partInfo(services, id) {
  if (Object.hasOwn(PARTS, id)) return { label: PARTS[id].label, href: PARTS[id].href(services) };
  const pack = services.packs.get(id);
  return { label: pack?.name ?? id, href: pack && services.control.isPackOn(id) ? `#/planeta/${id}` : null };
}
