// Exportación de estadísticas a CSV (para el profesorado / familias).
// - UTF-8 con BOM (Excel reconoce los acentos y el signo ×).
// - Separador ',' y TODOS los campos entre comillas (las comillas internas se duplican).
// - Secciones ("hojas") separadas por una línea en blanco y un título:
//     RESUMEN GENERAL · REGISTRO DE RESPUESTAS · RESUMEN POR TABLA · HECHOS MÁS DIFÍCILES
// - downloadCsv() descarga el archivo con Blob + <a download>:
//     multiplica-birds-estadisticas-YYYY-MM-DD.csv

import SaveManager from '../core/SaveManager.js';
import StatsTracker, { dayKey, modeLabel } from './StatsTracker.js';

export const CSV_SEPARATOR = ',';
export const CSV_BOM = '﻿';

/** Escapa un campo: siempre entre comillas, comillas internas duplicadas */
export function csvField(v) {
  const s = v == null ? '' : String(v);
  return `"${s.replace(/"/g, '""')}"`;
}

function row(fields) {
  return fields.map(csvField).join(CSV_SEPARATOR);
}

function hourKey(t) {
  const d = new Date(t);
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** Número decimal con coma (formato español) */
function dec(v, digits = 1) {
  if (v == null || !Number.isFinite(v)) return '';
  return v.toFixed(digits).replace('.', ',');
}

function pct(acc) {
  return acc == null || !Number.isFinite(acc) ? '' : String(Math.round(acc * 100));
}

/**
 * Construye el texto CSV completo (sin BOM).
 * @param {object} [save] guardado (por defecto SaveManager.get())
 * @returns {string}
 */
export function buildCsv(save) {
  const s = save || SaveManager.get();
  const { answers } = StatsTracker.getStats(s);
  const sum = StatsTracker.summary(s);
  const lines = [];
  const name = (s.settings && s.settings.playerName) || (s.player && s.player.name) || 'Jugador';

  // --- RESUMEN GENERAL
  lines.push(row(['RESUMEN GENERAL']));
  lines.push(row(['jugador', name]));
  lines.push(row(['fecha de exportación', `${dayKey(Date.now())} ${hourKey(Date.now())}`]));
  lines.push(row(['multiplicaciones', sum.total]));
  lines.push(row(['aciertos', sum.correct]));
  lines.push(row(['errores', sum.wrong]));
  lines.push(row(['porcentaje_acierto', pct(sum.accuracy)]));
  lines.push(row(['tiempo_medio_s', dec(sum.avgMs != null ? sum.avgMs / 1000 : null)]));
  lines.push(row(['tablas_dominadas', sum.mastered]));
  lines.push(row(['días_de_práctica', sum.days]));
  lines.push(row(['sesiones', sum.sessions]));
  lines.push('');

  // --- REGISTRO DE RESPUESTAS (una fila por multiplicación)
  lines.push(row(['REGISTRO DE RESPUESTAS']));
  lines.push(row(['fecha', 'hora', 'operación', 'tabla', 'respuesta correcta', 'acierto', 'tiempo_ms', 'modo']));
  for (const r of answers) {
    const t = r.t || 0;
    lines.push(
      row([
        dayKey(t),
        hourKey(t),
        `${r.a} × ${r.b}`,
        StatsTracker.tableOf(r),
        r.a * r.b,
        r.correct ? 'sí' : 'no',
        Math.round(r.ms || 0),
        modeLabel(r.mode),
      ]),
    );
  }
  lines.push('');

  // --- RESUMEN POR TABLA
  lines.push(row(['RESUMEN POR TABLA']));
  lines.push(row(['tabla', 'preguntas', 'aciertos', 'errores', 'porcentaje_acierto', 'tiempo_medio_s', 'hechos_acertados', 'hechos_totales', 'estado', 'hechos_pendientes']));
  for (const t of StatsTracker.tableMastery(s)) {
    lines.push(
      row([
        t.table,
        t.total,
        t.correct,
        t.wrong,
        pct(t.accuracy),
        dec(t.avgMs != null ? t.avgMs / 1000 : null),
        t.factsCorrect,
        t.factsTotal,
        t.label,
        t.missing.map((b) => `${t.table}×${b}`).join(' '),
      ]),
    );
  }
  lines.push('');

  // --- HECHOS MÁS DIFÍCILES
  lines.push(row(['HECHOS MÁS DIFÍCILES']));
  lines.push(row(['operación', 'resultado', 'aciertos', 'errores', 'porcentaje_acierto', 'tiempo_medio_s']));
  for (const f of StatsTracker.hardestFacts(10, s)) {
    lines.push(row([`${f.a} × ${f.b}`, f.a * f.b, f.c, f.w, pct(f.accuracy), dec(f.ms ? f.ms / 1000 : null)]));
  }

  // CRLF: lo que espera Excel
  return lines.join('\r\n') + '\r\n';
}

/** Nombre de archivo con la fecha local de hoy */
export function csvFilename(date = new Date()) {
  return `multiplica-birds-estadisticas-${dayKey(date.getTime())}.csv`;
}

/**
 * Genera el CSV y lo descarga en el navegador.
 * @returns {{ok:boolean, filename:string, rows:number}}
 */
export function downloadCsv(save) {
  const csv = buildCsv(save);
  const filename = csvFilename();
  try {
    const blob = new Blob([CSV_BOM + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    // liberar el enlace un poco después (algunos navegadores lo necesitan vivo durante el clic)
    setTimeout(() => {
      URL.revokeObjectURL(url);
      a.remove();
    }, 1500);
    return { ok: true, filename, rows: csv.split('\r\n').length - 1 };
  } catch (e) {
    console.warn('[CsvExport] no se pudo descargar', e);
    return { ok: false, filename, rows: 0 };
  }
}

const CsvExport = { buildCsv, downloadCsv, csvFilename, csvField };
export default CsvExport;
