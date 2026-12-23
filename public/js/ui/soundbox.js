// TriviGalaxia — el sonido de una pregunta mientras se juega (docs/SONIDO.md §4). Va dentro de QuestionCard:
//
//   const card = QuestionCard({ onCannotHear: () => cambiarla() });        // sin él, no hay «Ahora no puedo oír»
//   card.setQuestion({ text, number, sound: q.sound, canSkipSound: q.canSkipSound, soundTimed: () => ring.waitMs });
//   const how = await card.sound.auto();     // suena solo. 'ended' | 'stopped' | 'blocked' | 'broken' | 'muted' | 'none'
//   card.sound.stop();                       // al contestar, al acabarse el tiempo…
//
// `soundTimed`: cuánto falta para que corra el reloj (sin él, no hay reloj). «El tiempo empieza cuando acabe» solo se dice si es verdad.
// Un botón grande (Escuchar / Parar / Escuchar otra vez) con la tecla O (o el cero, que se le parece); al escribir la respuesta,
// Alt + O, porque la o es una letra. Si el navegador no deja que suene solo, si falla la descarga o si el juego está en silencio, lo dice debajo con la salida.
// `soundRemote`: en clase suena en la pizarra; aquí solo queda un botón pequeño «Oírlo aquí». Lo que se oye (`say`) no llega
// hasta la corrección, y aquí nunca se lee en voz alta. Estilos en css/soundbox.css.

import { h, wait } from '../core/dom.js';
import { listen } from '../core/listen.js';
import { settings } from '../core/settings.js';
import { session } from '../core/session.js';
import { Button, LinkButton } from './button.js';
import { glyph } from './glyphs.js';

const START_MS = 9000;                     // si en este rato no ha empezado, es que no baja
const NOTES = {
  blocked: 'El navegador no deja que suene solo.',
  broken: 'No hemos podido descargar el sonido. Comprueba la conexión.',
  muted: 'Tienes el juego en silencio.',
  gone: 'Este sonido ya no está.',
};

/** o: { onCannotHear() } */
export function SoundBox(o = {}) {
  const key = {};
  let sound = null, id = null, state = 'idle', heard = false, done = false, waits = false, run = 0;
  let opts = {};                           // { canSkip, timed, typing, remote }

  const label = h('span');
  const kbd = h('kbd.kbd.kbd--auto', { aria: { hidden: 'true' } });
  const bar = h('span.soundbox__bar', { aria: { hidden: 'true' } }, h('i'));
  const btn = Button({ label: h('span.soundbox__label', label, kbd), icon: 'sound', variant: 'info', size: 'lg', class: 'soundbox__btn', sound: false, dataset: { act: 'escuchar' }, onClick: () => { toggle(); } });
  btn.querySelector('.btn__face').append(h('span.listen__waves', { aria: { hidden: 'true' } }, h('i'), h('i'), h('i')), bar);
  const lead = h('p.soundbox__lead', glyph('speak'), h('span', 'Escucha la pizarra'));
  const hint = h('p.soundbox__hint', 'El tiempo empieza cuando acabe.');
  const note = h('span');
  const fix = LinkButton({ label: 'Activar el sonido', sound: false, onClick: () => { unmute(); } });
  const status = h('p.soundbox__note', { role: 'status', aria: { live: 'polite' } }, note, fix);
  const skip = LinkButton({ label: 'Ahora no puedo oír', class: 'soundbox__skip', onClick: () => o.onCannotHear?.() });
  const el = h('div.soundbox', { role: 'group', aria: { label: 'Sonido de la pregunta' }, hidden: true }, h('div.soundbox__row', lead, hint, btn, status, skip));

  const playing = () => state === 'loading' || state === 'playing';
  function paint() {
    const gone = !!sound && !sound.src;
    const small = opts.remote || done;
    lead.hidden = !opts.remote || done;
    btn.hidden = gone;
    btn.classList.toggle('btn--lg', !small); btn.classList.toggle('btn--sm', small);
    btn.classList.toggle('is-playing', state === 'playing');
    btn.classList.toggle('is-wanted', state === 'blocked' || state === 'broken' || state === 'muted');
    const text = state === 'loading' ? 'Cargando…' : state === 'playing' ? 'Parar' : state === 'broken' ? 'Probar otra vez' : heard ? 'Escuchar otra vez'
      : opts.remote && !done ? 'Oírlo aquí' : state === 'blocked' ? 'Pulsa para escuchar' : 'Escuchar';
    if (label.textContent !== text) label.textContent = text;
    kbd.textContent = opts.typing && !done ? 'Alt O' : 'O';
    btn.setAttribute('aria-keyshortcuts', opts.typing && !done ? 'Alt+O' : 'O');
    hint.hidden = !(waits && !heard && !done && playing());
    const why = gone ? 'gone' : done && state !== 'broken' ? null : NOTES[state] ? state : null;
    note.textContent = why ? NOTES[why] : '';
    fix.hidden = why !== 'muted';
    status.hidden = !why;
    skip.textContent = gone ? 'Pasar a otra' : 'Ahora no puedo oír';
    skip.hidden = !(o.onCannotHear && opts.canSkip && !done);
  }
  const enter = (next) => { state = next; paint(); return next; };

  /** Un intento: descargar y sonar. */
  async function attempt() {
    let late = false;
    const timer = setTimeout(() => { if (listen.is(key) && !listen.playing) { late = true; listen.stop(key); } }, START_MS);
    const how = await listen.play(sound.src, { key });
    clearTimeout(timer);
    return late ? 'broken' : how;
  }
  el.play = async () => {
    if (!sound?.src) return 'none';
    const mine = ++run;
    waits = (opts.timed?.() ?? 0) >= sound.ms;
    enter('loading');
    let how = await attempt();
    // un tropiezo de la red no merece un aviso: se prueba otra vez sin decir nada
    if (how === 'broken' && mine === run) { await wait(700); if (mine === run) how = await attempt(); }
    if (mine !== run) return 'stopped';
    if (how === 'ended') heard = true;
    enter(how === 'blocked' || how === 'broken' ? how : 'idle');
    return how;
  };
  /** Al salir la pregunta: suena solo, salvo que el juego entero esté en silencio o suene en la pizarra. */
  el.auto = async () => {
    if (!sound?.src || opts.remote) return 'none';
    if (listen.muted) return enter('muted');
    return el.play();
  };
  el.stop = () => {
    if (!playing()) return el;
    if (state === 'playing') heard = true;
    run += 1;
    listen.stop(key);
    enter('idle');
    return el;
  };
  function toggle() { if (playing()) el.stop(); else el.play(); }
  function unmute() {
    settings.set({ sfxOn: true, sfxVolume: Math.max(settings.get('sfxVolume'), .5) });
    session.saveSettings();
    btn.focus({ preventScroll: true });
    el.play();
  }
  el.toggle = toggle;
  /** La pregunta que toca (`sound` null = no lleva). Repintar la misma no corta lo que suena. */
  el.set = (next, { id: nextId = null, canSkip = false, timed = null, typing = false, remote = false } = {}) => {
    opts = { canSkip, timed, typing, remote };
    if (!next || next.src !== sound?.src || nextId !== id) { el.stop(); state = 'idle'; heard = false; }
    done = false;
    sound = next ?? null; id = nextId;
    el.hidden = !sound;
    el.classList.toggle('is-remote', remote);
    el.style.setProperty('--ms', `${sound?.ms || 1000}ms`);
    paint();
    return el;
  };
  /** Pregunta corregida: queda un botón pequeño para volver a oírla. */
  el.finish = () => { done = true; if (sound) paint(); return el; };
  Object.defineProperties(el, { state: { get: () => state }, btn: { value: btn }, has: { get: () => !!sound?.src } });

  boxes.add(new WeakRef(el));
  if (!wired) wire();
  el.sync = () => { if (state === 'loading' && listen.is(key) && listen.playing) enter('playing'); };
  return el;
}

/* ---------- lo que comparten todas ---------- */
const boxes = new Set();
let wired = false;
/** La que está a la vista y no tapada por un aviso. */
function onScreen() {
  for (const ref of [...boxes].reverse()) {
    const el = ref.deref();
    if (!el) { boxes.delete(ref); continue; }
    if (el.isConnected && !el.closest('[inert], [hidden]') && el.getClientRects().length) return el;
  }
  return null;
}
const typingIn = (t) => !!t?.matches?.('textarea, select, [contenteditable], input:not([type=checkbox], [type=radio], [type=range], [type=button], [type=submit])');
function onKey(e) {
  if (e.defaultPrevented || e.isComposing || e.repeat || e.ctrlKey || e.metaKey) return;
  if (e.altKey ? e.code !== 'KeyO' : !['o', '0'].includes(e.key.toLowerCase())) return;
  const el = onScreen();
  if (!el?.has) return;
  // sin Alt, la o es una letra cuando hay que escribir una palabra
  if (!e.altKey && (typingIn(e.target) || el.btn.getAttribute('aria-keyshortcuts') !== 'O')) return;
  e.preventDefault();
  el.toggle();
}
function wire() {
  wired = true;
  window.addEventListener('keydown', onKey);
  listen.onChange(() => { for (const ref of boxes) ref.deref()?.sync(); });
}
