// Mis clases · «Dibuja y adivina» · las cuentas de la página del profe, sin pantalla: de la foto del servidor a lo que pinta mesasEl, y cómo se reparte la gente en mesas.
//
//   cardOf(foto, { names })          una mesa, como la pide mesaProfeEl (views/dibuja/profe.js)      sheetsOf(foto) las láminas que tiene delante
//   secondsOf(foto, left)            los segundos que le quedan al dibujo, o null                    byNeed(cards, shown) las que piden atención, antes
//   chips(config, { subjects, lists })   a qué se juega, en pocas palabras
//   sizesFor(n, config) · deal(ids, config) · place(tables, ids) · sayOf(tables, config, names)      repartir
import { MODES, SIGNS, TEAMS, WORDS, fits, tablesFor } from '/shared/clasicos/dibuja/opciones.js';
import { sheetId } from '/shared/clasicos/dibuja/tinta.js';

export const ANY_SIGN = 'editar', TABLE_MAX = 12;
/** «del cohete». Una mesa que no ha repartido el profe no tiene dibujo: se llama por su código. */
export const signName = (sign, code = '') => SIGNS[sign] ?? code;
export const tableName = (sign) => (SIGNS[sign] ? `Mesa ${SIGNS[sign]}` : 'Una mesa suya');
export const wordOf = (card) => (card ? (card.es ? `${card.w} (${card.es})` : card.w) : '');
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export const isOver = (foto) => foto.phase === 'finished' || Boolean(foto.state?.end);

/** Las láminas que tiene delante la mesa: una, o la de cada equipo en «¡Todos a la vez!». Al acabar, la última que contó. */
export function sheetsOf({ state }) {
  if (!state) return [];
  const last = state.end ? state.log?.at(-1) : null;
  return (last?.drawers ?? state.drawers).map((seat) => sheetId(last?.n ?? state.n, seat));
}
export function secondsOf({ clock, state }, left) {
  if (!clock || !state || state.end || !['look', 'look2', 'draw'].includes(clock.kind)) return null;
  return Math.ceil((clock.endsAt ? left(clock.endsAt) : clock.ms ?? 0) / 1000);
}
function lineOf({ mode, left, hits }) {
  if (mode === 'duo' && hits) return `Llevan ${count(hits[0] + hits[1], 'palabra', 'palabras')}`;
  return mode === 'all' ? !left ? 'El último dibujo' : `${left === 1 ? 'Queda' : 'Quedan'} ${count(left, 'dibujo', 'dibujos')}` : '';
}
/** @param {object} foto  la de `tb_class_all`      @param {(id:number) => string} o.names  cómo se llama quien falta */
export function cardOf(foto, { names, left }) {
  const { state } = foto, seated = foto.people.filter((p) => !p.left), one = state && !state.all ? foto.people.find((p) => p.seat === state.drawers[0]) : null, over = isOver(foto);
  const team = one && state.teams.findIndex((t) => t.seats.includes(one.seat)), alive = state?.teams.map((t, i) => ({ id: TEAMS[i].id, name: TEAMS[i].name, at: t.at, out: t.out, i })).filter((t) => !t.out) ?? [], turn = alive.findIndex((t) => t.i === state?.turn);
  return {
    id: foto.code, icon: SIGNS[foto.sign] ? foto.sign : ANY_SIGN, name: signName(foto.sign, foto.code), foto, phase: foto.phase, over, enough: over && foto.enough, n: state?.n ?? 0,
    word: over ? '' : wordOf(state?.word), type: state?.type ?? null, all: Boolean(state?.all) && !over, halt: state?.halt ?? null, left: secondsOf(foto, left), people: seated.length,
    drawer: one && !over ? { name: one.name, avatar: one.avatar, frame: one.frame, team: TEAMS[team]?.id ?? null } : null, member: one?.id ?? null, pencil: one ? one.pencil : true,
    ...(state?.len ? { path: { len: state.len, types: state.types, together: foto.config.together, teams: alive.map(({ id, name, at }) => ({ id, name, at })), turn: state.all ? 'all' : turn < 0 ? null : turn } } : { line: state && !over ? lineOf(state) : '' }),
    lobby: foto.phase === 'lobby' ? { people: seated.map(({ name, avatar, frame }) => ({ name, avatar, frame })), missing: foto.missing.map(names).filter(Boolean), ready: seated.length > 1 } : null,
    // `paused`: la ha parado el profe · `quiet`: se ha parado sola, porque espera a alguien a quien se le ha ido la conexión
    flags: { note: foto.notes, letters: Boolean(state?.letters?.length) && !over, paused: foto.stopped, quiet: foto.phase === 'paused' && !foto.stopped },
  };
}
/** Con todo tapado no se mueve nada: se notaría que alguien ha avisado. */
export function byNeed(cards, shown) {
  if (!cards.some((c) => shown.has(c.id))) return cards;
  const need = ({ flags }) => (flags.note ? 4 : 0) + (flags.letters ? 2 : 0) + (flags.quiet ? 1 : 0);
  return cards.map((c, i) => ({ c, i })).sort((a, b) => need(b.c) - need(a.c) || a.i - b.i).map(({ c }) => c);
}

export function chips(config, { subjects = [], lists = [] } = {}) {
  const list = lists.find((l) => l.id === config.list), some = subjects.filter((s) => config.topics.includes(s.id)).map((s) => s.name);
  return [MODES[config.mode].name, list ? list.name : some.length ? (some.length > 2 ? count(some.length, 'tema', 'temas') : some.join(' y ')) : WORDS[config.words], config.answer === 'voice' ? 'En voz alta' : 'Escribiendo', config.english !== 'off' ? 'En inglés' : null].filter(Boolean);
}

/* ───────── repartir ───────── */
/** Cuánta gente en cada mesa. A dúo, de dos en dos; con tres o cuatro equipos, los que hacen falta; si no, de cuatro en cuatro. Lo que sobra se reparte: nunca queda nadie fuera. */
export function sizesFor(n, { mode, teams }) {
  const per = mode === 'duo' ? 2 : mode === 'teams' && teams > 2 ? teams * 2 : 4;
  if (per === 4) return tablesFor(n);
  if (n < 1) return [];
  const tables = Math.max(1, Math.floor(n / per), Math.ceil(n / TABLE_MAX));
  return Array.from({ length: tables }, (_, i) => Math.floor(n / tables) + (i < n % tables ? 1 : 0));
}
export function deal(ids, config) { let at = 0; return sizesFor(ids.length, config).map((n) => ids.slice(at, (at += n))); }
export function shuffle(list, rnd = Math.random) { const all = [...list]; for (let i = all.length - 1; i > 0; i -= 1) { const j = Math.floor(rnd() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; } return all; }
/** Las mismas mesas con quien está: se quita a quien no ha venido, y quien no estaba va a la de menos gente. Una persona sola se junta con otra mesa. */
export function place(tables, ids, { solo = false } = {}) {
  const here = new Set(ids), out = tables.map((t) => t.filter((id) => here.has(id))).filter((t) => t.length), add = (id) => { const [small] = [...out].sort((a, b) => a.length - b.length); if (small && small.length < TABLE_MAX) small.push(id); else out.push([id]); };
  for (const id of ids) if (!out.some((t) => t.includes(id))) add(id);
  if (!solo) for (const t of [...out]) if (t.length === 1 && out.length > 1) { out.splice(out.indexOf(t), 1); add(t[0]); }
  return out;
}
/** Lo que hay que saber antes de repartir. `ready`: false si así no se puede. */
export function sayOf(tables, config, names) {
  if (!tables.length) return { ready: false, say: 'Toca a quien haya venido.' };
  const alone = tables.findIndex((t) => t.length === 1), full = tables.findIndex((t) => t.length > TABLE_MAX), other = tables.findIndex((t) => t.length > 1 && fits(config, t.length));
  if (alone >= 0) return { ready: false, say: tables.length === 1 ? 'Hace falta otra persona.' : `En la mesa ${names[alone]} hay una sola persona.` };
  if (full >= 0) return { ready: false, say: `En la mesa ${names[full]} no caben tantas personas: ${TABLE_MAX} como mucho.` };
  if (other < 0) return { ready: true, say: '' };
  const n = tables[other].length, patch = fits(config, n).patch;
  return { ready: true, say: patch.mode ? `La mesa ${names[other]} es de ${n}: jugará ${MODES[patch.mode].name.toLowerCase()}.` : `La mesa ${names[other]} es de ${n}: jugará con dos equipos.` };
}
export const freeSigns = (used, n) => Object.keys(SIGNS).filter((id) => !used.includes(id)).slice(0, n);
