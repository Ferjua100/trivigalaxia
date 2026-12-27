// Clásicos · DIBUJA Y ADIVINA · LO DEL PROFE: ver a la vez las mesas de su clase y lo que se le ha avisado (docs/DIBUJA.md). Solo pinta lo que se le da: ni red ni reglas.
//
//   mesasEl({ clase, tables, paused, shown, on… })  → { el, hosts, cover }   la cuadrícula. `hosts.get(id)`: el hueco de cada lámina, para mountLamina
//   mesaProfeEl(mesa, { shown, on… })                            una mesa: la lámina, quién dibuja, por dónde van y qué puede hacer. La palabra, tapada hasta que él la toca
//   repartirEl({ clase, people, tables, … })                     repartir la clase en mesas: quién ha venido, a qué juegan y con quién. Nada se arrastra
//   avisarEl({ onLetters, onTell })                              lo que ve quien pulsa «Avisar»: ¿hay letras, o algo que no está bien?
//   tapadaEl({ onShow })                                         su lámina, después de avisar: solo se le tapa a quien avisa, puede volver a verla y sigue adivinando
//   avisosEl({ notes, onSeen, onLater, onWipe, onPencil })       lo avisado. Sale tapado y sin nombres: puede que la pizarra esté encendida
import { h } from '/js/core/dom.js';
import { Button, iconNode } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { borronEl, reglaEl } from '/js/art/clasicos/dibuja.js';
import { tiraEl } from '/js/art/clasicos/dibuja-camino.js';
import { toolEl } from '/js/art/clasicos/dibuja-utiles.js';
import { thumbEl } from './lamina.js';
import { caraEl, cortinaEl, tallaDe } from './piezas.js';

const act = (label, node, onClick, cls = '', disabled = false) => h('button.dib-orden', { type: 'button', class: cls, disabled, 'on:click': onClick }, h('span', { aria: { hidden: 'true' } }, node), h('b', label));
const SURE_MS = 3000;
/** Lo que no se puede deshacer pide otro toque en el mismo sitio: con seis mesas y prisa, el primero puede ser sin querer. */
function sure(label, node, onClick, cls = '', disabled = false) {
  let timer = 0;
  const off = () => { clearTimeout(timer); timer = 0; el.classList.remove('es-seguro'); word.textContent = label; }, el = act(label, node, () => { if (timer) { off(); onClick(); return; } el.classList.add('es-seguro'); word.textContent = '¿Seguro?'; timer = setTimeout(off, SURE_MS); }, cls, disabled), word = el.querySelector('b');
  return el;
}
/** Lo que se sale de lo normal se dice con palabras, no solo con un color. */
const FLAGS = { note: (n) => [icon('bandera', { size: null }), n === 1 ? '1 aviso' : `${n} avisos`], letters: () => [h('b', 'Aa'), 'Letras'], quiet: () => [icon('reloj', { size: null }), 'Parada'], paused: () => [icon('pausa', { size: null }), 'En pausa'] };

/**
 * @param {{ id:string, icon:string, name:string, word:string, type:string, all?:boolean, drawer:object|null, left:number|null, people:number, pencil?:boolean, phase:string,
 *   halt?:number|null, path?:{ len:number, types:string[], teams:object[], turn:number }, line?:string, flags:{ note?:number, letters?:boolean, quiet?:boolean, paused?:boolean } }} t   Sin equipos no hay `path`: en su sitio, `line` («Quedan 4 dibujos», «Llevan 5 palabras»)
 */
export function mesaProfeEl(t, { shown = new Set(), onShow, onOpen, onStop, onWipe, onPencil } = {}) {
  const host = h('div.dib-vista__h'), flags = Object.entries(t.flags ?? {}).filter(([, v]) => v), alert = Boolean(t.flags?.note), word = h('button.dib-vista__w', { type: 'button', 'on:click': () => { if (!shown.delete(t.id)) shown.add(t.id); paint(); onShow?.(); } });
  /** Tapada, tampoco se dice al lector de pantalla. */
  function paint() { const yes = shown.has(t.id); word.classList.toggle('es-tapada', !yes); word.setAttribute('aria-pressed', String(yes)); word.setAttribute('aria-label', yes ? `${t.word}. Tapar la palabra` : `Ver la palabra de la mesa ${t.name}`); word.replaceChildren(...(yes ? [h('b', t.word.toUpperCase())] : [icon('ojo', { size: null }), h('span', 'Ver palabra')])); }
  paint();
  const el = h('article.dib-vista', { class: { 'es-aviso': alert }, dataset: { id: t.id }, aria: { label: `Mesa ${t.name}` } },
    h('header', h('span.dib-vista__i', { aria: { hidden: 'true' } }, icon(t.icon, { size: null })), h('h3', `Mesa ${t.name}`), t.left === null ? null : h('b.dib-vista__s', { aria: { label: `Quedan ${t.left} segundos` } }, String(t.left))),
    // El botón va encima de la lámina y no alrededor: así un lector de pantalla encuentra las dos cosas, el dibujo y «Ver en grande»
    h('div.dib-vista__l', host, flags.length ? h('span.dib-vista__m', flags.map(([k, v]) => h('span.dib-marca', { class: `es-${k}` }, FLAGS[k](v)))) : null, h('button.dib-vista__b', { type: 'button', aria: { label: `Ver en grande la mesa ${t.name}` }, 'on:click': () => onOpen?.(t) })),
    h('div.dib-vista__d', { class: tallaDe(t.word, 9) }, t.all ? h('p.dib-vista__q', h('b', '¡Todos a la vez!')) : t.drawer ? h('p.dib-vista__q', caraEl(t.drawer), h('span', h('b', { class: t.drawer.name.length > 9 ? 'es-larga' : '' }, t.drawer.name), h('small', 'dibuja'))) : null, word, t.path ? tiraEl(t.path) : t.line ? h('small.dib-vista__n', t.line) : null),
    h('div.dib-vista__o', sure('Este no vale', reglaEl('dibujo'), () => onStop?.(t), 'es-no', t.halt === null), sure('Borrar', toolEl('goma'), () => onWipe?.(t)), t.pencil === false ? act('Dar lápiz', toolEl('lapiz'), () => onPencil?.(t), 'es-aparte es-quitado') : sure('Quitar lápiz', toolEl('lapiz'), () => onPencil?.(t), 'es-aparte es-lapiz')));
  return { el, host, paint };
}

/**
 * @param {{ shown?: Set<string> }} o   Las mesas con la palabra a la vista. Vacío al entrar en la página, siempre: si la pizarra está encendida, las lee toda la clase. Quien la monta
 *   guarda el Set mientras dure la página, para que no cambie al llegar una foto nueva, y no más allá.
 */
export function mesasEl({ clase, tables, people, paused = false, notes = 0, shown = new Set(), onBack, onPause, onEnding, onClose, onNotes, ...each }) {
  const hosts = new Map(), paints = [], cards = tables.map((t) => { const { el: card, host, paint } = mesaProfeEl(t, { ...each, shown, onShow: sync }); hosts.set(t.id, host); paints.push(paint); return card; });
  const eye = h('button.dib-profe__v', { type: 'button', 'on:click': () => cover(all()) });
  const all = () => tables.length > 0 && tables.every((t) => shown.has(t.id));
  function cover(yes) { for (const t of tables) if (yes) shown.delete(t.id); else shown.add(t.id); paints.forEach((paint) => paint()); sync(); }
  /** Con alguna a la vista ya se da por hecho que no se proyecta: las marcas de aviso se ven en rojo. Si no, solo una banderita. */
  function sync() { const yes = all(); eye.replaceChildren(icon(yes ? 'ojo-off' : 'ojo', { size: null }), h('b', yes ? 'Tapar palabras' : 'Enseñar palabras')); eye.setAttribute('aria-pressed', String(yes)); el.classList.toggle('es-tapado', !tables.some((t) => shown.has(t.id))); }
  const el = h('section.view--full.cla-sala.dib-profe', { class: { 'es-pausa': paused } },
    h('header.dib-profe__c', h('button.cla-volver.con-texto', { type: 'button', aria: { label: 'Volver a Mis clases' }, 'on:click': onBack }, iconNode('back'), h('span', 'Mis clases')), h('h1', clase, h('small', `${tables.length} mesas · ${people} jugando`)),
      notes ? h('button.dib-profe__n', { type: 'button', aria: { label: notes === 1 ? '1 aviso' : `${notes} avisos` }, 'on:click': onNotes }, icon('bandera', { size: null }), h('b', String(notes), h('span', notes === 1 ? ' aviso' : ' avisos'))) : null, eye,
      Button({ label: paused ? 'Seguir' : '¡Mirad al profe!', icon: paused ? 'jugar' : 'pausa', size: 'sm', variant: paused ? 'success' : 'primary', onClick: onPause }), Button({ label: 'Ir acabando', icon: 'reloj', size: 'sm', variant: 'info', onClick: onEnding }), Button({ label: 'Cerrar', icon: 'salir', size: 'sm', variant: 'secondary', onClick: onClose })),
    h('div.dib-profe__m', { dataset: { n: tables.length } }, cards));
  sync();
  return { el, hosts, cover };
}

/** Lo que tarda en borrarse uno ya visto, por si ha sido sin querer. */
const UNDO_MS = 5000;
/** @param {{ notes: { log:string, word:string, type:string, by:object, from:object, table:string, when:string }[] }} o   Se borran al mirarlos o a los 15 días. */
export function avisosEl({ notes, open = false, onSeen = () => {}, onLater = null, onWipe = null, onPencil = null, width = 420 }) {
  return h('ul.dib-avisos', notes.map((n) => noteEl(n)));
  function noteEl(n) {
    const li = h('li'), where = h('p.dib-avisos__d', `${n.table}, ${n.when}`), later = onLater ? Button({ label: 'Lo miro luego', variant: 'secondary', size: 'sm', onClick: () => onLater(n) }) : null;
    let timer = 0;
    const fill = (left, ...right) => li.replaceChildren(h('div.dib-avisos__l', left), h('div.dib-avisos__t', right));
    /** Nada de lo de dentro hasta que lo pide: ni el dibujo, ni la palabra, ni de quién es. */
    function covered() { fill(cortinaEl({ art: icon('bandera', { size: null }), title: 'Han avisado de un dibujo', text: 'Si la pizarra está encendida, apágala antes de mirarlo.' }), where, h('div.dib-avisos__b', Button({ label: 'Ver el dibujo', icon: 'ojo', size: 'md', onClick: shown }), later)); }
    function shown() {
      const who = h('dd', h('button.dib-avisos__q', { type: 'button', 'on:click': () => who.replaceChildren(caraEl(n.from), h('b', n.from.name)) }, 'Ver quién ha sido'));
      fill(thumbEl(n.log, { width, label: `Dibujo avisado: ${n.word}` }), h('p.dib-avisos__w', borronEl(n.type), h('span', h('small', 'La palabra era'), h('b', { class: tallaDe(n.word, 11) }, n.word.toUpperCase()))), h('dl', h('dt', 'Lo ha dibujado'), h('dd', caraEl(n.by), h('b', n.by.name)), h('dt', 'Ha avisado'), who, h('dt', 'Dónde'), h('dd', `${n.table}, ${n.when}`)),
        h('div.dib-avisos__b', onWipe ? Button({ label: 'Borrar la lámina', variant: 'info', size: 'sm', onClick: () => onWipe(n) }) : null, onPencil ? Button({ label: `Quitar el lápiz a ${n.by.name}`, variant: 'info', size: 'sm', onClick: () => onPencil(n) }) : null, Button({ label: 'Visto. Borrar el aviso', variant: 'secondary', size: 'sm', onClick: leave }), later));
    }
    /** Si se cierra la ventana antes de tiempo, no se borra: mejor de más que de menos. */
    function leave() {
      timer = setTimeout(() => { if (li.isConnected) onSeen(n); }, UNDO_MS);
      fill(cortinaEl({ art: icon('check', { size: null }), title: 'Se borra en un momento', text: 'El aviso y el dibujo, para siempre.' }), where, h('div.dib-avisos__b', Button({ label: 'Deshacer', icon: 'recargar', size: 'md', onClick: () => { clearTimeout(timer); shown(); } })));
    }
    if (open) shown(); else covered();
    return li;
  }
}

/* ───────── repartir la clase ───────── */
/**
 * @param {{ clase:string, people:{ id:number, name:string, avatar:string, online:boolean, here:boolean, tiles?:boolean }[], tables:{ icon:string, name:string, ids:number[] }[], game:string[],
 *   minutes?:number|null, pick?:number|null, hasLast?:boolean }} o   `game`: lo elegido, en pocas palabras · `pick`: a quién se está cambiando de mesa
 */
export function repartirEl({ clase, people, tables, game, minutes = null, pick = null, hasLast = false, onBack, onConfig, onMinutes = () => {}, onHere = () => {}, onPick = () => {}, onMove = () => {}, onTiles = () => {}, onAgain, onLast, onOpen }) {
  const by = new Map(people.map((p) => [p.id, p])), here = people.filter((p) => p.here).length, who = by.get(pick);
  return h('section.view--full.cla-sala.dib-reparto', { class: { 'es-moviendo': Boolean(who) } },
    h('header.dib-profe__c', h('button.cla-volver.con-texto', { type: 'button', aria: { label: `Volver a ${clase}` }, 'on:click': onBack }, iconNode('back'), h('span', clase)), h('h1', 'Repartir la clase'),
      h('div.dib-reparto__j', game.map((t) => h('span', t)), Button({ label: 'Cambiar', icon: 'ajustes', variant: 'info', size: 'sm', onClick: onConfig }))),
    h('section.cla-panel.dib-reparto__q', h('h2', '¿Quién ha venido?', h('small', `${here} de ${people.length}`)),
      h('ul', people.map((p) => h('li', h('button', { type: 'button', role: 'switch', aria: { checked: String(p.here) }, 'on:click': () => onHere(p.id, !p.here) }, caraEl(p, { team: null }), h('b', { class: p.name.length > 9 ? 'es-larga' : '' }, p.name), p.online ? h('i.es-en', { role: 'img', aria: { label: 'Conectado' } }) : null))))),
    h('section.cla-panel.dib-reparto__m', h('div.dib-reparto__h', h('h2', who ? `¿A qué mesa va ${who.name}?` : 'Las mesas', who ? null : h('small', 'Toca un nombre para cambiarlo de mesa')), who ? [Button({ label: who.tiles ? 'Que escriba' : 'Que conteste con fichas', variant: 'info', size: 'sm', onClick: () => onTiles(pick) }), Button({ label: 'Déjalo', variant: 'secondary', size: 'sm', onClick: () => onPick(null) })] : [hasLast ? Button({ label: 'Como la última vez', variant: 'secondary', size: 'sm', onClick: onLast }) : null, Button({ label: 'Mezclar otra vez', icon: 'recargar', variant: 'info', size: 'sm', onClick: onAgain })]),
      h('div.dib-reparto__g', { dataset: { n: tables.length } }, tables.map((t, i) => { const mine = t.ids.includes(pick); return h('article.dib-reparto__t', { class: { 'es-suya': mine } }, h('header', h('span', { aria: { hidden: 'true' } }, icon(t.icon, { size: null })), h('h3', `Mesa ${t.name}`), who && !mine ? Button({ label: 'Aquí', size: 'sm', ariaLabel: `A la mesa ${t.name}`, onClick: () => onMove(pick, i) }) : h('small', String(t.ids.length))),
        h('ul', t.ids.map((id) => { const p = by.get(id); return h('li', h('button', { type: 'button', aria: { pressed: String(id === pick) }, 'on:click': () => onPick(id === pick ? null : id) }, p.name, p.tiles ? h('small', { aria: { label: 'con fichas' } }, 'Aa') : null)); }))); }))),
    h('footer.cla-pie', h('div.dib-reparto__f', { role: 'radiogroup', aria: { label: 'Acabar todas a la vez' } }, h('span', 'Acabar todas a la vez'), [[null, 'No'], [10, '10 min'], [15, '15 min'], [20, '20 min']].map(([v, t]) => h('button', { type: 'button', role: 'radio', aria: { checked: String(v === minutes) }, 'on:click': () => onMinutes(v) }, t))), h('p.cla-pie__fino', `${tables.length} mesas. A cada cual le sale la suya.`), Button({ label: '¡Repartir!', icon: 'jugar', size: 'xl', shine: true, disabled: !tables.length, onClick: onOpen })));
}

/* ───────── avisar, para quien juega ───────── */
const why = (art, title, text, onClick) => h('button.dib-motivo', { type: 'button', 'on:click': onClick }, art, h('b', title), h('small', text));
export function avisarEl({ onLetters = () => {}, onTell = () => {} } = {}) {
  return h('div.dib-avisar', h('div.dib-avisar__o', why(reglaEl('letras'), 'Hay letras o números', 'Le decimos: «¡Sin letras!»', onLetters), why(icon('bandera', { size: null }), 'Este dibujo no está bien', 'Lo verá tu profe, y nadie más', onTell)), h('p', 'Nadie de la mesa sabrá que has sido tú.'));
}
export const tapadaEl = ({ onShow = null } = {}) => cortinaEl({ art: icon('escudo', { size: null }), title: '¡Gracias por avisar!', text: 'Tu profe lo va a mirar. No lo sabe nadie más.', button: onShow ? Button({ label: 'Volver a verlo', icon: 'ojo', size: 'md', variant: 'info', onClick: onShow }) : null });
