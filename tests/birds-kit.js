// Una partida de Multiplica Birds con la forma de las de verdad, para las pruebas.
import { gzipSync } from 'node:zlib';
import { PARTIDA, SECCIONES } from '../shared/birds/contrato.js';

export const partida = (nombre = 'Ana', monedas = 0, mas = {}) => ({
  version: PARTIDA.version, ...Object.fromEntries(Object.keys(SECCIONES).map((s) => [s, {}])),
  player: { name: nombre, xp: 0, level: 1, coins: monedas, gems: 0 }, settings: { playerName: nombre, music: 0.6, sfx: 0.8 }, stats: { answers: [], byFact: {}, sessions: [] }, ...mas,
});
export const W1 = '0000000000000001', W2 = '0000000000000002';
/** La manda como la manda la web. `crudo`: el cuerpo, tal cual. */
export const manda = (client, save, { rev = 0, writer = W1, seq = 1, crudo, tipo = 'application/octet-stream' } = {}) =>
  client.put(`/api/birds/save?rev=${rev}&writer=${writer}&seq=${seq}`, crudo ?? gzipSync(JSON.stringify(save)), { headers: { 'content-type': tipo } });
