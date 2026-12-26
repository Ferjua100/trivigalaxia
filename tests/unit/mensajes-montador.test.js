// El montador de crucigramas con mensaje, con los bancos de verdad. Uso: node --test tests/unit/mensajes-montador.test.js
// Las comprobaciones son propias: no usan las del montador para decidir si está bien. BANCOS=<carpeta> prueba con otros bancos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIRST_MAPS, checkBank, readBanks } from '../../tools/crosswords/bank.mjs';
import { findBadWord } from '../../server/lib/profanity.js';
import { createRng } from '../../server/lib/rng.js';
import { CROSSWORDS, CROSSWORD_MAP_IDS, LETTERS, boardText } from '../../shared/crosswords.js';
import { boardDone, boardFits, boardView, newBoard, trySecret, tryWord, useHelp } from '../../server/lib/crosswordBoard.js';
import { MESSAGE_LIMITS } from '../../server/lib/messageFilter.js';
import { EXTRA_BANK, MESSAGE, UNKIND, buildMessage, messagePhrase, messageProblem, messageRows, messageSheets, messageShelf, messageWords, openMessage, prepareMessageBanks, withTexts } from '../../server/lib/messagePuzzle.js';

const lee = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
const { banks } = readBanks(process.env.BANCOS ?? new URL('../../content/crosswords/', import.meta.url).pathname);
banks[EXTRA_BANK] = lee('../../content/crosswords/extra.json');
const proposals = lee('../../content/crosswords/mensajes.json');
const shelf = messageShelf(banks), prepared = shelf();
/** Mapas con banco: los que se pueden elegir de fondo. */
const MAPS = CROSSWORD_MAP_IDS.filter((id) => banks[id]);
const LEVELS = ['easy', 'hard'];
const COMMON3 = 'QUE POR LOS LAS UNA UNO CON SIN DEL MUY MAS MIS TUS SUS NOS HAY SON SER ESE ESA ESO FUE VAS VAN DOS TAN ERES PARA PERO COMO ESTA ESTE ESTO CADA TODO TODA BIEN NADA ALGO HACE DONDE QUIEN SOBRE ENTRE HASTA DESDE TIENE TIENES HACES TODOS TODAS CUANDO UNOS UNAS ESTAS ESTAN TRES'.split(' ');

const UGLY = /PUTA|PUTO|CULO|CACA|PEDO|TETA|TONTO|TONTA|IDIOTA|FEO|FEA|GORDO|GORDA|MIERDA|COÑO|POLLA|JODE|CERDO|BOBO|BOBA|ODIO|MATAR|SEXO|PENE|MEAR|BURRO|MOCO|ZORRA|NAZI|ASCO|LELO|LOCO|LOCA|INUTIL|CABRON|PORRO|DROGA/;

/** Todo lo que tiene que cumplir un tablero, mirado desde fuera. Devuelve las palabras. */
function check(message, clues, map, seed) {
  const id = `«${message}» ${clues} ${map} ${seed}`;
  const got = buildMessage(shelf(map), { message, clues, map, seed });
  assert.ok(got.ok, `${id}: no sale (${got.reason} ${got.letter ?? ''})`);
  const { board } = got, words = messageWords(message), text = words.join('');
  assert.equal(board.m, map);
  const rows = board.h.flatMap((s) => s.r);
  // el mensaje se lee en la columna, y las hojas dicen bien dónde empieza cada palabra
  assert.equal(rows.map(([w, at]) => boardText(w)[at]).join(''), text, id);
  let read = '', n = 0;
  board.h.forEach((s, i) => {
    assert.ok(s.r.length >= 1 && s.r.length <= 10, `${id}: hoja de ${s.r.length}`);
    assert.equal(s.g.reduce((a, b) => a + b, 0), s.r.length, id);
    s.g.forEach((len, k) => { read += (n && !(k === 0 && s.cut) ? ' ' : '') + text.slice(n, n + len); n += len; });
    assert.ok(i > 0 || !s.cut, id);
  });
  assert.equal(read, words.join(' '), `${id}: hojas mal cortadas`);
  // en ninguna otra columna se lee una palabra fea de arriba abajo
  for (const s of board.h) for (let d = -5; d <= 5; d += 1) if (d) assert.doesNotMatch(s.r.map(([w, at]) => boardText(w)[at + d] ?? ' ').join(''), UGLY, `${id}: columna ${d}`);
  if (words.every((w) => w.length <= 10)) assert.ok(!board.h.some((s) => s.cut), `${id}: corta una palabra sin falta`);
  // filas: existen en su banco, caben, de su edad, sin repetir, amables, y sin nombrar el mensaje
  const keys = rows.map(([w]) => boardText(w));
  assert.equal(new Set(keys).size, keys.length, `${id}: palabra repetida`);
  const secretWords = words.filter((w) => w.length >= 3 && !COMMON3.includes(w));
  rows.forEach(([w, at, from = map, ...rest], i) => {
    const q = shelf(map).entries.get(`${from}:${w}`), key = keys[i];
    assert.ok(q && !rest.length, `${id}: ${w} no está en ${from}`);
    assert.ok(key.length >= 3 && key.length <= 8 && at <= CROSSWORDS.maxSide && key.length - 1 - at <= CROSSWORDS.maxSide, `${id}: ${w} no cabe`);
    assert.ok(clues === 'hard' || q.z < 3, `${id}: ${w} es de mayores`);
    assert.ok(!UNKIND.has(key), `${id}: ${w}`);
    const said = boardText(`${q.e} ${q.h} ${q.x ?? ''}`).split(/[^A-ZÑ]+/);
    assert.ok(!words.includes(key) && !secretWords.some((m) => said.includes(m)), `${id}: ${w} o su pista dice el mensaje`);
    keys.forEach((other, k) => { if (k !== i) assert.ok(!said.includes(other), `${id}: la pista de ${w} dice ${other}`); });
  });
  return { board, keys, fromMap: rows.filter((r) => r.length === 2).length };
}

const PHRASES = `Feliz cumpleaños|Feliz Navidad|Te quiero|Eres mi mejor amiga|Gracias por ayudarme|Ven a mi fiesta|Excursión al zoo|Walter|Kiko y Ximena|Enhorabuena campeones
Buenas noches papá|Qué guay|¡Hola!|A|No|Sí|¿Jugamos mañana?|El pingüino Ñoño|Te espero en el patio|Kika Kiko Koke|Wawa|Felicitaciones|Eres un sol|Me gusta tu dibujo|Mañana hay excursión|Viva el fútbol
Vamos a la playa|Perdona por lo de ayer|Buen viaje|Que te mejores|Hoy toca pizza|Yo también te quiero|Nos vemos el lunes|Tu gato es muy guapo|Bienvenida al equipo|Extraterrestre|Supercalifragilistico|Otorrinolaringólogo|Kayak y windsurf|Taxi xilófono
Jajaja|Zzz|Eres el sol la luna y más|Quiero quedar contigo|Quique y Queca|Me caes muy bien|Ojalá vengas|Ganaste el partido|Te guardo un sitio|Uy`.split(/[|\n]/);
const NAMES = `Lucía Hugo Martina Mateo Sofía Leo Valeria Daniel Julia Pablo Vega Álvaro Nora Adrián Ximena Iker Iñaki Begoña Yago Yasmín Zoe Kai Kevin Kiara William Wendy Mohamed Fátima Aitana Joaquín Raquel Enrique
Íñigo Nuño Nerea Alexia Max Félix Jimena Guillermo Montserrat Francisco Guadalupe Maximiliano Ainhoa Koldo Aketza Zaira Jesús Bruno Txema Xavi Roxana Oihane Hector Chloe Wassim Karim Malak Yahya Nikola Oleksandr Weiwei Xinyi Jun Bartolomé`.split(/\s+/);

test('frases corrientes y nombres: siempre sale, en los dos niveles y en todos los mapas', () => {
  const list = [...PHRASES, ...NAMES, ...NAMES.map((n, i) => `${n} y ${NAMES[(i * 7 + 3) % NAMES.length]}`), ...NAMES.map((n) => `Te quiero ${n}`)].filter((m) => !messageProblem(m));
  assert.ok(list.length > 200);
  let n = 0;
  for (const message of list) for (const clues of LEVELS) MAPS.forEach((map, s) => { check(message, clues, map, s); n += 1; });
  console.log(`      ${n} tableros de ${list.length} mensajes`);
});

test('letras al azar, hasta el tope: 0 fallos', () => {
  const rng = createRng('letras');
  let n = 0;
  while (n < 4000) {
    // la mitad, letras como en español; la otra mitad, todas igual de probables, que es mucho peor que cualquier mensaje
    const abc = n % 2 ? LETTERS : [...'EEEEEAAAAAOOOOSSSNNNRRRIIILLDDUUTTCCMMPPBGVYQHFZJÑXKW'];
    const total = rng.int(1, MESSAGE.letters);
    let left = total; const words = [];
    while (left > 0 && words.length < MESSAGE.words) { const len = words.length === MESSAGE.words - 1 ? left : rng.int(1, left); words.push(Array.from({ length: len }, () => rng.pick(abc)).join('')); left -= len; }
    const message = words.join(' ');
    if (messageProblem(message)) { assert.equal(messageProblem(message).reason, 'rare', message); continue; }
    check(message, LEVELS[n % 4 < 2 ? 0 : 1], MAPS[n % MAPS.length], n);
    n += 1;
  }
});

test('lo peor que deja pasar el tope: cada letra 24 veces, y K, W y X al máximo a la vez con otras flojas', () => {
  for (const clues of LEVELS) {
    for (const letter of LETTERS) for (let s = 0; s < 10; s += 1) check(letter.repeat(MESSAGE.rare[letter] ?? MESSAGE.letters), clues, 'puerto', s);
    for (const more of ['ÑÑÑÑÑQQQQQ', 'YYYYYHHHHH', 'ÑYQÑYQÑYQÑ', 'ZZZZZJJJJJ', 'EEEEEEEEEE']) for (let s = 0; s < 40; s += 1) check(`KKKKKK WWWW XXXX ${more}`, clues, MAPS[s % 12], s);
  }
});

test('medidas del mensaje', () => {
  const why = (m) => messageProblem(m)?.reason ?? null;
  assert.equal(why(''), 'empty'); assert.equal(why(' ¡!  12 '), 'empty'); assert.equal(why(null), 'empty');
  assert.equal(why('a b c d e f'), null); assert.equal(why('a b c d e f g'), 'words');
  assert.equal(why('a'.repeat(24)), null); assert.equal(why('a'.repeat(25)), 'letters');
  assert.deepEqual(messageProblem('kkkkkkk'), { reason: 'rare', letter: 'K', max: 6 });
  assert.equal(why('wwwww'), 'rare'); assert.equal(why('xxxxx'), 'rare');
  assert.deepEqual(buildMessage(prepared, { message: 'xxxxx', clues: 'easy', map: 'barrio', seed: 1 }), { ok: false, reason: 'rare', letter: 'X', max: 4 });
  assert.deepEqual(messageWords('  ¡Ñandú,   pingüino! '), ['ÑANDU', 'PINGUINO']);
});

test('hojas: junta las cortas, no deja letras sueltas y corta por sílabas las que no caben', () => {
  const show = (m) => messageSheets(m).map((s) => (s.cut ? '-' : '') + s.words.join(' ')).join(' | ');
  assert.equal(show('Te quiero'), 'TE QUIERO');
  assert.equal(show('Feliz cumpleaños'), 'FELIZ | CUMPLEAÑOS');
  assert.equal(show('Mil gracias'), 'MIL GRACIAS');
  assert.equal(show('Me alegro de conocerte'), 'ME ALEGRO DE | CONOCERTE');
  assert.equal(show('Enhorabuena Ana'), 'ENHORA | -BUENA ANA');
  assert.equal(show('Muchas felicidades'), 'MUCHAS | FELICI | -DADES');
  assert.equal(show('Ven a mi fiesta'), 'VEN A MI | FIESTA');
  assert.equal(show('Me encanta jugar contigo'), 'ME ENCANTA | JUGAR | CONTIGO');
  // ni una palabra fea ni una que queda mal, sola en una hoja; y las que caben, enteras
  for (const [m, want] of Object.entries({
    'Felices vacaciones': 'FELICES | VACACIONES', 'Crepúsculo': 'CREPUSCULO', 'Obstáculos': 'OBSTACULOS', 'Crepúsculos': 'CREPU | -SCULOS',
    'Vacacionales': 'VACACIO | -NALES', 'Cacahueteros': 'CACAHUE | -TEROS', 'Locomotoras': 'LOCOMO | -TORAS', 'Atracciones': 'ATRAC | -CIONES',
  })) assert.equal(show(m), want);
});

test('misma semilla, mismo tablero; con otra semilla cambian casi todas las palabras', () => {
  let same = 0, total = 0;
  const other = messageShelf(banks)('jardin');
  for (const message of PHRASES.filter((m) => !messageProblem(m) && messageWords(m).join('').length >= 6)) for (const clues of LEVELS) {
    const one = check(message, clues, 'jardin', 'a'), two = check(message, clues, 'jardin', 'b');
    assert.deepEqual(buildMessage(other, { message, clues, map: 'jardin', seed: 'a' }).board, one.board);
    same += one.keys.filter((k) => two.keys.includes(k)).length; total += one.keys.length;
  }
  console.log(`      al cambiar palabras se repite el ${(100 * same / total).toFixed(0)} %`);
  assert.ok(same / total < 0.35);
});

test('con memoria de los últimos cinco mensajes, ninguna palabra sale en más de cinco de veinte', () => {
  const list = PHRASES.filter((m) => !messageProblem(m) && messageWords(m).join('').length >= 6);
  let worst = 0;
  for (const clues of LEVELS) for (const map of MAPS) {
    const last = [], times = new Map();
    for (let i = 0; i < 20; i += 1) {
      const got = buildMessage(shelf(map), { message: list[(i * 7) % list.length], clues, map, seed: i, seen: last.slice(-5).flat() });
      assert.ok(got.ok);
      const words = messageRows(got.board); last.push(words);
      for (const w of words) times.set(w, (times.get(w) ?? 0) + 1);
    }
    worst = Math.max(worst, ...times.values());
  }
  console.log(`      la más repetida sale en ${worst} de 20`);
  assert.ok(worst <= 5);
});

test('aunque ya hayan salido todas las palabras, el mensaje se monta igual', () => {
  const all = Object.values(banks).flatMap((b) => b.words.map((q) => q.w));
  for (const clues of LEVELS) assert.ok(buildMessage(prepared, { message: 'Feliz cumpleaños', clues, map: 'pirata', seed: 1, seen: all }).ok);
});

test('FAMA y FAMOSO, o NIÑO y NIÑERA, no van juntas', () => {
  const bank = (...ws) => prepareMessageBanks({ x: { words: ws.map((w, i) => ({ w, z: 1, e: `uno ${'abcdef'[i]}`, h: `dos ${'abcdef'[i]}` })) } });
  const go = (ws, message) => buildMessage(bank(...ws), { message, clues: 'easy', map: 'x', seed: 1 }).ok;
  assert.equal(go(['FAMA', 'FAMOSO'], 'ms'), false); assert.equal(go(['NIÑO', 'NIÑERA'], 'or'), false);
  assert.equal(go(['CASA', 'CASTAÑA'], 'st'), true); assert.equal(go(['GATO', 'MESA'], 'gs'), true);
  assert.equal(go(['NIÑO', 'MESA'], 'niña'), false);
});

test('casi todas las palabras son del mapa elegido', () => {
  let own = 0, total = 0;
  for (const map of MAPS) for (const { mensajes } of proposals.grupos) for (const m of mensajes) for (const clues of LEVELS) { const r = check(m, clues, map, 1); own += r.fromMap; total += r.keys.length; }
  console.log(`      del mapa elegido, el ${(100 * own / total).toFixed(0)} %`);
  assert.ok(own / total > 0.7);
});

test('se juega con las reglas de siempre: filas, ayudas, secreta con espacios, y nada de la solución a la vista', () => {
  const { board } = check('¡Feliz cumpleaños!', 'easy', 'pirata', 5);
  const puzzle = openMessage(prepared, board, { id: 's-1', phrase: '¡Sorpresa!' });
  assert.ok(puzzle.cols <= CROSSWORDS.maxCols);
  assert.deepEqual(puzzle.sheets.map((s) => [s.from, s.to, s.cut]), [[0, 5, false], [5, 15, false]]);
  assert.deepEqual(openMessage(prepared, check('Muchas felicidades', 'easy', 'pirata', 5).board, { id: 's-2' }).sheets.map((s) => [s.from, s.to, s.cut]), [[0, 6, false], [6, 12, false], [12, 17, true]]);
  puzzle.rows.forEach((r) => assert.equal(r.start + r.at, puzzle.col));
  const play = newBoard(puzzle), view = () => boardView(puzzle, play, { clues: 'easy', image: () => null });
  const hidden = JSON.stringify(view());
  assert.ok(!hidden.includes('umpleaños') && !hidden.includes('Sorpresa') && view().rows.every((r) => r.word === null && r.cells.every((c) => c === null)));
  assert.equal(tryWord(puzzle, play, 0, puzzle.rows[0].w).status, 'right');
  useHelp(puzzle, play, 'column', 6, { rng: createRng(1) });
  assert.equal(trySecret(puzzle, play, 'feliz navidad').status, 'length');
  assert.equal(trySecret(puzzle, play, 'feliz cumpleaños').status, 'right');
  puzzle.rows.forEach((r, i) => tryWord(puzzle, play, i, r.w));
  assert.ok(boardDone(play)); assert.equal(view().secret.word, '¡Feliz cumpleaños!'); assert.equal(view().secret.phrase, '¡Sorpresa!');
});

test('lo guardado con sus textos sobrevive a que cambien los bancos; sin ellos, se avisa con null', () => {
  const { board } = check('Te quiero', 'hard', 'robots', 9);
  const saved = JSON.parse(JSON.stringify(withTexts(prepared, board)));
  const before = openMessage(prepared, board, { id: 's-1' }), empty = prepareMessageBanks({});
  assert.deepEqual(openMessage(empty, saved, { id: 's-1' }), before);
  assert.ok(boardFits(openMessage(empty, saved, { id: 's-1' }), newBoard(before)));
  assert.equal(openMessage(empty, board, { id: 's-1' }), null);
  assert.equal(openMessage(prepared, null, { id: 's-1' }), null);
});

test('mensajes propuestos: 40, sin repetir, caben, pasan el filtro y tienen frase de Lumi', () => {
  const all = proposals.grupos.flatMap((g) => g.mensajes);
  assert.equal(all.length, 40); assert.equal(new Set(all.map(boardText)).size, 40);
  for (const m of all) { assert.equal(messageProblem(m), null, m); assert.equal(findBadWord(m), null, m); assert.equal(findBadWord(messageWords(m).join('')), null, m); }
  for (const f of [...proposals.frases, ...proposals.grupos.flatMap((g) => g.frases)]) assert.ok(f.length <= 90 && f.trim() === f, f);
  assert.ok(proposals.grupos[0].frases.includes(messagePhrase(proposals, 'FELIZ CUMPLEAÑOS', 3)));
  assert.ok(proposals.frases.includes(messagePhrase(proposals, 'Mañana hay tortilla', 3)));
});

test('el filtro y el montador tienen los mismos topes', () => {
  assert.deepEqual([MESSAGE_LIMITS.maxWords, MESSAGE_LIMITS.maxLetters], [MESSAGE.words, MESSAGE.letters]);
});

test('banco extra: solo palabras nuevas y limpias, y ninguna pista repetida', () => {
  const images = lee('../../content/images.json'), catalog = readFileSync(new URL('../../tools/images/CATALOGO.md', import.meta.url), 'utf8');
  assert.deepEqual(checkBank(banks[EXTRA_BANK], EXTRA_BANK, (ref) => ref in images || catalog.includes(`\`${ref}\``), { full: false }).errors, []);
  const others = FIRST_MAPS.map((id) => [id, banks[id]]).flatMap(([, b]) => b.words);
  const keys = new Set(others.map((q) => boardText(q.w))), clues = new Set(others.flatMap((q) => [boardText(q.e), boardText(q.h)]));
  for (const q of banks[EXTRA_BANK].words) {
    assert.ok(!keys.has(boardText(q.w)), q.w); assert.ok(!UNKIND.has(boardText(q.w)), q.w);
    for (const t of [q.e, q.h]) { assert.ok(!clues.has(boardText(t)), t); assert.equal(findBadWord(t), null, t); }
  }
});

test('tiempo: unos milisegundos por mensaje con los bancos preparados (tope holgado: en el servidor de pruebas corre más de una cosa a la vez)', () => {
  const list = [...proposals.grupos.flatMap((g) => g.mensajes), 'Me encanta jugar contigo', 'A'.repeat(24), 'KKKKKK WWWW XXXX ÑÑÑÑÑQQQQQ'];
  const times = [];
  for (let s = 0; s < 10; s += 1) for (const message of list) { const t = performance.now(); buildMessage(prepared, { message, clues: LEVELS[s % 2], map: 'hotel', seed: s }); times.push(performance.now() - t); }
  times.sort((a, b) => a - b);
  const at = (p) => times[Math.floor(times.length * p)];
  console.log(`      mediana ${at(0.5).toFixed(1)} ms · 95 % ${at(0.95).toFixed(1)} ms · peor ${times.at(-1).toFixed(1)} ms`);
  assert.ok(at(0.95) < 50, `el 95 % tarda ${at(0.95).toFixed(1)} ms`);
});
