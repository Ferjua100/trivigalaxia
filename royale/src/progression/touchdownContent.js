// Contenido de Touchdown Royale (3.0). Funciones PURAS (sin DOM ni ctx):
//  - buildTouchdownContent(raw) → content.touchdown normalizado (estadios ordenados, camino, cofres, tablas, misiones, logros…)
//  - mergeTouchdownRewards(rewards, td) → añade los cofres y tablas de Touchdown a rewards SIN sobrescribir
//  - mergeTouchdownAchievements(achievements, td) → añade los logros (category 'touchdown') SIN sobrescribir
//  - validateTouchdownContent(raw) → errors[] (y validateTouchdownContentFull → { errors, warnings }; lo usa tools/validate_content.mjs)
// Datos: content/touchdown.json + content/cosmetics_touchdown.json (catálogo autoritativo: design/update_3_0/cosmetics_catalog.json).

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isStr = (v) => typeof v === 'string' && v.trim().length > 0;
const isRange = (v) => Array.isArray(v) && v.length === 2 && v.every(isNum) && v[0] <= v[1];
const index = (arr) => Object.fromEntries((arr || []).map((x) => [x.id, x]));

/** Orígenes de desbloqueo de los cosméticos de Touchdown (unlock.type). */
export const TD_UNLOCK_TYPES = ['tdTrophyRoad', 'tdChest', 'tdMission', 'tdAchievement'];
/** Orígenes exclusivos de Touchdown: nunca en cofres normales ni en la tienda. */
export const TD_EXCLUSIVE_UNLOCKS = ['tdTrophyRoad', 'tdMission', 'tdAchievement'];
/** Tipos de cosmético nuevos de la 3.0 (solo visuales). */
export const TD_COSMETIC_TYPES = ['tdScoreEffect', 'tdStadiumSkin'];
/** Huecos de las decoraciones de estadio (data.slot de tdStadiumSkin). */
export const TD_SKIN_SLOTS = ['turf', 'goalposts', 'endZoneBanner', 'mascot', 'flags', 'scoreboard'];
/** Eventos que pueden mover misiones y logros de Touchdown. */
export const TD_MISSION_EVENTS = ['touchdown:scored', 'touchdown:won', 'touchdown:lost', 'touchdown:ended', 'touchdown:coachBoard', 'touchdown:stadium',
  'math:answered', 'math:streak', 'chest:opened', 'mission:completed'];
export const TD_MISSION_KINDS = ['daily', 'weekly', 'milestone'];
const ACH_TIERS = ['bronze', 'silver', 'gold', 'diamond'];
const RARITIES = ['common', 'special', 'epic', 'legendary', 'mythic'];
const REWARD_KEYS = ['gold', 'gems', 'xp', 'chest', 'cosmetic', 'cosmetics', 'shards', 'cards'];

/** Emojis de Unicode 13 o posteriores (Windows 10 no los dibuja). Igual que tools/validate_content.mjs. */
export function hasModernEmoji(str = '') {
  for (const ch of String(str)) {
    const cp = ch.codePointAt(0);
    if (cp >= 0x1FA70 && cp <= 0x1FAFF) return true;
    if ([0x1F977, 0x1F978, 0x1F979, 0x1F97A, 0x1F9CC, 0x1F6D6, 0x1F6D7, 0x1F6FB, 0x1F6FC, 0x1F90C, 0x1F972, 0x1F7F0, 0x1F6DD, 0x1F6DE, 0x1F6DF].includes(cp)) return true;
  }
  return false;
}

/** Todas las cadenas de un valor JSON (para la auditoría de emojis). */
function allStrings(v, out = []) {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) v.forEach((x) => allStrings(x, out));
  else if (isObj(v)) Object.values(v).forEach((x) => allStrings(x, out));
  return out;
}

/** Une touchdown.json en un objeto indexado. Devuelve null si no hay datos. */
export function buildTouchdownContent(raw = null) {
  if (!isObj(raw)) return null;
  const stadiums = [...(raw.stadiums || [])].filter(isObj).sort((a, b) => (a.trophies ?? 0) - (b.trophies ?? 0) || (a.order ?? 0) - (b.order ?? 0))
    .map((s, i) => ({ ...s, index: i }));
  const road = [...(raw.trophyRoad || [])].filter(isObj).sort((a, b) => (a.trophies ?? 0) - (b.trophies ?? 0))
    .map((st) => ({ ...st, id: st.id || `r${st.trophies}`, reward: { ...(st.reward || {}) } }));
  const chests = [...(raw.chests || [])].filter((c) => isObj(c) && c.id).map((c) => ({ ...c, touchdown: true, mode: 'touchdown' }));
  const tables = { ...(raw.rewardTables || {}) };
  const ms = isObj(raw.missions) ? raw.missions : { list: Array.isArray(raw.missions) ? raw.missions : [] };
  const missions = [...(ms.list || [])].filter((m) => isObj(m) && m.id).map((m) => ({ ...m, mode: 'touchdown' }));
  const achievements = [...(raw.achievements || [])].filter((a) => isObj(a) && a.id).map((a) => ({ ...a, category: 'touchdown' }));
  const cosmeticsByRoad = {};
  for (const st of road) for (const id of [].concat(st.reward.cosmetics || [], st.reward.cosmetic || [])) cosmeticsByRoad[id] = st.trophies;
  const winChestEvery = Math.max(1, Math.round(Number(raw.winChestEvery) || 3));
  return {
    ...raw,
    version: raw.version || '3.0.0',
    mode: { id: 'touchdown', name: 'Touchdown Royale', icon: '🏈', ...(raw.mode || {}) },
    field: { scoreLine: [3, 29], endZoneDepth: 3, anywhereKeepout: 6, ...(raw.field || {}) },
    stadiums, stadiumsById: index(stadiums), stadiumIds: stadiums.map((s) => s.id),
    trophies: { win: 30, shutoutBonus: 5, loss: 15, protectionBelow: 300, draw: 0, ...(raw.trophies || {}) },
    ai: { skillBase: 0.1, skillPer2000: 0.85, skillMax: 0.95, streakNudge: 0.05, ...(raw.ai || {}) },
    road, trophyRoad: road, roadById: index(road), roadMax: road.length ? road[road.length - 1].trophies : 0, cosmeticsByRoad,
    winChestEvery, winChest: raw.winChest || chests[0]?.id || null, stadiumChest: raw.stadiumChest || null, championChest: raw.championChest || null,
    chests, chestsById: index(chests), tables, rewardTables: tables,
    missions, missionsById: index(missions), dailyCount: ms.dailyCount ?? 3, weeklyCount: ms.weeklyCount ?? 2,
    missionsConfig: { dailyCount: ms.dailyCount ?? 3, weeklyCount: ms.weeklyCount ?? 2 },
    achievements, achievementsById: index(achievements),
    coachBoard: { questions: 5, minCorrect: 4, context: 'mission', chestTimeCut: 0.5, goldIfNoChest: 15, ...(raw.coachBoard || {}) },
    rivals: { suffix: ' (IA)', names: [], ...(raw.rivals || {}) },
    ui: { intro: [], ...(raw.ui || {}) },
  };
}

/** Estadio que corresponde a unos trofeos (el más alto desbloqueado). Pura. */
export function stadiumForTrophies(td, trophies = 0) {
  const list = td?.stadiums || [];
  let cur = list[0] || null;
  for (const s of list) if ((Number(trophies) || 0) >= (s.trophies || 0)) cur = s;
  return cur;
}

/** Cofres y tablas de Touchdown dentro de rewards (los que ya existan en rewards.json mandan). Muta y devuelve rewards. */
export function mergeTouchdownRewards(rewards, td) {
  if (!rewards || !td) return rewards;
  rewards.chests = Array.isArray(rewards.chests) ? rewards.chests : [];
  const have = new Set(rewards.chests.map((c) => c.id));
  for (const c of td.chests || []) if (c?.id && !have.has(c.id)) { rewards.chests.push({ ...c, touchdown: true }); have.add(c.id); }
  rewards.tables = rewards.tables || {};
  for (const [k, t] of Object.entries(td.tables || td.rewardTables || {})) if (!rewards.tables[k]) rewards.tables[k] = t;
  return rewards;
}

/** Logros de Touchdown añadidos al catálogo global (category 'touchdown'). No sobrescribe ids existentes. Devuelve una lista nueva. */
export function mergeTouchdownAchievements(achievements = [], td) {
  const list = [...(achievements || [])];
  if (!td) return list;
  const have = new Set(list.map((a) => a.id));
  for (const a of td.achievements || []) if (a?.id && !have.has(a.id)) { list.push({ ...a, category: 'touchdown' }); have.add(a.id); }
  return list;
}

/** Validación de touchdown.json (+ cosméticos y referencias). raw = { touchdown, cosmetics?:{cosmetics}, rewards?, game_modes? }. → errors[] */
export function validateTouchdownContent(raw = {}) {
  return validateTouchdownContentFull(raw).errors;
}

/**
 * Validación completa → { errors, warnings }. opts.assetExists(path) → boolean (si falta un arte: AVISO).
 * raw: { touchdown, cosmetics: { cosmetics: [...] } (ya combinados), rewards, game_modes }
 */
export function validateTouchdownContentFull(raw = {}, opts = {}) {
  const errors = []; const warnings = [];
  const E = (w, m) => errors.push(`${w}: ${m}`); const W = (w, m) => warnings.push(`${w}: ${m}`);
  const asset = (w, p) => { if (opts.assetExists && isStr(p) && !opts.assetExists(p)) W(w, `falta el arte ${p}`); };
  const t = raw.touchdown;
  if (!t) return { errors, warnings };
  if (!isObj(t)) { E('touchdown.json', 'no es un objeto'); return { errors, warnings }; }
  const F = 'touchdown.json';
  const td = buildTouchdownContent(t);
  const cosmetics = (raw.cosmetics?.cosmetics || []).filter(isObj);
  const cosById = index(cosmetics);
  const baseChestIds = new Set((raw.rewards?.chests || []).filter((c) => !c.touchdown).map((c) => c.id));
  const chestIds = new Set([...baseChestIds, ...td.chests.map((c) => c.id)]);
  const tables = { ...(raw.rewards?.tables || {}), ...td.tables };

  // Emojis modernos en CUALQUIER cadena del archivo.
  for (const s of allStrings(t)) if (hasModernEmoji(s)) E(F, `usa un emoji demasiado nuevo (Windows 10 no lo dibuja): «${s.slice(0, 40)}»`);
  if (td.mode?.id !== 'touchdown') E(`${F} mode`, 'mode.id debe ser "touchdown"');
  if (!isStr(td.mode?.name)) E(`${F} mode`, 'falta mode.name');
  for (const k of ['keyArt', 'keyArtPortrait', 'tile', 'banner', 'iconImage']) if (td.mode?.[k]) asset(`${F} mode.${k}`, td.mode[k]);
  // Campo
  const f = td.field || {};
  if (!Array.isArray(f.scoreLine) || f.scoreLine.length !== 2 || !(f.scoreLine[0] < f.scoreLine[1])) E(`${F} field`, 'scoreLine = [línea rival, línea propia] creciente');
  if (!(f.endZoneDepth > 0)) E(`${F} field`, 'endZoneDepth > 0');
  if (!(f.anywhereKeepout >= 0)) E(`${F} field`, 'anywhereKeepout ≥ 0');

  // Estadios: 4, ids únicos, umbrales crecientes empezando en 0.
  if (td.stadiums.length !== 4) E(`${F} stadiums`, `debe haber 4 estadios (hay ${td.stadiums.length})`);
  const sIds = new Set();
  let prev = -1;
  (t.stadiums || []).forEach((s, i) => {
    const w = `${F} estadio "${s?.id}"`;
    if (!isStr(s?.id)) { E(`${F} stadiums[${i}]`, 'falta id'); return; }
    if (sIds.has(s.id)) E(w, 'id repetido'); sIds.add(s.id);
    if (!isStr(s.name) || !isStr(s.description)) E(w, 'faltan name/description');
    if (!isNum(s.trophies) || s.trophies < 0) E(w, 'trophies ≥ 0');
    else { if (!(s.trophies > prev)) E(w, 'los umbrales de trofeos deben ser crecientes'); prev = s.trophies; }
    if (!isObj(s.theme)) E(w, 'falta theme'); else {
      for (const k of ['primary', 'secondary', 'turf', 'turfDark', 'lines']) if (!isStr(s.theme[k])) E(w, `theme.${k}`);
      if (!Array.isArray(s.theme.endZone) || s.theme.endZone.length !== 2) E(w, 'theme.endZone = [color propio, color rival]');
    }
    for (const k of ['field', 'banner']) { if (!isStr(s[k])) E(w, `falta ${k}`); else asset(w, s[k]); }
    for (const k of ['diorama', 'emblem', 'endzoneGlow']) if (s[k]) asset(w, s[k]);
    for (const p of [].concat(s.crowd || [])) asset(w, p);
    if (s.gameplayEffect) E(w, 'los estadios son solo visuales (gameplayEffect)');
  });
  if ((t.stadiums || [])[0] && td.stadiums[0]?.trophies !== 0) E(`${F} stadiums`, 'el primer estadio debe pedir 0 trofeos');

  // Trofeos y AI
  const tr = td.trophies;
  for (const k of ['win', 'loss']) if (!(isNum(tr[k]) && tr[k] >= 0)) E(`${F} trophies`, `${k} ≥ 0`);
  if (!(tr.win > 0)) E(`${F} trophies`, 'win > 0');
  if (tr.draw !== undefined && tr.draw !== 0) W(`${F} trophies`, 'un empate suele dar 0 trofeos');
  const ai = td.ai;
  for (const k of ['skillBase', 'skillPer2000', 'skillMax']) if (!(isNum(ai[k]) && ai[k] >= 0 && ai[k] <= 1)) E(`${F} ai`, `${k} entre 0 y 1`);
  if (ai.skillBase > ai.skillMax) E(`${F} ai`, 'skillBase ≤ skillMax');

  // Camino de trofeos: creciente, dentro de [0, 10000], ids únicos, recompensas válidas.
  const rIds = new Set(); let rPrev = -1;
  if (!td.road.length) E(`${F} trophyRoad`, 'vacío');
  for (const st of t.trophyRoad || []) {
    const w = `${F} trophyRoad "${st?.id}"`;
    if (!isStr(st?.id)) E(w, 'falta id');
    else { if (rIds.has(st.id)) E(w, 'id repetido'); rIds.add(st.id); }
    if (!(isNum(st?.trophies) && st.trophies >= 0 && st.trophies <= 10000)) E(w, 'trophies entre 0 y 10000');
    else { if (!(st.trophies > rPrev)) E(w, 'el camino debe ser estrictamente creciente'); rPrev = st.trophies; }
    checkReward(w, st?.reward);
    if (st?.stadium && !td.stadiumsById[st.stadium]) E(w, `estadio "${st.stadium}" no existe`);
    else if (st?.stadium && td.stadiumsById[st.stadium].trophies !== st.trophies) E(w, `el estadio ${st.stadium} pide ${td.stadiumsById[st.stadium].trophies} trofeos`);
  }
  for (const s of td.stadiums) if (s.trophies > 0 && !td.road.some((st) => st.trophies === s.trophies)) W(`${F} trophyRoad`, `sin hito en ${s.trophies} (estadio ${s.id})`);

  // Cofres
  if (!(Number.isInteger(t.winChestEvery) && t.winChestEvery >= 1)) E(F, 'winChestEvery entero ≥ 1');
  for (const k of ['winChest', 'stadiumChest', 'championChest']) if (t[k] && !td.chestsById[t[k]]) E(F, `${k} "${t[k]}" no es un cofre de Touchdown`);
  if (td.chests.length < 3) E(`${F} chests`, 'faltan cofres (3)');
  const cIds = new Set();
  for (const ch of t.chests || []) {
    const w = `${F} cofre "${ch?.id}"`;
    if (!isStr(ch?.id) || !ch.id.startsWith('td_')) E(w, 'id con prefijo td_');
    if (cIds.has(ch?.id)) E(w, 'id repetido'); cIds.add(ch?.id);
    if (baseChestIds.has(ch?.id)) E(w, 'choca con un cofre de rewards.json');
    if (!isStr(ch?.name) || !isStr(ch?.image) || !isStr(ch?.color)) E(w, 'faltan name/image/color');
    if (!RARITIES.includes(ch?.rarity)) E(w, `rareza "${ch?.rarity}" no válida`);
    if (!isRange(ch?.cards?.count)) E(w, 'cards.count = [mín, máx]');
    for (const k of ['gold', 'gems', 'shardsPerCard']) if (!isRange(ch?.[k])) E(w, `${k} = [mín, máx]`);
    if (!(ch?.unlockSeconds > 0)) E(w, 'unlockSeconds > 0');
    if (ch?.mathLock != null) {
      const ml = ch.mathLock;
      if (!isObj(ml) || !(Number.isInteger(ml.questions) && ml.questions >= 1) || !(Number.isInteger(ml.minCorrect) && ml.minCorrect >= 1 && ml.minCorrect <= ml.questions)) E(w, 'mathLock = { questions ≥ 1, minCorrect 1..questions }');
    }
    if (ch?.cosmeticChance) E(w, 'los cofres Touchdown dan cosméticos con el bloque cosmetics (cosmeticChance 0)');
    if (ch?.cosmetics) {
      const b = ch.cosmetics;
      if (!Array.isArray(b.rolls) || !b.rolls.length) E(w, 'cosmetics.rolls');
      if ((b.eligibleSources || []).some((s) => !['tdChest', 'chest', 'shop'].includes(s))) E(w, 'cosmetics.eligibleSources solo tdChest/chest/shop');
      for (const k of Object.keys(b.categoryWeights || {})) if (k === 'title') E(w, 'los títulos nunca salen en cofres');
    }
    if (ch?.image) { asset(w, ch.image); asset(w, ch.image.replace(/(\.\w+)$/, '_open$1')); }
  }

  // Tablas de recompensa: las de game_modes "touchdown" deben existir; ninguna da trofeos.
  for (const [k, tb] of Object.entries(td.tables)) {
    if (!k.startsWith('td_')) E(`${F} rewardTables.${k}`, 'id con prefijo td_');
    if (tb?.trophies) E(`${F} rewardTables.${k}`, 'Touchdown nunca da trofeos clásicos');
    if (tb?.gold !== undefined && !(isNum(tb.gold) || isRange(tb.gold))) E(`${F} rewardTables.${k}`, 'gold número o [mín, máx]');
  }
  for (const k of ['td_win', 'td_lose', 'td_draw']) if (!td.tables[k]) E(`${F} rewardTables`, `falta ${k}`);
  const mode = (raw.game_modes?.modes || []).find((m) => m.id === 'touchdown');
  if (raw.game_modes && !mode) E('game_modes.json', 'falta el modo "touchdown"');
  if (mode) {
    for (const r of ['win', 'lose', 'draw']) { const tb = mode.rewards?.[r]?.table; if (!tb || !tables[tb]) E('game_modes.json "touchdown"', `rewards.${r}.table "${tb}" no existe`); }
    if (mode.rules?.trophies) E('game_modes.json "touchdown"', 'rules.trophies está reservado a la Subida de trofeos');
    if (mode.rules?.mathGate !== false) E('game_modes.json "touchdown"', 'rules.mathGate debe ser false (las matemáticas no interrumpen la partida)');
    if (mode.handler !== 'touchdown' || mode.screen !== 'touchdown') E('game_modes.json "touchdown"', 'handler y screen "touchdown"');
  }
  if (t.coachBoard?.rewardTable && !tables[t.coachBoard.rewardTable]) E(`${F} coachBoard`, `tabla "${t.coachBoard.rewardTable}" no existe`);
  const cb = td.coachBoard;
  if (!(cb.questions >= 1 && cb.minCorrect >= 1 && cb.minCorrect <= cb.questions)) E(`${F} coachBoard`, 'questions ≥ 1 y minCorrect ≤ questions');

  // Multiplicaciones antes y después del partido (Calentamiento del entrenador y Ronda de premio).
  const okTables = (a) => Array.isArray(a) && a.length > 0 && a.every((n) => Number.isInteger(n) && n >= 1 && n <= 12);
  for (const s of t.stadiums || []) if (s?.mathTables != null && !okTables(s.mathTables)) E(`${F} estadio "${s?.id}"`, 'mathTables = [tablas del 1 al 12]');
  if (t.math != null) {
    const m = t.math; const w = `${F} math`;
    if (!isObj(m)) E(w, 'debe ser un objeto');
    else {
      const wu = m.warmup || {};
      if (!(Number.isInteger(wu.questions) && wu.questions >= 1 && wu.questions <= 10)) E(`${w}.warmup`, 'questions entre 1 y 10');
      if (!(isNum(wu.baseElixir) && wu.baseElixir >= 0 && isNum(wu.maxElixir) && wu.maxElixir >= wu.baseElixir && wu.maxElixir <= 10)) E(`${w}.warmup`, '0 ≤ baseElixir ≤ maxElixir ≤ 10');
      if (!(isNum(wu.perCorrect) && wu.perCorrect >= 0)) E(`${w}.warmup`, 'perCorrect ≥ 0');
      const pr = m.prizeRound || {};
      if (!(Number.isInteger(pr.questions) && pr.questions >= 1 && pr.questions <= 10)) E(`${w}.prizeRound`, 'questions entre 1 y 10');
      const mu = pr.multipliers;
      if (!Array.isArray(mu) || mu.length !== (pr.questions || 0) + 1 || !mu.every((x) => isNum(x) && x >= 1)) E(`${w}.prizeRound`, 'multipliers = [x para 0 aciertos, …, x para todos] (≥ 1)');
      else for (let i = 1; i < mu.length; i++) if (mu[i] < mu[i - 1]) E(`${w}.prizeRound`, 'multipliers no puede bajar con más aciertos');
      if (m.defaultTables != null && !okTables(m.defaultTables)) E(w, 'defaultTables = [tablas del 1 al 12]');
    }
  }

  // Misiones
  const ml = td.missions;
  const mIds = new Set();
  const nDaily = ml.filter((m) => m.kind === 'daily').length; const nWeekly = ml.filter((m) => m.kind === 'weekly').length;
  if (nDaily < 8) E(`${F} missions`, `al menos 8 diarias (hay ${nDaily})`);
  if (nWeekly < 4) E(`${F} missions`, `al menos 4 semanales (hay ${nWeekly})`);
  if (nDaily < td.dailyCount || nWeekly < td.weeklyCount) E(`${F} missions`, 'menos misiones que dailyCount/weeklyCount');
  if (ml.filter((m) => m.event === 'math:answered' || m.event === 'math:streak').length < 2) E(`${F} missions`, 'al menos 2 misiones de matemáticas');
  for (const m of ml) {
    const w = `${F} misión "${m.id}"`;
    if (!m.id.startsWith('td_m_')) E(w, 'id con prefijo td_m_');
    if (mIds.has(m.id)) E(w, 'id repetido'); mIds.add(m.id);
    if (!TD_MISSION_KINDS.includes(m.kind)) E(w, `kind "${m.kind}" (${TD_MISSION_KINDS.join(', ')})`);
    if (!TD_MISSION_EVENTS.includes(m.event)) E(w, `event "${m.event}" no permitido (${TD_MISSION_EVENTS.join(', ')})`);
    for (const k of ['title', 'description', 'icon']) if (!isStr(m[k])) E(w, `falta ${k}`);
    if (!(Number.isInteger(m.target) && m.target >= 1)) E(w, 'target entero ≥ 1');
    if (m.filter !== undefined && !isObj(m.filter)) E(w, 'filter debe ser un objeto');
    if (m.filter?.modeId) E(w, 'filter.modeId sobra: los eventos touchdown:* solo los emite el modo');
    if (m.filter?.table !== undefined) for (const x of [].concat(m.filter.table)) if (!(x >= 1 && x <= 10)) E(w, `filter.table ${x} fuera de 1-10`);
    if (m.filter?.chestId && !chestIds.has(m.filter.chestId)) E(w, `filter.chestId "${m.filter.chestId}" no existe`);
    if (m.reward?.trophies) E(w, 'las misiones nunca dan trofeos');
    checkReward(w, m.reward);
  }

  // Logros
  const aIds = new Set();
  for (const a of td.achievements) {
    const w = `${F} logro "${a.id}"`;
    if (!/^(td_ach_|ach_td_)/.test(a.id)) E(w, 'id con prefijo td_ach_ (o ach_td_)');
    if (aIds.has(a.id)) E(w, 'id repetido'); aIds.add(a.id);
    for (const k of ['title', 'description', 'icon']) if (!isStr(a[k])) E(w, `falta ${k}`);
    if (!ACH_TIERS.includes(a.tier)) E(w, `tier "${a.tier}" no válido`);
    if (!(isNum(a.target) && a.target >= 1)) E(w, 'target ≥ 1');
    if (!a.stat && !a.event) E(w, 'necesita stat o event');
    if (a.stat && !/^touchdown\.[a-zA-Z0-9_.]+$/.test(a.stat)) E(w, `stat "${a.stat}" debe empezar por touchdown.`);
    if (a.event && !TD_MISSION_EVENTS.includes(a.event)) E(w, `event "${a.event}" no permitido`);
    if (a.reward?.trophies) E(w, 'los logros nunca dan trofeos');
    checkReward(w, a.reward);
  }
  for (const a of raw.achievements?.achievements || []) if (aIds.has(a.id)) E(`${F} logro "${a.id}"`, 'choca con un logro de achievements.json');

  // Rivales e interfaz
  if (!(td.rivals.names || []).length) E(`${F} rivals`, 'faltan nombres de rivales IA');
  if (!String(td.rivals.suffix ?? '').includes('IA')) E(`${F} rivals`, 'el sufijo de los rivales debe decir «IA» (no hay multijugador en línea)');
  if (!Array.isArray(td.ui.intro) || td.ui.intro.length < 3) E(`${F} ui.intro`, 'al menos 3 pasos');
  for (const st of td.ui.intro || []) { if (!isStr(st.text)) E(`${F} ui.intro`, 'cada paso necesita text'); if (st.image) asset(`${F} ui.intro`, st.image); }

  // Cosméticos de Touchdown (content/cosmetics_touchdown.json)
  const tdCos = cosmetics.filter((c) => c.mode === 'touchdown' || TD_UNLOCK_TYPES.includes(c.unlock?.type) || TD_COSMETIC_TYPES.includes(c.type));
  const grantedBy = new Map();
  const add = (id, src) => { if (!id) return; if (!grantedBy.has(id)) grantedBy.set(id, []); grantedBy.get(id).push(src); };
  for (const st of td.road) { add(st.reward.cosmetic, `road:${st.trophies}`); for (const id of st.reward.cosmetics || []) add(id, `road:${st.trophies}`); }
  for (const m of td.missions) { add(m.reward?.cosmetic, `mission:${m.id}`); for (const id of m.reward?.cosmetics || []) add(id, `mission:${m.id}`); }
  for (const a of td.achievements) { add(a.reward?.cosmetic, `ach:${a.id}`); for (const id of a.reward?.cosmetics || []) add(id, `ach:${a.id}`); }
  for (const [id, srcs] of grantedBy) if (cosmetics.length && !cosById[id]) E(F, `cosmético "${id}" (${srcs.join(', ')}) no existe`);
  for (const c of tdCos) {
    const w = `cosmetics_touchdown.json "${c.id}"`;
    const u = c.unlock || {};
    if (!String(c.id).startsWith('td_')) E(w, 'id con prefijo td_');
    if (c.mode !== 'touchdown') E(w, 'mode "touchdown"');
    if (![...TD_UNLOCK_TYPES, 'shop'].includes(u.type)) E(w, `unlock.type "${u.type}" (${[...TD_UNLOCK_TYPES, 'shop'].join(', ')})`);
    const srcs = grantedBy.get(c.id) || [];
    if (u.type === 'tdTrophyRoad') {
      const st = td.road.find((x) => [].concat(x.reward.cosmetics || [], x.reward.cosmetic || []).includes(c.id));
      if (!st) E(w, 'ningún hito del camino Touchdown lo concede');
      else if (st.trophies !== Number(u.value)) E(w, `unlock.value ${u.value} ≠ hito ${st.trophies}`);
    }
    if (u.type === 'tdMission') { if (!td.missionsById[u.value]) E(w, `misión "${u.value}" no existe`); else if (!srcs.includes(`mission:${u.value}`)) E(w, `la misión ${u.value} no lo concede`); }
    if (u.type === 'tdAchievement') { if (!td.achievementsById[u.value]) E(w, `logro "${u.value}" no existe`); else if (!srcs.includes(`ach:${u.value}`)) E(w, `el logro ${u.value} no lo concede`); }
    if (u.type === 'tdChest') {
      if (c.type === 'title') E(w, 'los títulos nunca salen en cofres');
      if (!td.chests.some((ch) => ch.cosmetics && (ch.cosmetics.eligibleSources || []).includes('tdChest') && (ch.cosmetics.categoryWeights?.[c.type] || 0) > 0)) E(w, 'ningún cofre Touchdown puede darlo (categoryWeights)');
    }
    if (TD_EXCLUSIVE_UNLOCKS.includes(u.type)) {
      if (c.exclusive !== true) E(w, 'los exclusivos de Touchdown llevan exclusive: true');
      if (c.price || c.gemPrice || c.shopEligible) E(w, 'un exclusivo no se vende en la tienda');
    }
    if (u.type === 'shop' && !c.price && !c.gemPrice) E(w, 'cosmético de tienda sin price');
    if (c.price && Object.keys(c.price).some((k) => !['gold', 'gems'].includes(k))) E(w, 'precio solo en oro o gemas del juego');
    if (c.shopEligible && u.type !== 'tdChest') E(w, 'shopEligible solo para cosméticos de cofre');
    if (!isStr(c.name) || !isStr(c.description)) E(w, 'faltan name/description');
    for (const s of allStrings(c)) if (hasModernEmoji(s)) E(w, `emoji demasiado nuevo en «${s.slice(0, 30)}»`);
    if (c.type === 'tdScoreEffect') { if (!isStr(c.data?.hero)) E(w, 'tdScoreEffect necesita data.hero'); if (!(c.data?.durationMs > 0)) E(w, 'data.durationMs > 0'); }
    if (c.type === 'tdStadiumSkin') {
      if (!TD_SKIN_SLOTS.includes(c.data?.slot)) E(w, `data.slot "${c.data?.slot}" (${TD_SKIN_SLOTS.join(', ')})`);
      const sc = c.data?.scope || 'global';
      if (sc !== 'global' && !td.stadiumsById[sc]) E(w, `data.scope "${sc}" no es global ni un estadio`);
      if (c.gameplayEffect) E(w, 'las decoraciones son solo visuales');
    }
    if (c.type === 'celebration' && (c.art || []).length < 2) E(w, 'celebración Touchdown con poses A y B');
    for (const a of c.art || []) if (a?.path) asset(w, a.path);
    if (c.image) asset(w, c.image);
    if (c.data?.overlay) asset(w, c.data.overlay);
  }
  return { errors, warnings };

  function checkReward(w, r) {
    if (r === undefined) return;
    if (!isObj(r)) { E(w, 'reward debe ser un objeto'); return; }
    for (const k of Object.keys(r)) if (!REWARD_KEYS.includes(k)) E(w, `reward.${k} no válido`);
    if (r.trophies) E(w, 'Touchdown nunca da trofeos clásicos');
    if (r.chest !== undefined && !chestIds.has(r.chest)) E(w, `cofre "${r.chest}" no existe`);
    for (const k of ['gold', 'gems', 'xp']) if (r[k] !== undefined && !(isNum(r[k]) && r[k] >= 0)) E(w, `${k} ≥ 0`);
    if (r.cosmetics !== undefined && !Array.isArray(r.cosmetics)) E(w, 'cosmetics debe ser una lista');
  }
}
