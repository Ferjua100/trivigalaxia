// De los datos recortados (shared/torres/datos) a lo que espera el motor: listas e índices por id. Aquí no se descarga nada.
const index = (arr) => Object.fromEntries((arr || []).map((x) => [x.id, x]));

export function buildContent(raw, manifest = {}) {
  const c = { version: manifest.contentVersion || '1.0.0', manifest, balance: null };
  c.cards = (raw.cards?.cards || []).filter((x) => x.enabled !== false);
  c.arenas = [...(raw.arenas?.arenas || [])].sort((a, b) => a.order - b.order);
  c.modes = [...(raw.game_modes?.modes || [])];
  c.enemies = []; c.bosses = [];
  c.progression = raw.progression || {};
  c.towerTroopsConfig = raw.tower_troops || { troops: [] };
  c.towerTroops = [...(c.towerTroopsConfig.troops || [])];
  c.towerTroopsById = index(c.towerTroops);
  c.cosmeticsById = index(raw.torres);   // solo los dibujos de las torres de cada campo
  // Cómo juega la máquina en cada nivel (datos/rivales.json). Lo lee battleSetup.
  c.rivales = raw.rivales || {};
  for (const k of ['cards', 'arenas', 'enemies', 'bosses', 'modes']) c[`${k}ById`] = index(c[k]);
  c.unitsById = index(c.cards.filter((x) => x.type !== 'spell'));
  // Criaturas que salen de otra carta: nunca están en un mazo.
  c.tokens = (raw.tokens?.tokens || []).map((t) => ({ ...t, token: true }));
  c.tokensById = index(c.tokens);
  for (const t of c.tokens) if (!c.unitsById[t.id]) c.unitsById[t.id] = t;
  return c;
}
