// Multiplica Birds en la web · QUÉ DIBUJOS PIDE CADA PANTALLA (docs/BIRDS.md §5). Módulo sin Phaser: se prueba en Node.
//
// `antes`: la pantalla los espera. `luego`: se van bajando cuando ya se ve. Si aquí falta alguno no se rompe nada: aparece un momento después (arte.js).
import { ENEMIES } from '../src/data/enemies.js';
import { ENCOUNTERS } from '../src/data/encounters.js';
import { SCENARIOS, WORLD_SCENARIOS, resolveScenery } from '../src/data/scenery.js';
import { LEVELS_BY_WORLD, getChallengeLevel, getLevel, getSecretLevel } from '../src/data/levels/index.js';
import { secretsForLevel } from '../src/data/secrets.js';
import { getWorld } from '../src/data/worlds.js';

/** Lo del menú y lo que sale en todas partes: lo baja el propio juego al arrancar, con su barra. */
export const TODO_AL_ENTRAR = /^(icon|bird|menu)_|^title_art$/;
const ROPA = /^(hat|hat4|acc|acc4|skin4|ex4|fx4)_/, COMBATE = /^(fx|fx4|trap)_|^obj_(ropehook|key)$/, SUELTO = /^(obj|prop|secret|elite|ex4|chest)_/;

/** Todos los textos que hay dentro de un nivel, un escenario o un enemigo. */
function textos(x, dentro = new Set(), hondo = 0) {
  if (typeof x === 'string') { if (x.length < 40) dentro.add(x); }
  else if (x && typeof x === 'object' && hondo < 12) for (const [k, y] of Object.entries(x)) { if (y && !/^\d+$/.test(k)) dentro.add(k); textos(y, dentro, hondo + 1); }
  return dentro;
}

/** Los dibujos que nombra algo: por su clave, por el tipo de enemigo (y a quién llama él) o porque la clave lleva dentro esa palabra (`cannon` → obj_cannon). */
function nombrados(cosa, claves) {
  const vistos = textos(cosa), mira = [...vistos], hay = new Set();
  while (mira.length) {
    const t = mira.pop(), e = Object.hasOwn(ENEMIES, t) && ENEMIES[t];
    if (!e || hay.has(`tipo ${t}`)) continue;
    hay.add(`tipo ${t}`);
    for (const nuevo of textos(e)) if (!vistos.has(nuevo)) { vistos.add(nuevo); mira.push(nuevo); }
  }
  const palabras = new Set([...vistos].flatMap((t) => t.toLowerCase().split(/[^a-z0-9]+/)).filter((p) => p.length > 3));
  const juntos = new Set([...vistos].map((t) => t.toLowerCase().replaceAll('_', '')));      // bossType 'iceQueen' → boss_icequeen
  if (textosDe(cosa, 'bossType').has('king')) juntos.add('armoredking');                     // el único que no se llama como su dibujo (KingBoss.js)
  return claves.filter((c) => vistos.has(c) || juntos.has(c.replace(/^(enemy|boss)_/, '').replaceAll('_', '')) || (SUELTO.test(c) && c.split('_').slice(1).some((p) => palabras.has(p) || (p.length > 5 && [...palabras].some((q) => q.includes(p))))));
}

function textosDe(x, campo, dentro = new Set()) {
  if (x && typeof x === 'object') for (const [k, y] of Object.entries(x)) { if (k === campo) dentro.add(y); textosDe(y, campo, dentro); }
  return dentro;
}
/** El mismo jefe tocado y en su segunda forma: salen con la pelea ya empezada. */
const deJefe = (lista, claves) => claves.filter((c) => lista.some((j) => j.startsWith('boss_') && c !== j && c.replace(/2?(_hurt)?$/, '') === j));

function nivelDe(escena) {
  const d = escena.sys.settings.data ?? {};
  if (d.customLevel) return d.customLevel;
  if (escena.modeLevel) return escena.modeLevel;
  if (escena.mode === 'challenge') return getChallengeLevel(escena.challengeId);
  if (escena.mode === 'secret') return getSecretLevel(escena.secretId);
  return getLevel(escena.worldId, escena.levelIndex) ?? getLevel(1, 0);
}

export function delNivel(nivel, mundo, claves) {
  const w = getWorld(mundo), fondo = nivel?.bg ?? w?.bg;
  return [...new Set([w?.bg, 'bg_world1', ...nombrados([nivel, secretsForLevel(nivel?.id), resolveScenery(nivel ?? {}, fondo), SCENARIOS[nivel?.scenery]], claves), ...claves.filter((c) => COMBATE.test(c))])];
}
export const delMundo = (mundo, claves) => nombrados([LEVELS_BY_WORLD[mundo], WORLD_SCENARIOS[mundo]], claves);

/** El mundo más lejano en el que ya ha ganado un nivel; con el jefe final vencido, el siguiente. */
function ultimoMundo(niveles) {
  const hechos = Object.entries(niveles).filter(([, l]) => l?.done).map(([id]) => id.split('-').map(Number)).filter(([w]) => w <= 8);
  return Math.min(8, hechos.reduce((m, [w, n]) => Math.max(m, n >= (LEVELS_BY_WORLD[w]?.length ?? 99) ? w + 1 : w), 1));
}
const por = (claves, re) => claves.filter((c) => re.test(c));
export function necesita(pantalla, escena, claves, niveles = {}) {
  switch (pantalla) {
    case 'Menu': return { antes: [], luego: por(claves, /^map_/) };
    case 'WorldMap': {
      // se espera lo que se ve al abrir, el mundo al que va la cámara y los de al lado: cada fondo de mundo son 8 MB y decodificarlos todos se nota
      const va = escena.focusWorld ?? ultimoMundo(niveles), cerca = (c) => !c.startsWith('bg_world') || Math.abs(c.slice(8) - va) <= 1, todos = por(claves, /^(map_|bg_world\d)/);
      return { antes: todos.filter(cerca), luego: todos.filter((c) => !cerca(c)) };
    }
    case 'LevelSelect': { const suyo = delMundo(escena.worldId, claves); return { antes: [getWorld(escena.worldId)?.bg, 'boss_king', ...por(suyo, /^boss_/)], luego: suyo }; }
    case 'Game': {
      const encuentros = nombrados(ENCOUNTERS, claves);
      // los jefes de los mundos 11 y 12 cambian de paisaje a media pelea
      const antes = delNivel(nivelDe(escena), escena.worldId, claves);
      return { antes, luego: [...deJefe(antes, claves), ...delMundo(escena.worldId, claves), ...encuentros, ...por(claves, escena.modeLevel ? /^(obj|elite|ex4|enemy)_/ : /^(obj|elite|ex4)_/), ...(escena.worldId > 10 ? por(claves, /^prop_/) : [])] };
    }
    case 'Shop': case 'Wardrobe': return { antes: por(claves, pantalla === 'Shop' ? /^(skin4|chest|fx)_/ : /^skin4_/), luego: por(claves, new RegExp(`${ROPA.source}|^(chest|up)_`)) };
    case 'ChestOpen': return { antes: por(claves, /^(chest|fx|fx4)_/), luego: por(claves, ROPA) };
    case 'Album': case 'Collection': case 'AlbumReveal': return { antes: por(claves, /^(alb|bg_world|skin4)_?/), luego: por(claves, /^(enemy|boss|elite|secret|map|frame|rank|obj|chest)_/).concat(por(claves, ROPA)) };
    case 'Profile': return { antes: por(claves, /^(frame|rank)_/), luego: por(claves, ROPA) };
    case 'EndgameHub': case 'Tower': case 'Survival': case 'LegendaryChallenges': case 'EndgameCinema': return { antes: por(claves, /^(mode|rank|fx4|up)_|^chest_.+_closed$|^bg_world8$/), luego: por(claves, /^(boss|chest|elite)_/) };
    case 'Victory': return { antes: por(claves, /^(fx|fx4|chest)_/), luego: [] };
    case 'Discovery': return { antes: por(claves, /^(secret|map|fx)_/), luego: [] };
    default: return { antes: [], luego: por(claves, /^(chest|frame|rank)_/) };
  }
}
