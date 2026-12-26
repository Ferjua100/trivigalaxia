// Contestar haciendo (docs/HACER.md): lo que comparten servidor, cliente y herramientas (shared/hands.js, shared/formats.js) y la forma de las preguntas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FORMATS_VERSION, FORMAT_KEYS, FORMAT_NAMES, NEW_FORMATS, TEACHER_FORMATS, answerText, formatErrors, isNewFormat, knowsFormat, rightAnswer, timeFactor } from '../../shared/formats.js';
import {
  CLOCK_FACES, DIAL, MONEY, angleAt, bestPayment, cleanHands, clockAngles, clockDigits, countPayments, digitSteps, dragLong, durationText, goodPayment, grabbedHand, handsQuestionErrors, handsTally, handsVerdict,
  isHandsAnswer, isHandsRight, looksLikeHands, longPlace, moneyText, nearestRight, parsePurse, parseTime, pieceName, piecesNoun, piecesText, placeShort, publicHands, sayClock, sayTray, shortPlace, shortestTurn, snapClock,
  solutionOf, sumOf, tapLong, timeDigits, timeText, timeWords, turnClock, turnDigits,
} from '../../shared/hands.js';
import { loadPacks } from '../../server/services/packs.js';
import { kindOfPack, validateFormatPack, validateHandsPack, validateSoundPack } from '../../tools/validate-packs.mjs';
import { HANDS_PLANETS, contentWithHands, makeHandsQuestions } from '../fixtures/hands.js';

const X = 'Una explicación corta para aprender.';
const clock = (a, more = {}) => ({ id: 'relojes-2-501', d: 2, t: 'clock', q: 'Pon el reloj a esa hora.', a: [a].flat(), x: X, ...more });
const pay = (a, purse, more = {}) => ({ id: 'dinero-2-501', d: 2, t: 'pay', q: 'Paga justo.', a, purse, x: X, ...more });
const PURSE = '5e+2x2e+3x1e+2x50c+4x20c+4x10c+3x2c+3x1c';
const at = (text, face) => parseTime(text, face);

test('son formatos nuevos, del nivel 3, y también de los paquetes de profe', () => {
  assert.equal(FORMATS_VERSION, 3);
  for (const t of ['clock', 'pay']) {
    assert.ok(NEW_FORMATS.includes(t) && isNewFormat(t) && FORMAT_NAMES[t] && FORMAT_KEYS[t]);
    assert.ok(TEACHER_FORMATS.includes(t));
    assert.deepEqual([0, 1, 2, 3].map((level) => knowsFormat(level, t)), [false, false, false, true]);
  }
  assert.deepEqual([timeFactor('clock'), timeFactor('pay')], [2.5, 3]);
});

test('horas: leer y escribir las cifras', () => {
  assert.deepEqual(['5:20', '12:00', '12:59', '1:05', '0:10', '13:00', '05:20', '5:60', '5:2', '', null, 320].map((x) => parseTime(x)), [320, 0, 59, 65, null, null, null, null, null, null, null, null]);
  assert.deepEqual(['0:00', '17:35', '23:59', '24:00', '09:05', '12:00'].map((x) => parseTime(x, 'digital24')), [0, 1055, 1439, null, null, 720]);
  assert.deepEqual([timeDigits(320), timeDigits(0), timeDigits(1055, 'digital24'), timeDigits(5, 'digital24')], ['5:20', '12:00', '17:35', '0:05']);
  assert.deepEqual([clockDigits(65, 'digital'), clockDigits(545, 'digital24')], [['1', '05'], ['09', '05']]);
  for (const face of ['numeros', 'digital24']) for (let n = 0; n < (face === 'digital24' ? 1440 : 720); n += 1) assert.equal(parseTime(timeDigits(n, face), face), n);
});

test('horas en español', () => {
  const said = {
    '3:00': 'las tres en punto', '1:00': 'la una en punto', '12:00': 'las doce en punto', '5:20': 'las cinco y veinte', '7:30': 'las siete y media', '4:15': 'las cuatro y cuarto', '3:45': 'las cuatro menos cuarto',
    '12:45': 'la una menos cuarto', '11:40': 'las doce menos veinte', '12:35': 'la una menos veinticinco', '1:01': 'la una y uno', '8:47': 'las ocho y cuarenta y siete', '2:22': 'las dos y veintidós', '6:31': 'las seis y treinta y uno', '10:55': 'las once menos cinco',
  };
  for (const [digits, words] of Object.entries(said)) assert.equal(timeWords(at(digits)), words);
  assert.equal(new Set(Array.from({ length: 720 }, (_, n) => timeWords(n))).size, 720, 'cada posición se dice de una manera');
  assert.deepEqual([timeText(at('17:35', 'digital24'), 'digital24'), timeText(at('1:20'), 'digital'), timeText(at('1:20'), 'romanos')], ['las 17:35', 'la 1:20', 'la una y veinte']);
  assert.deepEqual([1, 50, 60, 95, -120, 61].map(durationText), ['1 minuto', '50 minutos', '1 hora', '1 hora y 35 minutos', '2 horas', '1 hora y 1 minuto']);
});

test('quien no ve el reloj oye la posición, y la hora solo si no es la respuesta', () => {
  assert.equal(sayClock({ face: 'numeros', say: 'place' }, at('5:20')), 'larga en el 4, corta entre el 5 y el 6');
  assert.equal(sayClock({ face: 'numeros', say: 'time' }, at('5:20')), 'las cinco y veinte');
  assert.equal(sayClock({ face: 'digital24', say: 'place' }, 1055), '17:35');
  assert.deepEqual([longPlace(at('8:47')), longPlace(at('8:01')), shortPlace(at('12:30')), shortPlace(at('9:00'))], ['2 rayitas después del 9', '1 rayita después del 12', 'entre el 12 y el 1', 'en el 9']);
});

test('las agujas van engranadas', () => {
  assert.deepEqual(clockAngles(at('3:30')), { short: 105, long: 180 }); // entre el 3 (90°) y el 4 (120°)
  assert.deepEqual([angleAt(0, -10), angleAt(10, 0), angleAt(0, 10), angleAt(-10, 0)], [0, 90, 180, 270]);
  assert.deepEqual([snapClock(322.4, 5), snapClock(322.6, 5), snapClock(718, 5), snapClock(44, 30), snapClock(1438, 5, 1440)], [320, 325, 0, 30, 0]);
  // La larga, girada poco a poco: al pasar por las 12 cambia la hora, hacia delante y hacia atrás.
  const drag = (from, angles) => angles.reduce(dragLong, from);
  assert.equal(drag(at('3:55'), [335, 345, 355, 5, 12]), at('4:02'));
  assert.equal(drag(at('4:05'), [20, 5, 355, 330]), at('3:55'));
  assert.equal(drag(at('12:05'), [10, 350, 330]), at('11:55'));
  assert.equal(drag(0, Array.from({ length: 36 }, (_, i) => ((i + 1) * 10) % 360)), at('1:00'), 'una vuelta entera es una hora');
  // La corta salta de hora en hora y no mueve la larga.
  assert.equal(placeShort(at('12:20'), 160), at('5:20'));
  assert.equal(placeShort(at('12:20'), 150), at('5:20'));
  assert.equal(placeShort(at('5:20'), 2), at('12:20'));
  for (let n = 0; n < 720; n += 1) assert.equal(placeShort(n, clockAngles(n).short), n);
  assert.deepEqual([tapLong(at('5:20'), 270, 5), tapLong(at('5:20'), 358, 5), tapLong(at('5:20'), 285, 1)], [at('5:45'), at('5:00'), at('5:48')]);
  assert.deepEqual([turnClock(at('12:00'), -5), turnClock(at('11:55'), 5)], [at('11:55'), at('12:00')]);
  assert.deepEqual([shortestTurn(at('11:50'), at('12:10')), shortestTurn(at('12:10'), at('11:50'))], [20, -20]);
});

test('el reloj digital: horas y minutos por separado', () => {
  const t = at('17:55', 'digital24');
  assert.deepEqual([turnDigits(t, 'minute', 5, 'digital24'), turnDigits(t, 'hour', 1, 'digital24'), turnDigits(at('23:00', 'digital24'), 'hour', 1, 'digital24'), turnDigits(0, 'minute', -10, 'digital24')], [at('17:00', 'digital24'), at('18:55', 'digital24'), 0, 50]);
  assert.deepEqual([turnDigits(at('12:30'), 'hour', 1, 'digital'), turnDigits(at('1:30'), 'hour', -1, 'digital')], [at('1:30'), at('12:30')]);
  assert.deepEqual([digitSteps(1), digitSteps(5), digitSteps(30)], [[1, 10], [5], [30]]);
});

test('a las 12:00, con una aguja encima de otra, se puede coger cualquiera', () => {
  const R = DIAL.minRadius;
  assert.ok((DIAL.long - DIAL.short) * R >= DIAL.touch, 'los dos blancos de 44 px no se pisan');
  assert.equal(grabbedHand(0, 0, -DIAL.long * R, R), 'long');
  assert.equal(grabbedHand(0, 0, -DIAL.short * R, R), 'short');
  assert.equal(grabbedHand(0, 0, R * 0.6, R), null);
  for (let n = 0; n < 720; n += 1) for (const hand of ['long', 'short']) {
    const turn = (clockAngles(n)[hand] * Math.PI) / 180, far = DIAL[hand] * R;
    assert.equal(grabbedHand(n, Math.sin(turn) * far, -Math.cos(turn) * far, R), hand, `${timeDigits(n)}: su propia asa manda`);
  }
});

test('dinero: siempre en céntimos enteros y escrito con coma', () => {
  assert.deepEqual([340, 500, 36, 1, 100, 105, 1530, 0].map(moneyText), ['3,40 €', '5 €', '36 céntimos', '1 céntimo', '1 €', '1,05 €', '15,30 €', '0 €']);
  assert.deepEqual(parsePurse('3x20c+2x2e+1e+20c'), [[200, 2], [100, 1], [20, 4]]);
  assert.deepEqual(['', '3e', '2x', '100c', '0x2e', '2.5e', '1e +2e', null, 5].map(parsePurse), Array(9).fill(null));
  assert.deepEqual([pieceName(200), pieceName(500), pieceName(1, 3), pieceName(100, 1), pieceName(1000, 2)], ['moneda de 2 euros', 'billete de 5 euros', '3 monedas de 1 céntimo', '1 moneda de 1 euro', '2 billetes de 10 euros']);
  assert.equal(piecesText([20, 200, 20, 100]), '2 € + 1 € + 2 × 20 cént.');
  assert.deepEqual([piecesNoun([100]), piecesNoun([500, 500]), piecesNoun([500, 1, 2])], ['1 moneda', '2 billetes', '3 piezas']);
  assert.equal(sayTray([]), 'La bandeja está vacía.');
  assert.equal(sayTray([200, 20, 20]), 'En la bandeja: 1 moneda de 2 euros y 2 monedas de 20 céntimos.');
  assert.equal(sayTray([200, 20, 20], { total: true }), 'En la bandeja: 1 moneda de 2 euros y 2 monedas de 20 céntimos. En total, 2,40 €.');
  assert.ok(MONEY.every(Number.isInteger));
});

test('las menos piezas: igual que probándolas todas', () => {
  const purses = ['3x20c+50c+3x10c', '2x2e+1e+2x50c+3x20c', '5c+4x20c+50c+3x10c', '2x5e+3x2e+4x1e'];
  for (const text of purses) {
    const purse = parsePurse(text), least = new Map(), ways = new Map(), exact = new Map();
    (function all(i, sum, count) {
      if (i === purse.length) {
        least.set(sum, Math.min(least.get(sum) ?? 99, count)); ways.set(sum, (ways.get(sum) ?? 0) + 1); exact.set(`${sum}|${count}`, true);
        return;
      }
      for (let k = 0; k <= purse[i][1]; k += 1) all(i + 1, sum + k * purse[i][0], count + k);
    }(0, 0, 0));
    const top = Math.max(...least.keys());
    for (let sum = 5; sum <= top + 5; sum += 5) {
      assert.equal(bestPayment(sum, purse)?.length, least.get(sum), `${text}: ${sum}`);
      assert.equal(countPayments(sum, purse), ways.get(sum) ?? 0);
      for (let n = 1; n <= 9; n += 1) {
        const way = bestPayment(sum, purse, n);
        assert.equal(Boolean(way), exact.has(`${sum}|${n}`), `${text}: ${sum} con ${n}`);
        if (way) assert.ok(way.length === n && sumOf(way) === sum);
      }
    }
  }
  assert.deepEqual(bestPayment(60, parsePurse('50c+3x20c+10x1c')), [20, 20, 20], 'empezar por la más grande no siempre es lo mejor');
});

test('los monederos más grandes se resuelven al momento', () => {
  const started = performance.now();
  for (const n of [null, 7, 12, 19]) bestPayment(18888, parsePurse('3x50e+3x20e+3x10e+3x5e+3x2e+3x1e+3x50c+3x20c'), n);
  assert.ok(performance.now() - started < 500);
});

test('qué respuesta se admite', () => {
  const five = clock('5:20'), minute = clock('8:47', { step: 1 }), day = clock('17:35', { face: 'digital24' });
  assert.deepEqual([320, 0, 715, 322, 720, -5, 5.5, '320', true, null, [320], {}, NaN].map((x) => isHandsAnswer(five, x)), [true, true, true, false, false, false, false, false, false, false, false, false, false]);
  assert.deepEqual([isHandsAnswer(minute, 322), isHandsAnswer(day, 1435), isHandsAnswer(day, 1440)], [true, true, false]);
  const coins = pay(340, '2x2e+1e+3x20c');
  const given = [[], [200], [20, 200, 20], [200, 200, 200], [50], [300], [20.5], ['200'], 200, null, 'x', Array(25).fill(20), [[200]]];
  assert.deepEqual(given.map((x) => isHandsAnswer(coins, x)), [true, true, true, false, false, false, false, false, false, false, false, false, false]);
  assert.deepEqual([cleanHands([20, 200, 20]), cleanHands([]), cleanHands(0), cleanHands(null)], [[200, 20, 20], null, 0, null]);
  assert.deepEqual([0, 1439, 1440, [], [200], [7], '3', undefined].map(looksLikeHands), [true, true, false, true, true, false, false, false]);
  // Igual con la pregunta pública, que es lo que tiene la pantalla.
  for (const q of [five, minute, day, coins]) for (const x of [322, 320, 1435, [200], [200, 200, 200]]) assert.equal(isHandsAnswer({ t: q.t, hands: publicHands(q) }, x), isHandsAnswer(q, x));
});

test('qué vale: la hora exacta y cualquier pago que cumpla', () => {
  assert.deepEqual([320, 325, 0, null].map((x) => isHandsRight(clock('5:20'), x)), [true, false, false, false]);
  assert.ok([180, 540].every((x) => isHandsRight(clock(['3:00', '9:00']), x)));
  const any = pay(340, PURSE);
  assert.ok([[200, 100, 20, 20], [100, 100, 100, 20, 10, 10], [200, 50, 50, 20, 20]].every((x) => isHandsRight(any, x)));
  assert.ok(![[200, 100, 2, 2], [200], null].some((x) => isHandsRight(any, x)));
  const five = pay(100, '2x50c+6x20c+6x10c', { pieces: 5, same: true });
  assert.deepEqual([[20, 20, 20, 20, 20], [50, 20, 10, 10, 10], [50, 50]].map((x) => isHandsRight(five, x)), [true, false, false]);
  const same = pay(100, '1e+2x50c+6x20c', { same: true });
  assert.deepEqual([[50, 50], [20, 20, 20, 20, 20], [100]].map((x) => isHandsRight(same, x)), [true, true, false]);
  const fewest = pay(60, '50c+3x20c+4x5c', { fewest: true });
  assert.deepEqual([[20, 20, 20], [50, 5, 5]].map((x) => isHandsRight(fewest, x)), [true, true]);
  assert.equal(isHandsRight(fewest, [20, 20, 5, 5, 5, 5]), false);
});

test('antes de corregir no viaja nada que diga la respuesta', () => {
  assert.deepEqual(publicHands(clock('5:20', { from: '4:00' })), { face: 'numeros', step: 5, from: 240, say: 'place' });
  assert.deepEqual(publicHands(clock('4:30', { from: '3:40', base: '3:40', shift: 50 })), { face: 'numeros', step: 5, from: 220, say: 'time' });
  assert.deepEqual([1, 2, 3, 4].map((d) => publicHands(pay(240, '2e+3x20c', { d, fewest: true, cost: 260, paid: 500 }))), [true, true, false, false].map((total) => ({ purse: [[200, 1], [20, 3]], total })));
});

test('la respuesta en palabras', () => {
  assert.equal(answerText(clock('5:20'), rightAnswer(clock('5:20'))), 'Las cinco y veinte');
  assert.equal(answerText(clock(['3:00', '9:00']), [180, 540]), 'Las tres en punto o las nueve en punto');
  assert.equal(answerText({ t: 'clock', hands: { face: 'digital24' } }, 1055), 'Las 17:35');
  assert.equal(answerText(pay(340, PURSE), [200, 100, 20, 20]), '3,40 € (2 € + 1 € + 2 × 20 cént.)');
  assert.equal(answerText(pay(200, PURSE), [200]), '2 €');
  assert.deepEqual([answerText(clock('5:20'), null), answerText(pay(200, PURSE), null), answerText(clock('12:05'), 0)], ['', '', 'Las doce en punto']);
});

const verdict = (q, answer) => { const { right, slip, text, hint, good } = handsVerdict(solutionOf(q), answer); return [right, slip, [text, hint, good].filter(Boolean).join(' ')]; };
test('el fallo del reloj, explicado', () => {
  assert.deepEqual(verdict(clock('5:20'), at('4:25')), [false, 'swap', 'Has puesto las cuatro y veinticinco. Has cambiado las agujas. La corta es la de las horas; la larga, la de los minutos. Eran las cinco y veinte.']);
  assert.deepEqual(verdict(clock('5:20'), at('5:20')), [true, null, '¡Eso es! Las cinco y veinte.']);
  assert.deepEqual(verdict(clock('1:15'), null), [false, null, 'Era la una y cuarto.']);
  assert.deepEqual(verdict(clock(['3:00', '9:00']), at('6:00')), [false, null, 'Has puesto las seis en punto. Valían las tres en punto o las nueve en punto.']);
  assert.deepEqual(verdict(clock('5:10'), at('5:50')), [false, 'number', 'Has puesto las seis menos diez. Con la larga en el 10 son 50 minutos: de un número al siguiente van 5. Eran las cinco y diez.']);
  assert.deepEqual(verdict(clock('3:45'), at('4:15')), [false, 'past', 'Has puesto las cuatro y cuarto. Todavía no son las cuatro: faltan 15 minutos. Eran las cuatro menos cuarto.']);
  const later = clock('4:30', { from: '3:40', base: '3:40', shift: 50 });
  const slips = [
    [clock('5:20'), '6:20', 'hour'], [clock('5:20'), '5:35', 'minutes'], [clock('5:20'), '1:40', null], [clock('4:15'), '3:45', 'to'], [later, '2:50', 'back'], [later, '3:40', 'still'],
    [clock('17:35', { face: 'digital24' }), '5:35', 'half-day'], [clock('0:15', { face: 'digital24' }), '12:15', 'half-day'], [clock('5:20', { face: 'digital' }), '4:25', null],
    [clock('7:30', { step: 30 }), '6:30', 'hour'], [clock('3:00', { step: 15 }), '12:15', 'swap'], [clock('9:00'), '12:45', 'swap'],
  ];
  for (const [q, put, slip] of slips) assert.equal(verdict(q, at(put, q.face))[1], slip, `${q.a} → ${put}`);
  assert.equal(nearestRight(solutionOf(clock(['3:00', '9:00'])), at('8:00')), at('9:00'));
});

test('de cualquier hora a cualquier otra, la frase está bien hecha', () => {
  for (const face of ['numeros', 'digital24']) for (let good = 0; good < (face === 'digital24' ? 1440 : 720); good += 35) for (let put = 0; put < (face === 'digital24' ? 1440 : 720); put += 5) {
    const [right, slip, text] = verdict(clock(timeDigits(good, face), { face }), put);
    assert.equal(right, put === good);
    assert.ok(!/undefined|null|NaN| {2}|\.\.|\blas (una|1:)|\bson la una|\b(faltan|han pasado) 1 /.test(text), `${slip}: ${text}`);
    assert.ok(text.length <= 175, text);
  }
});

test('el fallo del dinero, explicado', () => {
  const q = pay(340, PURSE);
  assert.deepEqual(verdict(q, [200, 100, 2, 2]), [false, 'tenths', 'Has puesto 3,04 €. Faltan 36 céntimos. 3,40 € son 3 euros y 40 céntimos. Una forma buena: 2 € + 1 € + 2 × 20 cént.']);
  assert.deepEqual(verdict(q, [100, 100, 100, 20, 20]), [true, null, '¡Eso es! 3,40 €, justo.']);
  assert.deepEqual(verdict(q, null), [false, null, 'Eran 3,40 €. Una forma buena: 2 € + 1 € + 2 × 20 cént.']);
  const change = pay(240, PURSE, { cost: 260, paid: 500 });
  assert.deepEqual(verdict(change, [200, 50, 10]).slice(1), ['cost', 'Has puesto 2,60 €. Sobran 20 céntimos. Eso es lo que cuesta. El cambio es lo que sobra de 5 €. Una forma buena: 2 € + 2 × 20 cént.']);
  assert.equal(verdict(change, [500])[1], 'paid');
  assert.equal(verdict(pay(100, '2x50c+6x20c+6x10c', { pieces: 5, same: true }), [50, 50])[2], 'Has puesto 1 €, que es lo justo, pero con 2 monedas. Tenían que ser 5. Una forma buena: 5 × 20 cént.');
  assert.equal(verdict(pay(100, '1e+2x50c+6x20c', { same: true }), [100])[1], 'same');
  assert.equal(verdict(pay(280, '2e+2x1e+2x50c+2x20c+3x10c', { fewest: true }), [100, 100, 50, 20, 10])[2], 'Has puesto 2,80 €, que es lo justo, pero con 5 monedas. Se puede con 4. Una forma buena: 2 € + 50 cént. + 20 cént. + 10 cént.');
  assert.deepEqual([[pay(300, PURSE), [1, 2]], [pay(400, PURSE), [100, 50, 20, 20]], [pay(300, PURSE), [200]], [pay(300, PURSE), [200, 200]]].map(([x, list]) => verdict(x, list)[1]), ['units', 'count', null, null]);
  assert.match(verdict(pay(300, PURSE), [200])[2], /Falta 1 €\./);
});

test('el reparto de una clase: qué se ha puesto y nunca quién', () => {
  assert.deepEqual(handsTally(clock('5:20'), [320, 265, 320, null, 265, 320, 0]), {
    kind: 'hands', none: 1, hands: [{ value: 320, text: 'Las cinco y veinte', right: true, count: 3 }, { value: 265, text: 'Las cuatro y veinticinco', right: false, count: 2 }, { value: 0, text: 'Las doce en punto', right: false, count: 1 }],
  });
  const tally = handsTally(pay(100, '1e+2x50c+6x20c', { same: true }), [[50, 50], [20, 20, 20, 20, 20], [100], [50], null]);
  assert.deepEqual(tally.hands.map((x) => [x.text, x.right, x.count]), [['1 €', true, 2], ['50 céntimos', false, 1], ['1 €, con otras piezas', false, 1]]);
});

test('forma de una pregunta de poner el reloj', () => {
  const fields = (a, more) => formatErrors(clock(a, more)).map((e) => e.field);
  assert.deepEqual(formatErrors(clock('5:20')), []);
  assert.deepEqual(formatErrors(clock('4:30', { from: '3:40', base: '3:40', shift: 50 })), []);
  assert.deepEqual(formatErrors(clock('5:15', { base: '18:45', shift: -90 })), []);
  assert.deepEqual([fields('5:22'), fields('5:20', { step: 15 }), fields('17:20'), fields('5:20', { face: 'cuco' }), fields('5:20', { step: 7 }), fields('12:00'), fields('5:20', { from: '5:20' })], [['a'], ['a'], ['a'], ['face'], ['step'], ['from'], ['from']]);
  assert.deepEqual([fields(['3:00', '3:00']), fields([]), fields('4:35', { base: '3:40', shift: 50 }), fields('4:30', { base: '3:40' }), fields('4:30', { base: '3:40', shift: 0 }), formatErrors({ ...clock('5:20'), a: '5:20' }).map((e) => e.field)], [['a'], ['a'], ['a'], ['shift'], ['shift'], ['a']]);
  assert.deepEqual(Object.keys(CLOCK_FACES).map((face) => fields('5:20', { face })), Array(5).fill([]));
  assert.equal(handsQuestionErrors(clock('5:20', { img: 'reloj:5:25', alt: 'Un reloj.' })).errors.length, 1);
  assert.equal(handsQuestionErrors(clock('17:35', { face: 'digital24', img: 'reloj:5:35', alt: 'Un reloj.' })).errors.length, 0);
  assert.equal(handsQuestionErrors(clock('5:20', { face: 'digital', img: 'reloj:5:20', alt: 'Reloj que marca las cinco y veinte.' })).warnings.length, 1);
  assert.equal(handsQuestionErrors(clock('5:22', { step: 1, d: 1 })).errors.length, 1);
});

test('forma de una pregunta de pagar: con solución y sin regalarla', () => {
  const fields = (...q) => formatErrors(pay(...q)).map((e) => e.field), bad = (...q) => handsQuestionErrors(pay(...q)).errors.length;
  assert.deepEqual([fields(340, PURSE), fields(3.4, PURSE), fields(340, '2x3e'), fields(340, '2x2e+1e'), fields(340, '9x2e+9x1e+9x20c'), fields(0, PURSE)], [[], ['a'], ['purse'], ['purse'], ['purse'], ['a']]);
  assert.deepEqual([fields(240, PURSE, { cost: 250, paid: 500 }), fields(240, PURSE, { cost: 260 }), fields(240, PURSE, { fewest: true, pieces: 3 }), fields(240, PURSE, { same: 1 }), fields(100, '3x50c', { pieces: 5 })], [['cost'], ['cost'], ['fewest'], ['same'], ['purse']]);
  assert.deepEqual([bad(340, '2x2e+1e+2x20c'), bad(300, '2e+1e'), bad(200, '2e+2x1e'), bad(280, '2e+50c+20c+10c+5c', { fewest: true }), bad(100, '5x20c', { pieces: 5 }), bad(200, '4x1e')], [0, 1, 1, 1, 1, 1]);
  assert.equal(handsQuestionErrors({ ...pay(340, '2x2e+1e+2x20c'), q: 'Cuesta 3.40 €.' }).errors.length, 1);
  assert.equal(handsQuestionErrors({ ...pay(340, '2x2e+1e+2x20c'), q: 'Cuesta 3,4 €.' }).errors.length, 1);
  assert.deepEqual(goodPayment(pay(100, '1e+2x50c+6x20c', { same: true })), [50, 50]);
});

test('el validador: su archivo, sus ids y nada de sonidos', () => {
  const pack = { id: 'relojes', questions: makeHandsQuestions('relojes') };
  const { errors, valid } = validateHandsPack(pack, 'relojes', () => true);
  assert.deepEqual(errors, []);
  assert.equal(valid.length, 40);
  assert.equal(kindOfPack(pack), 'hands');
  const wrong = (change) => validateHandsPack({ id: 'relojes', questions: [{ ...clock('5:20'), ...change }] }, 'relojes', () => true).errors;
  assert.deepEqual(wrong({}), []);
  for (const change of [{ id: 'relojes-2-201' }, { t: 'tap' }, { a: ['5:22'] }, { hands: {} }, { snd: 'x' }, { q: 'Cuesta 3.40 €' }, { x: '' }, { d: 3 }]) assert.ok(wrong(change).length >= 1, JSON.stringify(change));
  const twice = [clock('5:20'), clock('5:20', { id: 'relojes-2-502' }), clock('5:25', { id: 'relojes-2-503' })];
  assert.match(validateHandsPack({ id: 'relojes', questions: twice }, 'relojes', () => true).errors.join(), /duplicada/);
  assert.ok(validateFormatPack({ id: 'relojes', questions: [clock('5:20')] }, 'relojes', () => true).errors.length);
  assert.ok(validateSoundPack({ id: 'relojes', questions: [clock('5:20')] }, 'relojes', () => true, () => null).errors.length);
});

test('las preguntas de content/hands-questions están bien, esté o no su planeta', () => {
  const dir = new URL('../../content/hands-questions/', import.meta.url), images = JSON.parse(readFileSync(new URL('../images.json', dir), 'utf8'));
  for (const file of readdirSync(dir)) {
    const id = file.slice(0, -5);
    assert.deepEqual(validateHandsPack(JSON.parse(readFileSync(new URL(file, dir), 'utf8')), id, (ref) => Object.hasOwn(images, ref)).errors, [], file);
  }
});

test('la carpeta de contenido de prueba arranca con los dos planetas', () => {
  const root = mkdtempSync(join(tmpdir(), 'tg-hacer-'));
  try {
    const { packs, skipped } = loadPacks(contentWithHands(join(root, 'content')).CONTENT_DIR, { warn: () => {}, info: () => {} });
    assert.deepEqual(skipped, []);
    for (const { id } of HANDS_PLANETS) assert.ok(packs.find((pack) => pack.id === id).questions.length >= 400, id);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
