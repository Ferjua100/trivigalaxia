// Torneo de ajedrez · MUESTRA: la pizarra. 1rem = 20 px a 1920×1080, como en el torneo del Trivial, y un nombre nunca por debajo de 24 px.
import { h, mount } from '/js/core/dom.js';
import { icon } from '/js/art/index.js';
import { glyph } from '/js/ui/index.js';
import { NAMES, THE } from '/shared/clasicos/ajedrez/notacion.js';
import { pieceAt } from '/shared/clasicos/ajedrez/reglas.js';
import { Cara, Guia, confeti, encogeNombre, nombreEl, rayos } from '/js/ui/torneo/piezas.js';
import { mountBoard } from '/js/views/ajedrez/tablero.js';
import { COLORES, chapa, copaAjedrez, cuantos, medalla, mini, nombreMedalla, reloj, rey } from './torneo-ajedrez.piezas.js';
import { FINAL, FINALISTAS, SEMIS, TABLEROS, gente, mesas, posicion, puntos, quien } from './torneo-ajedrez.datos.js';
import { Cuadro, anima, corona, pasa } from './torneo-ajedrez.cuadro.js';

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
const lado = (p, c) => h('span.ta-pareja__l', { class: `es-${c}` }, h('span.ta-pareja__c', Cara(p), rey(c)), Nombre(p));
const Pareja = (m, i, semi = false) => h('li.ta-pareja', { class: { 'es-semi': semi }, style: { '--i': String(i) } }, lado(m.blancas, 'w'), h('span.ta-mesa', h('small', 'Tablero'), h('b', String(m.mesa))), lado(m.negras, 'b'));
const Libra = (p, i, sub = 'Descansa y se lleva 1 punto', mas = '+1') => h('li.ta-libra', { style: { '--i': String(i) } }, h('span.ta-pareja__c', Cara(p)), h('span', Nombre(p), h('small', sub)), mas ? h('i', mas) : null);
const Empezamos = () => h('span.ta-cuenta', h('small', 'Empezamos en'), h('b', '15'));
export function Parejas(main, q) {
  const { lista, descansa } = sala(q), all = lista.length + (descansa ? 1 : 0), [cols, rows] = FORMA(all);
  pon(main, h('section.tor-piz.ta-parejas', h('header.tor-cab', h('div', h('h1', '¿Con quién te toca?'), h('p', Number(q.get('n') ?? 19) <= 6 ? 'Todos jugáis contra todos.' : 'Cada cual, con alguien que va parecido.')), Empezamos()),
    h('ul.ta-parejas__l', { dataset: { cols }, style: { '--cols': String(cols), '--rows': String(rows) } }, lista.map((m, i) => Pareja(m, i)), descansa ? Libra(descansa, lista.length) : null),
    Pie('Ronda 3 de 3', 'Nadie se levanta: la partida se abre sola', '7 minutos por persona')));
}
/** Con quién toca cuando hay semifinales: las dos, arriba y en oro; y todas las demás partidas. */
export function ParejasSemis(main) {
  const todas = mesas(3), semis = todas.filter((m) => TABLEROS.includes(m.mesa)), resto = todas.filter((m) => !TABLEROS.includes(m.mesa));
  pon(main, h('section.tor-piz.ta-parejas', { style: COLORES }, h('header.tor-cab', h('div', h('h1', '¿Con quién te toca?'), h('p', 'Las semifinales y las demás partidas, a la vez.')), Empezamos()),
    h('ul.ta-parejas__s', semis.map((m, i) => h('li', h('span', copaAjedrez(), 'Semifinal'), h('ul', Pareja(m, i, true))))),
    h('ul.ta-parejas__l.es-resto', { dataset: { cols: 2 }, style: { '--cols': '2', '--rows': '4' } }, resto.map((m, i) => Pareja(m, i + 2)), Libra(quien(3), 9, 'Descansa y presenta las semifinales', null)),
    Pie('Semifinales', 'Nadie se levanta: la partida se abre sola', '7 minutos por persona')));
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
    Pie('Ronda 3 de 3', h('span.ta-suceso', h('i', rey(Number(q.get('n') ?? 19) < 16 ? 'w' : 'b')), h('b', Number(q.get('n') ?? 19) < 16 ? 'Yuca' : 'Quasar'), ' acaba de dar jaque mate'), `Quedan ${vivas} partidas`));
}
export const Directo = (main, q) => { pon(main, PantallaDirecto(q)); };

/** El momento grande: ocupa la pizarra unos segundos y se quita solo. Solo se nombra a quien gana. */
export function Mate(main, q) {
  const m = mesas()[7], atras = PantallaDirecto(q); atras.inert = true;
  pon(main, h('div.ta-capas', atras, h('section.ta-mate', { style: COLORES }, confeti({ n: 70, seed: 'mate' }), h('div.ta-mate__t', mini({ ...m, label: 'El jaque mate' })),
    h('div.ta-mate__x', h('p.ta-mate__m', 'Tablero 8'), h('h1', '¡Jaque', h('br'), 'mate!'), h('div.ta-mate__q', rayos('#FFD34D'), Cara(m.gana, { animated: true })), Nombre(m.gana), h('p', `Con ${THE[Object.keys(NAMES).find((k) => NAMES[k] === conQue(m))]}, en ${m.jugadas} jugadas`)))));
}

/* ───── EL CUADRO ───── */
const DIA_FINAL = 'El jueves 21';
/** `?en=ms`: la animación parada en ese momento, para las capturas. */
const enMarcha = (q, fn) => { fn(); const en = q.get('en'); if (en !== null) for (const a of document.getAnimations()) { a.pause(); a.currentTime = Number(en); } };
/** Se anuncian las semifinales: la clase entera, abajo; cuatro caras vuelan a su casilla, de una en una. El resto sigue ahí: también juega. */
export function Anuncio(main, q) {
  const cuadro = Cuadro({ semis: SEMIS, cuando: DIA_FINAL }), clase = h('ul.ta-clase', gente.map((p) => h('li', { dataset: { p: p.id }, class: { 'es-fuera': SEMIS.flat().includes(p) } }, Cara(p))));
  pon(main, h('section.tor-piz.ta-cuadros.es-anuncio', { style: COLORES }, h('header', h('h1', '¡Las semifinales!')), cuadro, clase, h('p.ta-cuadros__pie', h('b', 'Había empate a puntos.'), ' Han contado los puntos de los rivales.')));
  enMarcha(q, () => anima(cuadro, { desde: (id) => clase.querySelector(`[data-p="${id}"] .tor-cara`) }));
}
/** Acaba una semifinal y la otra sigue: cinco segundos a pantalla completa, y la cara sube por el cuadro. A quien no pasa no se le nombra. */
export function Pasa(main, q) {
  const [a, b] = SEMIS[1], cuadro = Cuadro({ semis: SEMIS, gana: [FINALISTAS[0], null], cuando: DIA_FINAL });
  pon(main, h('section.tor-piz.ta-cuadros', { style: COLORES }, h('header', h('h1', '¡Marea pasa a la Gran Final!')), cuadro, h('p.ta-cuadros__pie', h('b', `${a.name} y ${b.name}`), ' siguen jugando. ¿Quién será la otra persona?')));
  enMarcha(q, () => pasa(cuadro));
}
/** Con 7 personas o menos no hay semifinales: el cuadro es solo la partida del medio. */
export function Solo(main) {
  pon(main, h('section.tor-piz.ta-cuadros', { style: COLORES }, h('header', h('h1', '¡La Gran Final!')), Cuadro({ solo: true, gana: FINALISTAS, cuando: DIA_FINAL }), h('p.ta-cuadros__pie', h('b', 'Las dos personas con más puntos,'), ' por la Copa.')));
}
/** Las dos semifinales en grande y las demás partidas al lado. Con más de ocho, van pasando. `como`: 'pasa', ya ha acabado · 'corta', van por la cortita */
function Grande(m, como = null) {
  const fin = como === 'pasa', fila = (p, c) => { const on = !fin && m.pos.turn === c; return h('div.ta-semi__p', { class: [`es-${c}`, { 'es-turno': on }] }, h('span.ta-semi__c', Cara(p), rey(c)), Nombre(p), fin ? (FINALISTAS.includes(p) ? h('span.ta-semi__pasa', '¡Pasa!') : null) : reloj(m.reloj[c], { on })); };
  return h('li.ta-semi', { class: { 'es-fin': fin } }, h('span.ta-semi__s', como === 'corta' ? '¡Empate! La cortita' : 'Semifinal'), fila(m.negras, 'b'), h('div.ta-semi__t', mini({ ...m, label: `Semifinal: ${m.blancas.name} y ${m.negras.name}` }), m.jaque && !fin ? h('span.ta-vivo__jaque', '¡Jaque!') : null), fila(m.blancas, 'w'));
}
function Chica(m) {
  const fila = (p, c) => { const on = !m.end && m.pos.turn === c; return h('div.ta-chica__p', { class: { 'es-turno': on } }, h('span', Cara(p), m.end ? (m.gana === p ? h('span.ta-gana', 'Gana') : null) : reloj(m.reloj[c], { on })), Nombre(p)); };
  return h('li.ta-chica', { class: { 'es-fin': m.end } }, h('div.ta-chica__t', mini({ ...m, label: `Tablero ${m.mesa}` }), m.end ? h('i.ta-chica__m', '¡Mate!') : null), h('div.ta-chica__x', fila(m.negras, 'b'), fila(m.blancas, 'w')));
}
export function Semis(main, q) {
  const una = q.has('una'), corta = q.has('corta'), todas = mesas(3), semis = TABLEROS.map((n) => todas[n - 1]), base = todas.filter((m) => !TABLEROS.includes(m.mesa)), n = Number(q.get('n') ?? 19), cuantas = Math.floor(n / 2) - 2;
  const resto = Array.from({ length: cuantas }, (_, i) => base[i % base.length]), paginas = Math.ceil(cuantas / 8), vivas = resto.filter((m) => !m.end).length + (una ? 1 : 2), mate = base.find((m) => m.end);
  pon(main, h('section.tor-piz.ta-semis', { style: COLORES }, h('header.tor-cab', h('div', h('h1', 'Las semifinales, en directo')), h('p.ta-semis__q', copaAjedrez(), h('span', 'Quien gane juega la ', h('b', 'Gran Final')))),
    h('div.ta-semis__m', h('ul.ta-semis__g', [Grande(semis[0], una ? 'pasa' : null), Grande(corta ? { ...semis[1], ...posicion(FINAL, 12), blancas: semis[1].negras, negras: semis[1].blancas, reloj: { w: 148_000, b: 161_000 } } : semis[1], corta ? 'corta' : null)]), h('section.ta-semis__r', h('h2', 'Las demás partidas', paginas > 1 ? h('span.ta-semis__pag', { aria: { label: `Página 1 de ${paginas}` } }, Array.from({ length: paginas }, (_, i) => h('i', { class: { 'es-on': !i } }))) : h('span.ta-semis__reto', h('b', '24'), ' jaques mate de la clase')),
      h('ul', resto.slice(0, 8).map(Chica), cuantas < 8 ? h('li.ta-chica.es-ultimo', h('small', 'Lo último'), Cara(mate.gana, { animated: true }), Nombre(mate.gana), h('p', '¡Jaque mate!')) : null))),
    Pie('Semifinales', h('span.ta-suceso', h('i', rey('w')), h('b', mate.gana.name), ' acaba de dar jaque mate'), `Quedan ${vivas} partidas`)));
  for (const b of main.querySelectorAll('.ta-chica__p > b')) if (b.scrollWidth > b.clientWidth + 1 && b.textContent.includes('_')) b.classList.add('is-dos');   // un nombre muy largo, en dos líneas
}
/** Ya hay finalistas: cada cara sigue su línea hasta la final. */
export function YaFinal(main, q) {
  const cuadro = Cuadro({ semis: SEMIS, gana: FINALISTAS, cuando: DIA_FINAL });
  pon(main, h('section.tor-piz.ta-cuadros', { style: COLORES }, h('header', h('h1', '¡Marea y Quasar, a la Gran Final!')), cuadro, h('p.ta-cuadros__pie', icon('calendario', { size: null }), h('span', h('b', DIA_FINAL), ' juegan por la Copa. Y a la vez, las últimas partidas.'))));
  enMarcha(q, () => pasa(cuadro));
}
/** El cuadro, completo: la Copa ya tiene quien la gana. */
export function CuadroCopa(main, q) {
  const cuadro = Cuadro({ semis: SEMIS, gana: FINALISTAS, copa: F[0] });
  pon(main, h('section.tor-piz.ta-cuadros.es-copa-ya', { style: COLORES }, confeti({ n: 90, seed: 'cuadro' }), h('header', h('h1', '¡La Copa es para Marea!')), cuadro));
  enMarcha(q, () => corona(cuadro));
}

/* ───── la Gran Final ───── */
const F = FINALISTAS;
export function Finalistas(main) {
  const card = (p, c) => h('div.tor-presenta__quien', h('div.tor-presenta__cara', Cara(p, { animated: true }), Guia(p, 'cheer')), Nombre(p), h('p', c === 'w' ? 'Con blancas' : 'Con negras'));
  pon(main, h('section.tor-piz.tor-presenta.ta-presenta', { style: COLORES }, h('header', h('p', 'Hoy, jueves 21'), h('h1', '¡La Gran Final!')),
    h('div.tor-presenta__medio', { dataset: { n: 2 } }, card(F[0], 'w'), h('div.tor-presenta__copa', rayos('#FFD34D'), copaAjedrez({ animated: true })), card(F[1], 'b')),
    h('p.ta-presenta__pie', icon('jugar', { size: null }), h('span', h('b', 'A la vez, las últimas partidas.'), ' Y al acabar, ¡a mirar la final!'))));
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
  pon(main, h('section.tor-piz.ta-foto.ta-espera', { style: COLORES }, h('span.ta-espera__copa', copaAjedrez({ animated: true })), h('h1', '¡Hoy, ronda 3 y semifinales!'), h('p', `Ya estáis ${estan.length} de 19`), h('div.ta-foto__m', h('ul', estan.map((p, i) => h('li', { style: { '--i': String(i) } }, Cara(p), Nombre(p))))), Pie('Martes 19', 'Abre TriviGalaxia y toca «Entrar»', 'La Gran Final: el jueves 21')));
}

/** Tablas en la final: otra más corta, con los colores cambiados. */
export function Empate(main) {
  const card = (p, c) => h('div.tor-presenta__quien', h('div.tor-presenta__cara', Cara(p, { animated: true }), h('span.ta-presenta__rey', rey(c))), Nombre(p), h('p', c === 'w' ? 'Ahora, con blancas' : 'Ahora, con negras'));
  pon(main, h('section.tor-piz.tor-presenta.ta-presenta', { style: COLORES }, h('header', h('p', 'La Gran Final'), h('h1', '¡Empate!')),
    h('div.tor-presenta__medio', { dataset: { n: 2 } }, card(F[1], 'w'), h('div.ta-corta', icon('reloj', { size: null }), h('b', '3'), h('span', 'minutos', h('br'), 'por persona')), card(F[0], 'b')),
    h('p.ta-presenta__pie', icon('recargar', { size: null }), h('span', h('b', 'Otra partida cortita.'), ' Si hay otro empate, la Copa es para Marea, que llegó por delante.'))));
}

/* ───── entre rondas ───── */
/** Entre las rondas 1 a 3 el cuadro sale vacío: es la meta. Se celebra a quienes van delante y nada más. */
export function Entre(main) {
  const van = gente.filter((p) => puntos(p.i, 2) === 2);
  const lo = [['rayo', 'Mate con la torre', quien(9), 'En 28 jugadas'], ['escudo', '¡Qué defensa!', quien(17), 'Salió de 6 jaques'], ['cerebro', 'Mate con un peón', quien(14), 'En 22 jugadas']];
  const pasos = ['Ronda 1', 'Ronda 2', 'Ronda 3', 'Semifinales', 'Gran Final'];
  pon(main, h('section.tor-piz.ta-entre', { style: COLORES }, h('header.tor-cab', h('div', h('h1', '¡Ronda 2 acabada!'), h('p', 'Tus puntos, en tu portátil.')), h('ol.ta-pasos', pasos.map((t, i) => h('li', { class: { 'es-hecho': i < 2, 'es-ya': i === 2, 'es-final': i === 4 } }, h('i', i < 2 ? glyph('check') : i === 4 ? copaAjedrez() : i === 3 ? icon('corona', { size: null }) : String(i + 1)), h('span', t))))),
    h('div.ta-entre__m.es-meta', h('section.ta-meta', h('h2', 'Las cuatro personas con más puntos entran en el cuadro'), h('p.ta-meta__si', 'Si hay empate, cuentan los puntos de tus rivales.'), Cuadro({ cuando: DIA_FINAL })),
      h('section.ta-lomejor', h('h2', 'Lo mejor de la ronda'), h('ul', lo.map(([ic, t, p, x]) => h('li', h('span.ta-lomejor__c', Cara(p), h('i', icon(ic, { size: null }))), h('span', h('small', t), Nombre(p), h('em', x))))))),
    h('div.ta-meta__van', h('b', 'Van delante hoy'), h('ul', van.map((p) => h('li', Cara(p), Nombre(p)))), h('span', 'Queda una ronda: ¡puede cambiar!')),
    Pie('Hasta el martes 19', 'Ese día, la ronda 3 y las semifinales', 'La final: el jueves 21')));
}

/* ───── la ceremonia ───── */
const BRONCE = [quien(0), quien(10)];       // las dos personas que jugaron semifinales y no la final
export function Ceremonia(main) {
  const lado = (n, gana) => h('div.ta-podio__l', { class: `es-${n}` }, h('div.ta-podio__dos', gana.map((p) => h('div.ta-podio__q', h('div.ta-podio__c', Cara(p), h('span.ta-podio__m', medalla(n)))))), h('div.ta-podio__b', h('div', gana.map((p) => Nombre(p))), h('small', gana.length > 1 ? 'Medallas de bronce' : nombreMedalla(n))));
  pon(main, h('section.tor-piz.tor-plena.tor-ceremonia.ta-ceremonia', { style: COLORES, dataset: { scene: 'copa' } }, h('h1.tor-ceremonia__titulo', '¡La Copa ya tiene nombre!'), h('div.tor-plena__sitio', h('div.tor-esc.tor-esc--copa.tor-esc--pizarra', confeti({ n: 110, seed: 'copa-ajedrez' }),
    h('div.ta-podio', lado(2, [F[1]]),
      h('article.tor-podio', rayos('#FFD34D'), h('div.tor-podio__top', h('div.tor-podio__face', Cara(F[0], { animated: true })), h('div.tor-podio__guide', Guia(F[0], 'cheer', { animated: true })), h('div.tor-podio__cup', copaAjedrez({ animated: true }))), h('div.tor-podio__base', h('b.tor-podio__name', { dataset: { fit: '' } }, nombreEl(F[0].name)), chapa())),
      lado(3, BRONCE))))));
}
export function Foto(main) {
  pon(main, h('section.tor-piz.ta-foto', { style: COLORES }, confeti({ n: 60, seed: 'foto-ajedrez' }), h('h1', '¡Bravo, 3.º B!'), h('p', '45 partidas y 29 jaques mate, entre toda la clase'),
    h('div.ta-foto__m', h('ul', gente.map((p, i) => h('li', { class: { 'es-copa': p === F[0] }, style: { '--i': String(i) } }, Cara(p), p === F[0] ? h('span.ta-foto__copa', copaAjedrez()) : p === F[1] || BRONCE.includes(p) ? h('span.ta-foto__copa.es-med', medalla(p === F[1] ? 2 : 3)) : null, Nombre(p))))), Pie('Fin del torneo', 'Premio para cada persona, en su portátil', '19 han jugado')));
}
