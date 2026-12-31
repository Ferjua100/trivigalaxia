// Clásicos · AJEDREZ · TORNEO · QUIEN JUEGA · ENTRE RONDAS Y AL ACABAR EL DÍA (docs/TORNEO-AJEDREZ.md §6 `between` y `dayend`, §6.5 y §4.8): sus puntos, su camino,
// lo que ha hecho en cada partida (nunca un 0: la ronda no ganada lleva un visto y su dato), el cuadro como meta y qué viene. Y, si su partida se queda a
// medias, «Vuestra partida se queda guardada»: hoy se acaba la clase, no la partida.
//   Entre(env, s) · Guardada(env, s, mesa)
import { h } from '/js/core/dom.js';
import { Button } from '/js/ui/index.js';
import { Cuadro, Dias, cuadroDe, diasDe, hechos, mini, recorrido, reloj, rey } from '/js/ui/torneo-ajedrez/piezas.js';
import { follow } from '../ajedrez/voz.js';
import { Cabeza, Cara, Nombre, Puntos, Sala, calendario, copaAjedrez, glyph, icon, llevas, queViene, quedanTxt } from './sala.js';

const ANCHO = () => innerWidth >= 760;
const gente = (env) => env.ct.people ?? [];
/** Lo que saca de una partida, sin un cero: +1, +½, o un visto con su dato. */
function loQueSaca(x) {
  if (x.rival === null) return ['es-1', '+1', 'Descansaste'];
  if (x.got === 2) return ['es-1', '+1', 'Ganaste'];
  if (x.got === 1) return ['es-m', '+½', 'Tablas: empate'];
  return ['es-0', glyph('check'), (x.moves && hechos(x.moves, x.colour)[0]?.text) || 'Has jugado'];
}
/** El camino: las partidas que tiene todo el mundo, y la última pone «Última partida». Las semifinales, la Gran Final y la Copa van al lado, en el cuadro. */
function pasos(tour, you, ancho) {
  if (!tour.rounds) return null;
  const total = tour.rounds + (tour.semis === false ? 1 : 2), by = new Map(you.log.map((x) => [x.round, x])), ahora = tour.round + 1;
  return Array.from({ length: total }, (_, k) => { const i = k + 1, x = by.get(i); return { label: i === total ? (ancho ? 'Última partida' : 'Última') : i <= tour.rounds ? `Ronda ${i}` : `Partida ${i}`, state: x && i <= tour.round ? (x.got === 2 && x.rival !== null ? 'won' : 'played') : i === ahora ? 'now' : 'next' }; });
}
/** «Ronda 3: el martes 19», y debajo lo que hay que saber. */
function Luego(env, s) {
  const { tour, you } = s, v = queViene(tour), cierra = tour.phase === 'dayend', mias = you.log.findLast((x) => x.moves);
  const juega = you.cup === 'semis' || you.cup === 'final' || (you.left?.[1] ?? 0) > 0, deCuadro = tour.cup && [...(tour.cup.semis ?? []), tour.cup.final].some((g) => g.state === 'saved');
  const b = cierra || (v.dia && !v.hoy) ? `${v.que}: ${v.dia || 'otro día'}` : `${v.corto}: enseguida`;
  const p = cierra || (v.dia && !v.hoy) ? (deCuadro && you.cup !== 'semis' ? `${v.dia ? v.dia.replace(/^el/, 'El') : 'Ese día'}, primero acaban las semifinales. Tú, retos o a mirar.` : v.final && you.cup === 'final' ? 'Juegas por la Copa.' : juega ? 'Ese día sabrás con quién te toca.' : 'Podrás verla desde tu sitio.') : juega ? 'Enseguida sabrás con quién te toca.' : '';
  return h('section.ta-luego', icon('calendario', { size: null }), h('div', h('b', b), p ? h('p', p) : null), mias ? Button({ label: 'Ver mi partida', icon: 'ojo', variant: 'info', dataset: { act: 'ver' }, onClick: () => env.repasa(mias) }) : null, cierra ? Button({ label: 'Salir', icon: 'casa', dataset: { act: 'salir' }, onClick: () => env.salir() }) : null);
}

export function Entre(env, s) {
  const { tour, you } = s, yo = env.quien(you.id), ancho = ANCHO(), camino = pasos(tour, you, ancho), trasSemis = tour.stage !== 'rounds' && tour.cup;
  const sigue = calendario(tour).sigue, titulo = tour.phase === 'dayend' ? (sigue >= 0 ? `¡Hasta el ${diasDe(tour.days)[sigue].dia}!` : '¡Hasta el próximo día!') : tour.stage === 'semis' && tour.cup?.semis?.every((g) => g.state === 'done') ? '¡Ya hay finalistas!' : tour.round ? (tour.round <= (tour.rounds ?? 99) ? `¡Ronda ${tour.round} acabada!` : '¡Partida acabada!') : '¡Enseguida empezamos!';
  const sub = you.can ? `¡Puedes llegar a ${tour.semis === false ? 'la Gran Final' : 'semifinales'}!` : [llevas(you), quedanTxt(you.left)].filter(Boolean).join(' ');
  const jugadas = you.log.filter((x) => x.rival !== null || x.got === 2).slice(-(trasSemis || tour.round >= 2 ? 2 : 3));
  const meta = tour.round >= 2 || tour.cup ? h('li.es-meta', { class: { 'es-ver': tour.cup } }, tour.cup ? h('span.ta-mias__copa', copaAjedrez()) : h('span.ta-mias__q', Cuadro({ ...cuadroDe(tour, gente(env), { yo: you.id }), mini: true, animado: false })), h('span', h('b', 'El cuadro'), h('em', tour.cup ? 'Míralo cuando quieras' : you.can ? `Entran las ${tour.semis === false ? 'dos' : 'cuatro'} personas con más puntos` : `Podrás ver ${tour.semis === false ? 'la Gran Final' : 'las semifinales'} desde tu sitio`)),
    tour.cup ? Button({ label: 'Ver', size: 'sm', variant: 'secondary', dataset: { act: 'cuadro' }, onClick: () => env.ir({ que: 'cuadro' }) }) : null) : null;
  const el = Sala('ta-entre-yo', Cabeza({ cara: Cara(yo, { animated: true }), titulo, sub, extra: Puntos(you) }),
    camino ? h('section.cla-panel.ta-camino', recorrido({ pasos: camino, me: yo, width: ancho ? 760 : 360, height: ancho ? 150 : 130 })) : null,
    h('ul.ta-mias', jugadas.map((x) => { const [cls, got, t] = loQueSaca(x), rival = x.rival === null ? null : env.quien(x.rival); return h('li', { class: cls }, rival ? h('span.ta-mias__c', Cara(rival), rey(x.colour === 'w' ? 'b' : 'w')) : h('span.ta-mias__c', Cara(yo)), h('span', h('small', rival ? `${x.round <= (tour.rounds ?? 99) ? `Ronda ${x.round}` : 'Partida'}, con` : `Ronda ${x.round}`), rival ? Nombre(rival) : h('b', 'Descanso'), h('em', t)), h('i', got)); }), meta),
    Luego(env, s));
  return { el };
}

/** Se acaba la clase con su partida a medias. Las del cuadro guardan sus relojes enteros; las demás, 3 minutos como mucho en cada uno (§4.8). */
export function Guardada(env, s, mesa) {
  const { tour, you } = s, yo = env.quien(you.id), white = env.quien(mesa.white), black = env.quien(mesa.black), semi = you.cup === 'semis' || you.cup === 'final', que = you.cup === 'final' ? 'final' : semi ? 'semifinal' : 'partida';
  const c = calendario(tour), dias = diasDe(tour.days), cuando = c.sigue >= 0 ? dias[c.sigue] : null, one = env.ct.boards.get(mesa.n), mias = you.log.findLast((x) => x.moves), juego = mias ? follow(mias.moves) : null;
  const p = (who, c) => h('div.ta-guarda__p', h('span.ta-mira__c', Cara(who), rey(c)), Nombre(who), semi && one ? reloj(one.c[c === 'w' ? 0 : 1]) : null);
  const tablero = one ? mini({ ...one, label: `Vuestra ${que}` }) : juego ? mini({ pos: juego.pos, last: juego.last, label: `Vuestra ${que}` }) : null;
  const el = Sala(['ta-guarda', { 'es-semi': semi }], Cabeza({ cara: Cara(yo, { animated: true }), titulo: semi ? `¡La ${que} sigue ${cuando ? `el ${cuando.dia}` : 'otro día'}!` : cuando ? `¡Hasta el ${cuando.dia}!` : '¡Hasta el próximo día!', sub: 'Hoy se acaba la clase, no la partida.' }),
    h('section.cla-panel.ta-guarda__m', h('div.ta-guarda__t', tablero, h('span.ta-guarda__c', icon('candado', { size: null }))), h('div.ta-guarda__x', h('h2', `Vuestra ${que} se queda guardada`), h('div.ta-guarda__l', p(white, 'w'), h('i', 'y'), p(black, 'b')),
      h('p', h('b', cuando ? `Seguís el ${cuando.texto}` : 'Seguís el próximo día'), ', lo primero de todo.'), h('p.ta-guarda__r', icon('reloj', { size: 30 }), semi || tour.kind === 'friends' ? 'Con el tiempo que os queda ahora.' : 'Con 3 minutos en cada reloj.'))),
    tour.days ? h('section.ta-tarjeta', Dias(dias.map((d, k) => (k === c.sigue && c.sigue !== c.viene && !c.final ? { ...d, que: d.final ? 'Semifinales y final' : `${c.corto} y lo de ese día` } : d)), { hechas: c.ahora + 1 })) : null,
    h('div.ta-guarda__b', Button({ label: 'Salir', icon: 'casa', size: 'lg', dataset: { act: 'salir' }, attrs: { 'data-autofocus': '' }, onClick: () => env.salir() })));
  return { el };
}
