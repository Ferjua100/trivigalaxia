// Modo torneo · ELEGIR LAS PREGUNTAS (docs/TORNEO.md §4.2, §5.4 y §5.5): tandas, cortas y largas, reservas para desempatar, Dos rumbos y cada cual a su
// nivel. El torneo elige una vez por ronda; a cada sala le va su copia, con las cortas en otro orden.
//
// De `tour` lee config.packIds, kind, difficulty, ownLevel, plan, capacity, round, used y people (grade, formats, conn, left, picked). Escribe solo en
// `tour.used` (al final, lo más nuevo) y en `tour.bank`, que es suyo:
//   bank    { asked: [ids de esta parte], lastType, hunt: { 2: [q] }, rounds: [{ n, slots, seen: { t4: [ids] } }] }
//   puesto  { q } o, a niveles, { q, by: { 1: q, 3: q } }: del mismo planeta y tipo. `q`, la del nivel más bajo
//   ronda   { batches: [{ shorts: [puesto], longs: [puesto] }], longAt: [2], spare: [puesto, puesto], rumbos: null | [{ packs: { espacio: [puesto × 4] }, common: [puesto × 2] }] }
import { BATCHES, HUNT, SPECIALS } from '../../../shared/torneo/online.js';
import { boardDifficulty } from '../../../shared/tablero/online.js';
import { isNewFormat } from '../../../shared/formats.js';

const LONG_TYPES = Object.freeze(['match', 'order', 'write', 'tap', 'clock', 'pay']);
/** «Todas las que haya»: pickQuestions las da ya barajadas y, con relleno, primero las de la dificultad pedida. */
const ALL = 1_000_000;
const DEFAULT_LEVEL = 2;
const NO_MATCH_FROM = 3;                                            // en Difícil y Experto no se une
const RUMBOS = Object.freeze({ pack: 4, common: 2, packs: 3 });     // por tanda
const COUNT_FOR_MS = 5_000;                                         // lo que vale una cuenta: la espera la pide a cada cambio
/** Dónde van las largas (§4.2 y §4.7). */
const longPlaces = (questions, special) => (special === 'dos-rumbos' ? [] : special === 'manos' && questions === 5 ? [1, 3] : [Math.floor(questions / 2)]);
/** Las preguntas de un puesto. */
const allOf = ({ q, by }) => (by ? Object.values(by) : [q]);

export function createQuestions(hub) {
  const { ctx } = hub, counts = new Map();
  const services = () => ctx.services;

  // ───────── de dónde salen ─────────

  /** El nivel de alguien en este torneo: el de su curso o, sin curso, Media. */
  const levelOf = (tour, person) => (tour.ownLevel ? services().control.effectiveDifficulty(Number.isInteger(person?.grade) ? boardDifficulty(person.grade) : DEFAULT_LEVEL) : tour.difficulty);
  const players = (tour) => [...tour.people.values()].filter((person) => !person.left);
  /** Los niveles que hacen falta, del más bajo al más alto. */
  const levelsOf = (tour) => (tour.ownLevel ? [...new Set(players(tour).map((person) => levelOf(tour, person)))].sort((a, b) => a - b) : [tour.difficulty]);
  const bankOf = (tour) => (tour.bank ??= { asked: [], lastType: null, hunt: null, rounds: [] });
  /** El nivel de formatos más bajo de todas las pestañas del torneo: una larga la tienen que saber pintar todas. */
  const formatsOf = (tour) => { const known = players(tour).map((person) => person.conn?.formats ?? person.formats).filter(Number.isFinite); return known.length ? Math.min(...known) : 0; };

  /** Las preguntas que se pueden usar, por orden: de esa dificultad y sin usar; de esa dificultad, las usadas hace más tiempo (2.ª parte de una Sesión); las de relleno. */
  function pool({ packIds, difficulty, asked = [], used = [], type = null, formats = 0, fill = false }) {
    const base = { userId: null, running: true, sounds: false, fill, fillOnly: services().control.difficultyLimit(), packIds, difficulty, excludeIds: asked };
    const found = services().questions.pickQuestions(type ? { ...base, count: ALL, type, mix: false, formats } : { ...base, count: ALL, formats: 0 });
    const age = new Map([...used].map((id, i) => [id, i + 1])), far = (q) => Math.abs(q.d - difficulty);
    return found.sort((a, b) => far(a) - far(b) || (age.get(a.id) ?? 0) - (age.get(b.id) ?? 0));
  }
  /** Cuántas hay en total, sin mirar las ya usadas. Se guarda unos segundos. */
  function countOf(options) {
    const key = JSON.stringify([options.packIds, options.difficulty, options.type ?? null, options.formats ?? 0, options.fill ?? false]), now = ctx.now(), had = counts.get(key);
    if (had && now - had.at < COUNT_FOR_MS && now >= had.at) return had;
    if (counts.size > 200) counts.clear();
    const list = pool(options), others = new Map();
    for (const { d } of list) if (d !== options.difficulty) others.set(d, (others.get(d) ?? 0) + 1);
    const found = { at: now, count: list.length, other: [...others].sort((a, b) => Math.abs(a[0] - options.difficulty) - Math.abs(b[0] - options.difficulty) || b[1] - a[1])[0]?.[0] ?? null };
    counts.set(key, found);
    return found;
  }
  const ageOf = (tour, { id }) => [...tour.used].indexOf(id);
  const longTypes = (difficulty) => LONG_TYPES.filter((type) => type !== 'match' || difficulty < NO_MATCH_FROM);

  // ───────── cuántas tandas caben ─────────

  /** Cortas de una ronda normal y de la Gran Final. */
  const perRound = (questions, batches) => batches * questions + BATCHES.spare;
  const forFinal = (questions) => questions + BATCHES.spare;
  /** Lo que se guarda para el final: la Gran Final y, si el torneo la lleva y es su última parte, la Copa Galaxia. */
  const atTheEnd = (tour, { questions }) => forFinal(questions) * (tour.config.galaxy && tour.leg.n >= tour.leg.of ? 2 : 1);
  /** Rondas que quedan sin contar la Gran Final. */
  const roundsIn = (plan) => plan.roundsLeague + plan.roundsCup - 1;

  /**
   * Cuántas tandas caben en todo el torneo, contando sin relleno (§5.4). Para la espera y al empezar.
   * @param {{ people: object[], plan: { roundsLeague: number, roundsCup: number, questions: number }, difficulty?: number }} o
   * @returns {{ batches: 0|1|2|3, fill: null|number, longs: number }} 0: no hay bastantes · fill: de qué dificultad se completa · longs: largas por tanda, 0 a 2
   */
  function capacity(tour, { people, plan, difficulty = tour.difficulty }) {
    const { packIds } = tour.config;
    if (!packIds.length) return { batches: 0, fill: null, longs: 0 };
    const lowest = tour.ownLevel && people?.length ? Math.min(...people.map((person) => levelOf(tour, person))) : difficulty, options = { packIds, difficulty: lowest };
    const need = (batches) => roundsIn(plan) * perRound(plan.questions, batches) + atTheEnd(tour, plan), { count } = countOf(options);
    let batches = BATCHES[tour.kind], fill = null;
    while (batches > 0 && need(batches) > count) batches--;
    if (!batches) {
      const filled = countOf({ ...options, fill: true });
      if (filled.count < need(1)) return { batches: 0, fill: null, longs: 0 };
      [batches, fill] = [1, filled.other];
    }
    const formats = formatsOf(tour), types = longTypes(lowest).map((type) => countOf({ ...options, type, formats }).count), all = types.reduce((sum, n) => sum + n, 0);
    const longs = all >= 2 * batches + roundsIn(plan) - 1 && all >= 2 ? 2 : all > 0 ? 1 : 0;
    return { batches, fill, longs };
  }

  /**
   * Los planetas que se pueden ofrecer en Dos rumbos: los que tienen cortas para una tanda. Un paquete de profe puede ser todo de tocar, de reloj o de
   * pagar, y esas van en medio de los duelos, nunca aquí. @returns {string[]}
   */
  const offerable = (tour) => tour.config.packIds.filter((id) => countOf({ packIds: [id], difficulty: levelsOf(tour)[0] ?? DEFAULT_LEVEL, fill: true }).count >= RUMBOS.pack);

  // ───────── elegir ─────────

  /** Quien elige para una ronda: aparta lo que da para que no salga dos veces. */
  function chooser(tour) {
    const bank = bankOf(tour), levels = levelsOf(tour), [lowest = tour.difficulty] = levels, formats = formatsOf(tour);
    const list = (difficulty, more = {}) => pool({ packIds: tour.config.packIds, asked: bank.asked, used: tour.used, difficulty, ...more });
    const take = (slot) => { for (const { id } of allOf(slot)) if (!bank.asked.includes(id)) { bank.asked.push(id); tour.used.delete(id); tour.used.add(id); } return slot; };
    return {
      lowest,
      /** Cuántas quedan, sin relleno. */
      left: (more) => list(lowest, more).length,
      /** `count` puestos, o los que haya. Con varios niveles, cada cual la suya; si a alguien le falta la de ese planeta y tipo, la misma para todos. */
      slots(count, { type = null, packIds = tour.config.packIds, fill = !type } = {}) {
        const more = { packIds, type, formats, fill }, first = list(lowest, more).slice(0, count);
        // El torneo ha crecido (más rondas de las contadas) y no llega: se repiten las más antiguas.
        if (fill && first.length < count) first.push(...pool({ packIds, used: tour.used, difficulty: lowest, fill }).filter(({ id }) => !first.some((one) => one.id === id)).sort((a, b) => ageOf(tour, a) - ageOf(tour, b)).slice(0, count - first.length));
        if (levels.length === 1) return first.map((q) => take({ q }));
        const others = levels.slice(1).map((level) => [level, list(level, { ...more, fill: false })]), out = [];
        for (const q of first) {
          const by = { [lowest]: q };
          for (const [level, those] of others) { const at = those.findIndex((one) => one.packId === q.packId && one.t === q.t && one.id !== q.id); if (at >= 0) [by[level]] = those.splice(at, 1); }
          out.push(take(Object.keys(by).length === levels.length ? { q, by } : { q }));
        }
        return out;
      },
      /** Los tipos de larga con preguntas, y cuántas. El de la ronda anterior, solo si no hay otro. */
      types: () => longTypes(lowest).map((type) => ({ type, count: list(lowest, { type, formats }).length })).filter(({ count }) => count > 0),
    };
  }

  /**
   * Las largas de una ronda: del mismo tipo en todas las tandas. Si no hay una para cada tanda, dos tandas comparten la suya: mejor eso que una ronda sin
   * largas. @returns {object[][]} una lista por sitio, con una larga por tanda o menos
   */
  function longSlots(tour, choose, places, batches) {
    const out = [];
    for (let i = 0; i < places; i++) {
      const bank = bankOf(tour), types = choose.types(), enough = types.filter(({ count }) => count >= batches), from = enough.length ? enough : types.filter(({ count }) => count === Math.max(...types.map((one) => one.count)));
      if (!from.length) break;
      const fresh = from.filter(({ type }) => type !== bank.lastType), { type } = hub.rng.pick(fresh.length ? fresh : from);
      bank.lastType = type;
      out.push(choose.slots(batches, { type }));
    }
    return out;
  }

  /** Cortas aparte para Cazaluces: las que sobren después de contar todo el torneo. */
  function huntOf(tour, choose, batches) {
    const { plan, kind } = tour, want = kind === 'class' ? HUNT.apartClass : HUNT.apartFriends, spare = choose.left() - roundsIn(plan) * perRound(plan.questions, batches) - atTheEnd(tour, plan);
    const out = {};
    for (const slot of choose.slots(Math.max(0, Math.min(want, spare)), { fill: false })) for (const level of levelsOf(tour)) (out[level] ??= []).push(slot.by?.[level] ?? slot.q);
    return out;
  }

  /**
   * Las preguntas de una ronda, para openRound u openFinal. Las apunta como usadas.
   * @param {{ tour: object, step: { kind: string, special: string|null }, duels: object[], used?: Set<string>, offer?: string[]|null }} o offer: los planetas de Dos rumbos
   */
  function forRound({ tour, step, offer = null }) {
    const { plan } = tour, { questions } = plan, choose = chooser(tour), bank = bankOf(tour);
    if (step.kind === 'final') {
      const slots = choose.slots(forFinal(questions));
      return keep(tour, { batches: [{ shorts: slots.slice(0, questions), longs: [] }], longAt: [], spare: slots.slice(questions), rumbos: null });
    }
    const special = SPECIALS.includes(step.special) ? step.special : null, later = Math.max(0, roundsIn(plan) - (tour.round ?? 1));
    let batches = Math.max(1, Math.min(BATCHES[tour.kind], tour.capacity?.batches || 1));
    const left = choose.left(), fits = (n) => left >= (later + 1) * perRound(questions, n) + atTheEnd(tour, plan);
    while (batches > 1 && !fits(batches)) batches--;
    bank.hunt ??= huntOf(tour, choose, batches);
    if (special === 'dos-rumbos') {
      const packs = (offer?.length ? offer : hub.rng.sample(tour.config.packIds, Math.min(RUMBOS.packs, tour.config.packIds.length)));
      while (batches > 1 && packs.some((id) => choose.left({ packIds: [id] }) < batches * RUMBOS.pack)) batches--;
      const rumbos = Array.from({ length: batches }, () => ({ packs: Object.fromEntries(packs.map((id) => [id, choose.slots(RUMBOS.pack, { packIds: [id] })])), common: choose.slots(RUMBOS.common) }));
      return keep(tour, { batches: [], longAt: [], spare: choose.slots(BATCHES.spare), rumbos });
    }
    const places = longPlaces(questions, special), longs = longSlots(tour, choose, places.length, batches), shorts = questions - longs.length;
    const list = Array.from({ length: batches }, (_, i) => ({ shorts: choose.slots(shorts), longs: longs.map((those) => those[i % those.length]) }));
    return keep(tour, { batches: list, longAt: places.slice(0, longs.length), spare: choose.slots(BATCHES.spare), rumbos: null });
  }
  /** Apunta las cortas de la ronda: cuando acabe, son Cazaluces para quien no las haya visto. */
  function keep(tour, round) {
    const slots = [...round.batches.flatMap(({ shorts }) => shorts), ...(round.rumbos ?? []).flatMap(({ packs, common }) => [...Object.values(packs).flat(), ...common])];
    bankOf(tour).rounds.push({ n: tour.round ?? 0, slots, seen: {} });
    return round;
  }

  // ───────── las de un duelo ─────────

  /**
   * Las preguntas de un duelo, en su orden, y las de desempatar. Con el azar que se le dé, siempre salen igual.
   * @param {object} round lo que dio forRound() @param {{ at: number, who: string[], picks?: string[], questions: number }} o at: qué número de duelo es
   * @returns {{ list: object[], spare: object[], owners: null|Array<string|null> }} owners: de quién es cada una (Dos rumbos)
   */
  function forDuel(tour, round, { at = 0, who, r = hub.rng, questions }) {
    let list, owners = null;
    if (round.rumbos) {
      const { packs, common } = round.rumbos[at % round.rumbos.length], rest = Object.fromEntries(Object.entries(packs).map(([id, slots]) => [id, r.shuffle(slots)])), free = r.shuffle(common);
      const order = who.length === 3 ? [...who, null, null] : [who[0], who[1], who[0], who[1], null];
      list = []; owners = [];
      for (const id of order) {
        const own = id === null ? null : rest[tour.people.get(id)?.picked]?.pop();
        list.push(own ?? free.pop() ?? Object.values(rest).flat().find((slot) => !list.includes(slot)));
        owners.push(own ? id : null);
      }
    } else {
      const { shorts, longs } = round.batches[at % round.batches.length], short = r.shuffle(shorts);
      list = [];
      for (let i = 0; i < shorts.length + longs.length; i++) { const long = round.longAt.indexOf(i); list.push(long >= 0 && longs[long] ? longs[long] : short.shift()); }
    }
    list = list.filter(Boolean).slice(0, questions);
    if (list.length < questions) throw new Error(`faltan preguntas para un duelo: ${list.length} de ${questions}`);
    const seen = bankOf(tour).rounds.at(-1)?.seen;
    if (seen) for (const id of who) seen[id] = list.flatMap(allOf).map(({ id: one }) => one);
    return { list, spare: [...round.spare], owners };
  }
  /** La pregunta de alguien en ese puesto. */
  const forPerson = (tour, slot, person) => slot.by?.[levelOf(tour, person)] ?? slot.q;

  /** Cortas para Cazaluces de esa persona: de rondas ya terminadas, que no ha visto; y las de aparte. Las suyas primero. */
  function huntFor(tour, person, asked) {
    const { rounds, hunt } = bankOf(tour), over = (n) => n < tour.round || tour.phase === 'recap', out = asked;
    const past = rounds.filter(({ n }) => over(n)).flatMap(({ slots, seen }) => slots.map((slot) => forPerson(tour, slot, person)).filter(({ id }) => !(seen[person.id] ?? []).includes(id)));
    return [...past, ...(hunt?.[levelOf(tour, person)] ?? [])].filter(({ id, t }) => !out.includes(id) && !isNewFormat(t));
  }

  return { capacity, offerable, forRound, forDuel, forPerson, huntFor, levelOf };
}
