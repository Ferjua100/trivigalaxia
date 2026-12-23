// Sonidos que suben los profes (docs/SONIDO.md §5): comprueba que los bytes son de verdad un WAV mono de 16 kHz y 16 bits y
// vuelve a montar el archivo SOLO con la cabecera mínima y las muestras. Se pierden autor, fecha, programa y cualquier cosa
// pegada en otro trozo. Funciones puras, sin dependencias.
import { SOUND_LIMITS } from '../../shared/sounds.js';
import { errors } from './errors.js';

const HEADER_BYTES = 44;
const BYTES_PER_SAMPLE = 2;
const BYTES_PER_MS = (SOUND_LIMITS.sampleRate * BYTES_PER_SAMPLE) / 1000;
const METADATA_BYTES = 4096;  // lo que se admite de más en lo que llega; no se guarda
const PCM = 1;
const SILENCE = 160;          // de 32.768: por debajo no se oye nada (micrófono apagado)

export const AUDIO_LIMITS = Object.freeze({
  maxBytes: HEADER_BYTES + SOUND_LIMITS.maxMs * BYTES_PER_MS + METADATA_BYTES,
  minMs: SOUND_LIMITS.minMs,
  maxMs: SOUND_LIMITS.maxMs,
  sampleRate: SOUND_LIMITS.sampleRate,
});

const fail = (reason, message) => errors.validation(message, { field: 'sound', reason });
const wrongFormat = () => fail('sound_format', 'Ese sonido no está en el formato que usa el juego. Prueba a grabarlo o a subirlo otra vez.');
const broken = () => fail('sound_broken', 'Ese sonido está dañado o incompleto. Prueba con otro.');

/** Cabecera de 44 bytes de un WAV mono de 16 kHz y 16 bits con `size` bytes de muestras. */
export function wavHeader(size) {
  const { sampleRate } = SOUND_LIMITS;
  const header = Buffer.alloc(HEADER_BYTES);
  header.write('RIFF', 0, 'latin1');
  header.writeUInt32LE(HEADER_BYTES - 8 + size, 4);
  header.write('WAVEfmt ', 8, 'latin1');
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(PCM, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * BYTES_PER_SAMPLE, 28);
  header.writeUInt16LE(BYTES_PER_SAMPLE, 32);
  header.writeUInt16LE(BYTES_PER_SAMPLE * 8, 34);
  header.write('data', 36, 'latin1');
  header.writeUInt32LE(size, 40);
  return header;
}

/** ¿El trozo «fmt » dice exactamente mono, 16 kHz y 16 bits, y sus cuentas cuadran? */
const isOurFormat = (fmt) => fmt.length >= 16 && fmt.readUInt16LE(0) === PCM && fmt.readUInt16LE(2) === 1
  && fmt.readUInt32LE(4) === SOUND_LIMITS.sampleRate && fmt.readUInt32LE(8) === SOUND_LIMITS.sampleRate * BYTES_PER_SAMPLE
  && fmt.readUInt16LE(12) === BYTES_PER_SAMPLE && fmt.readUInt16LE(14) === BYTES_PER_SAMPLE * 8;

/** Las muestras del archivo. Los trozos tienen que encajar uno detrás de otro hasta el último byte. */
function samplesOf(buf) {
  if (buf.length < 12 || buf.toString('latin1', 0, 4) !== 'RIFF' || buf.toString('latin1', 8, 12) !== 'WAVE') throw wrongFormat();
  if (buf.readUInt32LE(4) !== buf.length - 8) throw broken();
  let hasFormat = false, data = null;
  for (let at = 12; at < buf.length;) {
    if (at + 8 > buf.length) throw broken();
    const id = buf.toString('latin1', at, at + 4), size = buf.readUInt32LE(at + 4), from = at + 8;
    if (from + size > buf.length) throw broken();
    if (id === 'fmt ') {
      if (hasFormat) throw broken();
      if (!isOurFormat(buf.subarray(from, from + size))) throw wrongFormat();
      hasFormat = true;
    } else if (id === 'data') {
      if (!hasFormat || data) throw broken();
      data = buf.subarray(from, from + size);
    }
    at = from + size + (size % 2); // los trozos de tamaño impar llevan un byte de relleno
    if (at > buf.length) throw broken();
  }
  if (!data || data.length % BYTES_PER_SAMPLE) throw broken();
  return data;
}

function isSilent(data) {
  for (let at = 0; at < data.length; at += BYTES_PER_SAMPLE) if (Math.abs(data.readInt16LE(at)) > SILENCE) return false;
  return true;
}

/**
 * @param {Buffer} buf lo que ha llegado
 * @returns {{ data: Buffer, ms: number }} el WAV limpio y lo que dura. Lanza 'validation' (details: { field: 'sound', reason })
 */
export function cleanSound(buf) {
  const samples = samplesOf(buf);
  const ms = Math.round(samples.length / BYTES_PER_MS);
  const { minMs, maxMs } = SOUND_LIMITS;
  if (ms < minMs) throw fail('sound_length', 'Ese sonido es demasiado corto: no da tiempo a oír nada.');
  if (samples.length > maxMs * BYTES_PER_MS) throw fail('sound_length', `El sonido puede durar como mucho ${maxMs / 1000} segundos (dura ${(ms / 1000).toFixed(1).replace('.', ',')}).`);
  if (isSilent(samples)) throw fail('sound_silent', 'En ese sonido no se oye nada. Comprueba el micrófono y vuelve a grabarlo.');
  return { data: Buffer.concat([wavHeader(samples.length), samples]), ms };
}
