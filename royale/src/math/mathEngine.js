// MathEngine: genera preguntas y registra respuestas. Independiente del combate y las cartas
// (ellos solo llaman a generate/submit). Todo lo configurable viene de content/math_operations.json,
// con una capa local del profesor en save.math.settings.operationOverrides.
// Ajustes por CLASE (design/math_class/SPEC.md §4): capas «clase › este ordenador › contenido». La clase es la caché
// save.math.classMath de la clase actual del dispositivo; «este ordenador» es save.math.settings.deviceMath (mismo formato)
// o, si no existe, los operationOverrides de siempre. Sin ajustes de clase ni del ordenador, todo es EXACTAMENTE como antes.
import './operations/index.js';
import { getOperation, sameAnswer, shuffleChoices, range } from './operations/registry.js';
import { adaptiveConfig, tablesForLevel, updateFact, pickFact, levelDelta, qualityOf, isStreakMilestone, newFactRecord } from './adaptive.js';
import { computeStats, tableStats, factRow, statsToCsv, heatmap, typeOfKey, weakFacts } from './mathStats.js';
import { parseMulKey } from './operations/multiplication.js';
import { createRng } from '../core/rng.js';
import { normalizeClassMath, effectiveOp, TYPE_KEY, BATTLE_CONTEXTS } from './classMath.js';
import { activeClassDoc, deviceClassCode, storeClassMath, pendingClassNotice } from './classMathCache.js';

export const DIFFICULTIES = ['easy', 'normal', 'hard'];
export const HISTORY_CAP = 300;
// Contextos en los que `tables` se interpreta como foco (ver generate).
export const FOCUS_CONTEXTS = ['deploy', 'ability', 'boss', 'chest'];
// Tipos que tienen «tablas» (H1): solo sus preguntas llevan `tables` (misiones «tabla del N», desafío diario).
export const TABLE_TYPES = ['multiplication', 'division', 'combined', 'word_problem'];
const DEFAULT_OP = {
  id: 'mul_default', type: 'multiplication', label: 'Multiplicaciones', enabled: true,
  params: { tables: range(1, 10), maxFactor: 10 },
  difficulty: { easy: { tables: [1, 2, 5, 10], timeLimit: 25, choices: 3 }, normal: { tables: [1, 2, 3, 4, 5, 6, 10], timeLimit: 15, choices: 4 }, hard: { tables: range(1, 10), timeLimit: 9, choices: 4 } },
  contexts: [], weight: 1,
};

// Garantiza que la partida tiene todos los campos de math (partidas antiguas o creadas por tests).
export function ensureMathSave(save) {
  const m = save.math || (save.math = {});
  m.settings = m.settings || {};
  if (!m.settings.difficulty) m.settings.difficulty = 'normal';
  if (m.settings.adaptive == null) m.settings.adaptive = true;
  if (!m.settings.answerMode) m.settings.answerMode = 'auto';
  m.settings.operationOverrides = m.settings.operationOverrides || {};
  // Ajustes por clase (migración 18 → 19, aditiva): caché de la clase y operaciones ya avisadas al niño.
  if (m.classMath === undefined) m.classMath = null;
  if (m.classSeen === undefined) m.classSeen = null;
  m.facts = m.facts || {};
  m.totals = m.totals || { correct: 0, wrong: 0, totalMs: 0 };
  m.history = m.history || [];
  if (m.streak == null) m.streak = 0;
  if (m.bestStreak == null) m.bestStreak = 0;
  if (!m.level) m.level = 1;
  if (m.levelSince == null) m.levelSince = 0;
  m.masteredTables = m.masteredTables || [];
  return m;
}

export function createMathEngine(ctx, { rng = createRng(Date.now() ^ 0x5eed), now = () => Date.now() } = {}) {
  const config = () => ctx.content?.math || {};
  const adaptive = () => adaptiveConfig(config().adaptive);
  const save = () => ctx.store.get();
  const mathSave = () => ensureMathSave(save());
  const recentKeys = [];
  // Ronda de práctica: en conjuntos pequeños (una o dos tablas) no se repite un hecho hasta haber salido todos.
  const CYCLE_MAX_KEYS = 24;
  // Los hechos fallados la última vez pueden salir dos veces por ronda (se repasan más, sin dejar otros fuera).
  const cycle = { sig: null, seen: new Map() };
  const cycleCap = (k) => (mathSave().facts?.[k]?.lastOk === false ? 2 : 1);
  function newSession() { cycle.sig = null; cycle.seen.clear(); }

  const rawOps = () => (config().operations?.length ? config().operations : [DEFAULT_OP]);
  // Documentos normalizados (se recuerdan por objeto: la partida no cambia entre preguntas).
  const normCache = new WeakMap();
  const normalized = (doc) => {
    if (!doc || typeof doc !== 'object') return null;
    if (!normCache.has(doc)) { const r = normalizeClassMath(doc, ctx.content); normCache.set(doc, r.ok ? r.doc : null); }
    return normCache.get(doc);
  };
  /** Capa que manda: { source: 'class'|'device', doc, code? } o null (operationOverrides / contenido, como siempre). */
  function layer() {
    const s = save(); const m = mathSave();
    const cls = normalized(activeClassDoc(s));
    if (cls) return { source: 'class', doc: cls, code: deviceClassCode(s) };
    const dev = normalized(m.settings.deviceMath);
    if (dev) return { source: 'device', doc: dev };
    return null;
  }
  const g = () => layer()?.doc?.g || null;
  function effective(op, L, firstOfType) {
    const key = TYPE_KEY[op.type];
    const e = L && key && firstOfType ? L.doc.ops?.[key] : null;
    if (e) return { ...effectiveOp(op, key, e, L.source), registered: !!getOperation(op.type) };
    if (L?.source === 'device' || L?.source === 'class') return { ...op, enabled: op.enabled !== false, lockedDifficulty: null, overridden: false, registered: !!getOperation(op.type) };
    const ov = mathSave().settings.operationOverrides?.[op.id] || {};
    return { ...op, enabled: ov.enabled ?? op.enabled !== false, lockedDifficulty: ov.difficulty || null, overridden: ov.enabled != null || !!ov.difficulty, registered: !!getOperation(op.type) };
  }
  function getOperations() {
    const L = layer(); const seen = new Set();
    return rawOps().map((op) => { const first = !seen.has(op.type); seen.add(op.type); return effective(op, L, first); });
  }
  const inContext = (op, context) => !context || !op.contexts?.length || op.contexts.includes(context);
  const getEnabledOperations = (context) => getOperations().filter((op) => op.enabled && op.registered && inContext(op, context));
  const contextConfig = (context) => ({ ...(config().contexts?.[context] || {}) });

  function getDifficulty() {
    const fixed = g()?.diff;
    if (DIFFICULTIES.includes(fixed)) return fixed;
    return DIFFICULTIES.includes(mathSave().settings.difficulty) ? mathSave().settings.difficulty : 'normal';
  }
  const isDeviceLocked = () => !!save().settings?.mathDifficultyLocked;
  // Bloqueada por el candado de este ordenador o fijada por la clase/ordenador (g.diff).
  const isLocked = () => isDeviceLocked() || DIFFICULTIES.includes(g()?.diff);
  function setDifficulty(d, { force = false } = {}) {
    if (!DIFFICULTIES.includes(d)) return false;
    if (isLocked() && !force) return false;
    ctx.store.update((s) => { ensureMathSave(s).settings.difficulty = d; });
    return true;
  }
  function isAdaptive() {
    const fixed = g()?.adapt;
    if (fixed === 'on' || fixed === 'off') return fixed === 'on' && adaptive().enabled !== false;
    return mathSave().settings.adaptive !== false && adaptive().enabled !== false;
  }
  /** Forma de responder que manda (la de la clase/ordenador si está fijada; si no, la del alumno). */
  function answerModeNow() {
    const fixed = g()?.ans;
    if (fixed && fixed !== 'free') return fixed;
    return mathSave().settings.answerMode || 'auto';
  }

  function chooseOp({ context, opId, table, tables, factKey }) {
    const all = getOperations();
    if (opId) { const o = all.find((x) => x.id === opId && x.registered); if (o) return o; }
    if (factKey) {
      const type = typeOfKey(factKey);
      const o = getEnabledOperations(context).find((x) => x.type === type) || all.find((x) => x.type === type && x.enabled) || all.find((x) => x.type === type);
      if (o) return o;
      if (type === 'multiplication') return DEFAULT_OP;
    }
    if (table != null || tables?.length) {
      return getEnabledOperations(context).find((o) => o.type === 'multiplication')
        || all.find((o) => o.type === 'multiplication' && o.enabled) || all.find((o) => o.type === 'multiplication') || DEFAULT_OP;
    }
    let pool = getEnabledOperations(context);
    // Se respetan los contextos «Aparece en…» que ve el profe: si en este contexto (p. ej. desplegar cartas en combate)
    // no hay ninguna operación activa, se usan las multiplicaciones (con la dificultad configurada), nunca otra operación
    // de otro contexto (un problema largo con el reloj del combate en marcha).
    if (!pool.length && context) return battleSafe(all.find((o) => o.type === 'multiplication' && o.registered) || DEFAULT_OP, context);
    if (!pool.length) pool = getEnabledOperations();
    if (!pool.length) return DEFAULT_OP;
    const total = pool.reduce((s, o) => s + (o.weight ?? 1), 0);
    let r = rng.next() * total;
    for (const o of pool) { r -= o.weight ?? 1; if (r < 0) return o; }
    return pool[pool.length - 1];
  }

  // Multiplicación de respaldo en la batalla: si la profe la tiene en varias cifras (larga) y no la forzó en la batalla, sale
  // con las mismas tablas pero de una cifra (§3.4 y §11).
  function battleSafe(op, context) {
    if (!op.long || op.forceBattle || !BATTLE_CONTEXTS.includes(context) || !op.custom) return op;
    return { ...op, custom: { ...op.custom, digitsA: 1, digitsB: 1 }, long: false };
  }

  function generate(rawOpts = {}) {
    const context = rawOpts.context || 'training';
    let opts = rawOpts;
    // En los contextos de juego (combate, cofres) `tables` es el foco de la arena, no una práctica explícita:
    // se combina con la dificultad y el nivel, y no impide que salgan otras operaciones activadas por el profesor.
    if (FOCUS_CONTEXTS.includes(context) && opts.tables?.length && opts.table == null && !opts.factKey) {
      opts = { ...opts, tables: undefined, focus: { tables: [...new Set([...(opts.focus?.tables || []), ...opts.tables])] } };
    }
    const op = chooseOp({ ...opts, context });
    const impl = getOperation(op.type) || getOperation('multiplication');
    const difficulty = op.lockedDifficulty || (isLocked() ? getDifficulty() : (DIFFICULTIES.includes(opts.difficulty) ? opts.difficulty : getDifficulty()));
    let cfg;
    if (op.custom) {
      // «Personalizar»: los números los fija la profe; la dificultad solo pone el tiempo y el número de opciones.
      const dcfg = op.difficulty?.[difficulty] || {};
      cfg = { ...(op.params || {}), ...(dcfg.timeLimit != null ? { timeLimit: dcfg.timeLimit } : {}), ...(dcfg.choices != null ? { choices: dcfg.choices } : {}), ...op.custom };
    } else cfg = { ...(op.params || {}), ...(op.difficulty?.[difficulty] || {}) };
    const ctxCfg = contextConfig(context);
    const explicit = opts.tables?.length ? opts.tables.map(Number) : (opts.table != null && opts.table !== 'mix' ? [Number(opts.table)] : null);
    // Práctica explícita de tablas (Touchdown, «Tabla del N»): siempre hechos de una cifra aunque la clase pida varias.
    if (explicit && cfg.custom && (cfg.digitsA > 1 || cfg.digitsB > 1)) cfg = { ...cfg, digitsA: 1, digitsB: 1 };
    const fullTables = cfg.tables || op.params?.tables || range(1, 10);
    const ad = adaptive(); const m = mathSave();
    let tables = explicit;
    if (!tables) tables = isAdaptive() ? tablesForLevel(fullTables, m.level) : fullTables;
    const focusTables = (opts.focus?.tables || []).map(Number).filter((t) => fullTables.includes(t) || explicit?.includes(t));
    if (!explicit && focusTables.length) tables = [...new Set([...tables, ...focusTables])];

    let data = null; let key = null;
    // facts() puede devolver null (espacio no enumerable, p. ej. divisiones de 3 cifras): rama aleatoria (H3).
    const enumKeys = opts.factKey && impl.parse?.(opts.factKey) ? null : (impl.facts ? impl.facts(cfg, { tables }) : null);
    if (opts.factKey && impl.parse?.(opts.factKey)) { key = opts.factKey; data = impl.parse(key); }
    else if (enumKeys) {
      const allKeys = enumKeys;
      let keys = allKeys;
      if (allKeys.length > 1 && allKeys.length <= CYCLE_MAX_KEYS) {
        const sig = `${op.id}|${allKeys.join(',')}`;
        if (cycle.sig !== sig) { cycle.sig = sig; cycle.seen.clear(); }
        let fresh = allKeys.filter((k) => (cycle.seen.get(k) || 0) < cycleCap(k));
        if (!fresh.length) { cycle.seen.clear(); fresh = allKeys.filter((k) => k !== recentKeys[recentKeys.length - 1]); }
        keys = fresh.length ? fresh : allKeys;
      }
      const focusKeys = focusTables.length ? new Set(impl.facts(cfg, { tables: focusTables })) : null;
      // Dentro de la ronda ya no hace falta evitar los recientes (no se repiten): solo el último por seguridad.
      if (isAdaptive()) key = pickFact(keys, m.facts, ad, rng, { recent: keys === allKeys ? recentKeys : recentKeys.slice(-1), focusKeys, now: now() });
      else {
        const pool = keys.filter((k) => k !== recentKeys[recentKeys.length - 1]);
        key = (pool.length ? pool : keys)[Math.floor(rng.next() * (pool.length || keys.length))];
      }
      if (keys !== allKeys) cycle.seen.set(key, (cycle.seen.get(key) || 0) + 1);
      data = impl.parse(key);
    } else {
      // Espacio no enumerable: a veces repasa un fallo reciente de este tipo; si no, aleatorio sin repetir.
      if (isAdaptive() && rng.next() < (ad.reviewChance ?? 0.3)) {
        const prefix = impl.keyOf(impl.random(cfg, rng, { tables })).split(':')[0] + ':';
        const fits = (k) => { if (!impl.matches) return true; const d = impl.parse(k); return !!d && impl.matches(d, cfg); };
        const wrongs = Object.entries(m.facts).filter(([k, r]) => k.startsWith(prefix) && r.lastOk === false && !recentKeys.includes(k) && fits(k)).map(([k]) => k);
        if (wrongs.length) { key = wrongs[Math.floor(rng.next() * wrongs.length)]; data = impl.parse(key); }
      }
      for (let i = 0; !data && i < 8; i++) {
        const d = impl.random(cfg, rng, { tables }); const k = impl.keyOf(d);
        if (!recentKeys.includes(k) || i === 7) { data = d; key = k; }
      }
    }
    if (!key) key = impl.keyOf(data);
    recentKeys.push(key); if (recentKeys.length > 6) recentKeys.shift();

    const built = impl.build(data, cfg, rng, { tables: explicit });
    const nChoices = Math.max(2, Math.min(6, opts.choices ?? ctxCfg.choices ?? cfg.choices ?? 4));
    const q = { factKey: key, opId: op.id, type: impl.type, ...built };
    q.choices = built.choices || shuffleChoices(built.answer, impl.distractors(q, rng, nChoices - 1), rng);
    let timeLimit;
    // Segundos fijados por la profe para esta operación (0 = automático): sustituyen a los de la dificultad.
    const baseTime = op.timeOverride || (cfg.timeLimit ?? 15);
    if (opts.timeLimit === 'auto') timeLimit = baseTime;
    else if (opts.timeLimit !== undefined) timeLimit = opts.timeLimit;
    else if (ctxCfg.timeLimit !== undefined) timeLimit = ctxCfg.timeLimit;
    else if (context === 'training') timeLimit = 0;
    else timeLimit = baseTime;
    if (timeLimit && ctxCfg.timeLimitMult) timeLimit = Math.round(timeLimit * ctxCfg.timeLimitMult);
    if (timeLimit && q.display?.long && !op.timeOverride) timeLimit = Math.round(timeLimit * 2); // los enunciados necesitan lectura
    // «Más tiempo» / «Mucho más tiempo» de la clase (150 / 200 %), salvo un tiempo explícito del modo de juego.
    const tm = Number(g()?.tm) || 100;
    if (timeLimit && tm !== 100 && (opts.timeLimit === undefined || opts.timeLimit === 'auto')) timeLimit = Math.round(timeLimit * tm / 100);
    const userMode = answerModeNow();
    const answerMode = opts.answerMode || (userMode && userMode !== 'auto' ? userMode : null) || ctxCfg.answerMode || 'choices';
    return {
      id: `q_${now().toString(36)}_${Math.floor(rng.next() * 1e6).toString(36)}`,
      opId: op.id, type: impl.type, factKey: key, text: q.text, speech: q.speech || q.text, operands: q.operands,
      answer: q.answer, choices: q.choices, timeLimit, context, difficulty, createdAt: now(),
      answerMode: answerMode === 'keypad' ? 'keypad' : 'choices', answerKind: q.answerKind || 'integer', display: q.display || null,
      tables: TABLE_TYPES.includes(impl.type) ? (explicit || tables) : null,
    };
  }

  const check = (question, answer) => answer != null && answer !== '' && sameAnswer(answer, question.answer);

  function submit(question, answer, responseMs = 0, { record = true } = {}) {
    const ms = Math.max(0, Math.round(responseMs || 0));
    const correct = check(question, answer);
    const { quality, fast } = qualityOf(correct, ms, question.timeLimit);
    const ad = adaptive();
    let streak = 0; let mastered = []; let levelChange = 0; let newLevel = 1;
    if (record) {
      const affected = (getOperation(question.type)?.tablesOf?.(question.factKey) || []).filter(() => question.factKey.startsWith('mul:'));
      const adaptOn = isAdaptive();
      ctx.store.update((s) => {
        const m = ensureMathSave(s);
        const before = affected.map((t) => tableStats(t, m.facts, ad).status);
        m.facts[question.factKey] = updateFact(m.facts[question.factKey] || newFactRecord(), { correct, ms, now: now(), fastEnough: ms <= ad.maxResponseMsForMastery }, ad);
        m.totals.correct += correct ? 1 : 0; m.totals.wrong += correct ? 0 : 1; m.totals.totalMs += ms;
        m.history.push({ k: question.factKey, ok: correct, ms, ctx: question.context, t: now() });
        if (m.history.length > HISTORY_CAP) m.history.splice(0, m.history.length - HISTORY_CAP);
        m.streak = correct ? m.streak + 1 : 0; m.bestStreak = Math.max(m.bestStreak, m.streak); streak = m.streak;
        m.levelSince += 1;
        // Lo que manda (clase › ordenador › alumno), igual que en generate(): si la clase pone «Repaso inteligente: Sí»
        // el nivel sube aunque el alumno lo tuviera apagado (si no, se quedaría para siempre en las primeras tablas).
        if (adaptOn) {
          levelChange = levelDelta(m.history, m.levelSince, m.level, ad);
          if (levelChange) { m.level += levelChange; m.levelSince = 0; }
        }
        newLevel = m.level;
        affected.forEach((t, i) => {
          const st = tableStats(t, m.facts, ad).status;
          if (st === 'mastered' && before[i] !== 'mastered' && !m.masteredTables.includes(t)) { m.masteredTables.push(t); mastered.push(t); }
        });
      });
    }
    const result = { correct, correctAnswer: question.answer, fast, streak, quality, levelChange, level: newLevel };
    if (record) {
      ctx.bus?.emit('math:answered', { question, answer, correct, ms, context: question.context, quality });
      if (correct && isStreakMilestone(streak)) ctx.bus?.emit('math:streak', { streak });
      for (const t of mastered) ctx.bus?.emit('math:tableMastered', { table: t });
      if (levelChange) ctx.bus?.emit('math:levelChanged', { level: newLevel, delta: levelChange });
    }
    return result;
  }

  function resetStats() {
    ctx.store.update((s) => {
      const m = ensureMathSave(s);
      Object.assign(m, { facts: {}, totals: { correct: 0, wrong: 0, totalMs: 0 }, history: [], streak: 0, bestStreak: 0, level: 1, levelSince: 0, masteredTables: [] });
    });
    recentKeys.length = 0;
    newSession();
    ctx.bus?.emit('math:reset', {});
  }

  return {
    generate, submit, check, newSession,
    getStats: () => computeStats(mathSave(), adaptive()),
    getWeakFacts: (limit = 10) => weakFacts(mathSave().facts, limit),
    getFactStats: () => Object.entries(mathSave().facts).map(([k, r]) => factRow(k, r)),
    getTableStats: (n) => tableStats(Number(n), mathSave().facts, adaptive()),
    getHeatmap: (size = 10) => heatmap(mathSave().facts, size),
    exportCsv: () => statsToCsv(mathSave(), adaptive()),
    resetStats,
    getEnabledOperations, getOperations,
    setOperationOverride(opId, ov) {
      ctx.store.update((s) => {
        const o = ensureMathSave(s).settings.operationOverrides;
        if (!ov) delete o[opId]; else o[opId] = { ...(o[opId] || {}), ...ov };
        for (const k of Object.keys(o[opId] || {})) if (o[opId][k] == null) delete o[opId][k];
        if (o[opId] && !Object.keys(o[opId]).length) delete o[opId];
      });
    },
    getDifficulty, setDifficulty, isDifficultyLocked: isLocked,
    // ---- Ajustes por clase (design/math_class/SPEC.md §4 y §5)
    /** → { active, source: 'class'|'device'|null, code, rev, at, fixed: { diff, adapt, ans }, tm } */
    getClassInfo() {
      const L = layer(); const cm = mathSave().classMath;
      const gg = L?.doc?.g || {};
      const fixed = (v) => (v && v !== 'free' ? v : null);
      return {
        active: L?.source === 'class', source: L?.source || null, code: L?.source === 'class' ? L.code : deviceClassCode(save()),
        rev: L?.source === 'class' ? (cm?.rev || 0) : 0, at: L?.source === 'class' ? (cm?.at || 0) : 0,
        fixed: { diff: fixed(gg.diff), adapt: fixed(gg.adapt), ans: fixed(gg.ans) }, tm: Number(gg.tm) || 100,
      };
    },
    /** Documento normalizado de la capa que manda (o null). */
    getMathDoc: () => layer()?.doc || null,
    /** Guarda en la partida lo recibido del servidor para la clase `code` (raw null = sin ajustes). → { changed, ignored } */
    setClassMath(code, raw) {
      let out = { changed: false, ignored: true };
      const probe = JSON.parse(JSON.stringify({ math: { classMath: mathSave().classMath ?? null } }));
      out = storeClassMath(probe, code, raw, ctx.content, now());
      if (out.changed) { ctx.store.update((s) => { ensureMathSave(s).classMath = probe.math.classMath; }); newSession(); ctx.bus?.emit('math:classSettings', { code }); }
      return out;
    },
    /** Aviso pendiente del niño (§5.5) → { text, seen } | null. markClassNoticeSeen(seen) después de enseñarlo. */
    pendingClassNotice: () => pendingClassNotice(save()),
    markClassNoticeSeen(seen) { if (typeof seen === 'string') ctx.store.update((s) => { ensureMathSave(s).classSeen = seen; }); },
    /** «Este ordenador (sin clase)»: guarda el documento (normalizado) y mantiene los operationOverrides para versiones antiguas. */
    setDeviceMath(doc) {
      if (!doc) { ctx.store.update((s) => { delete ensureMathSave(s).settings.deviceMath; }); newSession(); return { ok: true, warnings: [] }; }
      const r = normalizeClassMath(doc, ctx.content);
      if (!r.ok) return r;
      const { rev, at, by, ...clean } = r.doc;
      ctx.store.update((s) => {
        const ms = ensureMathSave(s).settings;
        ms.deviceMath = clean;
        const seenTypes = new Set();
        for (const op of rawOps()) {
          if (seenTypes.has(op.type)) continue; seenTypes.add(op.type);
          const e = clean.ops?.[TYPE_KEY[op.type]]; if (!e) continue;
          const ov = {};
          if (e.on !== (op.enabled !== false)) ov.enabled = e.on;
          if (e.lv && e.lv !== 'free') ov.difficulty = e.lv;
          if (Object.keys(ov).length) ms.operationOverrides[op.id] = ov; else delete ms.operationOverrides[op.id];
        }
      });
      newSession();
      return r;
    },
    setDifficultyLocked(v) { ctx.store.update((s) => { s.settings = s.settings || {}; s.settings.mathDifficultyLocked = !!v; }); },
    isAdaptive, setAdaptive(v) { ctx.store.update((s) => { ensureMathSave(s).settings.adaptive = !!v; }); },
    getAnswerMode: answerModeNow,
    setAnswerMode(mode) { if (['auto', 'choices', 'keypad'].includes(mode)) ctx.store.update((s) => { ensureMathSave(s).settings.answerMode = mode; }); },
    getLevel: () => mathSave().level,
    getUnlockedTables(difficulty = getDifficulty()) {
      const op = getOperations().find((o) => o.type === 'multiplication' && o.enabled) || DEFAULT_OP;
      const full = op.custom?.tables?.length ? op.custom.tables : (op.difficulty?.[difficulty]?.tables || op.params?.tables || range(1, 10));
      return isAdaptive() ? tablesForLevel(full, mathSave().level) : full;
    },
    getContextConfig: contextConfig,
    getAdaptiveConfig: adaptive,
    explain(question) { return getOperation(question.type)?.explain?.(question) || { lines: [`${question.text} = ${question.answer}`] }; },
    hint(question) { return getOperation(question.type)?.hint?.(question) || null; },
    parseFact: (key) => parseMulKey(key),
  };
}
