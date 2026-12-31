// Clásicos · AJEDREZ · TORNEO · LA PIZARRA: LA CEREMONIA (docs/TORNEO-AJEDREZ.md §4.7, §6 `ceremony` y §12). Un solo campeón o campeona, siempre.
//
// Cuatro pasos, por tiempo, y el último se queda:
//   1. Repite   las cinco últimas jugadas de la final, despacio, hasta el final (unos 12 s): hay quien estaba acabando su partida
//   2. Copa     el cuadro completo; la cara de quien gana sube hasta la Copa
//   3. Podio    la Copa, la medalla de plata y las de bronce (son dos; tres o cuatro, si alguien se ganó el sitio y no pudo venir)
//   4. Foto     toda la clase, y los jaques mate que ha dado entre todos. El premio de cada persona, en su portátil
// Plata y bronce son medallas: no se llaman ganar.
import { h } from '/js/core/dom.js';
import { Cara, Guia, confeti, nombreEl, rayos } from '/js/ui/torneo/piezas.js';
import { COLORES, chapa, copaAjedrez, medalla, nombreMedalla, rey } from '/js/ui/torneo-ajedrez/piezas.js';
import { TIMINGS } from '/shared/clasicos/ajedrez/torneo-online.js';
import { movesOf, replay } from '/shared/clasicos/ajedrez/partida.js';
import { mountBoard } from '/js/views/ajedrez/tablero.js';
import { Nombre } from './barra.js';
import { Pie } from './directo.js';
import { CuadroCopa } from './cuadro-pizarra.js';

const COPA_MS = 9000, PODIO_MS = 18_000, PRIMERA_MS = 1500;

/** Las últimas jugadas de la final, otra vez: `finale.from`, hasta donde empieza la repetición; `finale.moves`, las que se repiten. */
function Repite(env) {
  const { finale, cup } = env.tour, antes = movesOf(finale.from ?? '').length, total = movesOf(finale.moves).length, caja = h('div.ta-final__t'), puntos = h('ol.ta-puntitos');
  const lado = (id, c) => { const p = env.person(id); return h('div.ta-final__p', h('div.ta-final__c', Cara(p), c ? rey(c) : null), Nombre(p)); };
  const [a, b] = finale.white !== undefined && finale.white !== null ? [finale.white, cup.final.ids.find((id) => id !== finale.white)] : cup.final.ids, color = finale.white !== undefined && finale.white !== null;
  const el = h('section.tor-piz.ta-final.ta-repite', { style: COLORES }, h('header.tor-cab', h('div', h('h1', { tabindex: '-1' }, 'Así ha acabado la Gran Final')), puntos), h('div.ta-final__m', lado(a, color ? 'w' : null), caja, lado(b, color ? 'b' : null)), h('footer'));
  const board = mountBoard(caja, { readOnly: true, coords: true });
  let puesta = -1;
  function pon(k) {
    if (k === puesta) return;
    puesta = k;
    const g = replay(`${finale.from ?? ''}${finale.moves}`, { plies: antes + k });
    board.set({ pos: g.pos, last: movesOf(g.moves).at(-1) ?? null, turn: null }, { animate: k > 0 });
    puntos.setAttribute('aria-label', `Jugada ${k} de ${total}`); puntos.replaceChildren(...Array.from({ length: total }, (_, i) => h('li', { class: { 'es-ya': i < k } })));
    el.lastChild.replaceWith(Pie('La Gran Final', k >= total ? '¡Y así ha terminado!' : k === total - 1 ? '¡Atención a la última jugada!' : 'Las últimas jugadas, despacio', 'Y luego, la Copa'));
  }
  return { el, paso(ms) { pon(Math.max(0, Math.min(total, Math.floor((ms - PRIMERA_MS) / ((TIMINGS.replayMs - PRIMERA_MS - 1500) / Math.max(1, total))) + 1))); }, destroy() { board.destroy(); } };
}

function Podio(env) {
  const { tour } = env, medals = tour.medals ?? { silver: null, bronze: [] }, gana = env.person(tour.champion);
  const lado = (n, ids) => { const quienes = ids.filter((id) => id !== null && id !== undefined).map(env.person); return !quienes.length ? h('div.ta-podio__l') : h('div.ta-podio__l', { class: [`es-${n}`, { 'tap-muchos': quienes.length > 2 }] }, h('div.ta-podio__dos', quienes.map((p) => h('div.ta-podio__q', h('div.ta-podio__c', Cara(p), h('span.ta-podio__m', medalla(n)))))), h('div.ta-podio__b', h('div', quienes.map((p) => Nombre(p))), h('small', quienes.length > 1 ? 'Medallas de bronce' : nombreMedalla(n)))); };
  const el = h('section.tor-piz.tor-plena.tor-ceremonia.ta-ceremonia', { style: COLORES, dataset: { scene: 'copa' } }, h('h1.tor-ceremonia__titulo', { tabindex: '-1' }, '¡La Copa ya tiene nombre!'), h('div.tor-plena__sitio', h('div.tor-esc.tor-esc--copa.tor-esc--pizarra', confeti({ n: 110, seed: 'copa-ajedrez' }),
    h('div.ta-podio', { class: { 'tap-muchos': (medals.bronze ?? []).length > 2 } }, lado(2, [medals.silver]),
      h('article.tor-podio', rayos('#FFD34D'), h('div.tor-podio__top', h('div.tor-podio__face', Cara(gana, { animated: true })), h('div.tor-podio__guide', Guia(gana, 'cheer', { animated: true })), h('div.tor-podio__cup', copaAjedrez({ animated: true }))), h('div.tor-podio__base', h('b.tor-podio__name', { dataset: { fit: '' } }, nombreEl(gana.name)), chapa())),
      lado(3, medals.bronze ?? [])))));
  return { el };
}

function Foto(env) {
  const { tour } = env, medals = tour.medals ?? { silver: null, bronze: [] }, mates = tour.mates ?? 0;
  const marca = (p) => (p.id === tour.champion ? h('span.ta-foto__copa', copaAjedrez()) : p.id === medals.silver ? h('span.ta-foto__copa.es-med', medalla(2)) : (medals.bronze ?? []).includes(p.id) ? h('span.ta-foto__copa.es-med', medalla(3)) : null);
  const el = h('section.tor-piz.ta-foto', { style: COLORES, class: { 'tap-muchos': env.people.length > 24 } }, confeti({ n: 60, seed: 'foto-ajedrez' }), h('h1', { tabindex: '-1' }, tour.title ? `¡Bravo, ${tour.title}!` : '¡Bravo!'), h('p', mates ? `${mates === 1 ? '1 jaque mate' : `${mates} jaques mate`}, entre toda la clase` : '¡Qué torneo!'),
    h('div.ta-foto__m', h('ul', env.people.map((p, i) => h('li', { class: { 'es-copa': p.id === tour.champion }, style: { '--i': String(i) } }, Cara(p), marca(p), Nombre(p))))), Pie('Fin del torneo', 'Premio para cada persona, en su portátil', `${env.people.length} han jugado`));
  return { el };
}

export function Ceremonia(env) {
  const el = h('div.ta-capas'), { finale } = env.tour, repite = finale?.moves ? TIMINGS.replayMs : 0;
  // si la pizarra se abre a media ceremonia, va al paso que toque
  const empieza = env.tour.phaseEndsAt ? env.tour.phaseEndsAt - TIMINGS.ceremonyMs : env.now();
  let paso = null, ahora = null;
  function tick() {
    const ms = Math.max(0, env.now() - empieza), toca = !env.tour.champion ? 'foto' : ms < repite ? 'repite' : ms < repite + COPA_MS ? 'copa' : ms < repite + COPA_MS + PODIO_MS ? 'podio' : 'foto';
    if (toca !== paso) {
      ahora?.destroy?.(); paso = toca;
      ahora = toca === 'repite' ? Repite(env) : toca === 'copa' ? CuadroCopa(env) : toca === 'podio' ? Podio(env) : Foto(env);
      el.replaceChildren(ahora.el); env.encoge(el); ahora.shown?.();
      if (toca === 'copa') env.suena('win');
      el.dataset.paso = toca;
    }
    ahora.paso?.(ms);
  }
  return { el, update() {}, tick, shown: tick, lee: () => (env.tour.champion ? `La Copa de Ajedrez es para ${env.person(env.tour.champion).name}.` : 'Fin del torneo.'), destroy() { ahora?.destroy?.(); } };
}
