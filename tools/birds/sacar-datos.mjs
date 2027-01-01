#!/usr/bin/env node
// Saca de los datos del juego lo que la web necesita para pagar y dar premios: shared/birds/adornos.js y shared/birds/niveles.js.
// Esos dos archivos NO se escriben a mano: si cambia el juego, se vuelve a lanzar. Las reglas y los precios no están ahí, sino en economia.js.
//
//   node tools/birds/sacar-datos.mjs                       lee birds/src (la copia que vive en este repositorio)
//   BIRDS_ORIGEN=/ruta/al/juego node tools/birds/…         lee <ruta>/public/src
//   … --comprobar                                          no escribe: sale con error si no corresponden
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '../..'), COMPROBAR = process.argv.includes('--comprobar');
const SRC = process.env.BIRDS_ORIGEN ? join(resolve(process.env.BIRDS_ORIGEN), 'public/src') : join(RAIZ, 'birds/src');
const fin = (texto) => { console.error(texto); process.exit(1); };
if (!existsSync(join(SRC, 'data/cosmetics.js'))) fin(`No están los datos del juego en ${SRC}. Se puede decir dónde: BIRDS_ORIGEN=/ruta`);

// El juego espera un navegador y su motor: basta con que existan, porque aquí solo se leen datos.
const guardado = new Map();
globalThis.localStorage = { getItem: (k) => guardado.get(k) ?? null, setItem: (k, v) => guardado.set(k, String(v)), removeItem: (k) => guardado.delete(k) };
globalThis.window = globalThis;
class Emisor { on() { return this; } once() { return this; } off() { return this; } emit() { return false; } removeAllListeners() { return this; } }
globalThis.Phaser = { Events: { EventEmitter: Emisor }, Scene: class {}, GameObjects: { Container: class {} }, Math: {} };
const trae = (f) => import(pathToFileURL(join(SRC, f)).href);
const [C, TIENDA, ALBUM, PERFIL, COLECCION, EXPLORA, L, MUNDOS, J, FINAL, RETOS, LEYENDA, ENDGAME, PAJAROS, ENEMIGOS, ENCUENTROS, ESCONDITES] = await Promise.all(['data/cosmetics.js', 'data/shop.js', 'data/album.js', 'data/profile.js', 'data/collections.js',
  'data/exploration.js', 'data/levels/index.js', 'data/worlds.js', 'entities/bosses/index.js', 'data/endgameBosses.js', 'data/challenges.js', 'data/legendary.js', 'progression/Endgame.js', 'data/birds.js', 'progression/AlbumCatalog.js', 'data/encounters.js', 'data/secrets.js'].map(trae));

// ---------- Adornos ----------
const alas = (id) => PERFIL.RANKS.findIndex((r) => r.id === id) + 1, espera = new Map(Object.entries(TIENDA.WORLD_EXCLUSIVES).flatMap(([m, ids]) => ids.map((id) => [id, Number(m)])));
const premioDe = (id) => ALBUM.ALBUM_REWARDS.find((r) => r.reward.cosmetic === id)?.id ?? fin(`${id}: ningún premio del álbum lo da`);
/** Cómo se gana uno de los que no se venden: { tipo, … }. Sin dinero, sin nivel de jugador y sin nada que la unión haya quitado. */
function camino(x) {
  const e = x.exclusive ?? fin(`${x.id}: ni precio ni camino`), q = e.req ?? {};
  if (e.source === 'boss') return { tipo: 'jefe', jefe: e.bossType };
  if (e.source === 'world') return { tipo: 'mundo', mundo: e.world };
  if (e.source === 'collection') return { tipo: 'jefes', n: e.bosses };
  if (e.source === 'achievement') return { tipo: 'estrellas', n: e.stars };
  if (e.source === 'album') return { tipo: 'album', premio: premioDe(x.id) };
  if (e.source === 'rank') return { tipo: 'alas', n: alas(q.id) };
  if (e.source === 'chest' && x.id === 'skin4_darkphoenix') return { tipo: 'mundo', mundo: 12 };        // salía al azar en cuatro cofres: ahora es seguro
  if (e.source === 'exploration') {
    if (q.kind === 'discoveries') return { tipo: 'descubrimientos', n: q.n };
    if (q.kind === 'badge') return { tipo: 'descubrimientos', n: EXPLORA.getBadge(q.id).need };           // las insignias se han juntado con un logro
    const t = { relics: 'reliquias', chests: 'cofres', fragments: 'sello' }[q.kind];
    if (t) return { tipo: t, n: q.n };
  }
  if (e.source === 'endgame') {
    if (q.kind === 'boss') return { tipo: 'jefe', jefe: q.id };
    if (q.kind === 'world') return { tipo: 'mundo', mundo: q.id };
    if (q.kind === 'worlds2') return { tipo: 'mundos-finales', n: q.n };
    if (q.kind === 'ascended') return q.id ? { tipo: 'ascendido', mundo: q.id } : { tipo: 'ascendidos', n: q.n };
    if (q.kind === 'tower') return { tipo: 'torre', piso: q.floor };
    if (q.kind === 'survival') return { tipo: 'oleadas', n: q.wave };
  }
  return fin(`${x.id}: no sé contar cómo se gana (${JSON.stringify(e)})`);
}
const DICHO = { alas: (c) => `Consigue ${c.n} alas en ENDGAME`, descubrimientos: (c) => `Haz ${c.n} descubrimientos`, sello: (c) => (c.n >= EXPLORA.ARTIFACT.total ? 'Completa el Sello del Fénix' : `Reúne ${c.n} piezas del Sello del Fénix`), cofres: (c) => `Abre ${c.n} cofres escondidos en los niveles` };
const nombreMundo = (m) => MUNDOS.getWorld(m).name;
const adornos = C.COSMETICS.map((x) => {
  const o = { id: x.id, nombre: x.name, ranura: x.slot, rareza: x.rarity };
  if (x.birdId) o.pajaro = x.birdId;
  if (x.price) { if (espera.has(x.id)) o.espera = espera.get(x.id); return o; }
  o.camino = camino(x);
  o.como = x.id === 'skin4_darkphoenix' ? `Completa ${nombreMundo(12)}` : DICHO[o.camino.tipo]?.(o.camino) ?? x.exclusive.label.replace(/^(Logro|Colección): /, '').replace(/^\p{Ll}/u, (l) => l.toUpperCase());
  return o;
});
const deLaVenta = new Set(adornos.filter((x) => !x.camino).map((x) => x.id));
for (const id of espera.keys()) if (!deLaVenta.has(id)) fin(`${id} espera a su mundo, pero no se puede conseguir en cofre ni en tienda`);

// ---------- Niveles ----------
/** Pájaros que pueden llegar de refuerzo y tablas que pide el jefe en alguna fase. */
function jefeDe(l) {
  const e = (l.enemies ?? []).find((x) => x.type === 'boss');
  if (!e) return {};
  if (!e.bossType) return { jefe: 'v1' };                                             // el rey de los primeros mundos: ni fases ni refuerzos
  const c = J.BossBase.resolveConfig(J.BOSSES[e.bossType] ?? fin(`${l.id}: jefe desconocido`), e);
  return { jefe: e.bossType, refuerzos: c.refills * c.refillBirds.length, pide: [...new Set(c.phases.flatMap((f) => f.tables ?? []))] };
}
/** Las oleadas de los niveles secretos traen pájaros, y quedarse sin ellos gasta una vida y trae más. */
function oleadas(l) {
  const r = l.challenge;
  if (!r?.waves) return 0;
  return r.waves.length * (r.birdsPerWave ?? ['red']).length + Math.max(0, (r.lives ?? 1) - 1) * (r.refillBirds ?? []).length;
}
function nivel(l, id, mundo, clase, mas = {}) {
  const j = jefeDe(l), math = { ...MUNDOS.getWorld(mundo).math, ...l.math }, o = { id, mundo, clase, pajaros: l.birds.length };
  const refuerzos = (j.refuerzos ?? 0) + oleadas(l);
  if (refuerzos) o.refuerzos = refuerzos;
  o.tablas = l.challenge?.table ? [l.challenge.table] : [...new Set([...l.tables, ...(j.pide ?? [])])].sort((a, z) => a - z);
  if (math.factorMin != null || math.factorMax != null) o.factor = [math.factorMin ?? null, math.factorMax ?? null];
  if (j.jefe) o.jefe = j.jefe;
  return Object.assign(o, mas);
}
const niveles = [], mundos = [];
for (const m of MUNDOS.ALL_WORLDS) {
  const lista = L.LEVELS_BY_WORLD[m.id], ultimo = L.getFinalLevelIndex(m.id);
  lista.forEach((l, i) => niveles.push(nivel(l, l.id, m.id, 'campana', { ...(i === ultimo && { final: true }), ...(L.isOptionalLevel(l) && { opcional: true }) })));
  const w = { id: m.id, nombre: m.name, final: lista[ultimo].id };
  if (m.requiredStars) w.estrellas = m.requiredStars;
  if (m.campaign === 2) w.trasMundo = m.requiresWorld;
  const suyo = COLECCION.WORLD_REWARDS[m.id]?.cosmetic;
  if (suyo && deLaVenta.has(suyo)) w.adorno = suyo;                                   // el que sale en su Gran cofre. El de los mundos 7 y 8 se gana aparte: es de los 58
  mundos.push(w);
}
for (const l of L.SECRET_LEVELS) niveles.push(nivel(l, l.id, Number(l.world), 'secreto', l.rewards?.legendaryChests ? { granCofre: true } : {}));
for (const m of L.CAMPAIGN2_WORLDS) for (const i of L.ascendedIndices(m)) { const l = L.getAscendedLevel(m, i); niveles.push(nivel(l, `A${l.ascendedOf}`, m, 'ascendido')); }
if (new Set(niveles.map((l) => l.id)).size !== niveles.length) fin('Hay dos niveles con el mismo identificador');

const desafios = RETOS.CHALLENGES.map((c) => {
  const l = L.getChallengeLevel(c.id), o = { id: c.id, nombre: c.name, tablas: l.challenge?.table ? [l.challenge.table] : l.tables ?? MUNDOS.getWorld(c.worldId).tables };
  if (c.unlockAfter) o.tras = c.unlockAfter;
  if (c.rewards.gold.cosmetic) o.adorno = c.rewards.gold.cosmetic;
  return o;
});
for (const d of desafios) if (d.adorno && !deLaVenta.has(d.adorno)) fin(`${d.id}: su adorno se gana por otro lado`);
const legendarios = LEYENDA.LEGENDARY_CHALLENGES.map((c) => ({ id: c.id, nombre: c.name }));
const guaridas = FINAL.LAIR_BOSS_IDS.map((id) => ({ id, nombre: FINAL.getLairBossInfo(id).lair, trasMundo: ENDGAME.LAIR_REQUIRES[id] ?? fin(`${id}: no sé qué mundo abre su guarida`) }));
const objetos = [...Object.values(L.LEVELS_BY_WORLD).flat(), ...L.SECRET_LEVELS].flatMap((l) => (l.pickups ?? []).flatMap((p) => [p, ...(p.contains ?? [])]));
const deTipo = (t) => objetos.filter((p) => p.type === t).length, llaves = deTipo('key');
// ---------- Lo que solo sabe el navegador: hasta dónde se puede llegar ----------
const normales = [...Object.values(L.LEVELS_BY_WORLD).flat(), ...L.SECRET_LEVELS], cuantos = (campo) => normales.reduce((n, l) => n + (l[campo]?.length ?? 0), 0);
const hallazgos = {
  llaves, reliquias: deTipo('relic'), cofres: deTipo('chest') + deTipo('legendaryChest'), sello: EXPLORA.ARTIFACT.total,
  descubrimientos: objetos.length + cuantos('entrances') + cuantos('structures') + L.SECRET_LEVELS.length + ENCUENTROS.ENCOUNTER_IDS.length + ESCONDITES.SECRETS.length,
  enemigos: ENEMIGOS.default.entries('bestiary').length,
};
// ---------- Pájaros ----------
const pajaros = PAJAROS.BIRDS.map((b) => {
  const { type, value } = b.unlock, o = { id: b.id, nombre: b.name };
  if (type === 'level') o.tras = value; else if (type === 'world') o.mundo = value; else if (type === 'worldComplete') o.tras = mundos.find((m) => m.id === value).final;
  else if (type === 'artifact') o.sello = value; else if (type !== 'start') fin(`${b.id}: no sé contar cómo se gana`);
  return o;
});

const conCofre = new Set((await import('../../shared/birds/cofres.js')).ALBUM_CON_COFRE), premiosAlbum = ALBUM.ALBUM_REWARDS.filter((r) => r.reward.cosmetic || conCofre.has(r.id)).map((r) => r.id);

// ---------- Escribir ----------
const js = (x) => (Array.isArray(x) ? `[${x.map(js).join(', ')}]` : x && typeof x === 'object' ? `{ ${Object.entries(x).map(([k, v]) => `${k}: ${js(v)}`).join(', ')} }` : typeof x === 'string' ? `'${x.replace(/[\\']/g, '\\$&')}'` : String(x));
const lista = (nombre, que, xs) => `/** ${que} */\nexport const ${nombre} = fijo([\n${xs.map((x) => `  ${js(x)},`).join('\n')}\n]);\n`;
const FIJO = 'const fijo = (x) => { if (x && typeof x === \'object\') { Object.values(x).forEach(fijo); Object.freeze(x); } return x; };\n';
const cabeza = (que) => `// Multiplica Birds · ${que}\n// GENERADO por tools/birds/sacar-datos.mjs con los datos del juego. No se escribe a mano. Sin imports.\n${FIJO}\n`;
const salen = {
  'shared/birds/adornos.js': `${cabeza('LOS ADORNOS (docs/COFRES-DE-JUEGO.md)')}${lista('ADORNOS', 'Sin `camino`: salen en cofres y se compran, y si llevan `espera`, solo tras completar ese mundo. Con `camino`: se ganan solo jugando, y `como` lo dice.', adornos)}
const por = new Map(ADORNOS.map((x) => [x.id, x]));
export const adornoPorId = (id) => por.get(id) ?? null;
`,
  'shared/birds/niveles.js': `${cabeza('NIVELES, MUNDOS Y RETOS (docs/COFRES-DE-JUEGO.md)')}${lista('MUNDOS', '`final`: el nivel que lo completa · `estrellas`: con cuántas se abre sin completar el anterior · `adorno`: el que trae su Gran cofre.', mundos)}
${lista('NIVELES', '`refuerzos`: pájaros de más que pueden llegar · `factor`: menor y mayor del otro número, si el nivel los cambia · `granCofre`: lo da al superarlo · los ascendidos llevan una A delante.', niveles)}
${lista('DESAFIOS', '`tras`: el que hay que ganar antes · `adorno`: el que viene dentro del Gran cofre de la medalla de oro.', desafios)}
${lista('LEGENDARIOS', 'Los desafíos legendarios.', legendarios)}
${lista('GUARIDAS', 'Las guaridas: el identificador es el del jefe · `trasMundo`: el que hay que completar antes.', guaridas)}
${lista('PAJAROS', '`tras`: el nivel que lo da al superarlo · `mundo`: se tiene al abrirse ese mundo · `sello`: con cuántas piezas. El primero se tiene desde el principio.', pajaros)}
/** Lo que se encuentra jugando y solo sabe el navegador: cuánto hay, como mucho, en todo el juego. */
export const HALLAZGOS = fijo(${js(hallazgos)});
/** Llaves escondidas que hay en todo el juego. */
export const LLAVES = HALLAZGOS.llaves;
/** Los premios del álbum que se cobran: los que dan su adorno y los que dan un Cofre de adornos. Los demás se han quitado. */
export const PREMIOS_ALBUM = fijo(${js(premiosAlbum)});

const por = new Map(NIVELES.map((x) => [x.id, x]));
export const nivelPorId = (id) => por.get(id) ?? null;
export const mundoPorId = (id) => MUNDOS.find((m) => m.id === id) ?? null;
`,
};
const mal = Object.entries(salen).filter(([f, t]) => !existsSync(join(RAIZ, f)) || readFileSync(join(RAIZ, f), 'utf8') !== t).map(([f]) => f);
if (COMPROBAR && mal.length) fin(`No corresponde con los datos del juego: ${mal.join(', ')}`);
if (!COMPROBAR) for (const f of mal) writeFileSync(join(RAIZ, f), salen[f]);
console.log(`${adornos.length} adornos, ${niveles.length} niveles, ${desafios.length} desafíos, ${llaves} llaves. ${COMPROBAR || !mal.length ? 'Todo corresponde.' : `Escrito: ${mal.join(', ')}`}`);
