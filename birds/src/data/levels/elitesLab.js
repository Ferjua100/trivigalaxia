// LABORATORIO DE ÉLITES Y VARIANTES (4.0, agente `elites`). NO forma parte de la campaña: no se importa desde
// data/levels/index.js. Se juega solo desde QA (modo 'lab': no guarda progreso):
//   await __MB.gotoEliteLab('all')            los diez élites a la vez (escaparate)
//   await __MB.gotoEliteLab('elite_regen')    un nivel pequeño por élite, con lo que necesita para lucirse
//   await __MB.gotoEliteLab('variants')       el mismo enemigo en Normal / Élite / Legendaria / Ascendida
//   await __MB.gotoEliteLab('mods')           modificadores sueltos en enemigos corrientes y esbirros
//   await __MB.gotoEliteLab('setups')         montajes de eliteSetup (generadores)
//   await __MB.eliteLabIds()                  lista de ids
// Sirven también de EJEMPLO de colocación para los niveles de los mundos 9-12, la Torre y la Supervivencia
// (docs/V4_SPEC.md §5.2): eliteFoe(id, x, base) y foe(tipo, x, base, {variant, mods}).
import { G, T, foe, beam, post, box } from './helpers.js';
import { eliteFoe, eliteMinion, eliteSetup, ELITE_IDS } from '../enemies/v4elites.js';

const ALL = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

const base = (id, name, text, birds = ['red', 'yellow', 'black', 'red', 'blue', 'red']) => ({
  id: `ELAB-${id}`,
  labId: id,
  name,
  world: 9,
  kind: 'normal',
  bg: 'bg_w9_temple',
  ground: 'ground_world9',
  scenery: { clouds: false },
  birds,
  tables: ALL,
  objective: { type: 'enemies', text },
  starThresholds: [5000, 30000, 60000],
  blocks: [],
  enemies: [],
});

/** Mesa: tablero de `w` px sobre dos postes de `h` px → {blocks, top} */
function table(m, cx, w, h) {
  return { blocks: [post(m, cx - w / 2 + T / 2, G, h), post(m, cx + w / 2 - T / 2, G, h), beam(m, cx, G - h, w)], top: G - h - T };
}

export const ELITE_LAB = {};

// ── Escaparate: los diez a la vez ──────────────────────────────────────────────────────────────────────────────
ELITE_LAB.all = {
  ...base('all', 'Los diez élites', 'Laboratorio: los diez enemigos de élite.', ['red', 'yellow', 'black', 'blue', 'red', 'black', 'yellow', 'red']),
  enemies: [
    eliteFoe('elite_berserker', 1130, G),
    eliteFoe('elite_summoner', 1260, G),
    eliteFoe('elite_sentinel', 1390, G),
    eliteFoe('elite_regen', 1520, G),
    eliteFoe('elite_mirror', 1640, G),
    eliteFoe('elite_shifter', 1770, G),
    eliteFoe('elite_bomb', 1900, G),
    eliteFoe('elite_reinforced', 2030, G),
    { type: 'elite_hunter', x: 1700, y: 470 },
    // el Parasitario, sobre su mesa de madera
    eliteFoe('elite_parasite', 2180, G - 110 - T),
  ],
  blocks: [...table('wood', 2180, 130, 110).blocks],
};

// ── Uno por élite ──────────────────────────────────────────────────────────────────────────────────────────────
{
  const t = table('stone', 1600, 360, 90);
  ELITE_LAB.elite_berserker = { ...base('berserker', 'Berserker', 'Cada golpe lo enfurece: ¡mejor uno fuerte que muchos flojos!'), blocks: t.blocks, enemies: [eliteFoe('elite_berserker', 1600, t.top)] };
}

ELITE_LAB.elite_summoner = { ...base('summoner', 'Invocador', 'Trae esbirros cada 2 turnos. ¡Véncelo y se irán con él!'), enemies: [eliteFoe('elite_summoner', 1650, G), foe('basic', 2000, G)] };

{
  const t = table('wood', 2000, 150, 120);
  ELITE_LAB.elite_sentinel = { ...base('sentinel', 'Centinela', 'Dispara a tu pájaro en vuelo. ¡Con 2 aciertos seguidos le devuelves la bala!'), blocks: t.blocks, enemies: [eliteFoe('elite_sentinel', 1600, G), foe('basic', 2000, t.top)] };
}

{
  // torre de madera de dos pisos con un gremlin dentro; la baba, arriba
  const blocks = [post('wood', 1640, G, 110), post('wood', 1780, G, 110), beam('wood', 1710, G - 110, 190), post('wood', 1655, G - 110 - T, 90), post('wood', 1765, G - 110 - T, 90), beam('wood', 1710, G - 110 - T - 90, 170)];
  ELITE_LAB.elite_parasite = { ...base('parasite', 'Parasitario', 'Los bloques verdes están reforzados. ¡Despega primero a la baba!'), blocks, enemies: [foe('basic', 1710, G), foe('basic', 1710, G - 110 - T), eliteFoe('elite_parasite', 1710, G - 110 - T - 90 - T)] };
}

ELITE_LAB.elite_mirror = { ...base('mirror', 'Espejo', 'Copia la habilidad del enemigo que refleja. ¡Vence primero al original!'), enemies: [eliteFoe('elite_mirror', 1500, G), eliteFoe('elite_regen', 1760, G)] };

ELITE_LAB.elite_reinforced = { ...base('reinforced', 'Reforzado', 'Su cúpula protege a los de dentro (a él no). ¡Tiene 3 cargas!'), enemies: [foe('basic', 1500, G), eliteFoe('elite_reinforced', 1640, G), foe('bucket', 1780, G), foe('basic', 2100, G)] };

{
  const t = table('wood', 1950, 150, 110);
  ELITE_LAB.elite_hunter = { ...base('hunter', 'Cazador aéreo', 'Persigue a tu pájaro y luego descansa un turno. ¡Ese es tu momento!'), blocks: t.blocks, enemies: [{ type: 'elite_hunter', x: 1500, y: 500 }, foe('basic', 1950, t.top)] };
}

ELITE_LAB.elite_regen = { ...base('regen', 'Regenerador', 'Si pasa un turno sin golpes, se cura. ¡No lo dejes descansar!'), enemies: [eliteFoe('elite_regen', 1600, G)] };

ELITE_LAB.elite_bomb = {
  ...base('bomb', 'Explosivo gigante', 'Al caer explota… ¡y daña a sus amigos!'),
  blocks: [box('wood', 1480, G), box('wood', 1930, G)],
  enemies: [foe('basic', 1560, G), eliteFoe('elite_bomb', 1700, G), foe('helmet', 1840, G), foe('basic', 2200, G)],
};

{
  // un techo de piedra para tirárselo encima y una caja de dinamita al lado
  const blocks = [post('wood', 1500, G, 150), post('wood', 1700, G, 150), beam('stone', 1600, G - 150, 240, 30), box('tnt', 1790, G)];
  ELITE_LAB.elite_shifter = { ...base('shifter', 'Cambiaformas', 'Su escudo enseña lo que resiste: ¡atácalo con otra cosa!'), blocks, enemies: [eliteFoe('elite_shifter', 1600, G)] };
}

// ── Variantes: el mismo enemigo en sus cuatro versiones ─────────────────────────────────────────────────────
ELITE_LAB.variants = {
  ...base('variants', 'Las cuatro variantes', 'Normal, Élite, Legendaria y Ascendida.'),
  enemies: [foe('helmet', 1300, G), foe('helmet', 1550, G, { variant: 'elite' }), foe('helmet', 1800, G, { variant: 'legendary' }), foe('helmet', 2050, G, { variant: 'ascended' })],
};

// ── Esbirros sueltos y modificadores en enemigos corrientes (ejemplo para diseñadores) ──────────────────────
ELITE_LAB.mods = {
  ...base('mods', 'Modificadores sueltos', 'Cualquier enemigo puede llevar un modificador de élite.'),
  enemies: [foe('basic', 1300, G, { mods: ['regen'] }), foe('helmet', 1500, G, { variant: 'elite', mods: ['berserker'] }), foe('bucket', 1700, G, { variant: 'legendary', mods: [{ id: 'giantBomb', radius: 220 }] }), eliteMinion('spiderling', 1900, G), eliteMinion('skeleton', 2000, G)],
};

// ── Montajes de eliteSetup (lo que usan los generadores de la Torre y la Supervivencia) ──────────────────────
{
  const parts = [eliteSetup('elite_mirror', 1350, G), eliteSetup('elite_parasite', 1700, G), eliteSetup('elite_hunter', 1950, G), eliteSetup('elite_bomb', 2150, G)];
  ELITE_LAB.setups = { ...base('setups', 'Montajes de élite', 'Montajes listos para niveles generados.'), blocks: parts.flatMap((p) => p.blocks), enemies: parts.flatMap((p) => p.enemies) };
}

export const ELITE_LAB_IDS = ['all', ...ELITE_IDS, 'variants', 'mods', 'setups'];

export default ELITE_LAB;
