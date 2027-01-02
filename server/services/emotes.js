// Emotes (docs/EMOTES.md): cuáles tiene cada cuenta, los ocho de su rueda y cómo se consiguen. Ninguno da ventaja, ni monedas, ni logros.
//
// Se consiguen en el momento (los eventos del juego, y quien no pasa por ellos, llaman a settle y el emote viaja en `rewards.emotes`) y al
// entrar, para lo que ya estaba hecho. settle mira lo que hay GUARDADO, no lo que acaba de pasar: repetirlo no hace nada. Los de logros miran la
// medida del logro, no si está dado: uno escondido porque su modo está apagado no deja a nadie sin su emote.
// Los que aún no están dibujados no existen para nadie: ni se enseñan, ni se venden, ni salen en los cofres, ni se dan. Al dibujarlos (su marca
// en shared/emotes.js), quien ya cumpla los recibe al entrar. El del planeta del clan (`bandera`) espera además a que haya con qué ganarlo (MEASURE).
// Mandarlos en una sala es de realtime/lib/emotes.js.
import { levelFromXp } from '../../shared/constants.js';
import { CHEST_EMOTE_CHANCE, DEFAULT_WHEEL, DRAWN_EMOTES, EMOTES, WHEEL_SIZE, comoSeConsigue } from '../../shared/emotes.js';
import { parseJson } from '../db/index.js';
import { errors } from '../lib/errors.js';
import { ACHIEVEMENTS_BY_ID } from '../data/achievements.js';
import { GAME_EVENTS } from './events.js';

const BEFORE = ':antes';
const HELPED = 'ayuda';      // CONTROL.giftReasons: «Ayudar a los demás»
const HIDDEN_MS = 24 * 60 * 60_000;
const typeOf = (emote) => emote.obtain[0];
const isInitial = (emote) => typeOf(emote) === 'entrada';
const isSold = (emote) => typeOf(emote) === 'tienda';

/** Qué lo mueve: los eventos (o avisos internos) de su logro; las cartas y el nivel, el suyo; y lo de la clase, su propio nombre. */
const TRIGGERS = { logro: ([, id]) => ACHIEVEMENTS_BY_ID.get(id)?.events ?? [], cuenta: () => ['classic_end'], nivel: () => ['level_up'] };
const triggersOf = ({ obtain }) => (TRIGGERS[obtain[0]] ?? (([type]) => [type]))(obtain);

/** Los modos sin los que ahora no se puede conseguir, además de los que ya diga su logro. Basta con que uno esté apagado. */
const LOGRO_MODES = {
  'escalera-peldanos': ['ladder'], 'supervivencia-10': ['survival'], 'contrarreloj-10': ['timeattack'], 'repaso-limpio-10': ['review'], 'primer-nivel': ['adventure'], 'primer-jefe': ['adventure'], 'estrellas-30': ['adventure'],
  'cruci-primero': ['crosswords'], 'cruci-hechos': ['crosswords'], 'cruci-secretas': ['crosswords'], 'cruci-enviar': ['crosswords'], 'cruci-duo': ['crosswords', 'crosswords-online'], 'gran-viaje': ['board'], 'torneo-duelos': ['tournament'],
};
const MODE_NAMES = {
  ladder: 'la Escalera estelar', survival: 'la Supervivencia', timeattack: 'el Contrarreloj', review: 'el Repaso', adventure: 'la Campaña', crosswords: 'los crucigramas', 'crosswords-online': 'los crucigramas en línea',
  board: 'El Gran Viaje', tournament: 'el torneo', classics: 'los Clásicos', cards: 'La Última Carta', chess: 'el ajedrez',
};

/** @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, log: any, registry: any, services: any }} ctx */
export default function createEmotesService(ctx) {
  const { db } = ctx;
  const sql = {
    owned: db.prepare('SELECT emote_id AS id, source, seen_at AS seenAt FROM owned_emotes WHERE user_id = ? ORDER BY acquired_at, emote_id'),
    has: db.prepare('SELECT 1 FROM owned_emotes WHERE user_id = ? AND emote_id = ?').pluck(),
    add: db.prepare('INSERT INTO owned_emotes (user_id, emote_id, source, acquired_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING'),
    see: db.prepare('UPDATE owned_emotes SET seen_at = ? WHERE user_id = ? AND emote_id = ? AND seen_at IS NULL'),
    wheel: db.prepare('SELECT emote_wheel FROM users WHERE id = ?').pluck(),
    setWheel: db.prepare('UPDATE users SET emote_wheel = ?, updated_at = ? WHERE id = ?'),
    inClass: db.prepare('SELECT 1 FROM class_group_members WHERE user_id = ? LIMIT 1').pluck(),
    // Los de ahora, también fuera de plazo, y los de antes.
    homework: db.prepare(`SELECT (SELECT COUNT(*) FROM assignment_people WHERE user_id = @userId AND finished_at IS NOT NULL)
      + (SELECT COUNT(DISTINCT homework_id) FROM homework_attempts WHERE user_id = @userId AND finished_at IS NOT NULL)`).pluck(),
    reviewed: db.prepare("SELECT COUNT(*) FROM assignment_people WHERE user_id = @userId AND fixes IS NOT NULL AND fixes <> '[]'").pluck(),
    missions: db.prepare('SELECT COUNT(*) FROM clan_rewards WHERE user_id = @userId AND claimed_at IS NOT NULL').pluck(),      // con el premio de la misión, al recogerlo
    flown: db.prepare('SELECT COUNT(*) FROM assignment_people WHERE user_id = @userId AND goal_at IS NOT NULL').pluck(),      // 0 también vale: ese día ya no le cabían más monedas
    helped: db.prepare(`SELECT (SELECT COUNT(*) FROM teacher_gifts WHERE user_id = @userId AND reason = '${HELPED}') + (SELECT COUNT(*) FROM teacher_help_gifts WHERE user_id = @userId AND reason = '${HELPED}')`).pluck(),
  };

  /** Lo que lleva y lo que hace falta (`from`: desde dónde se cuenta, si no es desde 0), por la forma de conseguirlo. Lo que no está aquí no se gana solo (tienda, cofre) o todavía no se puede ganar (el planeta del clan). */
  const MEASURE = {
    logro: (user, [, id, tier], logros) => ({ current: logros.get(id).value, target: logros.get(id).targets[tier - 1] }),
    cuenta: (user, [, counter, n]) => ({ current: ctx.services.activity.getCounter(user.id, counter), target: n }),
    nivel: (user, [, n]) => ({ current: levelFromXp(user.xp).level, target: n, from: 1 }),
    deberes: (user, [, n]) => ({ current: sql.homework.get({ userId: user.id }), target: n }),
    repaso: (user, [, n]) => ({ current: sql.reviewed.get({ userId: user.id }), target: n }),
    globo: (user) => ({ current: sql.flown.get({ userId: user.id }), target: 1 }),
    clan: (user) => ({ current: sql.missions.get({ userId: user.id }), target: 1 }),
    ayudar: (user) => ({ current: sql.helped.get({ userId: user.id }), target: 1 }),
  };
  const isEarned = (emote) => Object.hasOwn(MEASURE, typeOf(emote));

  let shown, byId, byTrigger;
  /** Los que existen ya para los jugadores. Solo los tests la vuelven a llamar, para probar los que aún no están dibujados. */
  function setDrawn(emotes) {
    shown = emotes.filter((emote) => isInitial(emote) || isSold(emote) || typeOf(emote) === 'cofre' || isEarned(emote));
    byId = new Map(shown.map((emote) => [emote.id, emote]));
    byTrigger = new Map();
    for (const emote of shown.filter(isEarned)) for (const trigger of triggersOf(emote)) byTrigger.set(trigger, [...(byTrigger.get(trigger) ?? []), emote]);
  }
  setDrawn(DRAWN_EMOTES);

  /** El emote, si ya existe para los jugadores; si no, null. */
  const find = (id) => byId.get(id) ?? null;
  function requireEmote(id) {
    const emote = find(id);
    if (!emote) throw errors.notFound('Ese emote no existe.');
    return emote;
  }
  const idsOf = (userId) => new Set(sql.owned.all(userId).map(({ id }) => id));
  /** ¿Lo ha conseguido? Para contar. Para saber si lo puede USAR, has(). */
  const owns = (userId, id) => { const emote = find(id); return Boolean(emote) && (isInitial(emote) || (userId !== null && sql.has.get(userId, id) === 1)); };
  /** ¿Lo puede mandar? Sin cuenta (`userId` null), los de entrada; una cuenta de profe, todos. */
  const has = (userId, id) => owns(userId, id) || (find(id) !== null && userId !== null && ctx.services.access.opensAll(userId));
  /** Lo apunta como suyo. false si ya lo tenía. */
  const grant = (userId, id, source) => sql.add.run(userId, id, source, ctx.now()).changes > 0;

  /** Por dónde va en cada uno de esos: id → { current, target }. Los logros se miden todos a la vez. */
  function measure(user, emotes) {
    const logros = ctx.services.achievements.measure(user.id, emotes.filter((emote) => typeOf(emote) === 'logro').map(({ obtain }) => obtain[1]));
    return new Map(emotes.map(({ id, obtain }) => [id, MEASURE[obtain[0]](user, obtain, logros)]));
  }

  /**
   * Da los que tenga ganados y le falten. Se puede repetir las veces que haga falta.
   * @param {{ trigger?: string, before?: boolean }} [opts] trigger: solo los que puede mover eso (un evento, 'daily_rewards', 'deberes'…) · before: ya lo tenía ganado (al entrar)
   * @returns {string[]} los nuevos
   */
  function settle(userId, { trigger, before = false } = {}) {
    const candidates = trigger ? byTrigger.get(trigger) ?? [] : shown.filter(isEarned);
    if (!candidates.length) return [];
    return ctx.tx(() => {
      const mine = idsOf(userId), missing = candidates.filter(({ id }) => !mine.has(id));
      const user = missing.length ? ctx.services.users.getById(userId) : null;
      if (!user) return [];
      const at = measure(user, missing);
      return missing.filter((emote) => at.get(emote.id).current >= at.get(emote.id).target && grant(userId, emote.id, typeOf(emote) + (before ? BEFORE : ''))).map(({ id }) => id);
    });
  }

  /**
   * Para lo que no pasa por el bus de eventos (deberes, globo, un premio del profe, una lección…). Si fallara, se queda sin el emote hasta que
   * vuelva a entrar y nada más: lo que esté cobrando quien llama, en la misma transacción, sigue adelante.
   * @returns {{ emotes: string[] }|null} para juntarlo a los premios
   */
  function earned(userId, trigger) {
    try {
      const emotes = settle(userId, { trigger });
      return emotes.length ? { emotes } : null;
    } catch (err) {
      ctx.log.error(`emotes: no se ha podido dar al jugador ${userId} lo que acaba de ganar:`, err);
      return null;
    }
  }

  /** Los que aún no se le han celebrado, todos juntos: { ids, before }; null si no hay. `before`: alguno ya lo tenía ganado al entrar. */
  function pending(userId) {
    const fresh = sql.owned.all(userId).filter(({ id, seenAt }) => seenAt === null && find(id));
    return fresh.length ? { ids: fresh.map(({ id }) => id), before: fresh.some(({ source }) => source.endsWith(BEFORE)) } : null;
  }
  /** Ya se le han celebrado. Repetirlo, o decir uno que no tiene, no hace nada. */
  function markSeen(userId, ids) {
    return ctx.tx(() => {
      for (const id of ids) sql.see.run(ctx.now(), userId, id);
      return { pending: pending(userId) };
    });
  }

  // ───────────────────────── la rueda ─────────────────────────

  /** Sus ocho. Lo que ya no valga (se ha retirado, o solo lo tenía abierto por ser profe) deja su hueco a uno de entrada que no esté. */
  function wheel(userId) {
    const saved = parseJson(sql.wheel.get(userId), null);
    if (!Array.isArray(saved)) return [...DEFAULT_WHEEL];
    const kept = saved.slice(0, WHEEL_SIZE).map((id, i) => (typeof id === 'string' && saved.indexOf(id) === i && has(userId, id) ? id : null));
    const spare = DEFAULT_WHEEL.filter((id) => !kept.includes(id));
    return Array.from({ length: WHEEL_SIZE }, (_, i) => kept[i] ?? spare.shift());
  }
  /** Pone sus ocho. @param {string[]} ids en orden y sin repetir (lo mira la ruta) @returns {{ wheel: string[] }} */
  function setWheel(userId, ids) {
    for (const id of ids) {
      const emote = requireEmote(id);
      if (!has(userId, id)) throw errors.locked(`«${emote.name}» todavía no es tuyo. ${comoSeConsigue(emote)}.`);
    }
    sql.setWheel.run(ids.every((id, i) => id === DEFAULT_WHEEL[i]) ? null : JSON.stringify(ids), ctx.now(), userId);
    return { wheel: wheel(userId) };
  }

  // ───────────────────────── «No ver sus emotes» ─────────────────────────

  /**
   * De quién no quiere ver los emotes cada cual, durante un día: quien sale de la sala y vuelve, o coincide en otra, sigue sin verlos. Solo en la memoria, así que se
   * va al apagar el servidor: quién no aguanta a quién no se apunta en ninguna parte. Por la clave de su conexión: la cuenta o, en un invitado, su navegador.
   */
  const hidden = new Map();
  /** @returns {string[]} las claves de esas personas */
  function hiddenFrom(key) {
    const list = hidden.get(key) ?? new Map();
    for (const [other, until] of list) if (until <= ctx.now()) list.delete(other);
    if (!list.size) hidden.delete(key);
    return [...list.keys()];
  }
  function hide(key, other, on) {
    for (const one of [...hidden.keys()]) hiddenFrom(one);               // de paso, lo que ya haya caducado
    const list = hidden.get(key) ?? new Map();
    if (on) hidden.set(key, list.set(other, ctx.now() + HIDDEN_MS)); else if (list.delete(other) && !list.size) hidden.delete(key);
  }
  /** Esa cuenta se borra. */
  function forget(userId) {
    const key = `u${userId}`;
    hidden.delete(key);
    for (const one of [...hidden.keys()]) hide(one, key, false);
  }

  // ───────────────────────── mochila y tienda ─────────────────────────

  /** Por qué no se puede conseguir ahora, según lo que el profe tenga apagado; null si se puede. */
  function blockedBy({ obtain: [type, id] }) {
    const { control, crosswordContent } = ctx.services;
    const off = (reason, what) => ({ reason: `${reason}_off`, message: `Ahora no se puede: tu profe ha apagado ${what}.` });
    if (type === 'globo') return control.isGlobeOn() ? null : { reason: 'globe_off', message: 'Ahora no se puede: el globo de la clase está apagado.' };
    if (type === 'clan') return control.isClansOn() ? null : { reason: 'clans_off', message: 'Ahora no se puede: los clanes de clase están apagados.' };
    const logro = type === 'logro' ? ACHIEVEMENTS_BY_ID.get(id) : null;
    if (logro?.orModes?.every((one) => control.isModeOn(one))) return null;              // también se gana en otro juego que está encendido
    const modes = type === 'cuenta' ? ['classics', 'cards'] : type === 'logro' ? [...(logro.modes ?? []), ...(LOGRO_MODES[id] ?? [])] : [];
    const mode = modes.find((one) => !control.isModeOn(one)) ?? (modes.includes('crosswords') && !crosswordContent?.available ? 'crosswords' : null);
    return mode ? off(mode, MODE_NAMES[mode]) : null;
  }
  const textOf = ([type], { current, target }) => (type === 'nivel' ? `Nivel ${current} de ${target}` : `${current} de ${target}`);

  /** Cómo está ese emote para esa persona. El nombre y lo demás los tiene el cliente en shared/emotes.js. */
  function view(user, emote, mine, at) {
    const { access } = ctx.services, { id, obtain } = emote;
    const own = isInitial(emote) || mine.has(id), owned = own || access.opensAll(user);
    const step = own ? null : at.get(id), progress = step && { current: Math.min(step.current, step.target), target: step.target, text: textOf(obtain, step) };
    const blocked = owned || isSold(emote) ? null : blockedBy(emote);
    return {
      id, ...access.field('owned', own, access.opensAll(user)),
      ...(progress && { progress }),
      ...(isSold(emote) && { price: { currency: 'coins', amount: obtain[1] }, canAfford: !owned && user.coins >= obtain[1] }),
      ...(blocked && { blocked }),
    };
  }
  /** El que tiene más cerca de los que se ganan jugando y ahora se pueden ganar: el que va más adelantado y, si empatan, el que pide menos. */
  function nearestOf(views, at) {
    const open = views.filter(({ owned, progress, blocked }) => !owned && progress && !blocked).map(({ id }) => ({ id, from: 0, ...at.get(id) }));
    const left = ({ current, target }) => target - current, done = ({ current, target, from }) => (current - from) / (target - from);
    return open.sort((a, b) => done(b) - done(a) || left(a) - left(b))[0]?.id ?? null;
  }

  /**
   * GET /api/emotes. Los de la clase, solo a quien está en una (o ya los tiene), y nunca en el recuento.
   * @param {object} user User interno
   */
  function list(user) {
    settle(user.id, { before: true });
    const mine = idsOf(user.id), inClass = user.isTeacher || sql.inClass.get(user.id) === 1;
    const visible = shown.filter(({ id, clase }) => !clase || inClass || mine.has(id));
    const at = measure(user, visible.filter((emote) => isEarned(emote) && !mine.has(emote.id)));
    const views = visible.map((emote) => view(user, emote, mine, at)), counted = visible.filter(({ clase }) => !clase);
    return {
      wheel: wheel(user.id), emotes: views, nearest: nearestOf(views, at), pending: pending(user.id),
      count: { owned: counted.filter((emote) => isInitial(emote) || mine.has(emote.id)).length, total: counted.length },
    };
  }

  /** Los que se venden, para la tienda. */
  function forSale(user) {
    const mine = idsOf(user.id);
    return shown.filter(isSold).map((emote) => ({ name: emote.name, rarity: emote.rarity, ...view(user, emote, mine, new Map()) }));
  }
  /** Lo que cuesta, para services/shop.js (que cobra y llama a grant en la misma transacción). Lanza si no existe, ya lo tiene o no se vende. */
  function requireBuyable(userId, id) {
    const emote = requireEmote(id);
    if (owns(userId, id)) throw errors.alreadyOwned(`¡«${emote.name}» ya es tuyo!`);
    if (!isSold(emote)) throw errors.locked(`«${emote.name}» no se vende. ${comoSeConsigue(emote)}.`);
    return emote.obtain[1];
  }

  /** Además de lo de siempre, uno que le falte: el de los cofres o uno de los de la tienda. Si ya los tiene todos, ni se sortea. @returns {object|null} el emote, ya suyo */
  function fromChest(userId, chest, rng) {
    const mine = idsOf(userId), pool = shown.filter((emote) => (isSold(emote) || typeOf(emote) === 'cofre') && !mine.has(emote.id));
    if (!pool.length || !rng.chance(CHEST_EMOTE_CHANCE[chest.type] ?? 0)) return null;
    const emote = rng.pick(pool);
    grant(userId, emote.id, 'cofre');
    return emote;
  }

  // Todos los eventos que pueden mover alguno de los 50, dibujado o no: cada vez se mira solo lo que ya existe y le falta.
  for (const type of new Set(EMOTES.filter(isEarned).flatMap(triggersOf))) {
    if (GAME_EVENTS.includes(type)) ctx.services.events.on(type, (userId) => { const emotes = settle(userId, { trigger: type }); return emotes.length ? { emotes } : undefined; }, { name: `emotes:${type}` });
  }
  // Al entrar: GET /api/me da lo ya ganado y dice lo que queda por celebrar.
  ctx.registry.addMeNotice('emotes', (user) => { settle(user.id, { before: true }); return pending(user.id); });

  return { find, has, owns, grant, settle, earned, pending, markSeen, wheel, setWheel, hide, hiddenFrom, forget, list, forSale, requireBuyable, fromChest, setDrawn };
}
