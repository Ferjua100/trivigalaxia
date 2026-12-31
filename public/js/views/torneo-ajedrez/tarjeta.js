// Clásicos · AJEDREZ · TORNEO · LA TARJETA del torneo en marcha (docs/TORNEO-AJEDREZ.md §13): la misma en el menú del Ajedrez (una tira, arriba), en Mis
// clases del alumno y en la pestaña «Torneos» del docente. Dice qué toca y cuándo («Ronda 3 y semifinales: el martes · Llevas 1 punto»), enseña los días
// y tiene un solo botón: entrar si está abierto, abrirlo si es de quien lo lleva, o mirarlo.
//
//   forma(t)                              una Tarjeta de GET /api/chess-tournaments/… (routes/chessTournaments.js), con sus días ya contados (`plan`)
//   Tarjeta(ctx, t, { tira, docente })    la tarjeta. `tira`: en una fila, para el menú · `docente`: grande, con «Abrir el torneo»
//   pintaTarjetas(ctx, host, lista, { tira, solo })     rellena un hueco con las tarjetas que haya; vacío no ocupa nada
//   abrir(ctx, t, { pizarra }) · entrar(ctx, t)         quien lo lleva abre el día (o vuelve a él) · quien juega entra
//   torneos()                             el cliente del torneo (online/chess-tournament-client.js), pedido solo cuando hace falta
//   titulo(t) · queToca(t)                «Torneo de 3.º B» · lo próximo que se juega, con palabras
//
// LOS DÍAS. El servidor manda por dónde va el torneo (`round`) y qué días de la semana se juega (`days`), no un calendario con fechas. Aquí se cuenta
// (calendario.js): lo que queda, desde hoy, en esos días; lo ya jugado sale como «día 1», «día 2», sin fecha, porque no se sabe cuál fue. Si un día el
// servidor manda `calendar` (lo mismo que `tour.days`, §8.2), se pinta ese, con sus fechas.
import { h, mount, useCss } from '/js/core/dom.js';
import { Button, openModal, toast } from '/js/ui/index.js';
import { ERRORS } from '/shared/clasicos/ajedrez/torneo-online.js';
import { Dias, copaAjedrez, cuantos, diasDe, ganadas, piezasCss, queDia } from '/js/ui/torneo-ajedrez/piezas.js';
import { enterError } from '../clasicos/comun.js';
import { ws } from '/js/core/ws.js';
import { elDia, hechos, iso, loQueQueda } from './calendario.js';

/** Hoy, con el reloj del servidor: un portátil con la fecha atrasada no cambia el calendario. */
export const ahora = () => new Date(ws.serverNow());

export const CARD_CSS = '/css/views/torneo-ajedrez-crear.css';
const CLASE = 20;                             // una clase de la que no se sabe cuánta gente tiene
export const tarjetaCss = async () => { await piezasCss(); await useCss(CARD_CSS); };

/** El cliente del torneo es de quien juega: aquí solo se usan connect, create, open y join. Se pide al ir a usarlo, no al pintar una tarjeta. */
export const torneos = async () => (await import('/js/online/chess-tournament-client.js')).chessTournament;
const fail = (ctx, e) => { if (e?.name === 'AbortError') return; if (ERRORS[e?.code]) toast(ERRORS[e.code], { type: 'info', id: 'torneo-ajedrez' }); else enterError(ctx, e); };

/**
 * @param {object} raw la Tarjeta del servidor: { id, kind, mode, title, group, mine, joined, state, open, code, days, perDay, lesson, minutes, help, round, rounds, semis, people, saved, cup, you }
 * @param {Date} [hoy] @param {{ gente?: number|null }} [o] gente: cuánta gente tiene la clase, si quien pinta lo sabe
 * @returns {object} la misma, con `plan`: { hechos, dias: [lo que pide Dias()], proximo: el día que toca (con la forma de `tour.days`) | null }
 */
export function forma(raw, hoy = ahora(), { gente = null } = {}) {
  const t = { title: '', group: null, mine: false, open: false, code: null, you: null, days: [], perDay: 2, round: 0, rounds: null, semis: null, people: 0, saved: 0, cup: null, ...raw };
  let hechas = 0, dias = [], proximo = null;
  if (Array.isArray(raw.calendar) && raw.calendar.length) { hechas = hechos(raw.calendar, t.round, t.rounds); dias = diasDe(raw.calendar); proximo = raw.calendar[hechas] ?? null; }
  else if (t.mode === 'days' && t.days.length) {
    // antes de la ronda 1 aún no hay nadie apuntado (`people` 0) ni rondas fijadas: en clase se cuenta con la clase (`gente`, si se sabe; si no, una clase
    // normal: de 8 a 32 sale lo mismo); con amigos no se sabe cuántos serán, y solo se dice el primer día, que es igual para todos
    const sabido = t.rounds || t.people >= 4, cuantos = sabido ? Math.max(t.people, 4) : t.kind === 'class' ? (gente >= 4 ? gente : CLASE) : null;
    // lo jugado lleva su fecha (`played`). Si hoy ya se ha jugado y el torneo está cerrado, lo siguiente es el próximo día de clase, no «hoy»
    const today = iso(hoy), jugados = Array.isArray(raw.played) ? raw.played.filter((d) => d?.day && d.day <= today) : [], hoyJugado = jugados.some((d) => d.day === today);
    const cabeMas = t.open && (jugados.find((d) => d.day === today)?.rounds?.length ?? 0) < t.perDay && !jugados.find((d) => d.day === today)?.semis;      // abierto, y hoy aún cabe otra ronda
    const desde = hoyJugado && !cabeMas ? new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 1) : hoy;
    const q = loQueQueda({ people: cuantos ?? 4, rounds: t.rounds, perDay: t.perDay, days: t.days, round: t.round, semis: t.rounds ? t.semis : null, from: desde });
    if (cuantos === null) q.quedan.length = Math.min(q.quedan.length, 1);
    if (jugados.length) {
      // con el torneo abierto, lo que queda de hoy va en el mismo día que lo ya jugado hoy: no hay un «día 1 · Jugado» aparte
      const antes = jugados.map((d) => ({ ...d, rounds: [...(d.rounds ?? [])] })), sigue = hoyJugado && cabeMas && q.quedan[0]?.day === today ? q.quedan.shift() : null, deHoy = sigue ? antes.find((d) => d.day === today) : null;
      if (deHoy) Object.assign(deHoy, { rounds: [...new Set([...deHoy.rounds, ...sigue.rounds])].slice(0, Math.max(t.perDay, deHoy.rounds.length)), semis: deHoy.semis || sigue.semis, final: deHoy.final || sigue.final });
      hechas = antes.length - (deHoy ? 1 : 0); proximo = deHoy ?? q.quedan[0] ?? null;
      dias = diasDe([...antes, ...q.quedan]);
    } else {
      hechas = q.hechos; proximo = q.quedan[0] ?? null;
      dias = [...Array.from({ length: hechas }, (_, i) => ({ que: 'Jugado', dia: 'día', n: i + 1, mes: '', texto: `día ${i + 1}`, semis: false, final: false })), ...diasDe(q.quedan)];
    }
  }
  t.plan = { hechos: hechas, dias, proximo };
  return t;
}

export const titulo = (t) => t.title?.trim() || (t.group?.name ? `Torneo de ${t.group.name}` : t.kind === 'friends' ? 'Torneo con amigos' : 'Torneo de ajedrez');
/** Lo próximo: `que`, «Ronda 3 y semifinales» · `tocan`, «Tocan la ronda 3 y las semifinales» · `cuando`, «el martes» · `largo`, «el martes 19». */
export function queToca(t, hoy = ahora()) {
  const d = t.plan?.proximo ?? null;
  if (!d) return { dia: null, que: '', tocan: '', cuando: '', largo: '' };
  const partes = [d.rounds?.length > 1 ? `las rondas ${d.rounds.slice(0, -1).join(', ')} y ${d.rounds.at(-1)}` : d.rounds?.length ? `la ronda ${d.rounds[0]}` : '', d.semis ? 'las semifinales' : '', d.final ? 'la Gran Final' : ''].filter(Boolean);
  const junto = partes.length > 1 ? `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}` : partes[0] ?? '', varias = partes.length > 1 || /^las /.test(junto), pasado = d.day < iso(hoy);
  return { dia: d, que: queDia(d), tocan: `${varias ? 'Tocan' : 'Toca'} ${junto}`, cuando: pasado ? '' : elDia(d.day, hoy), largo: pasado ? '' : elDia(d.day, hoy, { largo: true }) };
}
/** «Llevas 1 punto»; desde que hay cuadro, «3 partidas ganadas» (§6.5): el servidor deja de mandar `half`. Sin nada aún, no se dice nada: nunca un 0. */
const llevas = (you) => (!you ? '' : Number.isFinite(you.half) ? (you.half > 0 ? `Llevas ${cuantos(you.half / 2)}` : '') : you.wins > 0 ? ganadas(you.wins) : '');

export async function abrir(ctx, t, { pizarra = false } = {}) {
  const client = await torneos(); await client.connect();
  const code = (t.open && t.code) || (await client.open(t.id))?.tour?.code;
  if (!code) throw Object.assign(new Error('No se ha podido abrir el torneo. Prueba otra vez.'), { code: 'no_code' });
  // con amigos, quien lo lleva también juega: va a la sala de todos; el docente, a sus mandos (allí está la sala de espera, y «Abrir la pizarra»)
  return ctx.navigate(t.kind === 'friends' ? '/ajedrez/torneo/:code' : pizarra ? '/ajedrez/torneo/:code/pizarra' : '/ajedrez/torneo/:code/mandos', { params: { code } });
}
export async function entrar(ctx, t) {
  const client = await torneos(); await client.connect();
  const code = (await client.join({ id: t.id }))?.tour?.code ?? t.code;
  if (!code) throw Object.assign(new Error(ERRORS.ct_closed), { code: 'ct_closed' });
  return ctx.navigate('/ajedrez/torneo/:code', { params: { code } });
}

/** El torneo, cerrado, para mirarlo: los días con sus palabras, lo que llevas y la regla en una frase. */
function mirar(t, hoy = ahora()) {
  const toca = queToca(t, hoy), mio = llevas(t.you), { dias, hechos: n } = t.plan;
  const m = openModal({ title: titulo(t), size: 'md', hero: h('span.ta-ver__copa', copaAjedrez()), content: h('div.ta-ver',
    toca.dia ? h('p.ta-ver__q', h('b', toca.que), toca.cuando ? `: ${toca.cuando}` : '') : h('p.ta-ver__q', t.kind === 'class' ? 'Tu profe lo abre cuando toque.' : 'Se abre cuando quedéis.'),
    mio ? h('p.ta-ver__m', mio) : null,
    dias.length ? h('ol.ta-ver__d', dias.map((d, i) => h('li', { class: { 'es-hecha': i < n, 'es-ahora': i === n } }, h('b', i < n ? `Día ${d.n}` : d.que), h('span', i < n ? 'Ya se ha jugado' : d.texto)))) : null,
    h('p.ta-ver__r', 'En cada ronda juegas con alguien que va parecido. Nadie queda eliminado.')),
  actions: [Button({ label: 'Vale', attrs: { 'data-autofocus': '' }, onClick: () => m.close() })] });
  return m;
}

/** @param {{ tira?: boolean, docente?: boolean, hoy?: Date }} [o] */
export function Tarjeta(ctx, t, { tira = false, docente = false, hoy = ahora() } = {}) {
  const toca = queToca(t, hoy), mio = docente ? `${t.minutes} minutos por persona` : llevas(t.you), abierto = Boolean(t.open), lleva = Boolean(t.mine);
  const lead = abierto ? (lleva ? 'El torneo está abierto' : '¡El torneo está abierto!') : !toca.dia ? (t.mode === 'today' ? 'Todo seguido, el mismo día' : 'Aún no tiene días') : docente ? `${toca.tocan}${toca.largo ? `: ${toca.largo}` : ''}` : `${toca.que}${toca.cuando ? `: ${toca.cuando}` : ''}`;
  let busy = false;
  const run = (fn) => async () => { if (busy) return; busy = true; btn.setLoading(true); try { await fn(); } catch (e) { fail(ctx, e); } finally { busy = false; if (btn.isConnected) btn.setLoading(false); } };
  const btn = lleva ? Button({ label: abierto ? 'Volver al torneo' : 'Abrir el torneo', icon: 'jugar', size: docente ? 'lg' : 'md', shine: docente, dataset: { act: 'abrir-torneo' }, onClick: run(() => abrir(ctx, t)) })
    : abierto ? Button({ label: 'Entrar', icon: 'jugar', shine: true, dataset: { act: 'entrar-torneo' }, onClick: run(() => entrar(ctx, t)) })
      : Button({ label: 'Ver el torneo', icon: 'bandera', dataset: { act: 'ver-torneo' }, onClick: () => mirar(t, hoy) });
  return h('section.ta-tarjeta', { class: { 'es-tira': tira, 'es-prof': docente }, dataset: { torneo: String(t.id) }, aria: { label: lleva ? 'El torneo de ajedrez que llevas' : 'Tu torneo de ajedrez' } },
    h('span.ta-tarjeta__copa', { aria: { hidden: 'true' } }, copaAjedrez({ animated: !tira })),
    h('div.ta-tarjeta__t', h('h2', titulo(t)), h('p', h('b', lead), mio ? ` · ${mio}` : '')), btn,
    t.plan.dias.length ? Dias(t.plan.dias, { hechas: t.plan.hechos, corto: tira }) : null);
}

/**
 * Pinta en `host` las tarjetas de esos torneos (tal como llegan del servidor) y lo enseña; sin ninguno, lo esconde. Quien la usa pide antes la lista y solo
 * carga este archivo si hay alguno: el menú del Ajedrez y Mis clases no pagan nada por un torneo que no existe.
 */
export async function pintaTarjetas(ctx, host, raw, { tira = false, solo = () => true } = {}) {
  const mine = (raw ?? []).filter(solo).map((t) => forma(t));
  if (mine.length) await tarjetaCss();
  if (ctx.signal?.aborted) return;
  host.hidden = !mine.length; mount(host, mine.map((t) => Tarjeta(ctx, t, { tira })));
}
