// TriviGalaxia — el aviso de DÍA NUEVO (los días que ha venido y sus premios) que llegó del servidor y aún no se ha enseñado.
//
// `newDay` viene una sola vez al día, en la primera respuesta (docs/API.md §3), y quien entra ya no cae siempre en el inicio del
// Trivial: puede pasar por la elección de juego o ir a un enlace. Se guarda en el dispositivo hasta que se enseña de verdad.
//
//   keepNewDay(store, me)                       lo pasa de store.meta a este dispositivo. No enseña nada
//   peekNewDay(store, me)                       { nd, day, celebrated? } | null: el que toca enseñar. No lo da por visto
//   markNewDay(me, entrada, premiosPorVer)      ya se ha visto

const DAY_KEY = 'tg:inicio:dia';                 // último día de juego celebrado en este dispositivo, por jugador
const PENDING_KEY = 'tg:inicio:dia-pendiente';   // aviso de día nuevo que llegó del servidor pero aún no se ha enseñado
const readJson = (key) => { try { return JSON.parse(localStorage.getItem(key) ?? 'null'); } catch { return null; } };
const writeJson = (key, v) => { try { if (v == null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)); } catch { /* modo privado */ } };

export function keepNewDay(store, me) {
  const meta = store.get('meta') ?? {};
  const day = meta.day ?? me.streak?.lastDay ?? null;
  const fresh = meta.newDay ?? store.get('newDay') ?? null;
  if (meta.newDay) store.set('meta', { ...meta, newDay: null });
  if (store.get('newDay')) store.set('newDay', null);
  if (fresh && day) writeJson(PENDING_KEY, { uid: me.id, day, nd: fresh });
  return day;
}

/**
 * Aviso de día nuevo que toca enseñar: el de GET /api/me (o el que dejó el login) o, si se perdió, uno mínimo
 * reconstruido una vez al día. NO lo da por visto: el aviso del servidor se guarda como pendiente (localStorage) hasta
 * que la celebración se enseña de verdad (markNewDay), así no se pierde si el niño sale de inicio antes de verla.
 * @returns {{ nd: object, day: string, celebrated?: boolean } | null}
 */
export function peekNewDay(store, me) {
  const day = keepNewDay(store, me);
  const pending = readJson(PENDING_KEY);
  if (pending && pending.uid === me.id && pending.day === day && pending.nd) {
    // Los días, los de ahora: el aviso pudo guardarlo la versión 13, que contaba los seguidos
    const days = me.streak?.current ?? 1;
    return { ...pending, nd: { streak: days, previousStreak: days - 1, rewards: pending.nd.rewards } };
  }
  if (pending && (pending.uid !== me.id || pending.day !== day)) { if (pending.uid === me.id) writeJson(PENDING_KEY, null); }
  const seen = readJson(DAY_KEY) ?? {};
  // el aviso se consumió en otra petición (p. ej. al entrar): se celebra igualmente, una vez al día
  if (day && seen[me.id] !== day && me.streak?.lastDay === day) {
    return { day, nd: { streak: me.streak.current ?? 1, rewards: null } };
  }
  return null;
}
/** La celebración ya se ha visto: `rewardsLeft` = premios de esos días que aún faltan por enseñar (o null). */
export function markNewDay(me, entry, rewardsLeft = null) {
  const seen = readJson(DAY_KEY) ?? {};
  writeJson(DAY_KEY, { ...seen, [me.id]: entry.day });
  writeJson(PENDING_KEY, rewardsLeft ? { uid: me.id, day: entry.day, nd: { ...entry.nd, rewards: rewardsLeft }, celebrated: true } : null);
}
