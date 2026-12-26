// Montaje de los crucigramas (tools/crosswords): con bancos de prueba siempre y, si están, con los de verdad.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CROSSWORDS, boardText } from '../../shared/crosswords.js';
import { BUILD, assign, buildPuzzles, checkPuzzles, mountedBanks, stringify } from '../../tools/crosswords/build.mjs';
import { FIRST_MAPS, checkBank, isOfTheme, readBanks, sameFamily, saidIn, says } from '../../tools/crosswords/bank.mjs';
import { TEST_BUILD, loadCrosswords, makeBanks, testBanks, testPuzzles, writeCrosswords } from '../fixtures/crosswords.js';

const content = fileURLToPath(new URL('../../content/', import.meta.url));
const silent = { warn: () => {} };

test('el reparto encuentra el más barato, no el primero que cabe', () => {
  assert.deepEqual(assign([[1, 2, 9], [1, 9, 9]]), [1, 0]);
  assert.deepEqual(assign([[4, 1, 3], [2, 0, 5], [3, 2, 2]]), [1, 0, 2]);
  assert.equal(assign([[1], [1]]), null);
});

test('palabras de la misma familia', () => {
  for (const [a, b] of [['PINTOR', 'PINTURA'], ['TESORO', 'TESORERO'], ['SOL', 'SOLAR'], ['PEZ', 'PEZ']]) assert.equal(sameFamily(a, b), true, `${a} ${b}`);
  for (const [a, b] of [['MARCO', 'MERCADO'], ['CARTA', 'CARPA'], ['LUZ', 'LUNA']]) assert.equal(sameFamily(a, b), false, `${a} ${b}`);
});

test('con los mismos bancos sale lo mismo, letra a letra, y pasa su propia comprobación', () => {
  const again = buildPuzzles(makeBanks(), TEST_BUILD);
  assert.equal(stringify(again), stringify(testPuzzles()));
  assert.deepEqual(checkPuzzles(testBanks(), testPuzzles(), { full: false, dailyGap: TEST_BUILD.dailyGap }).errors, []);
  assert.equal(Object.values(testPuzzles().maps).flat().length, FIRST_MAPS.length * CROSSWORDS.perMap);
  assert.deepEqual(JSON.parse(stringify(again)), again);
});

test('corregir una pista no mueve ningún tablero', () => {
  const banks = makeBanks();
  banks.pirata.words[3].e = 'Otra pista'; banks.pirata.secrets[2].t = 'Otra frase';
  assert.equal(stringify(buildPuzzles(banks, TEST_BUILD)), stringify(testPuzzles()));
});

test('la comprobación ve lo que está mal', () => {
  const broken = (change) => { const p = structuredClone(testPuzzles()); change(p); return checkPuzzles(testBanks(), p, { full: false, dailyGap: TEST_BUILD.dailyGap }).errors.join('\n'); };
  const { maps } = testPuzzles();
  assert.match(broken((p) => { p.maps.pirata[1].r[0] = p.maps.pirata[0].r[0]; }), /ya sale en este mapa/);
  assert.match(broken((p) => { p.maps.pirata[0].r[0][1] += 1; }), /no tiene/);
  assert.match(broken((p) => { p.maps.pirata[0].r[0][0] = 'NOESTÁ'; }), /no está en el banco/);
  assert.match(broken((p) => { p.daily.list[1].r[0] = p.daily.list[0].r[0]; }), /salió hace 1 días/);
  assert.match(broken((p) => { p.daily.list[0].r[0] = [...maps.pirata[4].r[0], 'pirata']; }), /sale en un mapa/);
  assert.match(broken((p) => { p.maps.pirata.pop(); }), /tiene 19/);
});

test('la comprobación de un banco', () => {
  const bank = (change = () => {}) => { const b = structuredClone(testBanks().pirata); change(b); return checkBank(b, 'pirata', (ref) => ref.startsWith('figura:'), { full: false }).errors.join('\n'); };
  assert.equal(bank(), '');
  assert.match(bank((b) => { b.words[0].w = 'DOS PALABRAS'; }), /no válida/);
  assert.match(bank((b) => { b.words[0].e = `Es ${boardText(b.words[0].w).toLowerCase()} y ya`; }), /dice la respuesta/);
  assert.match(bank((b) => { b.words[1].w = b.words[0].w; }), /repetida/);
  assert.match(bank((b) => { b.words[1].e = b.words[0].e; }), /pista «e» está repetida/);
  assert.match(bank((b) => { b.words[0].img = 'dibujo:nada'; }), /no existe el dibujo/);
  assert.match(bank((b) => { b.secrets[0].w = b.words[0].w; }), /repetida/);
  assert.match(bank((b) => { b.words[0].otra = 1; }), /claves desconocidas/);
});

test('el servidor une tableros y textos; sin archivos, sigue sin crucigramas', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tg-cruci-'));
  try {
    assert.equal(loadCrosswords(dir, silent), null);
    writeCrosswords(dir);
    const all = loadCrosswords(dir, silent);
    assert.deepEqual(all.maps, FIRST_MAPS);
    const p = all.get('pirata-20');
    assert.deepEqual([p.kind, p.map, p.zone, p.n, p.tier], ['map', 'pirata', 4, 20, 3]);
    p.rows.forEach((row, i) => { assert.equal(row.key[row.at], p.secret.key[i]); assert.equal(row.start + row.at, p.col); assert.ok(row.start + row.key.length <= p.cols && row.e && row.h); });
    assert.equal(all.get('d-2025-12-31'), null, 'antes del primero no hay');
    assert.equal(all.get('d-2026-02-31'), null, 'un día que no existe');
    assert.equal(all.get('d-2026-01-31').rev, all.get('d-2026-01-01').rev, 'al acabarse la lista se vuelve a empezar');
    assert.equal(all.get('o-1-001').kind, 'online');
    assert.equal(all.get('o-1-999'), null);
    writeFileSync(join(dir, 'crosswords.puzzles.json'), '{ roto');
    assert.equal(loadCrosswords(dir, silent), null);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('los bancos de verdad están completos y lo montado es lo que sale de ellos', (t) => {
  const { banks: all, missing } = readBanks(join(content, 'crosswords'));
  if (missing.length === FIRST_MAPS.length) { t.skip('aún no están en content/crosswords'); return; }
  assert.deepEqual(missing, [], 'faltan bancos');
  const banks = mountedBanks(all, JSON.parse(readFileSync(join(content, 'crosswords.puzzles.json'), 'utf8')));      // uno nuevo sin montar es un trabajo a medias
  const images = JSON.parse(readFileSync(join(content, 'images.json'), 'utf8'));
  for (const [id, bank] of Object.entries(banks)) assert.deepEqual(checkBank(bank, id, (ref) => Object.hasOwn(images, ref)).errors, [], id);
  const file = join(content, 'crosswords.puzzles.json');
  assert.ok(existsSync(file), 'falta montar: node tools/crosswords/build.mjs');
  const text = readFileSync(file, 'utf8');
  assert.deepEqual(checkPuzzles(banks, JSON.parse(text)).errors, []);
  assert.ok(text === stringify(buildPuzzles(banks, BUILD)), 'los bancos han cambiado: node tools/crosswords/build.mjs');
});

test('en las dos primeras zonas se nota el tema: al menos tres palabras del mapa en cada crucigrama', (t) => {
  const { banks, missing } = readBanks(join(content, 'crosswords'));
  if (missing.length) { t.skip('aún no están en content/crosswords'); return; }
  const puzzles = JSON.parse(readFileSync(join(content, 'crosswords.puzzles.json'), 'utf8'));
  const themed = (map, puzzle) => puzzle.r.filter(([w]) => isOfTheme(map, w)).length;
  for (const [map, list] of Object.entries(puzzles.maps)) {
    list.slice(0, 2 * CROSSWORDS.perZone).forEach((puzzle, i) => assert.ok(themed(map, puzzle) >= 3, `${map} ${i + 1}: ${puzzle.r.map(([w]) => w).join(' ')}`));
  }

  // si se cuela uno sin tema, la comprobación lo dice
  const broken = structuredClone(puzzles), first = broken.maps.barrio[0], used = new Set(broken.maps.barrio.flatMap((puzzle) => puzzle.r.map(([w]) => w)));
  first.r = first.r.map(([w, at], i) => {
    const letter = boardText(w)[at], other = banks.barrio.words.find((q) => !isOfTheme('barrio', q.w) && !used.has(q.w) && boardText(q.w).includes(letter));
    if (!other || i === 0) return [w, at];
    used.add(other.w);
    return [other.w, boardText(other.w).indexOf(letter)];
  });
  assert.match(checkPuzzles(banks, broken).errors.join('\n'), /son del tema \(hacen falta 3\)/);
  // y una palabra de la lista que ya no está en el banco, también
  const bank = structuredClone(banks.barrio), gone = bank.words.findIndex((q) => isOfTheme('barrio', q.w));
  bank.words[gone].w = 'ZZZZZ';
  assert.match(checkBank(bank, 'barrio').errors.join('\n'), /temas\.json nombra/);
  assert.ok(isOfTheme('teatro', 'Telón') === isOfTheme('teatro', 'TELON') && !isOfTheme('nada', 'TELÓN'));
});

test('no van juntas una palabra y la que la nombra en su pista o en su curiosidad', () => {
  const said = saidIn({ e: 'Ahí metes una carta', h: 'Lleva señas y sellos', x: 'El más grande medía un metro.' });
  assert.ok(says(said, 'CARTA') && says(said, 'SELLO') && says(said, 'SEÑAS') && says(said, 'METRO'), 'en singular y en plural');
  assert.ok(!says(said, 'CARTERO') && !says(said, 'SENA'), 'ni palabras parecidas ni la Ñ por N');
});
