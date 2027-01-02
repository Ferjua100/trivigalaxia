// LAS CLASES EN LÍNEA (docs/ROYALE-EN-LINEA.md §2). Cada clase de «Mis clases» es un aula: su árbol, su gente y su árbitro. No se ven unas a otras.
// Nada de esto está en memoria si nadie juega: el aula se abre cuando entra el primero y se cierra un rato después del último; las reglas y el motor, igual.
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { en, normal, pon } from '../../../shared/royale/arbol.js';
import { ABIERTO, codigoDeClase, uidDe, userIdDe } from '../../../shared/royale/linea.js';
import { creaAduana } from './aduana.js';
import { SERVIDOR, creaAlmacen } from './almacen.js';
import { creaArbitro } from './arbitro.js';
import { creaGuardados } from './guarda.js';
import { creaIdentidad } from './identidad.js';
import { datosDePersona, deAusentes, dePersona, deSalas, deFuera, salasSinGente } from './limpieza.js';
import { creaReglas } from './reglas.js';
import { creaTaller } from './taller.js';
import piezaClanes from './piezas/clanes.js';
import piezaCuenta from './piezas/cuenta.js';
import piezaPremios from './piezas/premios.js';

export const AJUSTES = {
  batallas: 24,               // a la vez, entre todas las clases
  guardaMs: 2000,             // cada cuánto se guarda lo que ha cambiado
  limpiaMs: 60_000,
  ausenteMs: 60_000,          // sin conexión este tiempo, sale también de la presencia y de los equipos. De las colas y los retos, en el momento
  sinLlegarMs: 8000,          // una sala que aún no ha empezado y a la que le falta alguien sin conexión: se cierra, y el otro vuelve a buscar
  vaciaMs: 2 * 60_000,        // un aula sin nadie o el motor sin batallas: a los 2 minutos se sueltan (las reglas, con la última aula)
  turnoMs: 100,               // cada cuánto trabaja el árbitro, y cuánto puede tardar cada vez: lo demás es para el resto de la web
  ratoMs: 12,
  ratoAtrasadoMs: 30,
  vueltaMs: 30_000,           // lo que se espera a los que estaban cuando se apagó el servidor
  vivoMs: 15 * 60_000,        // lo que se apagó hace más de esto ya no se recupera
};
const REGLAS = new URL('../../royale/reglas.json', import.meta.url), LLAVE_DE_ORIGEN = '__CLAVE_DEL_PROFE__';

export function creaLinea(ctx, ajustes = {}) {
  const opciones = { ...AJUSTES, ...ajustes }, { log } = ctx;
  const aulas = new Map(), taller = creaTaller(), guardados = creaGuardados(ctx);
  const abierto = () => ctx.config.ROYALE_LINEA ?? ABIERTO;
  let reglas = null, sinBatallas = 0, apagando = false, red = null, primera = 0;

  const linea = {
    identidad: creaIdentidad(ctx, { abierto }), taller, abierto,
    /** La clave con la que las reglas del juego reconocen a quien modera. Nueva en cada arranque: no sale de aquí. */
    llave: randomBytes(16).toString('hex'),
    nombreDe: (groupId) => guardados.nombreDe.get(groupId) ?? '',
  };
  const piezas = [piezaCuenta, piezaPremios, piezaClanes].map((crea) => crea(ctx, linea));
  const cadaPieza = (que, ...args) => { for (const pieza of piezas) pieza[que]?.(...args); };

  // ───────── abrir y cerrar un aula ─────────

  function lasReglas() {
    if (!reglas) {
      const json = JSON.parse(readFileSync(REGLAS, 'utf8').replaceAll(LLAVE_DE_ORIGEN, linea.llave));
      cadaPieza('reglas', json);
      reglas = creaReglas(json);
    }
    return reglas;
  }

  function abre(groupId, momento = null) {
    if (aulas.has(groupId)) return aulas.get(groupId);
    const codigo = codigoDeClase(groupId), almacen = creaAlmacen({ reglas: lasReglas(), now: ctx.now });
    let arbol = guardados.carga(groupId), apodos = null;
    for (const [clave, valor] of Object.entries(momento ?? {})) arbol = pon(arbol, [clave], normal(valor, 0));
    almacen.carga(arbol);
    const aula = {
      groupId, codigo, almacen,
      /** uid → su conexión. Una por persona. */
      gente: new Map(),
      /** uid → lo que dejó dicho para cuando se fuera, de quien estaba al apagarse el servidor y aún no ha vuelto. */
      pendientes: new Map(),
      /** uid → cuándo se fue. */
      idos: new Map(),
      /** uid → apodo, de toda la clase. */
      apodos: () => (apodos ??= linea.identidad.apodos(groupId)),
      olvidaApodos() { apodos = null; },
      vacia: ctx.now(),
    };
    // El orden importa: primero la web (nombres, lo cerrado), luego el árbitro, luego cada parte. Y se guarda lo que haya quedado.
    almacen.ganchos.push(creaAduana(aula));
    aula.arbitro = creaArbitro({ almacen, taller, log, tope: () => batallas() < opciones.batallas, alAcabar: (final) => cadaPieza('acaba', aula, final) });
    for (const pieza of piezas) if (pieza.antes || pieza.despues) almacen.ganchos.push({ antes: (...a) => pieza.antes?.(aula, ...a) ?? null, despues: (...a) => pieza.despues?.(aula, ...a) });
    aula.guarda = guardados.vigila(groupId, codigo, almacen);
    aulas.set(groupId, aula);
    cadaPieza('abre', aula);
    for (const uid of deFuera(almacen.datos, linea.identidad.clase(groupId))) borraDe(aula, uid);
    ponRelojes();
    return aula;
  }

  function cierra(aula) {
    cadaPieza('cierra', aula);
    aula.guarda.vacia();
    aulas.delete(aula.groupId);
  }

  /** Las que se están jugando: una acabada ya no pesa. */
  const batallas = () => [...aulas.values()].reduce((n, aula) => n + aula.arbitro.enJuego(), 0);

  // ───────── entrar y salir ─────────

  function entra(conn, { clase }) {
    const yo = linea.identidad.quien(conn.userId, clase);
    if (yo.motivo) return yo;
    const aula = abre(yo.groupId), { uid } = yo;
    if (!aula.apodos().has(uid)) aula.olvidaApodos();      // acaba de entrar en la clase
    const otra = aula.gente.get(uid);
    if (otra && otra !== conn) { red.suelta(otra); otra.close(ctx.gateway.CLOSE_CODES.REPLACED, 'replaced'); }      // lo que dejó dicho, antes de que entre aquí
    aula.gente.set(uid, conn);
    aula.idos.delete(uid);
    conn.data.royaleAula = aula;
    const adios = aula.pendientes.get(uid);
    aula.pendientes.delete(uid);
    cadaPieza('entra', aula, uid, yo);
    return {
      almacen: aula.almacen, adios, auth: { uid, token: { firebase: { sign_in_provider: 'anonymous' } } },
      espera: aula.arbitro.espera,
      saludo: { uid, codigo: aula.codigo, clase: { id: yo.groupId, nombre: yo.nombre }, apodo: aula.apodos().get(uid), profe: yo.profe, varias: yo.varias },
    };
  }

  function sale(conn, adios) {
    const aula = conn.data.royaleAula, uid = uidDe(conn.userId);
    conn.data.royaleAula = null;
    if (!aula || aulas.get(aula.groupId) !== aula) return;
    despide(aula, uid, adios);
    if (aula.gente.get(uid) === conn) aula.gente.delete(uid);
    if (!aula.gente.size) aula.vacia = ctx.now();
    // Nadie puede encontrarse con quien ya no está. Si era un corte, su juego vuelve a ponerse en la cola él solo
    for (const par of deAusentes(aula.almacen.datos, { codigo: aula.codigo, seHaIdo: (x) => x === uid, soloBuscando: true })) aula.almacen.escribe(SERVIDOR, [par]);
    cadaPieza('sale', aula, uid);
  }
  /** Lo que dejó dicho, hecho como si lo hiciera él: con las reglas de ahora. */
  function despide(aula, uid, adios) {
    for (const [ruta, valor] of adios) aula.almacen.escribe({ uid, token: { firebase: { sign_in_provider: 'anonymous' } } }, [[ruta, valor]]);
    aula.idos.set(uid, ctx.now());
  }

  // ───────── los relojes: solo mientras hay algún aula abierta ─────────

  let relojes = [];
  function ponRelojes() {
    if (relojes.length || apagando) return;
    relojes = [[turno, opciones.turnoMs], [() => { for (const aula of aulas.values()) { guardaSuelto(aula); cierraSinGente(aula); } }, opciones.guardaMs], [limpia, opciones.limpiaMs]].map(([hace, ms]) => {
      const reloj = setInterval(hace, ms);
      reloj.unref();
      return reloj;
    });
  }
  function quitaRelojes() { relojes.forEach(clearInterval); relojes = []; }

  function guardaSuelto(aula) {
    try { aula.guarda.vacia(); } catch (error) { log.error(`royale: no se ha podido guardar la clase ${aula.groupId}:`, error); }
  }

  /** El rival se ha ido antes de empezar: no se espera más. */
  function cierraSinGente({ almacen, codigo, gente, idos, pendientes }) {
    const now = ctx.now(), falta = (uid) => !gente.has(uid) && !pendientes.has(uid) && now - (idos.get(uid) ?? 0) > opciones.sinLlegarMs;
    for (const ruta of salasSinGente(almacen.datos, { codigo, falta: (uid, desde) => falta(uid) && now - desde > opciones.sinLlegarMs })) almacen.escribe(SERVIDOR, [[`${ruta}/meta/status`, 'ended']]);
  }

  /** El árbitro de cada aula, un rato. Empieza cada vez por una distinta: ninguna se queda siempre para el final. */
  let atrasado = false;
  function turno() {
    const todas = [...aulas.values()].filter((aula) => aula.arbitro.size());
    if (!todas.length) return;
    const hasta = performance.now() + (atrasado ? opciones.ratoAtrasadoMs : opciones.ratoMs);
    primera = (primera + 1) % todas.length;
    atrasado = [...todas.slice(primera), ...todas.slice(0, primera)].map((aula) => aula.arbitro.sigue(hasta)).includes(true);
  }

  function limpia() {
    const now = ctx.now();
    for (const aula of [...aulas.values()]) {
      const { almacen, arbitro, codigo, gente, idos, pendientes } = aula;
      aula.olvidaApodos();
      const seHaIdo = (uid) => !gente.has(uid) && !pendientes.has(uid) && now - (idos.get(uid) ?? 0) > opciones.ausenteMs;
      const quita = [...deAusentes(almacen.datos, { codigo, seHaIdo }), ...deSalas(almacen.datos, { codigo, now, enJuego: (ruta) => arbitro.batalla(ruta)?.fin === null })];
      for (const par of quita) almacen.escribe(SERVIDOR, [par]);
      cadaPieza('limpia', aula, now);
      if (!gente.size && !pendientes.size && now - aula.vacia >= opciones.vaciaMs) cierra(aula);
    }
    revisa();
    // Lo que ya no usa nadie
    sinBatallas = batallas() ? 0 : sinBatallas || now;
    if (taller.cargado() && sinBatallas && now - sinBatallas >= opciones.vaciaMs) taller.suelta();
    if (!aulas.size) { reglas = null; quitaRelojes(); taller.suelta(); }
  }

  // ───────── lo que cambia fuera: un permiso, la clase, el interruptor, la cuenta ─────────

  const jugando = (aula, uid) => ['rooms', 'duoRooms'].some((salas) => Object.entries(en(aula.almacen.datos, [salas, aula.codigo]) ?? {})
    .some(([id, sala]) => aula.arbitro.batalla(`${salas}/${aula.codigo}/${id}`)?.fin === null && en(sala, ['players', uid]) !== null));
  /** Saca a quien ya no puede estar. Con el juego apagado por el profe, la batalla que está en marcha termina. */
  function revisa(soloUid = null) {
    for (const aula of aulas.values()) {
      for (const [uid, conn] of [...aula.gente]) {
        if (soloUid && uid !== soloUid) continue;
        const ahora = linea.identidad.quien(userIdDe(uid), aula.groupId);
        if (ahora.groupId === aula.groupId || (ahora.motivo === 'apagado' && jugando(aula, uid))) continue;
        echa(aula, conn);
      }
    }
  }
  function echa(aula, conn) { red.suelta(conn); conn.close(ctx.gateway.CLOSE_CODES.KICKED, 'royale_fuera'); }

  /** Abierta o no, su árbol, para cambiarlo desde fuera del juego. Si estaba cerrada, al acabar se guarda y se suelta. */
  function conAula(groupId, hace) {
    const estaba = aulas.has(groupId), aula = abre(groupId);
    try { return hace(aula); } finally { if (!estaba) cierra(aula); }
  }
  /** Las clases en las que hay algo de esa persona, guardado o abierto. */
  const dondeEsta = ctx.db.prepare("SELECT DISTINCT group_id FROM royale_nodos WHERE instr('/' || ruta || '/', '/' || @uid || '/') OR instr(json, '\"' || @uid || '\"')").pluck();
  function clasesCon(uid) {
    const abiertas = [...aulas.values()].filter((aula) => dePersona(aula.almacen.datos, uid).length || aula.gente.has(uid));
    return [...new Set([...dondeEsta.all({ uid }), ...abiertas.map(({ groupId }) => groupId)])];
  }

  /** Todo lo suyo de esa clase, fuera. Si estaba en una batalla de dos, la pierde, para no dejar a nadie esperando. */
  function borraDe(aula, uid) {
    const { almacen, codigo, gente } = aula;
    for (const [id, sala] of Object.entries(en(almacen.datos, ['rooms', codigo]) ?? {})) {
      const { host, guest, status } = sala.meta ?? {};
      if (status === 'playing' && !sala.forfeit && (host === uid || guest === uid)) almacen.escribe(SERVIDOR, [[`rooms/${codigo}/${id}/forfeit`, { by: host === uid ? guest : host, loser: uid, at: ctx.now() }]]);
    }
    if (gente.has(uid)) echa(aula, gente.get(uid));
    aula.pendientes.delete(uid);
    aula.olvidaApodos();
    cadaPieza('borra', aula, uid);
    for (const par of dePersona(almacen.datos, uid)) almacen.escribe(SERVIDOR, [par]);
    aula.guarda.vacia();
  }

  return Object.assign(linea, {
    /** La red se pone después: necesita entra() y sale(). */
    conRed(otra) { red = otra; },
    entra, sale, aulas, opciones, conAula, limpia, turno, batallas,
    /** Cómo está todo, para las pruebas y las medidas. */
    estado: () => ({ aulas: aulas.size, batallas: batallas(), reglas: reglas !== null, motor: taller.cargado(), relojes: relojes.length }),

    // ───────── para el resto de la web ─────────
    permissionChanged: (userId) => revisa(uidDe(userId)),
    controlChanged: () => revisa(),
    /** Alguien ha salido de esa clase (o le han sacado): lo que hizo en ella en línea se va con él. */
    leftClass(groupId, userId) { if (clasesCon(uidDe(userId)).includes(groupId)) conAula(groupId, (aula) => borraDe(aula, uidDe(userId))); },
    /** La clase se ha borrado: sus filas se van solas; aquí, lo que esté abierto. */
    classRemoved(groupId) {
      const aula = aulas.get(groupId);
      if (!aula) return;
      for (const conn of [...aula.gente.values()]) echa(aula, conn);
      aulas.delete(groupId);
    },
    /** Antes de borrar una cuenta. De un profe, también sus clases. */
    forgetUser(userId) {
      const uid = uidDe(userId), suyas = ctx.db.prepare('SELECT id FROM class_groups WHERE teacher_id = ?').pluck().all(userId);
      for (const groupId of suyas) this.classRemoved(groupId);
      for (const groupId of clasesCon(uid)) if (!suyas.includes(groupId)) conAula(groupId, (aula) => borraDe(aula, uid));
    },
    /** Lo suyo en línea, para la descarga de sus datos: { <clase>: { <ruta>: valor } }, o null. */
    exportUser(userId) {
      const suyo = {};
      for (const groupId of clasesCon(uidDe(userId))) {
        aulas.get(groupId)?.guarda.vacia();
        const datos = datosDePersona(aulas.get(groupId)?.almacen.datos ?? guardados.carga(groupId), uidDe(userId));
        const nombre = linea.nombreDe(groupId);
        if (Object.keys(datos).length) suyo[suyo[nombre] ? `${nombre} (${groupId})` : nombre] = datos;      // dos clases pueden llamarse igual
      }
      return Object.keys(suyo).length ? suyo : null;
    },

    // ───────── apagar y volver (server/index.js) ─────────
    close() {
      if (apagando) return;
      apagando = true;
      quitaRelojes();
      for (const aula of aulas.values()) {
        try {
          aula.guarda.vacia();
          const adios = Object.fromEntries([...aula.pendientes, ...[...aula.gente].map(([uid, conn]) => [uid, red.adiosDe(conn)])]);
          guardados.guardaVivo(aula.groupId, aula.almacen, { adios, batallas: aula.arbitro.fotos() });
        } catch (error) { log.error(`royale: no se ha podido guardar lo que estaba en marcha en la clase ${aula.groupId}:`, error); }
      }
      red.para();
    },
    recover() {
      for (const { groupId, estado, savedAt } of guardados.recogeVivos()) {
        if (!abierto() || ctx.now() - savedAt > opciones.vivoMs) continue;
        try {
          const { momento, adios, batallas: fotos } = JSON.parse(estado), aula = abre(groupId, momento);
          for (const [uid, dicho] of Object.entries(adios)) aula.pendientes.set(uid, dicho);
          aula.arbitro.repon(fotos);
        } catch (error) { log.error(`royale: no se ha podido recuperar lo que estaba en marcha en la clase ${groupId}:`, error); }
      }
      this.barre();      // después: una clase con batallas a medias tiene que abrirse con ellas
    },
    /** Quien se borró o salió de la clase mientras la web estaba en una versión sin esto (§11): su rastro, fuera. */
    barre() {
      for (const groupId of ctx.db.prepare('SELECT DISTINCT group_id FROM royale_nodos').pluck().all()) {
        try { if (!aulas.has(groupId) && deFuera(guardados.carga(groupId), linea.identidad.clase(groupId)).length) conAula(groupId, () => {}); } catch (error) { log.error(`royale: no se ha podido repasar la clase ${groupId}:`, error); }
      }
    },
    serving() {
      const reloj = setTimeout(() => {
        for (const aula of aulas.values()) for (const [uid, adios] of [...aula.pendientes]) { aula.pendientes.delete(uid); despide(aula, uid, adios); }
      }, opciones.vueltaMs);
      reloj.unref();
    },
  });
}
