// Utilidades de los tests de las preguntas con imagen (tests/**/imagenes*.test.js). El planeta «dibujos» solo tiene
// preguntas con imagen, y los profes tienen en la biblioteca figura:0 … figura:59 («Figura 0»…).
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startTestServer } from './helpers.js';
import { TEST_IMAGES, refOfSrc } from './fixtures/packs.js';
import { ok } from './solo-kit.js';

export const IMAGE_PACKS = [{ id: 'alfa' }, { id: 'dibujos', imageOnly: true }];

/** Carpeta public/ de prueba, con su biblioteca. Se borra al acabar el test. */
export function publicDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'tg-public-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'img'));
  writeFileSync(join(dir, 'index.html'), '<!doctype html><title>Prueba</title>');
  const library = Object.entries(TEST_IMAGES).map(([ref, { f }]) => ({ ref, src: `/img/q/${f}`, name: ref.replace('figura:', 'Figura '), tags: [], cat: 'Figuras' }));
  writeFileSync(join(dir, 'img', 'biblioteca.json'), JSON.stringify(library));
  return dir;
}

/** Servidor de pruebas con el planeta de dibujos. `start` = startTestServer o startOnlineServer (tests/rt-kit.js). */
export async function startImageServer(t, { start = startTestServer, packs = IMAGE_PACKS, config, ...opts } = {}) {
  const srv = await start({ packs, config: { PUBLIC_DIR: publicDir(t), ...config }, ...opts });
  t.after(() => srv.close());
  return srv;
}

/** Nada de lo que ve un jugador nombra una referencia ni un campo interno de las imágenes. */
export function assertNoRefs(body) {
  assert.doesNotMatch(JSON.stringify(body), /"(img|oi)":|figura:|foto:/, 'ha viajado una referencia');
}

const srcOf = (srv, ref) => (ref.startsWith('foto:') ? `/img/foto/${ref.slice(5)}` : `/img/q/${TEST_IMAGES[ref]?.f}`);

/** Cada imagen de `view` es la de su pregunta, y la de cada opción va con SU texto, se haya barajado como se haya barajado. */
export function assertPictures(srv, view, q = srv.services.questions.getQuestion(view.id)) {
  if (q.img) assert.deepEqual([view.image.src, view.image.alt], [srcOf(srv, q.img), q.alt || 'Imagen de la pregunta']);
  else assert.equal(view.image, null);
  if (!q.oi) return assert.equal(view.optionImages, null);
  const texts = view.options ?? view.o;
  assert.equal(view.optionImages.length, 4);
  texts.forEach((text, i) => {
    const picture = view.optionImages[i];
    assert.deepEqual(Object.keys(picture), ['src', 'w', 'h']);
    assert.equal(picture.src, srcOf(srv, q.oi[q.o.indexOf(text)]), `la opción «${text}» lleva otra imagen`);
  });
  return undefined;
}

/** Sube una foto y devuelve su { ref, src, w, h }. */
export const upload = (who, body, type = 'image/jpeg') => who.client.post('/api/custom-images', body, { headers: { 'content-type': type } });
export const uploadOk = async (who, body, type) => (await ok(upload(who, body, type))).image;
export { refOfSrc };
