// TriviGalaxia — ESCRIBIR un número o una palabra, sin opciones (docs/FORMATOS.md §6).
//
//   import { WriteBox } from '/js/ui/index.js';
//   const box = WriteBox({ question: q, onSelect: (texto) => enviar(texto) });     // q.kind, q.unit, q.maxLength
//
// En número hay teclado propio en pantalla (cifras, coma, menos y borrar) y no se abre el del móvil; el físico funciona igual.
// En palabra, sin autocorrección ni mayúscula automática; con el teclado del móvil abierto la pantalla se recoge
// (clase «is-keyboard» en .gplay) para que se vean la pregunta, el campo y «Comprobar». Intro comprueba.

import { h, animate, reducedMotion } from '../core/dom.js';
import { sfx } from '../audio/sfx.js';
import { glyph } from './glyphs.js';
import { boardShell, celebrate, nudge, okMark } from './formats-base.js';
import { listenKeys } from './trivia.js';

const coarse = () => window.matchMedia('(pointer: coarse)').matches;
const KEYPAD = ['1', '2', '3', 'back', '4', '5', '6', '-', '7', '8', '9', ',', '0'];
const KEY_NAMES = { back: 'Borrar', '-': 'Signo menos', ',': 'Coma' };

/** La respuesta buena con las letras que cambian subrayadas, para «¡Casi!». */
function spotDiff(right, given) {
  const a = [...right], b = [...String(given ?? '').trim()];
  const same = (x, y) => x !== undefined && y !== undefined && x.localeCompare(y, 'es', { sensitivity: 'base' }) === 0;
  let i = 0; while (i < a.length && same(a[i], b[i])) i += 1;
  let j = 0; while (j < a.length - i && j < b.length - i && same(a[a.length - 1 - j], b[b.length - 1 - j])) j += 1;
  const mid = a.slice(i, a.length - j).join('');
  return mid ? [a.slice(0, i).join(''), h('mark', mid), a.slice(a.length - j).join('')] : [right];
}

export function WriteBox(o = {}) {
  let q = { kind: 'text', unit: null, maxLength: 30 };
  let locked = false, revealed = false;

  const input = h('input.fmt-field__input', { type: 'text', autocomplete: 'off', autocorrect: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'done', attrs: { 'data-lpignore': 'true', 'data-1p-ignore': 'true' } });
  const unit = h('span.fmt-field__unit', { aria: { hidden: 'true' } });
  const mark = h('span.fmt-field__mark', { aria: { hidden: 'true' } });
  const field = h('label.fmt-field', input, unit, mark);
  const good = h('p.fmt-write__good');
  const wait = h('p.fmt-write__wait', glyph('speak'), h('span', 'Se escribe en cada pantalla'));
  const pad = h('div.fmt-pad', { role: 'group', aria: { label: 'Teclado de números' } }, KEYPAD.map((k) => {
    const b = h('button', { type: 'button', dataset: { tecla: k }, class: ['fmt-key', k === '0' ? 'fmt-key--zero' : null, k in KEY_NAMES ? 'fmt-key--fn' : null], aria: { label: KEY_NAMES[k] ?? k }, 'on:click': () => press(k) },
      k === 'back' ? glyph('backspace') : k === '-' ? '−' : k);
    b.addEventListener('pointerdown', (e) => { if (document.activeElement === input) e.preventDefault(); });    // el campo no pierde el cursor
    return b;
  }));
  const body = h('div.fmt-write', h('div.fmt-write__main', o.readOnly ? wait : null, field, good), pad);
  const shell = boardShell(o, { t: 'write', label: 'Escribe la respuesta', body, hint: '', reset: null, check: () => el.check() });
  const { el } = shell;
  const active = () => !o.readOnly && !locked && !revealed;
  const isNumber = () => q.kind === 'number';

  function paint() {
    el.classList.toggle('has-text', input.value.trim() !== '');
    // el tamaño de la letra baja si lo escrito es largo, para que se vea entero
    field.style.setProperty('--len', Math.max(isNumber() ? 3 : 8, [...input.value].length));
    shell.paintActions({ complete: el.complete, started: el.complete });
  }
  const changed = () => { paint(); o.onChange?.(el.value()); };
  function set(text) { input.value = text.slice(0, input.maxLength > 0 ? input.maxLength : 40); changed(); }

  /** Una tecla del teclado en pantalla (o del físico, si el campo no tiene el foco). */
  function press(k) {
    if (!active()) return;
    sfx.play('key');
    const v = input.value;
    if (k === 'back') set(v.slice(0, -1));
    else if (k === '-') set(v.startsWith('−') ? v.slice(1) : `−${v}`);
    else if (k === ',') { if (!v.includes(',')) set(/\d$/.test(v) ? `${v},` : `${v}0,`); }
    else set(v + k);
  }
  input.addEventListener('beforeinput', (e) => {
    // en número solo entran cifras y signos: una letra suelta no cuenta como respuesta
    if (isNumber() && e.data && /[^\d.,+\-−\s]/.test(e.data)) { e.preventDefault(); }
  });
  input.addEventListener('input', () => { if (isNumber() && input.value.includes('-')) { const at = input.selectionStart; input.value = input.value.replaceAll('-', '−'); input.setSelectionRange(at, at); } sfx.play('key'); changed(); });
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing) return;
    e.preventDefault(); e.stopPropagation();
    if (!e.repeat) el.check();
  });

  /* ---------- teclado del móvil abierto ---------- */
  const vv = window.visualViewport;
  let tallest = 0;
  function onViewport() {
    const layout = el.closest('.gplay') ?? el;
    if (document.activeElement !== input) { layout.classList.remove('is-keyboard'); tallest = 0; return; }
    const height = vv?.height ?? window.innerHeight;
    tallest = Math.max(tallest, height, window.innerHeight);
    const open = coarse() && height < tallest - 120;
    layout.classList.toggle('is-keyboard', open);
    if (open) requestAnimationFrame(() => window.scrollTo(0, 0));
  }
  input.addEventListener('focus', () => { tallest = Math.max(vv?.height ?? 0, window.innerHeight); vv?.addEventListener('resize', onViewport); window.addEventListener('resize', onViewport); });
  input.addEventListener('blur', () => { vv?.removeEventListener('resize', onViewport); window.removeEventListener('resize', onViewport); onViewport(); });

  function focusField() {
    // con dedo no se abre el teclado solo: primero se lee la pregunta
    if (o.readOnly || o.autofocus === false || coarse() || !el.isConnected || el.closest('[inert], [hidden]')) return;
    input.focus({ preventScroll: true });
  }

  /* ---------- métodos ---------- */
  el.setQuestion = (next, { animate: anim = o.animateIn !== false, value = null } = {}) => {
    q = next;
    locked = false; revealed = false;
    el.classList.remove('is-revealed', 'is-locked', 'is-ok', 'is-bad');
    el.classList.toggle('is-number', isNumber());
    input.readOnly = false; input.maxLength = q.maxLength ?? (isNumber() ? 12 : 30);
    input.setAttribute('inputmode', isNumber() ? 'none' : 'text');
    input.placeholder = isNumber() ? '?' : o.readOnly ? '' : 'Escribe aquí';
    input.setAttribute('aria-label', `Tu respuesta${q.q ? ` a: ${q.q}` : ''}${q.unit ? ` (en ${q.unit})` : ''}`);
    input.value = o.readOnly ? '' : value ?? '';
    input.tabIndex = o.readOnly ? -1 : 0;
    unit.textContent = q.unit ?? ''; unit.hidden = !q.unit;
    mark.replaceChildren(); good.hidden = true; wait.hidden = !o.readOnly; field.hidden = !!o.readOnly;
    pad.hidden = !isNumber() || !!o.readOnly;
    for (const b of pad.children) b.disabled = false;
    shell.hint.lastChild.textContent = isNumber() ? 'Escribe el número y pulsa Comprobar.' : 'Las mayúsculas y las tildes dan igual.';
    shell.actions.hidden = !!o.readOnly; shell.sent(false); shell.paintHint();
    paint();
    if (anim && !reducedMotion()) animate(body, [{ opacity: 0, transform: 'translateY(22px) scale(.95)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 60, easing: 'spring', fill: 'backwards' });
    focusField();
    return el;
  };
  el.value = () => input.value.trim() || null;
  el.setValue = (v) => { input.value = v ?? ''; paint(); return el; };
  el.reset = () => { if (revealed) return el; el.unlock(); set(''); focusField(); return el; };
  el.check = () => {
    if (!active()) return el;
    if (!el.complete) { nudge([field], shell, 'Escribe tu respuesta.'); focusField(); return el; }
    el.lock(); shell.sent(true); shell.learned();
    if (o.sound !== false) sfx.play('click');
    o.onSelect?.(el.value());
    return el;
  };
  el.lock = () => { locked = true; el.classList.add('is-locked'); input.readOnly = true; if (document.activeElement === input) input.blur(); for (const b of pad.children) b.disabled = true; return el; };
  el.unlock = () => { if (revealed) return el; locked = false; el.classList.remove('is-locked'); shell.sent(false); input.readOnly = !!o.readOnly; for (const b of pad.children) b.disabled = false; focusField(); return el; };
  /** Corrección: lo escrito con ✓ o ✗ y, si no era, la respuesta buena. `ok` manda (hay varias formas buenas de escribirla). */
  el.reveal = ({ correct, chosen, ok = null, near = false, animate: anim = true, sound = false } = {}) => {
    const given = chosen === undefined ? el.value() : chosen;
    const right = ok ?? given === correct;
    el.lock(); revealed = true;
    shell.sent(false); shell.actions.hidden = true; shell.hint.hidden = true;
    pad.hidden = true; wait.hidden = true;
    input.value = given ?? '';
    field.hidden = given === null;
    field.style.setProperty('--len', Math.max(isNumber() ? 3 : 8, [...input.value].length));
    el.classList.add('is-revealed', right ? 'is-ok' : 'is-bad');
    mark.replaceChildren(okMark(right));
    if (!right) {
      good.replaceChildren(h('span.fmt-write__tag', 'La respuesta es'), h('b', near ? spotDiff(String(correct), given) : String(correct), q.unit ? h('i', ` ${q.unit}`) : null));
      good.hidden = false;
      if (anim) animate(good, [{ opacity: 0, transform: 'translateY(14px) scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 160, easing: 'spring', fill: 'backwards' });
    } else if (anim) celebrate([field]);
    if (sound) sfx.play(right ? 'correct' : given === null ? 'timeUp' : 'wrong');
    return el;
  };
  el.focusField = focusField;
  Object.defineProperties(el, {
    complete: { get: () => input.value.trim() !== '' && (!isNumber() || /\d/.test(input.value)) },
    checkBtn: { value: shell.checkBtn }, actions: { value: shell.actions }, input: { value: input },
  });

  // con el foco en otro sitio, las teclas también escriben (el campo se encarga cuando lo tiene)
  if (!o.readOnly && o.keys !== false) listenKeys(el, (key) => {
    if (!active()) return false;
    if (key === 'Enter') { if (document.activeElement?.closest?.('button, a')) return false; el.check(); return true; }
    if (!isNumber()) { if (key.length === 1 && /\p{L}/u.test(key)) input.focus({ preventScroll: true }); return false; }
    if (key === 'Backspace') { press('back'); return true; }
    if (/^[\d,-]$/.test(key)) { press(key); return true; }
    if (key === '.') { press(','); return true; }
    return false;
  });
  if (o.question) el.setQuestion(o.question);
  return el;
}
