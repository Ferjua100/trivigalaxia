// Los dibujos: se piden según hacen falta (primero lo que se ve), se guardan ya reducidos al tamaño de pantalla y, si alguno falla, lo pinta respaldo.js.
import { TAM } from './datos.js';
import { respaldo } from './respaldo.js';
const BASE = new URL('./img/', import.meta.url).href, A_LA_VEZ = 6;
/** Dónde está un dibujo. Una página sin servidor puede llevarlos dentro, en PLANETA_IMG. */
export const ruta = (clave) => globalThis.PLANETA_IMG?.[clave] ?? BASE + clave + '.webp';
/** Del nombre del catálogo («d-dado:azul», «m-zorro», «casa-seta») al del dibujo («d/dado--azul»…). Sin prefijo es una decoración. */
export const clavePieza = (p, tipo = 'd') => { const [, t = tipo, n] = /^(?:(d|m|casa|s|i)[-/])?(.+)$/.exec(p); return `${t}/${n.replace(':', '--')}`; };
const fichas = new Map(), oyentes = new Set(), cola = []; let enCurso = 0, sinRed = false;
/** Solo para pruebas: como si no llegara ninguna imagen. */
export const apagarImagenes = (si = true) => { sinRed = si; };
export const alLlegar = (f) => { oyentes.add(f); return () => oyentes.delete(f); };
let han = 0; const avisa = (clave, arreglado) => { han++; for (const f of oyentes) f(clave, arreglado); };
/** Cuántos dibujos han llegado hasta ahora. */
export const llegados = () => han;
function sigue() {
  while (enCurso < A_LA_VEZ && cola.length) {
    cola.sort((a, b) => b.prisa - a.prisa); const f = cola.shift(), i = new Image(); enCurso++; f.estado = 'pide'; i.decoding = 'async';
    i.src = ruta(f.sinPintar ? sinColor(f.clave) : f.clave);
    const fin = (bien) => {
      enCurso--; if (!bien && !f.sinPintar && f.clave.includes('--')) { f.sinPintar = true; cola.push(f); sigue(); return; }   // si no está ese color, la de siempre
      const otra = f.antes === 'mal'; f.antes = f.estado = bien ? 'bien' : 'mal'; if (bien && otra) soltar(f.clave);
      if (bien || !otra) { f.desde = performance.now(); f.img = bien ? i : respaldo(f.clave); avisa(f.clave, bien && otra); }
      if (!bien && (f.veces = (f.veces ?? 0) + 1) < 4) setTimeout(() => { f.estado = 'cola'; f.prisa = 0; cola.push(f); sigue(); }, 2500 * f.veces);   // red floja: mientras, el de repuesto
      sigue();
    };
    const entera = () => i.complete && i.naturalWidth > 0;                                     // Safari a veces rechaza decode() de un dibujo que sí ha llegado
    (i.decode ? i.decode() : new Promise((si, no) => { i.onload = si; i.onerror = no; })).then(() => fin(true), () => fin(entera()));
  }
}
/** Pide un dibujo. Devuelve su ficha: `img` es null hasta que llega. */
export function ficha(clave, prisa = 1) {
  let f = fichas.get(clave);
  if (!f) {
    fichas.set(clave, f = { clave, estado: 'cola', img: null, desde: 0, prisa });
    if (sinRed) { f.estado = 'mal'; f.img = respaldo(clave); } else { cola.push(f); queueMicrotask(sigue); }
  }
  else if (f.estado === 'cola' && prisa > f.prisa) f.prisa = prisa;
  return f;
}
export const lista = (clave) => fichas.get(clave)?.img ?? null;
export const pendientes = () => cola.length + enCurso;
/** Los que no han llegado y se ven con el dibujo de repuesto. */
export const esRepuesto = (clave) => fichas.get(clave)?.antes === 'mal';
export const fallados = () => [...fichas.values()].filter((f) => f.antes === 'mal').map((f) => f.clave);
/** Medidas del dibujo original (la unidad de luces, humos y demás). */
export const mide = (clave) => { const [k, n] = sinColor(clave).split('/'); return TAM[k]?.[n] ?? [360, 360]; };
/** «d/dado--azul» → «d/dado». Pintada de otro color, una pieza mide lo mismo y tiene las luces en el mismo sitio. */
export const sinColor = (clave) => clave.replace(/--[a-z]+/, '');

export const lienzo = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
/** El navegador apunta lo que se dibuja y lo pinta todo junto después, de golpe. Usar un punto del lienzo le obliga a pintarlo ya: así el trabajo se reparte de verdad. */
export const pintaYa = (c) => { (pintaYa.x ??= lienzo(1, 1).getContext('2d')).drawImage(c, 0, 0, 1, 1, 0, 0, 1, 1); return c; };
/** Reduce a la mitad las veces que haga falta y luego al tamaño justo: sin dientes de sierra. */
function reducir(img, w, h) {
  let a = img, aw = img.naturalWidth || img.width, ah = img.naturalHeight || img.height;
  while (aw > w * 2.05) {
    const c = lienzo(aw / 2, ah / 2), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(a, 0, 0, c.width, c.height); a = c;
    aw = c.width; ah = c.height;
  }
  const c = lienzo(w, h), x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(a, 0, 0, w, h); return pintaYa(c);
}
// Almacén de lo ya preparado (dibujos reducidos, suelos curvados, luces). Tiene un tope de memoria: se suelta lo que lleva más tiempo sin salir en pantalla,
// pero nunca algo que se haya usado en este fotograma o en el anterior.
const almacen = new Map(); let bytes = 0, foto = 0, TOPE_BYTES = 16e6;
export const otraFoto = () => { foto++; };
export const topeDeMemoria = (b) => { TOPE_BYTES = b; };
export function guardar(id, hacer) {
  let s = almacen.get(id); if (s) { s.foto = foto; almacen.delete(id); almacen.set(id, s); return s; }
  s = hacer(); if (!s) return null; s.foto = foto; almacen.set(id, s); bytes += s.width * s.height * 4;
  if (bytes > TOPE_BYTES) for (const [i, c] of almacen) {
    if (bytes <= TOPE_BYTES * .85) break; if (c.foto >= foto - 1) continue; almacen.delete(i); bytes -= c.width * c.height * 4; c.width = 0;
  }
  return s;
}
// Preparar un dibujo cuesta, y prepararlos todos a la vez se nota como un tirón. Cada fotograma tiene unos ms para eso; lo que no quepa sale en el siguiente.
let limite = Infinity, falta = false, primero = true;
export const reparte = (ms) => { limite = performance.now() + ms; falta = false; primero = true; };
export const faltaAlgo = () => falta;
/** ¿Queda tiempo para preparar una cosa más? Una por fotograma sale siempre, para que nada se quede sin llegar. */
export const gasta = () => { if (!primero && performance.now() >= limite) { falta = true; return false; } primero = false; return true; };
/** El dibujo ya reducido, listo para pegar 1:1; `ancho` en px de lienzo. null si aún no ha llegado o si no toca prepararlo en este fotograma. */
export function sprite(clave, ancho, prisa = 1) {
  const f = ficha(clave, prisa); if (!f.img) return null; ancho = Math.max(4, Math.round(ancho)); const id = clave + '|' + ancho;
  if (!almacen.has(id) && !gasta()) return null;
  return guardar(id, () => { const [w, h] = mide(clave.replace(/-m$/, '')); return reducir(f.img, ancho, Math.max(2, Math.round(ancho * h / w))); });
}
/** Suelta todo lo que se guardó hecho con ese dibujo. */
function soltar(clave) { for (const [i, c] of almacen) if (i.includes(clave)) { almacen.delete(i); bytes -= c.width * c.height * 4; } }
export const olvidar = () => { almacen.clear(); bytes = 0; };
// Los dibujos son de todos los planetas que haya en la página. Cuando se va el último, se sueltan: si hace falta, vuelven de la caché del navegador.
let planetas = 0; export const usar = () => { planetas++; };
export const dejar = () => { if (--planetas > 0) return; planetas = 0; cola.length = 0; fichas.clear(); };
export const memoria = () => ({ sprites: almacen.size, bytes });
