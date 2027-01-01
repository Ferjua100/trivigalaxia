// Partidas de Multiplication Royale con la forma de las de verdad, para las pruebas.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { PARTIDA, SECCIONES } from '../shared/royale/contrato.js';

const contenido = (f) => JSON.parse(readFileSync(new URL(`../royale/content/${f}.json`, import.meta.url)));
/** `marca`: un número para saber cuál es, sus trofeos. */
export const partida = (nombre = 'Ana', marca = 0, mas = {}) => ({
  schemaVersion: PARTIDA.version, ...Object.fromEntries(SECCIONES.map((s) => [s, {}])), trophies: marca, profile: { name: nombre, level: 1, xp: 0 }, ...mas,
});
/** La más grande que puede hacer el juego: todo conseguido, y cada lista hasta el tope que él mismo le pone. */
export function completa() {
  const T = 1_800_000_000_000, cartas = Object.values(contenido('cards')).flat().filter((c) => c?.id).map((c) => c.id), veces = (n, f) => Array.from({ length: n }, (_, i) => f(i));
  const cosas = contenido('cosmetics'), adornos = Object.values(cosas).flat().filter((c) => c?.id).map((c) => c.id), logros = Object.values(contenido('achievements')).flat().filter((c) => c?.id).map((c) => c.id);
  return partida('Completa', 12_345, {
    cards: Object.fromEntries(cartas.map((id) => [id, { level: 12, shards: 99_999, obtainedAt: T, skin: null }])),
    cosmetics: { owned: adornos, seen: adornos, favorites: adornos, equipped: {}, pity: {}, random: {} },
    achievements: Object.fromEntries(logros.map((id) => [id, { progress: 999_999, claimed: true }])),
    math: { settings: {}, totals: { correct: 99_999, wrong: 9999, totalMs: 1e9 }, history: veces(300, (i) => ({ k: 'mul:12x12', ok: i % 9 > 0, ms: 9999, t: T + i, d: 'normal', c: 'battle' })),
      facts: Object.fromEntries(['mul', 'div', 'add', 'sub'].flatMap((op) => veces(144, (i) => [`${op}:${1 + (i % 12)}x${1 + Math.floor(i / 12)}`, { seen: 9999, correct: 9999, wrong: 999, totalMs: 9_999_999, box: 5, lastSeen: T, lastWrong: T, lastOk: true, run: 99 }]))) },
    battleHistory: veces(50, (i) => ({ t: T + i, modeId: 'competitive', arenaId: 'trono_campeones', result: 'win', crowns: 3, enemyCrowns: 2, durationSec: 300, rewards: { gold: 9999, gems: 99, xp: 999, trophies: 34, chests: ['legendary'] }, mathCorrect: 99, mathWrong: 99, opponent: 'Conde Cociente (IA)', opponentTrophies: 10_000, cardsPlayed: veces(60, (n) => cartas[n]) })),
  });
}

export const W1 = '0000000000000001', W2 = '0000000000000002';
/** La manda como la manda la web. `crudo`: el cuerpo, tal cual. */
export const manda = (client, save, { rev = 0, writer = W1, seq = 1, crudo, tipo = 'application/octet-stream' } = {}) =>
  client.put(`/api/royale/save?rev=${rev}&writer=${writer}&seq=${seq}`, crudo ?? gzipSync(JSON.stringify(save)), { headers: { 'content-type': tipo } });
