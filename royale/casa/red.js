// Con mala red (docs/ROYALE.md §5): lo que baja el juego pasa por el mismo sitio que en Multiplica Birds (shared/birds/bajar.js). Lo que no contesta se corta y se repite; lo que va despacio, no.
import { bajador, entero, porConexion } from '../../shared/birds/bajar.js';
import { puente } from './puente.js';

export const baja = bajador({ alAvanzar: () => puente.avanza(), aLaVez: porConexion });

const pedidos = new Map();      // dirección → { promesa, prisa, mira: lo espera una imagen, para }
/** Los que ya están en el navegador. */
export const llegados = new Set();
export const entera = (src) => new URL(src, document.baseURI).href;
/** Trae un dibujo al navegador. `prisa`: 0, por adelantar; 1, se está viendo; 2, lo espera un combate. Se cumple cuando está; falla si no hay manera, y la próxima vez se vuelve a pedir. */
export function trae(src, prisa = 1, mira = false) {
  const url = entera(src);
  if (llegados.has(url)) return Promise.resolve();
  let p = pedidos.get(url);
  if (!p) {
    p = { prisa, mira, para: new AbortController() }; pedidos.set(url, p);
    p.promesa = baja(url, { lee: entero, prisa: () => p.prisa, signal: p.para.signal }).then(() => { llegados.add(url); }).finally(() => { if (pedidos.get(url) === p) pedidos.delete(url); });
  }
  p.prisa = Math.max(p.prisa, prisa); p.mira ||= mira;
  return p.promesa;
}
/** Otra pantalla: lo de la anterior ya no corre prisa, y lo que solo se estaba adelantando se deja. `menos`: lo que hace falta en la nueva. */
export function otraPantalla(menos = []) {
  const siguen = new Set(menos.map(entera));
  for (const [url, p] of pedidos) if (!siguen.has(url)) { if (p.mira) p.prisa = 0; else { pedidos.delete(url); p.para.abort(); } }
}

if (puente.pruebas) window.__red = { pedidos, llegados };
