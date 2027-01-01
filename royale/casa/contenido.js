// Los 54 archivos de content/ viajan juntos y comprimidos: /royale/contenido.json, { '<archivo>': su contenido }.
import { PAQUETE } from '../../shared/royale/contrato.js';
import { puente } from './puente.js';

let todo = null;
/** `url`: 'content/cards.json'. Con la forma de lo que sustituye (core/contentLoader.js, fetchJson). */
export async function fetchJson(url) {
  todo ??= fetch(`${PAQUETE.contenido}?v=${puente.version}`).then((r) => { if (!r.ok) throw new Error(`No ha llegado el contenido (${r.status})`); return r.json(); });
  const pieza = (await todo)[url.replace(/^content\//, '')];
  if (!pieza) throw new Error(`No se pudo cargar ${url}`);
  return pieza;
}
