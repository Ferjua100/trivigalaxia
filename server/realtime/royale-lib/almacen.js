// EL ALMACÉN de una clase: su árbol, quién escucha qué, y las reglas delante de cada lectura y cada escritura (docs/ROYALE-EN-LINEA.md §3). No sabe de red ni de SQLite.
import { caminoValido, en, igual, normal, partes, pon } from '../../../shared/royale/arbol.js';

/** Con esto en lugar de una persona, manda el propio servidor: no se le miran las reglas ni los ganchos de «antes». */
export const SERVIDOR = true;

/** Un árbol de oyentes con la misma forma que los datos: cada uno cuelga del camino que mira. */
const rama = () => ({ hijos: new Map(), aqui: new Set() });

/**
 * @param {{ reglas: { puedeLeer: Function, puedeEscribir: Function }, now: () => number }} opciones
 *
 * ganchos: { antes?(auth, sets, antes, ahora), despues?(auth, sets, antes, ahora) }
 *   sets: [[camino, valor]] ya limpios · antes/ahora: el árbol entero sin y con la escritura
 *   antes    solo en lo que escribe una persona, con las reglas ya pasadas. Devuelve un texto para no dejarla.
 *   despues  siempre, ya hecho y avisado. Puede volver a escribir.
 */
export function creaAlmacen({ reglas, now }) {
  const oyentes = rama(), ganchos = [], cuenta = { escrituras: 0, negadas: 0, avisos: 0 };
  let datos = null;

  const puedeLeer = (auth, camino, ahora) => auth === SERVIDOR || almacen.reglas.puedeLeer(auth, datos, camino, ahora);

  // ───────── escuchar ─────────

  /**
   * @param {(cambios: [string, any][]|null, todo?: any) => void} fn  (null, valor) al empezar y cuando cambia entero; ([[ruta desde ahí, valor]]) cuando cambia un trozo
   * @param {() => void} alCortar  ya no puede mirar ahí (ha cambiado algo de lo que dependía)
   * @returns {(() => void)|null} para dejar de escuchar; null si no puede
   */
  function escucha(auth, ruta, fn, alCortar) {
    const camino = partes(ruta);
    if (!puedeLeer(auth, camino, now())) return null;
    const oyente = { auth, camino, fn, alCortar };
    let aqui = oyentes;
    for (const clave of camino) {
      if (!aqui.hijos.has(clave)) aqui.hijos.set(clave, rama());
      aqui = aqui.hijos.get(clave);
    }
    aqui.aqui.add(oyente);
    fn(null, en(datos, camino));
    return () => quita(oyente);
  }

  /** Lo quita, y con él las ramas de oyentes que se queden vacías. */
  function quita(oyente, aqui = oyentes, i = 0) {
    if (i === oyente.camino.length) aqui.aqui.delete(oyente);
    else {
      const clave = oyente.camino[i], hijo = aqui.hijos.get(clave);
      if (hijo && quita(oyente, hijo, i + 1)) aqui.hijos.delete(clave);
    }
    return aqui.aqui.size === 0 && aqui.hijos.size === 0;
  }

  /** A quién le toca: a los que miran por encima de lo cambiado, solo los trozos; a los que miran eso mismo o dentro, todo otra vez. */
  function aQuien(cambiados) {
    const toca = new Map();      // oyente → [caminos desde el suyo], o null si es todo
    const entero = (aqui) => {
      for (const oyente of aqui.aqui) toca.set(oyente, null);
      for (const hijo of aqui.hijos.values()) entero(hijo);
    };
    for (const camino of cambiados) {
      let aqui = oyentes;
      for (let i = 0; aqui && i < camino.length; i++) {
        for (const oyente of aqui.aqui) {
          if (!toca.has(oyente)) toca.set(oyente, []);
          toca.get(oyente)?.push(camino.slice(i));
        }
        aqui = aqui.hijos.get(camino[i]);
      }
      if (aqui) entero(aqui);
    }
    return toca;
  }

  function avisa(cambiados, antes, ahora) {
    for (const [oyente, trozos] of aQuien(cambiados)) {
      const valor = en(datos, oyente.camino);
      if (igual(en(antes, oyente.camino), valor)) continue;
      if (!puedeLeer(oyente.auth, oyente.camino, ahora)) { quita(oyente); oyente.alCortar?.(); continue; }
      cuenta.avisos++;
      if (trozos && valor !== null) oyente.fn(trozos.map((camino) => [camino.join('/'), en(valor, camino)]));
      else oyente.fn(null, valor);
    }
  }

  // ───────── escribir ─────────

  /**
   * Todo o nada.
   * @param {object|true} auth quién, o SERVIDOR
   * @param {[string, any][]} pares [[ruta, valor tal como llega]]
   * @returns {{ error?: 'invalid'|'permission_denied', por?: string }} `por` es para el registro del servidor: al cliente no se le dice
   */
  function escribe(auth, pares) {
    const ahora = now(), antes = datos;
    let sets;
    try {
      sets = pares.map(([ruta, valor]) => {
        const camino = partes(ruta);
        if (!caminoValido(camino)) throw new Error('ruta no válida');
        return [camino, normal(valor, ahora)];
      });
    } catch (error) { return { error: 'invalid', por: error.message }; }
    let despues = antes;
    for (const [camino, valor] of sets) despues = pon(despues, camino, valor);

    if (auth !== SERVIDOR) {
      const por = porQueNo(auth, sets, antes, despues, ahora);
      if (por) { cuenta.negadas++; return { error: 'permission_denied', por }; }
    }
    cuenta.escrituras++;
    datos = despues;
    avisa(sets.map(([camino]) => camino), antes, ahora);
    for (const gancho of ganchos) gancho.despues?.(auth, sets, antes, despues);
    return {};
  }

  function porQueNo(auth, sets, antes, despues, ahora) {
    for (const [camino] of sets) {
      const por = almacen.reglas.puedeEscribir(auth, antes, despues, camino, ahora);
      if (por) return por;
    }
    for (const gancho of ganchos) {
      const por = gancho.antes?.(auth, sets, antes, despues);
      if (por) return por;
    }
    return null;
  }

  /** Solo si sigue valiendo lo que se creía. Si no, `datastale` y lo que hay (`ciego`: no lo puede ver). */
  function compara(auth, ruta, esperado, nuevo) {
    const camino = partes(ruta), hay = en(datos, camino);
    let creia;
    try { creia = normal(esperado, 0); } catch { return { error: 'invalid' }; }
    if (igual(hay, creia)) return escribe(auth, [[ruta, nuevo]]);
    const ciego = !puedeLeer(auth, camino, now());
    return { error: 'datastale', valor: ciego ? null : hay, ciego };
  }

  function lee(auth, ruta) {
    const camino = partes(ruta);
    return puedeLeer(auth, camino, now()) ? { valor: en(datos, camino) } : { error: 'permission_denied' };
  }

  const almacen = {
    reglas, ganchos, cuenta, now, escucha, escribe, compara, lee,
    /** El árbol entero. Solo para mirar; se cambia con escribe(). */
    get datos() { return datos; },
    /** Al cargarlo de la base, antes de que nadie escuche. */
    carga(arbol) { datos = arbol; },
    oyentes() {
      const suma = (aqui) => aqui.aqui.size + [...aqui.hijos.values()].reduce((n, hijo) => n + suma(hijo), 0);
      return suma(oyentes);
    },
  };
  return almacen;
}
