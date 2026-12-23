// TriviGalaxia — «Poner un sonido»: el diálogo del editor para grabar la voz, subir un archivo o elegir un sonido del juego.
//
//   openSoundPicker(ctx, { onPick(sound), file })     sound = { ref, src, ms, name }  (name: null si es grabado o subido)
//
// Grabar y subir acaban en el mismo sitio (Clip): se ve la onda, se oye y se decide. El micrófono solo está encendido mientras se
// graba: se apaga al parar, al cambiar de pestaña y al cerrar el diálogo. El sonido se prepara en paquetes/sonido.js.

import { h, fx } from '/js/core/dom.js';
import { audio } from '/js/audio/engine.js';
import { listen } from '/js/core/listen.js';
import { Button, Segmented, Slider, openModal } from '/js/ui/index.js';
import { ListenButton } from '/js/ui/listen.js';   // de su archivo y no de ui/index.js: ver docs/CLIENT.md §4.10 quater
import { glyph } from '/js/ui/glyphs.js';
import { icon } from '/js/art/index.js';
import * as selector from './selector.js';   // con * y no por su nombre: una pestaña de la versión anterior puede tener en memoria el archivo de antes (docs/CLIENT.md §4.10 quater)
import * as biblioteca from './biblioteca.js';
import { Wave } from './onda.js';
import { MAX_SECONDS, RATE, SoundError, canRecord, micPermission, openMic, peaks, polish, readSound, soundFrom, uploadSound, wavOf } from './sonido.js';
import { isAbort, errorText } from './comun.js';
import * as comun from './comun.js';

const COUNTDOWN = 3;
const PROGRESS_MS = 60;                      // cada cuánto se añade una barra a la onda mientras se graba
const finePointer = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;
let lastSource = 'grabar';                   // se recuerda mientras dura la visita

const care = () => h('p.pqi__care', { role: 'note' }, icon('escudo', { size: 26 }), h('span', h('b', 'No grabes la voz de tus alumnos.'), ' Lo oye cualquiera que juegue el paquete o tenga el enlace del sonido.'));

export function openSoundPicker(ctx, { onPick, file = null }) {
  const abort = new AbortController();
  let closed = false, pane = null;
  const pick = (sound) => { listen.stop(); ctx.sfx.play('pop'); onPick(sound); modal.close('hecho'); };

  const make = {
    grabar: () => RecordPane(ctx, { signal: abort.signal, onPick: pick, toFile: () => show('archivo', { focus: true }) }),
    archivo: () => FilePane(ctx, { signal: abort.signal, onPick: pick }),
    juego: () => SoundLibrary(ctx, { onPick: pick, toRecord: () => show('grabar', { focus: true }) }),
  };
  const panes = {};
  const tabs = Segmented({
    label: 'De dónde sale el sonido', value: lastSource, fill: true, class: 'pqi__source',
    options: [{ value: 'grabar', label: 'Grabar', icon: 'microfono' }, { value: 'archivo', label: 'Subir', icon: 'subir' }, { value: 'juego', label: 'Del juego', icon: 'sonido-on' }],
    onChange: (v) => show(v),
  });
  const host = h('div.pqi__pane');
  function show(next, { focus = false } = {}) {
    if (pane && panes[next] !== pane) pane.leave?.();
    listen.stop();
    lastSource = next;
    if (tabs.value !== next) tabs.setValue(next);
    pane = panes[next] ??= make[next]();
    host.replaceChildren(pane);
    if (focus) pane.focusFirst();
  }

  const modal = openModal({
    title: 'Sonido de la pregunta', size: 'xl', align: 'left', class: 'pqi-modal pqs-modal',
    content: h('div.pqi', tabs, host),
    onClose: release,
  });
  /** El micrófono se suelta al momento, sin esperar a que acabe la animación de cierre. */
  function release() {
    if (closed) return;
    closed = true;
    abort.abort(); listen.stop(); audio.hush(1);
    for (const p of Object.values(panes)) p.destroy?.();
  }
  const { close } = modal;
  modal.close = (result) => { release(); return close(result); };
  window.addEventListener('pagehide', release, { signal: abort.signal });

  function take(f) {
    show('archivo'); pane.open(f);
  }
  modal.backdrop.addEventListener('dragover', (e) => { e.preventDefault(); modal.el.classList.add('is-over'); });
  modal.backdrop.addEventListener('dragleave', (e) => { if (!modal.backdrop.contains(e.relatedTarget)) modal.el.classList.remove('is-over'); });
  modal.backdrop.addEventListener('drop', (e) => {
    e.preventDefault(); modal.el.classList.remove('is-over');
    if (e.dataTransfer.files.length) take(soundFrom(e.dataTransfer) ?? e.dataTransfer.files[0]);
  });

  show(file ? 'archivo' : lastSource, { focus: true });
  if (file) take(file);
  return modal;
}

/* ================================================================== */
/* Lo común a grabar y subir: el hueco, los avisos y «¿Vale así?»       */
/* ================================================================== */

/** Un hueco que va cambiando de cara. show(...nodos) · wait(texto) · fail(error) · clip(muestras, { again }) */
function Stage(ctx, { signal, onPick, cls }) {
  const problem = h('p.pqi__problem', { role: 'alert', hidden: true });
  const stage = h('div.pqi__stage', { tabindex: '-1' });
  const el = h('div', { class: ['pqi__photo', cls] }, stage, problem, care());
  let raf = 0;

  el.show = (...nodes) => { cancelAnimationFrame(raf); listen.stop(); problem.hidden = true; stage.replaceChildren(...nodes); };
  /** Al quitar los botones el foco se queda en el diálogo (si no, Escape y el tabulador dejarían de funcionar). */
  el.wait = (text) => { el.show(h('div.pqi__busy', { role: 'status' }, h('span.pqi__bar', { aria: { hidden: 'true' } }), text)); stage.focus({ preventScroll: true }); };
  el.fail = (e) => {
    problem.replaceChildren(glyph('warn'), h('span', e instanceof SoundError || typeof e === 'string' ? e.message ?? e : errorText(ctx, e)));
    problem.hidden = false;
    ctx.sfx.play('error'); fx.wiggle(problem);
  };

  /** Oírlo, elegir el trozo si es largo, y usarlo. `again`: botón para empezar de nuevo. Lanza SoundError si no se oye nada. */
  el.clip = (samples, { again, use = 'Usar este sonido' }) => {
    const seconds = samples.length / RATE, long = seconds > MAX_SECONDS;
    let from = long ? firstHeard(samples) : 0, clip = null, url = null;
    const wave = Wave();
    const length = h('span.pqs__time');
    const hear = ListenButton({ label: 'Oírlo', size: 'md' });
    function cut() {
      clip = polish(samples, from);
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(wavOf(clip));
      hear.setSrc(url);
      length.textContent = long ? `Se oirán ${comun.secondsText(clip.length / RATE)} de los ${clock(seconds)} que dura el archivo` : comun.secondsText(clip.length / RATE);
      if (long) wave.range = [from / seconds, (from + MAX_SECONDS) / seconds]; else wave.set(peaks(clip, 120));
    }
    if (long) wave.set(peaks(samples, 240));
    const start = !long ? null : Slider({
      label: '¿Desde dónde empieza?', min: 0, max: Math.floor(seconds - MAX_SECONDS), step: 0.5, value: from, format: clock, class: 'pqs__from',
      onInput: (v) => { from = v; wave.range = [v / seconds, (v + MAX_SECONDS) / seconds]; listen.stop(); },
      onChange: (v) => { from = v; try { cut(); useBtn.setDisabled(false); problem.hidden = true; } catch (e) { hear.setSrc(null); useBtn.setDisabled(true); el.fail(e); } },
    });
    const useBtn = Button({ label: use, icon: 'check', variant: 'primary', attrs: { 'data-pqs': 'usar' }, onClick: async () => {
      const face = [...stage.childNodes];
      el.wait('Guardando el sonido…');
      try {
        const sound = await uploadSound(ctx, wavOf(clip), signal);
        if (!signal.aborted) onPick({ ...sound, name: null });
      } catch (e) {
        if (isAbort(e) || signal.aborted) return;
        el.show(...face); follow();                              // sigue ahí: se reintenta con el mismo botón
        el.fail(e); useBtn.focus();
      }
    } });
    /** La onda se va llenando mientras suena. */
    function follow() {
      raf = requestAnimationFrame(follow);
      if (!long) wave.progress = hear.isPlaying() ? listen.progress : null;
    }
    cut();
    signal.addEventListener('abort', () => URL.revokeObjectURL(url));
    el.show(h('div.pqs__clip', h('div.pqs__screen', wave, length), start, h('div.pqi__buttons', hear, useBtn, again)));
    follow();
    useBtn.focus({ preventScroll: true });
  };
  signal.addEventListener('abort', () => cancelAnimationFrame(raf));
  return el;
}

/** En un archivo largo, el segundo en el que empieza a sonar algo. */
function firstHeard(samples) {
  const at = samples.findIndex((v) => Math.abs(v) > 0.02) / RATE;
  return Math.max(0, Math.min(Math.floor(at * 2) / 2, Math.floor(samples.length / RATE - MAX_SECONDS)));
}

const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/* ================================================================== */
/* Grabar                                                               */
/* ================================================================== */

function RecordPane(ctx, { signal, onPick, toFile }) {
  const el = Stage(ctx, { signal, onPick, cls: 'pqs__record' });
  let mic = null, turn = 0, focusOn = null;
  const quiet = () => { turn++; mic?.close(); mic = null; audio.hush(1); };
  const another = () => Button({ label: 'Subir un archivo', icon: 'subir', variant: 'secondary', onClick: toFile });

  /** Antes de grabar: qué va a pasar. Se explica el permiso solo si el navegador lo va a pedir. */
  function ready() {
    const start = focusOn = Button({ label: 'Grabar', icon: 'microfono', size: 'lg', variant: 'primary', sound: false, attrs: { 'data-pqs': 'grabar' }, onClick: () => begin() });
    const ask = h('p', 'El navegador te pedirá permiso para usar el micrófono: elige ', h('b', '«Permitir»'), '. Solo se enciende mientras grabas.');
    ask.hidden = true;
    el.show(h('div.pqi__drop.pqs__ready', icon('microfono', { size: 72 }), h('p.pqs__lead', `Graba tu voz o un sonido de hasta ${MAX_SECONDS} segundos.`), ask, h('div.pqi__buttons', start)));
    micPermission().then((state) => { ask.hidden = state === 'granted'; });
  }
  function noMic(e) {
    focusOn = Button({ label: 'Probar otra vez', icon: 'recargar', variant: 'primary', attrs: { 'data-pqs': 'grabar' }, onClick: () => begin() });
    el.show(h('div.pqi__drop.pqs__ready', icon('microfono', { size: 72 }), h('div.pqi__buttons', e.reason === 'unsupported' ? null : focusOn, another())));
    el.fail(e);
    el.querySelector('.pqi__buttons button').focus({ preventScroll: true });
  }

  async function begin() {
    quiet();
    listen.stop(); ctx.tts.cancel();
    const mine = turn, gone = () => mine !== turn || signal.aborted;
    el.wait('Esperando al micrófono… Si el navegador te pregunta, elige «Permitir».');
    let opened;
    try { opened = await openMic(); } catch (e) { if (!gone()) noMic(e); return; }
    if (gone()) { opened.close(); return; }
    mic = opened;
    audio.hush(0);                                          // que la música no se cuele en la grabación
    if (!await countdown(gone)) return;
    const file = await recording(gone);
    audio.hush(1);
    if (!file || gone()) return;
    mic = null;
    el.wait('Preparando el sonido…');
    try {
      const samples = await readSound(file);
      if (gone()) return;
      el.clip(samples.subarray(0, MAX_SECONDS * RATE), { again: Button({ label: 'Grabar otra vez', icon: 'recargar', variant: 'ghost', attrs: { 'data-pqs': 'otra' }, onClick: () => begin() }) });
    } catch (e) {
      if (gone()) return;
      ready(); el.fail(e instanceof SoundError ? e : new SoundError('Algo ha fallado con la grabación. Prueba otra vez.')); focusOn.focus();
    }
  }

  async function countdown(gone) {
    const n = h('span.pqs__count', { role: 'status' });
    const cancel = Button({ label: 'Cancelar', variant: 'ghost', onClick: () => { quiet(); ready(); focusOn.focus(); } });
    el.show(h('div.pqi__drop.pqs__live', n, h('p', 'Prepárate…'), h('div.pqi__buttons', cancel)));
    cancel.focus({ preventScroll: true });
    for (let i = COUNTDOWN; i > 0; i--) {
      n.textContent = String(i);
      fx.popIn(n, { duration: 260 });
      ctx.sfx.play('countdown', { n: i });
      await new Promise((r) => { setTimeout(r, 800); });
      if (gone()) return false;
    }
    return true;
  }

  async function recording(gone) {
    const wave = Wave(), time = h('span.pqs__time');
    const stop = Button({ label: 'Parar', icon: 'square', size: 'lg', variant: 'danger', sound: false, attrs: { 'data-pqs': 'parar' }, onClick: () => mic?.stop() });
    el.show(h('div.pqi__drop.pqs__live.is-recording', h('p.pqs__rec', { role: 'status' }, h('i', { aria: { hidden: 'true' } }), 'Grabando'), h('div.pqs__screen', wave, time), h('div.pqi__buttons', stop)));
    stop.focus({ preventScroll: true });
    const live = mic, began = performance.now();
    const tick = () => {
      const s = Math.min(MAX_SECONDS, (performance.now() - began) / 1000);
      time.textContent = `${s.toFixed(1).replace('.', ',')} segundos de ${MAX_SECONDS}`;
      time.classList.toggle('is-ending', s > MAX_SECONDS - 3);
      wave.push(Math.min(1, live.level() * 1.6));
    };
    const timer = setInterval(tick, PROGRESS_MS);
    tick();
    try { return await live.record(MAX_SECONDS * 1000); } catch (e) { if (!gone()) noMic(e); return null; } finally { clearInterval(timer); }
  }

  if (canRecord()) ready(); else noMic(new SoundError('Este navegador no deja grabar en esta página. Puedes subir un archivo.', 'unsupported'));
  el.leave = () => { if (mic || el.querySelector('.pqi__busy')) { quiet(); ready(); } };
  el.destroy = quiet;
  el.focusFirst = () => requestAnimationFrame(() => (focusOn?.isConnected ? focusOn : el.querySelector('button'))?.focus());
  return el;
}

/* ================================================================== */
/* Subir un archivo                                                     */
/* ================================================================== */

function FilePane(ctx, { signal, onPick }) {
  const el = Stage(ctx, { signal, onPick, cls: 'pqs__file' });
  let turn = 0;
  const input = h('input', { type: 'file', accept: 'audio/*,.mp3,.wav,.m4a,.ogg,.aac,.flac', hidden: true });
  input.addEventListener('change', () => { const f = input.files[0]; input.value = ''; if (f) open(f); });
  el.append(input);
  const choose = Button({ label: 'Elegir un archivo', icon: 'subir', variant: 'primary', attrs: { 'data-pqs': 'elegir' }, onClick: () => input.click() });
  function ready() {
    el.show(h('div.pqi__drop', icon('sonido-on', { size: 72 }), h('p.pqs__lead', `MP3, WAV, M4A… Si dura más de ${MAX_SECONDS} segundos, eliges el trozo.`), h('div.pqi__buttons', choose),
      finePointer() ? h('p', 'También puedes arrastrarlo hasta aquí.') : null));
  }
  async function open(file) {
    const mine = ++turn;
    el.wait('Abriendo el sonido…');
    try {
      const samples = await readSound(file);
      if (mine !== turn || signal.aborted) return;
      el.clip(samples, { again: Button({ label: 'Elegir otro', variant: 'ghost', onClick: () => { ready(); choose.focus(); } }) });
    } catch (e) {
      if (mine !== turn || signal.aborted) return;
      ready(); el.fail(e); choose.focus();
    }
  }
  ready();
  el.open = open;
  el.focusFirst = () => requestAnimationFrame(() => (choose.isConnected ? choose : el.querySelector('button'))?.focus());
  return el;
}

/* ================================================================== */
/* Sonidos del juego                                                    */
/* ================================================================== */

const SOUNDS = {
  load: biblioteca.loadSounds, one: 'sonido', many: 'sonidos', title: 'Sonidos', placeholder: 'Busca: vaca, trompeta, lluvia…', other: { label: 'Grabarlo', icon: 'microfono' },
};

/** Tocar un sonido lo hace sonar y lo deja elegido; «Usar» lo pone. */
function SoundLibrary(ctx, { onPick, toRecord }) {
  let chosen = null;
  const name = h('span.pqs__chosen', { role: 'status' });
  const use = Button({ label: 'Usar este sonido', icon: 'check', variant: 'primary', disabled: true, attrs: { 'data-pqs': 'usar' }, onClick: () => onPick({ ref: chosen.ref, src: chosen.src, ms: chosen.ms, name: chosen.name }) });
  const pane = selector.LibraryPane(ctx, { kind: SOUNDS, toOther: toRecord, item: (it) => {
    const card = h('button.pqi__item.pqs__item', { type: 'button', tabindex: '-1', dataset: { ref: it.ref }, aria: { pressed: String(chosen?.ref === it.ref) }, 'on:click': () => {
      if (listen.is(it.ref)) { listen.stop(); return; }
      chosen = it;
      paint();
      use.setDisabled(false);
      name.replaceChildren(h('b', it.name), ` · ${comun.secondsText(it.ms / 1000)}`);
      listen.play(it.src, { key: it.ref }).then((how) => { if (how === 'broken') name.replaceChildren('No hemos podido oír ese sonido.'); });
    } }, h('span.pqs__item-art', icon('sonido-on', { size: null })), h('span.pqi__item-name', it.name));
    return card;
  } });
  const paint = () => {
    for (const card of pane.querySelectorAll('.pqs__item')) {
      card.setAttribute('aria-pressed', String(card.dataset.ref === chosen?.ref));
      card.classList.toggle('is-playing', listen.is(card.dataset.ref));
    }
  };
  const off = listen.onChange(paint);
  name.textContent = 'Toca uno para oírlo.';
  const el = h('div.pqs__library', pane, h('div.pqs__foot', name, use));
  el.focusFirst = pane.focusFirst;
  el.destroy = () => { off(); pane.destroy(); };
  return el;
}
