// LA ADUANA: lo que en MultiGalaxia no escribe nadie más que el servidor, aunque las reglas del juego de origen lo dejen (docs/ROYALE-EN-LINEA.md §7).
import { esNodo } from '../../../shared/royale/arbol.js';

/** Las cuentas, las clases y quién modera las lleva la web. */
const CERRADAS = new Set(['accounts', 'nicks', 'accountPins', 'sessions', 'saves', 'students', 'mods', 'serverCfg', 'classes']);
/** Donde va el nombre de una persona. En los mensajes, los pedidos y las guerras de un clan la clave es `n`, que en otros sitios es un número. */
const DE_NOMBRE = new Set(['nick', 'byNick', 'n']);

/** Los textos que dicen ser el nombre de alguien. */
function* nombresEn(valor, clave) {
  if (typeof valor === 'string') { if (DE_NOMBRE.has(clave)) yield valor; return; }
  if (esNodo(valor)) for (const hija in valor) yield* nombresEn(valor[hija], hija);
}

/** @param {{ apodos(): Map<string, string> }} aula  @returns gancho para el almacén */
export const creaAduana = (aula) => ({
  antes(auth, sets) {
    for (const [camino, valor] of sets) {
      if (!camino.length || CERRADAS.has(camino[0])) return `aduana: ${camino[0] ?? 'todo'} es de la web`;
      for (const nombre of nombresEn(valor, camino.at(-1))) if (![...aula.apodos().values()].includes(nombre)) return 'aduana: ese nombre no es de nadie de la clase';
    }
    return null;
  },
});
