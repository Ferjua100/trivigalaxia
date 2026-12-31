// Clásicos · DIBUJA Y ADIVINA: lo de fuera de la mesa, sin red (docs/DIBUJA.md). El aspecto está en css/views/dibuja-fuera.css.
//
//   tarjetaJuegoEl({ fresh, play })                   su tarjeta en el menú de Clásicos, para `.me-dos.es-tres` (views/clasicos.js). `.setDisabled(v, porque)`: a quien no puede jugar en línea
//   bandosEl({ teams, people, me, host, size, … })    la espera: los equipos, con sus sitios. Tocar un sitio libre invita; «Cambiarme aquí» cambia de equipo. Sin `teams`, todos en un corro
//   asiEl({ mode, voice })                            «Así se juega», en tres dibujos: para mirarlo mientras llega la gente
//   tuMesaEl({ icon, name, onGo })                    «Tu mesa: la del cohete · Entrar», arriba en cualquier pantalla, cuando reparte el profe
//   abiertoEl({ log, word, note, mine, onTell })      un dibujo de la galería, en grande → { el, host }: el hueco es para mountLamina, que lo repite
//   finalEl({ title, line, team | who | count, … })   el final: quién ha ganado (equipo, persona o, a dúo, cuántas), lo mejor de la partida y la galería
//   colgadoEl(dibujo, i, { wide, onReplay })          un dibujo de esa galería, en su marco: como llegan de uno en uno, se van colgando en `.dib-galeria__l`
import { h } from '/js/core/dom.js';
import { Button, IconButton, iconNode } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { EQUIPOS, dadoEl, equipoEl, queEl, rotuloDibujaEl, tallerEl } from '/js/art/clasicos/dibuja.js';
import { cuadroEl } from '/js/art/clasicos/dibuja-marcos.js';
import { thumbEl } from './lamina.js';
import { botonEl, caraEl } from './piezas.js';

/** `fresh`: las primeras semanas, con «¡Nuevo!». */
export function tarjetaJuegoEl({ fresh = false, play = () => {} } = {}) {
  const go = Button({ label: 'Jugar', ariaLabel: 'Jugar a Dibuja y adivina', icon: 'jugar', size: 'lg', shine: true, sound: 'clickBig', dataset: { act: 'dibuja' }, attrs: { 'data-autofocus': '' }, onClick: play }), why = h('p.cla-hero__porque', { role: 'status', hidden: true });
  const el = h('section.me-juego.es-dibuja', { aria: { label: 'Dibuja y adivina' } }, h('h2.me-juego__r', h('span.dib-dos-lineas', rotuloDibujaEl()), h('span.dib-una-linea', rotuloDibujaEl({ lines: 1 }))), h('p.me-juego__p', 'Dibuja y que lo adivine tu equipo'),
    h('ul.me-juego__c.cla-chips', h('li', icon('amigos', { size: 20 }), '2 a 12'), h('li', icon('reloj', { size: 20 }), '10 min')),
    h('div.me-juego__b', go), why,
    h('span.me-juego__d', { aria: { hidden: 'true' } }, tallerEl()), fresh ? h('span.dib-nuevo', '¡Nuevo!') : null);
  el.setDisabled = (v, text = '') => { go.setDisabled(v); why.hidden = !v || !text; why.textContent = text; };
  return el;
}

/**
 * @param {{ teams?:{id:string,name:string}[], people:object[], me:object, host:object, size:number, onInvite?:Function, onTeam?:Function, onKick?:Function }} o
 *   people: { name, avatar, frame, team, connected } · size: sitios que se enseñan por equipo; sin equipos, en total · onInvite, onTeam: null si no se puede (quien mira, o en las mesas que reparte el profe)
 */
export function bandosEl({ teams = [], people, me = null, host = null, size = 3, onInvite = () => {}, onTeam = () => {}, onKick = null }) {
  let first = true;
  const hole = () => { const main = first; first = false; if (!onInvite) return h('li.dib-sitio.es-libre', { aria: { hidden: 'true' } }, h('span.dib-sitio__c'), h('b', 'Libre')); return h('li.dib-sitio.es-libre', { aria: { hidden: main ? undefined : 'true' } }, h('button', { type: 'button', tabindex: main ? undefined : '-1', dataset: { act: 'sitio' }, aria: { label: 'Libre: invitar a alguien de tu clase' }, 'on:click': onInvite }, h('span.dib-sitio__c', { aria: { hidden: 'true' } }, iconNode('plus')), h('b', 'Libre'))); };
  const seat = (p) => h('li.dib-sitio', { class: { 'es-ausente': p.connected === false } }, caraEl(p, teams.length ? undefined : { team: null }), h('b', { class: { 'es-largo': p.name.length > 9 } }, p.name), h('small', p.connected === false ? 'Volviendo…' : p === me ? 'Tú' : p === host ? 'Manda en la sala' : '¡Ya está aquí!'),
    onKick && p !== me ? IconButton({ icon: 'cross', label: `Sacar a ${p.name}`, size: 'sm', round: true, variant: 'ghost', class: 'cla-silla__x', dataset: { act: 'sacar', id: p.id }, onClick: () => onKick(p) }) : null);
  const seats = (list) => h('ul', list.map(seat), Array.from({ length: Math.max(0, size - list.length) }, hole));
  if (!teams.length) return h('div.dib-bandos', { dataset: { n: 0, sitios: Math.max(size, people.length) } }, h('section.dib-bando', { aria: { label: 'Quién juega' } }, seats(people)));
  return h('div.dib-bandos', { dataset: { n: teams.length } }, teams.map((t) => {
    const mine = people.filter((p) => p.team === t.id), here = me?.team === t.id;
    return h('section.dib-bando', { class: { 'es-mio': here }, style: { '--pc': EQUIPOS[t.id].color }, dataset: { team: t.id } },
      h('header', h('span.dib-bando__f', { aria: { hidden: 'true' } }, equipoEl(t.id)), h('h3', t.name), here ? h('i.dib-bando__tu', 'Tu equipo') : onTeam ? Button({ label: 'Cambiarme aquí', ariaLabel: `Cambiarme a ${t.name}`, size: 'sm', variant: 'info', dataset: { act: 'equipo', id: t.id }, onClick: () => onTeam(t.id) }) : null),
      seats(mine));
  }));
}

/** Tres pasos y ya: dibujar, adivinar y lo que pasa si se acierta. `voice`: en voz alta, y entonces se dice que es para quien está en el mismo sitio. */
export function asiEl({ mode = 'teams', voice = false } = {}) {
  const say = voice ? 'dice' : 'escribe', [who, then, art] = { teams: [`Su equipo ${say} qué es`, '¿Acierta? ¡Avanza y sigue!', () => dadoEl(5)], all: ['Los demás escriben qué es', '¿Aciertan? ¡Puntos!', () => icon('estrella', { size: null })], duo: [`La otra persona ${say} qué es`, '¿Acierta? ¡A por otra!', () => icon('recargar', { size: null })] }[mode];
  return h('section.cla-panel.dib-asi', h('h2', 'Así se juega', voice ? h('small', 'Solo si estáis juntos') : null), h('ol', [[queEl('dibuja'), 'Alguien dibuja, sin letras'], [queEl('adivina'), who], [art(), then]].map(([node, text]) => h('li', h('span', { aria: { hidden: 'true' } }, node), h('b', text)))));
}

/** @param {{ log:string, word:string, note:string, mine?:boolean }} d */
export const colgadoEl = (d, i, { wide = 260, onReplay = null } = {}) => cuadroEl(i, thumbEl(d.log, { width: wide, label: '' }), { word: d.word.toUpperCase(), note: d.note, mine: d.mine, onClick: onReplay ? (e) => onReplay(d, i, e.currentTarget) : null, label: `${d.word}. ${d.mine ? 'El tuyo. ' : ''}${d.note ? `${d.note}${/!$/.test(d.note) ? '' : '.'} ` : ''}Verlo otra vez` });
/**
 * El final. No hay lista de quien ha perdido: se dice quién ha llegado, qué ha hecho bien cada cual y se enseñan los dibujos.
 * @param {{ title:string, line:string, team?:string|string[], who?:object[], count?:number, people:object[], best:{icon:string,who?:object,title:string,text?:string}[], drawings:{log:string,word:string,note:string,mine?:boolean}[],
 *   actions?:Node[], gain?:Node, why?:string, onReplay?:(drawing, i, figure) => void, wide?:number }} o   Una de las tres: `team`, el equipo que ha ganado (con empate, varios) · `who`, quien tiene más puntos (con empate, varias personas) ·
 *   `mine`: ¿es de mi equipo, o soy yo? Entonces va en dorado; si no, en azul, con mi gente en `people` y algo verdadero de lo nuestro en `line`.
 *   `count`, a dúo, las palabras que lleváis. Sin ninguna, solo el título: no queda nadie o se ha estropeado la mesa
 */
export function finalEl({ title, line = '', team = null, who = [], count = null, mine = true, people = [], best = [], drawings = [], actions = [], cab = null, gain = null, news = '', why = '', onReplay = null, wide = 260 }) {
  const won = [team ?? []].flat(), prize = won.length ? won.map((id) => equipoEl(id, { solo: true })) : who.length ? who.map((p) => caraEl(p, { team: null })) : count === null ? [] : [h('b.dib-gana__n', String(count))];
  return h('section.view--full.cla-sala.dib-final', { style: { '--pc': EQUIPOS[won[0]]?.color ?? '#B58CFF' } },
    h('div.dib-final__cab', cab),
    h('section.dib-gana', { class: { 'es-solo': !prize.length, 'es-otro': !mine } }, prize.length ? h('span.dib-gana__e', { dataset: { n: prize.length }, aria: { hidden: 'true' } }, prize) : null, h('div', h('h1', { tabindex: '-1' }, title), line ? h('p', line) : null, people.length ? h('span.dib-gana__g', people.map((p) => h('span', caraEl(p, won.length ? undefined : { team: null }), h('b', p.name)))) : null)),
    h('section.dib-mejor', h('h2', 'Lo mejor de la partida'), gain, h('ul', best.map((b) => h('li', b.who ? caraEl(b.who) : icon(b.icon, { size: null }), h('span', h('b', b.title), b.text ? h('small', b.text) : null))), news ? h('li.es-nota.es-premio', icon('logros', { size: 22 }), news) : null, why ? h('li.es-nota', why) : null)),
    h('footer.dib-final__pie', actions), // antes que la galería: con el teclado, a «¡Otra!» se llega sin pasar por todos los dibujos
    h('section.dib-galeria', h('h2', 'La galería', h('small', 'Toca un dibujo y se vuelve a hacer')), h('div.dib-galeria__l', drawings.map((d, i) => colgadoEl(d, i, { wide, onReplay })))));
}
export const tuMesaEl = ({ icon: art, name, onGo = () => {} }) => h('aside.dib-tumesa', { role: 'status' }, h('span', { aria: { hidden: 'true' } }, icon(art, { size: null })), h('p', h('b', `Tu mesa: la ${name}`), h('small', 'La ha preparado tu profe')), Button({ label: 'Entrar', icon: 'jugar', size: 'lg', shine: true, onClick: onGo }));
/** Se mira con calma, así que también desde aquí se avisa; de lo tuyo, no. */
export function abiertoEl({ word, note = '', mine = false, onTell = () => {} }) {
  const host = h('div.dib-abierto__h');
  return { host, el: h('div.dib-abierto', host, h('div.dib-abierto__p', h('p', h('b', word.toUpperCase()), h('small', mine ? 'El tuyo' : note)), mine ? null : botonEl('Avisar de este dibujo', [icon('bandera', { size: null }), 'Avisar'], { cls: 'con-texto', onClick: onTell }))) };
}
