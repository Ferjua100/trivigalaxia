// EL CLAN DE LA CLASE (docs/CLAN.md): los números, los escudos, los nombres y las cuentas que usan el servidor y la pantalla.
//
// Ojo: no es lo mismo que los clanes de Operation Royale (shared/royale/…), que son equipos dentro de una clase y solo viven en ese juego. En pantalla, este es
// siempre «el clan de la clase» o «mi clan»; aquellos, «clanes de Operation Royale».

/** Las puertas que mira services/clanAccess.js, por orden, y lo que le falta a quien no pasa (§3.1). */
export const CLAN_GATES = Object.freeze(['off', 'member', 'waiting', 'welcome', 'online']);

export const CLAN = Object.freeze({
  /** §5. `perStep[paso]` × personas activas, es lo que cuesta cada paso; acabada la lista, `after`. Son los números que usará el planeta cuando llegue. */
  energy: Object.freeze({
    minAnswers: 5, minBirds: 3, lessonsOfOne: 5, perWeek: Object.freeze([5, 4, 3, 2, 1]), activeDays: 35, minPeople: 4, maxShare: 0.5, nudgeDays: 14, keepDays: 35, showEvery: 5, after: 14,
    perStep: Object.freeze([1.5, 3, 4, 4.5, 5, 5, 5.5, 6, 6, 6.5, 7, 7, 7.5, 7.5, 8, 8, 8.5, 8.5, 9, 9, 9, 9.5, 9.5, 10, 10, 10, 10, 10.5, 10.5, 10.5, 11, 11, 11, 11, 11.5, 11.5, 11.5, 11.5, 12, 12, 12, 12, 12, 12.5, 12.5, 12.5, 12.5, 13, 13, 13, 13, 13]),
  }),
  /** El borde del escudo, por el nivel del clan (§4). Son los niveles en los que el planeta tendrá 5 y 15 tierras. */
  shieldAt: Object.freeze({ gold: 7, crystal: 36 }),
  /** §6. Las cuatro misiones, en server/data/clanMissions.js. */
  missions: Object.freeze({ coins: 40, paidPerWeek: 2, shareTimes: 3, easeAfterDays: 14, ease: 0.25, easeHalfAfterDays: 35, easeHalf: 0.5 }),
  /** §4. `minVotes`: con menos papeletas no se enseña el recuento, y elige el profe. `offer`: entre cuántos de los más votados se le propone elegir. */
  vote: Object.freeze({ picks: 3, minVotes: 3, offer: 3 }),
  chat: Object.freeze({
    ownReady: true,       // §9.1: el filtro pasa ENTERO el anexo B (tests/unit/clan-filtro-casos.test.js). En false, «También su texto» ni sale ni se puede encender
    chars: 100, page: 50, seeDays: 7, keepDays: 30, keepMarkedDays: 60, keepOpenDays: 180, maxPerClass: 5000, perDay: 40,
    burst: Object.freeze({ n: 6, ms: 30_000 }), gap: Object.freeze({ min: 3_000, max: 20_000, perWriter: 3_000, windowMs: 120_000 }), sameMs: 60_000,
    emotes: Object.freeze({ n: 4, ms: 20_000 }), greetingMs: 600_000, mergeMs: 60_000, card: Object.freeze({ open: 1, n: 3, ms: 600_000, aloneMs: 180_000 }),
    hideAt: 2, hidesPerDay: 3, quits: 3, unseenDays: 7, unseenInHolidays: false, remindDays: 5, tickMs: 15_000, dotMs: 10_000, readMs: 5_000,
    hours: Object.freeze({ kind: 'slots', holidays: false, slots: Object.freeze([Object.freeze({ days: Object.freeze([1, 2, 3, 4, 5]), from: '17:00', to: '20:00' })]) }), maxSlots: 6, minuteStep: 15,
  }),
});

/** El de salida: con él nace cada clan, hasta que la clase vote. */
export const DEFAULT_SHIELD = 'estrella-noche';

const shield = (id, shape, back) => { const [figure, color] = id.split('-'); return Object.freeze({ id, figure, color, shape, back }); };
/** Los 24 que se votan (§4): figura-color, forma y fondo. Los dibuja public/js/art/clan/escudo.js. Un id publicado no se cambia nunca. */
export const SHIELDS = Object.freeze([
  ['tortuga-cielo', 'clasico', 'olas'], ['zorro-brasa', 'puntas', 'rayos'], ['buho-noche', 'redondo', 'liso'], ['cohete-uva', 'estandarte', 'banda'], ['faro-aurora', 'hexagono', 'olas'], ['volcan-sol', 'puntas', 'montes'],
  ['pulpo-uva', 'flor', 'olas'], ['planeta-noche', 'redondo', 'rayos'], ['brujula-bosque', 'clasico', 'partido'], ['robot-rosa', 'hexagono', 'liso'], ['arbol-aurora', 'clasico', 'montes'], ['telescopio-sol', 'estandarte', 'banda'],
  ['zorro-bosque', 'flor', 'montes'], ['tortuga-rosa', 'redondo', 'rayos'], ['cohete-cielo', 'puntas', 'rayos'], ['buho-aurora', 'hexagono', 'partido'], ['robot-noche', 'clasico', 'banda'], ['faro-brasa', 'estandarte', 'liso'],
  ['planeta-cielo', 'flor', 'olas'], ['volcan-uva', 'hexagono', 'rayos'], ['pulpo-sol', 'clasico', 'liso'], ['arbol-bosque', 'redondo', 'rayos'], ['brujula-noche', 'puntas', 'olas'], ['telescopio-uva', 'flor', 'montes'],
].map((one) => shield(...one)));
const SHIELDS_BY_ID = new Map([...SHIELDS, shield(DEFAULT_SHIELD, 'clasico', 'liso')].map((one) => [one.id, one]));
/** El escudo con ese id; el de salida si no hay, o si es de una versión que aquí no se conoce. */
export const shieldOf = (id) => SHIELDS_BY_ID.get(id) ?? SHIELDS_BY_ID.get(DEFAULT_SHIELD);

/** Los 24 nombres que se votan (§4). Evitan los de los guías, los equipos y las personas. Nada de ballenas: «ballena azul» es el nombre de un reto dañino. */
export const NAMES = Object.freeze([
  ['zorro-estelar', 'Zorro Estelar'], ['faro-del-cielo', 'Faro del Cielo'], ['luna-valiente', 'Luna Valiente'], ['siete-estrellas', 'Siete Estrellas'], ['tortuga-galactica', 'Tortuga Galáctica'], ['volcan-dormido', 'Volcán Dormido'],
  ['buho-nocturno', 'Búho Nocturno'], ['aurora', 'Aurora'], ['meteoro', 'Meteoro'], ['pulpo-curioso', 'Pulpo Curioso'], ['robot-sonador', 'Robot Soñador'], ['orbita', 'Órbita'],
  ['brujula-loca', 'Brújula Loca'], ['eclipse', 'Eclipse'], ['marea-lunar', 'Marea Lunar'], ['constelacion', 'Constelación'], ['planeta-secreto', 'Planeta Secreto'], ['rayo-verde', 'Rayo Verde'],
  ['nebulosa', 'Nebulosa'], ['gran-telescopio', 'Gran Telescopio'], ['astro-feliz', 'Astro Feliz'], ['bosque-lunar', 'Bosque Lunar'], ['cohete-rojo', 'Cohete Rojo'], ['isla-flotante', 'Isla Flotante'],
].map(([id, name]) => Object.freeze({ id, name })));
const NAMES_BY_ID = new Map(NAMES.map((one) => [one.id, one.name]));
/** Cómo se llama: el elegido o, hasta entonces, «Clan de 4.º B». Junto al nombre va siempre el de la clase. */
export const clanName = (nameId, className) => NAMES_BY_ID.get(nameId) ?? `Clan de ${className}`;
export const isShield = (id) => SHIELDS.some((one) => one.id === id);
export const isName = (id) => NAMES_BY_ID.has(id);

/** El nivel que se ve: los pasos completados más uno. Solo sube. */
export const levelOf = (step) => step + 1;
/** 'silver' | 'gold' | 'crystal', por el nivel que se ve. */
export const borderOf = (level) => (level >= CLAN.shieldAt.crystal ? 'crystal' : level >= CLAN.shieldAt.gold ? 'gold' : 'silver');

/**
 * ¿Es haber terminado una partida? Único filtro para la energía y las misiones (§5.1): cualquier juego de hoy, y cuenta terminar, no acertar ni ganar.
 * @param {string} type  evento de server/services/events.js  @param {object} d  sus datos
 * @returns {null | 'trivial' | 'crosswords' | 'classics' | 'birds' | 'royale'} la familia, o null si no cuenta
 */
export function gameOf(type, d) {
  switch (type) {
    // Todo el Trivial, solo o en línea, con los deberes, El Gran Viaje y el torneo. Con menos de 5 respuestas se conseguía todo lo de la semana en un minuto
    case 'game_end': return !d.expired && d.total >= CLAN.energy.minAnswers ? 'trivial' : null;
    // Repetido, solo si lo ha puesto de verdad: la mitad por sí mismo (earnsPrize de shared/crosswords)
    case 'crossword_done': case 'crossword_task': return d.first || d.own * 2 >= d.rows ? 'crosswords' : null;
    case 'crossword_online': return 'crosswords';
    case 'classic_end': return 'classics';      // cartas, ajedrez, dibuja y el torneo de ajedrez: solo se emite en partidas de verdad
    case 'chess_learn': return d.kind === 'lesson' || d.n % CLAN.energy.lessonsOfOne === 0 ? 'classics' : null;      // los retos de una jugada, de cinco en cinco
    // ganada contestando, o con tantas respuestas como pájaros tiene el nivel más corto: dejarse perder sin contestar no es jugar
    case 'birds_run': return d.acabada && d.bien + d.mal >= (d.gana ? 1 : CLAN.energy.minBirds) ? 'birds' : null;
    case 'royale_end': return d.rendida ? null : 'royale';
    default: return null;
  }
}
/** Los eventos que puede mirar gameOf(): a estos hay que apuntarse. */
export const GAME_ENDS = Object.freeze(['game_end', 'crossword_done', 'crossword_task', 'crossword_online', 'classic_end', 'chess_learn', 'birds_run', 'royale_end']);
