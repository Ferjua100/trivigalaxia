// Arranque de Multiplication Royale.
import { createEventBus } from './core/eventBus.js';
import { loadContent } from './core/contentLoader.js';
import { createStore } from './core/store.js';
import { createRouter } from './core/router.js';
import { createDefaultAdapter } from './persistence/localStorageAdapter.js';
import { createSaveManager } from './persistence/saveManager.js';
import { bootAccount, installAccount } from './ui/accountClient.js';
import { installClassMath } from './ui/classMathClient.js';
import { createModal } from './ui/modal.js';
import { createToast } from './ui/toast.js';
import { createMathPrompt } from './ui/components/mathPrompt.js';
import * as cardView from './ui/components/cardView.js';
import { createShell } from './ui/components/shell.js';
import { screens } from './ui/screens/index.js';
import { createAudio } from './audio/audio.js';
import { createMathEngine } from './math/mathEngine.js';
import { createWallet } from './economy/wallet.js';
import { createCardSystem } from './cards/cardSystem.js';
import { createDeckSystem } from './cards/deckSystem.js';
import { createPlayerLevel } from './progression/playerLevel.js';
import { createRewards } from './economy/rewards.js';
import { createChests } from './economy/chests.js';
import { createShop } from './economy/shop.js';
import { createCosmetics } from './progression/cosmetics.js';
import { createArenas } from './progression/arenas.js';
import { createTowerTroops } from './progression/towerTroops.js';
import { createMissions } from './progression/missions.js';
import { createAchievements } from './progression/achievements.js';
import { createDaily } from './progression/daily.js';
import { createTutorial } from './progression/tutorial.js';
import { createCompetitive } from './progression/competitiveSystem.js';
import { createTouchdown } from './progression/touchdownSystem.js';
import { createOnlineRoad } from './progression/onlineRoadSystem.js';
import { createOnlineLeague } from './progression/onlineLeagueSystem.js';
import { createDuo } from './progression/duoSystem.js';
import { createClanWar } from './progression/clanWarSystem.js';
import { createEvents } from './progression/eventsSystem.js';
import { createEventChallenge } from './progression/eventChallengeSystem.js';
import { installCompetitiveCelebration } from './ui/screens/competitiveFx.js';
import { installTutorialDirector } from './ui/tutorial/director.js';
import { installCelebrations } from './ui/screens/home.js';
import { freshOnlinePending, settleOnlinePending } from './progression/onlineStats.js';
import { ONLINE_REJOIN_MS } from './progression/touchdownSystem.js';
import { puente } from '../casa/puente.js';
import { ponCaja, ponPedidos } from '../casa/pedidos.js';

export const ENGINE_VERSION = '1.0.0';

async function boot() {
  const loading = document.getElementById('loading');
  const setLoading = (t) => { const el = loading?.querySelector('.loading-text'); if (el) el.textContent = t; };
  try {
    const bus = createEventBus();
    setLoading('Cargando cartas y arenas…');
    const content = await loadContent('content/');
    setLoading('Cargando tu partida…');
    // Cuentas (apodo + PIN, design/accounts): sin cuenta es el guardado de siempre (save_slot_1); con cuenta, el hueco de esa
    // cuenta, sincronizado con la nube (si no hay red se juega con lo local y se sube sola al volver).
    const adapter = createDefaultAdapter();
    const acctBoot = await bootAccount({ adapter, content, saveManagerFactory: (slotKey) => createSaveManager(adapter, content, { slotKey }), setLoading });
    const saveManager = acctBoot.saveManager;
    const initial = acctBoot.initial;
    const ctx = { engineVersion: ENGINE_VERSION, content, bus, ui: {} };
    ctx.store = createStore({ saveManager, bus, initial });
    ctx.ui.modal = createModal(ctx);
    ctx.ui.toast = createToast(ctx);
    ctx.ui.cardView = cardView;
    cardView.setCardMaxLevel(content.progression?.cardLevels?.max);
    ctx.audio = createAudio(ctx);
    ctx.math = createMathEngine(ctx);
    ctx.ui.mathPrompt = createMathPrompt(ctx);
    ponCaja(ctx);   // [web] las monedas son las de la cuenta
    ctx.wallet = createWallet(ctx);
    ctx.cards = createCardSystem(ctx);
    ctx.decks = createDeckSystem(ctx);
    ctx.player = createPlayerLevel(ctx);
    ctx.rewards = createRewards(ctx);
    ctx.chests = createChests(ctx);
    ctx.shop = createShop(ctx);
    ctx.cosmetics = createCosmetics(ctx);
    ctx.arenas = createArenas(ctx);
    ctx.towerTroops = createTowerTroops(ctx);
    ctx.missions = createMissions(ctx);
    ctx.events = createEvents(ctx);   // 3.5 Eventos 2.0: calendario anual, fichas, Camino y tienda del evento (después de ctx.missions)
    ctx.achievements = createAchievements(ctx);
    ctx.daily = createDaily(ctx);
    ctx.tutorial = createTutorial(ctx);
    ctx.competitive = createCompetitive(ctx);   // 2.0: Competitivo — Arena de Campeones (contra Rivales IA)
    ctx.touchdown = createTouchdown(ctx);   // 3.0: Touchdown Royale — progresión separada (trofeos, estadios, camino, misiones)
    ctx.onlineRoad = createOnlineRoad(ctx);   // 3.2: Caminos Online — copas Online Clásico / Touchdown y sus premios
    ctx.onlineLeague = createOnlineLeague(ctx);   // Competitivo Online: Liga Online (puntos, temporada y premios propios; solo contra compañeros)
    ctx.duo = createDuo(ctx);   // 2 vs 2 online: copas 2 vs 2, Camino 2 vs 2 y estadísticas propias (solo personas de la clase, nunca IA)
    ctx.eventChallenge = createEventChallenge(ctx);   // 3.5: desafío online de los eventos (6 victorias, fuera con 3 derrotas; solo online, sin IA)
    ctx.clanWar = createClanWar(ctx);   // Guerras de clanes: mazos de guerra, batallas contra otros clanes, clasificación y cofres

    ctx.pedidos = ponPedidos();   // [web] lo que mueve monedas, cartas o cofres lo repite el servidor
    const app = document.getElementById('app');
    const shell = createShell(ctx, app);
    ctx.shell = shell;
    ctx.router = createRouter({ root: shell.content, ctx, screens, onChange: (screen) => shell.onScreen(screen) });
    installTutorialDirector(ctx);
    installCompetitiveCelebration(ctx);   // 2.0: celebración (una vez) al llegar a 10.000 trofeos
    installCelebrations(ctx);   // ANTES de app:ready: así no se pierden las arenas/cartas que entrega la migración en ese momento
    installAccount(ctx, acctBoot);   // ctx.account: cuenta del alumno, guardado en la nube y sus avisos (antes de app:ready)
    installClassMath(ctx);   // ajustes de matemáticas de la clase (design/math_class): se descargan en segundo plano tras app:ready
    window.__MR = ctx; // depuración y pruebas e2e
    const sinAcabar = ctx.ordenes.arranque();
    loading?.classList.add('hide');
    setTimeout(() => loading?.remove(), 600);
    // Un combate que se quedó a medias (recarga o cierre) cuenta como derrota: así recargar no es un «rendirse gratis».
    // Online: si la página se recargó a mitad de una partida contra un compañero, aún se puede volver (la pantalla Online lo
    // ofrece y, si no se vuelve, la liquida como derrota). Pasado ese margen, cuenta como derrota como cualquier abandono.
    const onlinePending = freshOnlinePending(ctx.store.get(), ONLINE_REJOIN_MS);
    let abandoned = null;
    let onlineAbandoned = null;
    if (!onlinePending) {
      abandoned = sinAcabar;
      try { if (ctx.store.get().online?.pending) { ctx.touchdown?.settleAbandoned?.({ force: true }); onlineAbandoned = settleOnlinePending(ctx); } } catch (e) { console.warn(e); }
    }
    // 3.2: los abandonos online no quitan trofeos clásicos ni Touchdown (solo copas Online: su propio aviso, abajo).
    if (abandoned?.online) abandoned = null;
    // «Cambiar de jugador»: tras salir de una cuenta se abre directamente «Ya tengo cuenta».
    const acctStart = onlinePending ? null : ctx.account.takeStart();
    if (acctStart) await ctx.router.go(acctStart.id, acctStart.params);
    else await ctx.router.go(onlinePending ? 'online' : 'home', onlinePending ? { rejoin: onlinePending } : {});
    if (abandoned) {
      setTimeout(() => ctx.ui.toast.show(abandoned.trophyDelta
        ? `Saliste de la batalla antes de terminar: cuenta como derrota (${abandoned.trophyDelta} 🏆).`
        : 'Saliste de la batalla antes de terminar: cuenta como derrota.', { icon: '🏳️', type: 'warn', duration: 5000 }), 1200);
    }
    // 3.0: lo mismo en Touchdown (solo cuenta en su progresión separada; lo liquida ctx.touchdown en app:ready).
    let tdAbandoned = ctx.touchdown?.consumeAbandonNotice?.();
    if (tdAbandoned?.online) tdAbandoned = null;
    if (tdAbandoned) {
      setTimeout(() => ctx.ui.toast.show(tdAbandoned.trophyDelta
        ? `Saliste de Touchdown antes de terminar: cuenta como derrota (${tdAbandoned.trophyDelta} trofeos Touchdown).`
        : 'Saliste de Touchdown antes de terminar: cuenta como derrota.', { icon: '🏈', type: 'warn', duration: 5000 }), abandoned ? 6400 : 1200);
    }
    // 3.2: partida online con copas abandonada (recarga o conexión perdida): −copas Online de esa modalidad (protección < 300).
    // (Una batalla de guerra de clanes abandonada no quita copas: sus 0 puntos los liquida ctx.clanWar.settle.)
    // 3.5: partida del desafío online de un evento abandonada: una derrota del desafío (sin copas).
    if (onlineAbandoned?.ev) {
      setTimeout(() => ctx.ui.toast.show(ctx.eventChallenge?.messages?.abandoned || 'Saliste del desafío antes de terminar: cuenta como derrota.',
        { icon: '🏳️', type: 'warn', duration: 5000 }), (abandoned ? 5200 : 0) + (tdAbandoned ? 5200 : 0) + 1200);
    }
    // Competitivo Online: partida POR LIGA abandonada = derrota en la Liga Online (sus puntos; las copas Online no cambian).
    if (onlineAbandoned?.league === 1) {
      const d = onlineAbandoned.leagueResult?.delta || 0;
      setTimeout(() => ctx.ui.toast.show(d
        ? `Saliste de la partida de liga antes de terminar: cuenta como derrota en la Liga Online (${d} puntos de liga).`
        : 'Saliste de la partida de liga antes de terminar: cuenta como derrota en la Liga Online (no has perdido puntos).',
      { icon: '🏆', type: 'warn', duration: 5000 }), (abandoned ? 5200 : 0) + (tdAbandoned ? 5200 : 0) + 1200);
    }
    // 2 vs 2: partida abandonada = derrota en las copas 2 vs 2 (las copas Online no cambian).
    if (onlineAbandoned?.duo === true) {
      const d = onlineAbandoned.duoResult?.delta || 0;
      const r = onlineAbandoned.duoResult || null;
      // No llegó a empezar (cerró en la cuenta atrás) o ya había terminado (vale su resultado): no es un abandono.
      const text = r?.notStarted ? 'Saliste antes de que empezara el 2 vs 2: la partida no cuenta y no pierdes copas.'
        : onlineAbandoned.duoEnded && r?.line?.text ? `Tu 2 vs 2 ya había terminado: ${r.line.text}.`
          : d ? `Saliste del 2 vs 2 antes de terminar: cuenta como derrota (${d} copas 2 vs 2).`
            : 'Saliste del 2 vs 2 antes de terminar: cuenta como derrota (no has perdido copas).';
      setTimeout(() => ctx.ui.toast.show(text, { icon: '👫', type: r?.notStarted || onlineAbandoned.duoEnded ? 'info' : 'warn', duration: 5000 }), (abandoned ? 5200 : 0) + (tdAbandoned ? 5200 : 0) + 1200);
    }
    if (onlineAbandoned && onlineAbandoned.friendly !== true && onlineAbandoned.war !== true && !onlineAbandoned.ev && !onlineAbandoned.league && onlineAbandoned.duo !== true) {
      const d = onlineAbandoned.onlineRoad?.delta || 0;
      const label = onlineAbandoned.mode === 'touchdown' ? 'copas Online Touchdown' : 'copas Online Clásico';
      setTimeout(() => ctx.ui.toast.show(d
        ? `Saliste de la partida online antes de terminar: cuenta como derrota (${d} ${label}).`
        : 'Saliste de la partida online antes de terminar: cuenta como derrota (por debajo de 300 copas Online no se pierde nada).',
      { icon: '🌐', type: 'warn', duration: 5000 }), (abandoned ? 5200 : 0) + (tdAbandoned ? 5200 : 0) + 1200);
    }
    // Guarda antes de cerrar.
    window.addEventListener('beforeunload', () => { ctx.store.saveNow(); });
    window.addEventListener('pagehide', () => { ctx.store.saveNow(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) ctx.store.saveNow(); });
    // Contador de tiempo de juego.
    setInterval(() => { if (!document.hidden) ctx.store.update((s) => { s.stats.playTimeSec += 30; }, { silent: true }); }, 30000);
  } catch (e) {
    console.error(e);
    puente.fallo(e);   // [web] lo dice la página
  }
}
boot();
