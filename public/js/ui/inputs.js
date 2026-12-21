// TriviGalaxia — controles de entrada: selector segmentado, interruptor, deslizador, campo de texto,
// código de sala (casillas), teclado de PIN y stepper.
//
//   import { Segmented, Switch, Slider, TextField, CodeInput, PinPad, Stepper, SettingRow } from '/js/ui/index.js';
//   Segmented({ options: [{ value: 1, label: 'Fácil', icon: '🌱', sub: '1.º y 2.º' }, ...], value: 'auto', onChange: (v) => ..., label: 'Dificultad' })
//   Switch({ checked: true, label: 'Música', sub: 'Suena de fondo', onChange: (on) => ... })
//   Slider({ value: 0.5, min: 0, max: 1, step: 0.05, label: 'Volumen', icon: 'sound', onInput: (v) => ..., format: (v) => `${Math.round(v*100)} %` })
//   const f = TextField({ label: 'Tu apodo', placeholder: 'AstroLuna', maxLength: 16, icon: '🧑‍🚀', onInput: (v) => ..., onEnter });
//   f.value; f.setError('Ese apodo ya existe'); f.setOk('¡Libre!'); f.setHint('Entre 3 y 16 letras'); f.input (el <input>)
//   const code = CodeInput({ length: 5, onComplete: (codigo) => unirse(codigo) });   code.setError('No existe esa sala'); code.clear();
//   const pin = PinPad({ length: 4, label: 'PIN de adultos', onComplete: (pin) => ... });   pin.setError('PIN incorrecto');
//   Stepper({ value: 10, min: 5, max: 20, step: 5, onChange, label: 'Preguntas' })

import { h, uid, animate, clamp } from '../core/dom.js';
import { sfx } from '../audio/sfx.js';
import { ROOM } from '/shared/constants.js';
import { glyph, iconNode } from './glyphs.js';
import { Button } from './button.js';
import { moveThumb } from './tabs.js';

/**
 * Selector segmentado (grupo de radio). Flechas ←/→ para moverse.
 * o: { options: [{ value, label, icon, sub, disabled }], value, onChange(value), label (accesible), size: 'sm'|'md'|'lg', fill }
 * Métodos: setValue(v), value
 */
export function Segmented(o = {}) {
  const opts = o.options ?? [];
  let value = o.value ?? opts[0]?.value;
  const thumb = h('span.segmented__thumb', { aria: { hidden: 'true' } });
  const btns = opts.map((op) => h('button.segmented__opt', {
    type: 'button', role: 'radio', disabled: !!op.disabled, tabindex: '-1', aria: { checked: 'false', label: op.sub ? `${op.label}, ${op.sub}` : undefined },
    'on:click': () => { if (op.value !== value) { sfx.play('select'); set(op.value, true); } },
  }, op.icon ? h('span.segmented__icon', iconNode(op.icon)) : null, h('span', op.label), op.sub ? h('span.segmented__sub', op.sub) : null));
  const el = h('div', { class: ['segmented', o.size && o.size !== 'md' ? `segmented--${o.size}` : null, { 'segmented--fill': o.fill }, o.class], role: 'radiogroup', aria: { label: o.label } }, thumb, btns);
  function set(v, user) {
    value = v;
    opts.forEach((op, i) => { const on = op.value === v; btns[i].setAttribute('aria-checked', String(on)); btns[i].tabIndex = on ? 0 : -1; });
    moveThumb(thumb, el, btns[opts.findIndex((op) => op.value === v)], !user);
    if (user) o.onChange?.(v);
  }
  el.addEventListener('keydown', (e) => {
    const enabled = opts.map((op, i) => i).filter((i) => !opts[i].disabled);
    const cur = enabled.indexOf(opts.findIndex((op) => op.value === value));
    let n = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (cur + 1) % enabled.length;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (cur - 1 + enabled.length) % enabled.length;
    if (n === null) return;
    e.preventDefault(); sfx.play('select'); set(opts[enabled[n]].value, true); btns[enabled[n]].focus();
  });
  new ResizeObserver(() => moveThumb(thumb, el, btns[opts.findIndex((op) => op.value === value)], true)).observe(el);
  el.setValue = (v) => { set(v, false); return el; };
  Object.defineProperty(el, 'value', { get: () => value });
  set(value, false);
  return el;
}

/**
 * Interruptor (role="switch"). o: { checked, onChange(bool), label, sub, disabled, ariaLabel, sound=true }
 * Métodos: setChecked(bool), checked
 */
export function Switch(o = {}) {
  let checked = !!o.checked;
  const el = h('button.switch', { type: 'button', role: 'switch', class: o.class, aria: { checked: String(checked), label: o.ariaLabel, disabled: o.disabled ? 'true' : undefined } },
    h('span.switch__track', h('span.switch__knob', glyph('check'))),
    (o.label || o.sub) ? h('span.switch__text', o.label ? h('span.switch__label', o.label) : null, o.sub ? h('span.switch__sub', o.sub) : null) : null);
  el.setChecked = (v) => { checked = !!v; el.setAttribute('aria-checked', String(checked)); return el; };
  Object.defineProperty(el, 'checked', { get: () => checked });
  el.addEventListener('click', () => {
    if (o.disabled) return;
    el.setChecked(!checked);
    if (o.sound !== false) sfx.play(checked ? 'toggleOn' : 'toggleOff');
    o.onChange?.(checked);
  });
  return el;
}

/**
 * Deslizador (input range con pista rellena).
 * o: { value, min=0, max=1, step=0.05, label, icon (nodo|glifo|emoji), onInput(v) (mientras arrastra), onChange(v) (al soltar),
 *      format(v) → texto del valor (def. porcentaje), showValue=true, ariaLabel, disabled }
 * Métodos: setValue(v), value, input
 */
export function Slider(o = {}) {
  const min = o.min ?? 0, max = o.max ?? 1, step = o.step ?? 0.05;
  const id = uid('sl');
  const format = o.format ?? ((v) => `${Math.round(((v - min) / (max - min)) * 100)} %`);
  const input = h('input.slider__input', { type: 'range', id, min: String(min), max: String(max), step: String(step), disabled: !!o.disabled, aria: { label: o.label ? undefined : (o.ariaLabel ?? 'Valor') } });
  input.value = String(o.value ?? min);
  const valueEl = h('span.slider__value', { aria: { hidden: 'true' } });
  const iconEl = o.icon ? h('span.slider__icon', iconNode(o.icon)) : null;
  const el = h('div.slider', { class: o.class }, iconEl,
    h('div.slider__main', o.label ? h('label.slider__label', { for: id }, o.label) : null, input),
    o.showValue === false ? null : valueEl);
  let lastTick = 0;
  const paint = () => {
    const v = Number(input.value);
    input.style.setProperty('--p', `${((v - min) / (max - min)) * 100}%`);
    const txt = format(v); valueEl.textContent = txt; input.setAttribute('aria-valuetext', txt);
    el.classList.toggle('is-off', v <= min);
  };
  input.addEventListener('input', () => { paint(); const now = performance.now(); if (now - lastTick > 70) { lastTick = now; sfx.play('key'); } o.onInput?.(Number(input.value)); });
  input.addEventListener('change', () => o.onChange?.(Number(input.value)));
  el.setValue = (v) => { input.value = String(v); paint(); return el; };
  el.setIcon = (icon) => { iconEl?.replaceChildren(iconNode(icon)); return el; };
  Object.defineProperty(el, 'value', { get: () => Number(input.value) });
  el.input = input;
  paint();
  return el;
}

/**
 * Campo de texto grande.
 * o: { label, value, placeholder, type='text'|'password', name, maxLength, minLength, autocomplete, inputmode, icon,
 *      hint, onInput(valor), onChange(valor), onEnter(valor), affix (nodo a la derecha), autofocus, transform: (texto) => texto,
 *      reveal (en password: botón de ver/ocultar, def. true), revealLabel (qué se muestra: def. 'contraseña'; p. ej. 'PIN'),
 *      spellcheck=false, disabled }
 * Métodos: value (get/set), setError(msg), setOk(msg), setHint(msg), clearState(), focus(), input
 */
export function TextField(o = {}) {
  const id = uid('tf'); const hintId = `${id}-h`;
  const input = h('input.field__input', {
    id, type: o.type ?? 'text', name: o.name, placeholder: o.placeholder, maxlength: o.maxLength, minlength: o.minLength,
    autocomplete: o.autocomplete ?? 'off', inputmode: o.inputmode, autocapitalize: o.autocapitalize ?? 'off', spellcheck: o.spellcheck ? 'true' : 'false',
    disabled: !!o.disabled, enterkeyhint: o.onEnter ? 'go' : undefined, aria: { describedby: hintId, label: o.label ? undefined : o.ariaLabel },
    attrs: o.autofocus ? { 'data-autofocus': '' } : undefined,
  });
  if (o.value != null) input.value = o.value;
  const hint = h('div.field__hint', { id: hintId, aria: { live: 'polite' } }, o.hint ?? '');
  const status = h('span.field__status', { aria: { hidden: 'true' } });
  let affix = o.affix ?? null;
  if (o.type === 'password' && o.reveal !== false) {
    let shown = false;
    const what = o.revealLabel ?? 'contraseña';   // «Mostrar contraseña» / «Mostrar PIN»…
    const b = h('button.link-btn', { type: 'button', style: { textDecoration: 'none', color: 'var(--ink-dim)', padding: '.4rem', minHeight: '0', fontSize: '1.3rem' }, aria: { label: `Mostrar ${what}`, pressed: 'false' } }, iconNode('ojo'));
    b.addEventListener('click', () => { shown = !shown; input.type = shown ? 'text' : 'password'; b.setAttribute('aria-pressed', String(shown)); b.setAttribute('aria-label', `${shown ? 'Ocultar' : 'Mostrar'} ${what}`); b.replaceChildren(iconNode(shown ? 'ojo-off' : 'ojo')); sfx.play('key'); });
    affix = b;
  }
  const el = h('div.field', { class: o.class },
    o.label ? h('label.field__label', { for: id }, o.label) : null,
    h('div.field__box', o.icon ? h('span.field__icon', iconNode(o.icon)) : null, input, status, affix ? h('span.field__affix', affix) : null),
    hint);
  const baseHint = () => o.hint ?? '';
  input.addEventListener('input', () => {
    if (o.transform) { const pos = input.selectionStart; const t = o.transform(input.value); if (t !== input.value) { input.value = t; try { input.setSelectionRange(pos, pos); } catch { /* */ } } }
    if (el.classList.contains('is-error')) el.clearState();
    o.onInput?.(input.value);
  });
  input.addEventListener('change', () => o.onChange?.(input.value));
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && o.onEnter) { e.preventDefault(); o.onEnter(input.value); } });
  el.setError = (msg) => { el.classList.remove('is-ok'); el.classList.add('is-error'); status.replaceChildren(glyph('cross')); hint.textContent = msg ?? ''; input.setAttribute('aria-invalid', 'true'); sfx.play('error'); animate(el.querySelector('.field__box'), [{ transform: 'translateX(0)' }, { transform: 'translateX(-7px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(-3px)' }, { transform: 'translateX(0)' }], { duration: 320, fill: 'none' }); return el; };
  el.setOk = (msg) => { el.classList.remove('is-error'); el.classList.add('is-ok'); status.replaceChildren(glyph('check')); hint.textContent = msg ?? baseHint(); input.removeAttribute('aria-invalid'); return el; };
  el.setHint = (msg) => { o.hint = msg; if (!el.classList.contains('is-error')) hint.textContent = msg ?? ''; return el; };
  el.clearState = () => { el.classList.remove('is-error', 'is-ok'); status.replaceChildren(); hint.textContent = baseHint(); input.removeAttribute('aria-invalid'); return el; };
  el.focus = () => input.focus();
  Object.defineProperty(el, 'value', { get: () => input.value, set: (v) => { input.value = v ?? ''; } });
  el.input = input;
  return el;
}

/**
 * Código de sala en casillas (por defecto 5, alfabeto de ROOM.codeAlphabet). Pegar un código lo reparte solo.
 * o: { length=ROOM.codeLength, alphabet=ROOM.codeAlphabet, value, onComplete(codigo), onChange(parcial), label='Código de la sala', hint, autofocus }
 * Métodos: value (get/set), clear(), focus(), setError(msg), setOk(msg), setHint(msg)
 */
export function CodeInput(o = {}) {
  const length = o.length ?? ROOM.codeLength;
  const alphabet = (o.alphabet ?? ROOM.codeAlphabet).toUpperCase();
  const numeric = /^\d+$/.test(alphabet);
  const clean = (str) => [...String(str ?? '').toUpperCase()].filter((c) => alphabet.includes(c)).join('');
  const hint = h('div.code-input__hint', { aria: { live: 'polite' } }, o.hint ?? '');
  const cells = Array.from({ length }, (_, i) => h('input.code-input__cell', {
    type: 'text', inputmode: numeric ? 'numeric' : 'text', maxlength: '1', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false',
    aria: { label: `${o.label ?? 'Código de la sala'}: carácter ${i + 1} de ${length}` },
    attrs: o.autofocus && i === 0 ? { 'data-autofocus': '' } : undefined,
  }));
  const el = h('div.code-input', { class: o.class, role: 'group', aria: { label: o.label ?? 'Código de la sala' } }, h('div.code-input__cells', cells), hint);
  const get = () => cells.map((c) => c.value).join('');
  const sync = () => cells.forEach((c) => c.classList.toggle('is-filled', !!c.value));
  function changed() { sync(); el.classList.remove('is-error', 'is-ok'); const v = get(); o.onChange?.(v); if (v.length === length) o.onComplete?.(v); }
  function fill(str, from = 0) {
    const chars = [...clean(str)];
    let i = from;
    for (const ch of chars) { if (i >= length) break; cells[i].value = ch; i++; }
    cells[Math.min(i, length - 1)].focus();
    changed();
  }
  cells.forEach((c, i) => {
    c.addEventListener('beforeinput', (e) => {
      if (e.inputType === 'insertText' || e.inputType === 'insertCompositionText') {
        e.preventDefault();
        const ch = clean(e.data ?? '');
        if (!ch) { animate(c, [{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'translateX(0)' }], { duration: 200, fill: 'none' }); return; }
        sfx.play('key'); fill(ch, i); if (i + ch.length < length) cells[i + ch.length].focus();
      }
    });
    c.addEventListener('input', () => { const v = clean(c.value); c.value = v.slice(-1); if (v.length > 1) fill(v, i); else { changed(); if (c.value && i < length - 1) cells[i + 1].focus(); } });
    c.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace') { e.preventDefault(); if (c.value) { c.value = ''; } else if (i > 0) { cells[i - 1].value = ''; cells[i - 1].focus(); } sfx.play('key'); changed(); }
      else if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); cells[i - 1].focus(); }
      else if (e.key === 'ArrowRight' && i < length - 1) { e.preventDefault(); cells[i + 1].focus(); }
      else if (e.key === 'Enter') { const v = get(); if (v.length === length) o.onComplete?.(v); }
    });
    c.addEventListener('paste', (e) => { e.preventDefault(); fill(e.clipboardData?.getData('text') ?? '', 0); });
    c.addEventListener('focus', () => { try { c.select(); } catch { /* */ } });
  });
  el.clear = () => { cells.forEach((c) => { c.value = ''; }); sync(); el.classList.remove('is-error', 'is-ok'); hint.textContent = o.hint ?? ''; return el; };
  el.focus = () => (cells.find((c) => !c.value) ?? cells[length - 1]).focus();
  el.setError = (msg) => { el.classList.remove('is-ok'); el.classList.add('is-error'); hint.textContent = msg ?? ''; sfx.play('error'); animate(el.firstChild, [{ transform: 'translateX(0)' }, { transform: 'translateX(-9px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(0)' }], { duration: 360, fill: 'none' }); return el; };
  el.setOk = (msg) => { el.classList.remove('is-error'); el.classList.add('is-ok'); hint.textContent = msg ?? ''; return el; };
  el.setHint = (msg) => { o.hint = msg; hint.textContent = msg ?? ''; return el; };
  Object.defineProperty(el, 'value', { get, set: (v) => { el.clear(); const chars = [...clean(v)]; chars.slice(0, length).forEach((ch, i) => { cells[i].value = ch; }); sync(); } });
  if (o.value) el.value = o.value;
  return el;
}

/**
 * Teclado numérico para PIN (zona de adultos). También acepta el teclado físico cuando tiene el foco dentro.
 * o: { length=4, label, hint, masked=true, onComplete(pin), onChange(parcial) }
 * Métodos: value, clear(), setError(msg), setHint(msg), focus()
 */
export function PinPad(o = {}) {
  const length = o.length ?? 4;
  let value = '';
  const dots = Array.from({ length }, () => h('span.pinpad__dot'));
  const hint = h('div.pinpad__hint', { aria: { live: 'polite' } }, o.hint ?? '');
  const sr = h('span.sr-only', { aria: { live: 'polite' } });
  const paint = () => {
    dots.forEach((d, i) => { const on = i < value.length; d.classList.toggle('is-on', on && o.masked !== false); d.classList.toggle('is-shown', on && o.masked === false); d.textContent = on && o.masked === false ? value[i] : ''; });
    sr.textContent = `${value.length} de ${length} cifras`;
  };
  function push(d) {
    if (value.length >= length) return;
    value += d; sfx.play('key'); el.classList.remove('is-error'); paint(); o.onChange?.(value);
    if (value.length === length) setTimeout(() => o.onComplete?.(value), 140);
  }
  function pop() { if (!value) return; value = value.slice(0, -1); sfx.play('key'); paint(); o.onChange?.(value); }
  const key = (d) => Button({ label: String(d), variant: 'secondary', sound: false, onClick: () => push(String(d)), ariaLabel: `Cifra ${d}` });
  const back = Button({ icon: 'backspace', iconOnly: true, label: 'Borrar', variant: 'ghost', sound: false, onClick: pop });
  const keysEl = h('div.pinpad__keys', [1, 2, 3, 4, 5, 6, 7, 8, 9].map(key), h('span'), key(0), back);
  const el = h('div.pinpad', { class: o.class, role: 'group', aria: { label: o.label ?? 'PIN' } },
    o.label ? h('div.pinpad__label', o.label) : null, h('div.pinpad__dots', { aria: { hidden: 'true' } }, dots), sr, keysEl, hint);
  el.addEventListener('keydown', (e) => {
    if (/^\d$/.test(e.key)) { e.preventDefault(); push(e.key); }
    else if (e.key === 'Backspace') { e.preventDefault(); pop(); }
  });
  el.clear = () => { value = ''; paint(); return el; };
  el.setError = (msg) => { el.classList.add('is-error'); hint.textContent = msg ?? ''; sfx.play('error'); value = ''; paint(); animate(el.querySelector('.pinpad__dots'), [{ transform: 'translateX(0)' }, { transform: 'translateX(-10px)' }, { transform: 'translateX(9px)' }, { transform: 'translateX(-5px)' }, { transform: 'translateX(0)' }], { duration: 360, fill: 'none' }); return el; };
  el.setHint = (msg) => { hint.textContent = msg ?? ''; return el; };
  el.focus = () => keysEl.querySelector('button')?.focus();
  Object.defineProperty(el, 'value', { get: () => value });
  paint();
  return el;
}

/**
 * Stepper de cantidad (− valor +). Mantener pulsado repite.
 * o: { value, min=0, max=99, step=1, values: [lista cerrada, p. ej. ROOM.questionCounts], onChange(v), label (accesible), format(v) }
 * Métodos: setValue(v), value
 */
export function Stepper(o = {}) {
  const values = o.values ?? null;
  const min = values ? 0 : (o.min ?? 0), max = values ? values.length - 1 : (o.max ?? 99), step = values ? 1 : (o.step ?? 1);
  let idx = values ? Math.max(0, values.indexOf(o.value)) : clamp(o.value ?? min, min, max);
  const format = o.format ?? String;
  const cur = () => (values ? values[idx] : idx);
  const out = h('output.stepper__value', { aria: { live: 'polite' } }, format(cur()));
  let holdT = 0, holdI = 0;
  function bumpBy(dir, user = true) {
    const n = clamp(idx + dir * step, min, max);
    if (n === idx) { if (user) sfx.play('error'); stopHold(); return; }
    idx = n; out.textContent = format(cur());
    animate(out, [{ transform: 'scale(1)' }, { transform: `scale(1.25) translateY(${dir > 0 ? -3 : 3}px)` }, { transform: 'scale(1)' }], { duration: 220, fill: 'none' });
    sfx.play('select'); sync(); o.onChange?.(cur());
  }
  const stopHold = () => { clearTimeout(holdT); clearInterval(holdI); };
  const hold = (dir) => (e) => { if (e.button) return; stopHold(); holdT = setTimeout(() => { holdI = setInterval(() => bumpBy(dir, false), 90); }, 420); };
  const minus = Button({ icon: 'minus', iconOnly: true, label: 'Menos', variant: 'secondary', size: 'sm', sound: false, onClick: () => bumpBy(-1) });
  const plus = Button({ icon: 'plus', iconOnly: true, label: 'Más', variant: 'secondary', size: 'sm', sound: false, onClick: () => bumpBy(1) });
  minus.addEventListener('pointerdown', hold(-1)); plus.addEventListener('pointerdown', hold(1));
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) { minus.addEventListener(ev, stopHold); plus.addEventListener(ev, stopHold); }
  const el = h('div.stepper', { class: o.class, role: 'group', aria: { label: o.label ?? 'Cantidad' } }, minus, out, plus);
  function sync() { minus.setDisabled(idx <= min); plus.setDisabled(idx >= max); }
  el.setValue = (v) => { idx = values ? Math.max(0, values.indexOf(v)) : clamp(v, min, max); out.textContent = format(cur()); sync(); return el; };
  Object.defineProperty(el, 'value', { get: cur });
  sync();
  return el;
}

/**
 * Fila de ajuste: icono + título + descripción + control a la derecha.
 * o: { icon, label, sub, control: nodo, stack (el control baja a una segunda línea a todo el ancho) }
 */
export function SettingRow(o = {}) {
  return h('div', { class: ['setting-row', { 'setting-row--stack': o.stack }, o.class] },
    o.icon ? h('span.setting-row__icon', iconNode(o.icon)) : null,
    h('div.setting-row__text', h('span.setting-row__label', o.label ?? ''), o.sub ? h('span.setting-row__sub', o.sub) : null),
    o.control ? h('div.setting-row__control', o.control) : null);
}
