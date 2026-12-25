// Ayudas de los crucigramas (docs/CRUCIGRAMAS.md §6.12): objetos que se ganan jugando, se guardan en la cuenta y se gastan.
// Qué da cada fuente y cada cuánto está en shared/crosswords.js (HELP_SOURCES); aquí se guardan, se gastan y se apuntan.
// Todo lo que entra pasa por grant(): la misma cosa no paga dos veces (clave usuario + fuente + ref) y lleva los topes del día.
import { HELPS, HELP_IDS, HELP_RULES, HELP_SOURCES, barHelp } from '../../shared/crosswords.js';
import { addDays, gameDay, weekdayOf } from '../lib/dates.js';
import { AppError, errors } from '../lib/errors.js';
import { createRng } from '../lib/rng.js';
import { emptyRewards } from './rewards.js';

/** Contador (user_counters) de crucigramas terminados por primera vez, sean de mapa, diarios o de un amigo: mueve la barra. */
export const BAR_COUNTER = 'cw:bar';
/** Fuentes que no están en HELP_SOURCES porque su lote no es fijo. */
const OTHER_SOURCES = ['mission', 'achievement', 'teacher', 'wheel', 'shop'];
const CHEST_KINDS = HELP_IDS.filter((kind) => kind !== 'word'); // un cofre nunca trae un Susurro
const NAMES = Object.freeze({ letter: 'Linternas', column: 'Llaves', sweep: 'Escobas', word: 'Susurros de Lumi' });

function assertLot(lot) {
  const ok = lot && typeof lot === 'object' && Object.entries(lot).every(([kind, qty]) => HELP_IDS.includes(kind) && Number.isInteger(qty) && qty >= 0);
  if (!ok) throw new TypeError(`ayudas: lote no válido ${JSON.stringify(lot)}`);
}

/** @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, services: any }} ctx */
export default function createCrosswordHelpsService(ctx) {
  const { db } = ctx;
  const sql = {
    bag: db.prepare('SELECT kind, qty FROM crossword_helps WHERE user_id = ?'),
    add: db.prepare('INSERT INTO crossword_helps (user_id, kind, qty) VALUES (?, ?, ?) ON CONFLICT (user_id, kind) DO UPDATE SET qty = qty + excluded.qty'),
    spend: db.prepare('UPDATE crossword_helps SET qty = qty - 1 WHERE user_id = ? AND kind = ? AND qty > 0'),
    logged: db.prepare('SELECT 1 FROM crossword_help_log WHERE user_id = ? AND source = ? AND ref = ?'),
    log: db.prepare('INSERT INTO crossword_help_log (user_id, source, ref, day, lot, created_at) VALUES (?, ?, ?, ?, ?, ?)'),
    since: db.prepare('SELECT lot FROM crossword_help_log WHERE user_id = ? AND source = ? AND day >= ?').pluck(),
  };
  const today = () => gameDay(ctx.now());

  /** Las que tiene guardadas, siempre con las cuatro claves. */
  function bag(userId) {
    const out = Object.fromEntries(HELP_IDS.map((kind) => [kind, 0]));
    for (const row of sql.bag.all(userId)) out[row.kind] = row.qty;
    return out;
  }

  /** Gasta una. Va dentro de la transacción de quien llama: si algo falla después, vuelve sola. Lanza 'no_help' si no le queda. */
  function spend(userId, kind) {
    if (!HELP_IDS.includes(kind)) throw new TypeError(`ayuda no válida: ${kind}`);
    if (!sql.spend.run(userId, kind).changes) throw new AppError('no_help', `No te quedan ${NAMES[kind]}. ¡Mira cómo conseguir más!`, 400, { kind });
  }

  /** Veces que ha pagado esa fuente desde ese día (por defecto, hoy), y cuántas ayudas en total. */
  function givenSince(userId, source, day = today()) {
    const lots = sql.since.all(userId, source, day).map((lot) => JSON.parse(lot));
    return { times: lots.length, helps: lots.reduce((sum, lot) => sum + Object.values(lot).reduce((a, b) => a + b, 0), 0) };
  }
  const monday = () => { const day = today(); return addDays(day, 1 - weekdayOf(day)); };

  /** ¿Ha llegado esa fuente a su tope del día o de la semana? */
  function isSpent(userId, source) {
    const { perDay, perWeek } = HELP_SOURCES[source] ?? {};
    return Boolean((perDay && givenSince(userId, source).times >= perDay) || (perWeek && givenSince(userId, source, monday()).times >= perWeek));
  }

  // Quien quiere saber todo lo que se gana mientras hace algo (logros y envíos incluidos): ver collect().
  const watchers = [];

  /**
   * Da un lote de ayudas. Idempotente por (jugador, fuente, ref): repetir la llamada no paga otra vez.
   * @param {number} userId
   * @param {string} source una de HELP_SOURCES, o 'mission' | 'achievement' | 'teacher' | 'shop' (con su lote)
   * @param {string|number} ref lo que la ha dado: 'pirata-07', 'd-2027-01-15', el id del envío…
   * @param {Record<string, number>} [lot] por defecto, el de HELP_SOURCES
   * @returns {Record<string, number>|null} lo que ha entrado de verdad; null si ya estaba pagado, si ya no da más hoy o esta semana o si no cabe nada
   */
  function grant(userId, source, ref, lot = HELP_SOURCES[source]?.lot) {
    if (!Object.hasOwn(HELP_SOURCES, source) && !OTHER_SOURCES.includes(source)) throw new TypeError(`ayudas: fuente no válida ${source}`);
    assertLot(lot);
    const key = String(ref);
    return ctx.tx(() => {
      if (sql.logged.get(userId, source, key)) return null;
      if (isSpent(userId, source)) return null;
      const have = bag(userId);
      const given = {};
      for (const kind of HELP_IDS) {
        const qty = Math.min(lot[kind] ?? 0, HELP_RULES.max - have[kind]);
        if (qty > 0) { sql.add.run(userId, kind, qty); given[kind] = qty; }
      }
      sql.log.run(userId, source, key, today(), JSON.stringify(given), ctx.now());
      if (!Object.keys(given).length) return null;
      for (const watcher of watchers) if (watcher.userId === userId) watcher.won.push({ source, ref: key, lot: given });
      return given;
    });
  }

  /**
   * Hace `fn` y dice además qué ayudas ha ganado ese jugador mientras tanto, vengan de donde vengan.
   * @returns {{ value: any, won: Array<{ source: string, lot: Record<string, number> }> }}
   */
  function collect(userId, fn) {
    const watcher = { userId, won: [] };
    watchers.push(watcher);
    try {
      const value = fn();
      // Un logro o un envío que falla a medias se deshace solo: lo que dio ya no está apuntado, y no se cuenta.
      return { value, won: watcher.won.filter(({ source, ref }) => sql.logged.get(userId, source, ref)).map(({ source, lot }) => ({ source, lot })) };
    } finally {
      watchers.splice(watchers.indexOf(watcher), 1);
    }
  }

  /** ¿Ha terminado algún crucigrama? Solo a quien juega a esto le salen ayudas en los cofres. */
  const plays = (userId) => ctx.services.activity.getCounter(userId, BAR_COUNTER) > 0;

  /** La barra de «cada N crucigramas»: { at, every, next }. */
  function bar(userId) {
    const { every } = HELP_SOURCES.bar;
    const done = ctx.services.activity.getCounter(userId, BAR_COUNTER);
    return { at: done % every, every, next: barHelp((Math.floor(done / every) + 1) * every) };
  }

  /** Suma un crucigrama a la barra y da la ayuda si toca. */
  function advanceBar(userId) {
    const done = ctx.services.activity.incrCounter(userId, BAR_COUNTER);
    const kind = barHelp(done);
    if (kind) grant(userId, 'bar', `done:${done}`, { [kind]: 1 });
  }

  /** Lo que añade un cofre recién abierto (services/chests.js); null si no le toca. */
  function fromChest(userId, chest, rng = createRng()) {
    const many = HELP_SOURCES.chest[chest.type] ?? 0;
    if (!many || !plays(userId)) return null;
    const lot = {};
    for (let i = 0; i < many; i += 1) { const kind = rng.pick(CHEST_KINDS); lot[kind] = (lot[kind] ?? 0) + 1; }
    return grant(userId, 'chest', chest.id, lot);
  }

  // ───────────────────────── tienda ─────────────────────────

  const buyLeft = (userId) => Math.max(0, HELP_RULES.buyPerDay - givenSince(userId, 'shop').times);

  /**
   * Compra una ayuda con monedas. Repetir con el mismo `requestId` (doble clic, reintento) no cobra otra vez.
   * @returns {{ bag: object, buyLeft: number, rewards: object, wallet: object }} Lanza 'not_enough_coins' o 'conflict' (buy_limit, bag_full)
   */
  function buy(userId, kind, requestId) {
    const { wallet, events, users, control } = ctx.services;
    control.assertMode('crosswords');
    return ctx.tx(() => {
      let rewards = emptyRewards();
      if (!sql.logged.get(userId, 'shop', requestId)) {
        if (!buyLeft(userId)) throw errors.conflict(`Hoy ya has comprado ${HELP_RULES.buyPerDay} ayudas. ¡Mañana puedes comprar más!`, { reason: 'buy_limit' });
        if (bag(userId)[kind] >= HELP_RULES.max) throw errors.conflict(`Ya no te caben más ${NAMES[kind]}. ¡Gasta alguna!`, { reason: 'bag_full' });
        const { price } = HELPS[kind];
        wallet.spendCoins(userId, price, `shop:help:${kind}`);
        grant(userId, 'shop', requestId, { [kind]: 1 });
        rewards = events.emit('purchase', userId, { kind: 'help', id: kind, currency: 'coins', price, qty: 1 });
      }
      return { bag: bag(userId), buyLeft: buyLeft(userId), rewards, wallet: users.getWallet(userId) };
    });
  }

  // ───────────────────────── cómo conseguir más ─────────────────────────

  /**
   * Las formas de conseguir ayudas, de la más cercana a la más lejana; las que ya no dan más hasta otro día, detrás; la tienda, la última.
   *   lot: lo que da (null si es al azar o depende) · left: cuánto falta (crucigramas, días o lo que pida la misión; null si no se cuenta)
   *   done: por hoy o por esta semana ya no da más
   */
  function ways(user) {
    const { crosswords, missions, control, groups, daily } = ctx.services;
    const near = crosswords.nearest(user.id);
    const progress = bar(user.id);
    const wheel = daily?.wheelHelps(user.id);
    const spent = (source) => isSpent(user.id, source);
    const fixed = (source, extra) => ({ source, lot: HELP_SOURCES[source].lot, left: null, done: false, ...extra });
    const canOnline = user.onlinePermission !== 'off';
    const out = [
      !plays(user.id) && !sql.logged.get(user.id, 'welcome', 'welcome') && fixed('welcome', { left: 1 }),
      fixed('bar', { lot: { [progress.next]: 1 }, left: progress.every - progress.at }),
      near.daily && fixed('daily', { left: 1, done: spent('daily') }),
      fixed('secret', { left: 1, done: spent('secret') }),
      near.map && fixed('map', near.map),
      near.daily && fixed('streak', { left: near.streakLeft }),
      ...(missions?.withHelps(user.id) ?? []).map((m) => ({ source: 'mission', id: m.id, name: m.name, lot: m.reward.helps, left: m.target - m.progress, done: m.claimed })),
      canOnline && control.isModeOn('crosswords-online') && fixed('online', { left: 1, done: spent('online') }),
      canOnline && fixed('sent', { done: spent('sent') }),
      { source: 'achievement', lot: { word: 1 }, left: null, done: false },
      { source: 'chest', lot: null, left: null, done: spent('chest') },
      wheel && { source: 'wheel', ...wheel, left: null },
      groups?.ofStudent(user.id).length > 0 && { source: 'teacher', lot: null, left: null, done: false },
    ].filter(Boolean);
    const far = (way) => (way.done ? 10_000 : 0) + (way.left ?? 1000);
    return [...out.sort((a, b) => far(a) - far(b)), { source: 'shop', lot: null, left: null, done: buyLeft(user.id) === 0 }];
  }

  /** GET /api/crosswords/helps. */
  const status = (user) => ({ bag: bag(user.id), bar: bar(user.id), buyLeft: buyLeft(user.id), ways: ways(user) });

  return { bag, spend, grant, givenSince, collect, plays, bar, advanceBar, fromChest, buyLeft, buy, status };
}
