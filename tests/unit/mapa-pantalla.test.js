// El mapa de juegos (docs/MAPA-JUEGOS.md §6): cada juego con su dibujo y su frase, los sitios de los mundos y adónde llevan las flechas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { ART, nextFrom, placeWorlds } from '../../public/js/views/juegos/sitios.js';
import { MENU_TAGS } from '../../shared/games-menu.js';
import { worldOf } from '../../public/js/art/mapa/mundos.js';

registerHooks({ resolve: (name, context, next) => next(/^\/(shared|js)\//.test(name) ? new URL(`../..${name.startsWith('/js/') ? '/public' : ''}${name}`, import.meta.url).href : name, context) });
const { GAMES } = await import('../../public/js/core/games.js');

const DIR = new URL('../../public/img/mapa/', import.meta.url), SIZES = { '1366×657': [980, 500], '1366×600': [980, 445], '1280×585': [905, 435], '1536×730': [1130, 560], móvil: [360, 520], tableta: [736, 560] };
const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);

test('cada juego dado de alta, y Torres de la Galaxia cuando llegue, tiene su dibujo y una frase corta que se lee', () => {
  for (const id of [...GAMES.map((g) => g.id), 'torres']) {
    const { line, fill } = worldOf(id);
    assert.ok(existsSync(new URL(`${id}.svg`, DIR)), `falta public/img/mapa/${id}.svg`);
    assert.ok(line.length > 5 && line.length <= 32, `${id}: «${line}»`);
    assert.ok(1.05 / (lum(fill) + 0.05) >= 7, `${id}: la letra blanca no se lee sobre ${fill}`);
  }
  for (const id of ['favoritos', 'sorpresa', 'hoy', 'profe', ...MENU_TAGS.map((t) => t.id)]) assert.ok(existsSync(new URL(`ico-${id}.svg`, DIR)), id);
});

test('los dibujos: pequeños, sin nada de fuera ni estilos que la CSP no deje, y con sus nombres bien enlazados', () => {
  for (const file of readdirSync(DIR)) {
    const svg = readFileSync(new URL(file, DIR), 'utf8');
    assert.ok(statSync(new URL(file, DIR)).size < 16_000, file);
    assert.match(svg, /^<svg [^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/, file);
    assert.doesNotMatch(svg, /style=|<style|<script|<image|\son\w+=|href="(?!#)|url\((?!#)/, file);
    const ids = new Set([...svg.matchAll(/\bid="(\w+)"/g)].map((m) => m[1]));
    for (const [, id] of svg.matchAll(/(?:url\(#|href="#)(\w+)/g)) assert.ok(ids.has(id), `${file}: #${id}`);
  }
});

test('de 2 a 20 mundos: ninguno encima de otro ni fuera, y grandes mientras quepan', () => {
  for (const [name, [W, H]] of Object.entries(SIZES)) for (let n = 2; n <= 20; n++) for (const ribbon of [false, true]) for (const k of [1, 1.25]) {
    const { size, foot, height, scroll, spots } = placeWorlds(n, W, H, { k, ribbon }), box = size * ART + foot, at = `${name}, ${n} mundos, letra ×${k}`;
    assert.equal(spots.length, n);
    if (!scroll) assert.equal(height, H, at);
    for (const [i, a] of spots.entries()) {
      assert.ok(a.x >= -1 && a.x + size <= W + 1 && a.y >= -1 && a.y + box <= height + 1, `${at}: el ${i} se sale`);
      for (const b of spots.slice(i + 1)) assert.ok(a.x + size <= b.x + 1 || b.x + size <= a.x + 1 || a.y + box <= b.y + 1 || b.y + box <= a.y + 1, `${at}: se pisan`);
    }
  }
  for (const [W, H] of Object.values(SIZES).slice(0, 4)) {
    for (const n of [3, 4]) assert.ok(placeWorlds(n, W, H).size >= 200 && placeWorlds(n, W, H).big, `${n} en ${W}×${H}`);
    assert.equal(placeWorlds(14, W, H - 60, { ribbon: true }).scroll, false, `14 en ${W}×${H} caben sin desplazarse`);
  }
});

test('las flechas: abajo, el mundo de debajo; hacia donde no hay nada, no se mueve', () => {
  const box = (x, y, width = 100, height = 100) => ({ x, y, width, height }), all = [box(0, 200), box(150, 200), box(300, 200), box(0, 350)];
  assert.equal(nextFrom(box(100, 0, 200, 60), all, 'down'), 1, 'desde «Seguir jugando»');
  assert.equal(nextFrom(all[0], all, 'right'), 1); assert.equal(nextFrom(all[2], all, 'left'), 1);
  assert.equal(nextFrom(all[0], all, 'down'), 3); assert.equal(nextFrom(all[3], all, 'up'), 0);
  assert.equal(nextFrom(all[2], all, 'right'), -1); assert.equal(nextFrom(all[0], all, 'up'), -1);
  assert.equal(nextFrom(box(0, 200, 100, 100), [box(20, 200, 100, 100)], 'right'), -1, 'lo que está casi en el mismo sitio no es «a la derecha»');
});
