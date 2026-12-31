// Clásicos · AJEDREZ · TORNEO · LOS PREMIOS (docs/TORNEO-AJEDREZ.md §12): se pagan una sola vez, al entrar en `ceremony`, cada persona en su transacción.
//
//   const prizes = createPrizes({ ctx });                  (vale el hub entero: solo se mira `ctx`)
//   prizes.pay(tournamentId, { champion, silver, bronze }) → Map(userId → `you.prize`), con `rewards` colgando: Map(userId → lo de services/rewards.js,
//                                                            con los niveles y logros que hayan saltado, para showRewards()).
//       `you.prize` = { coins, xp, finish, cup, place, why } (tests/torneo-ajedrez-forma.js):
//         coins, xp   lo que se ha llevado por el torneo (lo de cada partida ya lo pagó su mesa) · finish  ha jugado 2 partidas de verdad o más
//         cup         la Copa ha pagado · place  1 Copa, 2 plata, 3 bronce, o null: va a la vitrina aunque no pague
//         why         por qué no se ha cobrado algo: 'games' (le faltan partidas de verdad) · 'day' (ya ha cobrado hoy lo que se puede) ·
//                     'people' (la Copa, si no han jugado de verdad 4 personas) · null
//       El segundo dato es el podio que ya ha enseñado el torneo (`tour.champion` y `tour.medals`). Si no se da, vale el que ya esté apuntado en
//       chess_tournament_players (`place`); y si no hay ninguno, se saca de las partidas: la final, su cortita y medals() de las reglas.
//       `champion: null`: se ha terminado sin final; no hay Copa ni medallas, y lo de terminar se paga igual.
//   prizes.shown(tournamentId, userId) → `you.prize` de quien ya cobró (al volver a entrar, o tras un reinicio), sin dar nada. null si aún no.
//
// Pagar una sola vez: el puesto, `paid` y lo que se cobra van en la misma transacción, y solo se da algo al pasar `paid` de 0 a cobrado. Pedirlo otra
// vez, ahora o tras un reinicio, devuelve lo que ya se dio (a quien no cobró nada se le vuelve a mirar: no hay nada que repetir). Quien falta ese día cobra igual. Lo que no hace: ni cierra el torneo (`state`, `finished_at` de
// chess_tournaments son de store.js) ni apunta otra partida en `activity`: la de cada mesa ya cuenta.
import { PAID, PLACES, PRIZES } from '../../../shared/clasicos/ajedrez/torneo-online.js';
import { emptyRewards, mergeRewards } from '../../services/rewards.js';

const REMEMBERED = 24;
/** Los contadores de sus dos logros (data/achievements.js): torneos terminados y cobrados · Copas ganadas en uno de esos, si han jugado de verdad cuatro personas (pague o no la Copa). */
export const COUNTERS = Object.freeze({ finish: 'cl:chess:tours', cup: 'cl:chess:cups' });

/** Lo que se enseña, sabiendo qué tocaba y qué se ha cobrado. `enough`: han jugado de verdad bastantes personas para que la Copa pague. */
export function prizeOf({ finish, place, paid, enough }) {
  const champion = place === PLACES.gold, cup = paid === PAID.cup;
  return {
    coins: (paid >= PAID.finish ? PRIZES.finishCoins : 0) + (cup ? PRIZES.cupCoins : 0), xp: paid >= PAID.finish ? PRIZES.finishXp : 0, finish, cup, place,
    why: !finish ? 'games' : paid === PAID.none ? 'day' : champion && !cup ? (enough ? 'day' : 'people') : null,
  };
}

export function createPrizes({ ctx }) {
  const records = () => ctx.services.chessTournamentRecords;
  /** Torneo → lo que se dio: si se vuelve a pedir, se contesta lo mismo, con sus recompensas. */
  const given = new Map();

  /** Quién se lleva qué, y si la Copa puede pagar. */
  function rulesOf(data, podium) {
    const { champion = null, silver = null, bronze = [] } = podium ?? records().placed(data) ?? records().podium(data), real = records().realGames(data);
    const enough = [...real.values()].filter((n) => n >= PRIZES.real).length >= PRIZES.cupPeople;
    const placeOf = (id) => (champion === null ? null : id === champion ? PLACES.gold : id === silver ? PLACES.silver : bronze.includes(id) ? PLACES.bronze : null);
    return { enough, placeOf, finishOf: (id) => (real.get(id) ?? 0) >= PRIZES.real };
  }

  function payOne(id, kind, userId, { enough, placeOf, finishOf }) {
    const { activity, achievements, rewards } = ctx.services, today = records().paidToday(userId, kind);
    const finish = finishOf(userId), place = placeOf(userId), paysFinish = finish && today.finished < PRIZES.finishPerDay;
    const cupPaid = place === PLACES.gold && enough && paysFinish && today.cups < PRIZES.cupPerDay[kind], paid = cupPaid ? PAID.cup : paysFinish ? PAID.finish : PAID.none;
    if (!records().close(id, userId, { place, paid })) return null;
    const prize = prizeOf({ finish, place, paid, enough });
    // las monedas, por su lado: con la experiencia puede llegar un nivel, y lo suyo no es del torneo
    let got = prize.coins ? rewards.grant(userId, { coins: prize.coins }, { reason: PRIZES.reason, gameCoins: true }) : emptyRewards();
    if (prize.xp) got = mergeRewards(got, rewards.grant(userId, { xp: prize.xp }, { reason: PRIZES.reason }));
    if (paysFinish) activity.incrCounter(userId, COUNTERS.finish, 1);
    if (place === PLACES.gold && enough && paysFinish) activity.incrCounter(userId, COUNTERS.cup, 1);
    if (paysFinish) got = mergeRewards(got, achievements?.evaluateAll(userId));
    return { prize, rewards: got };
  }

  /** `you.prize` de quien ya está cerrado, leído de su fila. */
  function shownWith(id, userId, rules) {
    const row = records().rowOf(id, userId);
    return row && row.finishedAt !== null ? prizeOf({ finish: row.paid > PAID.none || rules.finishOf(userId), place: row.place, paid: row.paid, enough: rules.enough }) : null;
  }

  function pay(id, podium = null) {
    const out = Object.assign(new Map(), { rewards: new Map() });
    if (given.has(id)) return given.get(id);
    const data = records().read(id);
    if (!data) return out;
    let rules, failed = false;
    try {
      rules = rulesOf(data, podium);
    } catch (err) {
      ctx.log.error(`torneo de ajedrez ${id}: no se han podido contar los premios, y no se paga a nadie:`, err);
      return out;
    }
    for (const { id: userId } of data.players) {
      if (!ctx.services.users.getById(userId)) continue;
      try {
        const done = ctx.tx(() => payOne(id, data.tour.kind, userId, rules));
        if (done) { out.set(userId, done.prize); out.rewards.set(userId, done.rewards); } else { const prize = shownWith(id, userId, rules); if (prize) out.set(userId, prize); }
      } catch (err) {
        ctx.log.error(`torneo de ajedrez ${id}: no se han podido dar los premios al jugador ${userId}:`, err);      // a los demás sí
        failed = true;
      }
    }
    if (failed) return out;      // al volver a llamar se intenta otra vez con quien falta: por eso esta vez no se recuerda
    given.set(id, out);
    if (given.size > REMEMBERED) given.delete(given.keys().next().value);
    return out;
  }

  function shown(id, userId) {
    const data = records().read(id);
    return data ? shownWith(id, userId, rulesOf(data, null)) : null;
  }

  return { pay, shown };
}
