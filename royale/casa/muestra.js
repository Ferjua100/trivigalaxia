// LA PARTIDA DE UNA CUENTA DE PROFE (docs/ROYALE.md §4): todo abierto, para enseñar el juego en clase. La hace el servidor cada vez que se abre, y no se guarda en ningún sitio.
import { createDefaultSave } from '../src/persistence/saveManager.js';
import { eventRoadSteps, isTokenEvent, newEventState, resolveActiveEvents } from '../src/progression/events.js';

export function todoAbierto(c) {
  const save = createDefaultSave(c), ahora = save.createdAt, ids = (x) => (x ?? []).map(({ id }) => id), { cardLevels, trophyRoad, playerLevels } = c.progression;
  const trofeos = Math.max(...trophyRoad.map((m) => m.trophies)), estadios = ids(c.touchdown.stadiums), adornos = ids(c.cosmetics), nivel = cardLevels.max - 1;
  const mazos = c.aiDecks.archetypes.slice(0, 3).map((m) => m.cards), copa = Math.max(...c.touchdown.trophyRoad.map((m) => m.trophies));
  // a un paso del nivel más alto, y las de los mazos con lo justo para subirlo: así se puede enseñar cómo se mejora una carta
  const justo = (x) => (mazos.flat().includes(x.id) ? (cardLevels.upgrade[x.rarity] ?? cardLevels.upgrade.common).shards[nivel - 1] : 0);
  Object.assign(save, {
    cards: Object.fromEntries(c.cards.map((x) => [x.id, { level: nivel, shards: justo(x), obtainedAt: ahora, skin: null }])),
    decks: { active: 0, list: mazos }, trophies: trofeos,
    towerTroops: { ...save.towerTroops, levels: Object.fromEntries(ids(c.towerTroops).map((id) => [id, nivel])), best: nivel },
    arenas: { ...save.arenas, unlocked: ids(c.arenas), bestTrophies: trofeos, floor: trofeos, roadClaimed: trophyRoad.map((m) => m.trophies) },
    achievements: Object.fromEntries(ids(c.achievements).map((id) => [id, { progress: 0, unlockedAt: ahora, claimed: true }])),
    competitive: { unlocked: true, unlockedAt: ahora, celebrated: true, ranksReached: ids(c.competitive.ranks) },
    onlineLeague: { ...save.onlineLeague, unlocked: true, unlockedAt: ahora, celebrated: true },
    touchdown: { ...save.touchdown, introSeen: true, trophies: copa, bestTrophies: copa, floor: copa, stadiumsUnlocked: estadios, celebratedStadiums: estadios, roadClaimed: ids(c.touchdown.trophyRoad) },
    flags: { tutorialDone: true, tutorial: { step: 'done', done: true }, towerTroopTip: true },
  });
  save.profile.level = playerLevels.maxLevel; save.stats.highestTrophies = trofeos;
  Object.assign(save.cosmetics, { owned: adornos, seen: adornos });
  for (const x of save.chests) Object.assign(x, { state: 'ready', unlockSeconds: 0, unlockStartedAt: null, unlockEndsAt: null });
  // el evento de estos días, con su camino hecho y fichas para enseñar su tienda
  for (const e of resolveActiveEvents(c.events, new Date(ahora)).filter(isTokenEvent)) {
    const pasos = eventRoadSteps(e), fichas = Math.max(...pasos.map((p) => p.tokens));
    save.events.editions[e.id] = e.edition; save.events.byId[e.id] = { ...newEventState(e.edition, ahora), earned: fichas, balance: fichas, claimed: ids(pasos), welcomed: true };
  }
  return save;
}
