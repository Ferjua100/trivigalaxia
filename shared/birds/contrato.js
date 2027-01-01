// Multiplica Birds · LO QUE COMPARTEN TODAS SUS PARTES (docs/BIRDS.md): el nombre, dónde está cada cosa y los topes. Sin un solo import.

/** El nombre que se ve, y el ÚNICO sitio de la web donde está escrito. */
export const BIRDS_NAME = 'Multiplica Birds';
/** Identificador interno: su interruptor (CONTROL.switchableModes), su aviso en GET /api/me y `game` en las rutas. */
export const BIRDS = 'birds';
/** Sube cuando cambia lo que la página de la web le da al juego (public/js/views/birds.js ↔ birds/casa/puente.js). */
export const CONTRATO = 1;
/** Las imágenes y las letras no cambian dentro de su carpeta: si cambia alguna, carpeta nueva (v2) y aquí su nombre. */
export const FIJO = '/birds/v1/';
export const PAQUETE = Object.freeze({ motor: '/birds/phaser.js', programa: '/birds/birds.js', estilos: '/birds/birds.css', arte: `${FIJO}arte/`, letras: `${FIJO}letras/` });

/** La partida guardada (docs/BIRDS.md §4). */
export const PARTIDA = Object.freeze({
  version: 4,                  // SAVE_VERSION del juego: una prueba comprueba que es la misma
  maxBytes: 1_500_000,         // en claro. Con las 5.000 respuestas que recuerda el juego y todo conseguido no llega a 700 KB
  maxZip: 400_000,             // comprimida, que es como viaja
  profundidad: 10, nodos: 80_000, clave: 120, texto: 2_000,
});
/** Las secciones que tiene que llevar, con su tipo. Lo que haya de más se guarda igual: el juego conserva lo que no conoce. Menos lo de SIN_ECONOMIA, que no se guarda. */
export const SECCIONES = Object.freeze({
  progress: 'objeto', birds: 'objeto', achievements: 'objeto', cosmetics: 'objeto', collection: 'objeto', challenges: 'objeto', secretLevels: 'objeto',
  exploration: 'objeto', endgame: 'objeto', album: 'objeto', math: 'objeto', stats: 'objeto', settings: 'objeto',
});
/**
 * Lo que la partida NO guarda: dinero, nivel, tienda, cofres, misiones, lo que se tiene y lo ya cobrado son de la cuenta (docs/BIRDS.md §6), y escrito aquí se podría
 * falsear. Cada una, el camino hasta ella. Se quedan lo puesto a cada pájaro (`cosmetics.equipped`) y las cuentas de lo jugado (`achievements.counters`).
 */
export const SIN_ECONOMIA = Object.freeze([
  'player', 'chests', 'shop', 'missions', 'inventory', 'achievements.unlocked', 'cosmetics.owned', 'skins.owned', 'worldRewards.claimed', 'collection.rewardsClaimed', 'album.claimed',
  'profile.xp', 'profile.level', 'profile.titles', 'profile.frames', 'profile.title', 'profile.frame', 'profile.avatar', 'endgame.collection', 'endgame.rank.claimed', 'endgame.tower.rewards', 'endgame.survival.rewards',
]);

const esObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const NUNCA = new Set(['__proto__', 'constructor', 'prototype']);
/** Qué le pasa a esa partida, o null si vale. Se mira la forma, no si las monedas están bien ganadas: fuera del juego no valen para nada. */
export function problema(save) {
  if (!esObjeto(save)) return 'no es un objeto';
  if (!Number.isInteger(save.version) || save.version < 1) return 'sin versión';
  if (save.version > PARTIDA.version) return 'versión desconocida';
  for (const s of Object.keys(SECCIONES)) if (!esObjeto(save[s])) return `falta ${s}`;
  let nodos = 0;
  const pila = [[save, 0]];
  while (pila.length) {
    const [x, hondo] = pila.pop();
    if (++nodos > PARTIDA.nodos) return 'demasiadas cosas';
    if (typeof x === 'string') { if (x.length > PARTIDA.texto) return 'un texto demasiado largo'; continue; }
    if (typeof x === 'number') { if (!Number.isFinite(x)) return 'un número imposible'; continue; }
    if (x === null || typeof x === 'boolean') continue;
    if (typeof x !== 'object') return 'algo que no se puede guardar';
    if (hondo >= PARTIDA.profundidad) return 'demasiado hondo';
    if (Array.isArray(x)) { for (const y of x) pila.push([y, hondo + 1]); continue; }
    for (const k of Object.keys(x)) { if (k.length > PARTIDA.clave || NUNCA.has(k)) return 'un nombre que no vale'; pila.push([x[k], hondo + 1]); }
  }
  return null;
}

/** La misma partida sin eso. No cambia la que recibe. */
export function sinEconomia(save) {
  const quita = (x, [primero, ...resto]) => {
    if (!esObjeto(x) || !Object.hasOwn(x, primero)) return x;
    const { [primero]: fuera, ...queda } = x;
    return resto.length ? { ...x, [primero]: quita(fuera, resto) } : queda;
  };
  return SIN_ECONOMIA.reduce((s, camino) => quita(s, camino.split('.')), save);
}

/** Topes de peso que comprueban las pruebas. KB de 1024. `br`: comprimido, que es como viaja. */
export const TOPES = Object.freeze({ motorBrKB: 300, programaBrKB: 1100, estilosBrKB: 4, arteMB: 30, menuKB: 1900, nivelKB: 2200 });
