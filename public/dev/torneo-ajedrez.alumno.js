// Torneo de ajedrez · MUESTRA: lo que ve cada persona en su portátil (y en el móvil). Quien mira es Canela, salvo en la final, donde es Quasar.
import { h, mount } from '/js/core/dom.js';
import { icon } from '/js/art/index.js';
import { Button, RewardChips, glyph } from '/js/ui/index.js';
import { openStep } from '/shared/clasicos/ajedrez/aprender.js';
import { Cara, Guia, confeti, encogeNombre, nombreEl, rayos } from '/js/ui/torneo/piezas.js';
import { mountBoard } from '/js/views/ajedrez/tablero.js';
import { puzzleStep } from '/js/views/ajedrez/retos.js';
import { follow } from '/js/views/ajedrez/voz.js';
import { COLORES, Dias, Hechos, chapa, copaAjedrez, cuantos, hechos, medalla, mini, recorrido, reloj, rey } from './torneo-ajedrez.piezas.js';
import { DIAS, camino, gente, mesas, partida, puntos, quien } from './torneo-ajedrez.datos.js';

const YO = quien(6), nada = () => {};
const pon = (main, el, cls = '') => { main.classList.add('tor-sala', ...cls.split(' ').filter(Boolean)); mount(main, el); encogeNombre(main, '[data-fit]', { min: 0.6, minPx: 15 }); return el; };
const Nombre = (p, tag = 'b') => h(tag, { dataset: { fit: '' } }, nombreEl(p.name));

/* ───── ¡te toca con…! ───── */
function VS({ yo, rival, color, titulo, chapaDe, regla, final = false }) {
  const otro = color === 'w' ? 'b' : 'w', manda = { w: 'Blancas: empiezas tú', b: 'Negras: juegas después' };
  const lado = (p, c, mio) => h(`div.tor-vs__lado.tor-vs__lado--${mio ? 'a' : 'b'}`, { class: `es-${c}` }, h('div.tor-vs__fondo'), h('div.tor-vs__quien',
    h('div.tor-vs__caras', Cara(p, { animated: true }), h('span.ta-vs__rey', rey(c))),
    h('div.tor-vs__txt', mio ? h('span.tor-vs__tu', 'Tú') : null, Nombre(p), h('span', mio ? manda[c] : c === 'w' ? 'Blancas: empieza' : 'Negras'))));
  return h('section.tor-vs.ta-vs', { class: { 'es-final': final }, style: COLORES }, lado(yo, color, true), lado(rival, otro, false),
    final ? h('div.ta-vs__copa', rayos('#FFD34D'), copaAjedrez({ animated: true })) : h('div.tor-vs__v', { aria: { label: 'Empieza en 5' } }, h('span', '5')),
    h('div.ta-vs__arriba', h('h1', titulo), chapaDe), h('div.tor-vs__abajo', h('div.tor-regla', icon(final ? 'recargar' : 'reloj', { size: null }), h('div', h('b', regla[0]), h('span', regla[1])))));
}
const ronda = (t, mesa) => h('span.tor-vs__ronda', h('b', t), ` · Tablero ${mesa}`), RELOJ = ['7 minutos por persona', 'Si tu reloj llega a 0, gana la otra persona.'];
export const TeTocaBlancas = (main) => { pon(main, VS({ yo: YO, rival: quien(17), color: 'w', titulo: ['¡Te toca con ', h('em', 'Nebu'), '!'], chapaDe: ronda('Ronda 3 de 4', 6), regla: RELOJ })); };
export const TeTocaNegras = (main) => { pon(main, VS({ yo: quien(18), rival: quien(9), color: 'b', titulo: ['¡Te toca con ', h('em', 'Fósil'), '!'], chapaDe: ronda('Ronda 3 de 4', 8), regla: RELOJ })); };
export const TeTocaFinal = (main) => { pon(main, VS({ yo: quien(18), rival: quien(4), color: 'b', titulo: '¡Juegas la Gran Final!', chapaDe: chapa('Por la Copa de Ajedrez'), regla: ['10 minutos por persona', 'Si hay empate, otra partida cortita.'], final: true })); };

/* ───── mientras los demás juegan ───── */
const Cabeza = ({ cara, titulo, sub, extra }) => h('header.ta-sala__cab', h('span.ta-sala__cara', cara), h('div', h('h1', titulo), h('p', sub)), extra);
const Quedan = () => h('span.ta-quedan', icon('reloj', { size: 24 }), 'Ronda 3 de 4', h('b', 'Quedan 6 min'));
/** Una mesa que se puede mirar: entera es un botón. */
function Mirar(m, { on = false } = {}) {
  return h('button.ta-mirar', { type: 'button', class: { 'es-on': on }, aria: { label: `Mirar el tablero ${m.mesa}: ${m.blancas.name} y ${m.negras.name}`, pressed: String(on) }, 'on:click': nada }, mini({ ...m, label: '' }),
    h('span.ta-mirar__n', [m.blancas, m.negras].map((p, i) => h('span', rey(i ? 'b' : 'w'), h('b', { dataset: { fit: '' } }, nombreEl(p.name)))), m.jaque ? h('i', '¡Jaque!') : null));
}
const vivas = () => mesas().filter((m) => !m.end && m.mesa !== 6);
/** La sala, con un reto que se puede hacer mientras: sirve para quien descansa, quien espera a que empiece y quien vuelve. */
async function ConReto(main, yo, cabeza, lado, n = 3) {
  const reto = (await (await fetch('/content/ajedrez/retos.json')).json()).mate[n], { step, head } = puzzleStep('mate', reto), state = openStep(step), caja = h('div.ta-reto__t');
  pon(main, h('section.ta-sala', Cabeza({ cara: Cara(yo, { animated: true }), ...cabeza }),
    h('div.ta-sala__dos', h('section.cla-panel.ta-reto', caja, h('div.ta-reto__x', h('span.ta-reto__g', Guia(yo, 'cheer', { animated: true })), h('h2', head), h('p', '¿Qué pieza mueves?'), h('div.ta-reto__b', Button({ label: 'Pista', icon: 'ayuda', variant: 'info', onClick: nada }), Button({ label: 'Otro reto', icon: 'siguiente', variant: 'secondary', onClick: nada })))),
      lado)), 'cla');
  mountBoard(caja, { sfx: null }).set({ pos: state.pos, turn: state.pos.turn });
}
const MirarOtra = () => h('section.cla-panel.ta-mesas', h('h2', 'O mira una partida'), h('div.ta-mesas__l', vivas().slice(0, 4).map((m) => Mirar(m))));
export const Descansa = (main) => ConReto(main, quien(1), { titulo: 'Esta ronda descansas', sub: 'Sois 19: en cada ronda descansa una persona distinta. La próxima la juegas.', extra: [h('span.ta-punto', '+1', h('small', 'punto')), Quedan()] }, MirarOtra());

/* ───── antes de empezar ───── */
const FUERA = [15, 16];
/** Lo de hoy, y quién ha llegado ya. */
const Hoy = (yo) => { const estan = gente.filter((p) => !FUERA.includes(p.i) || p === yo); return h('section.cla-panel.ta-hoy', h('h2', 'Hoy, martes 19'), h('ol.ta-hoy__l', ['Ronda 3', 'Ronda 4'].map((t) => h('li', h('b', t))), h('li.es-final', h('span', copaAjedrez()), h('b', 'La Gran Final'), h('small', 'el jueves 21'))), h('h3', `Ya estáis ${estan.length} de 19`), h('ul.ta-hoy__c', estan.map((p) => h('li', Cara(p))))); };
const Pronto = () => h('span.ta-quedan', icon('reloj', { size: 24 }), h('b', 'Empezamos enseguida'));
export const Espera = (main) => ConReto(main, YO, { titulo: '¡Ya estás!', sub: 'Cuando empiece, sabrás con quién te toca. Mientras, calienta con un reto.', extra: Pronto() }, Hoy(YO), 5);
export const Vuelve = (main) => ConReto(main, quien(16), { titulo: '¡Qué bien que has vuelto!', sub: 'El jueves no estabas, pero sigues en juego. ¡Hoy juegas dos partidas!', extra: [h('span.ta-punto', '1', h('small', 'punto')), Pronto()] }, Hoy(quien(16)), 5);
export function Mira(main) {
  const lista = vivas(), m = lista.find((x) => x.mesa === 4), caja = h('div.ta-mira__t');
  const fila = (p, c) => { const on = m.pos.turn === c; return h('div.ta-mira__p', { class: { 'es-turno': on } }, h('span.ta-mira__c', Cara(p), rey(c)), Nombre(p), on ? h('small', 'Le toca') : null, reloj(m.reloj[c], { on })); };
  pon(main, h('section.ta-sala', Cabeza({ cara: Cara(YO, { animated: true }), titulo: '¡Has ganado!', sub: 'Ya llevas 2 puntos.', extra: [h('span.ta-punto', '+1', h('small', 'punto')), Quedan()] }),
    h('div.ta-sala__dos.es-mira', h('section.cla-panel.ta-mira', caja, h('div.ta-mira__x', fila(m.negras, 'b'), h('div.ta-mira__m', h('span.ta-mira__mesa', 'Tablero 4'), h('b', '¡Jaque!'), h('p', 'Trébol tiene que salvar a su rey.'), h('p.ta-mira__s', 'Mira y piensa. ¡Sin soplar!')), fila(m.blancas, 'w'))),
      h('section.cla-panel.ta-mesas.es-lista', h('h2', 'Mira otra partida'), h('div.ta-mesas__l', lista.filter((x) => x !== m).slice(0, 4).map((x) => Mirar(x))), Button({ label: 'Hacer retos', icon: 'cerebro', variant: 'info', block: true, onClick: nada })))), 'cla');
  mountBoard(caja, { readOnly: true }).set({ pos: m.pos, last: m.last, turn: m.pos.turn });
}

/* ───── quien no gana ───── */
/** Su partida acaba en jaque mate y no ha ganado: quién ha ganado, lo que ha hecho de verdad y una cosa buena que hacer. */
export function Pierde(main) {
  const m = mesas()[7], yo = m.blancas, moves = partida(26), caja = h('div.ta-mira__t');
  pon(main, h('section.ta-sala', { style: COLORES }, Cabeza({ cara: Cara(yo, { animated: true }), titulo: '¡Bien jugado!', sub: 'Ha ganado Quasar.', extra: Quedan() }),
    h('div.ta-sala__dos.es-pierde', h('section.cla-panel.ta-mira', caja, h('div.ta-pierde__x', h('span.ta-reto__g', Guia(yo, 'cheer', { animated: true })), h('h2', 'Tu partida'), Hechos(hechos(moves, 'w')), Button({ label: 'Haz tú el mate', icon: 'cerebro', variant: 'success', size: 'lg', onClick: nada }), h('p', '¿Ves cómo lo ha hecho Quasar? Ahora, tú.'))),
      h('section.cla-panel.ta-luego-yo', h('h2', 'Ahora viene'), h('p.ta-viene', icon('jugar', { size: null }), h('span', h('b', 'Ronda 4'), h('small', 'En cuanto acaben todas'))), h('p.ta-viene', h('span.ta-viene__copa', copaAjedrez()), h('span', h('b', 'La Gran Final'), h('small', 'El jueves 21'))), h('h3', 'Mientras'), Button({ label: 'Mirar una partida', icon: 'ojo', variant: 'info', block: true, onClick: nada }), Button({ label: 'Hacer retos', icon: 'cerebro', variant: 'secondary', block: true, onClick: nada })))), 'cla');
  mountBoard(caja, { readOnly: true }).set({ pos: m.pos, last: m.last });
}
/** Se acaba la clase con la partida a medias. */
export function Guardada(main) {
  const yo = quien(7), rival = quien(10), m = mesas()[4], p = (one, c) => h('div.ta-guarda__p', h('span.ta-mira__c', Cara(one), rey(c)), Nombre(one));
  pon(main, h('section.ta-sala.ta-guarda', { style: COLORES }, Cabeza({ cara: Cara(yo, { animated: true }), titulo: '¡Hasta el martes!', sub: 'Hoy se acaba la clase, no la partida.', extra: h('span.ta-punto', '1', h('small', 'punto')) }),
    h('section.cla-panel.ta-guarda__m', h('div.ta-guarda__t', mini({ ...m, label: 'Vuestra partida' }), h('span.ta-guarda__c', icon('candado', { size: null }))), h('div.ta-guarda__x', h('h2', 'Vuestra partida se queda guardada'), h('div.ta-guarda__l', p(yo, 'w'), h('i', 'y'), p(rival, 'b')), h('p', h('b', 'Seguís el martes 19'), ', lo primero de todo.'), h('p.ta-guarda__r', icon('reloj', { size: 30 }), 'Os quedan 3 minutos a cada uno.'))),
    h('section.ta-tarjeta', Dias(DIAS, { hechas: 1 })), h('div.ta-guarda__b', Button({ label: 'Salir', icon: 'casa', size: 'lg', onClick: nada }))), 'cla');
}

/* ───── entre rondas ───── */
const loQueSaca = (x, juego) => (x.saca === 1 ? ['es-1', '+1', 'Ganaste'] : x.saca === 0.5 ? ['es-m', '+½', 'Tablas: empate'] : ['es-0', glyph('check'), hechos(partida(juego), x.color)[0].text]);
/** `juegos`: la partida de cada ronda que no ha ganado, para decir algo cierto de ella. */
function EntreDe(main, i, juegos, sub) {
  const yo = quien(i), hecho = camino(i, 3), n = puntos(i, 3), ancho = innerWidth >= 760;
  const pasos = [...hecho.map((x) => ({ label: `Ronda ${x.ronda}`, state: x.saca === 1 ? 'won' : 'played' })), { label: 'Ronda 4', state: 'now' }, { label: 'Última partida', state: 'next' }];
  pon(main, h('section.ta-sala.ta-entre-yo', { style: COLORES }, Cabeza({ cara: Cara(yo, { animated: true }), titulo: '¡Ronda 3 acabada!', sub, extra: n ? h('span.ta-punto.es-total', cuantos(n).split(' ')[0], h('small', cuantos(n).split(' ')[1])) : h('span.ta-punto.es-total.es-jugadas', '3', h('small', 'partidas jugadas')) }),
    h('section.cla-panel.ta-camino', recorrido({ pasos, me: yo, width: ancho ? 760 : 360, height: ancho ? 150 : 130 })),
    h('ul.ta-mias', hecho.map((x) => { const [cls, got, t] = loQueSaca(x, juegos[x.ronda]); return h('li', { class: cls }, h('span.ta-mias__c', Cara(x.rival), rey(x.color === 'w' ? 'b' : 'w')), h('span', h('small', `Ronda ${x.ronda}, con`), Nombre(x.rival), h('em', t)), h('i', got)); })),
    h('section.ta-luego', icon('jugar', { size: null }), h('div', h('b', 'Ronda 4: enseguida'), h('p', 'Te decimos con quién te toca.')), h('span.ta-quedan', icon('reloj', { size: 24 }), h('b', '25')), Button({ label: 'Ver mi partida', icon: 'ojo', variant: 'info', onClick: nada }))), 'cla');
}
export const Entre = (main) => EntreDe(main, 6, { 2: 27 }, '¡Puedes llegar a la final! Es de quienes más puntos tengan.');
export const EntreSin = (main) => EntreDe(main, 3, { 1: 27, 2: 10, 3: 42 }, 'Te quedan 2 partidas.');

/* ───── el final ───── */
export function Gana(main) {
  const yo = quien(4);
  pon(main, h('section.ta-fin.es-copa', { style: COLORES }, confeti({ n: 80, width: 1366, height: 657, seed: 'gana' }), h('div.ta-fin__arte', rayos('#FFD34D'), h('span.ta-fin__copa', copaAjedrez({ animated: true })), h('span.ta-fin__cara', Cara(yo, { animated: true }))),
    h('div.ta-fin__x', h('p.ta-fin__p', 'Has ganado la Gran Final'), h('h1', '¡La Copa de Ajedrez es tuya!'), h('p.ta-fin__v', icon('corona', { size: 28 }), 'Ya está en tu vitrina, con el nombre de tu clase.'), RewardChips({ coins: 80, xp: 60 }),
      h('p.ta-fin__ojo', icon('pantalla-completa', { size: 26 }), 'Mira la pizarra'), h('div.ta-fin__b', Button({ label: 'Ver mi vitrina', icon: 'corona', shine: true, onClick: nada }), Button({ label: 'Repasar la final', icon: 'recargar', variant: 'info', onClick: nada })))), 'cla');
}
function Jugado(main, yo, datos) {
  pon(main, h('section.ta-fin', { style: COLORES }, confeti({ n: 45, width: 1366, height: 657, seed: 'juega' }), h('div.ta-fin__arte.es-yo', rayos('#8F7BFF'), h('span.ta-fin__cara', Cara(yo, { animated: true })), h('span.ta-fin__g', Guia(yo, 'cheer', { animated: true }))),
    h('div.ta-fin__x', h('p.ta-fin__p', 'Torneo terminado'), h('h1', '¡Qué bien has jugado!'), h('ul.ta-fin__d', datos.map(([n, t]) => h('li', h('b', String(n)), h('span', t)))), RewardChips({ coins: 40, xp: 60 }),
      h('p.ta-fin__quien', h('span', copaAjedrez()), h('span', 'La Copa es para ', h('b', 'Marea'))), h('div.ta-fin__b', Button({ label: 'Mis partidas', icon: 'recargar', size: 'lg', variant: 'info', onClick: nada }), Button({ label: 'Salir', icon: 'casa', size: 'lg', onClick: nada })))), 'cla');
}
export const Juega = (main) => Jugado(main, YO, [[5, 'partidas'], [3, 'puntos'], [2, 'jaques mate']]);
/** Ha perdido las cuatro que ha jugado: sus tres mejores números, sumados de sus partidas, y ningún cero. */
export function JuegaSin(main) {
  const suyas = [[27, 'b'], [10, 'b'], [42, 'w'], [23, 'w']].map(([n, c]) => follow(partida(n)).hist.filter((x) => x.color === c));
  Jugado(main, quien(3), [[suyas.length, 'partidas'], [suyas.flat().length, 'jugadas'], [suyas.flat().filter((x) => x.move.take).length, 'piezas comidas']]);
}
export function Plata(main) {
  const yo = quien(18);
  pon(main, h('section.ta-fin.es-plata', { style: COLORES }, confeti({ n: 70, width: 1366, height: 657, seed: 'plata' }), h('div.ta-fin__arte', rayos('#DDE6FF'), h('span.ta-fin__copa', medalla(2)), h('span.ta-fin__cara', Cara(yo, { animated: true }))),
    h('div.ta-fin__x', h('p.ta-fin__p', 'Has llegado a la Gran Final'), h('h1', '¡Medalla de plata!'), h('p.ta-fin__v', icon('corona', { size: 28 }), 'Ya está en tu vitrina.'), RewardChips({ coins: 40, xp: 60 }),
      h('p.ta-fin__quien', h('span', copaAjedrez()), h('span', 'La Copa es para ', h('b', 'Marea'))), h('div.ta-fin__b', Button({ label: 'Ver mi vitrina', icon: 'corona', shine: true, onClick: nada }), Button({ label: 'Ver la final', icon: 'ojo', variant: 'info', onClick: nada })))), 'cla');
}
