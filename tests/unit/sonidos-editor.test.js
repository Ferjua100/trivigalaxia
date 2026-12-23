// Lo que hace el editor de paquetes con un sonido antes de subirlo (public/js/views/paquetes/sonido.js, docs/SONIDO.md §5) y los créditos que se ven en Ayuda.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { cleanSound } from '../../server/lib/audio.js';

// En el navegador, /shared cuelga de la raíz del sitio.
registerHooks({ resolve: (name, context, next) => next(name.startsWith('/shared/') ? new URL(`../..${name}`, import.meta.url).href : name, context) });
const { MAX_SECONDS, RATE, SoundError, peaks, polish, wavOf } = await import('../../public/js/views/paquetes/sonido.js');

const tone = (seconds, loud = 0.2, from = 0) => Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => (i < from * RATE ? 0 : loud * Math.sin(i * 0.17)));
const upload = async (samples) => cleanSound(Buffer.from(await wavOf(samples).arrayBuffer()));

test('el WAV que hace el navegador es el que acepta el servidor, de lo más corto a lo más largo', async () => {
  for (const seconds of [0.4, 1.234, MAX_SECONDS]) {
    const clip = polish(tone(seconds), 0);
    const { ms } = await upload(clip);
    assert.ok(Math.abs(ms - clip.length / RATE * 1000) <= 1, `${seconds} s: ${ms}`);
    assert.ok(ms <= MAX_SECONDS * 1000);
  }
});

test('de un archivo largo se queda el trozo elegido', () => {
  const samples = tone(30);
  assert.ok(polish(samples, 0).length <= MAX_SECONDS * RATE);
  assert.ok(polish(samples, 25).length <= 5 * RATE + 1);
});

test('quita el silencio de delante y sube lo que se grabó flojo', () => {
  const clip = polish(tone(4, 0.03, 2), 0);
  assert.ok(clip.length < 2.5 * RATE, `${clip.length / RATE} s`);
  const top = clip.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
  assert.equal(Math.max(...peaks(clip, 20)), 1, 'la onda se dibuja a todo lo alto');
  assert.ok(top > 0.15 && top <= 1, String(top));
  assert.throws(() => polish(new Float32Array(3 * RATE), 0), SoundError);
});

test('Ayuda nombra a todos los autores que lo piden (CC BY)', () => {
  const help = readFileSync(new URL('../../public/js/views/ayuda.js', import.meta.url), 'utf8');
  const recordings = JSON.parse(readFileSync(new URL('../../tools/sounds/datos/grabaciones.json', import.meta.url), 'utf8'));
  const authors = new Set(Object.values(recordings).filter((r) => r.licencia.startsWith('CC BY')).map((r) => r.autor.replace(/, LLC.*/, '')));
  assert.ok(authors.size > 0);
  for (const author of [...authors, 'Frank Wen']) assert.ok(help.includes(author), author);
});
