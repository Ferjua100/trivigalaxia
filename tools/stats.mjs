#!/usr/bin/env node
// Resumen del servidor de TriviGalaxia leyendo la base de datos directamente (no hace falta que el
// juego esté encendido ni tener cuenta de administrador).
//
//   node tools/stats.mjs              resumen en texto
//   node tools/stats.mjs --json       lo mismo en JSON
//   DATA_DIR=/data node tools/stats.mjs
import Database from 'better-sqlite3';
import { existsSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { GAME_NAME } from '../shared/constants.js';
import { loadConfig } from '../server/config.js';
import { DB_FILENAME } from '../server/db/index.js';
import { addDays, gameDay } from '../server/lib/dates.js';

const TOP = 5;

/**
 * @param {string} dataDir carpeta de la base de datos
 * @param {number} [now] ms epoch
 */
export function readStats(dataDir, now = Date.now()) {
  const file = join(dataDir, DB_FILENAME);
  if (!existsSync(file)) throw new Error(`no existe la base de datos ${file} (¿DATA_DIR correcto?)`);
  const db = new Database(file, { readonly: true, fileMustExist: true });
  try {
    const today = gameDay(now);
    const weekDay = addDays(today, -6);
    const one = (query, ...params) => db.prepare(query).get(...params);
    return {
      day: today,
      users: one(`SELECT COUNT(*) AS total, COALESCE(SUM(last_login_day = ?), 0) AS activeToday, COALESCE(SUM(last_login_day >= ?), 0) AS activeLast7Days,
        COALESCE(SUM(created_at >= ?), 0) AS newLast7Days FROM users`, today, weekDay, now - 7 * 86_400_000),
      games: one('SELECT COUNT(*) AS total, COALESCE(SUM(day = ?), 0) AS today, COALESCE(SUM(day >= ?), 0) AS last7Days, COALESCE(SUM(online), 0) AS online FROM game_history', today, weekDay),
      answers: one('SELECT COALESCE(SUM(answers), 0) AS total, COALESCE(SUM(correct), 0) AS correct FROM answer_stats'),
      topPacks: db.prepare('SELECT pack_id AS packId, SUM(answers) AS answers FROM answer_stats GROUP BY pack_id ORDER BY answers DESC LIMIT ?').all(TOP),
      topPlayers: db.prepare('SELECT username, xp, trophies FROM users ORDER BY xp DESC, id LIMIT ?').all(TOP),
      customPacks: one('SELECT (SELECT COUNT(*) FROM custom_packs) AS packs, (SELECT COUNT(*) FROM custom_questions) AS questions'),
      database: { file, bytes: statSync(file).size, walBytes: existsSync(`${file}-wal`) ? statSync(`${file}-wal`).size : 0 },
    };
  } finally {
    db.close();
  }
}

function print(stats) {
  const kb = (bytes) => `${(bytes / 1024).toFixed(0)} kB`;
  console.log(`${GAME_NAME} — ${stats.day}`);
  console.log(`Cuentas:   ${stats.users.total} (activas hoy: ${stats.users.activeToday}, últimos 7 días: ${stats.users.activeLast7Days}, nuevas en 7 días: ${stats.users.newLast7Days})`);
  console.log(`Partidas:  ${stats.games.total} (hoy: ${stats.games.today}, últimos 7 días: ${stats.games.last7Days}, online: ${stats.games.online})`);
  console.log(`Respuestas: ${stats.answers.total} (${stats.answers.total ? Math.round((stats.answers.correct / stats.answers.total) * 100) : 0} % de acierto)`);
  console.log(`Paquetes propios: ${stats.customPacks.packs} con ${stats.customPacks.questions} preguntas`);
  if (stats.topPacks.length) console.log(`Planetas más jugados: ${stats.topPacks.map((p) => `${p.packId} (${p.answers})`).join(', ')}`);
  if (stats.topPlayers.length) console.log(`Jugadores con más XP: ${stats.topPlayers.map((p) => `${p.username} (${p.xp})`).join(', ')}`);
  console.log(`Base de datos: ${stats.database.file} — ${kb(stats.database.bytes)} (+ ${kb(stats.database.walBytes)} de diario)`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const { values } = parseArgs({ options: { json: { type: 'boolean' }, 'data-dir': { type: 'string' } } });
    const stats = readStats(values['data-dir'] ? resolve(values['data-dir']) : loadConfig().DATA_DIR);
    if (values.json) console.log(JSON.stringify(stats, null, 2)); else print(stats);
  } catch (err) {
    console.error(`✗ ${err.message}`);
    process.exit(1);
  }
}
