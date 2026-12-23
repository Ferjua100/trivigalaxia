// TriviGalaxia — grabar, preparar y subir un sonido del profe para una pregunta (docs/SONIDO.md §5). Sin pantallas.
//
//   const mic = await openMic()                   pide el micrófono (lanza SoundError con un mensaje para enseñar)
//   mic.level()                                   0..1, lo que se oye ahora mismo (para la onda)
//   const file = await mic.record(ms)             graba hasta mic.stop() o hasta `ms`; suelta el micrófono al acabar
//   mic.close()                                   lo suelta ya: se puede llamar siempre, las veces que haga falta
//   const samples = await readSound(file)         un archivo de audio (o lo grabado) → muestras mono de 16 kHz
//   const clip = polish(samples, from)            los 12 s desde `from` (s), sin silencios en los bordes y con buen volumen
//   const blob = wavOf(clip)                      WAV mono de 16 bits: el único formato que admite el servidor y que suena en todos
//   const sound = await uploadSound(ctx, blob, signal)   → { ref: 'audio:…', src, ms }
//
// Todo pasa en el navegador: solo sale de él el trozo que se va a oír, sin los datos que lleve el archivo.

import { SOUND_LIMITS } from '/shared/sounds.js';

export const RATE = SOUND_LIMITS.sampleRate;
export const MAX_SECONDS = SOUND_LIMITS.maxMs / 1000;
const MIN_SECONDS = 0.3;
const FILE_BYTES = 40 * 1024 * 1024;
const FILE_SECONDS = 10 * 60;                    // abrir algo más largo puede dejar sin memoria a una tableta
const WORK_RATE = 3 * RATE;                      // 48 kHz: Safari no abre audio a 16 kHz, así que se baja aquí, de tres en tres
const QUIET = 0.01, EDGE = 0.12;                 // por debajo no hay nada que oír; aire que se deja en los bordes (s)
const LOUDNESS = 0.14, MAX_GAIN = 12;            // volumen medio que se busca y cuánto se puede subir una grabación floja

/** Error con un mensaje listo para enseñar al profe. */
export class SoundError extends Error {
  constructor(message, reason) { super(message); this.reason = reason; }
}

/* ------------------------------------------------------------------ */
/* Micrófono                                                            */
/* ------------------------------------------------------------------ */

/** ¿Se puede grabar aquí? Fuera de https (o de localhost) el navegador ni lo ofrece. */
export const canRecord = () => !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
/** 'granted' | 'denied' | 'prompt' (también si el navegador no lo dice). */
export async function micPermission() {
  try { return (await navigator.permissions.query({ name: 'microphone' })).state; } catch { return 'prompt'; }
}

async function micError(e) {
  if (e.name === 'NotFoundError' || e.name === 'OverconstrainedError') return new SoundError('No encontramos ningún micrófono. Conecta uno y prueba otra vez, o sube un archivo.', 'none');
  if (e.name === 'NotAllowedError' || e.name === 'SecurityError') {
    return await micPermission() === 'denied'
      ? new SoundError('El navegador tiene bloqueado el micrófono en esta página. Toca el icono que hay junto a la dirección, permite el micrófono y prueba otra vez.', 'denied')
      : new SoundError('Para grabar hace falta el micrófono. Prueba otra vez y elige «Permitir».', 'denied');
  }
  return new SoundError('No hemos podido usar el micrófono. Puede que lo tenga ocupado otro programa: ciérralo y prueba otra vez.', 'busy');
}

export async function openMic() {
  if (!canRecord()) throw new SoundError('Este navegador no deja grabar en esta página. Puedes subir un archivo.', 'unsupported');
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); } catch (e) { throw await micError(e); }
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  ctx.createMediaStreamSource(stream).connect(analyser);
  const wave = new Uint8Array(analyser.fftSize);
  let recorder = null, closed = false;
  const mic = {
    level() {
      analyser.getByteTimeDomainData(wave);
      return Math.min(1, wave.reduce((max, v) => Math.max(max, Math.abs(v - 128)), 0) / 128);
    },
    record(ms) {
      return new Promise((resolve, reject) => {
        const parts = [];
        recorder = new MediaRecorder(stream);
        recorder.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
        recorder.onerror = () => { mic.close(); reject(new SoundError('La grabación se ha cortado. Prueba otra vez.', 'busy')); };
        recorder.onstop = () => { clearTimeout(timer); mic.close(); resolve(new Blob(parts, { type: recorder.mimeType })); };
        const timer = setTimeout(() => mic.stop(), ms);
        recorder.start();
      });
    },
    stop() { if (recorder?.state === 'recording') recorder.stop(); },
    close() {
      if (closed) return;
      closed = true;
      for (const track of stream.getTracks()) track.stop();        // se apaga la luz del micrófono
      ctx.close().catch(() => {});
      if (recorder?.state === 'recording') recorder.stop();
    },
  };
  return mic;
}

/* ------------------------------------------------------------------ */
/* De un archivo a las muestras                                         */
/* ------------------------------------------------------------------ */

/** ¿Es un archivo de sonido? (algunos llegan sin tipo) */
export const isSoundFile = (file) => !!file && (/^(audio|video)\//.test(file.type) || /\.(mp3|wav|ogg|oga|opus|m4a|aac|flac|webm|mp4)$/i.test(file.name ?? ''));
export const soundFrom = (data) => [...(data?.files ?? [])].find(isSoundFile) ?? null;

const CANT_OPEN = 'No hemos podido abrir ese archivo. Prueba con un MP3, un WAV o un M4A.';

/** Lo que dura, en segundos, sin abrirlo entero (NaN si no lo dice). */
function lengthOf(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file), node = new Audio();
    const done = (value) => { clearTimeout(timer); URL.revokeObjectURL(url); node.removeAttribute('src'); resolve(value); };
    const timer = setTimeout(() => done(NaN), 4000);
    node.preload = 'metadata';
    node.onloadedmetadata = () => done(Number.isFinite(node.duration) ? node.duration : NaN);
    node.onerror = () => done(NaN);
    node.src = url;
  });
}

export async function readSound(file) {
  if (!isSoundFile(file)) throw new SoundError('Eso no es un sonido. Elige un archivo de audio.');
  if (file.size > FILE_BYTES) throw new SoundError('Ese archivo pesa muchísimo (más de 40 MB). Prueba con uno más corto.');
  if (await lengthOf(file) > FILE_SECONDS) throw new SoundError('Ese archivo dura más de 10 minutos. Prueba con uno más corto.');
  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  let buffer;
  try { buffer = await new Offline(1, 1, WORK_RATE).decodeAudioData(await file.arrayBuffer()); } catch { throw new SoundError(CANT_OPEN); }
  if (!buffer?.length) throw new SoundError(CANT_OPEN);
  // Un solo canal y sin los agudos que no caben en 16 kHz (si no, silbarían).
  const work = new Offline(1, Math.max(3, Math.ceil(buffer.duration * WORK_RATE)), WORK_RATE);
  const source = work.createBufferSource();
  source.buffer = buffer;
  const filters = [0.54, 1.31].map((q) => { const f = work.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 7000; f.Q.value = 20 * Math.log10(q); return f; });
  source.connect(filters[0]).connect(filters[1]).connect(work.destination);
  source.start();
  const wide = (await work.startRendering()).getChannelData(0);
  return Float32Array.from({ length: Math.floor(wide.length / 3) }, (_, i) => wide[i * 3]);
}

/* ------------------------------------------------------------------ */
/* Recortar, igualar el volumen y convertir                             */
/* ------------------------------------------------------------------ */

const peakOf = (samples) => samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0);

export function polish(samples, from = 0) {
  const start = Math.round(from * RATE), piece = samples.subarray(start, start + MAX_SECONDS * RATE);
  const peak = peakOf(piece);
  if (peak < QUIET) throw new SoundError('No se oye nada. Acércate al micrófono o prueba con otro sonido.', 'silent');
  const heard = Math.max(QUIET, peak * 0.05);
  const loud = (v) => Math.abs(v) >= heard;
  const edge = Math.round(EDGE * RATE);
  const clip = piece.slice(Math.max(0, piece.findIndex(loud) - edge), piece.findLastIndex(loud) + 1 + edge);
  if (clip.length < MIN_SECONDS * RATE) throw new SoundError('Es demasiado corto: casi no daría tiempo a oírlo.', 'short');
  // Volumen: el de los trozos en los que suena algo, para que las pausas no cuenten.
  let sum = 0, n = 0;
  for (const v of clip) if (loud(v)) { sum += v * v; n++; }
  const gain = Math.min(LOUDNESS / Math.sqrt(sum / n), 0.95 / peak, MAX_GAIN);
  const fade = Math.min(Math.round(0.01 * RATE), clip.length >> 1);                   // sin chasquidos al empezar ni al cortar
  return clip.map((v, i) => v * gain * Math.min(1, i / fade, (clip.length - 1 - i) / fade));
}

/** `count` alturas (0..1) para dibujar la onda. */
export function peaks(samples, count) {
  const step = samples.length / count;
  const list = Array.from({ length: count }, (_, i) => peakOf(samples.subarray(Math.floor(i * step), Math.max(Math.floor(i * step) + 1, Math.floor((i + 1) * step)))));
  const top = Math.max(...list, 0.001);
  return list.map((v) => v / top);
}

export function wavOf(samples) {
  const size = samples.length * 2, view = new DataView(new ArrayBuffer(44 + size));
  const text = (at, s) => [...s].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF'); view.setUint32(4, 36 + size, true); text(8, 'WAVEfmt '); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true); text(36, 'data'); view.setUint32(40, size, true);
  samples.forEach((v, i) => view.setInt16(44 + i * 2, Math.round(Math.min(1, Math.max(-1, v)) * 32767), true));
  return new Blob([view], { type: 'audio/wav' });
}

/** Lo sube. Los errores del servidor (sin sitio, demasiados seguidos…) llegan con su mensaje. */
export async function uploadSound(ctx, blob, signal) {
  const { sound } = await ctx.api.post('/custom-sounds', blob, { headers: { 'Content-Type': 'audio/wav' }, timeout: 45_000, signal, silent429: true });
  return sound;
}
