// Clásicos · DIBUJA Y ADIVINA · LO DEL PROFE: ver a la vez las mesas de su clase y lo que se le ha avisado (docs/DIBUJA.md). Solo pinta lo que se le da: ni red ni reglas.
//
//   mesasEl({ clase, tables, paused, shown, on… })  → { el, hosts, cover, cards, update }   la cuadrícula. `hosts.get(id)`: el hueco de cada lámina, para mountLamina
//   mesaProfeEl(mesa, { shown, on… })                            una mesa: la lámina, quién dibuja, por dónde van y qué puede hacer. La palabra, tapada hasta que él la toca
//   repartirEl({ clase, people, tables, … })                     repartir la clase en mesas: quién ha venido, a qué juegan y con quién. Nada se arrastra
//   avisarEl({ onLetters, onTell })                              lo que ve quien pulsa «Avisar»: ¿hay letras, o algo que no está bien?
//   tapadaEl({ onShow })                                         su lámina, después de avisar: solo se le tapa a quien avisa, puede volver a verla y sigue adivinando
//   avisosEl({ notes, onSeen, onLater, onWipe, onPencil })       lo avisado. Sale tapado y sin nombres: puede que la pizarra esté encendida
import { h, listText } from '/js/core/dom.js';
import { Button, iconNode } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { borronEl, reglaEl } from '/js/art/clasicos/dibuja.js';
import { tiraEl } from '/js/art/clasicos/dibuja-camino.js';
import { toolEl } from '/js/art/clasicos/dibuja-utiles.js';
import { thumbEl } from './lamina.js';
import { caraEl, cortinaEl, tallaDe } from './piezas.js';

const act = (label, node, onClick, cls = '', disabled = false) => h('button.dib-orden', { type: 'button', class: cls, disabled, 'on:click': onClick }, h('span', { aria: { hidden: 'true' } }, node), h('b', label));
const SURE_MS = 3000;
/** Lo que no se puede deshacer pide otro toque en el mismo sitio: con seis mesas y prisa, el primero puede ser sin querer. `calm()`: lo que tenía delante ya no es lo mismo, y vuelve a pedir los dos. */
function sure(label, node, onClick, cls = '', disabled = false) {
  let timer = 0;
  const off = () => { clearTimeout(timer); timer = 0; el.classList.remove('es-seguro'); word.textContent = label; }, el = act(label, node, () => { if (timer) { off(); onClick(); return; } el.classList.add('es-seguro'); word.textContent = '¿Seguro?'; timer = setTimeout(off, SURE_MS); }, cls, disabled), word = el.querySelector('b');
  el.calm = () => { if (timer) off(); };
  return el;
}
/** Lo que se sale de lo normal se dice con palabras, no solo con un color. */
const FLAGS = { note: (n) => [icon('bandera', { size: null }), n === 1 ? '1 aviso' : `${n} avisos`], letters: () => [h('b', 'Aa'), 'Letras'], quiet: () => [icon('reloj', { size: null }), 'Parada'], paused: () => [icon('pausa', { size: null }), 'En pausa'] };
/** Cada trozo se vuelve a pintar solo si cambia lo suyo: con cinco mesas y dos fotos por segundo, si no, se irían el foco y el botón que se está pulsando. */
function pieces() { const seen = new Map(); return (node, key, make) => { const text = JSON.stringify(key); if (seen.get(node) === text) return; seen.set(node, text); node.replaceChildren(...[make()].flat(Infinity).filter(Boolean)); }; }

/**
 * @param {{ id:string, icon:string, name:string, word:string, type:string, all?:boolean, drawer:object|null, left:number|null, people:number, pencil?:boolean, phase:string,
 *   n?:number, halt?:number|null, path?:{ len:number, types:string[], teams:object[], turn:number }, line?:string, flags:{ note?:number, letters?:boolean, quiet?:boolean, paused?:boolean },
 *   lobby?:{ people:object[], missing:string[], ready:boolean }, over?:boolean }} t   Sin equipos no hay `path`: en su sitio, `line` («Quedan 4 dibujos», «Llevan 5 palabras»)
 *   `lobby`: aún no han empezado, quién ha entrado y quién falta · `over`: han acabado (`enough`: y ya no hay otra, salvo que el profe la dé) · `n`: el dibujo que tiene delante
 * @returns {{ el, host, paint, update(t), tick(segundos), busy }}
 */
export function mesaProfeEl(t, { shown = new Set(), onShow, onOpen, onStop, onWipe, onPencil, onStart, onAnother } = {}) {
  const put = pieces(), host = h('div.dib-vista__h'), word = h('button.dib-vista__w', { type: 'button', 'on:click': () => { if (!shown.delete(t.id)) shown.add(t.id); paint(); onShow?.(); } });
  /** Tapada, tampoco se dice al lector de pantalla, ni se nota lo larga que es. */
  function paint() {
    const yes = shown.has(t.id), text = t.word ?? '';
    word.hidden = !text; word.classList.toggle('es-tapada', !yes); word.setAttribute('aria-pressed', String(yes)); word.setAttribute('aria-label', yes ? `${text}. Tapar la palabra` : `Ver la palabra de la mesa ${t.name}`);
    for (const [cls, on] of Object.entries(tallaDe(yes ? text : '', 9))) data.classList.toggle(cls, on);
    put(word, [yes, yes && text], () => (yes ? h('b', text.toUpperCase()) : [icon('ojo', { size: null }), h('span', 'Ver palabra')]));
  }
  const secs = h('b.dib-vista__s'), marks = h('span.dib-vista__m'), hall = h('div.dib-vista__e'), who = h('div.dib-vista__p'), tail = h('div.dib-vista__c'), data = h('div.dib-vista__d', who, word, tail), orders = h('div.dib-vista__o');
  const el = h('article.dib-vista', { dataset: { id: t.id }, aria: { label: `Mesa ${t.name}` } },
    h('header', h('span.dib-vista__i', { aria: { hidden: 'true' } }, icon(t.icon, { size: null })), h('h3', `Mesa ${t.name}`), secs),
    // El botón va encima de la lámina y no alrededor: así un lector de pantalla encuentra las dos cosas, el dibujo y «Ver en grande»
    h('div.dib-vista__l', host, hall, marks, h('button.dib-vista__b', { type: 'button', aria: { label: `Ver en grande la mesa ${t.name}` }, 'on:click': () => onOpen?.(t) })), data, orders);
  function tick(left) { secs.hidden = left === null; if (left !== null && secs.textContent !== String(left)) { secs.textContent = String(left); secs.setAttribute('aria-label', `Quedan ${left} segundos`); } }
  let last = null;
  function update(next) {
    const turned = last !== null && next.n !== last; t = next; last = t.n;
    const flags = Object.entries(t.flags ?? {}).filter(([, v]) => v), waits = Boolean(t.lobby);
    el.classList.toggle('es-aviso', Boolean(t.flags?.note)); el.classList.toggle('es-espera', waits); el.classList.toggle('es-fin', Boolean(t.over));
    tick(t.left ?? null);
    marks.hidden = !flags.length; put(marks, flags, () => flags.map(([k, v]) => h('span.dib-marca', { class: `es-${k}` }, FLAGS[k](v))));
    hall.hidden = !waits;
    if (waits) put(hall, [t.lobby.people.map((p) => [p.name, p.avatar, p.frame]), t.lobby.missing], () => [t.lobby.people.length ? h('ul', t.lobby.people.map((p) => h('li', caraEl(p, { team: null }), h('b', p.name)))) : null, t.lobby.missing.length ? h('p', `Falta${t.lobby.missing.length > 1 ? 'n' : ''} ${listText(t.lobby.missing)}`) : null]);
    put(who, [waits, t.over, t.all, t.drawer && [t.drawer.name, t.drawer.avatar, t.drawer.frame, t.drawer.team]], () => (waits ? h('p.dib-vista__q', h('b', 'Aún no han empezado')) : t.over ? h('p.dib-vista__q', h('b', 'Han acabado')) : t.all ? h('p.dib-vista__q', h('b', '¡Todos a la vez!')) : t.drawer ? h('p.dib-vista__q', caraEl(t.drawer), h('span', h('b', { class: t.drawer.name.length > 9 ? 'es-larga' : '' }, t.drawer.name), h('small', 'dibuja'))) : null));
    put(tail, [t.path ?? null, t.line], () => (t.path ? tiraEl(t.path) : t.line ? h('small.dib-vista__n', t.line) : null));
    orders.classList.toggle('es-final', Boolean(t.over));
    put(orders, [waits, t.over, t.enough, t.all, t.pencil === false], () => (waits ? Button({ label: '¡Empezar!', icon: 'jugar', size: 'sm', variant: 'success', block: true, onClick: () => onStart?.(t) }) : t.over ? [Button({ label: 'Ver sus dibujos', icon: 'ojo', size: 'sm', variant: 'info', block: true, onClick: () => onOpen?.(t) }), t.enough ? Button({ label: 'Que jueguen otra', icon: 'recargar', size: 'sm', variant: 'secondary', block: true, onClick: () => onAnother?.(t) }) : null] : [
      sure('Este no vale', reglaEl('dibujo'), () => onStop?.(t), 'es-no'),
      // con varias láminas a la vez hay que decir cuál, y a quién: se elige en grande
      t.all ? act('Borrar', toolEl('goma'), () => onOpen?.(t)) : sure('Borrar', toolEl('goma'), () => onWipe?.(t)),
      t.all ? act('Quitar lápiz', toolEl('lapiz'), () => onOpen?.(t), 'es-aparte es-lapiz') : t.pencil === false ? act('Dar lápiz', toolEl('lapiz'), () => onPencil?.(t), 'es-aparte es-quitado') : sure('Quitar lápiz', toolEl('lapiz'), () => onPencil?.(t), 'es-aparte es-lapiz')]));
    if (waits) orders.firstElementChild.disabled = !t.lobby.ready;
    else if (!t.over) orders.firstElementChild.disabled = t.halt === null;
    if (turned) for (const b of orders.children) b.calm?.();        // el segundo toque no puede caer en el dibujo siguiente
    paint();
  }
  update(t);
  return { el, host, paint, update, tick, get busy() { return Boolean(orders.querySelector('.es-seguro')); } };
}

/**
 * @param {{ shown?: Set<string> }} o   Las mesas con la palabra a la vista. Vacío al entrar en la página, siempre: si la pizarra está encendida, las lee toda la clase. Quien la monta
 *   guarda el Set mientras dure la página, para que no cambie al llegar una foto nueva, y no más allá.
 *   `count`: lo que se dice de la gente, si no es «25 jugando» · `waiting`: hay mesas que pueden empezar · `playing`: hay alguna a la que decir que vaya acabando · `loose`: quien está conectado y no tiene mesa · `pick`: a quién se está sentando
 * @returns {{ el, hosts, cover, cards, update(o) }}   update: lo que haya cambiado; las mesas que siguen no se vuelven a montar, y lo que hay en `hosts` tampoco
 */
export function mesasEl(first) {
  let o = { paused: false, notes: 0, waiting: false, playing: true, loose: [], pick: null, ...first };
  const { shown = new Set(), onBack, onPause, onEnding, onClose, onNotes, onBegin, onMore, onLoose, onSeat, onShown, ...each } = o;
  const hosts = new Map(), cards = new Map(), put = pieces();
  const eye = h('button.dib-profe__v', { type: 'button', 'on:click': () => cover(all()) });
  const all = () => { const list = o.tables.filter((t) => t.word); return list.length > 0 && list.every((t) => shown.has(t.id)); };
  function cover(yes) { for (const t of o.tables) if (yes) shown.delete(t.id); else shown.add(t.id); cards.forEach((card) => card.paint()); sync(); }
  /** Con alguna a la vista ya se da por hecho que no se proyecta: las marcas de aviso se ven en rojo. Si no, solo una banderita. */
  function sync() { const yes = all(); put(eye, yes, () => [icon(yes ? 'ojo-off' : 'ojo', { size: null }), h('b', yes ? 'Tapar palabras' : 'Enseñar palabras')]); eye.setAttribute('aria-pressed', String(yes)); el.classList.toggle('es-tapado', !o.tables.some((t) => shown.has(t.id))); onShown?.(); }
  const title = h('small'), flag = h('button.dib-profe__n', { type: 'button', 'on:click': onNotes }), buttons = h('div.dib-profe__b'), loose = h('div.dib-profe__s'), grid = h('div.dib-profe__m');
  const el = h('section.view--full.cla-sala.dib-profe',
    h('header.dib-profe__c', h('button.cla-volver.con-texto', { type: 'button', aria: { label: 'Volver a Mis clases' }, 'on:click': onBack }, iconNode('back'), h('span', 'Mis clases')), h('h1', o.clase, title), flag, eye, buttons), loose, grid);
  function update(patch) {
    o = { ...o, ...patch };
    const { tables, people, paused, notes } = o, focus = el.contains(document.activeElement) ? document.activeElement : null, k = focus?.dataset.k;
    el.classList.toggle('es-pausa', paused); title.textContent = `${tables.length} ${tables.length === 1 ? 'mesa' : 'mesas'} · ${o.count ?? `${people} jugando`}`;
    flag.hidden = !notes; flag.setAttribute('aria-label', notes === 1 ? '1 aviso' : `${notes} avisos`); put(flag, notes, () => [icon('bandera', { size: null }), h('b', String(notes), h('span', notes === 1 ? ' aviso' : ' avisos'))]);
    put(buttons, [paused, o.waiting, o.playing], () => [Button({ label: paused ? '¡Seguid!' : '¡Mirad al profe!', icon: paused ? 'jugar' : 'pausa', size: 'sm', variant: paused ? 'success' : 'primary', dataset: { k: 'pausa' }, onClick: () => onPause?.() }),
      o.waiting ? Button({ label: '¡Empezar!', icon: 'jugar', size: 'sm', variant: 'success', dataset: { k: 'empezar' }, onClick: () => onBegin?.() }) : null, o.playing || !o.waiting ? Button({ label: 'Ir acabando', icon: 'reloj', size: 'sm', variant: 'info', disabled: !o.playing, dataset: { k: 'acabando' }, onClick: () => onEnding?.() }) : null,
      Button({ label: 'Cerrar', icon: 'salir', size: 'sm', variant: 'secondary', dataset: { k: 'cerrar' }, onClick: () => onClose?.() }), onMore ? Button({ label: 'Más', icon: 'ajustes', size: 'sm', variant: 'info', dataset: { k: 'mas' }, onClick: () => onMore() }) : null]);
    const who = o.loose.find((p) => p.id === o.pick) ?? null;
    loose.hidden = !o.loose.length; el.classList.toggle('con-sueltos', o.loose.length > 0);
    put(loose, [o.loose.map((p) => [p.id, p.name]), who?.id, who && tables.map((t) => t.id)], () => (who ? [h('b', { role: 'status' }, `¿A qué mesa va ${who.name}?`), tables.map((t) => Button({ label: `${t.name[0].toUpperCase()}${t.name.slice(1)}`, icon: icon(t.icon, { size: null }), size: 'sm', ariaLabel: `A la mesa ${t.name}`, dataset: { k: `a-${t.id}` }, onClick: () => onSeat?.(who, t) })), Button({ label: 'Déjalo', variant: 'secondary', size: 'sm', dataset: { k: 'dejalo' }, onClick: () => onLoose?.(null) })]
      : [h('b', 'Sin mesa'), o.loose.map((p) => h('button.dib-suelto', { type: 'button', dataset: { k: `p-${p.id}` }, aria: { label: `Poner a ${p.name} en una mesa` }, 'on:click': () => onLoose?.(p) }, p.name))]));
    for (const [id, card] of cards) if (!tables.some((t) => t.id === id)) { card.el.remove(); cards.delete(id); hosts.delete(id); shown.delete(id); }
    for (const t of tables) { const card = cards.get(t.id); if (card) card.update(t); else { const made = mesaProfeEl(t, { ...each, shown, onShow: sync }); cards.set(t.id, made); hosts.set(t.id, made.host); } }
    grid.dataset.n = tables.length; if (tables.some((t, i) => grid.children[i] !== cards.get(t.id).el)) grid.append(...tables.map((t) => cards.get(t.id).el));
    sync();
    if (focus && document.activeElement !== focus) (focus.isConnected ? focus : k ? el.querySelector(`[data-k="${k}"]`) : null)?.focus({ preventScroll: true });
  }
  update({});
  return { el, hosts, cover, cards, update };
}

/** Lo que tarda en borrarse uno ya visto, por si ha sido sin querer. */
const UNDO_MS = 5000;
/**
 * @param {{ notes: { log:string, word:string, type?:string, by:object, from:object|null, table:string, when:string, now?:{ code, sheet, member }|null }[] }} o   Se borran al mirarlos o a los 15 días.
 *   `now: null`: esa partida ya no sigue, y no hay lámina que borrar ni lápiz que quitar. onSeen(aviso, li)
 */
export function avisosEl({ notes, open = false, onSeen = () => {}, onLater = null, onWipe = null, onPencil = null, width = 420 }) {
  return h('ul.dib-avisos', notes.map((n) => noteEl(n)));
  function noteEl(n) {
    const li = h('li'), where = h('p.dib-avisos__d', `${n.table}, ${n.when}`), later = onLater ? Button({ label: 'Lo miro luego', variant: 'secondary', size: 'sm', onClick: () => onLater(n) }) : null;
    let timer = 0;
    const fill = (left, ...right) => li.replaceChildren(h('div.dib-avisos__l', left), h('div.dib-avisos__t', right));
    /** Nada de lo de dentro hasta que lo pide: ni el dibujo, ni la palabra, ni de quién es. */
    function covered() { fill(cortinaEl({ art: icon('bandera', { size: null }), title: 'Han avisado de un dibujo', text: 'Si la pizarra está encendida, apágala antes de mirarlo.' }), where, h('div.dib-avisos__b', Button({ label: 'Ver el dibujo', icon: 'ojo', size: 'md', onClick: shown }), later)); }
    function shown() {
      const live = n.now !== null, who = h('dd', h('button.dib-avisos__q', { type: 'button', 'on:click': () => who.replaceChildren(...(n.from ? [caraEl(n.from, { team: null }), h('b', n.from.name)] : ['Ya no está en la clase'])) }, 'Ver quién ha sido'));
      fill(thumbEl(n.log, { width, label: `Dibujo avisado: ${n.word}` }), h('p.dib-avisos__w', n.type ? borronEl(n.type) : null, h('span', h('small', 'La palabra era'), h('b', { class: tallaDe(n.word, 11) }, n.word.toUpperCase()))), h('dl', h('dt', 'Lo ha dibujado'), h('dd', caraEl(n.by), h('b', n.by.name)), h('dt', 'Ha avisado'), who, h('dt', 'Dónde'), h('dd', `${n.table}, ${n.when}`)),
        h('div.dib-avisos__b', onWipe && live ? Button({ label: 'Borrar la lámina', variant: 'info', size: 'sm', onClick: () => onWipe(n) }) : null, onPencil && live && n.now?.member !== null ? Button({ label: `Quitar el lápiz a ${n.by.name}`, variant: 'info', size: 'sm', onClick: () => onPencil(n) }) : null, Button({ label: 'Visto. Borrar el aviso', variant: 'secondary', size: 'sm', onClick: leave }), later));
    }
    /** Si se cierra la ventana antes de tiempo, no se borra: mejor de más que de menos. */
    function leave() {
      timer = setTimeout(() => { if (li.isConnected) onSeen(n, li); }, UNDO_MS);
      fill(cortinaEl({ art: icon('check', { size: null }), title: 'Se borra en un momento', text: 'El aviso y el dibujo, para siempre.' }), where, h('div.dib-avisos__b', Button({ label: 'Deshacer', icon: 'recargar', size: 'md', onClick: () => { clearTimeout(timer); shown(); } })));
    }
    if (open) shown(); else covered();
    return li;
  }
}

/* ───────── repartir la clase ───────── */
const FINISH = [[null, 'No'], [10, '10 min'], [15, '15 min'], [20, '20 min']];
/**
 * Se vuelve a montar entera en cada cambio: cada botón lleva su `data-k`, y quien la monta devuelve el foco (mis-clases/profe-dibuja/repartir.js).
 * @param {{ clase:string, people:{ id:number, name:string, avatar:string, online:boolean, here:boolean, tiles?:boolean, allowed?:boolean }[], tables:{ icon:string, name:string, ids:number[] }[], game:string[],
 *   minutes?:number|null, pick?:number|null, hasLast?:boolean, back?:string, notes?:number, say?:string, ready?:boolean, timed?:boolean, busy?:boolean }} o   `game`: lo elegido, en pocas palabras ·
 *   `pick`: a quién se está cambiando de mesa · `say`: lo que se dice abajo, si no es lo de siempre · `ready`: se puede repartir · `timed`: esa manera de jugar tiene última vuelta
 */
export function repartirEl({ clase, people, tables, game, minutes = null, pick = null, hasLast = false, back = clase, notes = 0, say = '', ready = tables.length > 0, timed = true, onBack, onConfig, onMinutes = () => {}, onHere = () => {}, onPick = () => {}, onMove = () => {}, onTiles = () => {}, onAgain, onLast, onOpen, onNotes, onMore = null }) {
  const by = new Map(people.map((p) => [p.id, p])), here = people.filter((p) => p.here).length, who = by.get(pick), size = (name) => (name.length > 9 ? 'es-larga' : '');
  /** Las flechas mueven dentro del grupo, como en cualquier otro de elegir uno. */
  const arrows = (e) => { const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!step) return; e.preventDefault(); const i = FINISH.findIndex(([v]) => v === minutes), [v] = FINISH[(i + step + FINISH.length) % FINISH.length]; onMinutes(v, `min-${v}`); };
  return h('section.view--full.cla-sala.dib-reparto', { class: { 'es-moviendo': Boolean(who), 'son-muchas': tables.length > 6 } },
    h('header.dib-profe__c', h('button.cla-volver.con-texto', { type: 'button', aria: { label: `Volver a ${back}` }, dataset: { k: 'volver' }, 'on:click': onBack }, iconNode('back'), h('span', back)), h('h1', 'Pictionary: reparte la clase'),
      notes ? h('button.dib-profe__v', { type: 'button', dataset: { k: 'avisos' }, 'on:click': onNotes }, icon('bandera', { size: null }), h('b', notes === 1 ? '1 dibujo avisado' : `${notes} dibujos avisados`)) : null,
      h('div.dib-reparto__j', game.map((t) => h('span', t)), Button({ label: 'Cambiar', icon: 'ajustes', variant: 'info', size: 'sm', ariaLabel: 'Cambiar a qué jugáis', dataset: { k: 'cambiar' }, onClick: onConfig })), onMore ? Button({ label: 'Más', variant: 'secondary', size: 'sm', ariaLabel: 'Más: quién puede jugar y mis listas', dataset: { k: 'mas' }, onClick: onMore }) : null),
    h('section.cla-panel.dib-reparto__q', h('h2', '¿Quién ha venido?', h('small', `${here} de ${people.length}`)),
      h('ul', people.map((p) => h('li', p.allowed === false ? h('p', caraEl(p, { team: null }), h('span', h('b', { class: size(p.name) }, p.name), h('small', 'sin permiso en línea'))) : h('button', { type: 'button', role: 'switch', aria: { checked: String(p.here) }, dataset: { k: `q-${p.id}` }, 'on:click': () => onHere(p.id, !p.here) }, caraEl(p, { team: null }), p.busy ? h('span.es-ocupado', h('b', { class: size(p.name) }, p.name), h('small', 'en el ajedrez')) : h('b', { class: size(p.name) }, p.name), p.online ? h('i.es-en', { role: 'img', aria: { label: 'Conectado' } }) : null))))),
    h('section.cla-panel.dib-reparto__m', h('div.dib-reparto__h', h('h2', who ? `¿A qué mesa va ${who.name}?` : 'Las mesas', who ? null : h('small', 'Toca un nombre para cambiarlo de mesa')), who ? [Button({ label: who.tiles ? 'Que escriba' : 'Que conteste con fichas', variant: 'info', size: 'sm', dataset: { k: 'fichas' }, onClick: () => onTiles(pick) }), Button({ label: 'Déjalo', variant: 'secondary', size: 'sm', dataset: { k: 'dejalo' }, onClick: () => onPick(null) })] : [hasLast ? Button({ label: 'Como la última vez', variant: 'secondary', size: 'sm', dataset: { k: 'ultima' }, onClick: onLast }) : null, Button({ label: 'Mezclar otra vez', icon: 'recargar', variant: 'info', size: 'sm', dataset: { k: 'mezclar' }, onClick: onAgain })]),
      h('div.dib-reparto__g', { dataset: { n: tables.length } }, tables.map((t, i) => { const mine = t.ids.includes(pick); return h('article.dib-reparto__t', { class: { 'es-suya': mine } }, h('header', h('span', { aria: { hidden: 'true' } }, icon(t.icon, { size: null })), h('h3', `Mesa ${t.name}`), who && !mine ? Button({ label: 'Aquí', size: 'sm', ariaLabel: `A la mesa ${t.name}`, dataset: { k: `aqui-${i}` }, onClick: () => onMove(pick, i) }) : h('small', String(t.ids.length))),
        h('ul', t.ids.map((id) => { const p = by.get(id); return h('li', h('button', { type: 'button', aria: { pressed: String(id === pick) }, dataset: { k: `m-${id}` }, 'on:click': () => onPick(id === pick ? null : id) }, p.name, p.tiles ? h('small', { aria: { label: 'con fichas' } }, 'Aa') : null)); }))); }))),
    h('footer.cla-pie', timed ? h('div.dib-reparto__f', { role: 'radiogroup', aria: { label: 'Acabar todas a la vez' }, 'on:keydown': arrows }, h('span', 'Acabar todas a la vez'), FINISH.map(([v, t]) => h('button', { type: 'button', role: 'radio', aria: { checked: String(v === minutes) }, tabindex: v === minutes ? '0' : '-1', dataset: { k: `min-${v}` }, 'on:click': () => onMinutes(v) }, t))) : null, h('p.cla-pie__fino', { role: 'status' }, say || `${tables.length} ${tables.length === 1 ? 'mesa' : 'mesas'}. A cada cual se le abre la suya.`), Button({ label: '¡Repartir!', icon: 'jugar', size: 'xl', shine: true, disabled: !ready, dataset: { k: 'repartir' }, onClick: onOpen })));
}

/* ───────── avisar, para quien juega ───────── */
const why = (art, title, text, onClick) => h('button.dib-motivo', { type: 'button', 'on:click': onClick }, art, h('b', title), h('small', text));
export function avisarEl({ onLetters = () => {}, onTell = () => {} } = {}) {
  return h('div.dib-avisar', h('div.dib-avisar__o', why(reglaEl('letras'), 'Hay letras o números', 'Le decimos: «¡Sin letras!»', onLetters), why(icon('bandera', { size: null }), 'Este dibujo no está bien', 'Lo verá tu profe, y nadie más', onTell)), h('p', 'Nadie de la mesa sabrá que has sido tú.'));
}
export const tapadaEl = ({ onShow = null } = {}) => cortinaEl({ art: icon('escudo', { size: null }), title: '¡Gracias por avisar!', text: 'Tu profe lo va a mirar. No lo sabe nadie más.', button: onShow ? Button({ label: 'Volver a verlo', icon: 'ojo', size: 'md', variant: 'info', onClick: onShow }) : null });
