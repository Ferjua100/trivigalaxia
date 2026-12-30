// TriviGalaxia — ORDENAR: se tocan las tarjetas en su orden y reciben 1, 2, 3… (docs/FORMATOS.md §6).
//
//   import { OrderBoard } from '/js/ui/index.js';
//   const board = OrderBoard({ question: q, onSelect: (respuesta) => enviar(respuesta) });   // q.items, q.ends
//
// Tocar una numerada le quita el número y renumera las demás. Al corregir, las tarjetas se recolocan en su orden.
// Teclas: A-E tocan cada tarjeta, flechas para moverse, Intro comprueba. Métodos comunes a las tres piezas, en formats.js.

import { h, animate, reducedMotion, fmtOrdinal } from '../core/dom.js';
import { sfx } from '../audio/sfx.js';
import { glide } from './picture.js';
import { CARD_LETTERS, FormatCard, Tally, boardShell, cardsOf, celebrate, dropIn, markLong, nudge, okMark, tellNames } from './formats-base.js';
import { listenKeys } from './trivia.js';

export function OrderBoard(o = {}) {
  let cards = [], items = [], placed = [];         // placed[puesto] = tarjeta
  let locked = false, revealed = false;

  const list = h('div.fmt-order');
  const scale = h('p.fmt-ends');
  const body = h('div.fmt-orderbox', scale, list);
  const shell = boardShell(o, { t: 'order', label: 'Pon las tarjetas en orden', body, hint: 'Tócalas en su orden: la primera será la 1.', reset: () => { sfx.play('whoosh'); el.reset(); shell.say('Empiezas otra vez.'); }, check: () => el.check(), pictures: () => [items] });
  const { el } = shell;
  const active = () => !o.readOnly && !locked && !revealed;
  const rankOf = (i) => placed.indexOf(i);

  function paint() {
    cards.forEach((c, i) => {
      const k = rankOf(i), on = k >= 0;
      if (on) c.dataset.pair = k; else delete c.dataset.pair;
      c.classList.toggle('is-linked', on);
      c.querySelector('.fmt-card__rank').textContent = on ? String(k + 1) : '';
      if (o.readOnly) return;
      c.setAttribute('aria-pressed', String(on));
      c.setAttribute('aria-label', `${CARD_LETTERS[i]}: ${items[i].text}${on ? `. Número ${k + 1}` : ''}`);
    });
    shell.paintActions({ complete: el.complete, started: placed.length > 0 });
  }
  function tap(i) {
    if (!active()) return;
    const k = rankOf(i);
    if (k >= 0) {
      placed.splice(k, 1);
      sfx.play('key'); shell.say(`${items[i].text}, sin número.`);
    } else {
      placed.push(i);
      if (o.sound !== false) sfx.play('pop');
      shell.say(`${items[i].text}, número ${placed.length}.${el.complete ? ' Ya están todas: pulsa Comprobar.' : ''}`);
    }
    paint(); o.onChange?.(el.value());
    if (k < 0 && !reducedMotion()) animate(cards[i].querySelector('.fmt-card__rank'), [{ transform: 'scale(.2) rotate(-40deg)' }, { transform: 'none' }], { duration: 420, easing: 'spring', fill: 'none' });
  }

  /* ---------- métodos ---------- */
  el.setQuestion = (q, { animate: anim = o.animateIn !== false, value = null } = {}) => {
    items = cardsOf(q.items ?? q.o);
    placed = []; locked = false; revealed = false;
    el.classList.remove('is-revealed', 'is-locked');
    cards = items.map((card, i) => {
      const c = FormatCard({ card, readOnly: o.readOnly, tag: CARD_LETTERS[i], class: 'fmt-card--o', onTap: () => tap(i) });
      c.prepend(h('span.fmt-card__rank', { aria: { hidden: 'true' } }));
      return c;
    });
    list.replaceChildren(...cards);
    body.style.setProperty('--n', items.length);
    el.classList.toggle('has-pics', items.some((c) => c.image));
    markLong(el, items);
    scale.hidden = !q.ends;
    // las tarjetas están revueltas: los rótulos dicen qué número es cada extremo, no dónde está
    if (q.ends) scale.replaceChildren(h('b', { dataset: { pair: 0 } }, '1'), h('span', q.ends[0]), h('i', { aria: { hidden: 'true' } }), h('b', { dataset: { pair: items.length - 1 } }, String(items.length)), h('span', q.ends[1]));
    shell.actions.hidden = !!o.readOnly; shell.sent(false); shell.paintHint(); shell.closeZoom(); shell.paintZoom();
    if (value) el.setValue(value); else paint();
    if (anim) dropIn(cards, 60);
    return el;
  };
  el.value = () => (placed.length ? items.map((_, k) => placed[k] ?? null) : null);
  el.setValue = (v) => {
    placed = [...new Set((v ?? []).filter((i) => Number.isInteger(i) && i >= 0 && i < items.length))];
    paint();
    return el;
  };
  el.reset = () => { if (revealed) return el; locked = false; el.classList.remove('is-locked'); shell.sent(false); el.setValue(null); o.onChange?.(null); return el; };
  el.check = () => {
    if (!active()) return el;
    const left = items.length - placed.length;
    if (left) { nudge(cards.filter((_, i) => rankOf(i) < 0), shell, `Te ${left === 1 ? 'falta una tarjeta' : `faltan ${left} tarjetas`}.`); return el; }
    el.lock(); shell.sent(true); shell.learned();
    if (o.sound !== false) sfx.play('click');
    o.onSelect?.(el.value());
    return el;
  };
  el.lock = () => { locked = true; el.classList.add('is-locked'); if (!o.readOnly) for (const c of cards) c.disabled = true; return el; };
  el.unlock = () => { if (revealed) return el; locked = false; el.classList.remove('is-locked'); shell.sent(false); if (!o.readOnly) for (const c of cards) c.disabled = false; paint(); return el; };
  /** Corrección: cada tarjeta va a su sitio, con ✓ o ✗ y, si estaba en otro, cuál le pusiste. */
  el.reveal = ({ correct, chosen, texts = null, tallies = null, total = null, who = null, animate: anim = true, sound = false } = {}) => {
    const given = chosen === undefined ? el.value() : chosen;
    el.lock(); revealed = true; shell.closeZoom();
    shell.sent(false); shell.actions.hidden = true; shell.hint.hidden = true;
    if (texts) { tellNames(cards, items, texts); markLong(el, items); }
    const plain = !!o.readOnly || given === null && !!tallies;
    const sorted = correct.map((i) => cards[i]);
    const good = [];
    const change = () => {
      el.classList.add('is-revealed');
      sorted.forEach((c, k) => {
        const mine = given ? given.indexOf(correct[k]) : -1, ok = plain || mine === k;
        if (ok) good.push(c);
        c.classList.remove('is-linked');
        c.classList.add(plain ? 'is-shown' : ok ? 'is-ok' : 'is-bad');
        c.dataset.pair = k; c.style.setProperty('--k', k);
        c.querySelector('.fmt-card__rank').textContent = String(k + 1);
        if (!plain) c.append(h('span.fmt-card__mark', { aria: { hidden: 'true' } }, okMark(ok)), !ok && mine >= 0 ? h('span.fmt-card__mine', `${who ? 'Puso' : 'Tú'}: ${fmtOrdinal(mine + 1)}`) : '');
        if (tallies) c.append(Tally(tallies[k] ?? 0, total));
        c.setAttribute('aria-label', `${fmtOrdinal(k + 1)}: ${items[correct[k]].text}${plain ? '' : ok ? ': bien' : mine >= 0 ? `: ${who ? 'lo puso' : 'la pusiste'} en el ${fmtOrdinal(mine + 1)}` : ': sin poner'}`);
      });
      list.replaceChildren(...sorted);
    };
    if (anim && body.isConnected) glide(cards, change); else change();
    const all = !plain && good.length === cards.length;
    if (all && anim) celebrate(sorted);
    if (sound) sfx.play(all ? 'correct' : given === null ? 'timeUp' : 'wrong');
    return el;
  };
  Object.defineProperties(el, {
    complete: { get: () => items.length > 0 && placed.length === items.length },
    checkBtn: { value: shell.checkBtn }, actions: { value: shell.actions }, cards: { get: () => cards },
  });

  /* ---------- teclado ---------- */
  if (!o.readOnly) {
    if (o.keys !== false) listenKeys(el, (key) => {
      if (!active()) return false;
      if (key === 'Enter') { if (!el.complete || document.activeElement?.closest?.('button, a')) return false; el.check(); return true; }
      const i = key.length === 1 ? 'abcde'.indexOf(key) : -1;
      if (i < 0 || !cards[i]) return false;
      tap(i);
      return true;
    });
    list.addEventListener('keydown', (e) => {
      const i = cards.indexOf(e.target), n = cards.length;
      if (i < 0) return;
      const to = ['ArrowDown', 'ArrowRight'].includes(e.key) ? cards[(i + 1) % n] : ['ArrowUp', 'ArrowLeft'].includes(e.key) ? cards[(i - 1 + n) % n] : null;
      if (to) { e.preventDefault(); to.focus(); }
    });
  }
  if (o.question) el.setQuestion(o.question);
  return el;
}
