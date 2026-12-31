// Torres · la entrada del paquete que baja el navegador (docs/TORRES.md §3): public/torres/torres.js sale de aquí con tools/torres/juntar.mjs.
import { CONTRATO, PAQUETE } from '../../shared/torres/contrato.js';
import { crearPreguntas } from '../../shared/torres/pregunta.js';
import { leer } from './datos.js';
import { montarPartida } from './partida.js';

export { CONTRATO };

const leidos = new Map();      // por versión: «Otra vez» no los vuelve a pedir
function pedir(version = '') {
  if (!leidos.has(version)) {
    const p = fetch(`${PAQUETE.datos}?v=${encodeURIComponent(version)}`).then((r) => { if (!r.ok) throw new Error(`los datos no llegan (${r.status})`); return r.json(); }).then(leer);
    leidos.set(version, p); p.catch(() => leidos.delete(version));
  }
  return leidos.get(version);
}

export async function montar(el, opciones) {
  try {
    const datos = await pedir(opciones.version);
    return await montarPartida(el, opciones, datos, opciones.preguntas ?? crearPreguntas({ curso: opciones.curso, semilla: opciones.semilla }));
  } catch (error) { el.replaceChildren(); throw error; }
}
