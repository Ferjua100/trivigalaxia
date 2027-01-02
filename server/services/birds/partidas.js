// Multiplica Birds · PARTIDAS: dar el número al empezar y cerrar una sola vez, con lo que el servidor puede comprobar (docs/BIRDS.md §6).
// Lo que no puede saber es si el nivel se ha ganado de verdad: el tiro ocurre en el navegador. Por eso hay topes, y por eso aquí no se cree nada más.
import { randomBytes } from 'node:crypto';
import { mul } from '../../../shared/clasicos/calculo.js';
import { candadosDe, cofrePorMotivo } from '../../../shared/birds/cofres.js';
import { FRASES_TOPE, NADA_PAGADO, pagar, tiempoMinimo } from '../../../shared/birds/economia.js';
import { DESAFIOS, GUARIDAS, LEGENDARIOS, MUNDOS, nivelPorId } from '../../../shared/birds/niveles.js';
import { corregir, endgameAbierto, mundoCompleto, nivelAbierto, queFalta, retoAbierto } from '../../../shared/birds/progreso.js';
import { errors } from '../../lib/errors.js';
import { parseJson } from '../../db/index.js';
import { emptyRewards, mergeRewards } from '../rewards.js';

const DIA = 86_400_000;
/** De reserva al entrar, para empezar niveles sin red. Se olvidan las más antiguas: `sinCerrar`, las empezadas y no acabadas; `cerradas`, las ya pagadas. */
export const NUMEROS = Object.freeze({ reserva: 5, sinCerrar: 150, cerradas: 400, duranMs: 30 * DIA });
/** Cuando lo que corta es el tope de toda la web (ECONOMY.dailyGameCoinCap) y no el de Birds. */
const FRASE_WEB = 'Hoy ya has ganado todas las monedas por jugar. Las estrellas y los cofres siguen contando.';
const SIN_FIN = Object.freeze(['torre', 'supervivencia']);
const NO_PAGA = Object.freeze({
  cerrado: 'Aquí aún no puedes ganar monedas.', cuentas: 'No hemos podido comprobar las multiplicaciones de esta partida, así que no suma monedas.',
  tiempo: 'Esta partida ha ido demasiado deprisa y no suma monedas.', profe: 'Con tu cuenta de profe está todo abierto: no se ganan monedas.',
});

/** La ficha de lo que se juega, o null si no existe: { mundo, preguntas: lo que pide corregir(), abierto(c), falta(c) } */
function ficha(tipo, id) {
  if (tipo === 'entrenar') return id === null ? { mundo: 1, abierto: () => true } : null;
  if (tipo === 'sinfin') return SIN_FIN.includes(id) ? { mundo: 9, abierto: (c) => endgameAbierto(c.estrellas), falta: (c) => queFalta(MUNDOS[7].final, c.estrellas) ?? MUNDOS[7].final } : null;
  if (tipo === 'nivel') { const l = nivelPorId(id); return l && { mundo: l.mundo, preguntas: l, nivel: l, abierto: (c) => nivelAbierto(id, c.estrellas), falta: (c) => queFalta(id, c.estrellas) }; }
  if (tipo !== 'reto') return null;
  const d = DESAFIOS.find((x) => x.id === id), g = GUARIDAS.find((x) => x.id === id), abierto = (c) => retoAbierto(id, c.estrellas, c.retos);
  if (d) return { mundo: 1, preguntas: d, desafio: d, abierto, falta: () => d.tras };
  if (!g && !LEGENDARIOS.some((x) => x.id === id)) return null;
  const final = MUNDOS[(g?.trasMundo ?? 8) - 1].final;
  return { mundo: 9, guarida: Boolean(g), abierto, falta: (c) => queFalta(final, c.estrellas) ?? final };
}

/** @param {any} ctx  @param {ReturnType<import('./cuenta.js').crearCuenta>} cuenta */
export function crearPartidas(ctx, cuenta) {
  const { db } = ctx;
  const sql = {
    add: db.prepare('INSERT INTO birds_runs (user_id, run, tipo, nivel, started_at) VALUES (?, ?, ?, ?, ?)'),
    get: db.prepare('SELECT tipo, nivel, started_at AS desde, closed_at AS cerrada, pago FROM birds_runs WHERE user_id = ? AND run = ?'),
    close: db.prepare('UPDATE birds_runs SET tipo = ?, nivel = ?, closed_at = ?, dura = ?, pago = ? WHERE user_id = ? AND run = ?'),
    played: db.prepare('SELECT started_at AS desde, dura FROM birds_runs WHERE user_id = ? AND closed_at IS NOT NULL AND dura > 0 ORDER BY started_at DESC'),
    forgetOld: db.prepare('DELETE FROM birds_runs WHERE user_id = ? AND closed_at IS NULL AND started_at < ?'),
    forgetMany: db.prepare('DELETE FROM birds_runs WHERE user_id = ? AND closed_at IS NULL AND run NOT IN (SELECT run FROM birds_runs WHERE user_id = ? AND closed_at IS NULL ORDER BY started_at DESC LIMIT ?)'),
    forgetClosed: db.prepare('DELETE FROM birds_runs WHERE user_id = ? AND closed_at IS NOT NULL AND run NOT IN (SELECT run FROM birds_runs WHERE user_id = ? AND closed_at IS NOT NULL ORDER BY closed_at DESC LIMIT ?)'),
  };

  function numero(userId, tipo = null, nivel = null) {
    const run = randomBytes(8).toString('hex');
    sql.add.run(userId, run, tipo, nivel, ctx.now());
    return run;
  }
  function limpia(userId) {
    sql.forgetOld.run(userId, ctx.now() - NUMEROS.duranMs);
    sql.forgetMany.run(userId, userId, NUMEROS.sinCerrar);
    sql.forgetClosed.run(userId, userId, NUMEROS.cerradas);
  }
  const reserva = (userId) => Array.from({ length: NUMEROS.reserva }, () => numero(userId));

  /**
   * ¿Cabe otra partida de `dura` entre `desde` y ahora? Juega una persona sola: lo que han durado, como poco, las partidas empezadas desde cualquier momento
   * tiene que caber desde entonces. Así valen las jugadas sin red y mandadas juntas, en cualquier orden, y no las de dos pestañas a la vez.
   */
  function cabe(userId, desde, dura) {
    const now = ctx.now();
    if (now - desde < dura) return false;
    let suma = dura;
    for (const x of sql.played.all(userId)) {                                 // de la más reciente a la más antigua
      suma += x.dura;
      if (now - Math.min(desde, x.desde) < suma) return false;
    }
    return true;
  }

  /** El número de una partida que empieza ahora. */
  function empezar(userId, { tipo, nivel }) {
    if (!ficha(tipo, nivel)) throw errors.notFound('Ese nivel no existe.');
    limpia(userId);
    return numero(userId, tipo, nivel);
  }

  /**
   * Cierra una partida y paga. Con un número ya cerrado, lo mismo que se contestó la primera vez, sin pagar otra.
   * Si algo no cuadra no es un error: no se paga, se dice por qué, y quien juega sigue jugando.
   * @param {object} r  { tipo, nivel, fin: 'gana'|'pierde'|'sale', estrellas, bote, respuestas: [{ a, b, dicho, falta?, candado?, ms? }], dificultad, tabla, enemigos, pajaros, objetos }
   * @returns {{ pago: object, reserva?: string[] }}  `reserva`: un número nuevo por el que se ha gastado
   */
  function cerrar(userId, run, r) {
    const fila = sql.get.get(userId, run);
    if (!fila) throw errors.notFound('Esa partida no es tuya o es demasiado antigua.', { reason: 'run' });
    if (fila.cerrada !== null) return { pago: parseJson(fila.pago) };
    if (fila.tipo !== null && (fila.tipo !== r.tipo || fila.nivel !== r.nivel)) throw errors.validation('Ese número es de otra partida.', { reason: 'otra' });
    const f = ficha(r.tipo, r.nivel);
    if (!f) throw errors.notFound('Ese nivel no existe.');
    const now = ctx.now(), c = cuenta.lee(userId), corregido = corregir(r.respuestas, f.preguntas, { dificultad: r.dificultad, tabla: r.tabla });
    const dura = tiempoMinimo(r.respuestas.length);
    let pago, jugado = 0;
    // cada pájaro sale de una multiplicación bien hecha: sin ninguna no se puede haber ganado
    if (!corregido.vale || (r.fin === 'gana' && !corregido.bien)) pago = nada('cuentas');
    else if (!cabe(userId, fila.desde, dura)) pago = nada('tiempo');
    else {
      jugado = dura;
      const cuentas = apuntaCuentas(userId, corregido.lista, r.respuestas);
      pago = f.abierto(c) ? paga(c, f, { ...r, run }, corregido) : { ...nada('cerrado', f.falta(c)), bien: corregido.bien, mal: corregido.mal };
      pago.rewards = mergeRewards(pago.rewards, cuentas);
      cuenta.guarda(c);
    }
    sql.close.run(r.tipo, r.nivel, now, jugado, JSON.stringify(pago), userId, run);
    return { pago, ...(fila.tipo === null && { reserva: [numero(userId)] }) };
  }

  /** `falta`: el primero que hay que superar antes. */
  const nada = (motivo, falta = null) => ({
    vale: false, motivo, falta, frase: falta ? `Para ganar monedas aquí, supera antes ${nivelPorId(falta) ? `el nivel ${falta}` : `«${DESAFIOS.find((d) => d.id === falta)?.nombre}»`}.` : NO_PAGA[motivo],
    monedas: 0, xp: 0, partes: [], tope: null, nuevo: false, algoNuevo: false, bien: 0, mal: 0, candados: { abiertos: [], parado: null }, cofres: [], adornos: [], rewards: emptyRewards(),
  });

  /** Cada multiplicación, al sitio donde la web cuenta el cálculo: la ve el profe en Seguimiento. Las de × 1 no son casillas de «La tabla entera»: en las cartas no salen. */
  function apuntaCuentas(userId, lista, dichas) {
    const { classics, users } = ctx.services;
    if (!classics) return null;
    const level = users.requireById(userId).grade;
    lista.forEach(({ a, b, ok }, i) => {
      const { fact, ...op } = mul(a, b);
      classics.noteCalc(userId, { skill: op.skill, key: op.key, fact: a === 1 || b === 1 ? null : fact, level, op: { ...op, level }, ok, late: dichas[i].dicho == null, ms: dichas[i].ms ?? 0 });
    });
    return classics.collect(userId);
  }

  function paga(c, f, r, { bien, mal, lista }) {
    const { rewards, events } = ctx.services, { userId } = c, id = r.nivel, { tipo } = r, seGuarda = tipo === 'nivel' || tipo === 'reto', gana = seGuarda && r.fin === 'gana';
    // un legendario o una guarida no tienen medallas; ganar un desafío es tener una al menos
    const estrellas = !gana || (tipo === 'reto' && !f.desafio) ? 0 : Math.max(1, r.estrellas), perfecto = gana && mal === 0 && bien > 0;
    const antes = tipo === 'nivel' ? { superado: id in c.estrellas, estrellas: c.estrellas[id] ?? 0 } : seGuarda ? { superado: id in c.retos || c.legendarios.includes(id) || c.guaridas.includes(id), estrellas: c.retos[id] ?? 0 } : NADA_PAGADO;
    const p = pagar({ tipo, gana, estrellas, bien, bote: r.bote, final: f.nivel?.final === true }, { antes, hoy: c.hoy }), cofres = [];
    if (gana) {
      cuenta.guardaNivel(c, id, p.pagado, perfecto);
      Object.assign(c, cuenta.lee(userId));            // con el nivel ya apuntado: su mundo puede haberse completado
    }
    const k = candadosDe(c.candados, { tipo, acabada: r.fin !== 'sale', bien }, p, c.armario);
    c.candados = k.estado; c.hoy = k.hoy;
    if (k.cofre) cofres.push(cuenta.daCofre(c, `partida:${r.run}`, { clase: k.cofre, mundo: f.mundo }));
    if (gana) for (const motivo of motivosDe(c, f, id)) cofres.push(cuenta.daCofre(c, motivo, { ...cofrePorMotivo(motivo), mundo: f.mundo }));
    const adornos = cuenta.daAdornos(c);
    cuenta.guarda(c);                                                          // antes de avisar: logros y misiones leen de aquí
    const monedas = rewards.grant(userId, { coins: p.monedas }, { reason: 'birds', gameCoins: true }), experiencia = rewards.grant(userId, { xp: p.xp }, { reason: 'birds' });
    const porWeb = monedas.coinsCapped === true;
    let racha = 0, seguidas = 0; const tablas = {}, propias = lista.filter((x) => !x.candado);
    for (const x of propias) { seguidas = x.ok ? seguidas + 1 : 0; racha = Math.max(racha, seguidas); if (x.ok) for (const t of new Set([x.a, x.b])) tablas[t] = (tablas[t] ?? 0) + 1; }
    const delJuego = mergeRewards(
      events.emit('birds_run', userId, { tipo, id, mundo: f.nivel?.mundo ?? null, gana, estrellas, nuevo: p.nuevo, algoNuevo: p.algoNuevo, perfecto, bien, mal, racha, tablas, jefe: gana ? f.nivel?.jefe ?? (f.guarida ? id : null) : null, enemigos: r.enemigos, pajaros: r.pajaros, objetos: r.objetos, acabada: r.fin !== 'sale' }),
      gana || adornos.length ? events.emit('birds_progress', userId, { adornos }) : null,
    );
    return {
      vale: true, motivo: null, falta: null, frase: porWeb ? FRASE_WEB : p.tope ? FRASES_TOPE[p.tope] : null,
      monedas: monedas.coins, xp: p.xp, partes: porWeb ? recorta(p.partes, monedas.coins) : p.partes, tope: porWeb ? 'web' : p.tope, nuevo: p.nuevo, algoNuevo: p.algoNuevo, bien, mal,
      candados: { abiertos: k.abiertos, parado: k.parado }, cofres: cofres.filter(Boolean), adornos, rewards: mergeRewards(monedas, experiencia, delJuego),
    };
  }

  /** Solo lo que se ha cobrado de verdad: las partes suman lo mismo que las monedas. */
  function recorta(partes, total) {
    return partes.map(({ que, monedas }) => { const da = Math.min(monedas, total); total -= da; return { que, monedas: da }; }).filter((x) => x.monedas);
  }

  /** Los cofres que trae esa victoria, aparte de los de candados. Cada motivo se cobra una vez: pedirlo otra no hace nada. */
  function motivosDe(c, f, id) {
    if (f.desafio) return c.retos[id] === 3 ? [`oro:${id}`] : [];
    if (!f.nivel) return [f.guarida ? `guarida:${id}` : `legendario:${id}`];
    const { final, mundo, granCofre } = f.nivel, out = [];
    if (final) out.push(`mundo:${mundo}`);
    if (final && MUNDOS.every((m) => m.id <= 8 || mundoCompleto(m.id, c.estrellas))) out.push('multiverso');
    if (granCofre) out.push(`secreto:${id}`);
    return out;
  }

  const deProfe = () => ({ pago: nada('profe') });
  return { empezar, cerrar, reserva, limpia, deProfe };
}
