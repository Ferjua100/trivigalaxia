// Fotos de los profes: qué se acepta, qué se quita y qué se rechaza (server/lib/photo.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanPhoto } from '../../server/lib/photo.js';
import { JPEG, WEBP, WEBP_ALPHA, WEBP_LOSSLESS } from '../fixtures/photos.js';

const ALL = { JPEG, WEBP, WEBP_ALPHA, WEBP_LOSSLESS };
const reasonOf = (buf) => {
  try { cleanPhoto(buf); } catch (err) { assert.equal(err.code, 'validation', err.stack); return err.details.reason; }
  return null;
};
/** Mete un segmento JPEG justo detrás del principio. */
const withSegment = (marker, payload) => {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([JPEG.subarray(0, 2), head, payload, JPEG.subarray(2)]);
};
const webpChunk = (id, data) => { const head = Buffer.alloc(8); head.write(id, 'latin1'); head.writeUInt32LE(data.length, 4); return Buffer.concat([head, data, Buffer.alloc(data.length % 2)]); };
const riff = (...chunks) => { const body = Buffer.concat([Buffer.from('WEBP'), ...chunks]); const head = Buffer.alloc(8); head.write('RIFF', 'latin1'); head.writeUInt32LE(body.length, 4); return Buffer.concat([head, body]); };
/** Cambia el alto y el ancho que dice la cabecera del JPEG. */
const resized = (w, h) => {
  const out = Buffer.from(JPEG);
  const at = out.indexOf(Buffer.from([0xff, 0xc0]));
  out.writeUInt16BE(h, at + 5);
  out.writeUInt16BE(w, at + 7);
  return out;
};

test('fotos: las del navegador valen, con sus medidas de verdad, y limpiar dos veces da lo mismo', () => {
  for (const [name, buf] of Object.entries(ALL)) {
    const photo = cleanPhoto(buf);
    assert.deepEqual([photo.type, photo.w, photo.h], [name === 'JPEG' ? 'image/jpeg' : 'image/webp', 48, 36], name);
    assert.ok(!photo.data.includes('ICC'), `${name}: sin perfil de color`);
    assert.ok(cleanPhoto(photo.data).data.equals(photo.data), name);
  }
});

test('fotos: se quitan EXIF, XMP, comentarios y lo que vaya pegado detrás', () => {
  const clean = cleanPhoto(JPEG).data;
  const secret = Buffer.from('Exif\0\0GPS SECRETO');
  for (const marker of [0xe1, 0xe2, 0xed, 0xfe]) assert.ok(cleanPhoto(withSegment(marker, secret)).data.equals(clean), marker.toString(16));
  assert.ok(cleanPhoto(Buffer.concat([JPEG, Buffer.from('<script>alert(1)</script>PK\x03\x04')])).data.equals(clean));
  // Una miniatura dentro de la cabecera JFIF tampoco pasa.
  const jfif = withSegment(0xe0, Buffer.concat([Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\x02\x02', 'latin1'), Buffer.from('SECRETO')]));
  assert.ok(!cleanPhoto(jfif).data.includes('SECRETO'));

  const picture = WEBP.subarray(WEBP.indexOf('VP8 '));
  const dirty = riff(webpChunk('XMP ', secret), picture, webpChunk('EXIF', secret), webpChunk('RARO', secret));
  assert.ok(cleanPhoto(Buffer.concat([dirty, Buffer.from('<svg onload="alert(1)">')])).data.equals(cleanPhoto(WEBP).data));
});

test('fotos: lo que no es una foto se rechaza, diga lo que diga', () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>';
  for (const bad of [Buffer.alloc(0), Buffer.from('hola'), Buffer.from(svg), Buffer.from(`GIF89a${svg}`), Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), Buffer.from('RIFF\x20\0\0\0WAVEfmt aaaaaaaaaaaaa', 'latin1')]) {
    assert.equal(reasonOf(bad), 'image_format', bad.toString('latin1').slice(0, 12));
  }
  assert.equal(reasonOf(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.from(svg)])), 'image_broken', 'un SVG con la firma de un JPEG');
  assert.equal(reasonOf(riff(webpChunk('VP8 ', Buffer.from(svg)))), 'image_broken', 'un SVG con la firma de un WebP');
  assert.equal(reasonOf(riff(webpChunk('ANIM', Buffer.alloc(6)), webpChunk('ANMF', Buffer.alloc(40)))), 'image_format', 'animadas, no');
});

test('fotos: cortadas, a medias o con medidas imposibles no pasan ni atascan nada', () => {
  for (const [name, buf] of Object.entries(ALL)) for (let n = 4; n < buf.length - 1; n += 7) assert.ok(reasonOf(buf.subarray(0, n)), `${name} cortada en ${n}`);
  for (const [w, h] of [[31, 100], [100, 31], [1601, 100], [100, 1601], [65535, 65535], [0, 0]]) assert.equal(reasonOf(resized(w, h)), 'image_size', `${w}×${h}`);
  assert.deepEqual([cleanPhoto(resized(32, 1600)).w, cleanPhoto(resized(1600, 32)).w], [32, 1600]);
  // Cientos de pasadas sobre la misma imagen (atascan al navegador que la abre).
  const scan = JPEG.subarray(JPEG.indexOf(Buffer.from([0xff, 0xda])), -2);
  assert.equal(reasonOf(Buffer.concat([JPEG.subarray(0, -2), ...Array(100).fill(scan), JPEG.subarray(-2)])), 'image_broken');
  // Bytes cambiados sin ton ni son: o vale o es un error normal, nunca otra excepción.
  let seed = 7;
  const random = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let i = 0; i < 4000; i++) {
    const noisy = Buffer.from(Object.values(ALL)[i % 4]);
    for (let k = 0; k <= i % 4; k++) noisy[random(noisy.length)] = random(256);
    reasonOf(noisy);
  }
});
