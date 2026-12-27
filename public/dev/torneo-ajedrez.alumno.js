// Torneo de ajedrez · MUESTRA: lo que ve cada persona en su portátil (y en el móvil). Quien mira es Canela, salvo en la final, donde es Quasar.
import { h, mount } from '/js/core/dom.js';
import { icon } from '/js/art/index.js';
import { Button, RewardChips, glyph } from '/js/ui/index.js';
import { openStep } from '/shared/clasicos/ajedrez/aprender.js';
import { Cara, Guia, confeti, encogeNombre, nombreEl, rayos } from '/js/ui/torneo/piezas.js';
import { mountBoard } from '/js/views/ajedrez/tablero.js';
import { puzzleStep } from '/js/views/ajedrez/retos.js';
import { follow } from '/js/views/ajedrez/voz.js';
import { COLORES, Dias, Hechos, chapa, copaAjedrez, cuantos, hechos, medalla, mini, nombreMedalla, recorrido, reloj, rey } from './torneo-ajedrez.piezas.js';
import { DIAS, FINALISTAS, FUERA, SEMIS, TABLEROS, camino, ganadas, gente, mesas, partida, posicion, puntos, quien } from './torneo-ajedrez.datos.js';
import { Cuadro } from './torneo-ajedrez.cuadro.js';

const YO = quien(6), nada = () => {};
const pon = (main, el, cls = '') => { main.classList.add('tor-sala', ...cls.split(' ').filter(Boolean)); mount(main, el); encogeNombre(main, '[data-fit]', { min: 0.6, minPx: 15 }); return el; };
const Nombre = (p, tag = 'b') => h(tag, { dataset: { fit: '' } }, nombreEl(p.name));

/* ───── ¡te toca con…! ───── */
function VS({ yo, rival, color, titulo, chapaDe, regla, copa = false, final = copa, icono = null }) {
  const otro = color === 'w' ? 'b' : 'w', manda = { w: 'Blancas: empiezas tú', b: 'Negras: juegas después' };
  const lado = (p, c, mio) => h(`div.tor-vs__lado.tor-vs__lado--${mio ? 'a' : 'b'}`, { class: `es-${c}` }, h('div.tor-vs__fondo'), h('div.tor-vs__quien',
    h('div.tor-vs__caras', Cara(p, { animated: true }), h('span.ta-vs__rey', rey(c))),
    h('div.tor-vs__txt', mio ? h('span.tor-vs__tu', 'Tú') : null, Nombre(p), h('span', mio ? manda[c] : c === 'w' ? 'Blancas: empieza' : 'Negras'))));
  return h('section.tor-vs.ta-vs', { class: { 'es-final': final }, style: COLORES }, lado(yo, color, true), lado(rival, otro, false),
    final ? h('div.ta-vs__copa', rayos('#FFD34D'), copaAjedrez({ animated: true })) : h('div.tor-vs__v', { aria: { label: 'Empieza en 5' } }, h('span', '5')),
    h('div.ta-vs__arriba', h('h1', titulo), chapaDe), h('div.tor-vs__abajo', h('div.tor-regla', icono ?? icon(final ? 'recargar' : 'reloj', { size: null }), h('div', h('b', regla[0]), h('span', regla[1])))));
}
const ronda = (t, mesa) => h('span.tor-vs__ronda', h('b', t), ` · Tablero ${mesa}`), RELOJ = ['7 minutos por persona', 'Si tu reloj llega a 0, gana la otra persona.'];
export const TeTocaBlancas = (main) => { pon(main, VS({ yo: YO, rival: quien(17), color: 'w', titulo: ['¡Te toca con ', h('em', 'Nebu'), '!'], chapaDe: ronda('Ronda 3 de 3', 6), regla: RELOJ })); };
export const TeTocaNegras = (main) => { pon(main, VS({ yo: quien(18), rival: quien(9), color: 'b', titulo: ['¡Te toca con ', h('em', 'Fósil'), '!'], chapaDe: ronda('Ronda 3 de 3', 8), regla: RELOJ })); };
export const TeTocaFinal = (main) => { pon(main, VS({ yo: quien(18), rival: quien(4), color: 'b', titulo: '¡Juegas la Gran Final!', chapaDe: chapa('Por la Copa de Ajedrez'), regla: ['10 minutos por persona', 'Si hay empate, otra partida cortita.'], final: true })); };

/* ───── las semifinales ───── */
const DIA_FINAL = 'El jueves 21', ANCHO = () => innerWidth >= 760;
/** Quien entra: con quién y qué pasa si gana. Quien mira es Quasar. */
export const EnSemis = (main) => { pon(main, VS({ yo: quien(18), rival: quien(10), color: 'w', titulo: '¡Estás en semifinales!', chapaDe: ronda('Semifinal', 5), regla: ['Si ganas, juegas la Gran Final', 'Si hay empate, otra partida cortita.'], icono: icon('corona', { size: null }), copa: true })); };
/** Mientras las caras vuelan en la pizarra, los portátiles esperan: la sorpresa es de toda la clase a la vez. El servidor no manda el cuadro hasta que llega la última. */
export const MiraPizarra = (main) => { pon(main, h('section.ta-sala.ta-atento', { style: COLORES }, rayos('#FFD34D'), h('span.ta-atento__copa', copaAjedrez({ animated: true })), h('h1', '¡Mira la pizarra!'), h('p', '¿Quiénes juegan las semifinales?')), 'cla'); };
/** Y quien no: su partida, en grande, y las semifinales al lado, para animar. Nada de «no has entrado».
 * Quien mira es Tornillo, que tenía los mismos puntos que alguien que entra: se lo dice su portátil, y solo el suyo. Con &empate=no, Canela, que no los tenía. */
export function Siguiente(main, q) {
  const igual = q.get('empate') !== 'no', yo = igual ? FUERA : YO, rival = quien(igual ? 1 : 7), mio = igual ? 'w' : 'b';
  const lado = (p, c, mio) => h('div.ta-duelo__l', { class: `es-${c}` }, h('span.ta-duelo__c', Cara(p, { animated: true }), rey(c)), mio ? h('i', 'Tú') : null, Nombre(p), h('small', c === 'w' ? 'Blancas: empieza' : 'Negras: juegas después'));
  pon(main, h('section.ta-sala', { style: COLORES }, Cabeza({ cara: Cara(yo, { animated: true }), titulo: igual ? '¡Has hecho 2½ puntos!' : '¡Llevas 2 puntos!', sub: igual ? 'Los mismos que alguien de semifinales. Solo había cuatro sitios, y han contado los puntos de los rivales.' : 'Y ahora, otra partida.', extra: h('span.ta-quedan', icon('reloj', { size: 24 }), 'Se abre sola en', h('b', '15')) }),
    h('div.ta-sala__dos.es-sigue', h('section.cla-panel.ta-duelo', h('h2', `¡Te toca con ${rival.name}!`), h('div.ta-duelo__m', lado(yo, mio, true), lado(rival, igual ? 'b' : 'w')), h('p', icon('reloj', { size: 26 }), h('span', h('b', '7 minutos por persona.'), ' Si tu reloj llega a 0, gana la otra persona.'))),
      h('section.cla-panel.ta-asoma', h('h2', 'Las semifinales'), Cuadro({ semis: SEMIS, cuando: DIA_FINAL, alto: true }), h('p', 'Al acabar, puedes mirarlas.')))), 'cla');
}
/** El cuadro a pantalla entera: al ganar la semifinal y cuando se quiera mirar. */
function PantallaCuadro(main, { cls, cab, cuadro, pie }) { pon(main, h('section.ta-sala.ta-elcuadro', { class: cls, style: COLORES }, cab, h('div.ta-elcuadro__m', Cuadro({ alto: !ANCHO(), cuando: DIA_FINAL, semis: SEMIS, ...cuadro })), h('div.ta-elcuadro__b', pie)), 'cla'); }
export const GanaSemi = (main) => PantallaCuadro(main, { cls: 'es-gana', cab: h('header.ta-elcuadro__t', h('h1', '¡Pasas a la Gran Final!'), h('p', 'Es ', h('b', 'el jueves 21'), '. Juegas por la Copa.')), cuadro: { gana: [null, quien(18)], yo: quien(18) },
  pie: [Button({ label: 'Mirar la otra semifinal', icon: 'ojo', variant: 'info', onClick: nada }), Button({ label: 'Ver mi partida', icon: 'recargar', variant: 'secondary', onClick: nada })] });
export const VerCuadro = (main) => PantallaCuadro(main, { cab: Cabeza({ cara: Cara(YO, { animated: true }), titulo: 'El cuadro del torneo', sub: 'Quien gane cada semifinal juega la Gran Final.', extra: Button({ label: 'Volver', icon: 'atras', variant: 'secondary', onClick: nada }) }), cuadro: {},
  pie: [Button({ label: 'Mirar Marea y Brisa', icon: 'ojo', variant: 'info', onClick: nada }), Button({ label: 'Mirar Quasar y Trébol', icon: 'ojo', variant: 'info', onClick: nada })] });

/* ───── mientras los demás juegan ───── */
const Cabeza = ({ cara, titulo, sub, extra }) => h('header.ta-sala__cab', h('span.ta-sala__cara', cara), h('div', h('h1', titulo), h('p', sub)), extra);
const Quedan = (que = 'Ronda 3 de 3') => h('span.ta-quedan', icon('reloj', { size: 24 }), que, h('b', 'Quedan 6 min'));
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
const NO_ESTAN = [15, 16];
/** Lo de hoy, y quién ha llegado ya. */
const Hoy = (yo, final = false) => { const estan = gente.filter((p) => !NO_ESTAN.includes(p.i) || p === yo); return h('section.cla-panel.ta-hoy', h('h2', final ? 'Hoy, jueves 21' : 'Hoy, martes 19'), h('ol.ta-hoy__l', (final ? ['Las últimas partidas'] : ['Ronda 3', 'Semifinales']).map((t) => h('li', h('b', t))), h('li.es-final', h('span', copaAjedrez()), h('b', 'La Gran Final'), h('small', final ? 'a la vez' : 'el jueves 21'))), h('h3', `Ya estáis ${estan.length} de 19`), h('ul.ta-hoy__c', estan.map((p) => h('li', Cara(p))))); };
const Pronto = () => h('span.ta-quedan', icon('reloj', { size: 24 }), h('b', 'Empezamos enseguida'));
export const Espera = (main) => ConReto(main, YO, { titulo: '¡Ya estás!', sub: 'Cuando empiece, sabrás con quién te toca. Mientras, calienta con un reto.', extra: Pronto() }, Hoy(YO), 5);
export const Vuelve = (main) => ConReto(main, quien(16), { titulo: '¡Qué bien que has vuelto!', sub: 'El jueves no estabas, pero sigues en juego. ¡Hoy juegas dos partidas!', extra: [h('span.ta-punto', '1', h('small', 'punto')), Pronto()] }, Hoy(quien(16)), 5);
/** Quien se había ganado un sitio y no pudo venir: se le dice claro, y su medalla es suya. Quien mira es Brisa. */
export const VuelveSemi = (main) => ConReto(main, quien(0), { titulo: '¡Qué bien que has vuelto!', sub: 'Te ganaste un sitio en semifinales. El martes no estabas, y jugó Tornillo.', extra: [h('span.ta-gana-med', h('i', medalla(3)), h('span', h('b', '¡Medalla de bronce!'), h('small', 'Es tuya: el sitio lo ganaste tú')))] }, Hoy(quien(0), true), 5);
/** Quien descansa mientras hay semifinales o final: si quiere, las presenta. Quien mira es Rulo. */
export function Presenta(main) {
  const [[a, b], [c, d]] = SEMIS;
  pon(main, h('section.ta-sala', { style: COLORES }, Cabeza({ cara: Cara(quien(3), { animated: true }), titulo: '¿Presentas las semifinales?', sub: 'Esta ronda descansas: sois 19. La última partida la juegas.', extra: Quedan('Semifinales') }),
    h('div.ta-sala__dos.es-sigue', h('section.cla-panel.ta-lee', h('h2', 'Si quieres, léelo en voz alta'), h('blockquote', h('p', '¡Atención, clase!'), h('p', 'Primera semifinal: ', h('b', a.name), ' contra ', h('b', b.name), '.'), h('p', 'Segunda semifinal: ', h('b', c.name), ' contra ', h('b', d.name), '.'), h('p', '¡Que empiecen las partidas!')), h('div.ta-lee__b', Button({ label: 'Mirar una semifinal', icon: 'ojo', variant: 'info', onClick: nada }), Button({ label: 'Hacer retos', icon: 'cerebro', variant: 'secondary', onClick: nada }))),
      h('section.cla-panel.ta-asoma', h('h2', 'Las semifinales'), Cuadro({ semis: SEMIS, cuando: DIA_FINAL, alto: true }), h('p', 'Quien gane juega la Gran Final.')))), 'cla');
}
export function Mira(main) {
  const lista = vivas(), m = lista.find((x) => x.mesa === 4), caja = h('div.ta-mira__t');
  const fila = (p, c) => { const on = m.pos.turn === c; return h('div.ta-mira__p', { class: { 'es-turno': on } }, h('span.ta-mira__c', Cara(p), rey(c)), Nombre(p), on ? h('small', 'Le toca') : null, reloj(m.reloj[c], { on })); };
  pon(main, h('section.ta-sala', Cabeza({ cara: Cara(YO, { animated: true }), titulo: '¡Has ganado!', sub: 'Ya llevas 2 puntos.', extra: [h('span.ta-punto', '+1', h('small', 'punto')), Quedan()] }),
    h('div.ta-sala__dos.es-mira', h('section.cla-panel.ta-mira', caja, h('div.ta-mira__x', fila(m.negras, 'b'), h('div.ta-mira__m', h('span.ta-mira__mesa', 'Tablero 4'), h('b', '¡Jaque!'), h('p', 'Trébol tiene que salvar a su rey.'), h('p.ta-mira__s', 'Mira y piensa. ¡Sin soplar!')), fila(m.blancas, 'w'))),
      h('section.cla-panel.ta-mesas.es-lista', h('h2', 'Mira otra partida'), h('div.ta-mesas__l', lista.filter((x) => x !== m).slice(0, 4).map((x) => Mirar(x))), Button({ label: 'Hacer retos', icon: 'cerebro', variant: 'info', block: true, onClick: nada })))), 'cla');
  mountBoard(caja, { readOnly: true }).set({ pos: m.pos, last: m.last, turn: m.pos.turn });
}

/** Lo mismo mientras se juegan las semifinales: salen las primeras. */
export function MiraSemi(main) {
  const todas = mesas(3), semis = TABLEROS.map((n) => todas[n - 1]), m = semis[0], caja = h('div.ta-mira__t'), otras = [semis[1], ...todas.filter((x) => !x.end && !semis.includes(x) && x.mesa !== 4)].slice(0, 4);
  const fila = (p, c) => { const on = m.pos.turn === c; return h('div.ta-mira__p', { class: { 'es-turno': on } }, h('span.ta-mira__c', Cara(p), rey(c)), Nombre(p), on ? h('small', 'Le toca') : null, reloj(m.reloj[c], { on })); };
  pon(main, h('section.ta-sala', { style: COLORES }, Cabeza({ cara: Cara(YO, { animated: true }), titulo: '¡Has ganado!', sub: 'Y ahora, a mirar las semifinales.', extra: [h('span.ta-punto.es-total', String(ganadas(YO.i)), h('small', 'partidas ganadas')), Quedan('Semifinales')] }),
    h('div.ta-sala__dos.es-mira', h('section.cla-panel.ta-mira', caja, h('div.ta-mira__x', fila(m.negras, 'b'), h('div.ta-mira__m.es-semi', h('span.ta-mira__mesa', 'Semifinal'), h('p', 'Quien gane juega la Gran Final.'), h('p.ta-mira__s', 'Mira y piensa. ¡Sin soplar!')), fila(m.blancas, 'w'))),
      h('section.cla-panel.ta-mesas.es-lista', h('h2', 'Mira otra partida'), h('div.ta-mesas__l', otras.map((x) => { const b = Mirar(x); if (x === semis[1]) { b.classList.add('es-semi'); b.append(h('i.ta-mirar__s', 'Semifinal')); } return b; })), h('div.ta-mesas__b', Button({ label: 'El cuadro', icon: 'corona', onClick: nada }), Button({ label: 'Retos', icon: 'cerebro', variant: 'info', onClick: nada }))))), 'cla');
  mountBoard(caja, { readOnly: true }).set({ pos: m.pos, last: m.last, turn: m.pos.turn });
}

/* ───── quien no gana ───── */
/** Su partida acaba en jaque mate y no ha ganado: quién ha ganado, lo que ha hecho de verdad y una cosa buena que hacer. */
function NoGana(main, { m, color, moves, titulo = '¡Bien jugado!', sub, premio = null, viene, mientras, quedan }) {
  const yo = color === 'w' ? m.blancas : m.negras, otro = color === 'w' ? m.negras : m.blancas, caja = h('div.ta-mira__t');
  pon(main, h('section.ta-sala', { style: COLORES }, Cabeza({ cara: Cara(yo, { animated: true }), titulo, sub, extra: Quedan(quedan) }),
    h('div.ta-sala__dos.es-pierde', h('section.cla-panel.ta-mira', caja, h('div.ta-pierde__x', h('span.ta-reto__g', { class: { 'es-premio': premio } }, premio ?? Guia(yo, 'cheer', { animated: true })), h('h2', 'Tu partida'), Hechos(hechos(moves, color)), Button({ label: 'Haz tú el mate', icon: 'cerebro', variant: 'success', size: 'lg', onClick: nada }), h('p', `¿Ves cómo lo ha hecho ${otro.name}? Ahora, tú.`))),
      h('section.cla-panel.ta-luego-yo', h('h2', 'Ahora viene'), viene.map(([arte, t, s]) => h('p.ta-viene', arte, h('span', h('b', t), h('small', s)))), h('h3', 'Mientras'), mientras))), 'cla');
  mountBoard(caja, { readOnly: true }).set({ pos: m.pos, last: m.last });
}
const Copita = () => h('span.ta-viene__copa', copaAjedrez()), Btn = (label, ico, variant) => Button({ label, icon: ico, variant, block: true, onClick: nada });
export const Pierde = (main) => NoGana(main, { m: mesas()[7], color: 'w', moves: partida(26), sub: 'Ha ganado Quasar.', viene: [[icon('jugar', { size: null }), 'Otra partida', 'Hoy mismo, al acabar esta ronda'], [Copita(), 'Las semifinales', 'A la vez, en la pizarra']], mientras: [Btn('Mirar una partida', 'ojo', 'info'), Btn('Hacer retos', 'cerebro', 'secondary')] });
/** Perder una semifinal: primero, la medalla en grande, unos segundos; luego, su partida. El día de la final también juega. Quien mira es Trébol. */
export function BronceYa(main) {
  const yo = quien(10);
  pon(main, h('section.ta-fin.es-plata.es-m3', { style: COLORES }, confeti({ n: 70, width: 1366, height: 657, seed: 'bronce' }), h('div.ta-fin__arte', rayos('#FFC79A'), h('span.ta-fin__copa', medalla(3)), h('span.ta-fin__cara', Cara(yo, { animated: true }))),
    h('div.ta-fin__x', h('p.ta-fin__p', 'Has llegado a semifinales'), h('h1', '¡Medalla de bronce!'), h('p.ta-fin__v', icon('corona', { size: 28 }), 'Ya es tuya.'), h('p.ta-fin__quien', h('span', copaAjedrez()), h('span', 'Pasa ', h('b', 'Quasar'))),
      h('div.ta-fin__b', Button({ label: 'Ver mi partida', icon: 'recargar', size: 'lg', onClick: nada }), Button({ label: 'La otra semifinal', icon: 'ojo', size: 'lg', variant: 'info', onClick: nada })))), 'cla');
}
export function PierdeSemi(main) {
  const moves = partida(33), m = { ...mesas(3)[4], ...posicion(moves) };
  NoGana(main, { m, color: 'b', moves, titulo: '¡Medalla de bronce!', sub: 'Has llegado a semifinales. Pasa Quasar.', premio: medalla(3), quedan: 'Semifinales', viene: [[icon('jugar', { size: null }), 'Te queda una partida', DIA_FINAL], [Copita(), 'La Gran Final', 'Ese día, al acabar tu partida']], mientras: [Btn('La otra semifinal', 'ojo', 'info'), Btn('Ver el cuadro', 'corona', 'secondary')] });
}
/** Se acaba la clase con la partida a medias. */
export function Guardada(main) {
  const yo = quien(13), rival = quien(1), m = mesas()[4], p = (one, c) => h('div.ta-guarda__p', h('span.ta-mira__c', Cara(one), rey(c)), Nombre(one));
  pon(main, h('section.ta-sala.ta-guarda', { style: COLORES }, Cabeza({ cara: Cara(yo, { animated: true }), titulo: '¡Hasta el martes!', sub: 'Hoy se acaba la clase, no la partida.' }),
    h('section.cla-panel.ta-guarda__m', h('div.ta-guarda__t', mini({ ...m, label: 'Vuestra partida' }), h('span.ta-guarda__c', icon('candado', { size: null }))), h('div.ta-guarda__x', h('h2', 'Vuestra partida se queda guardada'), h('div.ta-guarda__l', p(rival, 'w'), h('i', 'y'), p(yo, 'b')), h('p', h('b', 'Seguís el martes 19'), ', lo primero de todo.'), h('p.ta-guarda__r', icon('reloj', { size: 30 }), 'Con 3 minutos en cada reloj.'))),
    h('section.ta-tarjeta', Dias(DIAS, { hechas: 1 })), h('div.ta-guarda__b', Button({ label: 'Salir', icon: 'casa', size: 'lg', onClick: nada }))), 'cla');
}

/** Suena el timbre a mitad de una semifinal: los relojes se quedan como están. Quien mira es Quasar. */
export function GuardadaSemi(main) {
  const m = mesas(3)[4], p = (one, c) => h('div.ta-guarda__p', h('span.ta-mira__c', Cara(one), rey(c)), Nombre(one), reloj(m.reloj[c]));
  pon(main, h('section.ta-sala.ta-guarda.es-semi', { style: COLORES }, Cabeza({ cara: Cara(m.blancas, { animated: true }), titulo: '¡La semifinal sigue el jueves!', sub: 'Hoy se acaba la clase, no la partida.' }),
    h('section.cla-panel.ta-guarda__m', h('div.ta-guarda__t', mini({ ...m, label: 'Vuestra semifinal' }), h('span.ta-guarda__c', icon('candado', { size: null }))), h('div.ta-guarda__x', h('h2', 'Vuestra semifinal se queda guardada'), h('div.ta-guarda__l', p(m.blancas, 'w'), h('i', 'y'), p(m.negras, 'b')), h('p', h('b', 'Seguís el jueves 21'), ', lo primero de todo.'), h('p.ta-guarda__r', icon('reloj', { size: 30 }), 'Con el tiempo que os queda ahora.'))),
    h('section.ta-tarjeta', Dias(DIAS.map((d) => (d.final ? { ...d, que: 'Semifinales y final' } : d)), { hechas: 2 })), h('div.ta-guarda__b', Button({ label: 'Salir', icon: 'casa', size: 'lg', onClick: nada }))), 'cla');
}

/* ───── entre rondas ───── */
const loQueSaca = (x, juego) => (x.saca === 1 ? ['es-1', '+1', 'Ganaste'] : x.saca === 0.5 ? ['es-m', '+½', 'Tablas: empate'] : ['es-0', glyph('check'), hechos(partida(juego), x.color)[0].text]);
/** Acaba el primer día, tras la ronda 2. `juegos`: la partida de cada ronda que no ha ganado, para decir algo cierto de ella. */
function EntreDe(main, i, juegos, sub, meta) {
  const yo = quien(i), hecho = camino(i, 2), n = puntos(i, 2), ancho = ANCHO();
  const pasos = [...hecho.map((x) => ({ label: `Ronda ${x.ronda}`, state: x.saca === 1 ? 'won' : 'played' })), { label: 'Ronda 3', state: 'now' }, { label: 'Partida 4', state: 'next' }, { label: ancho ? 'Última partida' : 'Última', state: 'next' }];
  pon(main, h('section.ta-sala.ta-entre-yo', { style: COLORES }, Cabeza({ cara: Cara(yo, { animated: true }), titulo: '¡Ronda 2 acabada!', sub, extra: n ? h('span.ta-punto.es-total', cuantos(n).split(' ')[0], h('small', cuantos(n).split(' ')[1])) : h('span.ta-punto.es-total.es-jugadas', '2', h('small', 'partidas jugadas')) }),
    h('section.cla-panel.ta-camino', recorrido({ pasos, me: yo, width: ancho ? 760 : 360, height: ancho ? 150 : 130 })),
    h('ul.ta-mias', hecho.map((x) => { const [cls, got, t] = loQueSaca(x, juegos[x.ronda]); return h('li', { class: cls }, h('span.ta-mias__c', Cara(x.rival), rey(x.color === 'w' ? 'b' : 'w')), h('span', h('small', `Ronda ${x.ronda}, con`), Nombre(x.rival), h('em', t)), h('i', got)); }),
      h('li.es-meta', h('span.ta-mias__q', Cuadro({ mini: true, animado: false })), h('span', h('b', meta[0]), h('em', meta[1])))),
    h('section.ta-luego', icon('calendario', { size: null }), h('div', h('b', 'Ronda 3: el martes 19'), h('p', 'Ese día sabrás con quién te toca.')), Button({ label: 'Ver mis partidas', icon: 'ojo', variant: 'info', onClick: nada }))), 'cla');
}
export const Entre = (main) => EntreDe(main, 18, { 1: 32 }, '¡Puedes llegar a semifinales!', ['El cuadro', 'Entran las cuatro personas con más puntos']);
export const EntreSin = (main) => EntreDe(main, 3, { 1: 27, 2: 10 }, 'Te quedan 2 o 3 partidas.', ['El cuadro', 'Podrás ver las semifinales desde tu sitio']);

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
export const Juega = (main) => Jugado(main, YO, [[5, 'partidas'], [3, 'ganadas'], [2, 'jaques mate']]);
/** Ha perdido las cuatro que ha jugado: sus tres mejores números, sumados de sus partidas, y ningún cero. */
export function JuegaSin(main) {
  const suyas = [[27, 'b'], [10, 'b'], [42, 'w'], [23, 'w']].map(([n, c]) => follow(partida(n)).hist.filter((x) => x.color === c));
  Jugado(main, quien(3), [[suyas.length, 'partidas'], [suyas.flat().length, 'jugadas'], [suyas.flat().filter((x) => x.move.take).length, 'piezas comidas']]);
}
function ConMedalla(main, yo, n, p, extra) {
  pon(main, h('section.ta-fin.es-plata', { class: `es-m${n}`, style: COLORES }, confeti({ n: 70, width: 1366, height: 657, seed: 'plata' }), h('div.ta-fin__arte', rayos(n === 2 ? '#DDE6FF' : '#FFC79A'), h('span.ta-fin__copa', medalla(n)), h('span.ta-fin__cara', Cara(yo, { animated: true }))),
    h('div.ta-fin__x', h('p.ta-fin__p', p), h('h1', `¡${nombreMedalla(n)}!`), h('p.ta-fin__v', icon('corona', { size: 28 }), 'Ya está en tu vitrina.'), RewardChips({ coins: 40, xp: 60 }),
      h('p.ta-fin__quien', h('span', copaAjedrez()), h('span', 'La Copa es para ', h('b', 'Marea'))), h('div.ta-fin__b', Button({ label: 'Ver mi vitrina', icon: 'corona', shine: true, onClick: nada }), extra))), 'cla');
}
export const Plata = (main) => ConMedalla(main, FINALISTAS[1], 2, 'Has llegado a la Gran Final', Button({ label: 'Ver la final', icon: 'ojo', variant: 'info', onClick: nada }));
export const Bronce = (main) => ConMedalla(main, quien(10), 3, 'Has llegado a semifinales', Button({ label: 'Ver el cuadro', icon: 'ojo', variant: 'info', onClick: nada }));
