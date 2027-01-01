// Resumen del alumno para la profe (design/accounts/ARCHITECTURE.md §4 y §8.4): lo que el propio alumno escribe en
// students/$code/$uid. Solo apodo, avatar y datos del juego. Los límites son los de las reglas del servidor. Puro.
import { computeStats } from '../math/mathStats.js';
import { DEFAULT_ADAPTIVE } from '../math/adaptive.js';
import { arenaForTrophies } from '../battle/ladder.js';

const int = (v, min, max) => Math.max(min, Math.min(max, Math.floor(Number(v) || 0)));
export const SUMMARY_TABLES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
/** Aciertos por OPERACIÓN en la ficha (design/math_class §2.2 y §7): clave → tipo(s) de computeStats().byType. */
export const SUMMARY_OPS = { mul: 'multiplication', div: 'division', add: 'addition', sub: 'subtraction', cmb: 'combined', men: 'mental', fra: 'fractions', dec: 'decimals', wp: 'word_problem' };

/**
 * @param save      partida  @param content  contenido (arenas, version)
 * @param mathStats ctx.math.getStats() (si falta se calcula de save.math)
 * → { nick, av, tr, lv, ar, b, w, ok, ko, pt, tb: { "1".."10": { s, a, n } }, op: { mul|add|…: { a, n } }, v }   (sin `at`)
 */
export function buildStudentSummary(save, content = {}, mathStats = null, { nick = null } = {}) {
  const s = save || {};
  const ms = mathStats || computeStats(s.math || {}, { ...DEFAULT_ADAPTIVE, ...(content?.math?.adaptive || {}) });
  const tr = int(s.trophies, 0, 100000);
  const arenas = content?.arenas || [];
  const arena = arenas.length ? arenaForTrophies(arenas, tr) : null;
  const tb = {};
  for (const t of SUMMARY_TABLES) {
    const x = ms?.tables?.[t];
    if (!x || !(x.seen > 0)) continue;   // tabla sin practicar: no se escribe (la profe ve «—»)
    tb[String(t)] = { s: int(x.stars, 0, 3), a: int(Math.round((Number(x.accuracy) || 0) * 100), 0, 100), n: int(x.seen, 0, 100000000) };
  }
  const out = {
    nick: String(nick ?? s.online?.nick ?? '').slice(0, 12),
    tr,
    lv: int(s.profile?.level || 1, 1, 99),
    ar: int(Math.max(0, arenas.indexOf(arena)), 0, 99),
    b: int(s.stats?.battles, 0, 10000000),
    w: int(s.stats?.wins, 0, 10000000),
    ok: int(s.math?.totals?.correct, 0, 100000000),
    ko: int(s.math?.totals?.wrong, 0, 100000000),
    pt: int(s.stats?.playTimeSec, 0, 2000000000),
    v: String(content?.version || '').slice(0, 80),
  };
  const av = s.cosmetics?.equipped?.avatar || s.profile?.avatar;
  if (typeof av === 'string' && av) out.av = av.slice(0, 60);
  if (Object.keys(tb).length) out.tb = tb;
  // Aciertos por operación (solo los tipos respondidos; `mul` incluye las de varias cifras y `dec` las centésimas).
  const op = {};
  for (const [k, type] of Object.entries(SUMMARY_OPS)) {
    const x = ms?.byType?.[type];
    if (!x || !(x.seen > 0)) continue;
    op[k] = { a: int(Math.round((Number(x.accuracy) || 0) * 100), 0, 100), n: int(x.seen, 0, 100000000) };
  }
  if (Object.keys(op).length) out.op = op;
  return out;
}

/** ¿Ha cambiado el resumen? (sin mirar `at`). */
export function summaryChanged(a, b) {
  const norm = (x) => { if (!x) return ''; const { at, ...rest } = x; return JSON.stringify(sortKeys(rest)); };
  return norm(a) !== norm(b);
}
function sortKeys(o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) return o;
  const out = {};
  for (const k of Object.keys(o).sort()) out[k] = sortKeys(o[k]);
  return out;
}

/** Precisión de mates 0..100 (null si aún no ha respondido nada). */
export function summaryAccuracy(st) {
  const ok = Number(st?.ok) || 0; const ko = Number(st?.ko) || 0;
  return ok + ko > 0 ? Math.round((ok / (ok + ko)) * 100) : null;
}
/** Tablas con 3 estrellas (dominadas), de 10. */
export function summaryMasteredTables(st) {
  return SUMMARY_TABLES.filter((t) => Number(st?.tb?.[t]?.s) >= 3).length;
}

const two = (n) => String(n).padStart(2, '0');
const dayStart = (ms) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
/** «hoy a las 10:32», «ayer a las 18:05», «hace 3 días», «el 4/11/2026»; «—» si no hay fecha. */
export function formatLastSeen(at, now = Date.now()) {
  const t = Number(at);
  if (!Number.isFinite(t) || t <= 0) return '—';
  const d = new Date(t);
  const hm = `${d.getHours()}:${two(d.getMinutes())}`;
  const days = Math.round((dayStart(now) - dayStart(t)) / 86400000);
  if (days <= 0) return `hoy a las ${hm}`;
  if (days === 1) return `ayer a las ${hm}`;
  if (days < 31) return `hace ${days} días`;
  return `el ${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
}

/** «3 h 20 min», «45 min», «menos de 1 min». */
export function formatPlayTime(sec) {
  const m = Math.floor(Math.max(0, Number(sec) || 0) / 60);
  if (m < 1) return 'menos de 1 min';
  const h = Math.floor(m / 60);
  return h > 0 ? `${h} h ${m % 60} min` : `${m} min`;
}

// Celda de texto del CSV: entre comillas si lleva separadores o saltos de línea y, si empieza como una fórmula (= + - @,
// tabulador o retorno), con un apóstrofo delante para que la hoja de cálculo la trate como texto y no la ejecute.
export const csvCell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** CSV de la clase para la profe (separador ';' y BOM para Excel en español). list = [{ nick, tr, lv, b, w, ok, ko, pt, tb, at }]. */
// Columnas de precisión por operación (vacías si no ha respondido ninguna de ese tipo).
const CSV_OPS = [['mul', 'Multiplicaciones'], ['add', 'Sumas'], ['sub', 'Restas'], ['div', 'Divisiones'], ['men', 'Cálculo mental'], ['cmb', 'Combinadas'], ['fra', 'Fracciones'], ['dec', 'Decimales'], ['wp', 'Problemas']];
export function studentsCsv(list = [], content = {}) {
  const head = ['Apodo', 'Trofeos', 'Nivel', 'Arena', 'Batallas', 'Victorias', 'Aciertos', 'Fallos', 'Precisión %',
    ...SUMMARY_TABLES.map((t) => `Tabla del ${t} (estrellas)`), 'Minutos de juego', 'Última conexión', ...CSV_OPS.map(([, n]) => `Precisión ${n} %`)];
  const lines = [head.join(';')];
  for (const st of list) {
    const acc = summaryAccuracy(st);
    const arena = content?.arenas?.[Number(st.ar)]?.name || '';
    const at = Number(st.at) > 0 ? new Date(Number(st.at)) : null;
    const when = at ? `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())} ${two(at.getHours())}:${two(at.getMinutes())}` : '';
    lines.push([csvCell(st.nick), Number(st.tr) || 0, Number(st.lv) || 1, csvCell(arena), Number(st.b) || 0, Number(st.w) || 0, Number(st.ok) || 0, Number(st.ko) || 0,
      acc == null ? '' : acc, ...SUMMARY_TABLES.map((t) => (st.tb?.[t] ? Number(st.tb[t].s) || 0 : '')), Math.floor((Number(st.pt) || 0) / 60), when,
      ...CSV_OPS.map(([k]) => (Number(st.op?.[k]?.n) > 0 ? Math.max(0, Math.min(100, Math.round(Number(st.op[k].a) || 0))) : ''))].join(';'));
  }
  return `﻿${lines.join('\r\n')}`;
}
