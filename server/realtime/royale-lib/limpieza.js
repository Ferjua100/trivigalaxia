// LIMPIEZA (docs/ROYALE-EN-LINEA.md §9): lo que se queda sin dueño, y lo de una persona cuando se va de la clase o borra su cuenta. Funciones sin estado sobre un árbol.
import { en, esNodo, fuera } from '../../../shared/royale/arbol.js';
import { userIdDe } from '../../../shared/royale/linea.js';
import { MOMENTO } from './guarda.js';

const SALAS = { rooms: 'roomIndex', duoRooms: 'duoRoomIndex' }, INDICES = new Set(Object.values(SALAS));
const VIDA = { acabadaMs: 10 * 60_000, salaMs: 60 * 60_000 };
const DE_ALGUIEN = ['uid', 'u', 'from'];

/** Los caminos que cuelgan de una persona: los que tienen su clave, y las entradas que dicen ser suyas ({ uid: … }). No entra en lo que ya ha encontrado. */
function* deUna(nodo, esSuya, camino = []) {
  if (!esNodo(nodo)) return;
  for (const clave in nodo) {
    const valor = nodo[clave], aqui = [...camino, clave];
    if (esSuya(clave) || (esNodo(valor) && DE_ALGUIEN.some((campo) => typeof valor[campo] === 'string' && esSuya(valor[campo])))) yield aqui;
    else yield* deUna(valor, esSuya, aqui);
  }
}

/** Lo que queda en colas, retos y presencia de quien ya no está. → lo que hay que escribir */
export function deAusentes(datos, { codigo, seHaIdo }) {
  const quita = [];
  for (const clave of MOMENTO) {
    if (clave in SALAS || INDICES.has(clave)) continue;
    for (const camino of deUna(en(datos, [clave, codigo]), (x) => userIdDe(x) !== null && seHaIdo(x))) quita.push([[clave, codigo, ...camino].join('/'), null]);
  }
  return quita;
}

/** Las salas acabadas hace un rato, y las que nadie ha tocado en una hora. */
export function deSalas(datos, { codigo, now, enJuego }) {
  const quita = [];
  for (const [salas, indice] of Object.entries(SALAS)) {
    for (const [id, sala] of Object.entries(en(datos, [salas, codigo]) ?? {})) {
      const edad = now - (sala.createdAt ?? 0), ruta = `${salas}/${codigo}/${id}`;
      if (enJuego(ruta) || edad < (sala.meta?.status === 'playing' ? VIDA.salaMs : VIDA.acabadaMs)) continue;
      quita.push([ruta, null], [`${indice}/${codigo}/${id}`, null]);
    }
  }
  return quita;
}

/** Todo lo de una persona en su clase, menos las salas: esas se borran solas en unos minutos, y no se guardan. */
export function dePersona(datos, uid) {
  const quita = [];
  for (const clave in datos) if (!(clave in SALAS)) for (const camino of deUna(datos[clave], (x) => x === uid)) quita.push([[clave, ...camino].join('/'), null]);
  return quita;
}
/** Lo mismo, para su descarga de datos. Lo del momento no: se va solo. */
export function datosDePersona(datos, uid) {
  const suyo = {};
  for (const [ruta] of dePersona(datos, uid)) if (!MOMENTO.has(ruta.split('/')[0]) && !ruta.startsWith('mods/')) suyo[ruta] = fuera(en(datos, ruta.split('/')));
  return suyo;
}
