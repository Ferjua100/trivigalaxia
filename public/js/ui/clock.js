// TriviGalaxia — PONER EL RELOJ: se contesta moviendo las agujas, o con botones si es digital (docs/HACER.md §7).
//
//   import { ClockBoard } from '/js/ui/index.js';
//   const board = ClockBoard({ question: q, onSelect: (hora) => enviar(hora) });      // q.hands = { face, step, from, say }; hora = minutos desde las 12
//   board.reveal({ correct: [320], chosen: 265, texts });                             // texts = la solución que manda el servidor
//   ClockBoard({ readOnly: true })                // pizarra: sin tocar; al corregir, reveal({ correct, chosen: null, texts, votes: reparto })
//
// Las dos agujas van engranadas: al arrastrar la larga, la corta avanza. Arrastrar es una manera; tocar la esfera, los botones − y + y las flechas
// hacen lo mismo. Qué hora es cada cosa lo dice /shared/hands.js; el dibujo es de clock-face.js. Métodos comunes a las demás piezas, en formats.js.

import { h, s, animate, fx, reducedMotion, useCss } from '../core/dom.js';
import { sfx } from '../audio/sfx.js';
import { particles } from '../fx/particles.js';
import {
  angleAt, clockAngles, clockDigits, digitSteps, dragLong, grabbedHand, handsVerdict, isDigital, longPlace, nearestRight, placeShort, sayClock, shortPlace, shortestTurn, snapClock, spanOf, tapLong, timeText, turnClock, turnDigits,
} from '/shared/hands.js';
import { boardShell, nudge } from './formats-base.js';
import { HALF, LONG_AT, SHORT_AT, colon, dialArt, dialSvg, hubArt, longHand, pair, polar, shortHand } from './clock-face.js';
import { TallyList, holdable, sayVerdict, verdictOf, verdictText } from './hands-parts.js';
import { glyph } from './glyphs.js';
import { listenKeys } from './trivia.js';

const SLOP = 7;                        // píxeles que se puede mover el dedo sin que deje de ser un toque
const NAMES = { short: 'Aguja de las horas, la corta', long: 'Aguja de los minutos, la larga' };
const capital = (text) => text[0].toUpperCase() + text.slice(1);
const minutesText = (n) => `${n} ${n === 1 ? 'minuto' : 'minutos'}`;
const badge = (ok, at, r) => { const [x, y] = polar(r, at); return h('span', { class: ['clk__mark', ok ? 'is-ok' : 'is-bad'], style: { left: `${50 + (x / HALF) * 50}%`, top: `${50 + (y / HALF) * 50}%` } }, glyph(ok ? 'check' : 'cross')); };

export function ClockBoard(o = {}) {
  let face = 'numeros', step = 5, from = 0, say = 'place', span = 720;      // la pregunta
  let n = 0, moved = false, hand = 'short', locked = false, revealed = null, ready = false;
  const shown = { short: 0, long: 0 };                                      // grados que se están pintando
  let spinning = 0;

  /* ---------- armazón ---------- */
  const room = h('div.clk__room'), tools = h('div.clk__tools', { role: 'group', aria: { label: 'Mover el reloj' } }), line = h('p.hnd-say'), votesBox = h('div.clk__votes'), stage = h('div.clk-box', room, o.readOnly ? null : tools, line, votesBox);
  line.hidden = true; votesBox.hidden = true;
  const shell = boardShell(o, { t: 'clock', checkKey: 'C', label: 'Pon el reloj en hora', body: stage, hint: 'Mueve las agujas y pulsa Comprobar.', hintKey: () => (isDigital(face) ? 'clock-digital' : 'clock'), reset: () => { sfx.play('whoosh'); el.reset(); shell.say('El reloj vuelve a la hora del principio.'); }, check: () => el.check() });
  const { el } = shell;
  const active = () => ready && !o.readOnly && !locked && !revealed;
  const play = (name, opts) => { if (o.sound !== false) sfx.play(name, opts); };

  /* ---------- reloj de agujas ---------- */
  const plate = s('g'), ghosts = s('g'), longEl = longHand(), shortEl = shortHand(), svg = dialSvg('clk__svg', plate, ghosts, longEl, shortEl, hubArt());
  const knobText = h('span.clk__h', 'h'), minText = h('span.clk__min', 'min');
  const sliders = Object.fromEntries(['short', 'long'].map((which) => [which, h('div', { class: `clk__slider clk__slider--${which}`, role: 'slider', tabindex: '0', aria: { label: NAMES[which], valuemin: 0, valuemax: 719, orientation: 'vertical' } })]));
  const marks = h('div.clk__marks', { aria: { hidden: 'true' } });
  const dial = h('div.clk', svg, h('div.clk__names', { aria: { hidden: 'true' } }, knobText, minText), o.readOnly ? null : [sliders.short, sliders.long], marks);
  const put = (node, r, degrees) => { const [x, y] = polar(r, degrees); node.style.left = `${(50 + (x / HALF) * 50).toFixed(3)}%`; node.style.top = `${(50 + (y / HALF) * 50).toFixed(3)}%`; };
  function draw() {
    shortEl.setAttribute('transform', `rotate(${shown.short.toFixed(2)})`); longEl.setAttribute('transform', `rotate(${shown.long.toFixed(2)})`);
    put(knobText, SHORT_AT, shown.short); put(minText, 30, shown.long);
    if (!o.readOnly) { put(sliders.short, SHORT_AT, shown.short); put(sliders.long, LONG_AT, shown.long); }
  }
  /** Lleva cada aguja a su ángulo por el camino más corto; `turn` (minutos con signo) las lleva engranadas, como en un reloj de verdad. */
  function spin(ms, { turn = null, start = null, done = null } = {}) {
    cancelAnimationFrame(spinning);
    const to = clockAngles(n), a = { ...shown }, by = { short: shortestTurn(shown.short, to.short, 360), long: shortestTurn(shown.long, to.long, 360) };
    if (reducedMotion() || !dial.isConnected || !ms) { Object.assign(shown, to); draw(); done?.(); return; }
    const t0 = performance.now();
    const tick = (now) => {
      const t = Math.min(1, Math.max(0, (now - t0) / ms));
      if (turn !== null) { const k = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2; Object.assign(shown, clockAngles(start + turn * k)); } else {
        const k = 1 + 2.1 * (t - 1) ** 3 + 1.1 * (t - 1) ** 2;      // se pasa un pelo y vuelve: el golpe de la aguja al llegar a la marca
        shown.short = a.short + by.short * k; shown.long = a.long + by.long * k;
      }
      draw();
      if (t < 1) spinning = requestAnimationFrame(tick); else { Object.assign(shown, to); draw(); done?.(); }
    };
    spinning = requestAnimationFrame(tick);
  }

  /* ---------- reloj digital ---------- */
  const hourPair = pair('0'), minutePair = pair('00');
  const spinners = Object.fromEntries([['hour', hourPair, 'Horas'], ['minute', minutePair, 'Minutos']].map(([part, node, name]) => [part, h('div', { class: `dig__spin dig__spin--${part}`, ...(!o.readOnly && { role: 'spinbutton', tabindex: '0' }), aria: { label: o.readOnly ? null : name } }, node)]));
  const dotsEl = colon(), digMarks = h('div.dig__marks', { aria: { hidden: 'true' } }), kindTag = h('span.dig__kind', { aria: { hidden: 'true' } });
  const digital = h('div.dig', h('div.dig__case', h('span.dig__screen', spinners.hour, dotsEl, spinners.minute), kindTag), digMarks);
  function digitButtons() {
    digital.querySelectorAll('.dig__keys').forEach((node) => node.remove());
    if (o.readOnly) return;
    const key = (part, by) => {
      const size = Math.abs(by), up = by > 0, what = part === 'hour' ? (size === 1 ? '1 hora' : `${size} horas`) : minutesText(size);
      return holdable(h('button', { type: 'button', class: ['btn', 'btn--info', 'btn--sm', 'dig__key'], aria: { label: `${up ? 'Sumar' : 'Quitar'} ${what}` } }, h('span.btn__face', glyph(up ? 'up' : 'down'), part === 'minute' && step === 1 ? h('span.btn__label', String(size)) : null)), () => press(part, by));
    };
    for (const sign of [1, -1]) {
      digital.append(h('div', { class: ['dig__keys', 'dig__keys--hour', sign > 0 ? 'is-up' : 'is-down'] }, key('hour', sign)), h('div', { class: ['dig__keys', 'dig__keys--minute', sign > 0 ? 'is-up' : 'is-down'] }, [...digitSteps(step)].reverse().map((size) => key('minute', sign * size))));
    }
  }
  function drawDigits() { const [hour, minute] = clockDigits(n, face); hourPair.set(hour); minutePair.set(minute); }

  /* ---------- pintar ---------- */
  function paint() {
    if (isDigital(face)) {
      drawDigits();
      if (!o.readOnly) for (const [part, node] of Object.entries(spinners)) {
        const value = part === 'hour' ? Math.floor(n / 60) : n % 60, [hour, minute] = clockDigits(n, face);
        node.setAttribute('aria-valuenow', String(value)); node.setAttribute('aria-valuetext', part === 'hour' ? hour : minute);
      }
    } else if (!o.readOnly) {
      for (const [which, node] of Object.entries(sliders)) {
        node.setAttribute('aria-valuenow', String(n));
        node.setAttribute('aria-valuetext', say === 'time' ? sayClock({ face, say }, n) : `${which === 'short' ? shortPlace(n) : longPlace(n)}. Ahora, ${sayClock({ face, say }, n)}`);
      }
      dial.dataset.hand = hand;
      for (const [which, button] of Object.entries(pickers)) button.setAttribute('aria-pressed', String(which === hand));
      const what = hand === 'short' ? 'la corta una hora' : `la larga ${minutesText(step)}`;
      minus.setAttribute('aria-label', `Atrasar ${what}`); plus.setAttribute('aria-label', `Adelantar ${what}`);
    }
    if (!o.readOnly) for (const node of [...Object.values(sliders), ...Object.values(spinners)]) node.setAttribute('aria-disabled', String(!active()));
    shell.paintActions({ complete: moved, started: moved });
  }
  const tell = () => shell.say(capital(sayClock({ face, say }, n)));

  /* ---------- mover ---------- */
  /** Cambia la hora por un botón, una tecla o un toque. */
  function moveTo(next, { ms = 230, quiet = false } = {}) {
    const same = next === n, crossed = Math.floor(next / 60) !== Math.floor(n / 60);
    n = next; moved = true;
    if (!quiet) play('clockTick', { step: n / step, hour: hand === 'long' && crossed });
    if (isDigital(face)) { drawDigits(); if (!same && !reducedMotion()) animate(digital.querySelector('.dig__screen'), [{ filter: 'brightness(1.6)' }, { filter: 'none' }], { duration: 220, fill: 'none' }); } else spin(ms);
    paint(); o.onChange?.(el.value());
  }
  function choose(which, { quiet = false } = {}) { if (which !== hand) { hand = which; if (!quiet) play('select'); paint(); fx.bump(which === 'short' ? knobText : pickers.long.firstChild); } }
  const stepBy = (which, dir) => { if (!active()) return; choose(which, { quiet: true }); moveTo(turnClock(n, dir * (which === 'short' ? 60 : step))); tell(); };
  function press(part, by) { if (!active()) return; moveTo(turnDigits(n, part, by, face)); tell(); }

  const pickers = Object.fromEntries([['short', 'Horas', 'corta'], ['long', 'Minutos', 'larga']].map(([which, name, size]) => [which, h('button', { type: 'button', class: `clk__pick clk__pick--${which}`, aria: { label: `${name} (${size})`, pressed: 'false' }, 'on:click': () => { if (active()) { choose(which); shell.say(`${NAMES[which]}: ${which === 'short' ? shortPlace(n) : longPlace(n)}.`); } } },
    h('i', { aria: { hidden: 'true' } }), h('span', name, h('small', size)))]));
  const sign = (text, dir) => holdable(h('button', { type: 'button', class: ['btn', 'btn--info', 'btn--sm', 'btn--icon', 'clk__sign'] }, h('span.btn__face', h('span.btn__label', { aria: { hidden: 'true' } }, text))), () => stepBy(hand, dir));
  const minus = sign('−', -1), plus = sign('+', 1);

  /* ---------- dedo y ratón ---------- */
  let drag = null;                     // { id, hand (null: ha tocado la esfera), turn, x, y, going }
  const radiusNow = () => (dial.clientWidth / 2) * (100 / HALF);
  function pointAt(ev) {
    const r = dial.getBoundingClientRect(), k = dial.clientWidth / r.width || 1;      // una ventana que se está abriendo mide menos de lo suyo
    return { x: (ev.clientX - r.left - r.width / 2) * k, y: (ev.clientY - r.top - r.height / 2) * k };
  }
  /** En un reloj grande el dedo sigue siendo un dedo, pero el asa se ve grande: se mide como en uno de 140 px de radio. */
  const grab = (x, y) => { const radius = radiusNow(), k = Math.min(1, 140 / radius); return grabbedHand(n, x * k, y * k, radius * k); };
  /** Hay un poco de imán: cerca de una marca, la aguja tira hacia ella. */
  const magnet = (turn) => { const near = Math.round(turn / step) * step, off = (turn - near) / (step / 2); return near + (step / 2) * off * Math.min(1, Math.abs(off) ** 0.9 + 0.08); };
  function startDrag(ev) {
    if (!active() || drag || (ev.pointerType === 'mouse' && ev.button !== 0)) return;      // un segundo dedo no hace nada
    const { x, y } = pointAt(ev), grabbed = grab(x, y);
    drag = { id: ev.pointerId, hand: grabbed, turn: n, from: n, x, y, going: false };
    try { dial.setPointerCapture(ev.pointerId); } catch { /* el dedo ya no está */ }
    if (grabbed) { choose(grabbed, { quiet: true }); play('hover'); dial.classList.add('is-held'); }
    ev.preventDefault();
    if (!o.readOnly) sliders[hand].focus({ preventScroll: true, focusVisible: false });
  }
  function moveDrag(ev) {
    if (!drag || ev.pointerId !== drag.id || !active()) return;
    const { x, y } = pointAt(ev);
    if (!drag.going) {
      if (Math.hypot(x - drag.x, y - drag.y) < SLOP) return;
      drag.going = true; dial.classList.add('is-held', 'is-dragging');
      if (!drag.hand) { drag.hand = hand; if (hand === 'long') { n = tapLong(n, angleAt(drag.x, drag.y), step); drag.turn = n; } }      // empezó en la esfera: la elegida viene al dedo
      // al coger la aguja por un lado, no da un salto hasta el dedo
      drag.lean = drag.hand === 'long' && drag.from === n ? shortestTurn(angleAt(drag.x, drag.y), clockAngles(n).long, 360) : 0;
      cancelAnimationFrame(spinning); moved = true;
    }
    if (Math.hypot(x, y) < radiusNow() * 0.1) return;                       // en el centro, el ángulo se vuelve loco
    const before = n, angle = angleAt(x, y);
    if (drag.hand === 'long') {
      drag.lean *= 0.94;
      drag.turn = dragLong(drag.turn, angle + drag.lean); n = snapClock(drag.turn, step);
      Object.assign(shown, clockAngles(magnet(drag.turn))); draw();
    } else { n = placeShort(n, angle); if (n !== before) spin(170); }
    if (n === before) return;
    play('clockTick', { step: n / step, hour: drag.hand === 'long' && Math.floor(before / 60) !== Math.floor(n / 60) });
    paint();
  }
  function endDrag(ev, tapped) {
    if (!drag || ev.pointerId !== drag.id) return;
    const { hand: held, going, x, y } = drag;
    drag = null; dial.classList.remove('is-held', 'is-dragging');
    if (!active()) return;
    if (going) { spin(150); paint(); tell(); o.onChange?.(el.value()); return; }
    if (!tapped || held || Math.hypot(x, y) < radiusNow() * 0.14 || Math.hypot(x, y) > radiusNow() * 1.08) return;      // tocar un asa solo la elige
    const angle = angleAt(x, y);
    moveTo(hand === 'long' ? tapLong(n, angle, step) : placeShort(n, angle)); tell();
  }
  /** Lo que se estaba arrastrando se queda en su última marca: se acaba el tiempo, se corrige o el sistema corta el gesto. */
  function drop() { if (!drag) return; drag = null; dial.classList.remove('is-held', 'is-dragging'); spin(120); }
  if (!o.readOnly) {
    dial.addEventListener('pointerdown', startDrag);
    dial.addEventListener('pointermove', moveDrag);
    dial.addEventListener('pointerup', (ev) => endDrag(ev, true));
    dial.addEventListener('pointercancel', (ev) => endDrag(ev, false));
    dial.addEventListener('lostpointercapture', (ev) => endDrag(ev, false));
    dial.addEventListener('touchstart', (ev) => { if (active() && ev.cancelable) ev.preventDefault(); }, { passive: false });      // navegadores que no hacen caso de touch-action
  }

  /* ---------- teclado ---------- */
  const DIRECTION = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 };
  /** @returns {boolean} si la tecla era para el reloj */
  function key(name, which) {
    if (!active()) return false;
    if (DIRECTION[name]) { stepBy(which, DIRECTION[name]); return true; }
    if (name === 'PageUp' || name === 'PageDown') { choose('long', { quiet: true }); moveTo(turnClock(n, (name === 'PageUp' ? 1 : -1) * Math.max(15, step))); tell(); return true; }
    if (name === 'Home') { choose('long', { quiet: true }); moveTo(n - (n % 60)); tell(); return true; }
    return false;
  }
  let typed = '', typedAt = 0;
  function type(part, figure) {
    typed = performance.now() - typedAt < 1600 && typed.length < 2 ? typed + figure : figure; typedAt = performance.now();
    const value = Number(typed), good = part === 'hour' ? (face === 'digital24' ? value < 24 : value >= 1 && value <= 12) : value < 60 && value % step === 0;
    if (good) moveTo(part === 'hour' ? (value % (span / 60)) * 60 + (n % 60) : n - (n % 60) + value);
    else if (typed.length === 2) { typed = ''; sfx.play('error'); fx.wiggle(spinners[part]); shell.say(part === 'minute' && value < 60 ? `Los minutos van de ${step} en ${step}.` : 'Ese número no puede ser.'); return; }
    if (good) tell();
  }
  if (!o.readOnly) {
    const onKey = (node, handle) => node.addEventListener('keydown', (ev) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.key === 'Enter' ? !ev.repeat && (el.check(), true) : handle(ev.key)) { ev.preventDefault(); ev.stopPropagation(); }
    });
    for (const [which, node] of Object.entries(sliders)) { onKey(node, (name) => key(name, which)); node.addEventListener('focus', () => { if (active() && !drag) choose(which, { quiet: true }); }); }
    for (const [part, node] of Object.entries(spinners)) {
      onKey(node, (name) => {
        if (!active()) return false;
        if (DIRECTION[name] && name.length > 7 && ['ArrowLeft', 'ArrowRight'].includes(name)) { spinners[name === 'ArrowLeft' ? 'hour' : 'minute'].focus(); return true; }
        const by = { ArrowUp: 1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[name];
        if (by) { press(part, part === 'hour' ? Math.sign(by) * (Math.abs(by) > 1 ? 6 : 1) : Math.abs(by) > 1 ? Math.sign(by) * Math.max(15, step) : by * step); return true; }
        if (/^\d$/.test(name)) { type(part, name); return true; }
        return false;
      });
      node.addEventListener('pointerdown', () => { if (active()) node.focus({ preventScroll: true, focusVisible: false }); });
    }
    if (o.keys !== false) listenKeys(el, (name) => {
      if (!active() || document.activeElement?.closest?.('button, a, input, [role="radio"], [role="slider"], [role="spinbutton"]')) return false;
      if (name === 'Enter') { if (!moved) return false; el.check(); return true; }
      if (isDigital(face)) { if (!DIRECTION[name]) return false; spinners.hour.focus({ preventScroll: true }); if (name === 'ArrowUp' || name === 'ArrowDown') press('hour', DIRECTION[name]); return true; }
      if (!DIRECTION[name]) return false;
      sliders[hand].focus({ preventScroll: true }); return key(name, hand);
    });
  }

  /* ---------- corregir ---------- */
  function ghost(at, only) {
    const { short, long } = clockAngles(at), a = shortHand(), b = longHand();
    a.setAttribute('transform', `rotate(${short})`); b.setAttribute('transform', `rotate(${long})`);
    const list = [only !== 'short' && b, only !== 'long' && a].filter(Boolean);
    for (const node of list) node.classList.add('is-ghost');
    ghosts.replaceChildren(...list);
    if (only !== 'long') marks.append(badge(false, short, SHORT_AT)); if (only !== 'short') marks.append(badge(false, long, LONG_AT));
  }
  function celebrate() {
    play('chime', { delay: 0.32 });
    if (reducedMotion() || !stage.isConnected) return;
    const target = isDigital(face) ? digital : dial;
    animate(target, [{ transform: 'none' }, { transform: 'rotate(-3deg) scale(1.02)' }, { transform: 'rotate(3deg) scale(1.02)' }, { transform: 'rotate(-2deg)' }, { transform: 'rotate(2deg)' }, { transform: 'none' }], { duration: 760, delay: 120, easing: 'ease-in-out', fill: 'none' });
    particles.ring(target, { color: '#6FE9A6', radius: Math.min(220, target.clientWidth * 0.62), width: 7 });
    for (const [i, at] of [-34, 18, 40, -12].entries()) {
      const note = h('span.clk__note', { style: { left: `${50 + at}%` } }, i % 2 ? '♪' : '♫');
      marks.append(note);
      animate(note, [{ opacity: 0, transform: 'translateY(20px) scale(.5)' }, { opacity: 1, transform: 'translateY(-14px) scale(1.1)', offset: 0.35 }, { opacity: 0, transform: `translateY(-86px) rotate(${i % 2 ? 24 : -24}deg)` }], { duration: 1300, delay: 200 + i * 170, easing: 'ease-out' }).finished.then(() => note.remove());
    }
  }
  function paintReveal({ given, solution, verdict, votes, animate: anim }) {
    const good = nearestRight(solution, given ?? from), start = given ?? from, digits = isDigital(face), quick = !anim || reducedMotion() || !stage.isConnected;
    marks.replaceChildren(); digMarks.replaceChildren(); ghosts.replaceChildren();
    n = given ?? from; if (digits) drawDigits(); else { cancelAnimationFrame(spinning); Object.assign(shown, clockAngles(n)); draw(); }
    const arrive = () => {
      n = good; el.classList.add('is-there');
      if (digits) { drawDigits(); if (!quick) fx.bump(digital.querySelector('.dig__case')); digMarks.append(h('span.dig__ok', glyph('check'))); } else { const at = clockAngles(good); marks.append(badge(true, at.short, SHORT_AT), badge(true, at.long, LONG_AT)); if (!quick) for (const node of marks.querySelectorAll('.is-ok')) fx.popIn(node); }
      if (verdict.right && !votes) { if (!quick) celebrate(); }
    };
    if (given !== null && !verdict.right) {
      const only = { hour: 'short', minutes: 'long' }[verdict.slip];
      if (digits) digMarks.append(h('span.dig__was', glyph('cross'), h('span', timeText(given, face).replace(/^las? /, '')))); else ghost(given, only);
    }
    stage.classList.toggle('has-votes', !!votes); votesBox.hidden = !votes;
    if (votes) { votesBox.replaceChildren(votes.hands.some((one) => one.right) ? '' : h('p.clk__answer', glyph('check'),      // si alguien la ha puesto, ya está en la lista
      h('span', solution.right.map((time, i) => (i ? timeText(time, face) : capital(timeText(time, face)))).join(' o '))), TallyList(votes)); line.hidden = true; } else sayVerdict(line, verdict);
    if (quick) { n = good; Object.assign(shown, clockAngles(n)); if (!digits) draw(); arrive(); return; }
    if (verdict.right) { arrive(); return; }
    const turn = shortestTurn(start, good, digits ? span : 720);
    if (digits) { const steps = Math.min(14, Math.max(4, Math.abs(turn))); for (let i = 1; i < steps; i += 1) setTimeout(() => { if (revealed && el.isConnected && !el.classList.contains('is-there')) { n = (start + Math.round((turn * i) / steps) + span) % span; drawDigits(); } }, 520 + i * 55); setTimeout(() => { if (revealed) arrive(); }, 520 + steps * 55); return; }
    const wait = given === null ? 250 : 650, mine = revealed;                // primero se ve lo que ha puesto; luego, las agujas van a la buena
    setTimeout(() => { if (revealed !== mine) return; n = good; const ms = Math.min(1900, 520 + Math.abs(turn) * 5); spin(ms, { turn, start, done: () => { if (revealed === mine) arrive(); } }); if (!votes) play('clockWind', { ms }); }, wait);
  }

  /* ---------- métodos ---------- */
  el.setQuestion = (q, { animate: anim = o.animateIn !== false, value = null } = {}) => {
    const hands = q.hands ?? {};
    useCss('/css/hands.css');
    face = hands.face ?? 'numeros'; step = hands.step ?? 5; from = hands.from ?? 0; say = hands.say ?? 'place'; span = spanOf(face);
    cancelAnimationFrame(spinning); drag = null; locked = false; revealed = null; ready = true; hand = 'short'; moved = false; n = from; typed = '';
    el.classList.remove('is-revealed', 'is-locked', 'is-there'); stage.classList.remove('has-votes'); line.hidden = true; votesBox.hidden = true;
    marks.replaceChildren(); digMarks.replaceChildren(); ghosts.replaceChildren();
    const digits = isDigital(face);
    stage.classList.toggle('is-digital', digits); stage.dataset.face = face;
    room.replaceChildren(digits ? digital : dial);
    if (digits) { digitButtons(); kindTag.textContent = face === 'digital24' ? '24 h' : '12 h'; for (const [part, node] of Object.entries(spinners)) if (!o.readOnly) { node.setAttribute('aria-valuemin', part === 'hour' && face === 'digital' ? '1' : '0'); node.setAttribute('aria-valuemax', String(part === 'hour' ? (face === 'digital24' ? 23 : 12) : 59)); } } else { plate.replaceChildren(dialArt(face)); Object.assign(shown, clockAngles(n)); draw(); }
    tools.replaceChildren(...(digits ? [] : [minus, pickers.short, pickers.long, plus])); tools.hidden = digits;
    enable(true);
    if (o.readOnly) { room.setAttribute('role', 'img'); room.setAttribute('aria-label', digits ? 'Reloj digital' : 'Reloj de agujas'); }
    shell.actions.hidden = !!o.readOnly; shell.sent(false); shell.paintHint(); shell.hint.querySelector('span').textContent = digits ? 'Pon la hora con los botones y pulsa Comprobar.' : 'Mueve las agujas y pulsa Comprobar.';
    if (Number.isInteger(value)) el.setValue(value); else paint();
    if (anim && !reducedMotion()) animate(digits ? digital : dial, [{ opacity: 0, transform: 'scale(.8) rotate(-8deg)' }, { opacity: 1, transform: 'none' }], { duration: 460, easing: 'spring', fill: 'backwards' });
    return el;
  };
  el.value = () => (moved ? n : null);
  el.setValue = (v) => {
    moved = Number.isInteger(v) && v >= 0 && v < span && v % step === 0; n = moved ? v : from;
    if (!isDigital(face)) { cancelAnimationFrame(spinning); Object.assign(shown, clockAngles(n)); draw(); }
    paint(); return el;
  };
  el.reset = () => {
    if (revealed) return el;
    drop(); locked = false; el.classList.remove('is-locked'); shell.sent(false); moved = false; n = from; hand = 'short';
    if (!isDigital(face)) spin(420);
    paint(); o.onChange?.(null); return el;
  };
  el.check = () => {
    if (!active()) return el;
    drop();
    if (!moved) { nudge([isDigital(face) ? digital : dial], shell, isDigital(face) ? 'Pon la hora con los botones.' : 'Mueve las agujas.'); shell.hint.hidden = false; return el; }
    el.lock(); shell.sent(true); shell.learned();
    play('click'); o.onSelect?.(el.value());
    return el;
  };
  const enable = (on) => { for (const button of stage.querySelectorAll('button')) button.disabled = !on; };
  el.lock = () => { drop(); locked = true; el.classList.add('is-locked'); enable(false); paint(); return el; };
  el.unlock = () => { if (revealed) return el; locked = false; el.classList.remove('is-locked'); shell.sent(false); enable(true); paint(); return el; };
  /** Corrección: `texts` = la solución (solutionOf); `votes` = el reparto de la clase (handsTally), en la pizarra. */
  el.reveal = ({ correct, chosen, texts = null, votes = null, who = null, animate: anim = true, sound = false } = {}) => {
    const given = chosen === undefined ? el.value() : chosen, solution = texts?.right ? texts : { t: 'clock', face, right: [correct ?? []].flat() };
    drop(); locked = true; el.classList.add('is-locked', 'is-revealed'); el.classList.remove('is-there');
    shell.sent(false); shell.actions.hidden = true; shell.hint.hidden = true; tools.hidden = true; enable(false);
    if (!solution.right.length) return el;
    revealed = { given, solution, verdict: verdictOf(handsVerdict(solution, given), who), votes: votes?.hands ? votes : null, animate: anim };
    paint(); paintReveal(revealed);
    if (sound) sfx.play(solution.right.includes(given) ? 'correct' : given === null ? 'timeUp' : 'wrong');
    shell.say(votes ? '' : verdictText(revealed.verdict));
    return el;
  };
  Object.defineProperties(el, {
    complete: { get: () => moved }, checkBtn: { value: shell.checkBtn }, actions: { value: shell.actions }, dial: { value: dial }, digital: { value: digital }, hand: { get: () => hand },
  });
  if (o.question) el.setQuestion(o.question);
  return el;
}
