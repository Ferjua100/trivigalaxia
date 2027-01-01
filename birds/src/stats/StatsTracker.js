// StatsTracker: calcula las estadísticas educativas a partir de save.stats (SOLO LECTURA).
//
// IMPORTANTE: las respuestas ya las registra GameScene con SaveManager.recordAnswer() en cada
// pregunta (y además emite el evento 'answer'). Este módulo NO escucha 'answer' ni escribe en
// stats.answers / stats.byFact, para no duplicar registros. La única escritura es
// recordSession() (resumen de una sesión de entrenamiento en stats.sessions).
//
// Fuentes de datos (ver docs/SPEC.md):
//   stats.answers  = [{a, b, correct, ms, t, mode, table?}]  (máx. 5000, las más recientes)
//   stats.byFact   = {'3x4': {c, w, ms}}  (histórico completo; clave normalizada min×max;
//                    ms = tiempo medio de los ACIERTOS)
//   stats.sessions = [{start, end, mode, tables, correct, wrong, avgMs}]  (entrenamiento)
//
// Criterios de dominio por tabla (SPEC §9):
//   'dominada'  : ≥ 90 % de aciertos, al menos 1 acierto en CADA hecho que el juego puede
//                 preguntar con los ajustes actuales (t×2 … t×F, F = coverageMax: 10, o 12 en
//                 Difícil/Experto con tablas hasta el 12; ×1 no se exige) y media < 5 s
//   'refuerzo'  : < 70 % de aciertos, o muchos errores (≥ 8 errores con < 80 %)
//   'progreso'  : el resto (con datos)
//   'sin_datos' : todavía no ha practicado esa tabla

import SaveManager, { factKey } from '../core/SaveManager.js';

export const MASTERY = {
  dominada: { id: 'dominada', label: 'Dominada', color: 0x2ecc71, dark: 0x1e9e54, hex: '#1E9E54' },
  progreso: { id: 'progreso', label: 'En progreso', color: 0xffc93c, dark: 0xd99a10, hex: '#B87A00' },
  refuerzo: { id: 'refuerzo', label: 'Necesita refuerzo', color: 0xff5a5f, dark: 0xc73a3f, hex: '#C73A3F' },
  sin_datos: { id: 'sin_datos', label: 'Sin practicar', color: 0xc9c2b4, dark: 0x9a9080, hex: '#8A8070' },
};

export const MASTERY_RULES = { masteredAcc: 0.9, masteredMs: 5000, weakAcc: 0.7, manyErrors: 8, manyErrorsAcc: 0.8 };

const SESSION_GAP_MS = 30 * 60 * 1000; // más de 30 min sin responder = sesión nueva

const MODE_LABELS = { campaign: 'Campaña', training: 'Entrenamiento', free: 'Modo libre' };

/** 'YYYY-MM-DD' en hora local */
export function dayKey(t) {
  const d = new Date(t);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function modeLabel(mode) {
  return MODE_LABELS[mode] || MODE_LABELS.campaign;
}

function emptyStats() {
  return { answers: [], byFact: {}, sessions: [] };
}

/** Color (0xRRGGBB) para un porcentaje de acierto 0..1: rojo → amarillo → verde */
export function accuracyColor(acc) {
  if (acc == null || !Number.isFinite(acc)) return MASTERY.sin_datos.color;
  const stops = [
    [0, 0xff5a5f],
    [0.6, 0xff9f43],
    [0.8, 0xffd54f],
    [0.9, 0x9be15d],
    [1, 0x2ecc71],
  ];
  for (let i = 1; i < stops.length; i++) {
    if (acc <= stops[i][0]) {
      const [p0, c0] = stops[i - 1];
      const [p1, c1] = stops[i];
      const k = (acc - p0) / (p1 - p0 || 1);
      const a = Phaser.Display.Color.IntegerToColor(c0);
      const b = Phaser.Display.Color.IntegerToColor(c1);
      const c = Phaser.Display.Color.Interpolate.ColorWithColor(a, b, 100, Math.round(k * 100));
      return Phaser.Display.Color.GetColor(c.r, c.g, c.b);
    }
  }
  return stops[stops.length - 1][1];
}

/** Formatea milisegundos como "3,2 s" */
export function fmtSeconds(ms) {
  if (ms == null || !Number.isFinite(ms) || ms <= 0) return '—';
  return `${(ms / 1000).toFixed(1).replace('.', ',')} s`;
}

/** Formatea 0..1 como "87 %" */
export function fmtPct(acc) {
  if (acc == null || !Number.isFinite(acc)) return '—';
  return `${Math.round(acc * 100)} %`;
}

const StatsTracker = {
  MASTERY,

  /** Objeto stats del guardado (o el que se pase, útil para pruebas / CSV) */
  getStats(save) {
    const s = save || SaveManager.get();
    const st = (s && s.stats) || emptyStats();
    return {
      answers: Array.isArray(st.answers) ? st.answers : [],
      byFact: st.byFact && typeof st.byFact === 'object' ? st.byFact : {},
      sessions: Array.isArray(st.sessions) ? st.sessions : [],
    };
  },

  /** Número de tablas que muestran TODAS las pantallas y el CSV (Estadísticas, Entrenamiento):
   *  siempre 1…12, porque la campaña usa las tablas del 11 y del 12 (mundo 6). */
  DISPLAY_TABLES: 12,

  /**
   * Mayor segundo factor que el generador puede preguntar con los ajustes actuales
   * (ver QuestionGenerator.factorRange): Fácil/Medio → 10; Difícil/Experto → maxTable (10|12).
   * La cobertura para 'dominada' solo exige hechos t×2 … t×F que de verdad pueden salir.
   */
  coverageMax(save) {
    const s = save || SaveManager.get();
    const st = (s && s.settings) || {};
    const hard = st.difficulty === 'dificil' || st.difficulty === 'experto';
    return hard && st.maxTable === 12 ? 12 : 10;
  },

  /** Tamaño de las tablas (heatmap por defecto): 10 o 12 según ajustes (o 12 si ya hay datos de 11/12) */
  maxTable(save) {
    const s = save || SaveManager.get();
    let m = s && s.settings && s.settings.maxTable === 12 ? 12 : 10;
    const byFact = this.facts(save);
    if (Object.keys(byFact).some((k) => k.split('x').some((n) => Number(n) > 10))) m = 12;
    return m;
  },

  /**
   * Agregado por hecho {'3x4': {c, w, ms}}. Usa stats.byFact (histórico completo); si está
   * vacío pero hay respuestas (p. ej. guardado importado), lo reconstruye desde stats.answers.
   */
  facts(save) {
    const { answers, byFact } = this.getStats(save);
    if (Object.keys(byFact).length || !answers.length) return byFact;
    const out = {};
    for (const r of answers) {
      const k = factKey(r.a, r.b);
      const f = out[k] || { c: 0, w: 0, ms: 0 };
      if (r.correct) {
        f.ms = f.c ? Math.round((f.ms * f.c + (r.ms || 0)) / (f.c + 1)) : Math.round(r.ms || 0);
        f.c += 1;
      } else f.w += 1;
      out[k] = f;
    }
    return out;
  },

  /** Resumen general: total, aciertos, errores, % acierto, tiempo medio, hechos distintos, días, sesiones */
  summary(save) {
    const { answers } = this.getStats(save);
    const byFact = this.facts(save);
    let correct = 0,
      wrong = 0;
    for (const f of Object.values(byFact)) {
      correct += f.c || 0;
      wrong += f.w || 0;
    }
    // si por algún motivo el registro tiene más respuestas que los agregados, mandan las respuestas
    const aCorrect = answers.filter((r) => r.correct).length;
    if (answers.length > correct + wrong) {
      correct = aCorrect;
      wrong = answers.length - aCorrect;
    }
    const total = correct + wrong;
    const msList = answers.filter((r) => Number.isFinite(r.ms) && r.ms > 0).map((r) => r.ms);
    const avgMs = msList.length ? msList.reduce((s, v) => s + v, 0) / msList.length : null;
    const okMs = answers.filter((r) => r.correct && r.ms > 0).map((r) => r.ms);
    const avgCorrectMs = okMs.length ? okMs.reduce((s, v) => s + v, 0) / okMs.length : null;
    const days = new Set(answers.map((r) => dayKey(r.t || 0)));
    const tables = this.tableMastery(save);
    return {
      total,
      correct,
      wrong,
      accuracy: total ? correct / total : null,
      avgMs,
      avgCorrectMs,
      factsTried: Object.keys(byFact).length,
      days: days.size,
      sessions: this.sessions(save).length,
      mastered: tables.filter((t) => t.status === 'dominada').length,
      weak: tables.filter((t) => t.status === 'refuerzo').length,
      lastT: answers.length ? answers[answers.length - 1].t : null,
    };
  },

  /** Estado de dominio de una tabla a partir de sus números */
  classify({ total, accuracy, wrong, coverageFull, avgMs }) {
    const R = MASTERY_RULES;
    if (!total) return 'sin_datos';
    if (accuracy < R.weakAcc || (wrong >= R.manyErrors && accuracy < R.manyErrorsAcc)) return 'refuerzo';
    if (accuracy >= R.masteredAcc && coverageFull && avgMs != null && avgMs < R.masteredMs) return 'dominada';
    return 'progreso';
  },

  /**
   * Dominio de cada tabla 1..N. Un hecho t×b cuenta para la tabla t (y también para la tabla b).
   * @returns {Array<{table,total,correct,wrong,accuracy,avgMs,factsCorrect,factsTried,factsTotal,coverage,missing:number[],status,label,color}>}
   */
  tableMastery(save, maxTable) {
    const N = maxTable || this.DISPLAY_TABLES; // filas (tablas) a devolver
    const F = this.coverageMax(save); // hechos exigidos para 'dominada': t×2 … t×F
    const need = F - 1;
    const byFact = this.facts(save);
    const out = [];
    for (let t = 1; t <= N; t++) {
      let correct = 0,
        wrong = 0,
        msSum = 0,
        msN = 0,
        factsCorrect = 0,
        factsTried = 0;
      const missing = [];
      const maxB = Math.max(N, F);
      for (let b = 1; b <= maxB; b++) {
        const f = byFact[factKey(t, b)];
        const required = b >= 2 && b <= F; // ×1 y factores que no pueden salir no cuentan para la cobertura
        if (f && f.c > 0) {
          msSum += (f.ms || 0) * f.c;
          msN += f.c;
        }
        if (required) {
          if (f && f.c + f.w > 0) factsTried++;
          if (f && f.c > 0) factsCorrect++;
          else missing.push(b);
        }
        if (f) {
          correct += f.c || 0;
          wrong += f.w || 0;
        }
      }
      const total = correct + wrong;
      const accuracy = total ? correct / total : null;
      const avgMs = msN ? msSum / msN : null;
      const coverage = factsCorrect / need;
      const status = this.classify({ total, accuracy, wrong, coverageFull: factsCorrect === need, avgMs });
      out.push({
        table: t,
        total,
        correct,
        wrong,
        accuracy,
        avgMs,
        factsCorrect,
        factsTried,
        factsTotal: need,
        coverage,
        missing,
        status,
        label: MASTERY[status].label,
        color: MASTERY[status].color,
      });
    }
    return out;
  },

  /** Dominio de una sola tabla (para TrainingScene) */
  tableStatus(table, save) {
    return this.tableMastery(save, Math.max(this.DISPLAY_TABLES, table))[table - 1];
  },

  /**
   * Celda del mapa de calor (a fila, b columna). Simétrica: usa el hecho normalizado.
   * @returns {{c,w,total,accuracy,ms}|null} null = no intentado
   */
  cell(a, b, save, byFact) {
    const f = (byFact || this.facts(save))[factKey(a, b)];
    if (!f || f.c + f.w === 0) return null;
    return { c: f.c, w: f.w, total: f.c + f.w, accuracy: f.c / (f.c + f.w), ms: f.ms || null };
  },

  /** Matriz N×N para el mapa de calor: heatmap[a-1][b-1] */
  heatmap(save, maxTable) {
    const N = maxTable || this.maxTable(save);
    const byFact = this.facts(save);
    const rows = [];
    for (let a = 1; a <= N; a++) {
      const row = [];
      for (let b = 1; b <= N; b++) row.push(this.cell(a, b, save, byFact));
      rows.push(row);
    }
    return rows;
  },

  /**
   * Hechos más difíciles (top n): solo los que tienen algún error. Puntuación = tasa de error
   * suavizada + peso por número de errores + lentitud.
   */
  hardestFacts(n = 10, save) {
    const byFact = this.facts(save);
    const list = [];
    for (const [key, f] of Object.entries(byFact)) {
      if (!f || !(f.w > 0)) continue;
      const [a, b] = key.split('x').map(Number);
      const total = f.c + f.w;
      const errRate = (f.w + 0.5) / (total + 1);
      const slow = f.ms > 5000 ? Math.min(0.3, (f.ms - 5000) / 20000) : 0;
      const score = errRate + Math.min(f.w, 10) * 0.04 + slow;
      list.push({ key, a, b, c: f.c, w: f.w, total, accuracy: f.c / total, ms: f.ms || null, score });
    }
    list.sort((x, y) => y.score - x.score || y.w - x.w);
    return list.slice(0, n);
  },

  /** Evolución por día: [{date, total, correct, accuracy, avgMs}] (orden cronológico) */
  evolution(save) {
    const { answers } = this.getStats(save);
    const map = new Map();
    for (const r of answers) {
      const k = dayKey(r.t || 0);
      const d = map.get(k) || { date: k, t: r.t || 0, total: 0, correct: 0, msSum: 0, msN: 0 };
      d.total++;
      if (r.correct) d.correct++;
      if (r.ms > 0) {
        d.msSum += r.ms;
        d.msN++;
      }
      map.set(k, d);
    }
    return [...map.values()]
      .sort((x, y) => (x.date < y.date ? -1 : 1))
      .map((d) => ({ date: d.date, t: d.t, total: d.total, correct: d.correct, accuracy: d.total ? d.correct / d.total : null, avgMs: d.msN ? d.msSum / d.msN : null }));
  },

  /**
   * Sesiones de juego deducidas del registro de respuestas (pausa > 30 min = nueva sesión).
   * [{start, end, total, correct, wrong, accuracy, avgMs, modes:[...]}] (orden cronológico)
   */
  sessions(save) {
    const { answers } = this.getStats(save);
    const out = [];
    let cur = null;
    for (const r of answers) {
      const t = r.t || 0;
      if (!cur || t - cur.end > SESSION_GAP_MS) {
        cur = { start: t, end: t, total: 0, correct: 0, msSum: 0, msN: 0, modes: new Set() };
        out.push(cur);
      }
      cur.end = t;
      cur.total++;
      if (r.correct) cur.correct++;
      if (r.ms > 0) {
        cur.msSum += r.ms;
        cur.msN++;
      }
      cur.modes.add(r.mode || 'campaign');
    }
    return out.map((s) => ({
      start: s.start,
      end: s.end,
      total: s.total,
      correct: s.correct,
      wrong: s.total - s.correct,
      accuracy: s.total ? s.correct / s.total : null,
      avgMs: s.msN ? s.msSum / s.msN : null,
      modes: [...s.modes],
    }));
  },

  /** Sesiones de entrenamiento guardadas explícitamente (stats.sessions) */
  trainingSessions(save) {
    return this.getStats(save).sessions;
  },

  /**
   * Resumen de una lista de respuestas (p. ej. las de una sesión de entrenamiento):
   * {total, correct, wrong, accuracy, avgMs, review:[{a,b,w}]} — review = hechos fallados.
   */
  summarize(list = []) {
    const total = list.length;
    const correct = list.filter((r) => r.correct).length;
    const ms = list.filter((r) => r.ms > 0).map((r) => r.ms);
    const missed = new Map();
    for (const r of list) {
      if (r.correct) continue;
      const k = factKey(r.a, r.b);
      const m = missed.get(k) || { a: r.a, b: r.b, w: 0 };
      m.w++;
      missed.set(k, m);
    }
    return {
      total,
      correct,
      wrong: total - correct,
      accuracy: total ? correct / total : null,
      avgMs: ms.length ? ms.reduce((s, v) => s + v, 0) / ms.length : null,
      review: [...missed.values()].sort((x, y) => y.w - x.w),
    };
  },

  /** Guarda el resumen de una sesión de entrenamiento / modo libre en stats.sessions (máx. 200) */
  recordSession(session) {
    SaveManager.update((s) => {
      if (!s.stats) s.stats = emptyStats();
      if (!Array.isArray(s.stats.sessions)) s.stats.sessions = [];
      s.stats.sessions.push(session);
      if (s.stats.sessions.length > 200) s.stats.sessions.splice(0, s.stats.sessions.length - 200);
    });
  },

  /** Tabla con la que se asocia una respuesta del registro (si no se guardó, la mayor de a, b) */
  tableOf(r) {
    if (r && Number.isFinite(r.table)) return r.table;
    return Math.max(r.a, r.b);
  },
};

export default StatsTracker;
export { StatsTracker };
