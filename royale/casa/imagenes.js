// Los dibujos del juego, con mala red (docs/ROYALE.md §5).
//
// El juego pone sus dibujos como cualquier página, con `img.src = …`, y así el navegador espera para siempre a uno que no contesta. Aquí se baja primero y se pone
// cuando ya está en el navegador. Mientras, se ve lo que el propio juego pone debajo (su emoji). Si no hay manera, el dibujo da su error de siempre.
import { PAQUETE } from '../../shared/royale/contrato.js';
import { entera, llegados, trae } from './red.js';

const quiere = new WeakMap(), { get, set } = Object.getOwnPropertyDescriptor(HTMLImageElement.prototype, 'src'), { setAttribute } = Element.prototype;
Object.defineProperty(HTMLImageElement.prototype, 'src', {
  configurable: true, enumerable: true, get,
  set(src) {
    const url = entera(src);
    if (!url.includes(PAQUETE.fijo) || llegados.has(url)) { quiere.delete(this); set.call(this, src); return; }
    quiere.set(this, url);
    const acaba = (hace) => () => { if (quiere.get(this) === url) { quiere.delete(this); hace(); } };      // si no, ya quiere otro
    trae(url, 1, true).then(acaba(() => set.call(this, src)), acaba(() => this.dispatchEvent(new Event('error'))));
  },
});
HTMLImageElement.prototype.setAttribute = function pon(nombre, valor) { if (nombre === 'src') this.src = valor; else setAttribute.call(this, nombre, valor); };

trae('assets/icons/moneda.webp', 1, true).catch(() => {});      // la única que el juego escribe dentro de un texto: que ya esté
