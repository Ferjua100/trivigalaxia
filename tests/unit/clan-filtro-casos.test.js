// El filtro del chat del clan (docs/CLAN.md §9.2): el anexo B entero, y las listas de tests/fixtures/clan-filtro.json. Nombres inventados.
// Si falla algo de aquí, CLAN.chat.ownReady vuelve a `false`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { callNames, checkChat, tidyChat } from '../../server/lib/chatFilter.js';

const { anexoB, profe, buenas, malas, sePreguntan, seCuelan } = JSON.parse(readFileSync(new URL('../fixtures/clan-filtro.json', import.meta.url), 'utf8'));
const names = ['Marcos', 'Lucía', 'Pablo', 'Ana', 'Leo', 'Noa', 'Pilar'], kids = ['Lucas', 'Marta', 'Hugo', 'Ana'];
const says = (text, opts) => { const r = checkChat(text, opts); return r.ok ? 'sale' : r.action; };

test('anexo B: pide ayuda, se para, se pregunta y sale', () => {
  const bad = [];
  for (const [want, list] of Object.entries(anexoB)) for (const text of list) {
    const got = says(text, { names });
    if (want === 'para' ? !['stop', 'format'].includes(got) : got !== want) bad.push(`${want} → ${got}: ${text}`);
  }
  assert.deepEqual(bad, []);
  assert.equal(Object.values(anexoB).flat().length, 93 + 4);
});

test('un teléfono cifra a cifra se para en la séptima, y a los cinco minutos se vuelve a empezar', () => {
  const run = (step) => { const recent = []; let n = 0; for (const text of '612345678') { const at = n++ * step, r = checkChat(text, { recent, now: at }); if (!r.ok) return [n, r.reason]; recent.push({ text, at }); } return null; };
  assert.deepEqual(run(20_000), [7, 'personal']);
  assert.equal(run(60_000), null, 'a cifra por minuto, en cinco minutos no caben siete');
  const score = []; for (const [i, text] of ['3', 'vamos 3 a 2', 'yo 4', 'y 5', 'he sacado 9 estrellas'].entries()) { assert.equal(says(text, { recent: score, now: i }), 'sale', text); score.push({ text, at: i }); }
});

test('un teléfono a trozos, aunque lleve palabras en medio, y lo que se le parece y no lo es', () => {
  const run = (...list) => { const recent = []; return list.every((text, at) => { const r = checkChat(text, { recent, now: at }); recent.push({ text, at }); return r.ok; }); };
  for (const list of [['612 jaja', '345 jaja', '678 jaja'], ['el 612', 'el 345', 'el 678']]) assert.equal(run(...list), false, list[0]);
  for (const list of [['tengo 8 cromos', 'y 12 repes', 'me faltan 30', 'Leo tiene 45'], ['voy por el 7', 'yo por el 64', 'ya voy por el 65', '66'], ['gané 750 copas', 'yo 812 copas', 'yo 990 copas']]) assert.equal(run(...list), true, list[0]);
});

test('si escribe el profe, solo enlaces, correos y teléfonos', () => {
  for (const text of profe.sale) assert.equal(says(text, { teacher: true, names }), 'sale', text);
  for (const text of profe.para) assert.equal(says(text, { teacher: true, names }), 'stop', text);
});

test('frases de niños: no se para ninguna buena, y de las malas solo pasan las que se sabe', () => {
  assert.ok(buenas.length >= 110 && malas.length >= 110);
  assert.deepEqual(buenas.filter((text) => says(text, { names: kids }) !== 'sale'), []);
  assert.deepEqual(malas.filter((text) => says(text, { names: kids }) === 'sale').sort(), [...seCuelan].sort());
  assert.deepEqual(malas.filter((text) => says(text, { names: kids }) === 'ask').sort(), [...sePreguntan].sort());
});

test('la pregunta: con `sure` sale marcado, pero `sure` no se salta lo que se para', () => {
  assert.deepEqual(checkChat('Pablo jajaja', { names, sure: true }), { ok: true, text: 'Pablo jajaja', look: true });
  assert.equal(says('Pilar vaca', { names, sure: true }), 'stop');
  assert.equal(says('mi padre me pega, Pablo', { names, sure: true }), 'help');
  assert.equal(says('Marta no ha venido hoy, está mala', { names: kids }), 'sale', 'faltar a clase no es un cotilleo');
});

test('quien amenaza no pide ayuda, y quien cuenta que le amenazan, sí', () => {
  assert.equal(checkChat('te voy a pegar en el recreo').reason, 'threat');
  assert.equal(checkChat('mi padre me dice te voy a pegar').action, 'help');
  assert.equal(checkChat('si se lo cuentas a la profe te enteras').reason, 'threat');
  assert.equal(checkChat('voy a matar al jefe del nivel 5').ok, true);
});

test('lo que sale se ve como se escribió: acentos, ordinales y emojis; lo invisible y las letras disfrazadas, fuera', () => {
  assert.equal(checkChat('  ¡Vamos 3.º B!  ❤️ 👍🏽 ').text, '¡Vamos 3.º B! ❤️ 👍🏽');
  assert.equal(tidyChat('ho\u200bla ｃｌａｎ\n'), 'hola clan');
  assert.equal(checkChat('a'.repeat(101)).action, 'format'); assert.equal(checkChat(' \u200b ').reason, 'empty');
  for (const odd of [null, undefined, 7, {}]) assert.equal(typeof checkChat(odd).ok, 'boolean');
});

test('los nombres: el apodo sin cifras y el primero del nombre en clase; un apodo raro no rompe nada', () => {
  assert.deepEqual(callNames({ username: 'Leo_10', alias: 'Leonardo G.' }), ['leo', 'leonardo']);
  assert.deepEqual(callNames({ username: 'X(.*', alias: null }), []);
  assert.equal(says('Leo, qué pesado', { names: callNames({ username: 'Leo_10', alias: null }) }), 'ask');
});

test('un mensaje retorcido no para el servidor', () => {
  for (const text of ['te '.repeat(700), 'vivo en '.repeat(200), 'si lo cuentas '.repeat(150), '1 '.repeat(1000), 'a'.repeat(2000)]) {
    const t = performance.now(); checkChat(text); assert.ok(performance.now() - t < 400, text.slice(0, 20));
  }
});
