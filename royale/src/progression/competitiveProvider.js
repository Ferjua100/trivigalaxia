// Proveedores del Competitivo — Arena de Campeones (2.0).
//
// Interfaz CompetitiveProvider:
//   id, label, isOnline: boolean
//   findOpponent(ctx) → Promise<Opponent>         Opponent = { id, name, isAI, rating, rankId, skill, deck, level, … }
//   reportResult(ctx, result) → Promise<void>      result = { matchId, result: 'win'|'lose'|'draw', … }
//   leaderboard(ctx) → Promise<{ rows, top, around, me }>
//   seasonInfo(ctx) → SeasonInfo                   (síncrono: calendario local)
//
// LocalAIProvider: TODO con IA local y bots deterministas. Es el ÚNICO que usa la interfaz en 2.0.
// OnlineProvider: esqueleto para el futuro, construido sobre src/net/transport.js (OnlineTransport). Hoy lanza
// «No disponible» en todo; NO se registra en la interfaz y no hay ningún botón ni texto online (nada simulado).
import { OnlineTransport } from '../net/transport.js';
import { buildMatch, leaderboard, seasonInfo, dayNumber } from './competitive.js';
import { buildAIDeck } from '../battle/ai.js';
import { now as clockNow } from '../core/time.js';
import { hashString } from '../core/rng.js';
import { isExclusiveCard } from '../core/util.js';

export class CompetitiveProvider {
  get id() { return 'base'; }
  get label() { return ''; }
  get isOnline() { return false; }
  async findOpponent() { throw new Error('No implementado'); }
  async reportResult() { throw new Error('No implementado'); }
  async leaderboard() { throw new Error('No implementado'); }
  seasonInfo() { throw new Error('No implementado'); }
}

/** Rivales IA locales: el emparejamiento sale de tus puntos y tu habilidad (competitive.js, determinista). */
export class LocalAIProvider extends CompetitiveProvider {
  get id() { return 'local_ai'; }
  get label() { return 'Rivales IA'; }
  get isOnline() { return false; }
  /** Versión síncrona (la usa ctx.competitive). */
  findOpponentSync(ctx) {
    const content = ctx.content || {};
    const comp = content.competitive;
    const save = ctx.store.get();
    const st = save.competitive || {};
    const arena = competitiveArena(content);
    const defOf = (id) => content.cardsById?.[id] || content.unitsById?.[id];
    const seed = hashString(`comp:${save.createdAt || 0}:${st.season?.index}:${st.lifetime?.battles || 0}:${st.recent?.length || 0}:${(st.match?.seed || 0)}`);
    return buildMatch(comp, st, {
      seed, mathHistory: save.math?.history || [],
      archetypes: content.aiDecks?.archetypes || [], cardsById: content.cardsById || {},
      unlockTrophies: comp?.mode?.unlock?.trophies,
      fallbackPool: arena?.aiDeckPool?.length ? arena.aiDeckPool : (content.cards || []).filter((c) => !c.token && !isExclusiveCard(c)).map((c) => c.id),
      buildDeck: (pool, rng) => buildAIDeck(pool, defOf, rng),
    });
  }
  async findOpponent(ctx) { return this.findOpponentSync(ctx); }
  async reportResult(ctx, result) { ctx.competitive?.recordResult?.(result); }
  leaderboardSync(ctx) {
    const comp = ctx.content?.competitive;
    const save = ctx.store.get();
    const info = seasonInfo(comp, clockNow(), { minIndex: save.competitive?.season?.index ?? 0 });
    return leaderboard(comp, { seasonIndex: info.index, dayInSeason: info.dayInSeason, player: { name: save.profile?.name || 'Tú', points: save.competitive?.points || 0 } });
  }
  async leaderboard(ctx) { return this.leaderboardSync(ctx); }
  seasonInfo(ctx) { return seasonInfo(ctx.content?.competitive, clockNow(), { minIndex: ctx.store?.get?.()?.competitive?.season?.index ?? 0 }); }
}

/**
 * Futuro: partidas online reales por comandos (lockstep) con OnlineTransport. Hoy NO está disponible y no se muestra.
 * Cuando exista un servidor: findOpponent → transport.connect({ room }) y la batalla usaría un RemoteController.
 */
export class OnlineProvider extends CompetitiveProvider {
  constructor({ url = null } = {}) { super(); this.url = url; this.transport = url ? new OnlineTransport({ url }) : null; }
  get id() { return 'online'; }
  get label() { return 'Online'; }
  get isOnline() { return true; }
  async findOpponent() { throw new Error('No disponible'); }
  async reportResult() { throw new Error('No disponible'); }
  async leaderboard() { throw new Error('No disponible'); }
  seasonInfo() { throw new Error('No disponible'); }
}

let localProvider = null;
/** En 2.0 siempre devuelve el proveedor local de Rivales IA. */
export function getCompetitiveProvider() { return (localProvider ||= new LocalAIProvider()); }

/** Arena donde se juega el Competitivo: el Trono de los Campeones (o la última arena si aún no existe). */
export function competitiveArena(content = {}) {
  const id = content.competitive?.battle?.arenaId;
  return (id && content.arenasById?.[id]) || (content.arenas || [])[(content.arenas || []).length - 1] || null;
}
export { dayNumber };
