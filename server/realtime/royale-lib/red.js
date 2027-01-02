// LA RED: lo que llega por el canal del juego (`/ws?canal=royale`, gateway.channel) hasta el almacén de la clase, y lo que el almacén avisa hasta cada uno (docs/ROYALE-EN-LINEA.md §4).
//
//   → { t: 'ry_hola', clase? }         quién soy lo dice la cookie; `clase`, en cuál entro si tengo varias
//   ← { t: 'ry_hola', uid, now, … }    o { t: 'ry_no', motivo, clases? }
//   → { t: 'ry', m: [orden…] }         ['l', id, ruta] escuchar · ['x', id] dejar de escuchar · ['g', id, ruta, consulta?] leer · ['s', id, ruta, valor] poner
//                                      ['u', id, ruta, { trozo: valor }] poner varios · ['t', id, ruta, creía, valor] poner si no ha cambiado
//                                      ['o', id, ruta, 's', valor] para cuando me vaya · ['o', id, ruta, 'c'] olvidar eso
//   → { t: 'ry_t', i, n, s }           un `m` que no cabe en un mensaje, a trozos
//   ← { t: 'ry', m: [respuesta…] }     ['r', id, error|null, valor?] · ['v', id, todo] · ['d', id, [[ruta, valor]…]] lo que ha cambiado · ['e', id, motivo] no se puede escuchar
import { consulta, en, partes } from '../../../shared/royale/arbol.js';
import { MAX_TROZOS, POR_MENSAJE } from '../../../shared/royale/linea.js';

/** Lo que puede pedir una sola conexión. Una batalla son unas 10 órdenes por segundo; al entrar en una pantalla, unas decenas de golpe. */
const TOPES = { oyentes: 200, despedidas: 50, ruta: 800, porMensaje: POR_MENSAJE, deUnaVez: 100, ordenes: 1500, ventanaMs: 5000 };

/**
 * @param {object} canal el de gateway.channel()
 * @param {object} casa
 * @param {(conn, mensaje) => { motivo: string } | { almacen, auth, saludo: object, adios?: [string, any][], espera?(ruta): Promise|null }} casa.entra
 *   `adios`: lo que ya tenía dicho para cuando se fuera · `espera`: si antes de escribir ahí hay que esperar a algo
 * @param {(conn, adios: [string, any][]) => void} casa.sale
 */
export function ponRed(canal, { entra, sale }, { trozos = MAX_TROZOS } = {}) {
  const PERSONA = Symbol('royale');
  let parada = false;
  const nueva = (conn, dentro) => ({ ...dentro, conn, oye: new Map(), adios: new Map(dentro.adios ?? []), trozos: null, salida: [], ventana: 0, ordenes: 0 });

  // ───────── contestar: lo que sale a la vez va en un solo mensaje ─────────

  function manda(persona, respuesta) {
    if (persona.salida.push(respuesta) > 1) return;
    queueMicrotask(() => {
      const m = persona.salida;
      persona.salida = [];
      persona.conn.send({ t: 'ry', m });
    });
  }
  const contesta = (persona, id, error = null, valor = undefined) => manda(persona, valor === undefined ? ['r', id, error] : ['r', id, error, valor]);

  // ───────── las órdenes ─────────

  function escucha(persona, id, ruta) {
    if (persona.oye.has(id) || persona.oye.size >= TOPES.oyentes) return manda(persona, ['e', id, 'too_many']);
    const deja = persona.almacen.escucha(persona.auth, ruta,
      (cambios, todo) => manda(persona, cambios ? ['d', id, cambios] : ['v', id, todo ?? null]),
      () => { persona.oye.delete(id); manda(persona, ['e', id, 'permission_denied']); });
    if (!deja) return manda(persona, ['e', id, 'permission_denied']);
    return persona.oye.set(id, deja);
  }

  function lee(persona, id, ruta, pide) {
    const { error, valor } = persona.almacen.lee(persona.auth, ruta);
    if (error) return contesta(persona, id, error);
    if (!pide || valor === null || typeof valor !== 'object') return contesta(persona, id, null, valor);
    return contesta(persona, id, null, Object.fromEntries(consulta(valor, pide).map((clave) => [clave, valor[clave]])));
  }

  function despedida(persona, id, ruta, que, valor) {
    if (que === 'c') {
      for (const otra of persona.adios.keys()) if (otra === ruta || otra.startsWith(`${ruta}/`)) persona.adios.delete(otra);
    } else if (persona.adios.size < TOPES.despedidas) persona.adios.set(ruta, valor ?? null);
    contesta(persona, id);
  }

  const ESCRIBEN = {
    s: (persona, ruta, valor) => persona.almacen.escribe(persona.auth, [[ruta, valor]]),
    u: (persona, ruta, valores) => persona.almacen.escribe(persona.auth, Object.entries(valores ?? {}).map(([trozo, valor]) => [`${ruta}/${trozo}`, valor])),
    t: (persona, ruta, creia, valor) => persona.almacen.compara(persona.auth, ruta, creia, valor),
  };
  function escribe(persona, orden) {
    const [clase, id, ruta, ...resto] = orden;
    const hace = () => {
      const { error, valor, ciego } = ESCRIBEN[clase](persona, ruta, ...resto);
      if (error === 'datastale') return contesta(persona, id, error, { v: valor, ciego });
      return contesta(persona, id, error, !error && clase === 't' ? en(persona.almacen.datos, partes(ruta)) : undefined);
    };
    const espera = persona.espera?.(ruta);
    if (espera) espera.then(() => { if (persona.conn.data[PERSONA] === persona) hace(); }); else hace();
  }

  function atiende(persona, orden) {
    if (!Array.isArray(orden)) return undefined;
    const [clase, id, ruta, ...resto] = orden;
    if (clase === 'x') { persona.oye.get(id)?.(); return persona.oye.delete(id); }
    if (typeof ruta !== 'string' || ruta.length > TOPES.ruta) return contesta(persona, id, 'invalid');
    if (clase === 'l') return escucha(persona, id, ruta);
    if (clase === 'g') return lee(persona, id, ruta, resto[0]);
    if (clase === 'o') return despedida(persona, id, ruta, ...resto);
    return Object.hasOwn(ESCRIBEN, clase) && cuesta(orden) <= TOPES.deUnaVez ? escribe(persona, orden) : contesta(persona, id, 'invalid');
  }

  /** Lo que cuesta una orden: poner varios sitios de una vez cuenta por cada uno. */
  const cuesta = (orden) => (Array.isArray(orden) && orden[0] === 'u' && orden[3] && typeof orden[3] === 'object' ? Math.max(1, Object.keys(orden[3]).length) : 1);
  /** Además del límite de mensajes del canal, uno de órdenes: en un mensaje caben muchas. */
  function demasiadas(persona, cuantas) {
    const ahora = performance.now();
    if (ahora - persona.ventana > TOPES.ventanaMs) { persona.ventana = ahora; persona.ordenes = 0; }
    persona.ordenes += cuantas;
    return persona.ordenes > TOPES.ordenes;
  }
  function recibe(conn, ordenes) {
    const persona = conn.data[PERSONA];
    if (parada || !persona || !Array.isArray(ordenes) || ordenes.length > TOPES.porMensaje) return;
    if (demasiadas(persona, ordenes.reduce((n, orden) => n + cuesta(orden), 0))) { conn.close(1008, 'rate_limited'); return; }
    for (const orden of ordenes) atiende(persona, orden);
  }

  /** Se va (o entra otra vez): deja de escuchar y se hace lo que dejó dicho. Después, nadie en esa conexión. */
  function suelta(conn) {
    const persona = conn.data[PERSONA];
    if (!persona || parada) return;
    conn.data[PERSONA] = null;
    for (const deja of persona.oye.values()) deja();
    sale(conn, [...persona.adios]);
  }

  canal.on('ry_hola', (conn, mensaje) => {
    if (parada) return undefined;
    suelta(conn);
    const dentro = entra(conn, mensaje);
    if (dentro.motivo) return conn.send({ t: 'ry_no', ...dentro });
    conn.data[PERSONA] = nueva(conn, dentro);
    return conn.send({ t: 'ry_hola', now: dentro.almacen.now(), ...dentro.saludo });
  });
  canal.on('ry', (conn, mensaje) => recibe(conn, mensaje.m));
  canal.on('ry_t', (conn, { i, n, s }) => {
    const persona = conn.data[PERSONA];
    if (!persona) return;
    if (i === 0) persona.trozos = [];
    if (!persona.trozos || i !== persona.trozos.length || !(n <= trozos) || typeof s !== 'string') { conn.close(1008, 'trozos'); return; }
    if (persona.trozos.push(s) < n) return;
    const texto = persona.trozos.join('');
    persona.trozos = null;
    let ordenes;
    try { ordenes = JSON.parse(texto); } catch { conn.close(1008, 'trozos'); return; }
    recibe(conn, ordenes);
  });
  canal.onDisconnect(suelta);

  return {
    suelta,
    /** El servidor se apaga y ya está todo guardado: ni una orden más. Lo que llegue no se contesta, y cada ordenador lo repite al volver. */
    para() { parada = true; },
    /** Lo que cada conexión tiene dicho para cuando se vaya: [[ruta, valor]…]. */
    adiosDe: (conn) => [...(conn.data[PERSONA]?.adios ?? [])],
    dentro: (conn) => Boolean(conn.data[PERSONA]),
  };
}
