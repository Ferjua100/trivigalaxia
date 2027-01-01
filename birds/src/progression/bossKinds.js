// Jefes DISTINTOS vencidos, contados igual que el Álbum (Collections.bossEntries).
// save.collection.bossesDefeated guarda:
//   - 'level:<id>' por cada nivel de jefe v1 superado (1-5, 1-10, …) y la clave antigua 'boss'
//     → todos son el MISMO jefe: el Rey Gremlin v1 ('v1');
//   - '<bossType>' para los jefes 2.0 (king, golem, iceQueen…).
// Lo usan CosmeticsSystem (premio "vence a 5 jefes distintos") y Achievements ('bossTypes').

/** Clave de jefe normalizada (todas las del jefe v1 → 'v1') */
export function bossKindOf(key) {
  if (!key) return null;
  if (key === 'boss' || key === 'v1' || String(key).startsWith('level:')) return 'v1';
  return key;
}

/**
 * Conjunto de jefes distintos vencidos.
 * @param {object} bd       save.collection.bossesDefeated
 * @param {Iterable} [extra] jefes vencidos en esta partida (aún sin guardar)
 */
export function distinctBossKinds(bd = {}, extra = []) {
  const out = new Set();
  for (const k of Object.keys(bd || {})) if ((bd[k] || 0) > 0) out.add(bossKindOf(k));
  for (const k of extra || []) if (k) out.add(bossKindOf(k));
  out.delete(null);
  return out;
}
