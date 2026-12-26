// TriviGalaxia — lectura en voz alta con SpeechSynthesis (voz es-ES si existe, algo lenta).
//
//   import { tts } from '/js/core/tts.js';
//   tts.speak('¿Cuántas patas tiene una araña?');          // solo habla si el ajuste «voz» está activo
//   tts.speak(texto, { force: true });                      // habla aunque el ajuste esté apagado (botón 🔊)
//   tts.speakQuestion(pregunta, ['Seis', 'Ocho', ...]);     // lee enunciado y opciones «Uno: ..., Dos: ...»
//   tts.speakFormat(q);                                     // unir, ordenar y escribir: enunciado y tarjetas; tocar el mapa: solo el enunciado
//   tts.cancel();                                           // el router lo llama al cambiar de pantalla

import { prefs } from './store.js';

const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
let voice = null;
let voicesLoaded = false;
const listeners = new Set();
let speaking = false;

function pickVoice() {
  if (!synth) return null;
  const all = synth.getVoices?.() ?? [];
  if (!all.length) return null;
  voicesLoaded = true;
  const score = (v) => {
    const lang = (v.lang || '').toLowerCase().replace('_', '-');
    let sc = 0;
    if (lang === 'es-es') sc += 100; else if (lang.startsWith('es')) sc += 60; else return -1;
    if (/google|natural|neural|premium|enhanced|mónica|monica|elvira|helena|laura/i.test(v.name)) sc += 10;
    if (v.localService) sc += 3;
    return sc;
  };
  const best = all.map((v) => [score(v), v]).filter(([sc]) => sc >= 0).sort((a, b) => b[0] - a[0])[0];
  return best ? best[1] : null;
}

if (synth) {
  voice = pickVoice();
  synth.addEventListener?.('voiceschanged', () => { voice = pickVoice(); });
  // Algunos navegadores siguen hablando al recargar o al ocultar la pestaña
  window.addEventListener('pagehide', () => synth.cancel());
}

function setSpeaking(v) {
  if (speaking === v) return;
  speaking = v;
  for (const fn of [...listeners]) { try { fn(v); } catch { /* */ } }
}

const NUMBER_WORDS = ['Uno', 'Dos', 'Tres', 'Cuatro'];
const SHAPE_WORDS = ['Triángulo', 'Rombo', 'Círculo', 'Cuadrado'];           // las de los botones (ANSWER_SHAPE_NAMES, ui/glyphs.js)

export const tts = {
  /** ¿El navegador puede hablar? */
  get supported() { return !!synth && typeof SpeechSynthesisUtterance !== 'undefined'; },
  /** ¿Está activado el ajuste «leer en voz alta»? */
  get enabled() { return !!prefs.get('voice'); },
  get speaking() { return speaking; },
  /** ¿Hay voz en español instalada? (si no, se usa la predeterminada con lang es-ES) */
  get hasSpanishVoice() { if (!voicesLoaded) voice = pickVoice(); return !!voice; },

  /**
   * Lee un texto. opts: { force=false, interrupt=true, rate=0.92, pitch=1.05, onEnd }.
   * Devuelve true si empezó a hablar.
   */
  speak(text, opts = {}) {
    if (!this.supported) return false;
    if (!opts.force && !this.enabled) return false;
    const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
    if (!clean) return false;
    // Todo dentro del try: hay navegadores y voces que fallan al cancelar, al asignar la voz o al empezar. Leer es una ayuda:
    // si falla, no se oye, pero quien llama sigue (una partida no se puede quedar parada por la voz).
    try {
      if (opts.interrupt !== false) synth.cancel();
      if (!voice) voice = pickVoice();
      const u = new SpeechSynthesisUtterance(clean);
      u.lang = voice?.lang || 'es-ES';
      if (voice) { try { u.voice = voice; } catch { voice = null; } }
      u.rate = opts.rate ?? 0.92;
      u.pitch = opts.pitch ?? 1.05;
      u.volume = Math.min(1, Math.max(0, opts.volume ?? 1));
      u.onstart = () => setSpeaking(true);
      u.onend = () => { setSpeaking(synth.speaking && synth.pending); opts.onEnd?.(); };
      u.onerror = () => setSpeaking(false);
      synth.speak(u);
    } catch { return false; }
    return true;
  },

  /**
   * Lee una pregunta y sus opciones con pausas naturales. Las opciones se nombran como las ve y las pulsa el niño:
   * por su número (teclas 1-4 y forma ▲◆●■), nunca con letras que no están en pantalla. Verdadero/falso se lee tal cual.
   * Con { shapes: true } se nombra la forma que lleva cada botón («Triángulo: 306»): con números, «Uno: 306» se confunde con la cuenta.
   * Con { pictures: true } las respuestas son dibujos: no se leen (darían la solución), se invita a mirarlas.
   */
  speakQuestion(question, options = [], opts = {}) {
    if (opts.pictures) return this.speak(`${question} ... Mira las imágenes.`, opts);
    const parts = [question];
    const list = (options ?? []).map((o) => String(o ?? '').trim()).filter(Boolean);
    const tf = list.length === 2 && /^verdadero$/i.test(list[0]) && /^falso$/i.test(list[1]);
    if (tf) parts.push('¿Verdadero o falso?');
    else if (list.length === 1) parts.push(list[0]);
    else list.forEach((o, i) => parts.push(`${(opts.shapes ? SHAPE_WORDS : NUMBER_WORDS)[i] ?? i + 1}: ${o.replace(/[.!?…]+$/, '')}.`));
    return this.speak(parts.join(' ... '), opts);
  },

  /**
   * Lee una pregunta de unir, ordenar o escribir con sus tarjetas. De las que llevan dibujo no se dice el nombre (a veces da la
   * respuesta): se invita a mirarlas.
   */
  speakFormat(q, opts = {}) {
    if (['tap', 'clock', 'pay'].includes(q.t)) return this.speak(q.q, opts);         // en el mapa, el reloj y el monedero no hay nada que leer sin decir la respuesta
    const end = (t) => String(t).replace(/[.!?…]+$/, '');
    const list = (cards, lead) => ((cards ?? []).some((c) => c.image) ? `${lead} hay dibujos: míralos bien.` : `${lead}: ${(cards ?? []).map((c) => end(c.text)).join(', ')}.`);
    const parts = [q.q];
    if (q.t === 'match') parts.push(list(q.left, 'A la izquierda'), list(q.right, 'A la derecha'));
    else if (q.t === 'order') parts.push(list(q.items, 'En las tarjetas'));
    else parts.push(q.kind === 'number' ? 'Escribe el número.' : 'Escribe la palabra.');
    return this.speak(parts.join(' ... '), opts);
  },

  /** Calla ya. */
  cancel() {
    if (!synth) return;
    try { synth.cancel(); } catch { /* */ }
    setSpeaking(false);
  },

  /** fn(hablando: boolean) cuando empieza/termina. Devuelve cancelación. */
  onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
};
