// Una partida de Multiplica Birds con la forma de las de verdad, para las pruebas.
import { gzipSync } from 'node:zlib';
import { PARTIDA, SECCIONES } from '../shared/birds/contrato.js';
import { NIVELES, nivelPorId } from '../shared/birds/niveles.js';

/** `marca`: un número para saber cuál es: las cuentas bien que lleva. */
export const partida = (nombre = 'Ana', marca = 0, mas = {}) => ({
  version: PARTIDA.version, ...Object.fromEntries(Object.keys(SECCIONES).map((s) => [s, {}])),
  achievements: { counters: { correct: marca } }, settings: { playerName: nombre, music: 0.6, sfx: 0.8 }, stats: { answers: [], byFact: {}, sessions: [] }, ...mas,
});
export const W1 = '0000000000000001', W2 = '0000000000000002';
/** La manda como la manda la web. `crudo`: el cuerpo, tal cual. */
export const manda = (client, save, { rev = 0, writer = W1, seq = 1, crudo, tipo = 'application/octet-stream' } = {}) =>
  client.put(`/api/birds/save?rev=${rev}&writer=${writer}&seq=${seq}`, crudo ?? gzipSync(JSON.stringify(save)), { headers: { 'content-type': tipo } });

// ───────── lo que paga (docs/BIRDS.md §6) ─────────
/** `n` cuentas bien de ese nivel (y `mal`, mal), como las manda el juego. */
export function cuentas(id, n = 5, mal = 0) {
  const l = nivelPorId(id), t = l ? l.tablas.at(-1) : 2, [de, a] = [l?.factor?.[0] ?? 1, l?.factor?.[1] ?? 10];
  return Array.from({ length: n + mal }, (_, i) => { const b = de + (i % (a - de + 1)); return { a: t, b, dicho: i < n ? t * b : t * b + 1, ms: 2500 }; });
}
export const resultado = (nivel, mas = {}) => ({ tipo: 'nivel', nivel, fin: 'gana', estrellas: 3, bote: 0, respuestas: cuentas(nivel), dificultad: 'facil', tabla: 10, ...mas });
/** Empieza, deja pasar el tiempo y cierra. Devuelve { run, body, status, ...respuesta } */
export async function juega(srv, client, nivel, mas = {}, { ms = 60_000 } = {}) {
  const body = resultado(nivel, mas), { run } = (await client.post('/api/birds/partidas', { tipo: body.tipo, nivel: body.nivel })).body;
  srv.advanceTime(ms);
  const res = await client.post(`/api/birds/partidas/${run}`, body);
  return { run, mandado: body, status: res.status, ...res.body };
}
/** Da por superados esos niveles, sin jugarlos. */
export function superados(srv, userId, ids, estrellas = 3) {
  const q = srv.db.prepare('INSERT OR REPLACE INTO birds_levels (user_id, id, superado, estrellas) VALUES (?, ?, 1, ?)');
  for (const id of ids) q.run(userId, id, estrellas);
}
export const campana = (hasta) => NIVELES.filter((l) => l.clase === 'campana' && l.mundo <= hasta).map((l) => l.id);
