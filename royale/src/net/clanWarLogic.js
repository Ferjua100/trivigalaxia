// Lógica pura de las GUERRAS DE CLANES (design/clan_wars/ARCHITECTURE.md §2, §5.3 y §7): semana y días de batalla, mazos de
// guerra (4 mazos de 8 cartas, ninguna carta repetida entre mazos), puntos, clasificación, premios y estado del botón de
// buscar. Sin Firebase ni DOM. Las reglas del servidor (tools/rules/clanWars.mjs) imponen lo que importa; esto es para el
// juego y las pantallas.
import { WEEK_MS, WEEK_OFFSET_MS, DAY_MS, WAR_BATTLE_MS, WAR_GRACE_MS, WAR_BATTLE_DAYS } from './clanConstants.js';
import { weekOf, dayOf } from './clanLogic.js';
import { cardMaxLevel } from '../cards/cardSystem.js';
import { buildAutoDeck, DECK_SIZE } from '../cards/deckSystem.js';
import { troopDef, defaultTroopId, troopMaxLevel, legacyTowerLevel } from '../battle/towerTroops.js';

export const WAR_DECKS = 4;
export const WAR_DECK_SIZE = DECK_SIZE;

export const WAR_DEFAULTS = {
  decks: WAR_DECKS, deckSize: WAR_DECK_SIZE, battlesPerDay: 4, battleDays: WAR_BATTLE_DAYS, graceMinutes: WAR_GRACE_MS / 60000,
  points: { win: 200, draw: 150, loss: 100, leave: 0 },
  minBattlesForChest: 1,
  rewards: [{ rank: 1, gold: 1000, gems: 20, chest: 'epic' }, { rank: 2, gold: 600, gems: 10, chest: 'magic' }, { rank: 3, gold: 400, gems: 5 }],
  restReward: { gold: 250 },
  claimLookbackWeeks: 4, winsLookbackWeeks: 52,
  search: { lonelyAfterSec: 60 },
};

/** Textos para la pantalla (español, para niños de 8 años). */
export const WAR_MESSAGES = {
  noClan: 'Únete a un clan para participar',
  oneClan: 'Hace falta otro clan en la clase para que haya guerra',
  rules: 'No se ha podido cargar la guerra. Prueba otra vez en un momento',
  weekend: 'La guerra ha terminado. La siguiente empieza el lunes',
  otherClan: 'Esta semana ya jugaste la guerra con otro clan. Con este clan podrás jugar desde el lunes',
  noDecks: 'Completa un mazo de guerra (8 cartas) para jugar',
  spent: 'Ya has jugado tus 4 batallas de guerra de hoy. ¡Bien hecho! Otro día podrás jugar más',
  offline: 'Sin conexión. Vuelve a intentarlo',
  deckUsed: 'Ese mazo ya lo has usado hoy',
  deckShort: 'A ese mazo le faltan cartas',
  lonely: 'Nadie de otro clan está buscando ahora mismo. Seguimos esperando…',
  ended: 'La guerra ha terminado por esta semana',
  changeClan: 'Si cambias de clan esta semana, tus puntos se quedan en el clan donde los ganaste y no podrás jugar más batallas de guerra hasta el lunes.',
  pendingScore: 'Tus puntos se guardarán cuando vuelva la conexión',
  noBattles: 'Juega al menos 1 batalla de guerra para ganar el cofre',
  noBattlesPast: 'No jugaste ninguna batalla en esta guerra, así que no hay cofre. ¡Juega en la próxima!',
  deckLocked: 'Este mazo ya se usó hoy. Podrás cambiarlo mañana.',
  cardLocked: 'Esa carta está en un mazo que ya se usó hoy. Podrás moverla mañana.',
  denied: 'No se pudo hacer. Prueba otra vez.',
};

/** Configuración de las guerras con valores por defecto (content.clanWars). */
export function warConfig(content) {
  const c = content?.clanWars || {};
  return { ...WAR_DEFAULTS, ...c, points: { ...WAR_DEFAULTS.points, ...(c.points || {}) }, restReward: { ...(c.restReward || WAR_DEFAULTS.restReward) },
    rewards: Array.isArray(c.rewards) && c.rewards.length ? c.rewards : WAR_DEFAULTS.rewards, search: { ...WAR_DEFAULTS.search, ...(c.search || {}) } };
}

// ------------------------------------------------------------------ tiempo
export const weekKey = (wk) => `w${wk}`;
export const weekStart = (wk) => wk * WEEK_MS + WEEK_OFFSET_MS;
/** Fin de los días de batalla de la semana wk (viernes 24:00 UTC). */
export const battleEnd = (wk) => weekStart(wk) + WAR_BATTLE_MS;
/** Desde cuándo se puede recoger el cofre de la semana wk (fin de las batallas + margen para puntuar la última). */
export const claimOpensAt = (wk) => battleEnd(wk) + WAR_GRACE_MS;

/**
 * Fase de la guerra en el instante now (hora del SERVIDOR). → { wk, day, phase: 'battle'|'rest', endsAt, nextWarAt, canBattle,
 * canScore, msLeft }. endsAt = fin de la fase (viernes 24:00 en días de batalla; lunes 00:00 en el descanso).
 * everyDay: SOLO pruebas con el emulador (?warEveryDay=1): todos los días son de batalla.
 */
export function warPhase(now, { everyDay = false } = {}) {
  const t = Number(now) || 0;
  const wk = weekOf(t);
  const end = battleEnd(wk); const next = weekStart(wk + 1);
  const battle = everyDay || t < end;
  const endsAt = battle && t < end ? end : next;
  return { wk, day: dayOf(t), phase: battle ? 'battle' : 'rest', endsAt, nextWarAt: next, canBattle: battle, canScore: everyDay || t < end + WAR_GRACE_MS, msLeft: Math.max(0, endsAt - t) };
}

/** «Quedan 2 días y 5 h» · «Quedan 3 h 20 min» · «Quedan 12 min» · «Queda menos de 1 min». */
export function countdownText(ms) {
  const min = Math.floor(Math.max(0, Number(ms) || 0) / 60000);
  if (min < 1) return 'Queda menos de 1 min';
  const d = Math.floor(min / 1440); const h = Math.floor((min % 1440) / 60); const m = min % 60;
  if (d >= 1) return `${d === 1 ? 'Queda 1 día' : `Quedan ${d} días`}${h ? ` y ${h} h` : ''}`;
  if (h >= 1) return `${h === 1 && !m ? 'Queda' : 'Quedan'} ${h} h${m ? ` ${m} min` : ''}`;
  return `${m === 1 ? 'Queda' : 'Quedan'} ${m} min`;
}

// ------------------------------------------------------------------ mazos de guerra
const emptyDecks = () => Array.from({ length: WAR_DECKS }, () => []);
const validCard = (id, cardsById) => { const c = cardsById?.[id]; return !!c && !c.token; };

/**
 * 4 mazos limpios: quita ids desconocidos, tokens, cartas que no se tienen y cualquier carta repetida en CUALQUIER mazo (se
 * queda en el primero). Sin cardsById solo comprueba la forma (textos, sin repetidas, 8 como mucho). No muta.
 */
export function normalizeWarDecks(decks, { cardsById = null, isOwned = null } = {}) {
  const out = emptyDecks(); const seen = new Set();
  const src = Array.isArray(decks) ? decks : [];
  for (let i = 0; i < WAR_DECKS; i++) {
    const d = Array.isArray(src[i]) ? src[i] : (src[i] && typeof src[i] === 'object' ? Object.values(src[i]) : []);
    for (const id of d) {
      if (typeof id !== 'string' || !id || seen.has(id) || out[i].length >= WAR_DECK_SIZE) continue;
      if (cardsById && !validCard(id, cardsById)) continue;
      if (isOwned && !isOwned(id)) continue;
      seen.add(id); out[i].push(id);
    }
  }
  return out;
}

export const isCompleteDeck = (d) => Array.isArray(d) && d.length === WAR_DECK_SIZE && new Set(d).size === WAR_DECK_SIZE;

/** Problemas de los mazos tal como están guardados: [{ deck, code: 'short'|'repeated'|'unowned', text }]. */
export function warDeckProblems(decks, { cardsById = {}, isOwned = () => true } = {}) {
  const out = []; const seen = new Map();
  const src = Array.isArray(decks) ? decks : [];
  for (let i = 0; i < WAR_DECKS; i++) {
    const d = Array.isArray(src[i]) ? src[i] : [];
    let bad = false; let rep = false;
    for (const id of d) {
      if (!validCard(id, cardsById) || !isOwned(id)) bad = true;
      if (seen.has(id)) rep = true; else seen.set(id, i);
    }
    if (bad) out.push({ deck: i, code: 'unowned', text: `El mazo ${i + 1} tiene una carta que no tienes` });
    if (rep) out.push({ deck: i, code: 'repeated', text: `El mazo ${i + 1} repite una carta de otro mazo` });
    if (d.length > 0 && d.length < WAR_DECK_SIZE) out.push({ deck: i, code: 'short', text: `Al mazo ${i + 1} le faltan ${WAR_DECK_SIZE - d.length} cartas` });
  }
  return out;
}

/** ¿En qué mazo de guerra está la carta? → índice o -1. */
export function warDeckOf(decks, cardId) {
  for (let i = 0; i < WAR_DECKS; i++) if ((decks?.[i] || []).includes(cardId)) return i;
  return -1;
}

/**
 * Pone cardId en el hueco slot del mazo deckIndex (mazos nuevos, no muta). Si la carta ya está en ESE mazo, cambia de sitio;
 * si está en OTRO mazo de guerra, se MUEVE (la carta que había en el hueco va al otro mazo: nunca hay cartas repetidas).
 */
export function setWarDeckCard(decks, deckIndex, slot, cardId) {
  const out = normalizeWarDecks(decks);
  if (!(deckIndex >= 0 && deckIndex < WAR_DECKS) || typeof cardId !== 'string' || !cardId) return out;
  const d = out[deckIndex];
  const s = Math.max(0, Math.min(WAR_DECK_SIZE - 1, Math.floor(Number(slot) || 0)));
  const here = d.indexOf(cardId);
  if (here >= 0) {
    if (s < d.length && s !== here) { d[here] = d[s]; d[s] = cardId; }
    return out;
  }
  const from = warDeckOf(out, cardId);
  const replaced = s < d.length ? d[s] : null;
  if (s < d.length) d[s] = cardId; else d.push(cardId);
  if (from >= 0) {
    const o = out[from]; const j = o.indexOf(cardId);
    if (replaced) o[j] = replaced; else o.splice(j, 1);
  }
  return out;
}

export function removeWarDeckCard(decks, deckIndex, slot) {
  const out = normalizeWarDecks(decks);
  if (deckIndex >= 0 && deckIndex < WAR_DECKS && slot >= 0 && slot < out[deckIndex].length) out[deckIndex].splice(slot, 1);
  return out;
}

/**
 * «Autocompletar»: 4 mazos con las mejores cartas que se tienen. Conserva las cartas válidas ya colocadas (keep) y rellena
 * mazo a mazo (el 1 primero) con buildAutoDeck sobre las cartas aún sin usar. Nunca repite una carta; si no hay cartas para
 * todos, los últimos mazos se quedan cortos o vacíos. ownedDefs = definiciones de las cartas que se tienen.
 */
export function autoFillWarDecks(ownedDefs, { levelOf = () => 1, keep = null, locked = null } = {}) {
  const defs = (ownedDefs || []).filter((d) => d && d.id && !d.token);
  const byId = Object.fromEntries(defs.map((d) => [d.id, d]));
  const out = normalizeWarDecks(keep, { cardsById: byId });
  const used = new Set(out.flat());
  for (let i = 0; i < WAR_DECKS; i++) {
    const need = WAR_DECK_SIZE - out[i].length;
    if (need <= 0 || locked?.has?.(i)) continue;   // locked: mazos gastados hoy (no se tocan)
    const pool = defs.filter((d) => !used.has(d.id));
    if (!pool.length) break;
    const picks = (out[i].length ? buildAutoDeck([...out[i].map((id) => byId[id]), ...pool], { levelOf }).filter((id) => !out[i].includes(id)) : buildAutoDeck(pool, { levelOf }));
    // buildAutoDeck elige 8 de un conjunto; si el mazo ya tenía cartas puede no devolver suficientes nuevas: se completa por poder.
    const rest = pool.map((d) => d.id).filter((id) => !picks.includes(id)).sort((a, b) => (levelOf(b) - levelOf(a)) || a.localeCompare(b));
    for (const id of [...picks, ...rest]) {
      if (out[i].length >= WAR_DECK_SIZE) break;
      if (used.has(id)) continue;
      out[i].push(id); used.add(id);
    }
  }
  return out;
}

/** [web] Batallas de guerra al día: 4 con un mazo completo o más. En origen, una por mazo: quien tiene pocas cartas jugaría una sola en toda la semana. */
export const dailyBattleCount = (decks) => (normalizeWarDecks(decks).some(isCompleteDeck) ? WAR_DECKS : 0);

/**
 * dk del registro del servidor ({ '0': sala } o lista, según lo devuelva la base de datos) → { i: true }. La marca de un mazo
 * gastado es la SALA de la batalla (una sala no vale para dos batallas); `true` también cuenta (copia local).
 */
// [web] Un mazo no se gasta: se pueden jugar las 4 batallas con el mismo, y cambiarlo entre una y otra. Lo que se cuenta es `db`, las de hoy.
export const usedDecksOf = () => ({});
/** Las marcas tal como van al servidor: { i: sala }. */
export function deckMarksOf(dk) {
  const out = {};
  if (dk && typeof dk === 'object') for (let i = 0; i < WAR_DECKS; i++) if (typeof dk[i] === 'string' && dk[i]) out[i] = dk[i];
  return out;
}

/** Batallas de guerra jugadas HOY según el registro (0 si es de otro día). */
export const battlesToday = (record, now) => (record && Number(record.d) === dayOf(now) ? Math.max(0, Math.floor(Number(record.db) || 0)) : 0);

/** Estado de cada mazo: [{ index, complete, used, available }]. used = ya se jugó hoy con él (registro del servidor). */
export function deckStates(decks, record, now) {
  const ds = normalizeWarDecks(decks);
  const spent = battlesToday(record, now) >= WAR_DECKS;   // [web]
  return ds.map((d, index) => { const complete = isCompleteDeck(d); return { index, complete, used: complete && spent, available: complete && !spent }; });
}

// ------------------------------------------------------------------ batallas y puntos
const clampLevel = (x, max) => { const n = Math.round(Number(x)); return Number.isFinite(n) ? Math.max(1, Math.min(max, n)) : 1; };

/**
 * Niveles REALES del jugador para una batalla de guerra (lo que publica en la sala): { lv: [8], tl, towerTroopId }.
 * lv[i] = nivel de la carta deck[i] en la partida; tl = nivel de la tropa de torre elegida (sin tropa: el nivel de torre
 * antiguo según el nivel de jugador, igual que battleSetup.js). towerTroops = ctx.towerTroops (opcional).
 */
export function warBattleLevels(save, content, deck, towerTroops = null) {
  const maxC = cardMaxLevel(content); const maxT = troopMaxLevel(content);
  const lv = (deck || []).map((id) => clampLevel(save?.cards?.[id]?.level || 1, maxC));
  const tt = save?.towerTroops || {};
  let id = null; let lvl = 0;
  try { if (towerTroops?.selected) { id = towerTroops.selected(); lvl = Number(towerTroops.level?.(id)) || 0; } } catch { id = null; lvl = 0; }
  if (!id) {
    id = troopDef(content, tt.selected) && Number(tt.levels?.[tt.selected]) > 0 ? tt.selected : defaultTroopId(content);
    lvl = Number(tt.levels?.[id]) || 0;
  }
  if (!(lvl > 0)) lvl = legacyTowerLevel(save?.profile?.level || 1, content?.progression?.towers?.scaling || {});
  return { lv, tl: clampLevel(lvl, maxT), towerTroopId: troopDef(content, id)?.id || defaultTroopId(content) };
}

/**
 * Resultado de una batalla de guerra para mí. final = { winner, reason } de session.finishMatch; mySide = 0 | 1.
 * left = la perdí por abandonar: me rendí ('surrender') o me desconecté ('rivalLeft' con el rival de ganador).
 */
export function warOutcome(final, mySide) {
  const w = final?.winner;
  const outcome = w == null || w === -1 ? 'draw' : w === mySide ? 'win' : 'lose';
  const left = outcome === 'lose' && (final?.reason === 'surrender' || final?.reason === 'rivalLeft' || final?.reason === 'abandoned');
  return { outcome, left };
}

/** Puntos de guerra: victoria 200, empate 150, derrota 100; abandonar 0. */
export function warPoints(outcome, left, cfg = WAR_DEFAULTS) {
  const p = cfg?.points || WAR_DEFAULTS.points;
  if (left) return p.leave;
  return outcome === 'win' ? p.win : outcome === 'draw' ? p.draw : p.loss;
}

/** Candado de la semana leído del servidor → { cid, code } | null. */
export function lockOf(v) {
  return v && typeof v === 'object' && typeof v.cid === 'string' && v.cid ? { cid: v.cid, code: typeof v.code === 'string' ? v.code : null } : null;
}

/**
 * Escritura multi-ruta de ALTA en la guerra de la semana (registro a 0 + candado { cid, code }; sin candado si ya lo tenía).
 * from = { cid, code }: el candado apuntaba a otro clan (o clase) donde NO se jugó ninguna batalla → ese registro se borra y
 * el candado se mueve en la misma escritura (las reglas solo lo dejan con 0 batallas).
 */
export function enrolUpdate({ code, wk, cid, uid, nick, day, hasLock = false, from = null, ts }) {
  const u = { [`clanWar/${code}/${weekKey(wk)}/${cid}/${uid}`]: { n: nick, w: wk, p: 0, b: 0, d: day, db: 0, at: ts } };
  if (!hasLock || from) u[`clanWarOf/${weekKey(wk)}/${uid}`] = { cid, code };
  if (from && from.cid && from.code && !(from.cid === cid && from.code === code)) u[`clanWar/${from.code}/${weekKey(wk)}/${from.cid}/${uid}`] = null;
  return u;
}

const recBase = (rec, nick, ts) => ({ n: nick ?? rec.n, w: rec.w, p: Math.floor(Number(rec.p) || 0), b: Math.floor(Number(rec.b) || 0), d: rec.d, db: Math.floor(Number(rec.db) || 0), at: ts });

/** Registro siguiente al EMPEZAR una batalla (mazo gastado, pend). Si rec es de otro día, los contadores del día vuelven a empezar. */
export function startRecord(rec, { room, deck, day, ts, nick = null }) {
  const sameDay = Number(rec.d) === day;
  const dk = sameDay ? deckMarksOf(rec.dk) : {};
  dk[deck] = room;
  return { ...recBase(rec, nick, ts), b: Math.floor(Number(rec.b) || 0) + 1, d: day, db: sameDay ? Math.floor(Number(rec.db) || 0) + 1 : 1, dk, ld: deck, lr: room, pend: true };
}

/** Registro siguiente al PUNTUAR la batalla pendiente (sin pend; todo lo demás igual). */
export function scoreRecord(rec, points, ts, nick = null) {
  const out = { ...recBase(rec, nick, ts), p: Math.floor(Number(rec.p) || 0) + points };
  const dk = deckMarksOf(rec.dk);
  if (Object.keys(dk).length) out.dk = dk;
  if (rec.ld != null) out.ld = rec.ld;
  if (rec.lr != null) out.lr = rec.lr;
  return out;
}

/**
 * ¿Se puede buscar batalla de guerra? → { ok, reason, text }. reason: offline | rules | noClan | otherClan | weekend |
 * oneClan | noDecks | spent | null. states = deckStates(...); clans = nº de clanes de la clase en la guerra de esta semana.
 */
export function searchState({ phase, clanId, lockCid = null, otherClan = false, clans = 0, states = [], rulesOk = true, connected = true }) {
  const no = (reason) => ({ ok: false, reason, text: WAR_MESSAGES[reason] });
  if (!connected) return no('offline');
  if (!rulesOk) return no('rules');
  if (!clanId) return no('noClan');
  if (otherClan || (lockCid && lockCid !== clanId)) return no('otherClan');
  if ((phase?.phase || phase) !== 'battle') return no('weekend');
  if (clans < 2) return no('oneClan');
  if (!states.some((s) => s.complete)) return no('noDecks');
  if (!states.some((s) => s.available)) return no('spent');
  return { ok: true, reason: null, text: '' };
}

// ------------------------------------------------------------------ clasificación y premios
const n0 = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.floor(Number(v)) : 0);

/** [web] Entre cuántos se reparte, como poco: un clan de uno o de dos no gana por tener un buen día. */
export const WAR_SHARE_MIN = 3;
/**
 * [web] Los puntos con los que compite un clan: los de todos, repartidos entre los que han entrado esa semana en el juego. Sumados sin más ganaría casi
 * siempre el clan más grande. Quien falta a clase no cuenta, y jugar una batalla nunca resta.
 */
export const clanScore = (total, players) => Math.round(total / Math.max(WAR_SHARE_MIN, players));

/**
 * Clasificación de una semana. weekNode = clanWar/$code/w<wk> ({ cid: { uid: registro } }); metaById = { cid: { name, badge } | false } (false = clan eliminado, no sale).
 * → [{ cid, name, badge, points, battles, players, rank, members: [{ uid, nick, points, battles, today }] }]
 * Orden: más puntos, menos batallas, cid. rank = puesto (1..n), sin puestos compartidos.
 */
export function clanStandings(weekNode, metaById = {}, now = Date.now()) {
  const today = dayOf(now);
  const out = [];
  for (const [cid, recs] of Object.entries(weekNode && typeof weekNode === 'object' ? weekNode : {})) {
    if (!recs || typeof recs !== 'object') continue;
    if (metaById?.[cid] === false) continue; // clan eliminado: ya no compite ni ocupa puesto
    const members = Object.entries(recs).filter(([, r]) => r && typeof r === 'object').map(([uid, r]) => ({ uid, nick: typeof r.n === 'string' ? r.n.slice(0, 12) : 'Jugador',
      points: n0(r.p), battles: n0(r.b), today: Number(r.d) === today ? n0(r.db) : 0 }));
    if (!members.length) continue;
    members.sort((a, b) => (b.points - a.points) || (b.battles - a.battles) || a.nick.localeCompare(b.nick, 'es') || (a.uid < b.uid ? -1 : 1));
    const meta = metaById?.[cid] || {};
    out.push({ cid, name: typeof meta.name === 'string' && meta.name ? meta.name : 'Clan', badge: typeof meta.badge === 'string' ? meta.badge : null,
      total: members.reduce((s, m) => s + m.points, 0), points: clanScore(members.reduce((s, m) => s + m.points, 0), members.length), battles: members.reduce((s, m) => s + m.battles, 0), players: members.length, rank: 0, members });
  }
  out.sort((a, b) => (b.points - a.points) || (a.battles - b.battles) || (a.cid < b.cid ? -1 : a.cid > b.cid ? 1 : 0));
  out.forEach((c, i) => { const ant = out[i - 1]; c.rank = ant && ant.points === c.points && ant.battles === c.battles ? ant.rank : i + 1; });   // [web] empatados en todo, el mismo puesto
  return out;
}

/** Premio del cofre de guerra por puesto del clan: { gold, gems?, chest? }. */
export function warReward(rank, cfg = WAR_DEFAULTS) {
  const r = (cfg?.rewards || []).find((x) => x.rank === rank);
  const src = r || cfg?.restReward || WAR_DEFAULTS.restReward;
  const out = { gold: n0(src.gold) };
  if (n0(src.gems)) out.gems = n0(src.gems);
  if (typeof src.chest === 'string' && src.chest) out.chest = src.chest;
  return out;
}

/**
 * Estado del cofre de guerra de la semana wk. war = save.clanWar; standings = clanStandings de esa semana; lockCid = clan
 * con el que jugué esa semana; myRecord = mi registro en ese clan.
 * → { state: 'none'|'wait'|'ready'|'claimed', reason?, needBattle?, rank, reward, opensAt }
 *   wait + needBattle = la guerra sigue y aún no ha jugado la batalla que hace falta para el cofre.
 *   none + reason 'noBattles' = participó pero no jugó ninguna batalla. ready = se puede recoger (días de batalla acabados).
 */
export function claimState(war, { wk, standings = [], lockCid = null, myRecord = null, now, cfg = WAR_DEFAULTS }) {
  const opensAt = claimOpensAt(wk);
  const done = war?.claimed?.[wk];
  if (done) return { state: 'claimed', rank: n0(done.rank), reward: warReward(n0(done.rank), cfg), opensAt };
  const clan = lockCid ? standings.find((c) => c.cid === lockCid) : null;
  if (!clan || !myRecord) return { state: 'none', rank: 0, reward: null, opensAt };
  const rank = clan.rank; const reward = warReward(rank, cfg);
  const short = n0(myRecord.b) < (cfg?.minBattlesForChest || 1);
  if (Number(now) < opensAt) return { state: 'wait', needBattle: short, rank, reward, opensAt };
  if (short) return { state: 'none', reason: 'noBattles', rank, reward: null, opensAt };
  return { state: 'ready', rank, reward, opensAt };
}

/** Resumen de una semana terminada para el historial: los primeros puestos [{ cid, points }]. */
export const weekTop = (weekNode, n = 3) => clanStandings(weekNode, {}, 0).slice(0, n).map((c) => ({ cid: c.cid, points: c.points }));

/** «Guerras ganadas» de un clan: semanas terminadas en las que quedó 1.º con más de 0 puntos. history = [{ wk, top: [{ cid, points }] }]. */
export function warWins(history, cid) {
  return (history || []).filter((h) => h?.top?.[0]?.cid === cid && n0(h.top[0].points) > 0).length;
}

export { DAY_MS, weekOf, dayOf };
