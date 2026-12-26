// TriviGalaxia · Arte — CRUCIGRAMAS: pedir los dibujos antes de que hagan falta (docs/CRUCIGRAMAS.md, «Movimiento y rendimiento»).
// Los dibujos de cada mapa se bajan al usarlos. Si se piden al pintar, son lo último de una fila de esperas; pedidos al saber qué mapa se abre, van a la
// vez que los datos. Aquí solo se piden: los ponen mapas.js y gigantes.js, que los encuentran ya, o en camino. Los fallos se callan: ellos lo repiten.
//
//   askMap('magia')      el dibujo del mapa y, si es ilustrado, su fondo
//   askGiant('magia')    su gigante y, si es ilustrado, la imagen

/** Los mapas que son una ilustración: su fondo (<mapa>.webp), su estampa (s-<mapa>.webp) y su gigante (g-<mapa>.webp). */
export const ILLUSTRATED = Object.freeze(['castillo', 'pasteleria', 'nieve', 'oeste', 'tren', 'aeropuerto', 'magia', 'granja']);

/** Qué tamaño del fondo se baja: en el móvil el mapa mide a lo ancho casi el doble que la pantalla de alto. */
export function sceneSizes(img, map) { img.sizes = 'max(100vw, 150vh)'; img.srcset = `/img/crucigramas/${map}-1600.webp 1600w, /img/crucigramas/${map}.webp 2400w`; }

const enCamino = new Map();      // mientras baja se guarda, para que el navegador no la suelte
function askImage(src, prepara) {
  if (typeof Image === 'undefined' || enCamino.has(src)) return;
  const img = new Image(), fin = () => enCamino.delete(src);
  enCamino.set(src, img); img.addEventListener('load', fin, { once: true }); img.addEventListener('error', fin, { once: true });
  img.decoding = 'async'; prepara?.(img); img.src = src;
}
export function askMap(map) {
  import(`./mapas/${map}.js`).catch(() => {});
  if (ILLUSTRATED.includes(map)) askImage(`/img/crucigramas/${map}-1600.webp`, (img) => sceneSizes(img, map));
}
export function askGiant(map) {
  import(`./gigantes/${map}.js`).catch(() => {});
  if (ILLUSTRATED.includes(map)) askImage(`/img/crucigramas/g-${map}.webp`);
}
