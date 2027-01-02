// EL MOTOR DEL SERVIDOR: las órdenes del juego, sin pantalla (docs/ROYALE.md §6). Se junta en server/royale/motor.js y lo usa server/services/royale.js.
// Son los mismos archivos que corren en el ordenador de cada alumno: no hay unas reglas aquí y otras allí.
import { createEventBus } from '../src/core/eventBus.js';
import { buildContent } from '../src/core/contentLoader.js';
import { createCardSystem } from '../src/cards/cardSystem.js';
import { createDeckSystem } from '../src/cards/deckSystem.js';
import { createMathEngine } from '../src/math/mathEngine.js';
import { getOperation, sameAnswer } from '../src/math/operations/registry.js';
import { createWallet } from '../src/economy/wallet.js';
import { createRewards } from '../src/economy/rewards.js';
import { createChests } from '../src/economy/chests.js';
import { createShop } from '../src/economy/shop.js';
import { createPlayerLevel } from '../src/progression/playerLevel.js';
import { createCosmetics } from '../src/progression/cosmetics.js';
import { createArenas } from '../src/progression/arenas.js';
import { createTowerTroops } from '../src/progression/towerTroops.js';
import { createMissions } from '../src/progression/missions.js';
import { createEvents } from '../src/progression/eventsSystem.js';
import { createAchievements } from '../src/progression/achievements.js';
import { createDaily } from '../src/progression/daily.js';
import { createTutorial } from '../src/progression/tutorial.js';
import { createCompetitive } from '../src/progression/competitiveSystem.js';
import { createTouchdown } from '../src/progression/touchdownSystem.js';
import { createOnlineRoad } from '../src/progression/onlineRoadSystem.js';
import { createOnlineLeague } from '../src/progression/onlineLeagueSystem.js';
import { createDuo } from '../src/progression/duoSystem.js';
import { createEventChallenge } from '../src/progression/eventChallengeSystem.js';
import { leagueConfig, leagueRow, leagueUnlockProgress } from '../src/progression/onlineLeague.js';
import { claimOpensAt, clanStandings, dayOf, deckMarksOf, isCompleteDeck, scoreRecord, startRecord, usedDecksOf, warBattleLevels, warConfig, warOutcome, warPhase, warPoints, warReward, weekKey, weekOf } from '../src/net/clanWarLogic.js';
import { leagueChestReward, leagueFor, leagueMirrorPath, leagueTotal } from '../src/net/clanLeagueLogic.js';
import { createDefaultSave } from '../src/persistence/saveManager.js';
import { crearCaja } from './caja.js';
import { todoAbierto } from './muestra.js';
import { LIMPIA, NOMBRES, corre, huellaDe, ponOrdenes, ponSuyo, suyo } from './ordenes.js';

export { TOPE_DIA, TOPE_WEB } from './caja.js';
export { NOMBRES, huellaDe, ponSuyo, suyo };

/** En el orden en que los pone el juego (royale/src/main.js). */
const PIEZAS = { math: createMathEngine, wallet: createWallet, cards: createCardSystem, decks: createDeckSystem, player: createPlayerLevel, rewards: createRewards, chests: createChests, shop: createShop, cosmetics: createCosmetics,
  arenas: createArenas, towerTroops: createTowerTroops, missions: createMissions, events: createEvents, achievements: createAchievements, daily: createDaily, tutorial: createTutorial, competitive: createCompetitive, touchdown: createTouchdown,
  onlineRoad: createOnlineRoad, onlineLeague: createOnlineLeague, duo: createDuo, eventChallenge: (ctx) => createEventChallenge(ctx, { onlineConfigured: () => true }) };
/** Las cuentas de las guerras de clanes y de la Liga, tal como las echa el juego: las usa server/realtime/royale-lib/piezas/premios.js. */
export const GUERRA = { claimOpensAt, clanStandings, dayOf, deckMarksOf, isCompleteDeck, leagueChestReward, leagueMirrorPath, leagueTotal, scoreRecord, startRecord, usedDecksOf, warBattleLevels, warOutcome, warPhase, warPoints, warReward, weekKey, weekOf };
const TIPOS = { mul: 'multiplication', mlx: 'multiplication', div: 'division', add: 'addition', sub: 'subtraction', men: 'mental' };

/** @param {Record<string, object>} archivos public/royale/contenido.json, ya abierto */
export function crearMotor(archivos) {
  const manifest = archivos['manifest.json'], crudo = Object.fromEntries(Object.entries(manifest.files).map(([k, f]) => [k, archivos[f]])), contenido = buildContent(crudo, manifest);
  const nueva = (t) => corre({ t, dado: 'nueva' }, () => createDefaultSave(contenido));
  return {
    contenido, nueva,
    guerra: warConfig(contenido), ligaDeClan: (puntos) => leagueFor(puntos, contenido),
    /** Su fila en la tabla de la Liga, o null si aún no ha jugado esta temporada. */
    filaDeLiga: (save, { nick, avatar }) => leagueRow(leagueConfig(contenido), save.onlineLeague, { nick, avatar }),
    /** ¿Tiene abierta la Liga? La misma cuenta que hace su pantalla: ya abierta, o con las copas que pide. */
    ligaAbierta: (save) => leagueUnlockProgress(leagueConfig(contenido), save).unlocked,
    /** La de una cuenta de profe: todo abierto. */
    deProfe: (t) => corre({ t, dado: 'profe' }, () => todoAbierto(contenido)),
    /**
     * Repite una orden. Cambia `save` y `estado` (caja.js).
     * @param {{ nombre: string, args: any[], t: number, dado: string }} orden
     * @returns {{ movimientos: {n: number, por: string}[] }}
     */
    ordena(save, estado, { nombre, args, t, dado }) {
      return corre({ t, dado }, () => {
        const bus = createEventBus(), ctx = { content: { ...contenido, activeEvents: [] }, bus, ui: {} };
        ctx.store = { get: () => save, update(f) { return f(save); }, saveNow() {}, cambia(otra) { for (const k of Object.keys(save)) delete save[k]; Object.assign(save, otra); } };
        ctx.caja = crearCaja(ctx, estado);
        for (const [k, crea] of Object.entries(PIEZAS)) ctx[k] = crea(ctx);
        const hacen = ponOrdenes(ctx);
        ctx.caja.abre(); save.wallet = { gold: estado.saldo, gems: 0 };
        hacen[nombre](...(LIMPIA[nombre]?.(args) ?? args));
        save.wallet = { gold: 0, gems: 0 };
        return { movimientos: ctx.caja.movimientos };
      });
    },
    /** Una cuenta contestada: qué era y si está bien, o null si no es de las que se pueden comprobar. */
    corrige(clave, dicho) {
      const op = getOperation(TIPOS[String(clave).split(':')[0]]), d = op?.parse?.(clave);
      if (!d) return null;
      const q = op.build(d, {}, { next: () => 0 });
      return { datos: d, resultado: q.answer, ok: dicho !== null && dicho !== '' && sameAnswer(dicho, q.answer) };
    },
  };
}
