// Los mapas de fondo ilustrado (docs/CRUCIGRAMAS.md, «Arte»): están sus imágenes y pesan lo justo, el camino cabe y sus colores se leen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAPS } from '../../public/js/art/crucigramas/mapas.js';
import { POINTS } from '../../public/js/art/crucigramas/puntos.js';
import { ILLUSTRATED } from '../../public/js/art/crucigramas/adelantar.js';
import { NEW_MAPS } from '../../tools/crosswords/bank.mjs';

const PUBLIC = fileURLToPath(new URL('../../public/', import.meta.url)), DIR = join(PUBLIC, 'img/crucigramas');
/** Lo más que puede pesar cada una, en KB: se baja al entrar en su mapa, y puede ser con una red de colegio. */
const TOPE = { '': 200, '-1600': 170, 's-': 30, 'g-': 65 };
const lum = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contraste = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('cada mapa ilustrado tiene sus cuatro imágenes, sin pasarse de peso, y no sobra ninguna', () => {
  const debe = NEW_MAPS.flatMap((id) => [[`${id}.webp`, ''], [`${id}-1600.webp`, '-1600'], [`s-${id}.webp`, 's-'], [`g-${id}.webp`, 'g-']]);
  assert.deepEqual(readdirSync(DIR).sort(), debe.map(([file]) => file).sort());
  assert.deepEqual([...ILLUSTRATED].sort(), [...NEW_MAPS].sort(), 'de estos se adelantan las imágenes: los demás no tienen');
  for (const [file, tipo] of debe) {
    const head = readFileSync(join(DIR, file)).subarray(0, 12).toString('latin1');
    assert.match(head, /^RIFF[\s\S]{4}WEBP$/, `${file} no es un WebP`);
    assert.ok(statSync(join(DIR, file)).size <= TOPE[tipo] * 1024, `${file} pesa más de ${TOPE[tipo]} KB`);
  }
});

test('las paradas: veinte, cinco por zona, con sitio entre una y la siguiente', () => {
  for (const id of NEW_MAPS) {
    const points = POINTS[id];
    assert.equal(points.length, 20, id);
    points.forEach(([x, y], i) => {
      assert.equal(Math.floor(x / 600), Math.floor(i / 5), `${id}: la parada ${i + 1} se sale de su zona`);
      assert.ok(y > 880 && y <= 1130, `${id}: la parada ${i + 1} no está en el suelo`);
      if (i) assert.ok(Math.hypot(x - points[i - 1][0], y - points[i - 1][1]) >= 130, `${id}: las paradas ${i} y ${i + 1} están muy juntas`);
    });
  }
});

test('los colores de cada mapa se leen: el blanco sobre las filas hechas y el acento sobre el fondo', () => {
  for (const { id, c } of MAPS.filter((m) => NEW_MAPS.includes(m.id))) {
    for (const [que, a, b] of [['blanco sobre tono', '#FFFFFF', c.tono], ['acento sobre fondo', c.toque, c.fondo], ['acento sobre fondo2', c.toque, c.fondo2]]) assert.ok(contraste(a, b) >= 4.5, `${id}: ${que}, ${contraste(a, b).toFixed(2)}`);
  }
});

test('las ilustraciones no se piden al arrancar: ni la página ni el service worker las nombran', () => {
  assert.doesNotMatch(readFileSync(join(PUBLIC, 'index.html'), 'utf8'), /img\/crucigramas/);
  for (const file of readdirSync(PUBLIC).filter((f) => /\.(js|webmanifest)$/.test(f))) assert.doesNotMatch(readFileSync(join(PUBLIC, file), 'utf8'), /img\/crucigramas/, file);
});
