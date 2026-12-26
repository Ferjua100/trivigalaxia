// Torneo de ajedrez · MUESTRA: la pizarra. 1rem = 20 px a 1920×1080, como en el torneo del Trivial, y un nombre nunca por debajo de 24 px.
import { h, mount } from '/js/core/dom.js';
import { icon } from '/js/art/index.js';
import { glyph } from '/js/ui/index.js';
import { NAMES, THE } from '/shared/clasicos/ajedrez/notacion.js';
import { pieceAt } from '/shared/clasicos/ajedrez/reglas.js';
import { Cara, Guia, confeti, encogeNombre, nombreEl, rayos } from '/js/ui/torneo/piezas.js';
import { mountBoard } from '/js/views/ajedrez/tablero.js';
import { COLORES, chapa, copaAjedrez, cuantos, medalla, mini, nombreMedalla, reloj, rey } from './torneo-ajedrez.piezas.js';
import { FINAL, gente, mesas, posicion, puntos, quien } from './torneo-ajedrez.datos.js';

const pon = (main, el) => { main.classList.add('tor-pizarra'); mount(main, el); encogeNombre(main, '[data-fit]', { min: 0.6, minPx: 24 }); return el; };
const Nombre = (p, tag = 'b') => h(tag, { dataset: { fit: '' } }, nombreEl(p.name));
const dato = (ic, text) => h('span.tor-dato', icon(ic, { size: null }), text);
const Pie = (ronda, cartel, dice) => h('footer.tor-pie-ronda', h('span.tor-luz', ronda), h('span.tor-pie__cartel', cartel), h('span.tor-pie__dice', dice));
/** Con ?n=, la misma muestra con otra cantidad de gente. */
function sala(q) {
  const base = mesas(), n = Number(q.get('n') ?? 19), total = Math.floor(n / 2);
  return { lista: Array.from({ length: total }, (_, i) => ({ ...base[i % base.length], mesa: i + 1 })), descansa: n % 2 ? quien(1) : null };
}
const conQue = (m) => NAMES[(pieceAt(m.pos, m.last.to) ?? 'P').toLowerCase()];

/* ───── con quién toca ───── */
const FORMA = (n) => (n <= 5 ? [1, n] : n <= 12 ? [2, Math.ceil(n / 2)] : [3, Math.ceil(n / 3)]);
export function Parejas(main, q) {
  const { lista, descansa } = sala(q), all = lista.length + (descansa ? 1 : 0), [cols, rows] = FORMA(all);
  const lado = (p, c) => h('span.ta-pareja__l', { class: `es-${c}` }, h('span.ta-pareja__c', Cara(p), rey(c)), Nombre(p));
  pon(main, h('section.tor-piz.ta-parejas', h('header.tor-cab', h('div', h('h1', '¿Con quién te toca?'), h('p', Number(q.get('n') ?? 19) <= 6 ? 'Todos jugáis contra todos.' : 'Cada cual, con alguien que va parecido.')), h('span.ta-cuenta', h('small', 'Empezamos en'), h('b', '15'))),
    h('ul.ta-parejas__l', { dataset: { cols }, style: { '--cols': String(cols), '--rows': String(rows) } },
      lista.map((m, i) => h('li.ta-pareja', { style: { '--i': String(i) } }, lado(m.blancas, 'w'), h('span.ta-mesa', h('small', 'Tablero'), h('b', String(m.mesa))), lado(m.negras, 'b'))),
      descansa ? h('li.ta-libra', { style: { '--i': String(lista.length) } }, h('span.ta-pareja__c', Cara(descansa)), h('span', Nombre(descansa), h('small', 'Descansa y se lleva 1 punto')), h('i', '+1')) : null),
    Pie('Ronda 3 de 4', 'Nadie se levanta: la partida se abre sola', '7 minutos por persona')));
}

/* ───── todas las mesas ───── */
const REJA = (n) => (n <= 4 ? [n, 1] : n <= 6 ? [3, 2] : n <= 8 ? [4, 2] : n <= 10 ? [5, 2] : n <= 12 ? [6, 2] : n <= 18 ? [6, 3] : [7, 3]);
function Mesa(m, i) {
  const abajo = m.pos.board.indexOf(m.pos.turn === 'w' ? 'K' : 'k') >= 32;       // el rey en jaque, a la vista: el letrero va al otro lado
  const fila = (p, c) => { const on = !m.end && m.pos.turn === c; return h('div.ta-vivo__p', { class: { 'es-turno': on, 'es-largo': p.name.length > 10 } }, Cara(p), Nombre(p), m.end ? (m.gana === p ? h('span.ta-gana', '+1') : null) : reloj(m.reloj[c], { on })); };
  return h('li.ta-vivo', { class: { 'es-fin': m.end, 'es-nuevo': m.mesa === 8 }, style: { '--i': String(i) } }, h('i.ta-vivo__n', String(m.mesa)), fila(m.negras, 'b'),
    h('div.ta-vivo__t', mini({ ...m, label: `Tablero ${m.mesa}` }), m.end ? h('span.ta-vivo__fin', { class: { 'es-arriba': abajo } }, '¡Jaque mate!') : m.jaque ? h('span.ta-vivo__jaque', { class: { 'es-arriba': abajo } }, '¡Jaque!') : null), fila(m.blancas, 'w'));
}
function PantallaDirecto(q) {
  const { lista } = sala(q), [cols, rows] = REJA(lista.length), vivas = lista.filter((m) => !m.end).length, ultimo = lista.find((m) => m.mesa === 8);
  return h('section.tor-piz.ta-directo', h('header.tor-cab', h('div', h('h1', 'Las partidas, en directo')), dato('reloj', 'Como mucho, 6 minutos más')),
    h('ul.ta-directo__l', { dataset: { cols }, style: { '--cols': String(cols), '--rows': String(rows) } }, lista.map(Mesa),
      cols * rows > lista.length && ultimo ? h('li.ta-vivo.ta-vivo--libra', h('small', 'Lo último'), h('span.ta-vivo__guia', Cara(ultimo.gana, { animated: true })), Nombre(ultimo.gana), h('p', `¡Jaque mate con ${THE[(pieceAt(ultimo.pos, ultimo.last.to) ?? 'P').toLowerCase()]}!`)) : null),
    Pie('Ronda 3 de 4', h('span.ta-suceso', h('i', rey(Number(q.get('n') ?? 19) < 16 ? 'w' : 'b')), h('b', Number(q.get('n') ?? 19) < 16 ? 'Yuca' : 'Quasar'), ' acaba de dar jaque mate'), `Quedan ${vivas} partidas`));
}
export const Directo = (main, q) => { pon(main, PantallaDirecto(q)); };

/** El momento grande: ocupa la pizarra unos segundos y se quita solo. Solo se nombra a quien gana. */
export function Mate(main, q) {
  const m = mesas()[7], atras = PantallaDirecto(q); atras.inert = true;
  pon(main, h('div.ta-capas', atras, h('section.ta-mate', { style: COLORES }, confeti({ n: 70, seed: 'mate' }), h('div.ta-mate__t', mini({ ...m, label: 'El jaque mate' })),
    h('div.ta-mate__x', h('p.ta-mate__m', 'Tablero 8'), h('h1', '¡Jaque', h('br'), 'mate!'), h('div.ta-mate__q', rayos('#FFD34D'), Cara(m.gana, { animated: true })), Nombre(m.gana), h('p', `Con ${THE[Object.keys(NAMES).find((k) => NAMES[k] === conQue(m))]}, en ${m.jugadas} jugadas`)))));
}

/* ───── la Gran Final ───── */
const F = [quien(4), quien(18)];
export function Finalistas(main) {
  const card = (p, c) => h('div.tor-presenta__quien', h('div.tor-presenta__cara', Cara(p, { animated: true }), Guia(p, 'cheer')), Nombre(p), h('p', `Llega con ${cuantos(puntos(p.i))}`));
  pon(main, h('section.tor-piz.tor-presenta.ta-presenta', { style: COLORES }, h('header', h('p', 'Ronda 4 acabada'), h('h1', '¡La Gran Final!')),
    h('div.tor-presenta__medio', { dataset: { n: 2 } }, card(F[0], 'w'), h('div.tor-presenta__copa', rayos('#FFD34D'), copaAjedrez({ animated: true })), card(F[1], 'b')),
    h('p.ta-presenta__pie', icon('calendario', { size: null }), h('span', h('b', 'El jueves 21'), ' juegan por la Copa. El resto juega también su última partida.'))));
}
export async function Final(main) {
  const p = posicion(FINAL, 30), lado = (one, c, ms) => { const on = p.pos.turn === c; return h('div.ta-final__p', { class: { 'es-turno': on } }, h('div.ta-final__c', on ? rayos('#FFD34D') : null, Cara(one), rey(c)), Nombre(one), reloj(ms, { on }), h('span.ta-final__toca', on ? 'Le toca' : '\u00a0')); };
  const caja = h('div.ta-final__t');
  pon(main, h('section.tor-piz.ta-final', { style: COLORES }, h('header.tor-cab', h('div', h('h1', 'La Gran Final')), chapa('Por la Copa de Ajedrez')), h('div.ta-final__m', lado(F[0], 'w', 274_000), caja, lado(F[1], 'b', 151_000)),
    Pie('Jueves 21', 'Si hay empate, otra partida cortita', h('span.tor-dato', icon('ojo', { size: null }), '15 mirando · 1 partida más'))));
  const b = mountBoard(caja, { readOnly: true, coords: true });
  b.set({ pos: p.pos, last: p.last, turn: p.pos.turn });
}

/** Antes de la Copa, las cinco últimas jugadas otra vez y despacio: hay quien estaba acabando su partida. */
export function Repite(main) {
  const p = posicion(FINAL, 32), caja = h('div.ta-final__t'), lado = (one, c) => h('div.ta-final__p', h('div.ta-final__c', Cara(one), rey(c)), Nombre(one));
  pon(main, h('section.tor-piz.ta-final.ta-repite', { style: COLORES }, h('header.tor-cab', h('div', h('h1', 'Así ha acabado la Gran Final')), h('ol.ta-puntitos', { aria: { label: 'Jugada 4 de 5' } }, [1, 2, 3, 4, 5].map((n) => h('li', { class: { 'es-ya': n <= 4 } })))), h('div.ta-final__m', lado(F[0], 'w'), caja, lado(F[1], 'b')),
    Pie('La Gran Final', '¡Atención a la última jugada!', 'Y luego, la Copa')));
  mountBoard(caja, { readOnly: true, coords: true }).set({ pos: p.pos, last: p.last });
}
/** Cuando el portátil del docente es lo que se ve en la pizarra: la barra del torneo del Trivial, con lo de aquí. No dice nada de nadie. */
export function ConBarra(main, q) {
  const boton = (ic, t, punto) => h('button.tor-barra__boton', { type: 'button' }, h('span.tor-barra__icono', icon(ic, { size: null })), h('span.tor-barra__letra', t), punto ? h('i.tor-barra__punto', '1') : null);
  pon(main, h('div.ta-capas', PantallaDirecto(q), h('div.tor-barra.is-on.ta-barra', { role: 'toolbar', aria: { label: 'Mandos del torneo' } }, h('div.tor-barra__botones', boton('pausa', 'Pausar'), boton('calendario', 'Acabar por hoy'), boton('juegos', 'Las partidas'), boton('info', 'Hay algo que decidir', true), boton('sonido-on', 'Sonido'), boton('menu', 'Más')))));
}
/** La sala de espera, en grande. */
export function Espera(main) {
  const estan = gente.filter((p) => ![15, 16].includes(p.i));
  pon(main, h('section.tor-piz.ta-foto.ta-espera', { style: COLORES }, h('span.ta-espera__copa', copaAjedrez({ animated: true })), h('h1', '¡Hoy, rondas 3 y 4!'), h('p', `Ya estáis ${estan.length} de 19`), h('div.ta-foto__m', h('ul', estan.map((p, i) => h('li', { style: { '--i': String(i) } }, Cara(p), Nombre(p))))), Pie('Martes 19', 'Abre TriviGalaxia y toca «Entrar»', 'La Gran Final: el jueves 21')));
}

/** Tablas en la final: otra más corta, con los colores cambiados. */
export function Empate(main) {
  const card = (p, c) => h('div.tor-presenta__quien', h('div.tor-presenta__cara', Cara(p, { animated: true }), h('span.ta-presenta__rey', rey(c))), Nombre(p), h('p', c === 'w' ? 'Ahora, con blancas' : 'Ahora, con negras'));
  pon(main, h('section.tor-piz.tor-presenta.ta-presenta', { style: COLORES }, h('header', h('p', 'La Gran Final'), h('h1', '¡Empate!')),
    h('div.tor-presenta__medio', { dataset: { n: 2 } }, card(F[1], 'w'), h('div.ta-corta', icon('reloj', { size: null }), h('b', '3'), h('span', 'minutos', h('br'), 'por persona')), card(F[0], 'b')),
    h('p.ta-presenta__pie', icon('recargar', { size: null }), h('span', h('b', 'Otra partida cortita.'), ' Si hay otro empate, la Copa es para Marea, que llegó por delante.'))));
}

/* ───── entre rondas ───── */
export function Entre(main) {
  const van = gente.map((p) => ({ p, n: puntos(p.i, 3) })).filter((x) => x.n >= 2.5).sort((a, b) => b.n - a.n);
  const lo = [['rayo', `Mate con ${THE[(pieceAt(mesas()[0].pos, mesas()[0].last.to) ?? 'P').toLowerCase()]}`, quien(11), 'La primera partida en acabar'], ['escudo', '¡Qué igualado!', quien(13), 'Tablas en el último minuto'], ['cerebro', 'Una partida larguísima', quien(12), '38 jugadas']];
  const pasos = ['Ronda 1', 'Ronda 2', 'Ronda 3', 'Ronda 4', 'Gran Final'];
  pon(main, h('section.tor-piz.ta-entre', { style: COLORES }, h('header.tor-cab', h('div', h('h1', '¡Ronda 3 acabada!'), h('p', 'Tus puntos, en tu portátil.')), h('ol.ta-pasos', pasos.map((t, i) => h('li', { class: { 'es-hecho': i < 3, 'es-ya': i === 3, 'es-final': i === 4 } }, h('i', i < 3 ? glyph('check') : i === 4 ? copaAjedrez() : String(i + 1)), h('span', t))))),
    h('div.ta-entre__m', h('section.ta-van', h('h2', 'Van delante'), h('ul', van.map(({ p, n }) => h('li', Cara(p), Nombre(p), h('span.ta-van__n', h('b', cuantos(n).split(' ')[0]), h('small', cuantos(n).split(' ')[1])))))),
      h('section.ta-lomejor', h('h2', 'Lo mejor de la ronda'), h('ul', lo.map(([ic, t, p, x]) => h('li', h('span.ta-lomejor__c', Cara(p), h('i', icon(ic, { size: null }))), h('span', h('small', t), Nombre(p), h('em', x))))))),
    Pie('Ronda 4: enseguida', 'Las dos personas con más puntos jugarán la Gran Final', 'La final: el jueves 21')));
}

/* ───── la ceremonia ───── */
export function Ceremonia(main) {
  const lado = (n, p) => h('div.ta-podio__l', { class: `es-${n}` }, h('div.ta-podio__c', Cara(p), h('span.ta-podio__m', medalla(n))), h('div.ta-podio__b', Nombre(p), h('small', nombreMedalla(n))));
  pon(main, h('section.tor-piz.tor-plena.tor-ceremonia.ta-ceremonia', { style: COLORES, dataset: { scene: 'copa' } }, h('h1.tor-ceremonia__titulo', '¡La Copa ya tiene nombre!'), h('div.tor-plena__sitio', h('div.tor-esc.tor-esc--copa.tor-esc--pizarra', confeti({ n: 110, seed: 'copa-ajedrez' }),
    h('div.ta-podio', lado(2, F[1]),
      h('article.tor-podio', rayos('#FFD34D'), h('div.tor-podio__top', h('div.tor-podio__face', Cara(F[0], { animated: true })), h('div.tor-podio__guide', Guia(F[0], 'cheer', { animated: true })), h('div.tor-podio__cup', copaAjedrez({ animated: true }))), h('div.tor-podio__base', h('b.tor-podio__name', { dataset: { fit: '' } }, nombreEl(F[0].name)), chapa())),
      lado(3, quien(10)))))));
}
export function Foto(main) {
  pon(main, h('section.tor-piz.ta-foto', { style: COLORES }, confeti({ n: 60, seed: 'foto-ajedrez' }), h('h1', '¡Bravo, 3.º B!'), h('p', 'Habéis jugado 45 partidas de ajedrez'),
    h('div.ta-foto__m', h('ul', gente.map((p, i) => h('li', { class: { 'es-copa': p === F[0] }, style: { '--i': String(i) } }, Cara(p), p === F[0] ? h('span.ta-foto__copa', copaAjedrez()) : p === F[1] || p === quien(10) ? h('span.ta-foto__copa.es-med', medalla(p === F[1] ? 2 : 3)) : null, Nombre(p))))), Pie('Fin del torneo', 'Premio para cada persona, en su portátil', '19 han jugado')));
}
