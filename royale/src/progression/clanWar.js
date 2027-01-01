// Guerras de clanes: lo que guarda la partida (design/clan_wars/ARCHITECTURE.md §8.1). Puro salvo el puente (ctx).
//
// save.clanWar = {
//   decks: [[], [], [], []],       4 mazos de guerra (ids de carta); una carta está como mucho en UN mazo
//   pending: null | { room, code, wk, cid, deck, at, points? }   batalla de guerra empezada y aún sin puntuar en el servidor
//   day: { day, used: [índices] }  copia local de los mazos gastados hoy (se enseña sin conexión; manda el servidor)
//   claimed: { [semana]: { rank, at } }   cofres de guerra ya recogidos (recoger es idempotente)
//   seenResult: semana             última semana cuyo «Resultado de la guerra» ya se enseñó
//   stats: { battles, wins, draws, losses, points }
//   leagueSeen: { [cid]: índice }  LIGAS: última liga de cada clan ya vista en este dispositivo (la subida se celebra una vez)
// }
// Los mazos normales (save.decks), el clan (save.clan) y todo lo demás no se tocan.
import { normalizeWarDecks, warReward, warConfig, WAR_DECKS } from '../net/clanWarLogic.js';
import { leagueChestReward } from '../net/clanLeagueLogic.js';

const n0 = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Math.floor(Number(v)) : 0);
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

/** Estado de guerra normalizado (idempotente; nunca borra campos desconocidos). */
export function normalizeClanWar(w) {
  const src = isObj(w) ? w : {};
  const p = src.pending;
  const d = isObj(src.day) ? src.day : {};
  const st = isObj(src.stats) ? src.stats : {};
  const claimed = {};
  if (isObj(src.claimed)) for (const [k, v] of Object.entries(src.claimed)) if (/^\d+$/.test(k)) claimed[k] = { ...(isObj(v) ? v : {}), rank: n0(v?.rank), at: n0(v?.at) };
  const pending = isObj(p) && typeof p.room === 'string' && p.room && typeof p.code === 'string' && typeof p.cid === 'string' && Number.isInteger(p.wk)
    ? { ...p, deck: Math.max(0, Math.min(WAR_DECKS - 1, n0(p.deck))), at: n0(p.at) } : null;
  if (pending && !Number.isFinite(pending.points)) delete pending.points;
  const leagueSeen = {};
  if (isObj(src.leagueSeen)) for (const [k, v] of Object.entries(src.leagueSeen)) if (k && Number.isInteger(v) && v >= 0) leagueSeen[k] = v;
  return {
    ...src,
    decks: normalizeWarDecks(src.decks),
    pending,
    day: { ...d, day: n0(d.day), used: [...new Set((Array.isArray(d.used) ? d.used : []).map((x) => Math.floor(Number(x))).filter((x) => x >= 0 && x < WAR_DECKS))].sort() },
    claimed,
    seenResult: n0(src.seenResult),
    stats: { ...st, battles: n0(st.battles), wins: n0(st.wins), draws: n0(st.draws), losses: n0(st.losses), points: n0(st.points) },
    leagueSeen,
  };
}

export function defaultClanWarState() { return normalizeClanWar({}); }

/** Marca el cofre de la semana wk como recogido (muta save). → false si ya lo estaba (no se da dos veces). */
export function applyClaim(save, wk, rank, now = Date.now(), { bonusPct = 0 } = {}) {
  save.clanWar = normalizeClanWar(save.clanWar);
  if (!Number.isInteger(wk) || save.clanWar.claimed[wk]) return false;
  save.clanWar.claimed[wk] = { rank: n0(rank), at: now, ...(n0(bonusPct) ? { bonus: n0(bonusPct) } : {}) };
  return true;
}

/** Suma una batalla puntuada a las estadísticas locales (muta save). outcome: 'win' | 'draw' | 'lose'. */
export function applyWarResult(save, { outcome, points = 0 }) {
  save.clanWar = normalizeClanWar(save.clanWar);
  const st = save.clanWar.stats;
  st.battles++; st.points += n0(points);
  if (outcome === 'win') st.wins++; else if (outcome === 'draw') st.draws++; else st.losses++;
  return st;
}

/**
 * Puente entre la partida y las guerras (lo que toca el guardado, en el orden que importa).
 * ctx = { store: { get, update, saveNow }, content, rewards?, bus? }.
 */
export function createClanWarBridge(ctx) {
  const saveNow = () => { try { ctx.store.saveNow?.(); } catch { /* nada */ } };
  const edit = (fn) => ctx.store.update((s) => { s.clanWar = normalizeClanWar(s.clanWar); fn(s.clanWar, s); });
  return {
    get: () => normalizeClanWar(ctx.store.get()?.clanWar),
    getDecks: () => normalizeClanWar(ctx.store.get()?.clanWar).decks,
    setDecks(decks) { edit((w) => { w.decks = normalizeWarDecks(decks); }); saveNow(); },
    getPending: () => normalizeClanWar(ctx.store.get()?.clanWar).pending,
    /** Se guarda ANTES de escribir en el servidor: así una batalla empezada nunca se queda sin liquidar. */
    setPending(p) { edit((w) => { w.pending = { ...p, at: p.at ?? Date.now() }; }); saveNow(); },
    clearPending(room = null) { edit((w) => { if (!room || w.pending?.room === room) w.pending = null; }); saveNow(); },
    /** Copia local de los mazos gastados hoy (del registro del servidor). */
    setDay(day, used) { edit((w) => { w.day = { day, used: [...used] }; }); },
    /** LIGAS: última liga vista de un clan (undefined si nunca se vio) y guardarla. */
    leagueSeen: (cid) => normalizeClanWar(ctx.store.get()?.clanWar).leagueSeen[cid],
    setLeagueSeen(cid, index) { if (!cid || !Number.isInteger(index)) return; edit((w) => { w.leagueSeen[cid] = index; }); saveNow(); },
    markSeenResult(wk) { edit((w) => { if (wk > w.seenResult) w.seenResult = wk; }); saveNow(); },
    /** Batalla puntuada: estadísticas locales y fin de la pendiente. */
    recordResult({ outcome, points, room = null }) {
      ctx.store.update((s) => { applyWarResult(s, { outcome, points }); if (!room || s.clanWar.pending?.room === room) s.clanWar.pending = null; });
      saveNow();
    },
    /**
     * Recoger el cofre de guerra de la semana wk (puesto rank del clan). Idempotente: la semana se marca y se GUARDA antes de
     * dar el premio, así un segundo toque o una recarga no lo dan otra vez. → { ok, reward, granted } (ok false = ya recogido).
     */
    claim(wk, rank, now = Date.now(), { bonusPct = 0, league = null } = {}) {
      let ok = false;
      ctx.store.update((s) => { ok = applyClaim(s, wk, rank, now, { bonusPct }); });
      if (!ok) return { ok: false, reward: null, granted: null };
      saveNow();
      // LIGAS: el oro del cofre sube un % según la liga del clan (design/war_leagues/SPEC.md).
      const full = leagueChestReward(warReward(rank, warConfig(ctx.content)), bonusPct, league);
      const { leagueBonus, ...reward } = full;
      let granted = null;
      if (ctx.rewards?.grant) granted = ctx.rewards.grant(reward, 'clanWar', { modifiers: false });
      else ctx.store.update((s) => { s.wallet = s.wallet || { gold: 0, gems: 0 }; s.wallet.gold = (s.wallet.gold || 0) + (reward.gold || 0); s.wallet.gems = (s.wallet.gems || 0) + (reward.gems || 0); });
      saveNow();
      try { ctx.bus?.emit?.('clanWar:claimed', { wk, rank, reward }); } catch { /* nada */ }
      return { ok: true, reward: leagueBonus ? { ...reward, leagueBonus } : reward, granted };
    },
  };
}
