// Contenido del modo Competitivo — Arena de Campeones (2.0). Funciones PURAS (sin DOM ni ctx):
//  - buildCompetitiveContent(rawCompetitive, rawLeagues) → content.competitive normalizado (ligas, divisiones, temporadas…)
//  - mergeCompetitiveRewards(rewards, competitive) → añade los cofres y tablas del Competitivo a rewards SIN sobrescribir
//  - validateCompetitiveContent(raw) → { errors, warnings } (lo llama tools/validate_content.mjs)
// Los datos viven en content/leagues.json (ligas, puntos, protección) y content/competitive.json (el resto).

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const index = (arr) => Object.fromEntries((arr || []).map((x) => [x.id, x]));

/** Une competitive.json + leagues.json en un único objeto indexado. Devuelve null si no hay datos. */
export function buildCompetitiveContent(rawCompetitive = null, rawLeagues = null) {
  if (!isObj(rawCompetitive) && !isObj(rawLeagues)) return null;
  const comp = isObj(rawCompetitive) ? rawCompetitive : {};
  const lg = isObj(rawLeagues) ? rawLeagues : {};
  const ranks = [...(lg.ranks || comp.ranks || [])].sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).map((r, i) => ({ ...r, index: i }));
  const divisions = [];
  for (const r of ranks) {
    const divs = Array.isArray(r.divisions) && r.divisions.length ? r.divisions : [{ id: r.id, name: r.name, minPoints: r.minPoints || 0 }];
    divs.forEach((d, j) => divisions.push({ ...d, rankId: r.id, rankIndex: r.index, divIndex: j, index: divisions.length }));
  }
  return {
    ...comp,
    ranks, ranksById: index(ranks),
    divisions, divisionsById: index(divisions),
    points: lg.points || comp.points || {},
    protection: lg.protection || comp.protection || {},
    chests: comp.chests || [],
    rewardTables: comp.rewardTables || {},
  };
}

/** Cofres y tablas del Competitivo dentro de rewards (los que ya existan en rewards.json mandan). Muta y devuelve rewards. */
export function mergeCompetitiveRewards(rewards, competitive) {
  if (!rewards || !competitive) return rewards;
  rewards.chests = Array.isArray(rewards.chests) ? rewards.chests : [];
  const have = new Set(rewards.chests.map((c) => c.id));
  for (const c of competitive.chests || []) if (c?.id && !have.has(c.id)) { rewards.chests.push({ ...c, competitive: true }); have.add(c.id); }
  rewards.tables = rewards.tables || {};
  for (const [k, t] of Object.entries(competitive.rewardTables || {})) if (!rewards.tables[k]) rewards.tables[k] = t;
  return rewards;
}

/**
 * Validación del Competitivo. raw = { competitive, leagues, cosmetics?: {cosmetics}, rewards?, achievements? } (crudo).
 * Comprueba ligas/divisiones crecientes, emblemas, soft reset que nunca sube, cofres, recompensas y cosméticos de liga.
 */
export function validateCompetitiveContent(raw = {}) {
  const errors = []; const warnings = [];
  const E = (w, m) => errors.push(`${w}: ${m}`); const W = (w, m) => warnings.push(`${w}: ${m}`);
  if (!raw.competitive && !raw.leagues) return { errors, warnings };
  const c = buildCompetitiveContent(raw.competitive, raw.leagues);
  if (!c.ranks.length) { E('leagues.json', 'faltan ranks'); return { errors, warnings }; }
  let prev = -1;
  const ids = new Set();
  for (const r of c.ranks) {
    const w = `leagues.json "${r.id}"`;
    if (ids.has(r.id)) E(w, 'id repetido'); ids.add(r.id);
    for (const k of ['name', 'color', 'emoji', 'emblem']) if (!r[k]) E(w, `falta "${k}"`);
    if (!(r.points?.win > 0)) E(w, 'points.win > 0');
    if (!(r.points?.loss >= 0)) E(w, 'points.loss ≥ 0');
    if (!Array.isArray(r.aiSkill) || r.aiSkill.length !== 2 || r.aiSkill[0] > r.aiSkill[1]) E(w, 'aiSkill = [mín, máx]');
    for (const d of r.divisions || []) {
      if (!(d.minPoints > prev) && !(prev === -1 && d.minPoints === 0)) E(w, `división ${d.id}: minPoints no creciente`);
      prev = d.minPoints;
    }
    if (r.softResetTo != null && r.softResetTo > r.minPoints) E(w, 'softResetTo no puede subir puntos');
    const reset = c.seasons?.softReset?.table?.[r.id];
    if (reset != null && reset > r.minPoints) E('competitive.json seasons.softReset', `${r.id} sube puntos`);
  }
  if (c.ranks[0].minPoints !== 0) E('leagues.json', 'la primera liga debe empezar en 0 puntos');
  if (!(c.mode?.unlock?.trophies > 0)) E('competitive.json mode', 'unlock.trophies > 0');
  if (!(c.seasons?.lengthDays >= 7)) E('competitive.json seasons', 'lengthDays ≥ 7');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(c.seasons?.epoch || ''))) E('competitive.json seasons', 'epoch YYYY-MM-DD');
  if (!(c.seasons?.names || []).length) E('competitive.json seasons', 'faltan names');
  if (!(c.rivals?.names || c.matchmaking?.aiNames || []).length) E('competitive.json rivals', 'faltan nombres de rivales IA');
  if (!String(c.rivals?.suffix ?? ' (IA)').includes('IA')) E('competitive.json rivals', 'el sufijo de los rivales debe decir «IA»');
  const chestIds = new Set([...(raw.rewards?.chests || []).map((x) => x.id), ...c.chests.map((x) => x.id)]);
  for (const ch of c.chests) {
    const w = `competitive.json cofre "${ch.id}"`;
    if (!ch.name || !ch.image) E(w, 'falta name o image');
    if (!ch.mathLock) W(w, 'sin cerradura matemática');
    if (ch.cosmeticChance) E(w, 'los cofres competitivos no dan cosméticos aleatorios');
  }
  for (const r of c.ranks) {
    for (const k of ['firstReachReward', 'seasonReward']) { const ch = r[k]?.chest; if (ch && !chestIds.has(ch)) E(`leagues.json "${r.id}" ${k}`, `cofre "${ch}" no existe`); }
  }
  for (const [k, t] of Object.entries(c.rewardTables || {})) if (t.trophies) E(`competitive.json rewardTables.${k}`, 'el Competitivo nunca da trofeos');
  const cosmetics = raw.cosmetics?.cosmetics || [];
  const cosById = index(cosmetics);
  for (const x of cosmetics.filter((y) => y.unlock?.type === 'competitive')) {
    const w = `cosmético "${x.id}"`;
    if (!c.ranksById[x.unlock.value]) E(w, `unlock.value "${x.unlock.value}" no es una liga`);
    else if (!(c.ranksById[x.unlock.value].cosmetics || []).includes(x.id)) W(w, `la liga ${x.unlock.value} no lo lista en cosmetics`);
    if (x.price || x.gemPrice || x.shopEligible) E(w, 'los cosméticos de liga no se venden');
  }
  for (const r of c.ranks) for (const id of r.cosmetics || []) if (cosmetics.length && !cosById[id]) E(`leagues.json "${r.id}"`, `cosmético "${id}" no existe`);
  return { errors, warnings };
}
