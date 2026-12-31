// Clásicos · Dibuja y adivina: LO QUE NO ES UNA REGLA (docs/DIBUJA.md §2.2): de qué clase es la mesa y quién puede estar, qué se mira antes de una jugada, y lo que se ve de más.
import { errors } from '../../../lib/errors.js';
import { tableError } from '../errors.js';
import { helped, teamsFor } from '../../../../shared/clasicos/dibuja/opciones.js';
import { report } from '../../../../shared/clasicos/dibuja/reglas.js';
import { SERVER } from './draw.js';

const GUESS_MS = 1000, TEXT = 60, REPORTS = 3, MINUTE = 60_000;
/** «Acabar todas a la vez»: si al acabar quedan menos minutos que estos, ya no da para otra. */
const ENOUGH_MIN = 3;
const draw = (hub) => hub.ctx.services.draw;
const stateOf = (room) => (room.phase === 'playing' ? room.engine.t.state : null);
/** Lo que lleva corrido el dibujo, sin las pausas. */
const spentOf = ({ engine }) => { const { clock } = engine.view(null); return clock?.endsAt ? Math.max(0, clock.ms - (clock.endsAt - engine.now())) : null; };

/**
 * En la espera cada cual está ya en un equipo, y lo que se ve es lo que sale al empezar: el que ha elegido o, si no, el que menos gente tiene. Si se descuadran (alguien se va, se cambia,
 * o ya son para tres equipos), pasa al más pequeño la última persona que no lo había elegido. Se puede repetir: si está bien, no cambia nada.
 */
function place(room) {
  const people = [...room.members.values()].filter((m) => m.seat !== null && !m.left), count = room.config.mode === 'teams' ? teamsFor(room.config, people.length) : 0, bands = Array.from({ length: count }, () => []);
  if (!count) return;
  const sits = (m) => Number.isInteger(m.team) && m.team < count, bySize = () => [...bands].sort((a, b) => a.length - b.length);
  for (const m of people) if (sits(m)) bands[m.team].push(m);
  for (const m of people) if (!sits(m)) bySize()[0].push(m);
  for (;;) {
    const order = bySize(), small = order[0], big = order.at(-1);
    if (big.length - small.length <= 1) break;
    const at = big.findLastIndex((m) => !m.chose);
    small.push(...big.splice(at < 0 ? big.length - 1 : at, 1));
  }
  bands.forEach((band, team) => { for (const m of band) m.team = team; });
}

/** Las fichas dicen cuántas letras tiene y cuáles: solo en las partidas con ayudas de su curso, o si se las ha puesto su profe. */
const maySpell = (hub, room, m) => helped(room.config, m.grade) || draw(hub).howOf(m.userId) === 'tiles';
const howOf = (hub, room, m) => { const how = m.how ?? draw(hub).howOf(m.userId); return how === 'tiles' && !maySpell(hub, room, m) ? null : how; };

export default Object.freeze({
  open(hub, user, asked) {
    const group = draw(hub).groupFor(user.id, asked.group);
    return { group, sign: hub.teacher.signFor(group) };
  },
  /** `by`: quién lo pide · `before`: cómo estaba. Una lista del profe solo la pone él. */
  check: (hub, room, config, who) => draw(hub).checkConfig(room.group, config, who),
  gate: (hub, room, user, how = null) => draw(hub).assertIn(user.id, room, how),
  /** ¿Es el profe de esa mesa? En las que reparte él, empezar y cambiar las opciones es solo suyo. */
  boss: (hub, room, user) => Boolean(draw(hub).belongs(user, room.group)?.teacher),
  /** Tal y como lo tiene puesto ahora esa clase. Si no, lanza. */
  start: (hub, room) => draw(hub).assertStart(room, [...room.members.values()].filter((m) => !m.left).map((m) => m.userId)),
  info(hub, room, user, info) {
    const mine = user && draw(hub).belongs(user.id, room.group), other = mine && room.byTeacher && !mine.teacher && !room.reserved.includes(user.id);
    if (mine && !other) return info;
    return { code: info.code, game: info.game, hub: info.hub, phase: info.phase, closed: other ? 'other_table' : user ? 'other_class' : 'login' };
  },
  /** Lo que cada cual ha elegido en la espera. Se pide al empezar: los avisos vuelven a cero. */
  seat(hub, room, m) {
    m.told = 0;
    if (room.phase === 'lobby') place(room);
    return { base: draw(hub).belongs(m.userId, room.group)?.teacher ? null : m.grade, how: howOf(hub, room, m), draws: m.draws !== false, team: room.phase === 'lobby' ? m.team ?? null : null };      // en la revancha, equipos nuevos a suertes
  },
  /** Ha acabado, como sea: lo que ha salido va a la cuenta de la clase, sin nombres. */
  ended(hub, room) { draw(hub).noteWords(room.group, room.config, report(room.engine.t.state).words); },
  given(hub, room) {
    const people = [...room.members.values()].filter((m) => m.seat !== null && !m.left);
    return { deck: draw(hub).deck(room, people.map((m) => ({ userId: m.userId, grade: m.grade, how: howOf(hub, room, m) })), hub.rnd) };
  },
  /** «Acabar todas a la vez», en las que reparte el profe: la hora es la misma para la mesa entera, jueguen las partidas que jueguen. → la configuración con lo que queda, o null */
  timed(hub, room) {
    if (!room.byTeacher || !room.config.minutes) return null;
    room.until ??= hub.ctx.now() + room.config.minutes * MINUTE;
    return { ...room.config, minutes: Math.max(1, (room.until - hub.ctx.now()) / MINUTE) };
  },
  /** ¿Ya no da tiempo a otra? */
  late: (hub, room) => Boolean(room.byTeacher && room.config.minutes && room.until && room.until - hub.ctx.now() < ENOUGH_MIN * MINUTE),
  /** Que no sirvan de chuleta: quien dibuja o ha visto la palabra, ningún emote ni frase; dibujando, al enseñar y en la galería, solo ánimos. `solo`, como en el Momento de shared/emotes.js. */
  mute(hub, room, member) {
    const s = stateOf(room);
    if (s && ['look', 'draw'].includes(s.phase)) {
      if (s.drawers.includes(member.seat)) return { solo: 'nada', why: 'Quien dibuja no puede hacer gestos.' };
      if ([...s.knows, ...s.quiet, ...s.got.map((x) => x.seat)].includes(member.seat)) return { solo: 'nada', why: 'Quien sabe la palabra, ni un gesto.' };
    }
    return room.phase === 'finished' || (s && s.phase !== 'roll') ? { solo: 'animos', why: 'Ahora, solo ánimos.' } : null;
  },
  move(hub, room, member, move) {
    if (move.type === 'claim') return { type: 'claim', n: move.n, spent: spentOf(room) };
    if (move.type !== 'guess') return move;
    const s = stateOf(room), now = hub.ctx.now(), { text, n } = move;
    if (typeof text !== 'string' || !text.trim() || text.length > TEXT) throw errors.validation('Escribe lo que es, en pocas palabras.', { field: 'text' });
    if (!s?.card || s.phase !== 'draw' || n !== s.n) return { ok: false, why: 'late' };
    const wait = (member.guessAt ?? 0) + GUESS_MS - now;
    if (wait > 0) return { ok: false, why: 'fast', wait };
    member.guessAt = now;
    const { verdict, why, word } = draw(hub).judge(s.card, text, s.config);
    return { type: 'guess', n, verdict, why, word, spent: spentOf(room), answer: { verdict, why }, [SERVER]: true };
  },
  me(hub, room, member, { team, draws, how }) {
    if (room.phase === 'playing') throw tableError('wrong_phase');
    if (team !== undefined) { if (team !== null && ![0, 1, 2, 3].includes(team)) throw errors.validation('Ese equipo no está.', { field: 'team' }); Object.assign(member, { team, chose: team !== null }); }
    if (draws !== undefined) member.draws = Boolean(draws);
    if (how === 'tiles' && !maySpell(hub, room, member)) throw tableError('not_now');
    if (how !== undefined) member.how = how === 'tiles' || how === 'write' ? how : null;
  },
  tell(hub, room, member, { sheet }) {
    const state = room.engine?.t.state, about = state && hub.gameOf(room).sheetOf(state, sheet), log = about && hub.ink.log(room, sheet);
    if (!about || !log || !(hub.gameOf(room).ink.sees(state, sheet, member.seat) || hub.gameOf(room).isAside(state, sheet))) throw tableError('not_now');
    if ((member.told ?? 0) >= REPORTS) return { ok: false, why: 'enough' };
    const author = [...room.members.values()].find((m) => m.seat === about.seat);
    if (!author?.userId || author === member) throw tableError('not_now');
    const saved = draw(hub).report({ group: room.group, user: author.userId, by: member.userId, game: room.gameId, sheet, sign: room.sign, word: about.word, log });
    if (saved === 'full') return { ok: false, why: 'enough' };
    if (saved === 'new') member.told = (member.told ?? 0) + 1;      // si ya lo había avisado alguien, no le gasta un aviso; ni se le dice
    hub.teacher.changed(room);
    return { ok: true };
  },
  person(hub, room, m) {
    if (room.phase !== 'lobby') return null;
    place(room);
    return { team: room.config.mode === 'teams' ? m.team ?? null : null };
  },
  room: (hub, room, m) => ({ draw: { group: draw(hub).nameOf(room.group), sign: room.sign ?? null, batch: Boolean(room.byTeacher), stopped: Boolean(room.engine?.t.stopped), enough: Boolean(room.enough),
    you: { team: m.team ?? null, draws: m.draws !== false, how: room.phase === 'playing' ? m.how ?? null : howOf(hub, room, m), tiles: room.phase === 'playing' ? Boolean(room.engine.t.state.people[m.seat]?.help) : maySpell(hub, room, m), tells: REPORTS - (m.told ?? 0) } } }),
});
