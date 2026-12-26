// TriviGalaxia — LA PIZARRA DEL TORNEO: el reparto en copas, el cuadro y «¿Con quién vas?» (docs/TORNEO.md §12.3).
import { h, animate, listText, plural } from '/js/core/dom.js';
import { glyph } from '/js/ui/index.js';
import { emblemaEl } from '/js/art/torneo/copas.js';
import { P, root, stroke } from '/js/art/core.js';
import { copaEl, rayos } from '/js/ui/torneo/piezas.js';
import { Persona, ajustaNombres, alMedir, coloresDe, cuenta, entran, luces, nombreDeCopa } from './comun.js';
import { Pie, leeRonda, nombreDeRonda } from './rondas.js';

/* ------------------------------------------------------------------ */
/* el reparto                                                           */
/* ------------------------------------------------------------------ */
const PER_FLIGHT = 6;
export function Reparto(env) {
  const { cups } = env.tour, same = cups.length === 1 ? '' : cups.length === 2 ? ' Las dos valen lo mismo.' : ` Las ${cuenta(cups.length, 'copa', 'copas').split(' ')[0]} valen lo mismo.`;
  const lists = cups.map((cup) => ({ cup, rows: cup.who.map((id) => Persona(env.person(id), 'li')) }));
  const columns = lists.map(({ cup, rows }) => h('article', { style: coloresDe(cup.id) }, h('div.tor-reparto__copa', rayos(coloresDe(cup.id)['--cc']), copaEl(cup.id, { size: null, animated: true })), h('h2', nombreDeCopa(cup.id)), h('ul', { dataset: { many: rows.length > 10 ? '' : null } }, rows)));
  const el = h('section.tor-piz.tor-reparto', h('header.tor-cab', h('div', h('h1', { tabindex: '-1' }, '¡A las copas!'), h('p', `Todo el mundo empieza de cero.${same}`))), h('div.tor-reparto__copas', { dataset: { n: cups.length } }, columns));
  columns.forEach((node) => animate(node.querySelector('.tor-reparto__copa'), [{ opacity: 0, transform: 'translateY(-70%)' }, { opacity: 1, transform: 'none' }], { duration: 900, easing: 'back', fill: 'backwards' }));
  // de seis en seis: uno de cada copa por turno, que van en el orden en que las ha barajado el servidor
  const turns = [];
  for (let i = 0; lists.some(({ rows }) => rows[i]); i++) for (const { rows } of lists) if (rows[i]) turns.push(rows[i]);
  turns.forEach((node, i) => animate(node, [{ opacity: 0, transform: 'translateY(16rem) scale(1.5)' }, { opacity: 1, transform: 'none' }], { duration: 760, delay: 1100 + Math.floor(i / PER_FLIGHT) * 950 + (i % PER_FLIGHT) * 70, easing: 'out', fill: 'backwards' }));
  env.ctx.sfx.play('unlock');
  const stop = alMedir(el, () => ajustaNombres(el));
  return { el, update() {}, lee: () => ['¡A las copas! Todo el mundo empieza de cero.'], destroy: stop };
}

/* ------------------------------------------------------------------ */
/* el cuadro                                                            */
/* ------------------------------------------------------------------ */
/** Con más de estas personas no cabe todo a la vez: una copa cada vez, y las otras en chapas arriba. */
const ALL_UP_TO = 27, TURN_MS = 12_000;
const half = (list) => [list.slice(0, Math.ceil(list.length / 2)), list.slice(Math.ceil(list.length / 2))];

/** Una banda: a los lados, los duelos de fuera a dentro; en el centro, la copa y la final. `el.unir()` traza las líneas, ya puesta en pantalla. */
function Banda(env, cup, { now, tall }) {
  // de la ronda en marcha no se dice quién ha acabado: quién pasa sale cuando han acabado todos
  const byName = new Map(cup.rounds.map(({ name, duels }) => [name, duels.map((duel) => (now.has(duel.id) ? { ...duel, won: null } : duel))])), semis = byName.get('semis') ?? [], quarters = byName.get('cuartos') ?? [], last = byName.get('final')?.[0]?.who ?? null;
  const box = (duel) => h('div.tor-cruce', { dataset: { duel: duel.id }, class: { 'is-ahora': now.has(duel.id) } }, duel.who.map((id) => { const row = Persona(env.person(id)); row.classList.add('tor-fila'); if (duel.won === id) { row.classList.add('is-pasa'); row.append(h('i', { role: 'img', aria: { label: 'pasa' } }, glyph('star'))); } return row; }));
  // cada cuarto, del lado de la semifinal a la que lleva; mientras no se sepa, mitad y mitad
  const [semisLeft, semisRight] = half(semis), leads = (duel, list) => list.some((semi) => semi.who.includes(duel.won));
  const known = semis.length > 0 && quarters.length > 0, [halfLeft, halfRight] = half(quarters);
  const sides = known ? [quarters.filter((duel) => leads(duel, semisLeft)), quarters.filter((duel) => !leads(duel, semisLeft))] : [halfLeft, halfRight];
  const finalists = last ?? semis.filter((duel) => duel.won).map((duel) => duel.won), slots = Math.max(finalists.length, semis.length >= 3 ? 3 : 2);
  const hole = () => h('span.tor-hueco', { aria: { hidden: 'true' } }, '¿?');
  const finals = h('div.tor-banda__final', { dataset: { n: slots } }, Array.from({ length: slots }, (_, i) => (finalists[i] ? Persona(env.person(finalists[i]), 'span') : hole())));
  const column = (duels, cls) => h('div.tor-banda__col', { class: cls }, duels.length ? duels.map(box) : cls === 'is-dentro' && quarters.length ? [h('div.tor-cruce.is-hueco', hole(), hole())] : null);
  const el = h('article.tor-banda', { style: coloresDe(cup.id), class: { 'is-alta': tall, 'sin-cuartos': !quarters.length }, aria: { label: nombreDeCopa(cup.id) } },
    quarters.length ? column(sides[0], 'is-fuera') : null, column(semisLeft, 'is-dentro'),
    h('div.tor-banda__centro', h('h2', nombreDeCopa(cup.id)), h('div.tor-banda__copa', rayos(coloresDe(cup.id)['--cc']), copaEl(cup.id, { size: null, animated: false })), finals),
    column(semisRight, 'is-dentro'), quarters.length ? column(sides[1], 'is-fuera') : null);
  let lines = null;
  el.unir = () => {
    // las filas, tan altas como deje la columna que más tiene
    const columns = [...el.querySelectorAll('.tor-banda__col')], rem = parseFloat(getComputedStyle(document.documentElement).fontSize), room = el.clientHeight / rem - 1.4;
    const row = Math.min(...columns.map((node) => { const boxes = node.children.length, rows = node.querySelectorAll('.tor-fila, .tor-hueco').length; return rows ? (room - (boxes - 1) * 0.8) / rows : 9; }));
    el.style.setProperty('--fila', `${Math.max(1.9, Math.min(tall ? 4.6 : 3.4, row)).toFixed(2)}rem`);
    ajustaNombres(el);
    lines?.remove();
    const area = el.getBoundingClientRect(); lines = root(`0 0 ${area.width} ${area.height}`, { cls: 'tor-lineas' });
    const join = (from, to, on) => {
      if (!from || !to) return;
      const a = from.getBoundingClientRect(), b = to.getBoundingClientRect(), right = a.left > b.left, x1 = (right ? a.left : a.right) - area.left, x2 = (right ? b.right : b.left) - area.left, y1 = a.top + a.height / 2 - area.top, y2 = b.top + b.height / 2 - area.top, mid = (x1 + x2) / 2;
      lines.append(P(`M${x1} ${y1}H${mid}V${y2}H${x2}`, null, stroke(on ? coloresDe(cup.id)['--cc'] : '#8C95DA', on ? 5 : 3.4, { opacity: on ? 1 : 0.55 })));
    };
    const node = (duel) => el.querySelector(`[data-duel="${duel.id}"]`), columnsIn = el.querySelectorAll('.tor-banda__col.is-dentro');
    for (const [i, list] of sides.entries()) for (const duel of list) { const semi = semis.find((one) => one.who.includes(duel.won)); join(node(duel), semi ? node(semi) : columnsIn[i]?.firstElementChild, Boolean(duel.won)); }
    for (const semi of semis) { const at = finalists.indexOf(semi.won); join(node(semi), finals.children[at >= 0 ? at : semisLeft.includes(semi) ? 0 : slots - 1], Boolean(semi.won)); }
    el.prepend(lines);
  };
  return el;
}

export function Cuadro(env) {
  const title = h('h1', { tabindex: '-1' }), sub = h('p'), chips = h('div.tor-cuadro__chapas'), host = h('div.tor-cuadro__bandas');
  const light = () => { const { tour } = env, n = tour.duels.filter((duel) => !duel.cup).length; return tour.phase === 'recap' ? (tour.step.name === 'cuartos' ? '¡A semifinales!' : '¡Ya hay finalistas!') : n ? `También en juego: ${plural(n, 'duelo', 'duelos')} de luces. Cada acierto enciende dos.` : null; };
  const pie = Pie(env, { extra: light }), el = h('section.tor-piz.tor-cuadro', h('header.tor-cab', h('div', title, sub), chips), host, pie.el);
  let bands = [], shown = 0, key = '', turnAt = Date.now();
  const alone = () => env.people.length > ALL_UP_TO && env.tour.cups.length > 1;
  function paint() {
    const { tour } = env, now = new Set(tour.phase === 'recap' ? [] : tour.duels.map((duel) => duel.id)), one = alone();
    bands = (one ? [tour.cups[shown]] : tour.cups).map((cup) => Banda(env, cup, { now, tall: one || tour.cups.length < 3 }));
    host.dataset.n = bands.length; host.replaceChildren(...bands);
    chips.replaceChildren(...(one ? tour.cups.map((cup, i) => h('span.tor-chapa', { style: coloresDe(cup.id), class: { 'is-ahora': i === shown } }, emblemaEl(cup.id, { size: null }), h('span', nombreDeCopa(cup.id)))) : []));
    requestAnimationFrame(() => { if (el.isConnected) bands.forEach((band) => band.unir()); });
  }
  function update() {
    const { tour } = env, next = JSON.stringify([tour.phase === 'recap' ? tour.cups : null, tour.duels.map(({ who }) => who)]);
    title.textContent = nombreDeRonda(tour);
    sub.textContent = tour.phase === 'vs' ? 'Busca con quién juegas' : tour.phase === 'recap' ? 'Con una estrella, quien pasa' : tour.title ? `Torneo de ${tour.title}` : 'Cada cual en su copa';
    if (next !== key) { const born = !key; key = next; paint(); if (born) entran(bands, 140); }
    pie.update();
  }
  env.tick((ms) => {
    if (!alone()) return;
    const turn = env.tour.phase === 'recap' && ms !== null ? Math.min(TURN_MS, env.total() / env.tour.cups.length) : TURN_MS;
    if (Date.now() - turnAt < turn) return;
    turnAt = Date.now(); shown = (shown + 1) % env.tour.cups.length; paint(); entran(bands);
  });
  const stop = alMedir(host, () => bands.forEach((band) => band.unir()));
  update();
  return { el, update, moment: pie.moment, pulse: (msg) => pie.update(msg), lee: () => (env.tour.phase === 'recap' ? [`Ya sois ${luces(env.tour.sky.lights)}.`] : leeRonda(env)), destroy() { stop(); pie.destroy(); } };
}

/* ------------------------------------------------------------------ */
/* ¿con quién vas?                                                      */
/* ------------------------------------------------------------------ */
/** Las finales, por copa: de los duelos si ya están, o del cuadro. */
export const finalesDe = (tour) => (tour.duels.some((duel) => duel.id === 'gf') ? tour.duels.map(({ cup, who, how }) => ({ cup, who, how })) : (tour.cups ?? []).map((cup) => ({ cup: cup.id, who: cup.rounds.find((round) => round.name === 'final')?.duels[0]?.who ?? [], how: null }))).filter(({ who }) => who.length);
export function Fans(env) {
  const finals = finalesDe(env.tour), cards = finals.map(({ cup, who }) => h('article', { style: coloresDe(cup) }, h('h2', emblemaEl(cup, { size: null }), nombreDeCopa(cup)), h('div', { dataset: { n: who.length } }, who.map((id) => Persona(env.person(id))))));
  const el = h('section.tor-piz.tor-fans', h('h1', { tabindex: '-1' }, '¿Con quién vas?'), h('p', 'Elige en tu pantalla. Solo lo sabes tú.'), h('div.tor-fans__copas', { dataset: { n: finals.length } }, cards));
  entran(cards, 140);
  const stop = alMedir(el, () => ajustaNombres(el));
  return { el, update() {}, lee: () => ['¿Con quién vas? Elige en tu pantalla.', ...finals.map(({ cup, who }) => `${nombreDeCopa(cup)}: ${listText(who.map((id) => env.person(id)?.name ?? ''))}.`)], destroy: stop };
}
