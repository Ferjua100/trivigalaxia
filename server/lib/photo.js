// Fotos que suben los profes (docs/IMAGENES.md §4): comprueba que los bytes son de verdad un JPEG o un WebP fijo, lee sus
// dimensiones reales y vuelve a montar el archivo SOLO con lo que hace falta para pintarlo. Se pierden EXIF (lleva la
// ubicación), XMP, comentarios, miniaturas y cualquier cosa pegada detrás del final. Funciones puras, sin dependencias.
import { errors } from './errors.js';

export const PHOTO_LIMITS = Object.freeze({ maxBytes: 150 * 1024, minSide: 32, maxSide: 1600 });
const MAX_SCANS = 30; // un JPEG progresivo normal tiene unas 10 pasadas; con cientos se atasca el navegador

const fail = (reason, message) => errors.validation(message, { field: 'image', reason });
const wrongFormat = () => fail('image_format', 'Solo valen fotos JPEG o WebP. Prueba con otra.');
const broken = () => fail('image_broken', 'Esa foto está dañada o incompleta. Prueba con otra.');

function checkSize(w, h) {
  const { minSide, maxSide } = PHOTO_LIMITS;
  if (Math.min(w, h) < minSide || Math.max(w, h) > maxSide) {
    throw fail('image_size', `Cada lado de la foto tiene que medir entre ${minSide} y ${maxSide} píxeles (mide ${w} × ${h}).`);
  }
  return { w, h };
}

// ───────────────────────── JPEG ─────────────────────────

const [SOI, EOI, SOS, DQT, DHT, DRI, APP0, APP14, COM] = [0xd8, 0xd9, 0xda, 0xdb, 0xc4, 0xdd, 0xe0, 0xee, 0xfe];
const FRAMES = new Set([0xc0, 0xc1, 0xc2]); // normal, extendido y progresivo: los que pintan los navegadores
const JFIF = Buffer.from('ffe000104a46494600010100000100010000', 'hex'); // cabecera JFIF limpia, sin miniatura

/** ¿Las tablas llenan el segmento justo, sin nada de sobra? `sizeOf(posición)` = bytes de la tabla que empieza ahí, o NaN. */
function tablesFit(segment, sizeOf) {
  let at = 2;
  while (at < segment.length) at += sizeOf(at);
  return at === segment.length;
}
const quantSize = (s) => (at) => (s[at] >> 4 <= 1 && (s[at] & 15) <= 3 ? 1 + 64 * (1 + (s[at] >> 4)) : NaN);
const huffmanSize = (s) => (at) => (at + 17 <= s.length ? 17 + s.subarray(at + 1, at + 17).reduce((sum, n) => sum + n, 0) : NaN);

/** Dónde termina la imagen comprimida que empieza en `from`: en la primera marca que no sea de relleno ni de reinicio. */
function endOfScan(buf, from) {
  for (let at = buf.indexOf(0xff, from); at >= 0 && at + 1 < buf.length; at = buf.indexOf(0xff, at + 1)) {
    const next = buf[at + 1];
    if (next !== 0x00 && next !== 0xff && !(next >= 0xd0 && next <= 0xd7)) return at;
  }
  throw broken();
}

function cleanJpeg(buf) {
  const out = [Buffer.from([0xff, SOI])];
  let at = 2;
  let size = null;
  let components = 0;
  let scans = 0;
  for (;;) {
    if (buf[at] !== 0xff) throw broken();
    while (buf[at] === 0xff) at += 1;
    const marker = buf[at];
    at += 1;
    if (marker === EOI) {
      if (!scans) throw broken();
      out.push(Buffer.from([0xff, EOI]));
      return { type: 'image/jpeg', data: Buffer.concat(out), ...size };
    }
    const length = at + 2 <= buf.length ? buf.readUInt16BE(at) : 0;
    if (length < 2 || at + length > buf.length) throw broken();
    const segment = buf.subarray(at, at + length);
    at += length;
    if (marker === COM || (marker >= APP0 && marker <= 0xef)) {
      if (marker === APP0 && segment.toString('latin1', 2, 7) === 'JFIF\0') out.push(JFIF);
      // La marca de Adobe dice cómo están guardados los colores: sin ella, algunas fotos se verían verdes.
      if (marker === APP14 && length === 14 && segment.toString('latin1', 2, 7) === 'Adobe') out.push(Buffer.from([0xff, APP14]), segment);
      continue;
    }
    if (FRAMES.has(marker)) {
      components = segment[7];
      if (size || length !== 8 + 3 * components || segment[2] !== 8) throw broken();
      if (components !== 1 && components !== 3) throw fail('image_format', 'Esa foto está preparada para imprenta (CMYK). Guárdala en color normal y vuelve a probar.');
      size = checkSize(segment.readUInt16BE(5), segment.readUInt16BE(3));
    } else if (marker === SOS) {
      scans += 1;
      if (!size || scans > MAX_SCANS || !(segment[2] >= 1 && segment[2] <= components) || length !== 6 + 2 * segment[2]) throw broken();
    } else if (marker === DQT ? !tablesFit(segment, quantSize(segment)) : marker === DHT ? !tablesFit(segment, huffmanSize(segment)) : marker !== DRI || length !== 4) {
      throw broken();
    }
    out.push(Buffer.from([0xff, marker]), segment);
    if (marker === SOS) {
      const end = endOfScan(buf, at);
      out.push(buf.subarray(at, end));
      at = end;
    }
  }
}

// ───────────────────────── WebP ─────────────────────────

/** Trozos { id, data } de un WebP, hasta donde dice su cabecera. */
function webpChunks(buf) {
  const end = 8 + buf.readUInt32LE(4);
  if (end > buf.length) throw broken();
  const chunks = [];
  for (let at = 12; at < end;) {
    if (at + 8 > end) throw broken();
    const length = buf.readUInt32LE(at + 4);
    if (at + 8 + length > end) throw broken();
    chunks.push({ id: buf.toString('latin1', at, at + 4), data: buf.subarray(at + 8, at + 8 + length) });
    at += 8 + length + (length % 2);
  }
  return chunks;
}

/** Ancho y alto de la imagen de verdad (no los que declara la cabecera extendida). */
function webpSize({ id, data }) {
  if (id === 'VP8 ') {
    if (data.length < 10) throw broken();
    const tag = data.readUIntLE(0, 3);
    if (tag & 1 || data.readUIntBE(3, 3) !== 0x9d012a || (tag >> 5) > data.length - 10) throw broken();
    return { w: data.readUInt16LE(6) & 0x3fff, h: data.readUInt16LE(8) & 0x3fff };
  }
  if (data.length < 5 || data[0] !== 0x2f) throw broken();
  const bits = data.readUInt32LE(1);
  if (bits >>> 29) throw broken();
  return { w: (bits & 0x3fff) + 1, h: ((bits >>> 14) & 0x3fff) + 1 };
}

function webpChunk(id, data) {
  const head = Buffer.alloc(8);
  head.write(id, 'latin1');
  head.writeUInt32LE(data.length, 4);
  return Buffer.concat([head, data, Buffer.alloc(data.length % 2)]);
}

function cleanWebp(buf) {
  const chunks = webpChunks(buf);
  const all = (id) => chunks.filter((chunk) => chunk.id === id);
  if (all('ANIM').length || all('ANMF').length) throw fail('image_format', 'Las imágenes animadas no valen. Prueba con una foto.');
  const pictures = chunks.filter((chunk) => chunk.id === 'VP8 ' || chunk.id === 'VP8L');
  if (pictures.length !== 1) throw broken();
  const [picture] = pictures;
  const { w, h } = checkSize(...Object.values(webpSize(picture)));
  const parts = [];
  // La transparencia de un WebP con pérdida va en su propio trozo y necesita la cabecera extendida.
  const [alpha] = picture.id === 'VP8 ' ? all('ALPH') : [];
  if (alpha) {
    const extended = Buffer.alloc(10);
    extended[0] = 0x10;
    extended.writeUIntLE(w - 1, 4, 3);
    extended.writeUIntLE(h - 1, 7, 3);
    parts.push(webpChunk('VP8X', extended), webpChunk('ALPH', alpha.data));
  }
  parts.push(webpChunk(picture.id, picture.data));
  const body = Buffer.concat([Buffer.from('WEBP', 'latin1'), ...parts]);
  const head = Buffer.alloc(8);
  head.write('RIFF', 'latin1');
  head.writeUInt32LE(body.length, 4);
  return { type: 'image/webp', data: Buffer.concat([head, body]), w, h };
}

/**
 * Comprueba y limpia una foto. Lanza 'validation' con details.reason 'image_format' | 'image_broken' | 'image_size'.
 * @param {Buffer} buf
 * @returns {{ type: 'image/jpeg'|'image/webp', data: Buffer, w: number, h: number }}
 */
export function cleanPhoto(buf) {
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === SOI && buf[2] === 0xff) return cleanJpeg(buf);
  if (buf.length >= 20 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') return cleanWebp(buf);
  throw wrongFormat();
}
