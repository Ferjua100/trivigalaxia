// TriviGalaxia — LA PARTIDA DE MULTIPLICA BIRDS (docs/BIRDS.md §4): core/partida-guardada.js con lo suyo, y con los resultados sin cobrar al lado (core/birds-cuenta.js).
import { PARTIDA } from '../../../shared/birds/contrato.js';
import * as cuenta from './birds-cuenta.js';
import { partidaGuardada } from './partida-guardada.js';

const partida = partidaGuardada({ clave: 'tg:birds:pendiente', ruta: '/birds/save', maxBytes: PARTIDA.maxBytes });
export const soloDe = (uid) => { partida.soloDe(uid); cuenta.soloDe(uid); };
export const abrir = (uid, avisos) => { cuenta.soloDe(uid); return partida.abrir(uid, avisos); };
/** Antes de cerrar la sesión. */
export async function despedir() {
  await Promise.allSettled([partida.despedir(), Promise.race([cuenta.despedir(), new Promise((r) => { setTimeout(r, 6000); })])]);
  cuenta.soloDe(null);
}
