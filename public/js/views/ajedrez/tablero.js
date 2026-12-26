// Clásicos · AJEDREZ · EL TABLERO, de todos: la mesa, repasar, las lecciones, los retos, la cola y «Haz tú el mate» (docs/AJEDREZ.md §14.1, §14.2 y §15).
// No sabe de mesas, relojes ni lecciones: se toca, se arrastra o se usa con el teclado, y avisa.
//
//   mountBoard(host, {
//     flip: false          visto desde las negras
//     theme: 'madera'      'madera' | 'papel' | 'noche'. Sin decirlo, el del aparato (./ajustes de abajo: boardPrefs)
//     coords: 'fuera'      letras y números 'fuera' | 'dentro' (en la esquina de la casilla) | false. Sin decirlo: dentro si el tablero mide menos de 380 px
//     help: true           con ayudas: a dónde puede ir, qué puede comer y el rey en jaque. Sin ellas, la última jugada y nada más
//     confirm: false       la pieza se pone y se pregunta «Cambiar» / «¡Mover!»
//     readOnly: false      solo mirar (y entonces el dedo sí mueve la página)
//     sfx                  false o null: callado. Si no, suena con ./sonido.js: al coger, al mover lo propio y al volver
//     legal(square) → [jugadas del motor]    a dónde puede ir esa pieza. Sin decirlo, legalFrom(pos, square)
//     onMove(move) → void | Promise          ya elegida la pieza al coronar y confirmada. La jugada YA se ve puesta. Con una promesa, hasta que se cumpla la pieza
//                                            va un poco más clara y no se coge otra; si se cumple con `false`, o falla, la pieza vuelve
//     onRefuse(from, to)                     ahí no puede ir: quien lo monta dice por qué. La pieza sigue cogida
//     onIdle(square)                         (opcional) se ha tocado una pieza y ahora no puede mover nadie desde aquí
//     onPick(square | null, jugadas)         (opcional) se ha cogido una pieza, o se ha soltado
//     onAsk(move, { yes, no }) → función     (opcional) con `confirm`: quien lo monta enseña los dos botones donde quiera, y devuelve cómo quitarlos. Sin esto, salen en el tablero
//   }) → {
//     el, set({ pos, last, marks, stars, attackers, turn, arrows }, { animate }), back(), focus(square), destroy(),
//     option({ flip, theme, coords, help, confirm, readOnly })   cambiar los ajustes sin volver a montarlo
//     pick(square | null) · picked                               coger o soltar desde fuera
//     promote(from, to)                                          abrir «¿En qué se convierte?» (si el servidor contesta `promo`)
//   }
//   pos        la posición del motor (shared/clasicos/ajedrez/reglas.js)      last   { from, to } | null, la última jugada
//   marks      casillas con marco verde (pistas, piezas que pueden ayudar) · stars  casillas con estrella · attackers  casillas de donde sale una línea de puntos al rey del turno
//   turn       'w' | 'b' | null  quién puede mover AQUÍ · arrows  [{ from, to }]  flechas verdes
//   Lo que no se manda se queda como estaba; `pos` nueva sin `last` lo deja también. `animate` (true): si han cambiado pocas casillas, las piezas van; si no, saltan.
//   Al volver a mandar la misma posición no se suelta lo cogido.
//
//   boardPrefs() → { theme, letters, confirm, words }  ·  savePref(name, value)      los ajustes del aparato, en localStorage: tablero, letras y números, confirmar, «Con letras»
import { h, mount, s as S, useCss, animate } from '/js/core/dom.js';
import { Button } from '/js/ui/index.js';
import { casillaEn, fondoEl, piezaEl, pieceName } from '/js/art/clasicos/ajedrez.js';
import { starD } from '/js/art/core.js';
import { SQUARES, applyMove, colorOf, inCheck, indexOf, legalFrom, pieceAt } from '/shared/clasicos/ajedrez/reglas.js';
import { boardKeys, dialogKeys } from './teclado.js';
import { chessSfx, soundOf } from './sonido.js';

export const MOVE_MS = 250;
const DRAG_PX = 7, KEY = 'tg.ajedrez.';
const CHOICES = [['q', 'Dama', 'La más fuerte'], ['r', 'Torre'], ['b', 'Alfil'], ['n', 'Caballo']];

/* ───── los ajustes del aparato ───── */
const read = (name) => { try { return localStorage.getItem(KEY + name); } catch { return null; } };
const isFinger = () => { try { return matchMedia('(pointer: coarse)').matches && innerWidth < 600; } catch { return false; } };
export function boardPrefs() {
  const flag = (name, def) => { const v = read(name); return v === null ? def : v === '1'; }, theme = read('tablero');
  return {
    theme: ['madera', 'papel', 'noche'].includes(theme) ? theme : document.documentElement.classList.contains('high-contrast') ? 'papel' : 'madera',
    letters: flag('letras', true), confirm: flag('confirmar', isFinger()), words: flag('nombres', false),
  };
}
const PREF = { theme: 'tablero', letters: 'letras', confirm: 'confirmar', words: 'nombres' };
export function savePref(name, value) { try { localStorage.setItem(KEY + PREF[name], typeof value === 'boolean' ? (value ? '1' : '0') : value); } catch { /* sin memoria: vale para esta vez */ } }

const samePos = (a, b) => a === b || (!!a && !!b && a.board === b.board && a.turn === b.turn && a.castle === b.castle && a.ep === b.ep);
const sameMove = (a, b) => (a?.from === b?.from && a?.to === b?.to);
const kingOf = (pos, color) => SQUARES[pos.board.indexOf(color === 'w' ? 'K' : 'k')] ?? null;

export function mountBoard(host, options = {}) {
  void useCss('/js/art/clasicos/ajedrez.css'); void useCss('/css/views/ajedrez-tablero.css');
  const o = { flip: false, help: true, confirm: false, readOnly: false, ...options };
  o.theme ??= boardPrefs().theme;
  const sound = (name, opt) => { if (o.sfx !== false && o.sfx !== null) chessSfx.play(name, opt); };
  let base = null, view = null;                                   // la última que me han dado · la que se ve (con mi jugada ya puesta)
  let last = null, shown = null, marks = [], stars = [], attackers = [], arrows = [], turn = null;
  let picked = null, moves = [];                                  // la casilla cogida y a dónde puede ir
  let waiting = null, ask = null, chooser = null;                 // mi jugada, sin contestar · confirmando · coronando
  let dead = false;

  const under = h('div.aj-marcas'), pieces = h('div.aj-piezas'), over = S('svg', { viewBox: '0 0 800 800', class: 'aj-flechas', 'aria-hidden': 'true' }), top = h('div.aj-avisos');
  const cells = h('div.aj-casillas', { role: 'grid', aria: { label: 'Tablero de ajedrez' } });
  const field = h('div.aj-campo', under, pieces, over, top, cells);
  const el = h('div.aj-tablero', field);
  const nodes = new Map();                                        // casilla → { el, code }

  /* ───── dónde cae cada cosa ───── */
  const colRow = (square) => { const i = indexOf(square), x = i % 8, y = i >> 3; return o.flip ? [7 - x, 7 - y] : [x, y]; };
  const order = () => (o.flip ? [...SQUARES].reverse() : SQUARES);
  const put = (node, x, y) => { node.style.transform = `translate(${x * 100}%, ${y * 100}%)`; };
  const place = (node, square) => { const [x, y] = colRow(square); put(node, x, y); node.style.zIndex = String(y + 1); return node; };

  /* ───── fijo: el fondo y las casillas ───── */
  let letra = 0;
  const wide = () => el.getBoundingClientRect().width || 640;
  const sizeOf = (w) => (w < 480 ? 31 : w < 640 ? 26 : 22);
  const coordsOf = (w) => (o.coords === false ? false : o.coords === 'dentro' || (o.coords === undefined && w < 380) ? 'dentro' : true);
  let coords = null;
  function build() {
    const w = wide(); letra = sizeOf(w); coords = coordsOf(w);
    el.querySelector(':scope > .aj-fondo')?.remove();
    const back = fondoEl(o.theme, { flip: o.flip, coords, letra }); back.classList.add('aj-fondo'); back.setAttribute('aria-hidden', 'true');
    el.prepend(back);
    const { size } = casillaEn('a8', { coords }), at = casillaEn(o.flip ? 'h1' : 'a8', { flip: o.flip, coords });
    for (const k of ['left', 'top']) field.style[k] = `${(k === 'left' ? at.x : at.y) * 100}%`;
    field.style.width = `${size * 800}%`; field.style.height = `${size * 800}%`;
    const list = order();
    mount(cells, Array.from({ length: 8 }, (_, r) => h('div.aj-fila', { role: 'row' }, list.slice(r * 8, r * 8 + 8).map((c) => h('button', { type: 'button', role: 'gridcell', tabindex: '-1', dataset: { c } })))));
    el.dataset.tema = o.theme; el.classList.toggle('es-lectura', !!o.readOnly);
    labels.clear(); keyboard.refresh();
  }
  const labels = new Map();
  const cellOf = (square) => cells.querySelector(`[data-c="${square}"]`);

  /* ───── las piezas ───── */
  const make = (code, square) => place(h('span.aj-p', h('span.aj-p__i', piezaEl(code, { title: false }))), square);
  function gone(node, soft) {
    if (!soft) return node.remove();
    node.classList.add('es-comida'); setTimeout(() => node.remove(), MOVE_MS);
  }
  /** Lleva las piezas de lo que se ve a `next`. Los nodos se conservan: solo cambia de sitio lo que se ha movido. */
  function movePieces(next, { soft = true, hint = null, quick = null } = {}) {
    const out = [], into = [];
    for (let i = 0; i < 64; i += 1) {
      const sq = SQUARES[i], code = next.board[i], was = nodes.get(sq);
      if ((was?.code ?? '.') === code) continue;
      if (was) out.push([sq, was]);
      if (code !== '.') into.push([sq, code]);
    }
    const few = soft && out.length <= 4;
    for (const [sq] of out) nodes.delete(sq);
    const take = (sq, code) => {
      let n = out.findIndex(([from, x]) => x.code === code && (!hint || hint.to !== sq || from === hint.from));
      if (n < 0) n = out.findIndex(([, x]) => x.code === code);
      if (n < 0 && hint && hint.to === sq) n = out.findIndex(([from, x]) => from === hint.from && colorOf(x.code) === colorOf(code));       // corona: el peón llega y se convierte
      return n < 0 ? null : out.splice(n, 1)[0][1];
    };
    for (const [sq, code] of into) {
      const old = few ? take(sq, code) : null;
      if (!old) { const el2 = make(code, sq); pieces.append(el2); nodes.set(sq, { el: el2, code }); continue; }
      const node = old.el;
      node.classList.remove('es-mano', 'es-suelta'); node.classList.add(quick === sq ? 'es-suelta' : 'es-anda');
      place(node, sq); setTimeout(() => node.classList.remove('es-anda', 'es-suelta'), MOVE_MS + 30);
      if (old.code !== code) { old.code = code; setTimeout(() => { if (old.code === code) mount(node.firstChild, piezaEl(code, { title: false })); }, few ? MOVE_MS - 40 : 0); }
      nodes.set(sq, old);
    }
    for (const [, x] of out) gone(x.el, few);
  }

  /* ───── las marcas ───── */
  const mark = (cls, square, ...kids) => place(h('span.aj-marca', { class: cls }, kids), square);
  function arrow({ from, to }, kind) {
    const c = (sq) => colRow(sq).map((n) => n * 100 + 50), [x1, y1] = c(from), [x2, y2] = c(to), L = Math.hypot(x2 - x1, y2 - y1); if (!L) return null;
    const jaque = kind === 'jaque', ux = (x2 - x1) / L, uy = (y2 - y1) / L, w = jaque ? 9 : 13, tip = 38, s0 = jaque ? 44 : 26, e = L - (jaque ? 40 : 12);
    const p = (d, n) => `${(x1 + ux * d - uy * n).toFixed(1)} ${(y1 + uy * d + ux * n).toFixed(1)}`;
    const d = jaque ? `M${p(s0, 0)}L${p(e - 14, 0)}` : `M${p(s0, -w)}L${p(e - tip, -w)}L${p(e - tip, -w * 2.3)}L${p(e, 0)}L${p(e - tip, w * 2.3)}L${p(e - tip, w)}L${p(s0, w)}Z`;
    return S('g', { class: `aj-flecha es-${kind}` }, S('path', { d }), jaque ? S('path', { class: 'aj-punta', d: `M${p(e, 0)}L${p(e - 26, -15)}L${p(e - 26, 15)}Z` }) : null);
  }
  const danger = () => (o.help && view && !waiting && !ask && !chooser && inCheck(view, view.turn) ? kingOf(view, view.turn) : null);
  const star = (square, cls = '') => mark(`es-estrella ${cls}`, square, S('svg', { viewBox: '-12 -12 24 24' }, S('path', { d: starD(0, 0, 10, 4.8, 5) })));
  const dests = () => [...new Map(moves.map((m) => [m.to, m])).values()];
  /** Todo menos las piezas: barato, y solo cuando cambia algo. */
  function paintMarks() {
    if (!view) return;
    const bad = danger(), ghost = ask?.move ?? chooser?.move ?? null;
    mount(under,
      shown ? [mark('es-ultima', shown.from), mark('es-ultima es-a', shown.to)] : null,
      ghost ? [mark('es-elegida', ghost.from), mark('es-elegida', ghost.to)] : picked ? mark('es-elegida', picked) : null,
      bad ? mark('es-jaque', bad) : null, marks.map((c) => mark('es-pista', c)),
      stars.filter((c) => pieceAt(view, c) === '.').map((c) => star(c)));
    mount(top,
      stars.filter((c) => pieceAt(view, c) !== '.').map((c) => star(c, 'es-esquina')),      // sobre la pieza que hay que comer; si no, no se vería
      picked && o.help ? dests().map((m) => mark(m.take ? 'es-come' : stars.includes(m.to) ? 'es-aro' : 'es-punto', m.to)) : null,
      bad ? mark('es-aviso-rey', bad, h('i', '!')) : null);
    mount(over, bad ? attackers.map((from) => arrow({ from, to: bad }, 'jaque')) : null, arrows.map((a) => arrow(a, 'normal')));
    for (const [sq, x] of nodes) { x.el.classList.toggle('es-alta', sq === picked); x.el.classList.toggle('es-enviando', waiting?.to === sq); }
    el.classList.toggle('es-cogiendo', !!picked); el.classList.toggle('es-mia', !!turn && !o.readOnly);
    paintLabels(bad);
  }
  function paintLabels(bad) {
    const to = new Map(o.help && picked ? moves.map((m) => [m.to, m]) : []);
    for (const b of cells.querySelectorAll('button')) {
      const sq = b.dataset.c, code = pieceAt(view, sq), m = to.get(sq);
      const text = `${sq}${code !== '.' ? `, ${pieceName(code).toLowerCase()}` : ''}${sq === picked ? ', la has cogido' : ''}${sq === bad ? ', en jaque' : ''}${stars.includes(sq) ? ', estrella' : ''}${m ? (m.take ? ', la puedes comer' : ', puedes ir') : ''}`;
      if (labels.get(sq) === text) continue;
      labels.set(sq, text); b.setAttribute('aria-label', text); b.setAttribute('aria-selected', String(sq === picked));
    }
  }

  /* ───── coger, soltar y mover ───── */
  const free = () => !!turn && !o.readOnly && !waiting && !ask && !chooser && !!view;
  const mine = (sq) => { const code = pieceAt(view, sq); return !!code && code !== '.' && colorOf(code) === turn; };
  function pick(square) {
    if (square === picked) return;
    if (square && !free()) return;
    picked = square; moves = square ? (o.legal ? o.legal(square) : legalFrom(view, square)) ?? [] : [];
    if (square) sound('coge');
    paintMarks(); o.onPick?.(picked, moves);
  }
  /** La casilla del rey a la que lleva tocar la torre, si con ella se puede enrocar. */
  function byRook(square) {
    const m = moves.find((x) => x.castle && square === (x.castle === 'K' ? 'h' : 'a') + x.from[1]);
    return m ? m.to : square;
  }
  const canGo = (square) => picked && square !== picked && moves.some((m) => m.to === byRook(square));
  function tryGo(square, { quick = false } = {}) {
    const from = picked, to = byRook(square), list = moves.filter((m) => m.to === to);
    if (!list.length) { sound('vuelve'); o.onRefuse?.(from, square); return false; }
    if (list.length > 1) { openChooser(list, quick); return true; }
    if (o.confirm) { openAsk(list[0], quick); return true; }
    go(list[0], { quick }); return true;
  }
  const clear = () => { picked = null; moves = []; };
  function show(next, move, quick) { movePieces(next, { hint: move, quick: quick ? move.to : null }); view = next; shown = move ? { from: move.from, to: move.to } : last; }
  function go(move, { quick = false } = {}) {
    clear();
    const next = applyMove(base, move);
    show(next, move, quick);
    sound(soundOf(move, inCheck(next, next.turn)));
    deliver(move);
  }
  /** La jugada ya se ve: se avisa, y hasta que contesten no se coge otra. */
  function deliver(move) {
    const mineNow = { from: move.from, to: move.to }; let out;
    waiting = mineNow; paintMarks();
    const done = (ok) => { if (dead || waiting !== mineNow) return; waiting = null; if (ok === false) back(); else paintMarks(); };
    try { out = o.onMove?.(move); } catch (e) { console.error(e); out = false; }
    if (typeof out?.then === 'function') out.then(done, () => done(false)); else done(out);
  }
  /** La jugada no ha valido: todo vuelve a como estaba. */
  function back() {
    if (dead || !base) return;
    closeAsk(); closeChooser(); waiting = null;
    if (view !== base && !samePos(view, base)) { movePieces(base); sound('vuelve'); }
    view = base; shown = last; clear(); paintMarks();
  }

  /* ───── confirmar ───── */
  function openAsk(move, quick) {
    clear(); show(applyMove(base, move), move, quick); shown = last;
    const focusBack = cells.contains(document.activeElement);
    const yes = () => { if (!ask) return; closeAsk(); shown = { from: move.from, to: move.to }; deliver(move); }, no = () => { if (!ask) return; closeAsk(); cancel(move.from); };
    ask = { move, off: null, focusBack };
    sound('mueve'); paintMarks();
    ask.off = o.onAsk ? o.onAsk(move, { yes, no, keyboard: focusBack }) : ownAsk(move, { yes, no, keyboard: focusBack });
  }
  function cancel(square) { movePieces(base); view = base; shown = last; clear(); paintMarks(); if (square) keyboard.focus(square, { quiet: true }); }
  function ownAsk(move, { yes, no, keyboard: byKey }) {
    const low = colRow(move.to)[1] < 4;
    const box = h('div.aj-confirma', { class: low ? 'es-abajo' : 'es-arriba', role: 'group', aria: { label: '¿La mueves ahí?' } }, Button({ label: 'Cambiar', variant: 'secondary', sound: false, onClick: no }), Button({ label: '¡Mover!', icon: 'check', sound: false, onClick: yes }));
    const off = dialogKeys(box, { onCancel: no }); el.append(box);
    if (byKey) box.lastChild.focus();
    return () => { off(); box.remove(); };
  }
  function closeAsk() { if (!ask) return; const { off, focusBack, move } = ask; ask = null; off?.(); if (focusBack) keyboard.focus(move.to); }

  /* ───── coronar ───── */
  function openChooser(list, quick) {
    const move = list.find((m) => m.promo === 'q') ?? list[0], color = colorOf(move.piece), pawn = applyMove(base, move), i = indexOf(move.to);
    const focusBack = cells.contains(document.activeElement);
    clear();
    show({ ...pawn, board: pawn.board.slice(0, i) + move.piece + pawn.board.slice(i + 1) }, move, quick); shown = last;      // el peón, ya en la última fila
    const choose = (promo) => { const one = list.find((m) => m.promo === promo); if (!chooser || !one) return; closeChooser(); movePieces(base, { soft: false }); view = base; const back2 = cells.contains(document.activeElement); go(one, { quick: true }); if (back2) keyboard.focus(one.to); };
    const quit = () => { if (!chooser) return; closeChooser(); cancel(move.from); };
    const box = h('div.aj-coronar', { role: 'dialog', aria: { modal: 'true', label: '¡Tu peón ha llegado! ¿En qué se convierte?' } }, h('h2', '¡Tu peón ha llegado!'), h('p', '¿En qué se convierte?'),
      h('div.aj-coronar__f', CHOICES.filter(([k]) => list.some((m) => m.promo === k)).map(([k, name, why], n) => h('button', { type: 'button', class: { 'es-mejor': n === 0 }, dataset: { promo: k }, 'on:click': () => choose(k) }, piezaEl((color === 'w' ? 'w' : 'b') + k.toUpperCase(), { title: false }), h('b', name), why ? h('small', why) : null))));
    const veil = h('div.aj-velo', { 'on:pointerdown': (e) => { if (e.target === veil) { e.preventDefault(); quit(); } } }, box);
    const off = dialogKeys(box, { onCancel: quit });
    chooser = { move, off: () => { off(); veil.remove(); }, focusBack };
    sound('mueve'); el.append(veil); paintMarks();
    animate(box, [{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 180 });
    box.querySelector('button').focus({ preventScroll: true });
  }
  function closeChooser() { if (!chooser) return; const { off, focusBack, move } = chooser; chooser = null; off(); if (focusBack) keyboard.focus(move.to); }

  /* ───── el dedo y el ratón ───── */
  let hand = null, lastPointer = -Infinity, box = null;
  const cellAt = (e) => { const x = Math.floor(((e.clientX - box.left) / box.width) * 8), y = Math.floor(((e.clientY - box.top) / box.height) * 8); return x < 0 || x > 7 || y < 0 || y > 7 ? null : order()[y * 8 + x]; };
  function down(e) {
    if (hand || !e.isPrimary || e.button !== 0) return;
    lastPointer = performance.now();
    if (chooser || waiting || !view || o.readOnly) return;
    box = field.getBoundingClientRect();
    const sq = cellAt(e); if (!sq) return;
    if (ask) { if (sq !== ask.move.to) { const { move } = ask; closeAsk(); cancel(move.from); } return; }
    if (!turn) { if (pieceAt(view, sq) !== '.') o.onIdle?.(sq); return; }
    hand = { id: e.pointerId, sq, x: e.clientX, y: e.clientY, mine: mine(sq), was: picked === sq, go: canGo(sq), drag: null, over: null, touch: e.pointerType !== 'mouse' };
    if (hand.mine && !hand.go) pick(sq);
    try { cells.setPointerCapture(e.pointerId); } catch { /* ya no está */ }
  }
  function move(e) {
    if (!hand || e.pointerId !== hand.id) return;
    if (!hand.drag) {
      if (!hand.mine || Math.hypot(e.clientX - hand.x, e.clientY - hand.y) < DRAG_PX) return;
      if (picked !== hand.sq) pick(hand.sq);
      if (picked !== hand.sq) return;
      hand.drag = nodes.get(hand.sq).el; hand.drag.classList.add('es-mano'); hand.drag.classList.toggle('es-dedo', hand.touch);
      hand.over = h('span.aj-marca.es-encima'); under.append(hand.over);
    }
    const x = ((e.clientX - box.left) / box.width) * 8, y = ((e.clientY - box.top) / box.height) * 8, sq = cellAt(e);
    put(hand.drag, x - 0.5, y - (hand.touch ? 1.15 : 0.5));
    if (sq !== hand.on) { hand.on = sq; hand.over.hidden = !sq; if (sq) place(hand.over, sq); }
  }
  function letGo(home) {
    const { drag, over: light, sq } = hand; light?.remove();
    if (!drag) return;
    drag.classList.remove('es-mano', 'es-dedo');
    if (home) { drag.classList.add('es-anda'); place(drag, sq); setTimeout(() => drag.classList.remove('es-anda'), MOVE_MS + 30); }
  }
  function up(e) {
    if (!hand || e.pointerId !== hand.id) return;
    lastPointer = performance.now();
    const { sq, drag, was, go: goes, mine: own } = hand, to = cellAt(e);
    if (drag) {
      const ok = to && to !== sq && canGo(to);
      letGo(!ok); hand = null;
      if (ok) tryGo(to, { quick: true }); else if (to && to !== sq) tryGo(to); else if (!to) pick(null);
      return;
    }
    hand = null;
    if (to !== sq) return;
    if (goes) return void tryGo(sq);
    if (own) { if (was) pick(null); return; }
    if (picked) tryGo(sq);
  }
  function cancelPointer(e) { if (!hand || e.pointerId !== hand.id) return; letGo(true); hand = null; pick(null); }
  /** Intro, espacio o el toque de un lector de pantalla. */
  function act(sq) {
    if (!view || o.readOnly || waiting || ask || chooser) return;
    if (!turn) { if (pieceAt(view, sq) !== '.') o.onIdle?.(sq); return; }
    keyboard.focus(sq, { quiet: true });
    if (canGo(sq)) { tryGo(sq); return; }
    if (mine(sq)) { pick(picked === sq ? null : sq); return; }
    if (picked) tryGo(sq);
  }
  const keyboard = boardKeys(cells, { order, onPick: act, onDrop: () => { if (!picked) return false; pick(null); return true; } });
  cells.addEventListener('pointerdown', down); cells.addEventListener('pointermove', move); cells.addEventListener('pointerup', up); cells.addEventListener('pointercancel', cancelPointer);
  cells.addEventListener('touchmove', (e) => { if (hand && e.cancelable) e.preventDefault(); }, { passive: false });      // ni desplaza la página ni deja al navegador «frenando» el toque siguiente
  cells.addEventListener('click', (e) => { const c = e.target.dataset?.c; if (c && performance.now() - lastPointer > 700) act(c); });
  field.addEventListener('contextmenu', (e) => { if (!o.readOnly) e.preventDefault(); });
  field.addEventListener('dragstart', (e) => e.preventDefault());

  /* ───── lo que se manda de fuera ───── */
  function set(next = {}, { animate: soft = true } = {}) {
    if (dead) return;
    if ('turn' in next) turn = next.turn ?? null;
    for (const [k, put2] of [['marks', (v) => { marks = v; }], ['stars', (v) => { stars = v; }], ['attackers', (v) => { attackers = v; }], ['arrows', (v) => { arrows = v; }]]) if (k in next) put2(next[k] ?? []);
    const before = last; if ('last' in next) last = next.last ? { from: next.last.from, to: next.last.to } : null;
    if (next.pos) {
      const same = samePos(next.pos, base);
      base = next.pos;
      const idle = !waiting && !ask && !chooser;
      if (!same || (idle && !samePos(view, base))) {
        if (hand) { letGo(false); hand = null; }
        closeAsk(); closeChooser(); waiting = null; clear();
        movePieces(base, { soft: soft && !!view, hint: last }); view = base; shown = last;
      } else if (idle) view = base;
    }
    if (!sameMove(before, last) && !waiting && !ask && !chooser) shown = last;
    if (picked && (!turn || o.readOnly)) { clear(); o.onPick?.(null, []); }
    paintMarks();
  }
  function option(next) {
    const again = ['flip', 'theme', 'coords', 'readOnly'].some((k) => k in next && next[k] !== o[k]);
    Object.assign(o, next);
    if (!again) return paintMarks();
    build();
    for (const [sq, x] of nodes) place(x.el, sq);
    paintMarks();
  }

  host?.append?.(el); build();
  const watch = new ResizeObserver(() => { const w = wide(); if (!hand && (sizeOf(w) !== letra || coordsOf(w) !== coords)) { build(); for (const [sq, x] of nodes) place(x.el, sq); paintMarks(); } });
  watch.observe(el);
  return {
    el, set, back, option, pick: (sq) => pick(sq ?? null), get picked() { return picked; },
    promote(from, to) { if (!free()) return false; pick(from); const list = moves.filter((m) => m.to === to); if (list.length > 1) { openChooser(list); return true; } return false; },
    focus: (square) => keyboard.focus(square),
    destroy() { dead = true; watch.disconnect(); keyboard.destroy(); ask?.off?.(); chooser?.off(); el.remove(); },
  };
}
