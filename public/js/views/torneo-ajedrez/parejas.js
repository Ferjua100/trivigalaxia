// Clásicos · AJEDREZ · TORNEO · LA PIZARRA: «¿Con quién te toca?» (docs/TORNEO-AJEDREZ.md §6 `pairs` y §6.1). Va antes de cada ronda, de las semifinales
// y de la final: todas las mesas, y las del cuadro, arriba y en oro. El número de tablero es a suertes: no dice quién va mejor. Quien descansa sale
// aquí, con su porqué, y en ningún otro sitio.
import { h } from '/js/core/dom.js';
import { Cara } from '/js/ui/torneo/piezas.js';
import { COLORES, copaAjedrez, rey } from '/js/ui/torneo-ajedrez/piezas.js';
import { Nombre, cuenta, delCuadro, tramo } from './barra.js';
import { Pie } from './directo.js';

const FORMA = (n) => (n <= 5 ? [1, Math.max(1, n)] : n <= 12 ? [2, Math.ceil(n / 2)] : [3, Math.ceil(n / 3)]);

export function Parejas(env) {
  const { tour } = env, cuadro = delCuadro(tour), el = h('section.tor-piz.ta-parejas', { style: COLORES }), segundos = h('b', '');
  const lado = (id, c) => { const p = env.person(id); return h('span.ta-pareja__l', { class: `es-${c}` }, h('span.ta-pareja__c', Cara(p), rey(c)), Nombre(p)); };
  const Pareja = (t, i, semi = false) => h('li.ta-pareja', { class: { 'es-semi': semi }, style: { '--i': String(i) }, aria: { label: `Tablero ${t.n}: ${env.person(t.white).name}, con blancas, y ${env.person(t.black).name}, con negras` } }, lado(t.white, 'w'), h('span.ta-mesa', h('small', 'Tablero'), h('b', String(t.n))), lado(t.black, 'b'));
  const Libra = (id, i, sub, mas) => { const p = env.person(id); return h('li.ta-libra', { style: { '--i': String(i) } }, h('span.ta-pareja__c', Cara(p)), h('span', Nombre(p), h('small', sub)), mas ? h('i', mas) : null); };

  function pinta() {
    const t = env.tour, grandes = t.tables.filter((x) => cuadro.includes(x.n)), resto = t.tables.filter((x) => !cuadro.includes(x.n)), descansa = t.resting, final = t.stage === 'final';
    const todas = resto.length + (descansa !== null ? 1 : 0), [cols, rows] = grandes.length ? [todas <= 4 ? 1 : todas <= 10 ? 2 : 3, Math.ceil(todas / (todas <= 4 ? 1 : todas <= 10 ? 2 : 3))] : FORMA(todas);
    // con las del cuadro arriba queda menos alto: con muchas filas, las caras se encogen para que quepan (los nombres, nunca por debajo de 26 px de los de 1080)
    const prietas = grandes.length > 0 && rows >= 5, cara = Math.round((25 / rows - 0.7) * 100) / 100;
    const sub = final ? 'La Gran Final y las últimas partidas, a la vez.' : grandes.length ? 'Las semifinales y las demás partidas, a la vez.' : `${t.total <= 6 ? 'Todos jugáis contra todos.' : 'Cada cual, con alguien que va parecido.'}${descansa !== null ? ` Sois ${t.here}: en cada ronda descansa una persona distinta.` : ''}`;
    const libra = descansa === null ? null : Libra(descansa, resto.length + 2, final ? 'Descansa y presenta la Gran Final' : grandes.length ? 'Descansa y presenta las semifinales' : 'Descansa y se lleva 1 punto', grandes.length ? null : '+1');
    el.replaceChildren(h('header.tor-cab', h('div', h('h1', { tabindex: '-1' }, '¿Con quién te toca?'), h('p', sub)), h('span.ta-cuenta', h('small', 'Empezamos en'), segundos)),
      ...(grandes.length ? [h('ul.ta-parejas__s', { class: { 'es-una': grandes.length === 1 } }, grandes.map((x, i) => h('li', h('span', copaAjedrez(), final ? 'La Gran Final' : 'Semifinal'), h('ul', Pareja(x, i, true)))))] : []),
      h('ul.ta-parejas__l', { class: { 'es-resto': grandes.length > 0, 'tap-prietas': prietas }, dataset: { cols, n: todas }, style: { '--cols': String(cols), '--rows': String(Math.max(rows, grandes.length ? 2 : 1)), ...(prietas ? { '--cara': `${cara}rem`, '--letra': `${Math.max(1.3, Math.min(2.3, cara * 0.5)).toFixed(2)}rem` } : {}) } }, resto.map((x, i) => Pareja(x, i + grandes.length)), libra),
      Pie(tramo(t), 'Nadie se levanta: la partida se abre sola', final && t.cup ? `La final, ${t.cup.minutes} minutos por persona` : `${t.minutes} minutos por persona`));
    tick();
  }
  function tick() { const ms = env.left(); segundos.textContent = ms === null ? '…' : cuenta(ms); }
  pinta();
  return { el, update: pinta, tick, lee: () => `¿Con quién te toca? ${env.tour.tables.map((t) => `Tablero ${t.n}: ${env.person(t.white).name} y ${env.person(t.black).name}.`).join(' ')}` };
}
