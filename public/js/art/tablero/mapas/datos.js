// TriviGalaxia · «El Gran Viaje» · REGISTRO DE DATOS de los mapas: la lista y las casillas, SIN aspecto.
//
// Es la mitad pura del registro (la otra, con los dibujos y la carga perezosa, es ./index.js): ni DOM ni un solo import
// que no sea puro, así que se carga en Node tal cual. Con esto y ../reglas.js un servidor puede llevar una partida
// entera: qué mapas hay, sus casillas, a dónde se llega con el dado y qué pasa al caer. El día del motor se mudan juntos a shared/.
//
// POR LA RED solo hacen falta { mapa, planets, ids de los planetas (en orden) } y, de cada pantalla, si está de pie:
// layout() y spec() son repetibles, así que cada lado reconstruye las mismas casillas, con los mismos números.
//
// Para añadir un mapa: sus archivos (<id>-datos.js, <id>.js y /css/tablero-<id>.css), una línea aquí en ALL y otra en
// LOADERS de ./index.js. El nombre y la descripción se escriben UNA vez, en <id>-datos.js.
import { tripPacks } from '../reglas.js';
import * as estelar from './estelar-datos.js';
import * as solar from './solar-datos.js';
import * as juguete from './juguete-datos.js';

const ALL = [estelar, solar, juguete];
/** El mapa que se usa cuando no se dice cuál. */
export const DEFAULT_MAP = 'estelar';
/** Los mapas del modo, en el orden en que se ofrecen: { id, name, blurb, article } (article: 'el', 'la', 'los' o 'las', para meter el nombre en una frase). */
export const MAPS = Object.freeze(ALL.map((m) => Object.freeze({ id: m.id, name: m.name, blurb: m.blurb, article: m.article })));
/** ¿Existe un mapa con ese id? */
export const isMap = (id) => ALL.some((m) => m.id === id);
/** Los datos de un mapa: { id, name, blurb, article, layout(), spec(), reachable(), legend?, words? }. `ref`: su id, o un layout o spec suyo. */
export function dataOf(ref) {
  const id = typeof ref === 'string' ? ref : ref?.mapa ?? DEFAULT_MAP, m = ALL.find((x) => x.id === id);
  if (!m) throw new Error(`No hay ningún mapa «${id}».`);
  return m;
}
/** Las palabras propias de un mapa: cómo se llama la casilla de su tramo final. */
export const mapWords = (ref) => ({ arm: 'Pasarela', ...dataOf(ref).words });

/**
 * Las casillas de un mapa, sin planetas todavía (pura, sin DOM).
 * @param {{mapa?:string, vertical?:boolean, planets?:3|4|6}} o   mapa: id (por defecto, el estelar)
 *   vertical: la disposición de pie, para pantallas estrechas (mismas casillas y enlaces, otro encaje)
 */
export function boardLayout({ mapa = DEFAULT_MAP, vertical = false, planets = 6 } = {}) {
  return { ...dataOf(mapa).layout({ vertical, planets }), mapa };
}
/**
 * Reparte los planetas de la partida por el mapa (pura, sin DOM; no toca el layout: sirve para muchas partidas).
 * @param {object} layout  boardLayout({ planets: packs.length })
 * @param {Array<{id:string,name:string,colors:string[],style:string}>} packs  3, 4 o 6 planetas del manifiesto
 */
export function boardSpec(layout, packs) {
  return { ...dataOf(layout).spec(layout, tripPacks(packs)), mapa: layout.mapa ?? DEFAULT_MAP };
}
/**
 * Casillas a las que se llega con `steps` pasos exactos sin volver sobre tus pasos, según el mapa de `spec`. Al tramo
 * final solo se entra con todos los emblemas (canEnterArms), y a la Gran Estrella se llega aunque sobren pasos.
 * @returns {Array<{id:number, path:number[]}>}
 */
export function reachable(spec, from, steps, opts) { return dataOf(spec).reachable(spec, from, steps, opts); }
