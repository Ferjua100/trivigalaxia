// Operation Royale · LAS MONEDAS (docs/ROYALE.md §6). El juego hace cada cosa al momento y manda sus órdenes con la partida; aquí se repiten con el mismo código
// (server/royale/motor.js, que sale de royale/casa/servidor.js) sobre lo que había guardado, y lo que vale es lo de aquí: las cartas, los cofres, los trofeos y el monedero.
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { add, div, half, mul, sub, twice } from '../../../shared/clasicos/calculo.js';
import { ORDENES, PAQUETE, esOtra, problema } from '../../../shared/royale/contrato.js';
import { esObjeto, problemaDe } from '../../../shared/partida-guardada.js';
import { errors } from '../../lib/errors.js';
import { NOMBRES, crearMotor, huellaDe, ponSuyo, suyo } from '../../royale/motor.js';

let motor = null;
/** Las monedas de muestra de un profe: con ellas compra y mejora delante de la clase. Las de su cuenta ni se enseñan ni se tocan. */
const DE_MUESTRA = 5000;
/** Se hace la primera vez que alguien juega: son unos 20 ms. */
export const elMotor = () => (motor ??= crearMotor(JSON.parse(readFileSync(new URL(`../../../public${PAQUETE.contenido}`, import.meta.url), 'utf8'))));

/** La misma cuenta que en los Clásicos, para que al profe le cuente como la misma: operación del juego → la suya. */
const SUYAS = {
  mul: ({ a, b }) => mul(a, b), mlx: ({ a, b }) => mul(a, b), div: ({ dividend, divisor }) => div(dividend, divisor), add: ({ a, b }) => add(a, b), sub: ({ a, b }) => sub(a, b),
  men: ({ kind, n }) => ({ double: () => twice(n), half: () => half(n), times10: () => mul(n, 10), times100: () => mul(n, 100), plus9: () => add(n, 9), minus9: () => sub(n, 9) })[kind]?.(),
};

/** Las órdenes que son haber jugado, para «Última partida». Las demás son abrir el juego, comprar, abrir cofres, mejorar o cobrar. */
const JUGAR = new Set(['batalla', 'abandono', 'entreno', 'reto', 'daily.complete', 'tutorial.onPracticeEnd', 'touchdown.finishMatch', 'touchdown.settleAbandoned', 'touchdown.coachBoard.answer']);
/** Y las que son haberla terminado, para el clan de la clase (shared/clan.js, gameOf). Las que se abandonan, no; lo de en línea lo avisa encargos.js al acabar la batalla. */
const ACABAR = { batalla: 'batalla', 'touchdown.finishMatch': 'touchdown', entreno: 'entreno', reto: 'reto', 'daily.complete': 'diario', 'tutorial.onPracticeEnd': 'practica' };

const entero = (n, max = Number.MAX_SAFE_INTEGER) => Number.isSafeInteger(n) && n >= 0 && n <= max;
const mal = (reason) => errors.validation('Esa partida no se puede guardar.', { reason });

/** Lo que llega: la partida sola, o con sus órdenes y sus cuentas. */
export const deSobre = (dato) => (esObjeto(dato) && esObjeto(dato.save) ? dato.save : dato);

/**
 * `esperas(userId)`: 'off' si su profe ha quitado las esperas de los cofres · `encargos`: lo que el servidor tiene que dar (royale/encargos.js) ·
 * `alCobrar(userId, que, partida)`: se ha cobrado un encargo
 */
export function crearOrdenes(ctx, { esperas, encargos, alCobrar = () => {} }) {
  const { db } = ctx;
  const sql = {
    lee: db.prepare('SELECT * FROM royale_cuentas WHERE user_id = ?'),
    nace: db.prepare('INSERT INTO royale_cuentas (user_id, semilla, nace, estado, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (user_id) DO NOTHING'),
    pon: db.prepare('UPDATE royale_cuentas SET hechas = ?, mates = ?, t = ?, jugado = ?, estado = ?, updated_at = ? WHERE user_id = ?'),
    cero: db.prepare('UPDATE royale_cuentas SET nace = ?, estado = ?, updated_at = ? WHERE user_id = ?'),
    partida: db.prepare('SELECT save FROM royale_saves WHERE user_id = ?').pluck(),
  };
  const VACIO = JSON.stringify({ dia: null, hoy: 0, debe: 0, ultima: 0, bien: 0, pagos: {}, dados: {} });
  function fila(userId) {
    const now = ctx.now();
    if (!sql.lee.get(userId)) sql.nace.run(userId, randomBytes(12).toString('hex'), now, VACIO, now);
    return sql.lee.get(userId);
  }
  /** Cuánto tiene y cuánto puede ganar: siempre lo de la cuenta en este momento. */
  function alDia(userId, estado) {
    const { wallet, access } = ctx.services, web = wallet.gameCoinsRemaining(userId);
    return Object.assign(estado, { saldo: wallet.balance(userId).coins, web, profe: access.opensAll(userId) });
  }
  const cuenta = (f, estado) => ({ hechas: f.hechas, mates: f.mates, ahora: ctx.now(), estado, ...(f.user_id && conEncargos(encargos.faltan(f.user_id))) });
  const conEncargos = (faltan) => faltan.length > 0 && { encargos: faltan };

  /** Apunta las cuentas contestadas: las que están bien se pueden pagar en la batalla, y todas van al seguimiento del profe. */
  function apunta(userId, f, estado, mates) {
    const { classics, users } = ctx.services, level = users.requireById(userId).grade;
    for (const c of mates) {
      if (!esObjeto(c) || !entero(c.m) || c.m <= f.mates) continue;
      f.mates = c.m;
      if (typeof c.k !== 'string' || c.k.length > 60) continue;
      const r = elMotor().corrige(c.k, typeof c.d === 'string' ? c.d : null);
      if (!r) { if (c.ok === true) estado.bien++; continue; }      // las que no son una operación suelta (un problema, una serie) se cuentan, pero no se pueden comprobar
      if (r.ok) estado.bien++;
      const op = SUYAS[c.k.split(':')[0]]?.(r.datos);
      if (!op || op.result !== r.resultado) continue;
      const { fact = null, ...resto } = op, ms = Number(c.ms);
      classics.noteCalc(userId, { skill: op.skill, key: op.key, fact: op.a === 1 || op.b === 1 ? null : fact, level, op: { ...resto, ...(fact && { fact }), level }, ok: r.ok, late: c.d == null, ms: Number.isFinite(ms) ? Math.min(600_000, Math.max(0, ms)) : 0 });
    }
    classics.collect(userId);      // los logros ya están en la cuenta: se ven al volver a la web
    estado.bien = Math.min(estado.bien, 500);
  }

  function paga(userId, { n, por }) {
    const { rewards, wallet } = ctx.services;
    if (n < 0) return void wallet.spendCoins(userId, -n, `shop:royale:${por}`.slice(0, 80));
    const { coins } = rewards.grant(userId, { coins: n }, { reason: 'royale', gameCoins: true });
    if (coins !== n) throw new Error(`royale: la caja dice ${n} y la cuenta ${coins}`);      // se ha mirado el tope justo antes: no puede pasar
  }

  /** Las órdenes que faltan, en orden, cada una sobre lo suyo de la anterior. Cambia `f` y `estado`; devuelve lo suyo. */
  function repite(userId, f, estado, save, ordenes, mio) {
    let anterior = null;
    const texto = JSON.stringify(save), cofres = esperas(userId);      // los cofres sin espera los pone el profe, no la partida
    for (const o of ordenes) {
      if (!esObjeto(o) || !entero(o.n) || o.n <= f.hechas) continue;
      if (o.n !== f.hechas + 1 || !NOMBRES.has(o.nombre) || !Array.isArray(o.args) || !entero(o.t) || !esObjeto(o.antes) || !Array.isArray(o.sobran)) throw mal('una orden que no vale');
      if (problemaDe({ version: 1, args: o.args }, { version: 1, nodos: 4000, profundidad: 10, texto: 400, clave: 80 }, [])) throw mal('una orden que no vale');
      const ahora = ctx.now(), t = Math.min(Math.max(o.t, f.t, f.nace, ahora - ORDENES.atraso), ahora + ORDENES.adelanto), antes = { ...JSON.parse(texto), ...o.antes };
      for (const k of o.sobran) if (!Object.hasOwn(o.antes, k)) delete antes[k];
      ponSuyo(antes, mio);
      if (esObjeto(antes.settings)) antes.settings = { ...antes.settings, chestTimers: cofres };
      const why = problema(antes);
      if (why) throw mal(why);
      // un encargo es el que hay aquí apuntado, diga lo que diga la orden
      const que = o.nombre === 'encargo' ? encargos.uno(userId, o.args[0]?.id) : null;
      mio = ordena(userId, estado, antes, mio, { nombre: o.nombre, args: o.nombre === 'encargo' ? [que, o.args[1] ?? null] : o.nombre === 'chests.setTimersMode' ? [cofres] : o.args, t, dado: `${f.semilla}:${o.n}` });
      if (que) cobrado(userId, f, que, antes);
      f.hechas = o.n; f.t = t; if (JUGAR.has(o.nombre)) f.jugado = Math.max(f.jugado ?? 0, t);
      const tipo = Object.hasOwn(ACABAR, o.nombre) ? ACABAR[o.nombre] : null, resumen = esObjeto(o.args[0]) ? o.args[0] : {};
      // un reto que era el desafío del día son dos órdenes seguidas de la misma partida
      if (tipo && !(tipo === 'diario' && anterior === 'reto')) ctx.services.events.emit('royale_end', userId, { tipo, linea: false, gana: resumen.result === 'win', rendida: resumen.reason === 'surrender' });
      anterior = tipo;
    }
    return mio;
  }

  /** Una orden sobre `antes`, con sus monedas. → lo suyo, después */
  function ordena(userId, estado, antes, mio, orden) {
    const tenia = JSON.stringify(mio);
    alDia(userId, estado); estado.webHoy = estado.web;
    const copia = structuredClone(estado);
    try {
      const { movimientos } = elMotor().ordena(antes, estado, orden);
      mio = suyo(antes);
      for (const m of movimientos) paga(userId, m);
    } catch (e) {      // un fallo del juego: esa orden no cuenta, y el ordenador se queda con lo de aquí
      if (movido(userId, copia)) throw e;
      ctx.log?.warn?.({ err: e, orden: orden.nombre }, 'royale: una orden no ha salido'); mio = JSON.parse(tenia); for (const k of Object.keys(estado)) delete estado[k]; Object.assign(estado, copia);
      ponSuyo(antes, mio);
    }
    delete estado.webHoy;
    return mio;
  }
  function cobrado(userId, f, que, partida) {
    encargos.hecho(que.id);
    if (que.tipo === 'batalla') f.jugado = Math.max(f.jugado ?? 0, que.t);
    try { alCobrar(userId, que, partida); } catch (error) { ctx.log?.error?.({ err: error }, 'royale: lo de después de cobrar una batalla'); }      // la tabla de la clase: no vale perder por eso la partida
  }
  /** Los encargos que el juego no ha pedido a tiempo (se cerró, o alguien no quiere apuntarse una derrota). */
  function cobraViejos(userId, f, estado, save, mio) {
    for (const que of encargos.viejos(userId)) {
      const antes = ponSuyo(structuredClone(save), mio);
      mio = ordena(userId, estado, antes, mio, { nombre: 'encargo', args: [que, null], t: Math.max(ctx.now(), f.t), dado: `${f.semilla}:encargo:${que.id}` });
      cobrado(userId, f, que, antes);
    }
    return mio;
  }
  const movido = (userId, { saldo }) => ctx.services.wallet.balance(userId).coins !== saldo;

  return {
    /** Para abrir el juego. Sin partida guardada, la primera, ya hecha: el servidor y el ordenador parten de la misma. */
    abre(userId) {
      if (ctx.services.access.opensAll(userId)) return { cuenta: { ...cuenta({ hechas: 0, mates: 0 }, { ...alDia(userId, JSON.parse(VACIO)), saldo: DE_MUESTRA }), semilla: 'profe' }, nueva: elMotor().deProfe(ctx.now()) };      // todo abierto, y no se apunta nada
      const f = fila(userId), estado = alDia(userId, JSON.parse(f.estado));
      return { cuenta: { ...cuenta(f, estado), semilla: f.semilla }, ...(sql.partida.get(userId) === undefined && { nueva: elMotor().nueva(f.nace) }) };
    },
    /** Dentro de la transacción en la que se guarda. @returns {{ save: object, mas: object }} */
    une(userId, dato) {
      const save = deSobre(dato), f = fila(userId), estado = alDia(userId, JSON.parse(f.estado)), guardada = sql.partida.get(userId), habia = guardada === undefined ? elMotor().nueva(f.nace) : JSON.parse(guardada);
      if (guardada !== undefined && esOtra(habia, save)) throw mal('es otra partida');      // vaciarla a mano no vale
      const lista = (x, max) => (x === undefined || dato === save ? [] : Array.isArray(x) && x.length <= max ? x : (() => { throw mal('demasiadas órdenes'); })());
      const ordenes = lista(dato.ordenes, ORDENES.max).filter((o) => !(entero(o?.n) && o.n <= f.hechas)), pocas = ordenes.slice(0, ORDENES.deUnaVez);
      apunta(userId, f, estado, lista(dato.mates, ORDENES.mates));
      let mio = repite(userId, f, estado, save, pocas, suyo(habia));
      if (ordenes.length === pocas.length) mio = cobraViejos(userId, f, estado, save, mio);
      const suya = huellaDe(save);
      ponSuyo(save, mio); save.wallet = { gold: 0, gems: 0 };      // el monedero es el de la cuenta: en la partida no va
      const quedan = ordenes.length > pocas.length, igual = quedan || huellaDe(save) === suya;
      alDia(userId, estado);
      encargos.limpia(userId);
      const { saldo, web, profe, ...apuntado } = estado;
      sql.pon.run(f.hechas, f.mates, f.t, f.jugado, JSON.stringify(apuntado), ctx.now(), userId);
      return { save, mas: { cuenta: cuenta(f, estado), ...(quedan && { quedan }), ...(!igual && { corrige: suyo(save) }) } };
    },
    /** Como si no hubiera jugado nunca, menos lo que ya se le ha pagado (`pagos`), que no se paga otra vez, y lo que se le debe. Las órdenes siguen contando por donde iban. → la partida nueva */
    deCero(userId) {
      const f = fila(userId), now = ctx.now();
      encargos.olvida(userId);
      sql.cero.run(now, JSON.stringify({ ...JSON.parse(f.estado), dados: {}, bien: 0 }), now, userId);
      return elMotor().nueva(now);
    },
    /** Para lo que ya estaba guardado y llega otra vez. */
    sigue(userId) { const f = fila(userId); return { cuenta: cuenta(f, alDia(userId, JSON.parse(f.estado))) }; },
  };
}
