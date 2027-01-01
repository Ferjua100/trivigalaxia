// Operation Royale en línea · EL ÁRBOL DE DATOS (docs/ROYALE-EN-LINEA.md §3). Lo usan el servidor (server/realtime/royale-lib/) y el juego (royale/casa/juego/firebase.js).
//
// Es la forma de datos del juego de origen: un solo árbol de claves, sin nulos ni ramas vacías. Un nodo NUNCA se cambia: se copia el camino hasta él.
// Así, tener «antes» y «después» de una escritura no cuesta nada, y dos ramas que son el mismo objeto son iguales sin mirarlas.

const LARGO_CLAVE = 768, HONDO = 32;
const CLAVE_MALA = /[.$#[\]/\x00-\x1f\x7f]/;

/** 'rooms/ABC/x' → ['rooms', 'ABC', 'x'] */
export const partes = (ruta) => String(ruta ?? '').split('/').filter(Boolean);
export const esNodo = (valor) => valor !== null && typeof valor === 'object';

/** Lo que hay en ese camino, o null. */
export function en(valor, camino) {
  let aqui = valor;
  for (const clave of camino) {
    if (!esNodo(aqui) || !Object.hasOwn(aqui, clave)) return null;
    aqui = aqui[clave];
  }
  return aqui ?? null;
}

/** ¿Vale ese camino para escribir en él? */
export const caminoValido = (camino) => camino.length <= HONDO && camino.every((clave) => clave.length <= LARGO_CLAVE && !CLAVE_MALA.test(clave));

/** Limpia un valor que llega: sin nulos ni ramas vacías, y { '.sv': 'timestamp' } pasa a ser la hora. Lanza si no es un dato que se pueda guardar. */
export function normal(valor, hora, hondo = 0) {
  if (valor === null || valor === undefined) return null;
  if (typeof valor === 'number') {
    if (!Number.isFinite(valor)) throw new Error('número no válido');
    return valor;
  }
  if (typeof valor === 'string' || typeof valor === 'boolean') return valor;
  if (typeof valor !== 'object') throw new Error('valor no válido');
  if (hondo > HONDO) throw new Error('demasiado hondo');
  if (valor['.sv'] === 'timestamp') return hora;
  const nodo = Object.create(null);
  let vacio = true;
  for (const clave of Object.keys(valor)) {
    if (!clave || clave.length > LARGO_CLAVE || CLAVE_MALA.test(clave)) throw new Error('clave no válida');
    const hijo = normal(valor[clave], hora, hondo + 1);
    if (hijo !== null) { nodo[clave] = hijo; vacio = false; }
  }
  return vacio ? null : nodo;
}

/** El árbol con ese valor puesto en ese camino (null lo quita, y con él las ramas que se queden vacías). No cambia `raiz`. */
export function pon(raiz, camino, valor, desde = 0) {
  if (desde === camino.length) return valor;
  const clave = camino[desde], nodo = Object.assign(Object.create(null), esNodo(raiz) ? raiz : null);
  const hijo = pon(nodo[clave] ?? null, camino, valor, desde + 1);
  if (hijo === null) delete nodo[clave]; else nodo[clave] = hijo;
  for (const _ in nodo) return nodo;
  return null;
}

export function igual(a, b) {
  if (a === b) return true;
  if (!esNodo(a) || !esNodo(b)) return false;
  let faltan = 0;
  for (const clave in a) { faltan++; if (!igual(a[clave], b[clave])) return false; }
  for (const _ in b) faltan--;
  return faltan === 0;
}

// ───────── el orden de las claves y de los valores: el de Firebase, que es el que espera el juego ─────────

const ENTERA = /^(0|-?[1-9]\d{0,9})$/;
/** Primero las que son un entero, por su valor; después las demás, como texto. */
export function ordenClave(a, b) {
  const numA = ENTERA.test(a), numB = ENTERA.test(b);
  if (numA && numB) return a - b;
  if (numA !== numB) return numA ? -1 : 1;
  return a < b ? -1 : a > b ? 1 : 0;
}
export const claves = (valor) => (esNodo(valor) ? Object.keys(valor).sort(ordenClave) : []);

/** nada < false < true < números < textos < nodos */
function rango(valor) {
  if (valor === null || valor === undefined) return 0;
  if (valor === false) return 1;
  if (valor === true) return 2;
  return { number: 3, string: 4 }[typeof valor] ?? 5;
}
export function ordenValor(a, b) {
  const ra = rango(a), rb = rango(b);
  if (ra !== rb) return ra - rb;
  return (ra === 3 || ra === 4) && a !== b ? (a < b ? -1 : 1) : 0;
}

/** Un nodo como objeto corriente. Si sus claves son 0, 1, 2…, como lista. */
export function fuera(valor) {
  if (!esNodo(valor)) return valor ?? null;
  const todas = claves(valor);
  const mayor = todas.every((clave) => /^(0|[1-9]\d*)$/.test(clave)) ? Math.max(...todas.map(Number)) : Infinity;
  const sale = mayor < 2 * todas.length ? [] : {};
  for (const clave of todas) sale[clave] = fuera(valor[clave]);
  return sale;
}

/**
 * Las claves de un nodo que pide una consulta, en orden.
 * @param {{ o?: string, s?: any, e?: any, f?: number, l?: number }} q  o: por qué se ordena ('k' la clave, 'v' el valor, 'c:<hijo>') · s: desde · e: hasta · f: las primeras · l: las últimas
 */
export function consulta(valor, q) {
  const porClave = !q.o || q.o === 'k', compara = porClave ? ordenClave : ordenValor;
  const hijo = partes(q.o?.slice(2));
  const de = porClave ? (clave) => clave : q.o === 'v' ? (clave) => valor[clave] : (clave) => en(valor[clave], hijo);
  let salen = claves(valor).sort((a, b) => compara(de(a), de(b)) || ordenClave(a, b));
  if ('s' in q) salen = salen.filter((clave) => compara(de(clave), q.s) >= 0);
  if ('e' in q) salen = salen.filter((clave) => compara(de(clave), q.e) <= 0);
  if (q.f) salen = salen.slice(0, q.f);
  if (q.l) salen = salen.slice(-q.l);
  return salen;
}
