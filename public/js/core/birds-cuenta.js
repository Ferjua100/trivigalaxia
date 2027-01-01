// TriviGalaxia — LO QUE PAGA MULTIPLICA BIRDS, del navegador a la cuenta (docs/BIRDS.md §6, docs/API.md §32).
//
//   const cuenta = await entrar(uid, { alPagar })  // manda lo que quedara sin enviar de esta misma cuenta, y trae lo que tiene y los números de reserva
//   cuenta.datos                                   // lo que tiene: monedas, cofres, adornos…
//   const mano = cuenta.empezar({ tipo, nivel })   // al montar un nivel. Sin red gasta un número de reserva
//   await cuenta.acabar(mano, resultado)           // { pago, cuenta, pendiente }: pago es null si no ha podido llegar; pendiente, si se mandará después
//   cuenta.contar(totales) · cuenta.cofre(id) · cuenta.gastar(ayuda) · await cuenta.cerrar()
//   soloDe(uid) · await despedir()                 // las llama birds-partida.js: al entrar otra persona, y al cerrar la sesión
//
// Nada se paga por lo que diga esto: decide el servidor, una sola vez por número de partida. Lo que hay que mandar se escribe en el ordenador ANTES de salir, con el
// número de la cuenta, y se borra al llegar la respuesta: reenviarlo no cobra dos veces. Sale de uno en uno y en el orden en que se jugó, porque un nivel no paga
// hasta que el servidor sabe que el de antes está superado.
import { tiempoMinimo } from '../../../shared/birds/economia.js';
import { api } from './api.js';
import { saving } from './session.js';

const CLAVE = 'tg:birds:partidas', REINTENTO_MS = [3000, 10_000, 30_000, 60_000], ESPERA_MS = 7000, MAXIMO = 80;
let memoria = [];
const leer = () => { try { return JSON.parse(localStorage.getItem(CLAVE)) ?? []; } catch { return memoria; } };
/** Con algo por mandar, cerrar la sesión espera a `despedir` (core/session.js). */
const escribir = (lista) => { memoria = lista; if (lista.length) saving.add(CLAVE); else saving.delete(CLAVE); try { if (lista.length) localStorage.setItem(CLAVE, JSON.stringify(lista)); else localStorage.removeItem(CLAVE); } catch { /* sin almacén: dura lo que la página */ } };
const alAzar = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('');
/** El servidor lo ha entendido y no lo quiere: insistir no sirve. Con lo demás (sin red, sesión caducada, demasiadas seguidas, servidor caído) se espera. */
const definitivo = (e) => [400, 404, 409, 413, 422].includes(e?.status);
const pide = (uid, ruta, cuerpo = {}) => api.request('POST', `/api/birds/${ruta}?user=${uid}`, { body: cuerpo, timeout: 15_000, silent429: true });

export const soloDe = (uid) => { const lista = leer(), suyas = lista.filter((x) => x.uid === uid); if (suyas.length !== lista.length) escribir(suyas); };

/**
 * Cuánto falta para poder mandar una victoria. Ganar de un buen tiro dura a veces un segundo menos de lo que pide el servidor, y entonces no pagaría: se espera
 * ese poco, con la pantalla de la victoria delante. Lo que pida mucho más no es una partida de verdad, y no se espera.
 */
const PACIENCIA_MS = 6000;
const queFalta = ({ hasta = 0 }) => { const ms = hasta - Date.now(); return ms > 0 && ms <= PACIENCIA_MS ? ms : 0; };

/** Una cola: { uid, clave, ruta, cuerpo, hasta? }. `hasta`: no se manda antes. Van de una en una; quien espera la suya se entera por `esperan`. */
const esperan = new Map();
let vaciando = null;
function vaciar(uid, alLlegar) {
  vaciando ??= (async () => {
    for (let x; (x = leer().find((y) => y.uid === uid));) {
      let r = null;
      const falta = queFalta(x); if (falta) await new Promise((ya) => { setTimeout(ya, falta); });
      try { r = await pide(uid, x.ruta, x.cuerpo); } catch (e) {
        if (!definitivo(e)) return false;
        console.warn('[birds]', x.ruta, e.message);
      }
      escribir(leer().filter((y) => y.clave !== x.clave));
      const suya = esperan.get(x.clave); esperan.delete(x.clave);
      alLlegar?.(r, x, !!suya?.(r));
    }
    return true;
  })().finally(() => { vaciando = null; });
  return vaciando;
}

let abierta = null;

/** `alPagar(respuesta, aTiempo)`: ha llegado la respuesta a una partida o a algo contado. aTiempo: el juego aún la esperaba y ya la ha enseñado. */
export async function entrar(uid, { alPagar = () => {} } = {}) {
  await abierta?.cerrar();
  soloDe(uid);
  let reserva = [], datos = null, ocupado = 0, reloj = 0, fallos = 0, cerrada = false;
  const porApuntar = new Set(), empezadas = new Map();      // empezadas: cuándo dio el servidor cada número; los de reserva son de mucho antes
  const pon = (r) => { if (r?.cuenta) datos = r.cuenta; if (r?.reserva) reserva.push(...r.reserva); return r; };
  const llega = (r, x, aTiempo) => { if (pon(r) && x.ruta !== 'ayudas/gastar') alPagar(r, aTiempo); };
  async function manda() {
    clearTimeout(reloj); reloj = 0;
    const todo = await vaciar(uid, llega);
    if (todo) { fallos = 0; return true; }
    for (const f of esperan.values()) f(null); esperan.clear();                // no ha podido ser ahora: que el juego no se quede esperando
    if (!cerrada && !reloj) reloj = setTimeout(manda, REINTENTO_MS[Math.min(fallos++, REINTENTO_MS.length - 1)]);
    return false;
  }
  /** Lo apunta y lo manda. Promesa con la respuesta, o null si no llega a tiempo: entonces sigue en la cola. */
  function encola(ruta, cuerpo, clave = alAzar()) {
    const x = { uid, clave, ruta, cuerpo };
    if (empezadas.has(clave)) {                                                  // el servidor no da por buenas dos partidas en el mismo rato: esta empieza a contar donde acaba la de antes
      const hasta = Math.max(empezadas.get(clave), ocupado) + tiempoMinimo(cuerpo.respuestas.length);
      if (cuerpo.fin === 'gana') x.hasta = hasta + 300;
      if (hasta <= Date.now() || queFalta(x)) ocupado = hasta;                    // la que no va a valer no ocupa nada
      empezadas.delete(clave);
    }
    let lista = leer();
    if (ruta === 'contar') lista = lista.filter((y) => y.uid !== uid || y.ruta !== 'contar');      // son totales: basta con los últimos
    escribir([...lista, x].slice(-MAXIMO));
    return new Promise((listo) => {
      const tarda = setTimeout(() => { esperan.delete(clave); listo(null); }, ESPERA_MS + queFalta(x));
      esperan.set(clave, (r) => { clearTimeout(tarda); listo(r); return true; });
      manda();
    });
  }
  const sigue = (clave) => leer().some((x) => x.clave === clave);
  const conRed = () => { fallos = 0; manda(); };

  await vaciar(uid, llega);                                                      // antes de mirar lo que tiene: lo que faltara por llegar también es suyo
  pon(await pide(uid, 'entrar'));
  addEventListener('online', conRed);
  abierta = {
    get datos() { return datos; },
    async empezar(que) {
      if (datos?.profe) return null;
      try { const { run } = await api.request('POST', `/api/birds/partidas?user=${uid}`, { body: que, timeout: ESPERA_MS, silent429: true }); empezadas.set(run, Date.now()); return run; } catch (e) { return definitivo(e) || e?.status === 403 ? null : reserva.shift() ?? null; }
    },
    async acabar(mano, cuerpo) {
      porApuntar.add(mano);
      const run = await mano; porApuntar.delete(mano);
      if (!run) return { pago: null, pendiente: false };
      const r = await encola(`partidas/${run}`, cuerpo, run);
      return { pago: r?.pago ?? null, cuenta: r?.cuenta, pendiente: !r && sigue(run) };
    },
    contar: (totales) => encola('contar', totales),
    async cofre(id) {
      await manda();
      try { return pon(await pide(uid, `cofres/${id}`)); } catch (e) {
        if (!definitivo(e)) return null;
        try { return pon(await api.get('/birds/cuenta', { query: { user: uid } })); } catch { return null; }      // ese cofre ya no está: por lo menos, lo que hay
      }
    },
    gastar: (ayuda) => { const clave = alAzar(); encola('ayudas/gastar', { ayuda, clave }, clave); },
    /** Lo que se acaba de dejar a medias puede estar esperando aún su número: se le da un momento. */
    async cerrar() {
      if (cerrada) return;
      if (this === abierta) abierta = null;
      const ya = (p, ms) => Promise.race([p, new Promise((r) => { setTimeout(r, ms); })]).catch(() => {});
      await ya(Promise.allSettled([...porApuntar]), 2000);
      cerrada = true; clearTimeout(reloj); removeEventListener('online', conRed);
      await ya(vaciar(uid, llega), 5000);
    },
  };
  return abierta;
}

/** Antes de cerrar la sesión: un último intento, y en este ordenador no queda nada. */
export async function despedir() {
  const uid = leer()[0]?.uid;
  await abierta?.cerrar();
  if (uid !== undefined) await vaciar(uid).catch(() => {});
  abierta = null; escribir([]);
}
