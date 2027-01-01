// Caminos Online (design/online_road/SPEC.md): «copas Online Clásico» y «copas Online Touchdown», dos contadores SEPARADOS de
// los trofeos contra la IA. Solo cambian con partidas online con copas (no amistosas) contra compañeros de clase.
// save.online.roads = { classic: { trophies, best, claimed:[stepId] }, touchdown: { ... }, season, updatedAt }
//   trophies = copas actuales; best = récord (lo que «alcanza» los pasos del camino); claimed = pasos ya cobrados (NUNCA se
//   borran: ni con «Empezar curso nuevo», así un premio no se da dos veces); season = último «curso» del profe ya aplicado
//   (marca de tiempo del servidor o null); updatedAt = última vez que cambiaron las copas en este dispositivo (ms).
// PURO: sin DOM, sin ctx y sin Date.now (quien llama pasa `now`).

export const ONLINE_ROAD_MODES = ['classic', 'touchdown'];
export const ONLINE_TROPHY_DEFAULTS = { win: 30, loss: 20, protectionBelow: 300, draw: 0 };
/** Tope de seguridad de las copas (las reglas del servidor aceptan 0..100000 en presencia y sala). */
export const ONLINE_TROPHY_MAX = 100000;

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const nonNegInt = (v) => Math.max(0, Math.min(ONLINE_TROPHY_MAX, Math.floor(num(v))));
const modeOf = (m) => (m === 'touchdown' ? 'touchdown' : 'classic');

function normalizeMode(x) {
  const src = isObj(x) ? x : {};
  const trophies = nonNegInt(src.trophies);
  const claimed = [...new Set((Array.isArray(src.claimed) ? src.claimed : []).filter((id) => typeof id === 'string' && id))];
  return { ...src, trophies, best: Math.max(nonNegInt(src.best), trophies), claimed };
}

/** Estado inicial: las dos modalidades a 0 (las copas de los trofeos normales NO se copian aquí). */
export function defaultOnlineRoads() {
  return { classic: { trophies: 0, best: 0, claimed: [] }, touchdown: { trophies: 0, best: 0, claimed: [] }, season: null, updatedAt: 0 };
}

/** Normaliza (idempotente; conserva campos desconocidos; sanea números y listas). Devuelve un objeto NUEVO. */
export function normalizeOnlineRoads(r) {
  const src = isObj(r) ? r : {};
  const season = Number.isFinite(Number(src.season)) && src.season !== null && src.season !== '' && Number(src.season) > 0 ? Number(src.season) : null;
  return {
    ...src,
    classic: normalizeMode(src.classic),
    touchdown: normalizeMode(src.touchdown),
    season,
    updatedAt: Math.max(0, num(src.updatedAt)),
  };
}

/** Reglas de copas (content.onlineRoad.trophies o el propio objeto de reglas). */
export function onlineTrophyRules(rulesOrContent = null) {
  const r = rulesOrContent?.onlineRoad?.trophies || rulesOrContent?.trophies || rulesOrContent || {};
  const out = { ...ONLINE_TROPHY_DEFAULTS };
  for (const k of Object.keys(ONLINE_TROPHY_DEFAULTS)) if (Number.isFinite(Number(r[k]))) out[k] = Number(r[k]);
  return out;
}

/**
 * Cambio de copas de un resultado: victoria +win; derrota −loss solo con protectionBelow copas o más (por debajo, 0) y nunca
 * por debajo de 0; empate draw. Sin tope ni bonus por portería a cero.
 */
export function onlineTrophyDelta(result, trophies = 0, rules = null) {
  const r = onlineTrophyRules(rules);
  const t = nonNegInt(trophies);
  if (result === 'win') return Math.max(0, Math.round(r.win));
  if (result === 'lose' || result === 'loss') {
    if (t < r.protectionBelow) return 0;
    return -Math.min(t, Math.abs(Math.round(r.loss)));
  }
  return Math.max(-t, Math.round(r.draw));
}

/**
 * Aplica un resultado online con copas a una modalidad. PURA (no muta `roads`).
 * → { roads, before, after, delta, protected } (protected: derrota por debajo de protectionBelow que no costó nada)
 */
export function applyOnlineRoadResult(roads, mode, result, rules = null, now = 0) {
  const rs = normalizeOnlineRoads(roads);
  const m = modeOf(mode);
  const r = onlineTrophyRules(rules);
  const before = rs[m].trophies;
  const delta = onlineTrophyDelta(result, before, r);
  const after = Math.max(0, Math.min(ONLINE_TROPHY_MAX, before + delta));
  const isProtected = (result === 'lose' || result === 'loss') && before < r.protectionBelow && r.loss > 0;
  rs[m] = { ...rs[m], trophies: after, best: Math.max(rs[m].best, after) };
  if (after !== before) rs.updatedAt = Math.max(0, num(now));
  return { roads: rs, before, after, delta: after - before, protected: isProtected };
}

/** Pasos de un camino (ordenados por copas). content = contenido cargado (content.onlineRoad) o el propio online_road.json. */
export function onlineRoadSteps(content, mode) {
  const def = content?.onlineRoad || (content?.roads ? content : null);
  const list = def?.roads?.[modeOf(mode)];
  return (Array.isArray(list) ? list : []).filter((s) => isObj(s) && typeof s.id === 'string')
    .map((s) => ({ ...s, trophies: num(s.trophies) })).sort((a, b) => a.trophies - b.trophies);
}

/**
 * Estado del camino: { steps:[{...step, reached, claimed, claimable}], claimableCount, next, prev, best, trophies, max, pct }
 * reached = récord (best) ≥ copas del paso. Un paso cobrado sigue «claimed» aunque las copas bajen (curso nuevo).
 * pct = progreso del récord hacia el siguiente paso (0..1).
 */
export function onlineRoadState(roads, mode, content) {
  const rs = normalizeOnlineRoads(roads);
  const m = rs[modeOf(mode)];
  const claimed = new Set(m.claimed);
  const steps = onlineRoadSteps(content, mode).map((st) => {
    const reached = m.best >= st.trophies;
    const isClaimed = claimed.has(st.id);
    return { ...st, reached, claimed: isClaimed, claimable: reached && !isClaimed };
  });
  const next = steps.find((x) => !x.reached) || null;
  const prevStep = [...steps].reverse().find((x) => x.reached) || null;
  const prev = prevStep ? prevStep.trophies : 0;
  const max = steps.length ? steps[steps.length - 1].trophies : 0;
  const pct = next ? Math.max(0, Math.min(1, (m.best - prev) / Math.max(1, next.trophies - prev))) : 1;
  return { steps, claimableCount: steps.filter((x) => x.claimable).length, next, prev, best: m.best, trophies: m.trophies, max, pct };
}

/**
 * Reclama un paso (una sola vez). PURA. → { roads, step } o lanza Error con .code 'unknown' | 'locked' | 'claimed'.
 * La entrega del premio la hace onlineRoadSystem.
 */
export function claimOnlineRoadStep(roads, mode, stepId, content) {
  const m = modeOf(mode);
  const step = onlineRoadSteps(content, m).find((x) => x.id === stepId);
  const fail = (code, msg) => { const e = new Error(msg); e.code = code; throw e; };
  if (!step) fail('unknown', `Paso del Camino Online desconocido: ${stepId}`);
  const rs = normalizeOnlineRoads(roads);
  if (rs[m].claimed.includes(step.id)) fail('claimed', `Paso ya reclamado: ${stepId}`);
  if (rs[m].best < step.trophies) fail('locked', `Paso aún no alcanzado: ${stepId}`);
  rs[m] = { ...rs[m], claimed: [...rs[m].claimed, step.id] };
  return { roads: rs, step };
}

/**
 * «Empezar curso nuevo» del profe (classes/$code/meta.season = marca de tiempo del servidor). PURA.
 * Si season es más nueva que la ya aplicada (o no había ninguna) Y las copas de este dispositivo cambiaron ANTES de esa
 * season (updatedAt < season): copas y récord a 0 en las dos modalidades. `claimed` se conserva SIEMPRE (nada se vuelve a
 * dar). Después se guarda season. Si las copas cambiaron después (dispositivo nuevo o ya jugó este curso), solo se adopta.
 * → { roads, reset } (reset: true si de verdad se pusieron a 0 copas que no eran 0)
 */
export function applySeason(roads, season) {
  const rs = normalizeOnlineRoads(roads);
  const s = Number(season);
  if (season === null || season === undefined || !Number.isFinite(s) || s <= 0) return { roads: rs, reset: false };
  if (rs.season !== null && s <= rs.season) return { roads: rs, reset: false };
  let reset = false;
  if (rs.updatedAt < s) {
    for (const m of ONLINE_ROAD_MODES) {
      if (rs[m].trophies || rs[m].best) reset = true;
      rs[m] = { ...rs[m], trophies: 0, best: 0 };
    }
  }
  rs.season = s;
  return { roads: rs, reset };
}
