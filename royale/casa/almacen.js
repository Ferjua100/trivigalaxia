// Lo que el juego cree que es `localStorage`: al juntarlo, todo lo que pide al almacén del navegador llega aquí (tools/royale/juntar.mjs).
// Solo sale su partida, y va a la cuenta. Lo demás (avisos ya vistos, copias) dura lo que la pestaña: en un ordenador del colegio no queda nada de nadie.
import { sobre } from './pedidos.js';
import { puente } from './puente.js';

const PARTIDA = 'mroyale:save_slot_1';
/** Las claves son propiedades propias, como en el de verdad: el juego las recorre con Object.keys. */
export const __almacen = Object.create({
  getItem(k) { return Object.hasOwn(this, k) ? this[k] : null; },
  setItem(k, v) { this[k] = String(v); if (k === PARTIDA) puente.guardar(sobre(this[k])); },
  removeItem(k) { delete this[k]; },
});
if (puente.partida) __almacen[PARTIDA] = puente.partida;
