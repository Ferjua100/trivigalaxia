// TriviGalaxia — UNIR PAREJAS: dos columnas de tarjetas y líneas de color entre ellas (docs/FORMATOS.md §6).
//
//   import { MatchBoard } from '/js/ui/index.js';
//   const board = MatchBoard({ question: q, onSelect: (respuesta) => enviar(respuesta) });   // q.left, q.right
//
// Se toca una tarjeta y después su pareja, en cualquier columna primero. Tocar una ya unida la suelta y la deja elegida.
// Cada pareja lleva el color y el NÚMERO de su tarjeta izquierda. Teclas: 1-4 la izquierda, A-D la derecha, flechas para moverse,
// Intro comprueba. Métodos comunes a las tres piezas, en formats.js.

import { h, s, animate, reducedMotion } from '../core/dom.js';
import { sfx } from '../audio/sfx.js';
import { particles } from '../fx/particles.js';
import { CARD_LETTERS, FormatCard, Tally, boardShell, cardsOf, celebrate, dropIn, markLong, nudge, okMark, orNull, tellNames } from './formats-base.js';
import { listenKeys } from './trivia.js';

export function MatchBoard(o = {}) {
  let cards = { l: [], r: [] }, texts = { l: [], r: [] };
  let pairs = [];                 // para cada tarjeta izquierda, su pareja en la derecha o null
  let picked = null;              // { side, i } tarjeta elegida
  let locked = false, revealed = false, solution = null, given = null;

  const lines = s('svg', { class: 'fmt-lines', 'aria-hidden': 'true', focusable: 'false' });
  const ghost = s('path', { class: 'fmt-line fmt-line--ghost' });
  const cols = { l: h('div.fmt-col', { role: 'group', aria: { label: 'Columna izquierda' } }), r: h('div.fmt-col', { role: 'group', aria: { label: 'Columna derecha' } }) };
  const body = h('div.fmt-match', lines, cols.l, cols.r);
  const shell = boardShell(o, { t: 'match', label: 'Une las parejas', body, hint: 'Toca una tarjeta y después su pareja.', reset: () => { sfx.play('whoosh'); el.reset(); shell.say('Has soltado todas las parejas.'); }, check: () => el.check(), pictures: () => [texts.l, texts.r] });
  const { el } = shell;

  const free = () => pairs.filter((v) => v === null).length;
  const leftOf = (r) => pairs.indexOf(r);
  const active = () => !o.readOnly && !locked && !revealed;

  /* ---------- líneas ---------- */
  // Se miden con offset*: ni la tarjeta levantada ni las animaciones las tuercen.
  function ends(l, r) {
    const a = cards.l[l], b = cards.r[r];
    return [a.offsetLeft + a.offsetWidth, a.offsetTop + a.offsetHeight / 2, b.offsetLeft, b.offsetTop + b.offsetHeight / 2];
  }
  const pathOf = ([x1, y1, x2, y2]) => `M${x1} ${y1}L${x2} ${y2}`;
  function addLine(l, r, { state = null, animated = false, delay = 0 } = {}) {
    const d = pathOf(ends(l, r));
    const g = s('g', { class: ['fmt-link', state ? `is-${state}` : null], dataset: { l, r, pair: l } }, s('path', { class: 'fmt-line fmt-line--under', d }), s('path', { class: 'fmt-line', d }));
    lines.append(g);
    if (!animated || reducedMotion()) return g;
    if (state === 'missed') animate(g, [{ opacity: 0 }, { opacity: 1 }], { duration: 320, delay, fill: 'backwards' });
    else for (const p of g.children) {
      p.setAttribute('pathLength', 1);
      animate(p, [{ strokeDasharray: '0 1' }, { strokeDasharray: '1 0' }], { duration: 300, delay, easing: 'out', fill: 'backwards' });
    }
    return g;
  }
  function placeLines() {
    if (!cards.l.length || !body.offsetWidth) return;
    for (const g of lines.querySelectorAll('.fmt-link')) { const d = pathOf(ends(+g.dataset.l, +g.dataset.r)); for (const p of g.children) p.setAttribute('d', d); }
  }
  new ResizeObserver(placeLines).observe(body);
  const lineOf = (l) => lines.querySelector(`.fmt-link[data-l="${l}"]`);

  // con ratón, la línea acompaña al puntero mientras se busca la pareja
  body.addEventListener('pointermove', (ev) => {
    if (!picked || ev.pointerType !== 'mouse' || !active()) return;
    const c = cards[picked.side][picked.i], box = body.getBoundingClientRect();
    const x = c.offsetLeft + (picked.side === 'l' ? c.offsetWidth : 0), y = c.offsetTop + c.offsetHeight / 2;
    ghost.setAttribute('d', `M${x} ${y}L${ev.clientX - box.left} ${ev.clientY - box.top}`);
    if (!ghost.parentNode) lines.prepend(ghost);
  });
  body.addEventListener('pointerleave', () => ghost.remove());

  /* ---------- pintado ---------- */
  const nameOf = (side, i) => texts[side][i].text;
  function paint() {
    for (const side of ['l', 'r']) cards[side].forEach((c, i) => {
      const l = side === 'l' ? i : leftOf(i);
      const linked = l >= 0 && pairs[l] !== null;
      const on = picked?.side === side && picked.i === i;
      if (linked) c.dataset.pair = l; else delete c.dataset.pair;
      c.classList.toggle('is-linked', linked);
      c.classList.toggle('is-picked', on);
      c.classList.toggle('is-target', !!picked && picked.side !== side && !linked);
      c.querySelector('.fmt-card__pin').textContent = linked ? String(l + 1) : '';
      if (o.readOnly) return;
      c.setAttribute('aria-pressed', String(on));
      const mate = linked ? `. Unida con ${side === 'l' ? nameOf('r', pairs[i]) : nameOf('l', l)}` : '';
      c.setAttribute('aria-label', `${side === 'l' ? i + 1 : CARD_LETTERS[i]}: ${nameOf(side, i)}${mate}`);
    });
    shell.paintActions({ complete: el.complete, started: pairs.some((v) => v !== null) || !!picked });
  }

  /* ---------- jugar ---------- */
  function release(l) {
    if (pairs[l] === null) return;
    pairs[l] = null;
    lineOf(l)?.remove();
  }
  function changed() { paint(); o.onChange?.(el.value()); }
  function tap(side, i) {
    if (!active()) return;
    ghost.remove();
    if (picked?.side === side && picked.i === i) { picked = null; sfx.play('key'); paint(); return; }
    const l = side === 'l' ? i : leftOf(i);
    const linked = l >= 0 && pairs[l] !== null;
    if (picked && picked.side !== side) {
      const a = side === 'l' ? i : picked.i, b = side === 'l' ? picked.i : i;
      if (linked) release(l);
      picked = null;
      join(a, b);
      return;
    }
    picked = { side, i };
    if (linked) { release(l); sfx.play('pop'); shell.say(`${nameOf(side, i)}: pareja suelta.`); changed(); }
    else { sfx.play('select'); shell.say(`${nameOf(side, i)}, elegida. Ahora, su pareja.`); paint(); }
  }
  function join(l, r) {
    pairs[l] = r;
    if (o.sound !== false) sfx.play('pop');
    addLine(l, r, { animated: true });
    const left = free();
    shell.say(`${nameOf('l', l)} unida con ${nameOf('r', r)}.${left ? '' : ' Ya están todas: pulsa Comprobar.'}`);
    changed();
    if (reducedMotion()) return;
    for (const c of [cards.l[l], cards.r[r]]) {
      const pin = c.querySelector('.fmt-card__pin');
      animate(pin, [{ transform: 'scale(.3)' }, { transform: 'none' }], { duration: 420, easing: 'spring', fill: 'none' });
      particles.sparks(pin, { color: getComputedStyle(c).getPropertyValue('--pc').trim() || '#fff', count: 6, power: .6 });
    }
  }

  /* ---------- métodos ---------- */
  el.setQuestion = (q, { animate: anim = o.animateIn !== false, value = null } = {}) => {
    texts = { l: cardsOf(q.left ?? q.l), r: cardsOf(q.right ?? q.r) };
    picked = null; locked = false; revealed = false; solution = null; given = null;
    pairs = texts.l.map(() => null);
    el.classList.remove('is-revealed', 'is-locked');
    lines.replaceChildren();
    for (const side of ['l', 'r']) {
      cards[side] = texts[side].map((card, i) => FormatCard({
        card, readOnly: o.readOnly, class: `fmt-card--${side}`, tag: side === 'l' ? String(i + 1) : CARD_LETTERS[i],
        pin: h('span.fmt-card__pin', { aria: { hidden: 'true' } }), onTap: () => tap(side, i),
      }));
      cols[side].replaceChildren(...cards[side]);
    }
    body.style.setProperty('--n', texts.l.length);
    markLong(el, [...texts.l, ...texts.r]);
    shell.actions.hidden = !!o.readOnly; shell.sent(false); shell.paintHint(); shell.closeZoom(); shell.paintZoom();
    if (value) el.setValue(value); else paint();
    if (anim) dropIn(cards.l.flatMap((c, i) => [c, cards.r[i]].filter(Boolean)), 32);
    return el;
  };
  el.value = () => orNull(pairs);
  el.setValue = (v) => {
    lines.replaceChildren(); picked = null;
    pairs = texts.l.map((_, i) => (Number.isInteger(v?.[i]) && v[i] < texts.r.length && v.indexOf(v[i]) === i ? v[i] : null));
    if (body.isConnected) pairs.forEach((r, l) => { if (r !== null) addLine(l, r); });
    else requestAnimationFrame(() => { if (!revealed) pairs.forEach((r, l) => { if (r !== null && !lineOf(l)) addLine(l, r); }); });
    paint();
    return el;
  };
  el.reset = () => { if (revealed) return el; locked = false; el.classList.remove('is-locked'); shell.sent(false); el.setValue(null); o.onChange?.(null); return el; };
  el.check = () => {
    if (!active()) return el;
    if (!el.complete) { nudge(cards.l.concat(cards.r).filter((c) => !c.classList.contains('is-linked')), shell, `Te ${free() === 1 ? 'falta una pareja' : `faltan ${free()} parejas`}.`); return el; }
    el.lock(); shell.sent(true); shell.learned();
    if (o.sound !== false) sfx.play('click');
    o.onSelect?.(el.value());
    return el;
  };
  el.lock = () => { locked = true; picked = null; ghost.remove(); el.classList.add('is-locked'); if (!o.readOnly) for (const c of [...cards.l, ...cards.r]) c.disabled = true; if (!revealed) paint(); return el; };
  el.unlock = () => { if (revealed) return el; locked = false; el.classList.remove('is-locked'); shell.sent(false); if (!o.readOnly) for (const c of [...cards.l, ...cards.r]) c.disabled = false; paint(); return el; };
  /** Corrección: las parejas buenas en verde; las falladas, con ✗ y la línea buena a trazos. */
  el.reveal = ({ correct, chosen, texts: names = null, tallies = null, total = null, animate: anim = true, sound = false } = {}) => {
    solution = correct; given = chosen === undefined ? el.value() : chosen;
    el.lock(); revealed = true; shell.closeZoom();
    shell.sent(false); shell.actions.hidden = true; shell.hint.hidden = true;
    if (names) { tellNames(cards.l, texts.l, names.left); tellNames(cards.r, texts.r, names.right); markLong(el, [...texts.l, ...texts.r]); }
    const plain = !!o.readOnly || given === null && !!tallies;          // la pizarra no juzga a nadie: enseña la solución
    lines.replaceChildren();
    el.classList.add('is-revealed');
    const good = [];
    cards.l.forEach((c, l) => {
      const r = correct[l], mate = cards.r[r], ok = plain || given?.[l] === r;
      if (ok) good.push(c);
      for (const x of [c, mate]) {
        x.classList.remove('is-linked', 'is-target', 'is-picked');
        x.classList.add(plain ? 'is-shown' : ok ? 'is-ok' : x === c ? 'is-bad' : 'is-was');
        x.dataset.pair = l; x.style.setProperty('--k', l);
        x.querySelector('.fmt-card__pin').replaceChildren(plain ? String(l + 1) : x === c || ok ? okMark(ok) : '');
      }
      addLine(l, r, { state: plain ? null : ok ? 'ok' : 'missed', animated: anim, delay: l * 130 });
      if (tallies) c.append(Tally(tallies[l] ?? 0, total));
      c.setAttribute('aria-label', `${nameOf('l', l)} va con ${nameOf('r', r)}${plain ? '' : ok ? ': bien' : ': fallada'}`);
      mate.setAttribute('aria-label', `${nameOf('r', r)}, pareja de ${nameOf('l', l)}`);
    });
    requestAnimationFrame(placeLines);
    const all = !plain && good.length === cards.l.length;
    if (all && anim) celebrate(cards.l.map((c, l) => cards.r[correct[l]]));
    if (sound) sfx.play(all ? 'correct' : given === null ? 'timeUp' : 'wrong');
    return el;
  };
  Object.defineProperties(el, {
    complete: { get: () => pairs.length > 0 && free() === 0 },
    checkBtn: { value: shell.checkBtn }, actions: { value: shell.actions }, cards: { get: () => cards }, solution: { get: () => solution },
  });

  /* ---------- teclado ---------- */
  if (!o.readOnly) {
    if (o.keys !== false) listenKeys(el, (key) => {
      if (!active()) return false;
      if (key === 'Enter') { if (!el.complete || document.activeElement?.closest?.('button, a')) return false; el.check(); return true; }
      if (key.length !== 1) return false;
      const l = '1234'.indexOf(key), r = 'abcd'.indexOf(key);
      const [side, i] = l >= 0 ? ['l', l] : ['r', r];
      if (i < 0 || !cards[side][i]) return false;
      tap(side, i);
      return true;
    });
    body.addEventListener('keydown', (e) => {
      const side = cards.l.includes(e.target) ? 'l' : cards.r.includes(e.target) ? 'r' : null;
      if (!side) return;
      const i = cards[side].indexOf(e.target), n = cards[side].length;
      const to = { ArrowDown: () => cards[side][(i + 1) % n], ArrowUp: () => cards[side][(i - 1 + n) % n], ArrowRight: () => cards.r[i], ArrowLeft: () => cards.l[i] }[e.key]?.();
      if (to) { e.preventDefault(); to.focus(); }
    });
  }
  if (o.question) el.setQuestion(o.question);
  return el;
}
