// TriviGalaxia — LA PARTIDA DE UN JUEGO QUE LA TRAE HECHA DE CASA, del navegador a la cuenta (docs/BIRDS.md §4, docs/ROYALE.md §4).
//
//   const { abrir, despedir, soloDe } = partidaGuardada({ clave, ruta, maxBytes });      una por juego: core/birds-partida.js y core/royale-partida.js
//
//   const partida = await abrir(uid);        // manda lo que quedara sin enviar de esta misma cuenta y trae la del servidor
//   partida.texto                            // el guardado (JSON) con el que arranca el juego, o null
//   partida.ademas                           // lo demás que mande el servidor al lado de la partida
//   partida.guardar(texto)                   // cada vez que el juego guarda (muchas veces por minuto): se agrupa y se manda
//   partida.enviar()                         // ya, sin esperar (al acabar un nivel)
//   await partida.cerrar()                   // al salir de la pantalla
//   await despedir()                         // al cerrar la sesión: un último intento, y aquí no queda nada
//   soloDe(uid)                              // al entrar alguien: lo que hubiera de otra cuenta, fuera
//
// En el ordenador solo hay algo escrito mientras queda algo por mandar: sin red, o al cerrar de golpe. Lleva el número de la cuenta y se borra al llegar.
import { api } from './api.js';
import { saving } from './session.js';

const ESPERA_MS = 15_000, PREPARA_MS = 1500, TANDAS = 20, MALAS = 3, REINTENTO_MS = [5000, 15_000, 30_000, 60_000], KEEPALIVE = 60_000;

const alAzar = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('');
async function comprimir(texto) {
  const claro = new Blob([texto]);
  if (typeof CompressionStream !== 'function') return claro;
  return new Response(claro.stream().pipeThrough(new CompressionStream('gzip'))).blob();
}
const TIPO = { 'Content-Type': 'application/octet-stream' };
/** `quedan: true` en la respuesta: el servidor ha hecho una parte de lo que iba con la partida, y hay que mandar lo mismo otra vez. TANDAS: por si acaso, un final. */
/** MALAS: si el servidor se rompe siempre con lo mismo, a la tercera se deja: peor sería no poder entrar nunca más. */
/** Con estos no sirve de nada insistir: el servidor lo ha entendido y no lo quiere. Un 404 no: es un servidor de antes de que existiera el juego, y se espera. */
const definitivo = (e) => [400, 409, 413].includes(e?.status);

/** @param {{ clave: string, ruta: string, maxBytes: number }} juego `clave`: dónde se apunta lo pendiente en este ordenador (session.js lo mira sin cargar esto) · `ruta`: la de su partida en la API */
export function partidaGuardada({ clave, ruta, maxBytes }) {
  const leer = () => { try { return JSON.parse(localStorage.getItem(clave)); } catch { return null; } };
  const olvidar = () => { try { localStorage.removeItem(clave); } catch { /* sin almacén */ } };
  const apuntar = (p) => { try { localStorage.setItem(clave, JSON.stringify(p)); } catch { /* sin sitio: queda en la memoria */ } };
  const soloDe = (uid) => { const p = leer(); if (p && p.uid !== uid) olvidar(); };
  /** Con el número de la cuenta: si en otra pestaña ha entrado otra persona, la sesión es la suya y esto no tiene que llegarle. */
  const direccion = ({ uid, rev, writer, seq }) => `/api${ruta}?user=${uid}&rev=${rev}&writer=${writer}&seq=${seq}`;
  const mandar = async (p, zip) => (await api.request('PUT', direccion(p), { body: new Blob([zip ?? await comprimir(p.texto)], { type: TIPO['Content-Type'] }), headers: TIPO, timeout: 20_000, silent429: true }));

  /** Lo que se quedó sin mandar de esta cuenta. Si no llega, falla: abrir la del servidor sin eso sería perderlo, porque lo siguiente que se guarde ocupa su sitio. */
  async function ponerAlDia(uid) {
    soloDe(uid);
    const p = leer();
    if (!p) return;
    try { for (let i = 0; i < TANDAS; i++) { const r = await mandar(p); if (!r.quedan) break; p.rev = r.rev; p.seq++; apuntar(p); } } catch (e) {
      if (e?.status === 500 && (p.malas = (p.malas ?? 0) + 1) < MALAS) apuntar(p);
      if (!definitivo(e) && !(p.malas >= MALAS)) throw e;      // 409: hay otra más nueva, y manda esa
    }
    olvidar();
  }

  let abierta = null;

  /** `avisos`: { alPisar(cero) → en otro ordenador se ha guardado después, o su profe la ha puesto a cero, alFallar(si) → no se está pudiendo guardar, alGuardar(respuesta) → lo que ha contestado el servidor } */
  async function abrir(uid, { alPisar = () => {}, alFallar = () => {}, alGuardar = () => {} } = {}) {
    await abierta?.cerrar();
    await ponerAlDia(uid);
    const { rev, save, ...ademas } = await api.get(ruta, { query: { user: uid }, timeout: 20_000 });
    const p = { uid, rev, writer: alAzar(), seq: 0, texto: null };
    let mandado = null, zip = null, reloj = 0, prepara = 0, enVuelo = null, fallos = 0, cerrada = false;
    const pendiente = () => p.texto !== null && p.texto !== mandado;

    function dejarDicho() { if (pendiente()) apuntar({ ...p, seq: p.seq + 1 }); }
    async function envia() {
      clearTimeout(reloj); reloj = 0;
      if (enVuelo) return enVuelo;
      if (!pendiente()) return undefined;
      const texto = p.texto; p.seq++;
      const este = { ...p, texto };
      enVuelo = (async () => {
        try {
          const respuesta = await mandar(este, zip?.texto === texto ? zip.blob : null);
          p.rev = respuesta.rev; mandado = respuesta.quedan ? null : texto; if (fallos) alFallar(false); fallos = 0;
          if (!pendiente()) olvidar(); else if (cerrada) dejarDicho();
          alGuardar(respuesta);
        } catch (e) {
          if (e?.status === 409) { cerrada = true; p.texto = mandado = null; olvidar(); alPisar(e.details?.reason === 'cero'); return; }
          if (definitivo(e)) { console.error(`[${clave}] el servidor no quiere esta partida:`, e.message, e.details); mandado = texto; alFallar(true); return; }
          dejarDicho();
          if (++fallos === 2) alFallar(true);
          if (!cerrada) reloj = setTimeout(envia, REINTENTO_MS[Math.min(fallos, REINTENTO_MS.length) - 1]);
        }
      })();
      await enVuelo; enVuelo = null;
      if (pendiente() && !reloj && !cerrada) reloj = setTimeout(envia, ESPERA_MS);
      return undefined;
    }
    /** La página se va: no hay tiempo de nada. Queda escrito aquí y, si cabe, sale con la página ya cerrada. */
    function deGolpe() {
      if (!pendiente()) return;
      dejarDicho();
      const cuerpo = zip?.texto === p.texto ? zip.blob : null;
      if (cuerpo && cuerpo.size < KEEPALIVE && !enVuelo) fetch(direccion({ ...p, seq: ++p.seq }), { method: 'PUT', keepalive: true, credentials: 'same-origin', headers: TIPO, body: cuerpo }).then((r) => { if (r.ok) olvidar(); }, () => {});
    }
    const alEsconder = () => { if (document.visibilityState === 'hidden') { dejarDicho(); envia(); } }, conRed = () => { if (fallos) envia(); };
    addEventListener('pagehide', deGolpe); document.addEventListener('visibilitychange', alEsconder); addEventListener('online', conRed);

    abierta = {
      texto: save ? JSON.stringify(save) : null, ademas,
      guardar(texto) {
        if (cerrada || texto.length > maxBytes) return;
        p.texto = texto;
        clearTimeout(prepara); prepara = setTimeout(async () => { const t = p.texto; zip = { texto: t, blob: await comprimir(t) }; }, PREPARA_MS);
        reloj ||= setTimeout(envia, ESPERA_MS);
      },
      enviar: envia,
      async cerrar() {
        if (this !== abierta) return;
        abierta = null; saving.delete(clave); clearTimeout(prepara);
        removeEventListener('pagehide', deGolpe); document.removeEventListener('visibilitychange', alEsconder); removeEventListener('online', conRed);
        dejarDicho();                       // por si no llega: se mandará al volver a entrar
        if (enVuelo) await enVuelo;
        cerrada = true;
        for (let i = 0; i < TANDAS && (i === 0 || (pendiente() && !fallos)); i++) await envia();
        clearTimeout(reloj);
      },
    };
    saving.add(clave);
    return abierta;
  }

  /** Antes de cerrar la sesión: lo que quede se manda si se puede, y en este ordenador no queda nada. */
  async function despedir() {
    await Promise.race([(async () => { await abierta?.cerrar(); const p = leer(); if (p) await ponerAlDia(p.uid); })().catch(() => {}), new Promise((r) => { setTimeout(r, 6000); })]);
    abierta = null; olvidar();
  }

  return { abrir, despedir, soloDe };
}
