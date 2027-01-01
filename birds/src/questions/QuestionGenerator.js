// Generador de preguntas de multiplicar.
// new QuestionGenerator({difficulty, tables, maxTable, statsTracker}).next() → {a, b, answer, options:[4], table}
// - Distractores plausibles: a×(b±1), (a±1)×b, ±10, dígitos invertidos (2 cifras, cercanos). Sin duplicados ni
//   negativos. Nº de distractores menores que la respuesta sorteado (0-3) → la posición numérica no delata la respuesta.
// - Repetición espaciada: evita las últimas 6 operaciones y pondera los hechos fallados.

import { factKey } from '../core/SaveManager.js';

const DIFFICULTY_TABLES = {
  facil: [1, 2, 3, 4, 5],
  medio: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
  dificil: null, // 2..maxTable
  experto: null,
};

export const EXPERT_TIME_MS = 8000;

export class QuestionGenerator {
  /**
   * @param {object} o
   * @param {'facil'|'medio'|'dificil'|'experto'} o.difficulty
   * @param {number[]} [o.tables] tablas a practicar (si se omite, según dificultad)
   * @param {10|12} [o.maxTable]
   * @param {object} [o.statsTracker] objeto con getByFact() o propiedad byFact {'3x4':{c,w,ms}}
   */
  constructor({ difficulty = 'facil', tables = null, maxTable = 10, statsTracker = null, mode = null, hidden = 0, factorMin = null, factorMax = null } = {}) {
    // 4.0 (endgame): `hidden` = probabilidad (0..0,6) de preguntar el FACTOR OCULTO («7 × ? = 56»);
    // factorMin/factorMax = rango del 2.º factor por defecto del nivel (level.math / world.math).
    this.hiddenShare = Math.max(0, Math.min(0.6, Number(hidden) || 0));
    this.defFactorMin = Number.isInteger(factorMin) ? factorMin : null;
    this.defFactorMax = Number.isInteger(factorMax) ? factorMax : null;
    this.difficulty = DIFFICULTY_TABLES.hasOwnProperty(difficulty) ? difficulty : 'facil';
    this.maxTable = maxTable === 12 ? 12 : 10;
    this.statsTracker = statsTracker;
    this.tables = this.resolveTables(tables);
    // Campaña: las tablas del nivel son el FOCO; la dificultad añade repaso de otras tablas
    // (regla documentada en docs/SPEC.md, "Sistema de preguntas").
    const mix = mode === 'campaign' && Array.isArray(tables) && tables.length ? campaignMix(this.difficulty, this.tables, this.maxTable) : null;
    this.reviewTables = mix ? mix.review : [];
    this.reviewShare = mix ? mix.share : 0;
    this.recent = []; // últimas operaciones (claves normalizadas)
    this.sessionMisses = {}; // fallos de esta sesión → refuerzo inmediato
    this.last = null;
  }

  resolveTables(tables) {
    let t = Array.isArray(tables) && tables.length ? tables.slice() : DIFFICULTY_TABLES[this.difficulty];
    if (!t) {
      t = [];
      for (let i = 2; i <= this.maxTable; i++) t.push(i);
    }
    return t.filter((n) => Number.isInteger(n) && n >= 0 && n <= 12);
  }

  get timeLimitMs() {
    return this.difficulty === 'experto' ? EXPERT_TIME_MS : 0;
  }

  /** Rango del segundo factor según dificultad */
  factorRange() {
    switch (this.difficulty) {
      case 'facil':
        return [1, 10];
      case 'medio':
        return [1, 10];
      default:
        return [2, this.maxTable];
    }
  }

  getByFact() {
    const st = this.statsTracker;
    try {
      if (st && typeof st.getByFact === 'function') return st.getByFact() || {};
      if (st && st.byFact) return st.byFact;
    } catch (e) {
      /* sin estadísticas */
    }
    return {};
  }

  /** Peso de un hecho: más peso si se ha fallado o es lento */
  weightFor(a, b, byFact) {
    const key = factKey(a, b);
    let w = 1;
    const f = byFact[key];
    if (f) {
      const total = f.c + f.w;
      if (f.w) w += (f.w / Math.max(1, total)) * 4 + Math.min(f.w, 5) * 0.4;
      if (f.c >= 4 && !f.w) w *= 0.6; // dominado → algo menos frecuente
      if (f.ms > 6000) w += 0.5;
    }
    if (this.sessionMisses[key]) w += 3 * this.sessionMisses[key];
    // los "x1" y "x0" son poco interesantes: menos peso
    if (a <= 1 || b <= 1) w *= 0.35;
    return w;
  }

  /**
   * Siguiente pregunta.
   * @param {object} [opts] {table} forzar una tabla concreta (p.ej. tras un fallo, misma tabla)
   */
  next(opts = {}) {
    const byFact = this.getByFact();
    let [bMin, bMax] = this.factorRange();
    // EXPANSIÓN 2.0: restricciones de sistemas/jefes (GameScene las fusiona en opts):
    //   tables:[…] solo esas tablas (sin repaso) · factors:[…] solo esos 2.º factores ·
    //   factorMin/factorMax: rango del 2.º factor
    const forced = Array.isArray(opts.tables) && opts.tables.length ? opts.tables.filter((n) => Number.isInteger(n) && n >= 0 && n <= 12) : null;
    if (this.defFactorMin != null) bMin = Math.max(0, this.defFactorMin);
    // (en dificultad «fácil» el rango del nivel no SUBE el 2.º factor: 11 × 12 no es para quien está empezando)
    if (this.defFactorMax != null && !(this.difficulty === 'facil' && this.defFactorMax > bMax)) bMax = Math.min(12, this.defFactorMax);
    if (Number.isInteger(opts.factorMin)) bMin = Math.max(0, opts.factorMin);
    if (Number.isInteger(opts.factorMax)) bMax = Math.min(12, opts.factorMax);
    if (bMax < bMin) [bMin, bMax] = [bMax, bMin];
    const factorOk = Array.isArray(opts.factors) && opts.factors.length ? (b) => opts.factors.includes(b) : () => true;
    let tables = opts.table != null ? [opts.table] : forced && forced.length ? forced : this.tables;
    // repaso (solo campaña en medio/difícil/experto): a veces una tabla fuera del foco
    // (la primera pregunta del nivel siempre es de las tablas del nivel)
    if (opts.table == null && !forced && this.last && this.reviewTables.length && Math.random() < this.reviewShare) tables = this.reviewTables;
    if (Array.isArray(opts.factors) && opts.factors.length) {
      bMin = Math.min(bMin, ...opts.factors);
      bMax = Math.max(bMax, ...opts.factors);
    }
    const candidates = [];
    for (const t of tables) {
      for (let b = bMin; b <= bMax; b++) {
        if (!factorOk(b)) continue;
        const key = factKey(t, b);
        if (this.recent.includes(key)) continue;
        if (this.last && opts.exclude && factKey(this.last.a, this.last.b) === key) continue;
        candidates.push({ t, b, w: this.weightFor(t, b, byFact) });
      }
    }
    // si todo está en "recientes", relajamos la restricción
    if (!candidates.length) {
      for (const t of tables) for (let b = bMin; b <= bMax; b++) if (factorOk(b)) candidates.push({ t, b, w: 1 });
    }
    if (!candidates.length) candidates.push({ t: tables[0] ?? 2, b: bMin, w: 1 });
    const pick = weightedPick(candidates);
    const table = pick.t;
    // mostrar a veces la tabla como segundo factor (3 × 7 o 7 × 3) para variar
    const swap = Math.random() < 0.3 && pick.b !== table;
    const a = swap ? pick.b : table;
    const b = swap ? table : pick.b;
    const answer = a * b;
    // 4.0: factor oculto. opts.hidden: true/false lo fuerza; si no, se sortea con this.hiddenShare.
    // La primera pregunta de la partida nunca lo es, y nunca con factores 0 o 1 (no tendría gracia).
    const wantHidden = opts.hidden === true || (opts.hidden !== false && this.last && this.hiddenShare > 0 && Math.random() < this.hiddenShare);
    if (wantHidden && a >= 2 && b >= 2) {
      const q = this.makeHidden(a, b, table);
      this.remember(q);
      return q;
    }
    const q = { a, b, answer, options: this.makeOptions(a, b), table, timeLimitMs: this.timeLimitMs };
    this.remember(q);
    return q;
  }

  /**
   * Pregunta de FACTOR OCULTO (4.0): «a × ? = producto» (o «? × b = producto»). La respuesta es el factor.
   * q = {a, b, answer (el factor que falta), product, hidden: 'a'|'b', text, reveal, options, table}
   * a y b siguen siendo los factores reales: estadísticas y explicación visual funcionan igual.
   */
  makeHidden(a, b, table) {
    const side = Math.random() < 0.5 ? 'a' : 'b';
    const miss = side === 'a' ? a : b;
    const other = side === 'a' ? b : a;
    const product = a * b;
    const set = new Set([miss]);
    // distractores: factores vecinos y el otro factor (el error típico es contestar el que SÍ se ve)
    const cand = shuffle([miss - 1, miss + 1, miss - 2, miss + 2]).concat(shuffle([other, miss + 3, miss - 3, 10]));
    for (const v of cand) {
      if (set.size >= 4) break;
      if (Number.isInteger(v) && v >= 1 && v <= 12 && !set.has(v)) set.add(v);
    }
    for (let k = 1; set.size < 4 && k <= 12; k++) if (!set.has(k)) set.add(k);
    const text = side === 'a' ? `? × ${b} = ${product}` : `${a} × ? = ${product}`;
    return { a, b, answer: miss, product, hidden: side, text, reveal: `${a} × ${b} = ${product}`, options: shuffle([...set]), table, timeLimitMs: this.timeLimitMs };
  }

  remember(q) {
    this.last = q;
    this.recent.push(factKey(q.a, q.b));
    if (this.recent.length > 6) this.recent.shift();
  }

  /** Informar del resultado para el refuerzo inmediato en la sesión */
  report(a, b, correct) {
    const key = factKey(a, b);
    if (!correct) this.sessionMisses[key] = (this.sessionMisses[key] || 0) + 1;
    else if (this.sessionMisses[key]) this.sessionMisses[key] = Math.max(0, this.sessionMisses[key] - 1);
  }

  /** 4 opciones barajadas: respuesta + 3 distractores plausibles */
  /**
   * 4 opciones: la correcta + 3 distractores plausibles.
   * Para que la respuesta NO se pueda adivinar por su posición numérica ("ni la mayor ni la menor"),
   * primero se sortea cuántos distractores van POR DEBAJO de la respuesta (0-3, uniforme) y luego se
   * rellenan desde los vecinos de ese lado: a×(b±1), (a±1)×b, ±a, ±b, ±10, dígitos invertidos, ±1, ±2…
   * Así la respuesta es la menor/2.ª/3.ª/mayor con ~25 % cada una (si hay números válidos suficientes).
   */
  makeOptions(a, b) {
    const answer = a * b;
    const set = new Set([answer]);
    const ok = (v) => Number.isInteger(v) && v >= 1 && v !== answer && !set.has(v); // sin 0 ni negativos
    const rev = reverseDigits(answer);
    // "errores de tabla" (los más típicos) primero, en orden aleatorio; luego el resto
    const tableBelow = shuffle([a * (b - 1), (a - 1) * b]);
    const tableAbove = shuffle([a * (b + 1), (a + 1) * b]);
    const ten = answer >= 10 ? 10 : 0; // ±10 solo tiene sentido con resultados de 2+ cifras (1×1 → 11 no)
    const otherBelow = shuffle([answer - a, answer - b, answer - ten, rev, answer - 1, answer - 2]);
    const otherAbove = shuffle([answer + a, answer + b, answer + ten, rev, answer + 1, answer + 2]);
    const below = [...tableBelow, ...otherBelow].filter((v) => v < answer);
    const above = [...tableAbove, ...otherAbove].filter((v) => v > answer);
    const take = (list, n, dir) => {
      let added = 0;
      for (const v of list) {
        if (added >= n) break;
        if (ok(v)) {
          set.add(v);
          added++;
        }
      }
      // relleno con ±k si faltan números de ese lado
      for (let k = 3; added < n && k < 60; k++) {
        const v = answer + dir * k;
        if (v < 1) break;
        if (ok(v)) {
          set.add(v);
          added++;
        }
      }
      return added;
    };
    const nBelow = Math.floor(Math.random() * 4); // 0..3 distractores menores
    const gotBelow = take(below, nBelow, -1);
    const gotAbove = take(above, 3 - gotBelow, +1);
    // si un lado no tenía bastantes (respuestas muy pequeñas), se completa con el otro
    if (gotBelow + gotAbove < 3) take(below, 3 - gotBelow - gotAbove, -1);
    let k = 3;
    while (set.size < 4) {
      if (ok(answer + k)) set.add(answer + k);
      k++;
    }
    return shuffle([...set]);
  }
}

/**
 * Mezcla de campaña según la dificultad elegida en Ajustes:
 *  - facil:   solo las tablas del nivel, segundo factor 1-10, sin tiempo.
 *  - medio:   75 % tablas del nivel + 25 % repaso de las tablas ANTERIORES (2…máx. del nivel), factor 1-10.
 *  - dificil: 60 % tablas del nivel + 40 % repaso de cualquier tabla 2…maxTable, factor 2…maxTable.
 *  - experto: como difícil + cuenta atrás de 8 s por pregunta.
 */
export function campaignMix(difficulty, focus, maxTable = 10) {
  const top = Math.max(...focus);
  const range = (a, b) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);
  if (difficulty === 'medio') return { review: range(2, top - 1).filter((t) => !focus.includes(t)), share: 0.25 };
  if (difficulty === 'dificil' || difficulty === 'experto') {
    return { review: range(2, Math.max(maxTable, top)).filter((t) => !focus.includes(t)), share: 0.4 };
  }
  return { review: [], share: 0 };
}

/** Dígitos invertidos (error típico 42 ↔ 24): solo para resultados de 2 cifras y si el número
 *  invertido queda cerca (±30); si no, devuelve -1 (descartado). */
function reverseDigits(n) {
  if (n < 10 || n > 99) return -1;
  const r = Number(String(n).split('').reverse().join(''));
  return r !== n && Math.abs(r - n) <= 30 ? r : -1;
}

function weightedPick(arr) {
  const total = arr.reduce((s, x) => s + x.w, 0);
  let r = Math.random() * total;
  for (const x of arr) {
    r -= x.w;
    if (r <= 0) return x;
  }
  return arr[arr.length - 1];
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export default QuestionGenerator;
