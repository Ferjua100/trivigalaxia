#!/usr/bin/env node
// Lee la base de datos y dice si algo de los deberes no cuadra (docs/DEBERES.md §22.1). Solo lee: no arregla nada, y no escribe el nombre de nadie,
// solo números de cuenta y de deberes. El juego puede estar encendido.
//
//   node tools/comprobar-deberes.mjs              DATA_DIR=/data node tools/comprobar-deberes.mjs
//   node tools/comprobar-deberes.mjs --db copia.db     otra base (una copia de seguridad ya descomprimida, por ejemplo)
//
// Sale con 0 si todo cuadra, con 1 si hay algo que mirar y con 2 si no se ha podido leer.
import Database from 'better-sqlite3';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { loadConfig } from '../server/config.js';
import { DB_FILENAME } from '../server/db/index.js';

const GRACE = 5 * 60_000;                                        // lo que está pasando ahora mismo no es un fallo: tick() va cada 30 s
const spain = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid', dateStyle: 'short', timeStyle: 'short' });   // 'AAAA-MM-DD HH:MM', como next_at

const CHECKS = [
  { id: 'sin-cofre', says: 'Ha hecho todas las paradas y no tiene el cofre', sql: `
    SELECT p.assignment_id AS assignment, p.user_id AS person FROM assignment_people p
     WHERE p.excused_at IS NULL AND (p.finished_at IS NULL OR p.chest = '')
       AND NOT EXISTS (SELECT 1 FROM assignment_tasks t WHERE t.assignment_id = p.assignment_id AND NOT EXISTS (
             SELECT 1 FROM assignment_work w WHERE w.task_id = t.id AND w.user_id = p.user_id AND w.void = 0 AND w.finished_at IS NOT NULL AND w.finished_at < @before))
       AND EXISTS (SELECT 1 FROM assignment_tasks t WHERE t.assignment_id = p.assignment_id)` },
  { id: 'cofre-en-espera', says: 'Los deberes están cerrados y el cofre sigue esperando a que mire sus fallos', sql: `
    SELECT p.assignment_id AS assignment, p.user_id AS person FROM assignment_people p JOIN assignments a ON a.id = p.assignment_id
     WHERE p.chest = 'look' AND p.excused_at IS NULL AND a.closed_at < @before` },
  { id: 'programado-pasado', says: 'Unos deberes programados tenían que haber salido ya', sql: "SELECT id AS plan, next_at AS at FROM assignment_plans WHERE kind = 'schedule' AND state = 'on' AND next_at < @minute" },
  { id: 'abierto-en-cerrados', says: 'Los deberes están cerrados y queda un trabajo a medias', sql: `
    SELECT t.assignment_id AS assignment, w.task_id AS stop, w.user_id AS person FROM assignment_work w JOIN assignment_tasks t ON t.id = w.task_id JOIN assignments a ON a.id = t.assignment_id
     WHERE w.finished_at IS NULL AND w.void = 0 AND a.closed_at < @before` },
];

/** @returns {{ ready: boolean, assignments: number, found: { id: string, says: string, rows: object[] }[] }} ready: false = esta base aún no tiene los deberes nuevos */
export function checkAssignments(db, now = Date.now()) {
  if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'assignment_people'").get()) return { ready: false, assignments: 0, found: [] };
  const args = { before: now - GRACE, minute: spain.format(now - GRACE) };
  // Con «Deberes que salen solos» apagado en el Panel no sale ninguno, y es lo que tiene que pasar
  const plansOn = (() => { try { return JSON.parse(db.prepare("SELECT value FROM app_kv WHERE key = 'teacher:control'").pluck().get() ?? 'null')?.plansOn === true; } catch { return false; } })();
  const found = CHECKS.filter(({ id }) => id !== 'programado-pasado' || plansOn).map(({ id, says, sql }) => { const query = db.prepare(sql); return { id, says, rows: query.all(sql.includes('@minute') ? { minute: args.minute } : { before: args.before }) }; }).filter(({ rows }) => rows.length);
  return { ready: true, assignments: db.prepare('SELECT COUNT(*) FROM assignments').pluck().get(), found };
}

function main() {
  const { values } = parseArgs({ options: { db: { type: 'string' } } });
  const file = values.db ? resolve(values.db) : join(loadConfig().DATA_DIR, DB_FILENAME);
  if (!existsSync(file)) throw new Error(`no existe la base de datos ${file} (¿DATA_DIR correcto?)`);
  const db = new Database(file, { readonly: true, fileMustExist: true });
  try {
    const { ready, assignments, found } = checkAssignments(db);
    if (!ready) return console.log('Esta base aún no tiene los deberes nuevos: no hay nada que mirar.');
    if (!found.length) return console.log(`Todo cuadra (${assignments} deberes mirados).`);
    for (const { says, rows } of found) {
      console.log(`\n${says}: ${rows.length}`);
      for (const { assignment, stop, person, plan, at } of rows.slice(0, 20)) console.log(`  · ${plan ? `programado ${plan}, era para ${at}` : `deberes ${assignment}${stop ? `, parada ${stop}` : ''}, cuenta ${person}`}`);
      if (rows.length > 20) console.log(`  · … y ${rows.length - 20} más`);
    }
    process.exitCode = 1;
  } finally { db.close(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(); } catch (err) { console.error(`No se ha podido mirar: ${err.message}`); process.exitCode = 2; }
}
