// Clásicos · PARTIDA RÁPIDA (docs/CLASICOS.md §7): una cola por juego. Cada cual dice a qué variantes jugaría: una, otra o «me da igual» (las dos).
// Con cuatro que se entiendan, al momento; con dos o tres, a los 6 s de haberlos. Nunca hay bots ni se finge que se busca.
//
//   tb_queue { state: 'searching', game, variants, since, waiting: { classic: 2, calc: 0 } }     `waiting`: cuánta OTRA gente jugaría a cada una
//   tb_queue { state: 'out', reason }      left · replaced (otra pestaña) · not_allowed · mode_off · tables_full.   Al encontrar mesa llega el `tb_room`
import { S2C } from '../../../shared/clasicos/online.js';

export function createQueue(hub) {
  const { ctx } = hub;
  /** Con cuántas personas se empieza sin esperar más, y las que se sientan como mucho: las de siempre en ese juego (cartas, 4; ajedrez, 2). */
  const fullOf = (game) => hub.games[game].seats.usual;
  /** @type {Map<string, { key: string, userId: number, conn: object, game: string, variants: string[], since: number }>} */
  const queue = new Map();
  /** Quien buscaba al actualizarse el juego: vuelve a la cola solo si se conecta a tiempo. key → { game, variants, since, savedAt } */
  const expected = new Map();
  /** juego → temporizador que corre desde que hay dos que se entienden */
  const timers = new Map();

  const tell = (conn, data) => hub.send(conn, { t: S2C.queue, now: ctx.now(), ...data });
  const out = (conn, reason) => tell(conn, { state: 'out', reason });
  const inGame = (game) => [...queue.values()].filter((entry) => entry.game === game).sort((a, b) => a.since - b.since);
  const takers = (list, variant) => list.filter((entry) => entry.variants.includes(variant));
  const searching = (entry) => {
    const others = inGame(entry.game).filter((other) => other !== entry);
    return { state: 'searching', game: entry.game, variants: entry.variants, since: entry.since, waiting: Object.fromEntries(hub.variantsOf(entry.game).map((variant) => [variant, takers(others, variant).length])) };
  };
  const notifyAll = (game, except = null) => { for (const entry of inGame(game)) if (entry !== except) tell(entry.conn, searching(entry)); };

  /** Antes de juntarlos: fuera quien ya no puede (pestaña cerrada, cuenta borrada, sin permiso) o ya juega en otro sitio. */
  function clean(game) {
    for (const { key, conn, userId } of inGame(game)) {
      const user = ctx.services.users.getById(userId);
      if (!conn.open || !user) queue.delete(key);
      else if (user.onlinePermission !== 'all') leave(key, 'not_allowed');
      else if (hub.seats.has(key) || hub.sitsElsewhere(key)) leave(key, 'left');
    }
  }
  /** El grupo más grande que se puede hacer; a igual tamaño, el de quien más lleva esperando y, si a todos les da igual, la normal. */
  function bestGroup(game) {
    const list = inGame(game);
    return hub.variantsOf(game).map((variant) => ({ variant, group: takers(list, variant).slice(0, fullOf(game)) }))
      .reduce((best, one) => (one.group.length > best.group.length || (one.group.length === best.group.length && one.group[0]?.since < best.group[0]?.since) ? one : best));
  }
  /** Hace las mesas que se puedan de `min` personas como poco, y deja corriendo el tiempo de las que esperan. */
  function form(game, min) {
    clean(game);
    for (;;) {
      const { variant, group } = bestGroup(game);
      if (group.length < min) break;
      for (const { key } of group) queue.delete(key);
      seat(game, variant, group);
    }
    schedule(game);
  }
  function seat(game, variant, group) {
    let room = null;
    try {
      const adapter = hub.games[game], config = hub.configWith(adapter, adapter.config.defaults(), hub.extras[game]?.quick?.(variant) ?? { watch: false });
      room = hub.createTable({ game, config, quick: true, hostKey: group[0].key });
      const players = group.map(({ key, conn, userId }) => Object.assign(hub.addMember(room, ctx.services.users.getById(userId), key, { sits: true }), { conn, connected: true }));
      hub.startWith(room, players);
    } catch (err) {
      if (err.code !== 'tables_full') ctx.log.error('Clásicos: no se ha podido empezar una partida rápida:', err);
      if (room) hub.closeRoom(room, 'broken');
      for (const { conn } of group) out(conn, err.code === 'tables_full' ? 'tables_full' : 'left');
    }
  }
  function schedule(game) {
    const enough = bestGroup(game).group.length >= 2;
    if (enough === timers.has(game)) return;
    if (!enough) { timers.get(game).cancel(); timers.delete(game); return; }
    timers.set(game, hub.later(hub.timings.queueMs, () => { timers.delete(game); form(game, 2); notifyAll(game); }));
  }

  /** Entra en la cola. Si ya estaba, se queda en su puesto y cambia lo que pedía. */
  function join(conn, { game, variants }, since = ctx.now()) {
    expected.delete(conn.key);
    hub.gameFor(game, conn);
    const user = hub.freshUser(conn);
    hub.assertAllowed(user, 'quick');
    hub.assertOn(game);
    hub.releaseSeat(conn.key, { keepQueue: true });
    const mine = queue.get(conn.key), entry = { key: conn.key, userId: user.id, conn, game, variants, since: mine?.game === game ? mine.since : since };
    if (mine && mine.conn !== conn) out(mine.conn, 'replaced');
    queue.set(conn.key, entry);
    if (mine && mine.game !== game) { schedule(mine.game); notifyAll(mine.game); }
    tell(conn, searching(entry));                 // antes de juntarlos: es la respuesta a esta petición
    form(game, fullOf(game));
    notifyAll(game, entry);
  }
  /** @returns {boolean} si estaba en la cola */
  function leave(key, reason = 'left') {
    expected.delete(key);
    const entry = queue.get(key);
    if (!entry) return false;
    queue.delete(key);
    out(entry.conn, reason);
    schedule(entry.game);
    notifyAll(entry.game);
    return true;
  }
  /** Vuelve a la cola quien buscaba partida al actualizarse el juego. */
  function rejoin(conn) {
    const entry = expected.get(conn.key);
    if (!entry) return;
    try { join(conn, entry, entry.since); } catch (err) { out(conn, err.code === 'locked' ? 'mode_off' : 'not_allowed'); }      // mientras tanto le han quitado el permiso o el profe lo ha apagado
  }
  const plain = ({ key, game, variants, since, savedAt }, now) => ({ key, game, variants, since, savedAt: savedAt ?? now });

  return {
    join, leave, rejoin, size: () => queue.size, out: (conn) => out(conn, 'left'),
    statusOf(key) { const entry = queue.get(key); return entry ? { game: entry.game, variants: entry.variants, since: entry.since } : null; },
    leaveAll(reason, off = () => true) {
      for (const [key, { game }] of [...queue]) if (off(game)) leave(key, reason);
      for (const [key, { game }] of [...expected]) if (off(game)) expected.delete(key);
    },
    /** Se ha cerrado su conexión: fuera, sin tiempo de gracia. */
    dropConnection(conn) {
      const entry = queue.get(conn.key);
      if (entry?.conn !== conn) return;
      queue.delete(conn.key);
      schedule(entry.game);
      notifyAll(entry.game);
    },
    clear() { queue.clear(); expected.clear(); timers.clear(); },
    pack: (now) => [...queue.values(), ...[...expected].map(([key, entry]) => ({ key, ...entry }))].map((entry) => plain(entry, now)),
    unpack(list, oldest) { for (const { key, ...entry } of list) if (entry.savedAt >= oldest && hub.games[entry.game]) expected.set(key, entry); },
    waitBack(ms) { if (expected.size) hub.later(ms, () => expected.clear()); },
  };
}
