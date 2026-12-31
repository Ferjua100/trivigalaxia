// Modo torneo · UN TORNEO ENTERO EN LA PIZARRA, sin servidor y deprisa, con un cliente de mentira y los mensajes de torneo-ejemplos.js.
//   /dev/torneo-pizarra.html?n=25                de 4 a 40 personas, del primer momento al último
//   &vel=6      cuántas veces más deprisa (1, como de verdad)            &vueltas=3    cuántos torneos seguidos («Otro torneo» solo)
//   &paso=ronda quieto en una pantalla; sin nombre bueno, sale la lista  &nombres=largos   todos de 16 letras
//   &desde=semis  empieza ahí y sigue
//   &galaxia=on|part|skip|people|cups|time   con la Copa Galaxia: sus pasos, y lo que dice de ella la barra. Sin eso, salen solo si se piden por su nombre
//   &dibujo=1  la pregunta de las finales, con dibujo y con el enunciado y la explicación más largos que hay      &corto=1  los momentos, de seis en seis
//   &quieto=1 (menos movimiento) · &letra=grande · &contraste=alto · &voz=1 (sonido y voz) · &panel=1 la pestaña de crear
// En la consola: guion.pasos, guion.ir('final'), guion.pedido (lo último que ha pedido el profe).
import { h, mount } from '/js/core/dom.js';
import { keys } from '/js/core/keys.js';
import { prefs } from '/js/core/store.js';
import { Pizarra } from '/js/views/clase/torneo-pizarra.js';
import { CrearTorneo } from '/js/views/clase/torneo/crear.js';
import { DIFFICULTY_IDS } from '/shared/constants.js';
import { FIGURES } from '/shared/torneo/figuras.js';
import { PACES, TOURNAMENT_CONFIG } from '/shared/torneo/online.js';
import { EXAMPLES, tournamentOf } from './torneo-ejemplos.js';

const q = new URLSearchParams(location.search), root = document.documentElement, n = Math.min(40, Math.max(4, Number(q.get('n') ?? 25))), speed = Number(q.get('vel') ?? 6), fixed = q.get('paso');
root.classList.toggle('large-text', q.get('letra') === 'grande'); root.classList.toggle('high-contrast', q.get('contraste') === 'alto');
root.classList.toggle('reduce-motion', q.has('quieto') || matchMedia('(prefers-reduced-motion: reduce)').matches);
if (!q.has('voz')) prefs.set({ sfxOn: false, musicOn: false });
const LONG = ['Mandarina_Lunar_', 'Wolframio_Wonder', 'MMMMMMMMMMMMMMMM', 'Rinoceronte_Azul', 'Superchocolatina', 'Capitana_Tormen_'];

/* ------------------------------------------------------------------ */
/* el torneo                                                            */
/* ------------------------------------------------------------------ */
/** Con menos de 16 no hay cuartos, y con menos de 12 quedan una copa o dos: tournamentOf no llega a eso. */
function small(count) {
  const big = tournamentOf(Math.max(12, count)), ids = big.people.people.slice(0, count).map(({ id }) => id), pairs = (list) => { const out = []; for (let i = 0; i + 1 < list.length; i += 2) out.push([list[i], list[i + 1]]); if (list.length % 2) out.at(-1).push(list.at(-1)); return out; };
  const league = [0, 1, 2].map((r) => pairs([ids[0], ...ids.slice(1).map((_, i, rest) => rest[(i + r) % rest.length])]).map((who, i) => ({ id: `r${r + 1}d${i + 1}`, who, cup: null, passes: who.length - 1 })));
  const cups = (count >= 12 ? ['cometa', 'estrella', 'luna'] : count >= 8 ? ['cometa', 'luna'] : ['estrella']).map((id, i, all) => { const who = ids.filter((_, k) => k % all.length === i), semis = pairs(who).map((duel, k) => ({ id: `r4d${i * 5 + k + 1}`, who: duel, won: duel[0] })); return { id, who, semis, final: semis.map(({ won }) => won) }; });
  const cupsAt = (done) => cups.map(({ id, who, semis }) => ({ id, who, winner: null, rounds: done === 0 ? [] : [{ name: 'semis', duels: semis.map((duel) => ({ ...duel, won: done > 1 ? duel.won : null })) }] }));
  const { phases } = big, fresh = (duels) => duels.map((duel) => ({ ...duel, over: false, won: null, how: null }));
  const step = { kind: 'cup', n: 1, of: 2, name: 'semis', special: null, draw: null }, duels = fresh(cups.flatMap(({ id, semis }) => semis.map((duel) => ({ id: duel.id, who: duel.who, cup: id, passes: 1 })))), finals = cups.map(({ id, final }) => ({ id: 'gf', who: final, cup: id, passes: 1, over: false, won: null, how: null }));
  const stars = FIGURES.ballena.points.map(() => []); ids.forEach((id, i) => stars[(i * 7) % stars.length].push(id));
  const last = { cups: cupsAt(2), duels: finals };
  // la Copa Galaxia (§24.2): con menos de ocho no hay; hasta once, dos equipos
  const leads = cups.map(({ final }) => final[0]), rest = ids.filter((id) => !leads.includes(id)), teams = count < 8 ? null : cups.map(({ id }, i) => ({ cup: id, lead: leads[i], instead: null, who: rest.filter((_, k) => k % cups.length === i) }));
  return { people: { ...big.people, people: big.people.people.slice(0, count) }, league, finals: cups.map(({ id, final }) => ({ cup: id, who: final })),
    teams,
    ending: { ...big.ending, stars, mentions: big.ending.mentions.slice(0, count), cups: cups.map(({ id, final }) => ({ cup: id, who: final[0], rivals: final.slice(1) })) },
    phases: { ...phases, vs: { ...phases.vs, duels: fresh(league[1]) }, duels: { ...phases.duels, duels: fresh(league[0]) }, recap: { ...phases.recap, duels: league[1].map((duel) => ({ ...duel, over: true, won: null, how: null })) }, cups: { ...phases.cups, cups: cupsAt(0) }, semis: { ...phases.semis, step, duels, cups: cupsAt(1) }, 'cup-recap': { ...phases['cup-recap'], step, duels: duels.map((duel) => ({ ...duel, over: true, won: [duel.who[0]] })), cups: cupsAt(2) }, fans: { ...phases.fans, cups: cupsAt(2) }, 'final-vs': { ...phases['final-vs'], ...last }, final: { ...phases.final, ...last }, ceremony: { ...phases.ceremony, ...last }, teams: { ...phases.teams, galaxy: { teams } }, galaxy: { ...phases.galaxy, galaxy: { teams } } } };
}
const T = n < 16 ? small(n) : tournamentOf(n), P = T.phases, people = T.people.people.map((person, i) => (q.get('nombres') === 'largos' ? { ...person, name: LONG[i % LONG.length] } : person));
const league = (r, special, draw = null) => ({ step: { ...P.vs.step, n: r, of: 3, special, draw }, sky: { ...P.vs.sky, points: r === 1 ? [] : P.recap.sky.points.slice(0, r * 4) }, duels: T.league[r - 1].map((duel) => ({ ...duel, over: false, won: null, how: null })) });
const over = (duels) => duels.map((duel) => ({ ...duel, over: true })), CARDS = ['dos-rumbos', 'eclipse', 'manos'];
const cupStep = (name, i) => ({ ...P.semis.step, name, n: i });
const round = (r, special, draw, id) => { const base = league(r, special, draw); return [...(special ? [[`sorteo${id}`, { ...P.draw, ...base, duels: [], phase: 'draw' }, draw ? 8000 : 5000]] : []), [`vs${id}`, { ...P.vs, ...base }, 6000], ...(special === 'dos-rumbos' ? [['elige', { ...P.pick, ...base }, 8000]] : []), [`ronda${id}`, { ...P.duels, ...base }, null], [`cielo${id}`, { ...P.recap, ...base, duels: over(base.duels), sky: { ...base.sky, points: P.recap.sky.points.slice(0, r * 4) } }, 10000]]; };
const cupRound = (name, i, open, closed) => [[`vs-${name}`, { ...open, phase: 'vs', step: cupStep(name, i), duels: open.duels.map((duel) => ({ ...duel, over: false, won: null })) }, 6000], [name, { ...open, phase: 'duels', step: cupStep(name, i), duels: open.duels.map((duel) => ({ ...duel, over: false, won: null })) }, null], [`${name}-pasan`, { ...closed, step: cupStep(name, i), duels: over(open.duels) }, 10000]];
const quarters = P.semis.cups.some((cup) => cup.rounds.length > 1), before = quarters ? P.semis.cups.map((cup) => ({ ...cup, rounds: cup.rounds.slice(0, 1) })) : null;
const opened = before && { ...P.semis, cups: before.map((cup) => ({ ...cup, rounds: cup.rounds.map(({ name, duels }) => ({ name, duels: duels.map((duel) => ({ ...duel, won: null })) })) })), duels: before.flatMap((cup) => cup.rounds[0].duels.map((duel) => ({ id: duel.id, who: duel.who, cup: cup.id, passes: 1, over: false, won: null, how: null }))) };
const GALAXIA = ['equipos', 'copa-galaxia', 'galaxia'], teams = q.has('galaxia') || GALAXIA.includes(fixed) ? T.teams : null;      // sin pedirla, el torneo es el de siempre
const E = teams ? { ...T.ending, galaxy: { ...teams[0], lights: 9, tie: q.has('desempate') } } : T.ending, blank = { ...T.ending, shape: null, stage: null, colors: [], stars: [], cups: [], mentions: [] }, drawn = { ...T.ending, cups: [], mentions: [] };
const perPage = q.has('corto') ? 6 : 3, pages = Math.ceil(E.mentions.length / perPage), scenes = [['telon', 8000, blank], ['cielo', 22000, drawn], ...E.cups.map((_, i) => ['copa', 15000, { ...drawn, cups: E.cups.slice(0, i + 1) }, i]), ...(teams ? [['galaxia', 15000, { ...E, mentions: [] }]] : []), ...Array.from({ length: pages }, (_, i) => ['momentos', 6000, { ...E, mentions: E.mentions.slice(0, perPage * (i + 1)) }, i]), ['aplauso', 10000, E]];
const steps = [['espera', { ...P.lobby, locked: false }, 12000], ['como', P.intro, 14000], ...round(1, null, null, ''), ...round(2, 'eclipse', { cards: CARDS, pick: 1 }, '-eclipse'), ...round(2, 'dos-rumbos', { cards: ['dos-rumbos', 'manos'], pick: 0 }, '-rumbos'), ...round(3, 'puente', null, '-puente'), ['reparto', { ...P.cups, phase: 'cups' }, 20000],
  ...(opened ? cupRound('cuartos', 1, opened, { ...P.recap, cups: before }) : []), ...cupRound('semis', quarters ? 2 : 1, P.semis, P['cup-recap']), ['fans', P.fans, 12000], ['presenta', { ...P['final-vs'], duels: P['final-vs'].duels.map((duel, i) => ({ ...duel, how: Object.fromEntries(duel.who.map((id, k) => [id, ['comeback', 'tie', 'all-lights', 'steady'][(i + k) % 4]])) })) }, Math.max(6000, 3000 * T.finals.length + 1000)], ['final', P.final, null], ...(teams ? [['equipos', P.teams, 15000], ['copa-galaxia', P.galaxy, null]] : []),
  ...scenes.map(([id, ms, ending, page = 0], i) => [`${id === 'cielo' ? 'dibujo' : id}${page ? `-${page + 1}` : ''}`, { ...P.ceremony, cups: P.fans.cups, duels: P.final.duels, scene: { id, i, of: scenes.length, page }, ending }, ms]), ['fin', { ...P.ceremony, phase: 'finished', scene: null, ending: E }, 12000]];

/* ------------------------------------------------------------------ */
/* el cliente y el contexto, de mentira                                 */
/* ------------------------------------------------------------------ */
const heard = new Map(), emit = (type, ...args) => { for (const fn of heard.get(type) ?? []) fn(...args); }, names = new Map(people.map((person) => [person.id, person]));
let galaxy = q.get('galaxia');
let state = null, here = [], at = -1, timer = 0, lights = 0, seq = 1, turns = Number(q.get('vueltas') ?? 1), locked = false, until = null, pausedAt = null;
const guion = window.guion = { pasos: steps.map(([id]) => id), pedido: null, ir: (id) => go(steps.findIndex((step) => step[0] === id)), get torneos() { return Number(q.get('vueltas') ?? 1) - turns; }, get acabado() { return turns <= 0; } };
const mine = (id) => ({ id: null, userId: 90, role: 'host', status: 'idle', host: { needsHelp: id.startsWith('ronda') ? ['t2', 't4'] : [], endsAt: Date.now() + 17 * 60_000, until, suggest: id === 'cielo' ? 'shorter' : id === 'semis' ? 'final' : null, shorterEndsAt: /^(ronda|vs|cielo)$/.test(id) ? Date.now() + 14 * 60_000 : null, batches: 3, fill: id === 'espera' ? 3 : null, reportId: id === 'fin' ? 12 : null, ...(galaxy && (['skip', 'people', 'cups', 'time'].includes(galaxy) ? id !== 'equipos' && id !== 'copa-galaxia' && id !== 'fin' : !/^(equipos|copa-galaxia|telon|dibujo|copa|galaxia|momentos|aplauso|fin(?!al))/.test(id)) && { galaxy }) } });
function put(change) { state = { ...state, seq: seq += 1, tour: { ...state.tour, ...change } }; emit('state', state, state); }
const later = (fn, ms) => { timer = setTimeout(function run() { if (pausedAt !== null) { timer = setTimeout(run, 100); return; } fn(); }, ms); };
function go(i) {
  clearTimeout(timer);
  if (i >= steps.length) { turns -= 1; if (turns <= 0) return; i = 0; lights = 0; }
  at = i;
  const [id, tour, ms] = steps[i], still = fixed !== null, span = ms === null ? null : ms / speed, now = Date.now();
  here = id === 'espera' && !still ? [] : people; emit('people', here);
  if (/^(cielo|fin$)/.test(id)) lights = Math.max(lights, tour.sky.lights);
  const prev = state, sky = { ...tour.sky, lights: still ? tour.sky.lights : lights };
  state = { seq: seq += 1, tour: { ...tour, code: 'KM7RT', locked, phaseStartedAt: now, phaseEndsAt: still ? (span && now + 1e9) : span && tour.phaseEndsAt !== null ? now + span : null, sky }, you: mine(id) };
  if (still && span) state.tour.phaseStartedAt = now + 1e9 - ms;
  emit('state', state, prev);
  if (id === 'espera' && !still) { const each = span * 0.8 / people.length; const come = (k) => { if (k > people.length) { later(() => go(at + 1), span * 0.2); return; } here = people.slice(0, k); emit('people', here); later(() => come(k + 1), each); }; come(1); return; }
  if (tour.phase === 'duels') { duels(still); return; }
  if (id === 'final') { final(still); return; }
  if (id === 'copa-galaxia') { final(still, teams); return; }
  if (!still) later(() => go(at + 1), span);
}
/** Los duelos avanzan cada uno a su paso; cada vez que acaba uno llega un estado, como de verdad. */
function duels(still) {
  const live = state.tour.duels.map((duel, i) => ({ d: duel.id, n: still ? i % 6 : 0, pace: 0.7 + ((i * 37) % 10) / 12, over: false }));
  let beats = 0;
  const beat = () => {
    beats += 1;
    for (const one of live) { if (one.over) continue; const was = Math.floor(one.n); if (!still) one.n += one.pace * 0.25; if (Math.floor(one.n) > was) lights += 1 + (beats % 2); if (one.n >= 5) one.over = true; }
    const left = live.filter((one) => !one.over).length;
    if (left !== state.tour.duels.filter((duel) => !duel.over).length) put({ sky: { ...state.tour.sky, lights }, duels: state.tour.duels.map((duel, i) => ({ ...duel, over: live[i].over, won: duel.cup && live[i].over ? [duel.who[0]] : null })) });
    emit('pulse', { t: 'to_pulse', seq: seq += 1, sky: Math.max(lights, state.tour.sky.lights), left, live: left <= 2 ? [] : live.map(({ d, n: at_, over: done }) => ({ d, n: Math.min(5, Math.floor(at_)), over: done })) });
    if (beats === (still ? 1 : 6)) emit('moment', { t: 'to_moment', ...[{ kind: 'last', who: state.tour.duels[0].who, n: null }, { kind: 'round-light', who: ['t3'], n: 100 }, { kind: 'comeback', who: ['t2'], n: null }][at % 3] });
    if (still) return;
    if (left) later(beat, 2000 / speed); else later(() => go(at + 1), 1500 / speed);
  };
  if (still) beat(); else later(beat, 3000 / speed);
}
/** La Gran Final o, con `teams`, la Copa Galaxia: cinco preguntas y, si hay dos copas o más, un desempate. Con &falta=1, quien lleva el segundo equipo no está. */
const PIC = { q: 'La rueda azul tiene 12 dientes y la naranja, 8. ¿Cuántas vueltas da la azul hasta que las dos vuelven, por primera vez, a estar como al empezar?', image: { src: '/icons/icon-192.png', w: 192, h: 192, alt: '' } }, PIC_WHY = 'A los 24 dientes, la azul ha dado 2 vueltas justas (12 + 12) y la naranja, 3 (8 + 8 + 8). Con 1 vuelta de la azul, la naranja va por la mitad.';
const { room: SAMPLE } = EXAMPLES.messages.to_watch, FALSE = { t: 'truefalse', q: 'Las ballenas respiran por las branquias, como los peces.', options: null, packId: 'animales' };
function final(still, crews = null) {
  const finals = T.finals, ids = crews ? crews.map(({ lead }) => lead) : finals.flatMap(({ who }) => who), crewMarks = crews?.map(() => []), seat = new Map(ids.map((id, i) => [id, `p${i + 1}`])), marks = Object.fromEntries(ids.map((id) => [seat.get(id), []]));
  const players = ids.map((id) => ({ id: seat.get(id), name: names.get(id).name, equipped: names.get(id).equipped, connected: true, answered: false }));
  const show = (phase, i, ms, tie = null) => {
    const now = Date.now(), pic = q.has('dibujo'), question = pic ? { ...SAMPLE.round.question, ...PIC, id: `x${i}` } : i % 2 ? { ...SAMPLE.round.question, ...FALSE, id: `x${i}` } : { ...SAMPLE.round.question, id: `x${i}` }, reveal = phase === 'reveal', worth = (list) => list.reduce((sum, on, k) => sum + (on ? (k === 4 ? 2 : 1) : 0), 0);
    emit('watch', { t: 'to_watch', room: { ...SAMPLE, phase, phaseStartedAt: now, phaseEndsAt: now + (still ? ms : ms / speed), phaseDurationMs: still ? ms : ms / speed, paused: false, players,
      round: phase === 'countdown' ? null : { index: i, total: 5, question, answeredIds: [], ...(reveal && (i % 2 && !pic ? { correctAnswer: false, explanation: 'Las ballenas son mamíferos: suben a la superficie a respirar aire con sus pulmones.' } : { correctAnswer: 0, explanation: pic ? PIC_WHY : SAMPLE.round.explanation })) },
      duel: { ...SAMPLE.duel, questions: 5, marks: structuredClone(marks), lights: Object.fromEntries(Object.entries(marks).map(([id, list]) => [id, worth(list)])), tie, finals: finals.map(({ cup, who }) => ({ cup, who: who.map((id) => seat.get(id)) })), crowd: reveal ? { lights: people.length - ids.length < 6 ? null : 9 * (i + 1), bar: 0.17 * (i + 1) } : null,
        ...(crews && { id: 'cg', rule: 'galaxy', finals: null, crowd: null, team: null, ...(q.has('falta') && { away: ['p2'], waiting: ['p2'] }), teams: crews.map(({ cup }, k) => ({ cup, lead: `p${k + 1}`, marks: { lead: [...marks[`p${k + 1}`]], crew: [...crewMarks[k]] } })) }) } } });
  };
  const light = (i) => { ids.forEach((id, k) => marks[seat.get(id)].push(i === 0 ? 1 : (k + i) % 3 ? 1 : 0)); crewMarks?.forEach((list, k) => list.push((k + 2 * i) % 4 ? 1 : 0)); };
  if (still) { const upTo = Number(q.get('pregunta') ?? 4); for (let i = 0; i < upTo - 1; i++) light(i); if (q.has('corregida')) light(upTo - 1); show(q.has('cuenta') ? 'countdown' : q.has('corregida') ? 'reveal' : 'question', upTo - 1, 20000, q.has('desempate') ? { n: 1, who: ids.slice(0, q.has('tres') ? 3 : 2).map((id) => seat.get(id)) } : null); return; }
  const tie = { n: 1, who: ids.slice(0, q.has('tres') ? 3 : 2).map((id) => seat.get(id)) };
  const ask = (i) => { show('question', i, 12000, i === 5 ? tie : null); later(() => { if (i < 5) light(i); show('reveal', i, 6000, i === 5 ? tie : null); later(() => (i === 5 ? go(at + 1) : ask(i + 1)), 6000 / speed); }, 12000 / speed); };
  show('countdown', 0, 3000); later(() => ask(0), 3000 / speed);
}

const client = {
  get tour() { return state?.tour ?? null; }, get you() { return state?.you ?? null; }, get people() { return here; }, person: (id) => names.get(id) ?? null,
  on(type, fn) { if (!heard.has(type)) heard.set(type, new Set()); heard.get(type).add(fn); return () => heard.get(type).delete(fn); },
  async connect() { if (!state) go(fixed === null ? Math.max(0, guion.pasos.indexOf(q.get('desde'))) : guion.pasos.indexOf(fixed)); return { room: { code: 'KM7RT', kind: 'class', phase: state.tour.phase, role: 'host', here: true } }; },
  async resume() { return {}; }, async leave() { clearTimeout(timer); emit('closed', { code: 'KM7RT', reason: q.get('cierra') ?? 'idle' }); const prev = state; state = null; emit('state', null, prev); return {}; },
  left: (ms) => Math.max(0, ms - (pausedAt ?? Date.now())), toLocal: (ms) => ms, serverNow: () => Date.now(),
  async act(action, data = {}) {
    guion.pedido = [action, data];
    const { do: what } = data;
    if (action === 'start' || what === 'next' || what === 'final' || what === 'end') go(what === 'final' ? guion.pasos.indexOf('fans') : what === 'end' ? guion.pasos.indexOf('telon') : at + 1);
    else if (what === 'pause' || what === 'hush') { pausedAt = Date.now(); put({ paused: { by: what === 'pause' ? 'host' : 'hush', at: pausedAt } }); }
    else if (what === 'resume') { const ms = Date.now() - pausedAt; pausedAt = null; put({ paused: null, restart: null, phaseEndsAt: state.tour.phaseEndsAt && state.tour.phaseEndsAt + ms }); }
    else if (what === 'galaxy') { galaxy = data.on ? 'on' : 'skip'; state.you = mine(steps[at][0]); put({}); }
    else if (what === 'lock') { locked = data.on; put({ locked }); }
    else if (what === 'until') { until = data.at; state.you = mine(steps[at][0]); put({}); }
    else if (action === 'again') { turns += 1; go(0); }
    return { t: 'to_state' };
  },
};
guion.vuelta = () => { pausedAt = Date.now(); put({ paused: { by: 'restart', at: pausedAt }, restart: { back: 18, expected: n, resumesAt: null } }); };
guion.pierde = (reason) => { emit('left', { code: 'KM7RT', reason }); const prev = state; state = null; emit('state', null, prev); };

const PACK_STYLE = { espacio: ['#B79CFF', '#4B2FA8'], animales: ['#80ED99', '#1F7A4D'], mates: ['#4CC9F0', '#1D4E89'], dinero: ['#FFD166', '#8A5A00'], lengua: ['#FF9F9F', '#8A1F4D'], historia: ['#F4B26A', '#7A3E12'], musica: ['#F78FD8', '#6A1F7A'], mapas: ['#7BE0D6', '#0F5E86'] };
const optionsMock = { packs: [...P.lobby.config.packs, { id: 'dinero', name: 'Planeta Moneda' }, { id: 'lengua', name: 'Planeta Palabra' }, { id: 'historia', name: 'Planeta Crónica' }, { id: 'musica', name: 'Planeta Melodía' }, { id: 'mapas', name: 'Planeta Mapas' }].map((pack) => ({ subject: 'Para repasar', emoji: '🪐', custom: false, ...pack, colors: PACK_STYLE[pack.id], enough: { 1: true, 2: pack.id !== 'mapas', 3: true, 4: true } })), difficulties: DIFFICULTY_IDS, paces: Object.keys(PACES).map((id) => ({ id, minutes: 19 })), limits: { maxPacks: TOURNAMENT_CONFIG.maxPacks, roundsOptions: TOURNAMENT_CONFIG.roundsOptions, questionsOptions: TOURNAMENT_CONFIG.questionsOptions, titleMax: TOURNAMENT_CONFIG.titleMax, untilMaxMs: TOURNAMENT_CONFIG.untilMaxMs, minPlayers: 4, maxPlayers: 40 } };
const main = document.getElementById('tor-dev'), silent = { play() {}, stop() {} }, shell = await import('/js/audio/sfx.js').catch(() => ({})), voice = await import('/js/core/tts.js');
const ctx = {
  params: { code: 'KM7RT' }, query: {}, session: { authed: true, mocked: false, me: { isTeacher: true } }, signal: new AbortController().signal, fx: {}, music: silent, sfx: shell.sfx ?? silent, tts: voice.tts,
  setTitle: (text) => { document.title = text; }, navigate: (path, options = {}) => { guion.navega = [path, options]; }, setLeaveGuard: (fn) => { guion.salir = fn; },
  api: { get: async () => optionsMock, messageOf: (e) => e.message }, onCleanup() {}, on: (target, type, fn, opts) => target.addEventListener(type, fn, opts), keys: (map) => keys.bind(map), timeout: (fn, ms) => setTimeout(fn, ms), interval: (fn, ms) => setInterval(fn, ms),
};
if (q.has('panel')) {
  for (const href of ['/css/views/clase.css', '/css/views/torneo-pizarra.css']) document.head.append(h('link', { rel: 'stylesheet', href }));
  const tab = CrearTorneo(ctx, { onGate() {} }); mount(main, h('div.view', { style: { padding: '1rem' } }, tab.el)); tab.load();
} else if (fixed !== null && !guion.pasos.includes(fixed)) mount(main, h('nav.tor-dev__indice', guion.pasos.map((id) => { const link = new URLSearchParams(q); link.set('paso', id); return h('a', { href: `?${link}` }, id); })));
else mount(main, Pizarra(ctx, client).el);
