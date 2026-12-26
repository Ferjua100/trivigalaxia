// Guías (docs/GUIAS.md): cuáles tiene cada cuenta, cuál le acompaña y cómo se consiguen. Ninguno da ventaja: aquí no hay premios.
//
// Se consiguen en el momento (los eventos del juego llaman a settle y el guía viaja en `rewards.guides`) y al entrar, para lo que ya estaba
// hecho o llegó con otra versión del juego. settle mira lo que hay guardado, no lo que ha pasado: repetirlo no hace nada. Solo la temporada
// de Suspiro depende del momento, y por eso solo la abre terminar una partida.
// Lo que apague el profe no quita nada ni impide recibir lo ya ganado; solo se explica en la tarjeta (`blocked`).
import { ADVENTURE, levelFromXp } from '../../shared/constants.js';
import { CROSSWORDS } from '../../shared/crosswords.js';
import { DEFAULT_GUIDE, GUIDES, findGuide, isHalloween } from '../../shared/guides.js';
import { gameDay } from '../lib/dates.js';
import { errors } from '../lib/errors.js';

/** Terminar una partida de cualquiera de los tres juegos, solo, en línea o en clase. */
const FINISHED = ['game_end', 'crossword_done', 'crossword_online', 'classic_end'];
const TRIGGERS = [...FINISHED, 'level_up', 'adventure_level'];
const BEFORE = ':antes';
const EARNED = GUIDES.filter(({ obtain }) => obtain.type !== 'free' && obtain.type !== 'coins');

/** @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, registry: any, services: any }} ctx */
export default function createGuidesService(ctx) {
  const { db } = ctx;
  const sql = {
    owned: db.prepare('SELECT guide_id AS id, source, seen_at AS seenAt FROM owned_guides WHERE user_id = ? ORDER BY acquired_at, guide_id'),
    add: db.prepare('INSERT INTO owned_guides (user_id, guide_id, source, acquired_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING'),
    see: db.prepare('UPDATE owned_guides SET seen_at = ? WHERE user_id = ? AND guide_id = ? AND seen_at IS NULL'),
    choose: db.prepare('UPDATE users SET equipped_guide = ?, updated_at = ? WHERE id = ?'),
    // crucigramas de cada mapa; ni los diarios ('d-…') ni los enviados ('s-…')
    maps: db.prepare(`SELECT COUNT(*) FROM crossword_plays WHERE user_id = ? AND stars > 0 AND play GLOB '[a-z][a-z]*-[0-9][0-9]'
      GROUP BY substr(play, 1, length(play) - 3) ORDER BY 1 DESC`).pluck(),
    onTime: db.prepare("SELECT COUNT(*) FROM crossword_plays WHERE user_id = ? AND play BETWEEN 'd-0' AND 'd-9~' AND on_time = 1").pluck(),
    bosses: db.prepare('SELECT pack_id FROM adventure_progress WHERE user_id = ? AND level = ? AND stars >= 1').pluck(),
  };
  const seasonOpen = () => isHalloween(gameDay(ctx.now()));
  const levelOf = (user) => levelFromXp(user.xp).level;
  const bossesOf = (userId) => sql.bosses.all(userId, ADVENTURE.levelsPerPlanet);

  /** ¿Cumple ya la condición? Por `obtain.type`. */
  const REACHED = {
    level: (user, { value }) => levelOf(user) >= value,
    maps: (user, { value }) => sql.maps.all(user.id).filter((n) => n >= CROSSWORDS.perMap).length >= value,
    dailyStreak: (user, { value, total }) => ctx.services.activity.getCounter(user.id, 'cw:daily_best') >= value || sql.onTime.get(user.id) >= total,
    bosses: (user, { value }) => bossesOf(user.id).length >= value,
    season: (user, obtain, finished) => finished && seasonOpen(),
  };

  /**
   * Da los que tenga ganados y le falten. Se puede repetir las veces que haga falta.
   * @param {{ finished?: boolean, before?: boolean }} [opts] finished: acaba de terminar una partida · before: ya lo tenía ganado (al entrar)
   * @returns {string[]} los nuevos
   */
  function settle(userId, { finished = false, before = false } = {}) {
    return ctx.tx(() => {
      const mine = new Set(sql.owned.all(userId).map(({ id }) => id));
      const missing = EARNED.filter(({ id }) => !mine.has(id));
      const user = missing.length ? ctx.services.users.getById(userId) : null;
      if (!user) return [];
      return missing.filter(({ id, obtain }) => REACHED[obtain.type](user, obtain, finished) && grant(userId, id, obtain.type + (before ? BEFORE : ''))).map(({ id }) => id);
    });
  }

  /**
   * Ha terminado una partida en línea que no da para premio, y por eso no hay evento. Si fallara, se queda sin el guía y nada más: lo que
   * esté cobrando quien llama, en la misma transacción, sigue adelante.
   */
  function finished(userId) {
    try {
      return settle(userId, { finished: true });
    } catch (err) {
      ctx.log.error(`guías: no se ha podido dar al jugador ${userId} el que acaba de ganar:`, err);
      return [];
    }
  }
  /** El que lleva ahora, para ponerlo al día en una sala. undefined si la cuenta ya no está. */
  const worn = (userId) => (userId === null ? undefined : ctx.services.users.getById(userId)?.equipped.guide);

  /** Lo apunta como suyo. false si ya lo tenía. */
  const grant = (userId, id, source) => sql.add.run(userId, id, source, ctx.now()).changes > 0;
  const owns = (userId, id) => id === DEFAULT_GUIDE || sql.owned.all(userId).some((row) => row.id === id);

  /** Los que aún no se le han celebrado, todos juntos: { ids, before }; null si no hay. `before`: alguno le estaba esperando al entrar. */
  function pending(userId) {
    const fresh = sql.owned.all(userId).filter(({ id, seenAt }) => seenAt === null && findGuide(id));
    return fresh.length ? { ids: fresh.map(({ id }) => id), before: fresh.some(({ source }) => source.endsWith(BEFORE)) } : null;
  }

  /** Ya se le han celebrado. Repetirlo, o decir uno que no tiene, no hace nada. */
  function markSeen(userId, ids) {
    return ctx.tx(() => {
      for (const id of ids) sql.see.run(ctx.now(), userId, id);
      return { pending: pending(userId) };
    });
  }

  function requireGuide(id) {
    const guide = findGuide(id);
    if (!guide) throw errors.notFound('Ese guía no existe.');
    return guide;
  }

  /** Elige quién le acompaña. @returns {{ equipped: object }} */
  function choose(userId, id) {
    const { name, hint } = requireGuide(id);
    return ctx.tx(() => {
      if (!owns(userId, id) && !ctx.services.access.opensAll(userId)) throw errors.locked(`${name} todavía no está contigo. ${hint}.`);
      sql.choose.run(id, ctx.now(), userId);
      sql.see.run(ctx.now(), userId, id);
      return { equipped: ctx.services.users.getById(userId).equipped };
    });
  }

  /** Lo que lleva hecho: { current, target, text }. En lo que tiene dos caminos, la barra es la del que va más adelantado. */
  const PROGRESS = {
    level: (user, { value }) => ({ current: levelOf(user), target: value, text: `Nivel ${levelOf(user)} de ${value}` }),
    // En crucigramas, que se mueve cada día, y no en mapas. Los de los mapas más adelantados.
    maps(user, { value }) {
      const current = sql.maps.all(user.id).slice(0, value).reduce((sum, n) => sum + n, 0), target = value * CROSSWORDS.perMap;
      return { current, target, text: `${current} de ${target} crucigramas` };
    },
    dailyStreak(user, { value, total }) {
      const streak = ctx.services.crosswords?.records(user.id)?.dailyStreak ?? 0, days = sql.onTime.get(user.id);
      return { ...(streak / value >= days / total ? { current: streak, target: value } : { current: days, target: total }), text: `${streak} de ${value} seguidos · ${days} de ${total} en total` };
    },
    bosses(user, { value }) { const n = bossesOf(user.id).length; return { current: n, target: value, text: `${n} de ${value} jefes` }; },
    coins: (user, { price }) => ({ current: Math.min(user.coins, price), target: price, text: `${Math.min(user.coins, price)} de ${price} monedas` }),
  };

  /** Por qué no se puede conseguir ahora, según lo que el profe tenga apagado; null si se puede. */
  function blockedBy(user, { type, value }) {
    const { control, crosswordContent } = ctx.services;
    const off = (reason, what) => ({ reason, message: `Ahora no se puede: tu profe ha apagado ${what}.` });
    if ((type === 'maps' || type === 'dailyStreak') && !(control.isModeOn('crosswords') && crosswordContent?.available)) return off('crosswords_off', 'los crucigramas');
    if (type !== 'bosses') return null;
    if (!control.isModeOn('adventure')) return off('adventure_off', 'la Campaña');
    const won = bossesOf(user.id);
    return won.length + control.activePacks().filter(({ id }) => !won.includes(id)).length < value ? off('packs_off', 'los planetas que te faltan') : null;
  }

  function view(user, guide, mine) {
    const { id, name, obtain, hint, openHint } = guide;
    const { access } = ctx.services, all = access.opensAll(user);
    const own = id === DEFAULT_GUIDE || mine.has(id), owned = own || all;
    const open = obtain.type === 'season' ? seasonOpen() : undefined;
    const blocked = owned ? null : blockedBy(user, obtain);
    return {
      id, name, ...access.field('owned', own, all), obtain, hint: open ? openHint : hint,
      ...(open !== undefined && { open }),
      ...(!own && PROGRESS[obtain.type] && { progress: PROGRESS[obtain.type](user, obtain) }),
      ...(obtain.type === 'coins' && { price: { currency: 'coins', amount: obtain.price }, canAfford: !owned && user.coins >= obtain.price }),
      ...(blocked && { blocked }),
    };
  }

  /** GET /api/guides. @param {object} user User interno */
  function list(user) {
    settle(user.id, { before: true });
    const mine = new Set(sql.owned.all(user.id).map(({ id }) => id));
    return { chosen: user.equipped.guide, pending: pending(user.id), guides: GUIDES.map((guide) => view(user, guide, mine)) };
  }

  /** Los que se venden, para la tienda. */
  function forSale(user) {
    const mine = new Set(sql.owned.all(user.id).map(({ id }) => id));
    return GUIDES.filter(({ obtain }) => obtain.type === 'coins').map((guide) => view(user, guide, mine));
  }

  /** Lo que cuesta, para services/shop.js (que cobra y llama a grant en la misma transacción). Lanza si no existe, ya lo tiene o no se vende. */
  function requireBuyable(userId, id) {
    const { name, obtain, hint } = requireGuide(id);
    if (owns(userId, id)) throw errors.alreadyOwned(`¡${name} ya está contigo!`);
    if (obtain.type !== 'coins') throw errors.locked(`${name} no se vende. ${hint}.`);
    return obtain.price;
  }

  for (const type of TRIGGERS) {
    ctx.services.events.on(type, (userId, data) => {
      const guides = settle(userId, { finished: FINISHED.includes(type) && !data?.expired });      // si la cierra el servidor por caducada, nadie la ha terminado
      return guides.length ? { guides } : undefined;
    }, { name: `guides:${type}` });
  }
  // Al entrar: GET /api/me da lo ya ganado y dice lo que queda por celebrar.
  ctx.registry.addMeNotice('guides', (user) => { settle(user.id, { before: true }); return pending(user.id); });

  return { settle, finished, worn, grant, owns, pending, markSeen, choose, list, forSale, requireBuyable };
}
