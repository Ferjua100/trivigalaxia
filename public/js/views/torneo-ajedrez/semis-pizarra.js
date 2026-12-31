// Clásicos · AJEDREZ · TORNEO · LA PIZARRA: las semifinales, en directo (docs/TORNEO-AJEDREZ.md §6 `semis`, §6.6).
//
// Las dos, en grande; las demás partidas, pequeñas y de ocho en ocho (con más, van pasando). Al acabar una, cinco segundos de «¡Marea pasa a la Gran
// Final!» con el cuadro, y vuelve el directo con «¡Pasa!» junto a su nombre: a quien no pasa no se le nombra. Los jaques mate no tapan nunca esta
// pantalla: van a la tira. Junto a «Las demás partidas», un número que solo sube: los jaques mate de toda la clase.
import { h, mount } from '/js/core/dom.js';
import { Cara } from '/js/ui/torneo/piezas.js';
import { COLORES, copaAjedrez, mini, rey } from '/js/ui/torneo-ajedrez/piezas.js';
import { TIMINGS } from '/shared/clasicos/ajedrez/torneo-online.js';
import { Nombre, enJuego } from './barra.js';
import { Pie, Reloj, Suceso, dice, ganaDe, partidas, relojes } from './directo.js';
import { Pasa } from './cuadro-pizarra.js';

const POR_PAGINA = 8, PAGINA_MS = 8000;

export function Semis(env) {
  const grandes = h('ul.ta-semis__g'), lista = h('ul'), titulo = h('h2'), capas = h('div.ta-capas');
  const el = h('section.tor-piz.ta-semis', { style: COLORES }, h('header.tor-cab', h('div', h('h1', { tabindex: '-1' }, 'Las semifinales, en directo')), h('p.ta-semis__q', copaAjedrez(), h('span', 'Quien gane juega la ', h('b', 'Gran Final')))),
    h('div.ta-semis__m', grandes, h('section.ta-semis__r', titulo, lista)), h('footer'));
  capas.append(el);
  let ultimo = null, pagina = 0, giro = Date.now(), encima = null;

  /** Una semifinal. Los colores, los de su mesa de ahora: en la cortita van cambiados. */
  function Grande(g) {
    const t = env.mesa(g.n), x = t ? env.tablero(g.n) : null, [w, b] = t ? [t.white, t.black] : g.ids, fin = g.state === 'done', corta = g.state === 'tie' || g.leg === 2;
    const fila = (id, c, k) => { const p = env.person(id), on = !fin && g.state === 'playing' && x?.t === c; return h('div.ta-semi__p', { class: [`es-${c}`, { 'es-turno': on }] }, h('span.ta-semi__c', Cara(p), rey(c)), Nombre(p), fin ? (g.won === id ? h('span.ta-semi__pasa', '¡Pasa!') : null) : g.state === 'playing' && t ? Reloj(env, g.n, k) : null); };
    const cartel = g.state === 'tie' ? '¡Empate! Otra partida cortita' : g.state === 'saved' ? 'Guardada: sigue otro día' : corta ? '¡Empate! La cortita' : 'Semifinal';
    return h('li.ta-semi', { class: { 'es-fin': fin }, dataset: { n: g.n } }, h('span.ta-semi__s', cartel), fila(b, 'b', 1),
      h('div.ta-semi__t', x ? mini({ ...x, label: `Semifinal: ${env.person(w).name} y ${env.person(b).name}${x.k ? '. Jaque.' : ''}` }) : h('span.ta-mini.es-vacio'), x?.k && !fin ? h('span.ta-vivo__jaque', '¡Jaque!') : null), fila(w, 'w', 0));
  }
  function Chica(t) {
    const x = env.tablero(t.n), fin = t.state === 'done', gana = fin ? ganaDe(env.tour, t) : null;
    const fila = (id, c, k) => { const p = env.person(id), on = !fin && t.state === 'playing' && x?.t === c; return h('div.ta-chica__p', { class: { 'es-turno': on } }, h('span', Cara(p), fin ? (gana === id ? h('span.ta-gana', 'Gana') : null) : Reloj(env, t.n, k)), Nombre(p)); };
    return h('li.ta-chica', { class: { 'es-fin': fin }, dataset: { n: t.n } }, h('div.ta-chica__t', x ? mini({ ...x, label: dice(env, t, x) }) : h('span.ta-mini.es-vacio'), fin ? h('i.ta-chica__m', 'Fin') : null), h('div.ta-chica__x', fila(t.black, 'b', 1), fila(t.white, 'w', 0)));
  }
  const resto = () => { const ns = (env.tour.cup?.semis ?? []).map((g) => g.n); return env.tour.tables.filter((t) => !ns.includes(t.n)); };
  function pintaResto() {
    const { tour } = env, todas = resto(), paginas = Math.max(1, Math.ceil(todas.length / POR_PAGINA));
    pagina %= paginas;
    mount(titulo, paginas > 1 ? 'Las demás' : 'Las demás partidas', h('span.ta-semis__reto', h('b', String(tour.mates ?? 0)), tour.mates === 1 ? ' jaque mate de la clase' : ' jaques mate de la clase'),
      paginas > 1 ? h('span.ta-semis__pag', { role: 'img', aria: { label: `Página ${pagina + 1} de ${paginas}` } }, Array.from({ length: paginas }, (_, i) => h('i', { class: { 'es-on': i === pagina } }))) : null);
    const ver = todas.slice(pagina * POR_PAGINA, (pagina + 1) * POR_PAGINA);
    mount(lista, ver.map(Chica), ver.length < POR_PAGINA && ultimo && ultimo.kind !== 'pass' ? h('li.ta-chica.es-ultimo', h('small', 'Lo último'), Cara(env.person(ultimo.id), { animated: true }), Nombre(env.person(ultimo.id)), h('p', ultimo.text)) : null);
    for (const b of lista.querySelectorAll('.ta-chica__p > b')) if (b.scrollWidth > b.clientWidth + 1 && b.textContent.includes('_')) b.classList.add('is-dos');      // un nombre muy largo, en dos líneas
  }
  function pinta() {
    const { tour } = env, corta = (tour.cup?.semis ?? []).find((g) => g.state !== 'done' && (g.state === 'tie' || g.leg === 2) && g.first !== null) ?? null;
    mount(grandes, (tour.cup?.semis ?? []).map(Grande));
    pintaResto();
    el.lastChild.replaceWith(Pie(tour.phase === 'resume' ? 'Primero, lo que quedó a medias' : 'Semifinales', ultimo && ultimo.kind !== 'pass' && !corta ? Suceso(ultimo) : corta ? `Si vuelven a empatar, pasa ${env.person(corta.first).name}, que llegó por delante` : 'Si hay empate, otra partida cortita', partidas(enJuego(tour).length)));
    env.encoge(el);
  }
  function quita() { if (!encima) return; clearTimeout(encima.timer); encima.el.remove(); encima = null; el.inert = false; }

  pinta();
  return {
    el: capas, update: pinta,
    boards(changed) {
      const semis = (env.tour.cup?.semis ?? []);
      for (const x of changed) {
        const g = semis.find((one) => one.n === x.n), node = (g ? grandes : lista).querySelector(`[data-n="${x.n}"]`), t = env.mesa(x.n);
        if (node && (g || t)) node.replaceWith(g ? Grande(g) : Chica(t));
      }
      env.encoge(el);
    },
    tick() {
      relojes(env, el);
      if (Date.now() - giro > PAGINA_MS) { giro = Date.now(); if (resto().length > POR_PAGINA) { pagina += 1; pintaResto(); env.encoge(lista); } }
    },
    moment(m) {
      ultimo = m;
      if (m.kind === 'pass' && (env.tour.cup?.semis ?? []).some((g) => g.state !== 'done')) {
        quita(); encima = Pasa(env, m); el.inert = true; capas.append(encima.el); env.encoge(encima.el); encima.shown(); env.suena('win');
        encima.timer = setTimeout(quita, TIMINGS.passMs);
      }
      pinta();
    },
    lee: () => `Las semifinales, en directo. ${(env.tour.cup?.semis ?? []).map((g) => `${env.person(g.ids[0]).name} y ${env.person(g.ids[1]).name}${g.won ? `: ha pasado ${env.person(g.won).name}` : ''}.`).join(' ')}`,
    destroy: quita,
  };
}
