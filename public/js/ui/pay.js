// TriviGalaxia — PAGAR CON MONEDAS: un monedero y una bandeja; se tocan las monedas (o se arrastran) para ponerlas y quitarlas (docs/HACER.md §8).
//
//   import { PayBoard } from '/js/ui/index.js';
//   const board = PayBoard({ question: q, onSelect: (piezas) => enviar(piezas) });     // q.hands = { purse: [[200, 2], [100, 1]…], total }
//   board.reveal({ correct: [200, 100, 20, 20], chosen: [200, 100, 2, 2], texts });    // texts = la solución que manda el servidor
//   PayBoard({ readOnly: true })                  // pizarra: el monedero en grande; al corregir, reveal({ correct, chosen: null, texts, votes: reparto })
//
// Vale cualquier combinación: aquí no se sabe cuál, lo dice el servidor. Si `hands.total` es false (Difícil y Experto) la suma no se ve ni se oye hasta
// corregir. Los dibujos son de coins.js; los tamaños, de pay-fit.js; las palabras, de /shared/hands.js. Métodos comunes a las demás piezas, en formats.js.

import { h, animate, fx, reducedMotion, useCss } from '../core/dom.js';
import { sfx } from '../audio/sfx.js';
import { particles } from '../fx/particles.js';
import { countPieces, handsVerdict, isNote, moneyText, pieceName, piecesNoun, sayTray, sumOf } from '/shared/hands.js';
import { boardShell, nudge } from './formats-base.js';
import { pieceArt, pieceSize, registerArt } from './coins.js';
import { fitPurse, fitTray } from './pay-fit.js';
import { TallyList, sayVerdict, verdictOf, verdictText } from './hands-parts.js';
import { glyph } from './glyphs.js';
import { listenKeys } from './trivia.js';

const SLOP = 8;                        // desde aquí se ve la pieza en el dedo…
const WOBBLE = 24;                     // …pero hasta aquí sigue siendo un toque: a los seis años el dedo no se está quieto
const capital = (text) => text[0].toUpperCase() + text.slice(1);

/** Piezas iguales en abanico. `row`: [[200, 1], [20, 2]] */
export function pieceRow(groups, { unit = 40, lean = unit * 0.3 } = {}) {
  return h('span.piece-row', { aria: { hidden: 'true' } }, groups.map(([value, n]) => {
    const { w, h: tall } = pieceSize(value, unit);
    return h('span.piece-fan', { style: { width: `${w + (n - 1) * lean}px`, height: `${tall}px` } }, Array.from({ length: n }, (_, i) => h('span.piece', { style: { width: `${w}px`, height: `${tall}px`, left: `${i * lean}px` } }, pieceArt(value))));
  }));
}

export function PayBoard(o = {}) {
  let purse = [], total = false, put = new Map();           // put: valor → cuántas hay en la bandeja
  let locked = false, revealed = null, ready = false, unit = 60;

  /* ---------- armazón ---------- */
  const sum = h('b.pay__sum'), sumMark = h('span.pay__mark', { aria: { hidden: 'true' } }), empty = h('p.pay__empty', { aria: { hidden: 'true' } }, 'Toca las monedas para ponerlas aquí');
  const on = h('div.pay__on', { role: 'group', aria: { label: 'Bandeja' } }), tray = h('div.pay__tray', h('div.pay__head', h('span.pay__name', 'Bandeja'), h('span.pay__have', sum, sumMark)), on, empty);
  const piles = h('div.pay__piles', { role: 'group', aria: { label: 'Monedero' } }), wallet = h('div.pay__purse', h('div.pay__head', h('span.pay__name', 'Monedero')), piles);
  const line = h('p.hnd-say'), good = h('div.pay__good'), after = h('div.pay__after', line, good), votesBox = h('div.clk__votes');
  const stage = h('div.pay', tray, wallet, after, votesBox);
  after.hidden = true; votesBox.hidden = true;
  const shell = boardShell(o, { t: 'pay', checkKey: 'C', label: 'Paga con monedas', body: stage, hint: 'Toca las monedas para ponerlas en la bandeja.', reset: () => { sfx.play('whoosh'); el.reset(); shell.say('Todo ha vuelto al monedero.'); }, check: () => el.check() });
  const { el } = shell;
  const active = () => ready && !o.readOnly && !locked && !revealed;
  const play = (name, opts) => { if (o.sound !== false) sfx.play(name, opts); };
  const list = () => purse.flatMap(([value]) => Array(put.get(value) ?? 0).fill(value));
  const left = (value) => (purse.find(([one]) => one === value)?.[1] ?? 0) - (put.get(value) ?? 0);

  /* ---------- montones y grupos ---------- */
  // Con el dedo o el ratón se pone o se quita al soltar (`end`): el clic que llega después no cuenta, y puede no llegar si se ha apretado un rato
  // o el dedo ha temblado. El clic suelto es el del teclado y el del lector de pantalla.
  let swallowed = null, swallowing = 0;
  const swallow = (node) => { swallowed = node; clearTimeout(swallowing); swallowing = setTimeout(() => { swallowed = null; }, 400); };
  const onTap = (node, act) => node.addEventListener('click', () => { if (swallowed === node) swallowed = null; else act(); });
  const pileOf = new Map(), groupOf = new Map();
  const piece = (value) => h('span.piece', pieceArt(value));
  function makePile(value, many) {
    const stack = h('span.pay-pile__stack', Array.from({ length: Math.min(3, many) }, () => piece(value))), count = h('span.pay-pile__n', { aria: { hidden: 'true' } });
    const node = h(o.readOnly ? 'span' : 'button', { type: o.readOnly ? null : 'button', class: ['pay-pile', isNote(value) ? 'is-note' : null], dataset: { value } }, stack, count);
    Object.assign(node, { stack, count });
    if (!o.readOnly) { onTap(node, () => add(value)); draggable(node, value, true); }
    return node;
  }
  function makeGroup(value) {
    const node = h('button.pay-group', { type: 'button', dataset: { value } }, h('span.pay-group__n', { aria: { hidden: 'true' } }));
    onTap(node, () => take(value)); draggable(node, value, false);
    return node;
  }
  /** Pone cada cosa en su tamaño. Se llama al cambiar la bandeja y al cambiar la pantalla. */
  function layout() {
    if (!ready || !stage.isConnected || !stage.clientWidth) return;
    const css = getComputedStyle(stage), gap = 8, room = stage.clientHeight - (parseFloat(css.paddingTop) || 0) - (parseFloat(css.paddingBottom) || 0);
    const values = purse.map(([value]) => value), width = (box) => box.clientWidth - 1;
    if (!revealed) {
      const extra = (box, inner) => box.offsetHeight - inner.offsetHeight, between = o.readOnly ? 0 : parseFloat(css.rowGap) || 0;
      const fit = fitPurse(values, { width: width(piles), gap: parseFloat(getComputedStyle(piles).rowGap) || gap, height: room - extra(wallet, piles) - (o.readOnly ? 0 : extra(tray, on) + between) }, { tray: !o.readOnly });
      unit = fit.unit; piles.style.height = `${Math.ceil(fit.purse)}px`; stage.style.setProperty('--unit', `${Math.round(unit)}px`);
      for (const [value, node] of pileOf) {
        const { w, h: tall } = pieceSize(value, unit);
        node.style.width = `${Math.max(44, w) + 5}px`; node.style.height = `${Math.max(44, tall) + 6}px`;
        for (const one of node.stack.children) { one.style.width = `${w}px`; one.style.height = `${tall}px`; }
      }
    }
    const groups = countPieces(list()), fitted = fitTray(groups, { width: width(on), height: revealed ? Math.max(48, room * 0.3) : on.clientHeight, gap, unit, apart: true });
    on.classList.toggle('is-tight', !!fitted.tight);
    for (const [value, n] of groups) {
      const node = groupOf.get(value), { w, h: tall } = pieceSize(value, fitted.unit);
      node.style.width = `${Math.max(fitted.touch, w + (n - 1) * fitted.lean)}px`; node.style.height = `${Math.max(fitted.touch, tall)}px`;
      node.lastChild.hidden = fitted.lean >= w;      // si se ven todas enteras, un «×2» encima de la última haría contar de más
      [...node.querySelectorAll('.piece')].forEach((one, i) => { one.style.width = `${w}px`; one.style.height = `${tall}px`; one.style.left = `${i * fitted.lean}px`; });
    }
    if (revealed?.way) paintWay();
  }

  /* ---------- pintar ---------- */
  function paint() {
    const pieces = list(), sees = total || revealed;
    for (const [value, n] of purse) {
      const node = pileOf.get(value), rest = left(value);
      node.classList.toggle('is-empty', rest === 0); node.count.textContent = rest > 1 ? `×${rest}` : '';
      [...node.stack.children].forEach((one, i) => { one.hidden = i > 0 && i >= rest; });
      if (o.readOnly) continue;
      node.setAttribute('aria-label', `${capital(pieceName(value))}, ${rest ? `${rest === 1 ? 'queda' : 'quedan'} ${rest}` : 'no quedan'}`);
      node.setAttribute('aria-disabled', String(!rest || !active()));
      const many = put.get(value) ?? 0;
      let group = groupOf.get(value);
      if (!many) { group?.remove(); groupOf.delete(value); continue; }
      if (!group) { group = makeGroup(value); groupOf.set(value, group); const next = purse.find(([one]) => one < value && groupOf.has(one)); on.insertBefore(group, next ? groupOf.get(next[0]) : null); }
      const nodes = group.querySelectorAll('.piece');
      for (let i = nodes.length; i < many; i += 1) group.insertBefore(piece(value), group.lastChild);
      for (let i = nodes.length; i > many; i -= 1) nodes[i - 1].remove();
      group.lastChild.textContent = many > 1 ? `×${many}` : ''; group.disabled = !active();
      group.setAttribute('aria-label', `${capital(pieceName(value, many))}. Quitar ${many > 1 ? 'una' : 'del todo'}`);
    }
    sum.textContent = revealed ? moneyText(sumOf(pieces)) : `Llevas ${sees ? moneyText(sumOf(pieces)) : piecesNoun(pieces)}`;
    empty.hidden = pieces.length > 0 || !!revealed;
    shell.paintActions({ complete: pieces.length > 0, started: pieces.length > 0 });
  }
  /** Cambia la bandeja: los demás grupos se apartan resbalando en vez de dar un salto. `mine`: el que cambia, que ya se mueve por su cuenta. */
  function refresh(change, mine) {
    const before = reducedMotion() ? [] : [...groupOf].filter(([value]) => value !== mine).map(([, node]) => [node, node.getBoundingClientRect()]);
    change(); paint(); layout();
    for (const [node, a] of before) {
      const b = node.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top;
      if (node.isConnected && Math.hypot(dx, dy) > 1) animate(node, [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 260, easing: 'out', fill: 'none' });
    }
  }
  const tell = (first) => shell.say(`${first} ${sayTray(list(), { total })}`);
  /** La pieza salta desde `from` (un rectángulo) hasta donde ya está puesta. */
  function jump(node, from, { high = 60, ms = 380 } = {}) {
    if (!node || !from || reducedMotion()) return;
    const to = node.getBoundingClientRect(), dx = from.left + from.width / 2 - to.left - to.width / 2, dy = from.top + from.height / 2 - to.top - to.height / 2, size = from.width / (to.width || 1);
    node.style.zIndex = '5';
    animate(node, [
      { transform: `translate(${dx}px, ${dy}px) scale(${size})`, easing: 'cubic-bezier(.2,.6,.5,1)' }, { transform: `translate(${dx * 0.4}px, ${dy * 0.45 - high}px) scale(1.14) rotate(${dx > 0 ? 10 : -10}deg)`, offset: 0.48, easing: 'cubic-bezier(.5,0,.9,.6)' },
      { transform: 'translate(0, 0) scale(1.1, .86)', offset: 0.84 }, { transform: 'none' }], { duration: ms, easing: 'linear', fill: 'none' }).finished.then(() => { node.style.zIndex = ''; });
  }

  /* ---------- poner y quitar ---------- */
  function add(value, { from = null } = {}) {
    if (!active()) return;
    if (!left(value)) { sfx.play('error'); fx.wiggle(pileOf.get(value)); shell.say(`No te quedan ${isNote(value) ? 'billetes' : 'monedas'} de esas.`); return; }
    const start = from ?? pileOf.get(value).stack.firstChild.getBoundingClientRect();
    refresh(() => put.set(value, (put.get(value) ?? 0) + 1), value);
    const landed = [...groupOf.get(value).querySelectorAll('.piece')].at(-1);
    jump(landed, start, from ? { high: 10, ms: 220 } : undefined);
    play(isNote(value) ? 'noteDrop' : 'coinDrop', { value, delay: reducedMotion() ? 0 : from ? 0.12 : 0.28 });
    if (!reducedMotion()) animate(sum, [{ transform: 'none' }, { transform: 'scale(1.14)' }, { transform: 'none' }], { duration: 260, delay: 220, fill: 'none' });
    tell(`Has puesto un${isNote(value) ? '' : 'a'} ${pieceName(value)}.`); o.onChange?.(el.value());
  }
  function take(value, { from = null } = {}) {
    if (!active() || !put.get(value)) return;
    const group = groupOf.get(value), start = from ?? [...group.querySelectorAll('.piece')].at(-1).getBoundingClientRect(), focused = document.activeElement === group;
    const order = [...on.children], at = order.indexOf(group);
    refresh(() => { const n = put.get(value) - 1; if (n) put.set(value, n); else put.delete(value); }, value);
    if (focused && !groupOf.has(value)) ((order[at + 1] ?? order[at - 1]) || pileOf.get(value)).focus({ preventScroll: true });
    wallet.classList.add('is-catching'); setTimeout(() => wallet.classList.remove('is-catching'), 420);
    jump(pileOf.get(value).stack.firstChild, start, { high: 34, ms: 330 });
    play('coinBack', { value });
    tell(`Has quitado un${isNote(value) ? '' : 'a'} ${pieceName(value)}.`); o.onChange?.(el.value());
  }

  /* ---------- arrastrar ---------- */
  let drag = null;                      // { id, node, value, toTray, x, y, far, ghost }
  function stopDrag() { if (!drag) return null; const was = drag; drag = null; was.ghost?.remove(); was.node.classList.remove('is-lifted'); tray.classList.remove('is-over'); return was; }
  const inside = (box, x, y, more = 0) => { const r = box.getBoundingClientRect(); return x >= r.left - more && x <= r.right + more && y >= r.top - more && y <= r.bottom + more; };
  function draggable(node, value, toTray) {
    node.addEventListener('pointerdown', (ev) => {
      if (!active() || drag || (ev.pointerType === 'mouse' && ev.button !== 0) || (toTray && !left(value))) return;
      drag = { id: ev.pointerId, node, value, toTray, x: ev.clientX, y: ev.clientY, far: 0, ghost: null };
      try { node.setPointerCapture(ev.pointerId); } catch { /* el dedo ya no está */ }
    });
    node.addEventListener('pointermove', (ev) => {
      if (!drag || drag.node !== node || ev.pointerId !== drag.id) return;
      drag.far = Math.max(drag.far, Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y));
      if (!drag.ghost) {
        if (drag.far < SLOP) return;
        const { w, h: tall } = pieceSize(value, unit * 1.12);
        drag.ghost = h('span.piece.pay-ghost', { aria: { hidden: 'true' }, style: { width: `${w}px`, height: `${tall}px` } }, pieceArt(value));
        document.body.append(drag.ghost); node.classList.add('is-lifted'); play('coinLift');
      }
      drag.ghost.style.transform = `translate(${ev.clientX}px, ${ev.clientY}px) translate(-50%, -56%) rotate(${Math.max(-14, Math.min(14, (ev.movementX || 0) * 1.4))}deg)`;
      tray.classList.toggle('is-over', inside(tray, ev.clientX, ev.clientY, 14) === toTray);
    });
    const end = (ev, dropped) => {
      if (!drag || drag.node !== node || ev.pointerId !== drag.id) return;
      const from = drag.ghost?.getBoundingClientRect() ?? null, tapped = drag.far < WOBBLE; stopDrag();
      if (dropped) swallow(node);
      if (dropped && tapped) { if (toTray) add(value, { from }); else take(value, { from }); return; }
      if (!from) return;
      if (dropped && active() && inside(tray, ev.clientX, ev.clientY, 14) === toTray) { if (toTray) add(value, { from }); else take(value, { from }); } else if (dropped) { play('coinBack', { value }); jump(toTray ? node.stack.firstChild : [...node.querySelectorAll('.piece')].at(-1), from, { high: 6, ms: 260 }); }
    };
    node.addEventListener('pointerup', (ev) => end(ev, true));
    node.addEventListener('pointercancel', (ev) => end(ev, false));
    node.addEventListener('lostpointercapture', (ev) => end(ev, false));
    node.addEventListener('dragstart', (ev) => ev.preventDefault());
    node.addEventListener('contextmenu', (ev) => { if (drag) ev.preventDefault(); });
  }

  /* ---------- teclado ---------- */
  if (!o.readOnly) {
    stage.addEventListener('keydown', (ev) => {
      const node = ev.target.closest?.('.pay-pile, .pay-group');
      if (!node || !active() || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      const value = Number(node.dataset.value), line2 = [...node.parentNode.children].filter((one) => one.matches('button')), at = line2.indexOf(node), to = { ArrowRight: line2[at + 1], ArrowLeft: line2[at - 1], Home: line2[0], End: line2.at(-1), ArrowUp: on.querySelector('button'), ArrowDown: piles.querySelector('button') };
      if (ev.key in to) { if (to[ev.key] && !(ev.key === 'ArrowUp' && node.parentNode === on) && !(ev.key === 'ArrowDown' && node.parentNode === piles)) to[ev.key].focus({ preventScroll: true }); } else if (ev.key === '+') add(value); else if (['-', 'Delete', 'Backspace'].includes(ev.key)) { if (put.get(value)) take(value); else sfx.play('error'); } else return;
      ev.preventDefault(); ev.stopPropagation();
    });
    if (o.keys !== false) listenKeys(el, (name) => {
      if (!active() || document.activeElement?.closest?.('button, a, input, [role="radio"]')) return false;
      if (name === 'Enter') { if (!el.complete) return false; el.check(); return true; }
      if (!name.startsWith('Arrow')) return false;
      piles.querySelector('button')?.focus({ preventScroll: true }); return true;
    });
  }

  /* ---------- corregir ---------- */
  let wayNode = null;
  function paintWay() {
    const box = wayNode?.parentNode;
    if (!box) return;
    const groups = countPieces(revealed.way), space = Math.max(o.readOnly ? Math.min(150, innerHeight * 0.13) : 44, after.clientHeight - line.offsetHeight - 24 - (getComputedStyle(good).flexDirection === 'row' ? 0 : good.firstChild.offsetHeight));
    const fit = fitTray(groups, { width: Math.max(80, box.clientWidth - 4), height: space, gap: 8, apart: true, unit: o.readOnly ? 150 : revealed.given === null ? unit * 1.35 : unit });
    const next = pieceRow(groups, { unit: Math.max(30, Math.min(fit.unit, space)), lean: fit.lean }); wayNode.replaceWith(next); wayNode = next;
  }
  function paintReveal({ given, solution, verdict, votes, animate: anim }) {
    const quick = !anim || reducedMotion() || !stage.isConnected;
    stage.classList.toggle('is-right', verdict.right); stage.classList.toggle('is-wrong', !verdict.right && given !== null); stage.classList.toggle('has-votes', !!votes);
    sumMark.replaceChildren(given === null ? '' : glyph(verdict.right ? 'check' : 'cross'));
    tray.hidden = given === null; wallet.hidden = true; after.hidden = false; votesBox.hidden = !votes; line.hidden = false;
    good.replaceChildren(); wayNode = null;
    if (votes) { votesBox.replaceChildren(TallyList(votes)); line.hidden = true; } else sayVerdict(line, verdict, { good: false });
    if (verdict.right && !votes) {
      const register = registerArt(moneyText(solution.amount));
      good.append(register);
      if (quick) return;
      play('cashbox', { delay: 0.3 });
      animate(register, [{ opacity: 0, transform: 'translateY(30px) scale(.7)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'spring', fill: 'backwards' });
      animate(register.querySelector('.register__drawer'), [{ transform: 'translateY(-30px)' }, { transform: 'translateY(4px)', offset: 0.7 }, { transform: 'none' }], { duration: 420, delay: 340, easing: 'ease-out', fill: 'backwards' });
      [...on.querySelectorAll('.piece')].forEach((node, i) => animate(node, [{ transform: 'none' }, { transform: 'translateY(-14px) rotate(8deg)' }, { transform: 'none' }], { duration: 360, delay: 60 + i * 45, fill: 'none' }));
      setTimeout(() => { if (register.isConnected) { particles.ring(register, { color: '#6FE9A6', radius: 120, width: 6 }); particles.sparks(register, { color: '#FFD03A', count: 18, power: 1.1 }); } }, 420);
      return;
    }
    if (!solution.way?.length) return;
    revealed.way = solution.way; wayNode = h('span.piece-row');
    good.append(h('p.pay__goodname', h('span.pay__goodmark', { aria: { hidden: 'true' } }, glyph('check')), h('span', votes ? `${moneyText(solution.amount)}. Una forma buena:` : 'Una forma buena:'), h('span.sr-only', ` ${verdict.good.replace(/^Una forma buena: /, '')}`)), h('div.pay__way', wayNode));
    layout();
    if (!quick) [...good.querySelectorAll('.piece-fan')].forEach((node, i) => animate(node, [{ opacity: 0, transform: 'translateY(-24px) scale(.6)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: 350 + i * 110, easing: 'spring', fill: 'backwards' }));
  }

  /* ---------- métodos ---------- */
  el.setQuestion = (q, { animate: anim = o.animateIn !== false, value = null } = {}) => {
    useCss('/css/hands.css').then?.(() => layout());
    purse = [...(q.hands?.purse ?? [])]; total = !!q.hands?.total;
    stopDrag(); put = new Map(); locked = false; revealed = null; ready = true;
    el.classList.remove('is-revealed', 'is-locked'); stage.classList.remove('is-right', 'is-wrong', 'has-votes');
    pileOf.clear(); groupOf.clear(); on.replaceChildren();
    for (const [value, n] of purse) pileOf.set(value, makePile(value, n));
    piles.replaceChildren(...pileOf.values());
    tray.hidden = !!o.readOnly; wallet.hidden = false; after.hidden = true; votesBox.hidden = true; sumMark.replaceChildren(); good.replaceChildren();
    shell.actions.hidden = !!o.readOnly; shell.sent(false); shell.hint.hidden = true;      // la ayuda está en la bandeja vacía
    if (o.readOnly) { piles.setAttribute('role', 'img'); piles.setAttribute('aria-label', `En el monedero: ${purse.map(([one, n]) => pieceName(one, n)).join(', ')}.`); }
    if (value) el.setValue(value); else { paint(); layout(); }
    if (anim && !reducedMotion()) [...pileOf.values()].forEach((node, i) => animate(node, [{ opacity: 0, transform: 'translateY(26px) scale(.7)' }, { opacity: 1, transform: 'none' }], { duration: 400, delay: 60 + i * 45, easing: 'spring', fill: 'backwards' }));
    return el;
  };
  el.value = () => { const pieces = list(); return pieces.length ? pieces : null; };
  el.setValue = (v) => {
    put = new Map();
    for (const [value, n] of countPieces(Array.isArray(v) ? v : [])) { const have = purse.find(([one]) => one === value)?.[1] ?? 0; if (have) put.set(value, Math.min(n, have)); }
    paint(); layout(); return el;
  };
  el.reset = () => { if (revealed) return el; stopDrag(); locked = false; el.classList.remove('is-locked'); shell.sent(false); el.setValue(null); o.onChange?.(null); return el; };
  el.check = () => {
    if (!active()) return el;
    if (!put.size) { nudge([wallet], shell, 'Pon alguna moneda en la bandeja.'); return el; }
    stopDrag(); el.lock(); shell.sent(true); shell.learned();
    play('click'); o.onSelect?.(el.value());
    return el;
  };
  el.lock = () => { stopDrag(); locked = true; el.classList.add('is-locked'); paint(); return el; };
  el.unlock = () => { if (revealed) return el; locked = false; el.classList.remove('is-locked'); shell.sent(false); paint(); return el; };
  /** Corrección: `texts` = la solución (solutionOf); `votes` = el reparto de la clase (handsTally), en la pizarra. */
  el.reveal = ({ correct, chosen, texts = null, votes = null, who = null, animate: anim = true, sound = false } = {}) => {
    const given = chosen === undefined ? el.value() : chosen, solution = texts?.way ? texts : { t: 'pay', amount: sumOf(correct ?? []), way: correct ?? [] }, verdict = verdictOf(handsVerdict(solution, given), who);
    stopDrag(); locked = true; el.classList.add('is-locked', 'is-revealed');
    revealed = { given, solution, verdict, votes: votes?.hands ? votes : null, animate: anim, way: null };
    shell.sent(false); shell.actions.hidden = true; shell.hint.hidden = true;
    if (!o.readOnly) el.setValue(given); else paint();
    paintReveal(revealed); layout();
    if (sound) sfx.play(verdict.right ? 'correct' : given === null ? 'timeUp' : 'wrong');
    shell.say(votes ? '' : verdictText(verdict));
    return el;
  };
  Object.defineProperties(el, { complete: { get: () => put.size > 0 }, checkBtn: { value: shell.checkBtn }, actions: { value: shell.actions }, tray: { value: tray }, purse: { value: wallet } });
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => layout()).observe(stage);
  if (o.question) el.setQuestion(o.question);
  return el;
}
