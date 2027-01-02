// Las cuentas de los clanes de Operation Royale para una clase (shared/royale/clanes.js y royale/src/net/clanWarLogic.js).
import assert from 'node:assert/strict';
import test from 'node:test';
import { DE_CLASE, diaDe, semanaDe, sucesor } from '../../shared/royale/clanes.js';
import { chatFilterConfig, clanNameProblem, foldName } from '../../shared/royale/filtro.js';
import * as FILTRO from '../../royale/src/net/chatFilter.js';
import { clanConfig, dayOf, pickSuccessor, weekOf } from '../../royale/src/net/clanLogic.js';
import { clanScore, clanStandings, dailyBattleCount, deckStates } from '../../royale/src/net/clanWarLogic.js';

const AHORA = Date.parse('2027-02-02T10:00:00Z'), MAZO = Array.from({ length: 8 }, (_, i) => `c${i}`);

test('el servidor y el juego cuentan igual: semana, día, quién manda después y el filtro de nombres', () => {
  for (let t = AHORA; t < AHORA + 9 * 86_400_000; t += 7_000_001) { assert.equal(semanaDe(t), weekOf(t)); assert.equal(diaDe(t), dayOf(t)); }
  const gente = { u1: { r: 4, jt: 1 }, u2: { r: 2, jt: 9 }, u3: { r: 2, jt: 5 }, u4: { r: 1, jt: 2 } };
  assert.equal(sucesor(gente, 'u1'), 'u3'); assert.equal(pickSuccessor(gente, 'u1'), 'u3'); assert.equal(sucesor({ u1: gente.u1 }, 'u1'), null);
  assert.equal(FILTRO.foldName, foldName); assert.ok(clanNameProblem('m1erda', chatFilterConfig({ clans: { chat: { blocklist: ['mierda'] } } })));
  const cfg = clanConfig({}); assert.equal(cfg.maxMembers, DE_CLASE.maxMembers); assert.equal(cfg.requests.openHours, 192);
});

test('un clan pequeño puede ganar a uno grande, y uno de una sola persona no gana por serlo', () => {
  const clan = (n, p, b = 2) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`u${n}${i}`, { n: `N${i}`, p, b, d: 0, db: 0 }]));
  const tabla = clanStandings({ grande: clan(8, 300), chico: clan(3, 400), solo: clan(1, 800) }, { grande: { name: 'G' }, chico: { name: 'C' }, solo: { name: 'S' } }, AHORA);
  assert.deepEqual(clanStandings({ a: clan(3, 400), b: clan(3, 400), c: clan(3, 100) }, {}, AHORA).map((c) => c.rank), [1, 1, 3], 'empatados en todo, el mismo puesto');
  assert.deepEqual(tabla.map(({ cid, points }) => [cid, points]), [['chico', 400], ['grande', 300], ['solo', 267]]);
  assert.equal(clanScore(0, 0), 0); assert.ok(clanScore(700 + 100, 4) > clanScore(700, 4), 'perder una batalla también suma');
});

test('con un solo mazo se juegan las cuatro batallas del día', () => {
  const mazos = [MAZO, [], [], []], hoy = (db) => ({ d: dayOf(AHORA), db, dk: { 0: 'sala' } });
  assert.equal(dailyBattleCount(mazos), 4); assert.equal(dailyBattleCount([[], [], [], []]), 0);
  assert.equal(deckStates(mazos, hoy(3), AHORA)[0].available, true); assert.equal(deckStates(mazos, hoy(4), AHORA)[0].available, false);
  assert.equal(deckStates(mazos, hoy(4), AHORA + 86_400_000)[0].available, true);
});
