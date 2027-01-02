// EL ÁRBITRO (docs/ROYALE-EN-LINEA.md §8). Por cada sala que empieza, el servidor juega la misma batalla con las mismas órdenes y el mismo motor que las pantallas.
// Así sabe quién ha ganado de verdad: nadie puede escribir otro final, y es él quien lo cuenta para los premios (`alAcabar`, una vez por batalla).
//
// Va al paso de los niños: un momento de la batalla (un «tick», 30 por segundo) se juega cuando han llegado los «sigo aquí» de todos para ese momento.
// PARTE «árbitro/premios».
import { en, fuera } from '../../../shared/royale/arbol.js';
import { SERVIDOR } from './almacen.js';

const SALAS = ['rooms', 'duoRooms'];
const AJUSTES = {
  cadaHuella: 60,             // cada cuántos ticks se comparan las pantallas con el servidor (lo dice el juego: checksumEveryTicks)
  huellas: 12,                // cuántas se guardan para comparar
  entreCopiasMs: 2000,
  trasAcabarMs: 60_000,       // una sala acabada se queda un rato: el segundo en llegar todavía escribe su final
  paradaMs: 3 * 60_000,       // sin que llegue nada en este tiempo, la batalla se da por abandonada
  atascoMs: 45_000,           // si en este tiempo solo la para uno y los demás siguen ahí, la pierde él
  lateMs: 15_000,             // quien ha dicho «sigo aquí» hace menos de esto, está
  abandonoMs: 15_000,         // antes de esto, desde que se abre la batalla, nadie puede decir que el otro se ha ido
  recienMs: 60_000,           // una sala nueva lleva la hora de ahora
  arranque: [-15_000, 20_000],      // y empieza en unos segundos
  largaMs: 20 * 60_000,
};

/** Por dónde pasa una sala, siempre hacia delante. */
const PASOS = ['setup', 'warmup', 'playing', 'ended'];
/** Lo que es de la batalla: solo mientras se juega, y no se borra. */
const DE_BATALLA = new Set(['cmds', 'ack', 'out', 'forfeit', 'snap', 'result']);
const claveDe = (n) => String(n).padStart(6, '0');

/** La sala a la que pertenece un camino: 'rooms/<clase>/<sala>', o null. */
const salaDe = (camino) => (SALAS.includes(camino[0]) && camino.length >= 3 ? camino.slice(0, 3).join('/') : null);

/**
 * @param {{ almacen: object, taller: object, log: object, tope: () => boolean, alAcabar(final: object): void, copias?: boolean }} o
 *   tope()      ¿cabe otra batalla?
 *   alAcabar    { sala, duo, meta, uids, w, r, t, h, raras, suyos }: w, qué lado ha ganado (0 | 1 | -1 empate | null sin acabar); r, por qué;
 *               suyos, cómo le ha ido a cada uno, en el orden de uids (royale/casa/batallas.js, resumenes), o null si no se ha podido acabar
 */
export function creaArbitro({ almacen, taller, log, tope, alAcabar, copias = true }) {
  const batallas = new Map(), { now } = almacen;
  const datosDe = (ruta) => en(almacen.datos, ruta.split('/'));

  // ───────── abrir y cerrar ─────────

  function abre(ruta, foto = null) {
    if (batallas.has(ruta) || (!foto?.fin && !tope())) return;
    const sala = datosDe(ruta), duo = ruta.startsWith('duoRooms/');
    try {
      const { motor, uids, guardia } = taller.motor().abre(fuera(sala), duo);
      const B = {
        ruta, duo, motor, uids, guardia, meta: fuera(sala.meta),
        asientos: uids.map(() => ({ ordenes: [], dadas: 0, baja: null, ido: false })),
        huellas: new Map(), miradas: new Map(), raras: {}, copia: { id: 0, a: -Infinity }, fin: null, abierta: now(), movida: now(),
      };
      if (foto) reponFoto(B, foto);
      batallas.set(ruta, B);
      if (!foto) dejaLaOtra(B);
    } catch (error) { log.warn(`royale: la batalla ${ruta} va sin árbitro: ${error.message}`); }      // un mazo que no vale, o falta alguien: la juegan, pero no da nada
  }

  function acaba(B, w, r) {
    if (B.fin) return;
    B.fin = { w, r, t: B.motor.state.tick, h: B.motor.checksum(), a: now() };
    let suyos = null;
    try { if (w !== null) suyos = taller.motor().resumenes(B.motor, B.duo, w, r); } catch (error) { log.error(`royale: el resumen de ${B.ruta}:`, error); }
    B.motor = null;      // lo que pesa
    try { alAcabar({ sala: B.ruta, duo: B.duo, meta: B.meta, uids: B.uids, ...B.fin, raras: B.raras, suyos }); } catch (error) { log.error(`royale: el final de ${B.ruta}:`, error); }
  }
  /**
   * La batalla no avanza, solo la para uno y los demás siguen ahí: la pierde, como quien se va. Si no, quien va perdiendo podría dejarla parada y que no contara.
   * Con el servidor se escribe lo mismo que escribiría el rival: las pantallas ya saben qué hacer.
   */
  function atasco(B, sala) {
    if (now() - B.movida < AJUSTES.atascoMs || sala.forfeit) return;
    const tick = B.motor.state.tick + 1, paran = B.asientos.flatMap((asiento, i) => (listo(asiento, tick) ? [] : [i]));
    const vivos = B.uids.filter((uid, i) => !paran.includes(i) && now() - (en(sala, ['ack', uid, 'at']) ?? 0) < AJUSTES.lateMs);
    if (paran.length === 1 && vivos.length) echa(B, paran[0], vivos[0]);
  }
  /** El servidor da por ido a uno de los que juegan. */
  function echa(B, i, por) {
    const uid = B.uids[i], at = now(), { t = 0, n = 0 } = en(datosDe(B.ruta), ['ack', uid]) ?? {};
    if (!B.duo) almacen.escribe(SERVIDOR, [[`${B.ruta}/forfeit`, { by: por ?? B.uids[1 - i], loser: uid, at }]]);
    else if (!B.asientos[i].baja) almacen.escribe(SERVIDOR, [[`${B.ruta}/out/${uid}`, { by: por ?? B.uids[(i + 1) % 4], t, n, at }]]);
  }
  /** Cada uno, en una batalla a la vez: la que dejó a medias al empezar otra, la pierde. Si los dos están en la nueva, no cuenta. */
  function dejaLaOtra(nueva) {
    for (const B of batallas.values()) {
      if (B === nueva || B.fin) continue;
      const estan = B.uids.flatMap((uid, i) => (nueva.uids.includes(uid) ? [i] : []));
      if (!estan.length) continue;
      const quedan = B.uids.filter((_, i) => !estan.includes(i) && !B.asientos[i].ido);
      if (!quedan.length) acaba(B, null, 'sinAcabar'); else for (const i of estan) echa(B, i, quedan[0]);
    }
  }

  /** Por qué se acaba sin que lo diga el motor. */
  function sinMotor(B, sala) {
    atasco(B, sala);
    if (!B.duo && sala.forfeit) acaba(B, sala.forfeit.loser === B.meta.host ? 1 : 0, 'rivalLeft');
    else if (now() - B.movida > AJUSTES.paradaMs || now() - B.abierta > AJUSTES.largaMs) acaba(B, null, 'sinAcabar');
  }

  // ───────── jugar ─────────

  /** Lo que ha llegado al almacén desde la última vez. */
  function recoge(B, sala) {
    B.uids.forEach((uid, i) => {
      const asiento = B.asientos[i], lista = en(sala, ['cmds', uid]), baja = B.duo && !asiento.baja ? en(sala, ['out', uid]) : null;
      if (baja) asiento.baja = { t: baja.t, n: baja.n };
      const ack = en(sala, ['ack', uid]);
      asiento.hasta = ack?.t ?? 0;
      asiento.mandadas = ack?.n ?? 0;
      while (lista) {
        const n = asiento.ordenes.length, cruda = lista[claveDe(n)];
        const orden = cruda && taller.motor().orden({ n, t: cruda.t, k: cruda.k, p: fuera(cruda.p ?? null) ?? {} });
        if (!orden) break;
        asiento.ordenes.push(orden);
      }
    });
  }
  /** ¿Se sabe ya todo lo que ha hecho ese asiento hasta ese tick? */
  const listo = ({ ido, baja, ordenes, hasta, mandadas }, tick) => ido || (baja ? ordenes.length >= baja.n : hasta >= tick && ordenes.length >= mandadas);

  function daOrdenes(B, i, tick) {
    const asiento = B.asientos[i], lado = B.duo ? (i < 2 ? 0 : 1) : i, quien = { tick, side: lado, ...(B.duo && { seat: i }) };
    const hasta = asiento.baja ? Math.min(asiento.ordenes.length, asiento.baja.n) : asiento.ordenes.length;
    while (!asiento.ido && asiento.dadas < hasta && asiento.ordenes[asiento.dadas].t <= tick) {
      const cruda = asiento.ordenes[asiento.dadas++], hecha = B.guardia(lado, cruda, taller.motor().descifra(cruda), asiento.ordenes);
      if (!hecha) continue;
      B.motor.enqueue({ ...quien, type: hecha.type, payload: hecha.payload });
      if (B.duo && hecha.type === 'surrender') asiento.ido = true;
    }
    if (!asiento.ido && asiento.baja && tick > asiento.baja.t) {
      B.motor.enqueue({ ...quien, type: 'leave', payload: { why: 'out' } });
      asiento.ido = true;
    }
  }

  /** La juega hasta donde se pueda o hasta que se acabe el rato (`hasta`, de performance.now()). @returns {boolean} se ha quedado a medias por falta de rato */
  function juega(B, hasta) {
    const sala = datosDe(B.ruta);
    if (!sala) { batallas.delete(B.ruta); return false; }
    recoge(B, sala);
    const { motor } = B, empieza = motor.state.tick;
    let falta = false;
    for (let pasos = 0; !motor.state.ended; pasos++) {
      const tick = motor.state.tick + 1;
      if (!B.asientos.every((asiento) => listo(asiento, tick))) break;
      if (pasos % 8 === 7 && performance.now() > hasta) { falta = true; break; }
      B.asientos.forEach((asiento, i) => { if (!asiento.ido) daOrdenes(B, i, tick); });
      motor.stepTick();
      if (tick % AJUSTES.cadaHuella === 0) {
        B.huellas.set(tick, motor.checksum());
        if (B.huellas.size > AJUSTES.huellas) B.huellas.delete(B.huellas.keys().next().value);
      }
    }
    if (motor.state.tick > empieza) B.movida = now();
    if (motor.state.ended) acaba(B, motor.state.result.winner ?? -1, motor.state.result.reason);
    else if (!falta) { compara(B, sala); sinMotor(B, sala); }
    return falta;
  }

  // ───────── una pantalla que no va igual ─────────

  function compara(B, sala) {
    for (const uid of B.uids) {
      const suya = en(sala, ['sum', uid]), pide = en(sala, ['resync', uid]);
      const distinta = suya && B.huellas.has(suya.t) && (suya.e ?? 0) === B.copia.id && B.huellas.get(suya.t) !== suya.h;
      const marca = `${distinta ? suya.t : ''}/${pide?.t ?? ''}`;
      if ((!distinta && !pide) || B.miradas.get(uid) === marca) continue;
      if (copias && now() - B.copia.a < AJUSTES.entreCopiasMs) continue;
      B.miradas.set(uid, marca);
      if (distinta) B.raras[uid] = (B.raras[uid] ?? 0) + 1;
      if (copias) mandaCopia(B);
    }
  }
  /** Su partida no es la del servidor: se les manda la buena a todos, donde ya la esperan. */
  function mandaCopia(B) {
    B.copia = { id: B.copia.id + 1, a: now() };
    almacen.escribe(SERVIDOR, [[`${B.ruta}/snap`, { id: B.copia.id, ...taller.motor().foto(B.motor) }]]);
  }

  // ───────── lo que nadie puede escribir ─────────

  /** Una sala empieza vacía, va siempre hacia delante y dice la verdad de cuándo empieza. Da igual lo que mande una pantalla que no sea la del juego. */
  function malaSala(camino, antes, ahora) {
    const ruta = camino.slice(0, 3), habia = en(antes, ruta), hay = en(ahora, ruta), que = camino[3];
    if (!hay) return batallas.get(ruta.join('/'))?.fin === null ? 'una sala con la batalla en marcha no se borra' : null;
    if (!habia) {
      if (Object.keys(hay).some((clave) => clave !== 'createdAt' && clave !== 'meta')) return 'una sala empieza vacía';
      if (!['setup', 'warmup'].includes(hay.meta?.status) || !(now() - hay.createdAt < AJUSTES.recienMs)) return 'una sala empieza por el principio';
      return null;
    }
    const era = habia.meta?.status, es = hay.meta?.status;
    if (que === 'meta') {
      if (PASOS.indexOf(es) < PASOS.indexOf(era)) return `no se vuelve atrás (${era} → ${es})`;
      if (es === 'playing' && hay.meta.startAt !== habia.meta.startAt) {
        const falta = hay.meta.startAt - now();
        if (era === 'playing' || !(falta >= AJUSTES.arranque[0] && falta <= AJUSTES.arranque[1])) return 'no empieza a esa hora';
      }
    }
    if (!DE_BATALLA.has(que)) return null;
    if (es !== 'playing' && es !== 'ended') return 'la batalla no ha empezado';
    return en(ahora, camino) === null ? 'lo jugado no se borra' : null;
  }
  /** Lo que dice que ha mandado, o que mandó otro, tiene que estar. */
  const mandadas = (ahora, ruta, uid, n) => Number.isInteger(n) && n >= 0 && (n === 0 || en(ahora, [...ruta, 'cmds', uid, claveDe(n - 1)]) !== null);
  /** Una orden de una en una, seguidas, y que se entienda. Si no, el árbitro se quedaría esperando la que falta. */
  function malaOrden(camino, antes, ahora) {
    const ruta = camino.slice(0, 3), [, , , que, uid, clave] = camino;
    if (que === 'cmds') {
      const orden = en(ahora, camino), n = Number(clave);
      if (camino.length !== 6 || !taller.motor().orden({ n, t: orden?.t, k: orden?.k })) return 'esa orden no se entiende';
      return mandadas(ahora, ruta, uid, n) ? null : 'falta una orden de antes';
    }
    if (que !== 'ack' && que !== 'out') return null;
    const dice = en(ahora, [...ruta, que, uid]);
    return Number.isInteger(dice?.t) && mandadas(ahora, ruta, uid, dice.n) ? null : 'dice que hay más órdenes de las que hay';
  }

  function porQueNo(auth, [camino, valor], antes, ahora) {
    const ruta = salaDe(camino);
    if (!ruta) return null;
    const B = batallas.get(ruta), mal = malaSala(camino, antes, ahora) ?? (valor === null ? null : B ? malaOrden(camino, antes, ahora) : null);
    if (mal) return mal;
    if (!B || valor === null) return null;
    const que = camino[3];
    if ((que === 'forfeit' || que === 'out') && !B.fin && now() - B.abierta < AJUSTES.abandonoMs) return 'es pronto para decir que se ha ido';
    if (que === 'snap' && copias) return 'las copias las hace el servidor';
    if (que === 'cmds' && valor.t <= (en(almacen.datos, [...camino.slice(0, 3), 'ack', auth.uid, 't']) ?? 0)) return 'una orden para el pasado';
    if (que === 'result' && (!B.fin || valor.w !== B.fin.w)) return `un final que no es (${valor.w}; es ${B.fin?.w ?? 'nadie aún'})`;
    if (que === 'meta' && !B.fin && (valor === 'ended' || valor.status === 'ended')) return 'no ha acabado';
    return null;
  }

  almacen.ganchos.push({
    antes(auth, sets, antes, ahora) {
      for (const set of sets) { const no = porQueNo(auth, set, antes, ahora); if (no) return `árbitro: ${no}`; }
      return null;
    },
    despues(auth, sets) {
      for (const [camino, valor] of sets) {
        const ruta = salaDe(camino);
        if (!ruta) continue;
        if (camino.length === 3 && valor === null) batallas.delete(ruta);
        else if ((camino.length === 3 || camino[3] === 'meta') && datosDe(ruta)?.meta?.status === 'playing') abre(ruta);
      }
    },
  });

  // ───────── un final que llega antes de que el servidor haya llegado ─────────

  const esperan = [];      // { B, sigue }
  /** Quien escribe su final mientras el servidor aún va por detrás espera a que llegue. */
  function espera(ruta) {
    const camino = ruta.split('/').filter(Boolean), B = camino[3] === 'result' ? batallas.get(salaDe(camino)) : null;
    if (!B || B.fin) return null;
    return new Promise((sigue) => { esperan.push({ B, sigue }); });
  }
  function despierta(B) {
    for (let i = esperan.length - 1; i >= 0; i--) if (esperan[i].B === B) esperan.splice(i, 1)[0].sigue();
  }

  // ───────── apagar y volver ─────────

  const fotoDe = (B) => ({
    ruta: B.ruta, version: taller.version(), fin: B.fin, raras: B.raras, copia: B.copia.id,
    asientos: B.asientos.map(({ dadas, baja, ido }) => ({ dadas, baja, ido })), motor: B.motor?.snapshot() ?? null,
  });
  function reponFoto(B, foto) {
    B.copia.id = foto.copia;
    B.raras = foto.raras;
    if (foto.fin) { B.fin = foto.fin; B.motor = null; return; }
    if (foto.version !== taller.version()) return;      // otro motor: se vuelve a jugar entera desde las órdenes, a ratos
    B.motor.restore(foto.motor);
    foto.asientos.forEach((asiento, i) => Object.assign(B.asientos[i], asiento));
  }

  return {
    espera,
    /** Un rato de trabajo. @returns {boolean} queda trabajo atrasado */
    sigue(hasta) {
      let falta = false;
      for (const B of [...batallas.values()]) {
        if (B.fin) {
          if (now() - B.fin.a > AJUSTES.trasAcabarMs) cierra(B);
        } else {
          try { falta = juega(B, hasta) || falta; } catch (error) { log.error(`royale: la batalla ${B.ruta}:`, error); acaba(B, null, 'sinAcabar'); }
        }
      }
      for (const { B } of [...esperan]) if (B.fin || !falta || !batallas.has(B.ruta)) despierta(B);
      return falta;
    },
    enJuego: () => [...batallas.values()].filter((B) => !B.fin).length,
    size: () => batallas.size,
    fotos: () => [...batallas.values()].map(fotoDe),
    repon(fotos) { for (const foto of fotos) if (datosDe(foto.ruta)) abre(foto.ruta, foto); },
    /** Para mirar en las pruebas y en las medidas. */
    batalla: (ruta) => batallas.get(ruta) ?? null,
  };

  function cierra(B) {
    batallas.delete(B.ruta);
    if (datosDe(B.ruta)?.meta?.status === 'playing') almacen.escribe(SERVIDOR, [[`${B.ruta}/meta/status`, 'ended']]);
  }
}
