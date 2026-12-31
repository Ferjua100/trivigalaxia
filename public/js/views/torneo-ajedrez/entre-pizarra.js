// Clásicos · AJEDREZ · TORNEO · LA PIZARRA cuando no se juega: la sala de espera (`lobby`), entre rondas (`between`) y el fin del día (`dayend`)
// (docs/TORNEO-AJEDREZ.md §6, §6.6 y §9.2).
//
// Entre rondas se celebra a quienes van delante y nada más: ni puntos de nadie, ni quién va último. Desde la ronda 2, el cuadro vacío, que es la meta, y
// APARTE, en su tira, «Van delante hoy», con «¡puede cambiar!»: no es la lista de quien entra. La sala de espera dice cuántos sois y no quiénes: a la
// pizarra no le llega quién falta.
import { h } from '/js/core/dom.js';
import { icon } from '/js/art/index.js';
import { glyph } from '/js/ui/index.js';
import { Cara } from '/js/ui/torneo/piezas.js';
import { COLORES, Cuadro, Dias, copaAjedrez, cuadroDe } from '/js/ui/torneo-ajedrez/piezas.js';
import { Mayus, Nombre, calendario, cuenta, elDia, minus, queViene, tocaHoy, vieneHoy } from './barra.js';
import { Pie } from './directo.js';
import { GAME_NAME } from '/shared/constants.js';

const ICONOS = ['rayo', 'escudo', 'cerebro'];
const cal = (env) => calendario(env.tour, env.now());

/** La sala de espera, en grande: qué toca hoy, cuántos sois y cómo se entra. */
export function Espera(env) {
  const el = h('section.tor-piz.ta-foto.ta-espera', { style: COLORES });
  function pinta() {
    const { tour } = env, c = cal(env), toca = tocaHoy(tour, c) || (tour.round ? queViene(tour) : 'el torneo de ajedrez');
    el.replaceChildren(h('span.ta-espera__copa', copaAjedrez({ animated: true })), h('h1', { tabindex: '-1' }, `¡Hoy, ${toca}!`), h('p', tour.here ? `Ya estáis ${tour.here} de ${tour.total}` : 'Enseguida empezamos'),
      h('div.ta-foto__m.tap-espera', c.dias.length ? Dias(c.dias, { hechas: c.hechas }) : null, tour.code ? h('p.tap-codigo', h('small', 'Con código'), h('b', tour.code)) : null),
      Pie(c.hoy ? Mayus(c.hoy.texto) : 'Hoy', `Abre ${GAME_NAME} y toca «Entrar»`, c.final && c.final !== c.hoy ? `La Gran Final: ${elDia(c.final, c)}` : 'Nadie queda eliminado'));
  }
  pinta();
  return { el, update: pinta, lee: () => `Hoy, ${tocaHoy(env.tour, cal(env)) || 'torneo de ajedrez'}. Ya estáis ${env.tour.here} de ${env.tour.total}.` };
}

const Pasos = (tour) => {
  const n = tour.rounds ?? 0, pasos = [...Array.from({ length: n }, (_, i) => `Ronda ${i + 1}`), ...(tour.semis ? ['Semifinales'] : []), 'Gran Final'], hechas = tour.stage === 'rounds' ? tour.round : n + (tour.stage === 'final' ? 1 : 0);
  return h('ol.ta-pasos', { aria: { label: 'Cómo va el torneo' } }, pasos.map((t, i) => h('li', { class: { 'es-hecho': i < hechas, 'es-ya': i === hechas, 'es-final': i === pasos.length - 1 } }, h('i', i < hechas ? glyph('check') : i === pasos.length - 1 ? copaAjedrez() : i >= n ? icon('corona', { size: null }) : String(i + 1)), h('span', t))));
};
const LoMejor = (env, list) => h('section.ta-lomejor', h('h2', 'Lo mejor de la ronda'), h('ul', list.map((m, i) => { const p = env.person(m.id); return h('li', h('span.ta-lomejor__c', Cara(p), h('i', icon(ICONOS[i % 3], { size: null }))), h('span', h('small', m.text), Nombre(p))); })));
/** «Van delante hoy»: los grupos de arriba con sus nombres, o cuántas personas van empatadas si ya no caben. */
function Van(env, ahead, queda) {
  const ids = ahead.flatMap((g) => g.ids ?? []), n = ahead.reduce((sum, g) => sum + (g.n ?? g.ids?.length ?? 0), 0);
  if (!n) return null;
  const muchos = ids.length > 4;
  return h('div.ta-meta__van', { class: { 'tap-muchos': muchos } }, h('b', 'Van delante hoy', muchos && queda ? h('small', queda) : null), ids.length ? h('ul', ids.map((id) => { const p = env.person(id); return h('li', Cara(p), Nombre(p)); })) : h('p.tap-empatadas', `¡${n} personas van empatadas arriba!`), queda && !muchos ? h('span', queda) : null);
}

/** Entre rondas: «¡Ronda 2 acabada!», lo mejor y, desde la 2, la meta. */
export function Entre(env) {
  const el = h('section.tor-piz.ta-entre', { style: COLORES }), reloj = h('b', '');
  function pinta() {
    const { tour } = env, c = cal(env), mejor = (tour.moments ?? []).filter((m) => m.kind === 'best').slice(0, 3), ultima = tour.rounds !== null && tour.round >= tour.rounds, hoy = vieneHoy(tour, c), viene = queViene(tour);
    const meta = tour.round >= 2 || ultima, solo = tour.semis === false, quedan = (tour.rounds ?? tour.round) - tour.round;
    el.replaceChildren(h('header.tor-cab', h('div', h('h1', { tabindex: '-1' }, `¡Ronda ${tour.round} acabada!`), h('p', ultima ? 'Y ahora… ¡el cuadro!' : 'Tus puntos, en tu portátil.')), Pasos(tour)),
      h('div.ta-entre__m', { class: { 'es-meta': meta && mejor.length > 0, 'tap-sola': !meta || !mejor.length } },
        meta ? h('section.ta-meta', h('h2', solo ? 'Las dos personas con más puntos juegan la Gran Final' : 'Las cuatro personas con más puntos entran en el cuadro'), h('p.ta-meta__si', 'Si hay empate, cuentan los puntos de tus rivales.'), Cuadro({ ...cuadroDe(tour, env.people), cuando: c.final ? Mayus(elDia(c.final, c)) : '' })) : null,
        mejor.length ? LoMejor(env, mejor) : null),
      ...[ultima ? null : Van(env, tour.ahead ?? [], quedan === 1 ? 'Queda una ronda: ¡puede cambiar!' : quedan > 1 ? `Quedan ${quedan} rondas: ¡puede cambiar!` : null)].filter(Boolean),
      hoy ? Pie(Mayus(viene), viene.startsWith('la ronda') ? 'Enseguida, con quién te toca' : 'Enseguida, ¡el cuadro!', env.left() === null ? 'Enseguida' : h('span.tap-enseguida', 'Empieza en ', reloj))
        : Pie(c.luego ? `Hasta ${elDia(c.luego, c)}` : 'Hasta otro día', c.luego ? `Ese día, ${minus(c.luego.que)}` : `Lo siguiente, ${viene}`, c.final ? `La final: ${elDia(c.final, c)}` : 'Nadie queda eliminado'));
    tick();
  }
  function tick() { const ms = env.left(); reloj.textContent = ms === null ? '…' : cuenta(ms); }
  pinta();
  return { el, update: pinta, tick, lee: () => `Ronda ${env.tour.round} acabada.` };
}

/** Se cierra el día: qué toca el próximo, con su fecha, el calendario y lo mejor de la última ronda. */
export function FinDelDia(env) {
  const el = h('section.tor-piz.ta-entre.tap-findia', { style: COLORES });
  function pinta() {
    const { tour } = env, c = cal(env), mejor = (tour.moments ?? []).filter((m) => m.kind === 'best').slice(0, 3), guardadas = tour.tables.filter((t) => t.state === 'saved').length;
    const titulo = c.luego ? `${c.luego.que}: ${elDia(c.luego, c)}` : `${Mayus(queViene(tour))}: otro día`;
    el.replaceChildren(h('header.tor-cab', h('div', h('h1', { tabindex: '-1' }, titulo), h('p', guardadas ? `${guardadas === 1 ? 'La partida a medias sigue' : `Las ${guardadas} partidas a medias siguen`} ese día, lo primero.` : 'Ese día sabrás con quién te toca.')), Pasos(tour)),
      h('div.ta-entre__m', { class: { 'es-meta': mejor.length > 0, 'tap-sola': !mejor.length } }, h('section.ta-meta.tap-dias', h('h2', 'Los días del torneo'), c.dias.length ? Dias(c.dias, { hechas: c.hechas + (c.hoy ? 1 : 0) }) : null, h('p.ta-meta__si', 'Quien falte un día, sigue al otro.')), mejor.length ? LoMejor(env, mejor) : null),
      Pie('Por hoy, ya está', '¡Hasta el próximo día!', c.final ? `La Gran Final: ${elDia(c.final, c)}` : 'Nadie queda eliminado'));
  }
  pinta();
  return { el, update: pinta, lee: () => el.querySelector('h1').textContent };
}
