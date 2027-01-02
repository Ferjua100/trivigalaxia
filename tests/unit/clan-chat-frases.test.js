// Las frases preparadas del chat del clan (docs/CLAN.md §8.1 y anexo A).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { phraseText, slotOfText } from '../../shared/clan-frases.js';
import { checkChat } from '../../server/lib/chatFilter.js';
import createPhrases from '../../server/services/clanPhrases.js';

const { topics, slots } = JSON.parse(readFileSync(new URL('../../content/clan/frases.json', import.meta.url), 'utf8')), all = topics.flatMap((t) => t.phrases);
const make = (off = []) => createPhrases({ services: { control: { isModeOn: (mode) => !off.includes(mode) }, crosswords: { openMaps: () => ['barrio'] } } });
const kid = { id: 1, isTeacher: false }, profe = { id: 2, isTeacher: true };

test('84 de la clase en 9 temas y 7 del profe, con ids únicos y huecos que existen', () => {
  const mine = topics.filter((t) => !t.teacher);
  assert.deepEqual([mine.length, mine.flatMap((t) => t.phrases).length, topics.find((t) => t.teacher).phrases.length], [9, 84, 7]);
  assert.equal(new Set(all.map((p) => p.id)).size, all.length);
  for (const { text } of all) { const slot = slotOfText(text); assert.ok(!slot || slot === 'mapa' || slots[slot], text); assert.ok((text.match(/\{/g) ?? []).length <= 1, text); }
});

test('todas pasan el filtro con cualquier hueco puesto, sin preguntar', () => {
  const view = make().forUser(kid), full = { topics: [...view.topics, ...make().forUser(profe).topics], slots: view.slots };
  let n = 0;
  for (const { id, text } of all) for (const v of slotOfText(text) ? full.slots[slotOfText(text)].map((o) => o.id) : [null]) {
    const said = phraseText(full, { id, v }); n++;
    assert.ok(said && !said.includes('{'), id);
    assert.deepEqual(checkChat(said, { names: ['leo', 'ana', 'marcos'] }), { ok: true, text: said, look: false });
  }
  assert.ok(n > 130);
});

test('cada cual elige las suyas; las demás se leen', () => {
  const phrases = make(['chess']), mine = phrases.forUser(kid, ['saludos.hola-clan', 'profe.no']);
  assert.ok(!mine.topics.some((t) => t.id === 'profe')); assert.deepEqual(phrases.forUser(profe).topics.map((t) => t.id), ['profe']);
  assert.deepEqual(mine.often, ['saludos.hola-clan']); assert.deepEqual(mine.slots.mapa, [{ id: 'barrio', text: '«El barrio»' }]);
  const chess = 'jugar.alguien-para-un-ajedrez';
  assert.ok(!mine.topics.flatMap((t) => t.phrases).some((p) => p.id === chess), 'con el ajedrez apagado no se ofrece');
  assert.equal(phraseText(mine, { id: chess }), '¿Alguien para un ajedrez?', 'la de antes se sigue leyendo');
  assert.equal(phraseText(mine, { id: 'partidas.no-me-sale-el-mapa-de', v: 'castillo' }), 'No me sale el mapa de «El castillo encantado»');
  assert.equal(phraseText(mine, { id: 'de-otra-version' }), ''); assert.equal(phraseText(mine, { id: 'jugar.jugamos-cuando', v: 'nunca' }), '');
});

test('no se cuela nada por el hueco, ni una frase que no es suya', () => {
  const phrases = make(['chess']);
  assert.deepEqual(phrases.parse(kid, { id: 'jugar.jugamos-cuando', v: 'esta-tarde', extra: 'x' }), { id: 'jugar.jugamos-cuando', v: 'esta-tarde' });
  for (const bad of [null, 'x', {}, { id: 'no' }, { id: 'jugar.jugamos-cuando' }, { id: 'jugar.jugamos-cuando', v: 'tonto' }, { id: 'responder.vale', v: 'lunes' }, { id: 'partidas.no-me-sale-el-mapa-de', v: 'castillo' },
    { id: 'jugar.alguien-para-un-ajedrez' }, { id: 'profe.manana-traed-la-flauta' }, { id: 'jugar.me-ensenas-a-jugar-a-juego', v: 'ajedrez' }, { id: '__proto__' }]) assert.throws(() => phrases.parse(kid, bad), { code: 'validation' }, JSON.stringify(bad));
  assert.equal(phrases.text(phrases.parse(profe, { id: 'profe.los-deberes-son-para-el-dia', v: 'martes' })), 'Los deberes son para el martes');
});
