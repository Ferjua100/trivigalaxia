// Registro de JEFES 4.0 (bossType → clase). Dueño: agente `bosses`. Un archivo por jefe en esta carpeta.
// Ids FIJOS (los usan niveles, guaridas, Torre, álbum y recompensas): kronos, ignar, zerath, astrion (finales de los
// mundos 9-12) · spiderQueen, colossus, darkPhoenix, kraken, skeletonKing, meteorEater (jefes adicionales).
// entities/bosses/index.js fusiona este mapa en BOSSES; data/endgameBosses.js tiene los datos de presentación.
import KronosBoss from './kronos.js';
import IgnarBoss from './ignar.js';
import ZerathBoss from './zerath.js';
import AstrionBoss from './astrion.js';
import SpiderQueenBoss from './spiderQueen.js';
import ColossusBoss from './colossus.js';
import DarkPhoenixBoss from './darkPhoenix.js';
import KrakenBoss from './kraken.js';
import SkeletonKingBoss from './skeletonKing.js';
import MeteorEaterBoss from './meteorEater.js';
import EventBus from '../../../core/EventBus.js';
import { getEndgameBoss, getLairBossInfo } from '../../../data/endgameBosses.js';

const V4 = {
  kronos: KronosBoss,
  ignar: IgnarBoss,
  zerath: ZerathBoss,
  astrion: AstrionBoss,
  spiderQueen: SpiderQueenBoss,
  colossus: ColossusBoss,
  darkPhoenix: DarkPhoenixBoss,
  kraken: KrakenBoss,
  skeletonKing: SkeletonKingBoss,
  meteorEater: MeteorEaterBoss,
};

export default V4;

/**
 * FICHA COMPLETA de un jefe 4.0 para el álbum y el EndgameHub: datos de presentación (data/endgameBosses.js) + historia,
 * habilidades, fases, debilidades, dificultad y recompensas (LAIR_BOSS_INFO para los adicionales; `static info` de la
 * clase para los finales). null si no existe.
 */
export function bossFile(id) {
  const base = getEndgameBoss(id);
  const Cls = V4[id];
  if (!base || !Cls) return null;
  const cfg = Cls.config || {};
  return { ...base, title: cfg.title || '', hurtTexture: cfg.hurtTexture || `${base.texture}_hurt`, questions: cfg.questionsToDefeat || null, ...(Cls.info || {}), ...(getLairBossInfo(id) || {}) };
}

// Ganchos de QA (docs/V4_SPEC.md §11): estado y órdenes al jefe de la partida en curso
EventBus.on('qa:ready', (MB) => {
  const boss = () => {
    const g = MB.game.scene.getScene('Game');
    return g && g.sys.isActive() && g.boss ? g.boss : null;
  };
  Object.assign(MB, {
    /** Estado del jefe en combate (debugState de cada jefe) o null */
    bossState() {
      const b = boss();
      if (!b || !b.debugState) return null;
      const st = b.debugState();
      // auditoría 4.0: estado del «pájaro cargado» (BossBase)
      return { ...st, charge: Math.round(b.charge || 0), chargeActive: !!(b.chargeActive && b.chargeActive()), chargeStats: b.chargeStats ? { ...b.chargeStats } : null, refillsLeft: b.refillsLeft };
    },
    /** Fuerza un ataque por id (con su aviso). → ms que dura, 0 si hoy no tiene objetivo */
    bossAttack(id) {
      const b = boss();
      if (!b || b.dead) return 0;
      if (b.cache) b.cache = { turn: -1 }; // el objetivo se vuelve a calcular con el estado de ahora
      return b.attack(id);
    },
    /** Llama a un método del jefe (pruebas): bossCall('glideTo', 'posado') */
    bossCall(method, ...args) {
      const b = boss();
      if (!b || typeof b[method] !== 'function') return null;
      const r = b[method](...args);
      return r === undefined || typeof r === 'object' ? true : r;
    },
    /** Rompe todas las piezas de combate de un tipo ('tentacle', 'web', 'orb'…; sin tipo = todas). → cuántas */
    bossBreakPieces(kind = null) {
      const b = boss();
      if (!b || !b.pieces) return 0;
      const list = b.pieces.filter((p) => !p.dead && (!kind || p.kind === kind));
      for (const p of list) b.hitPiece(p, 9, 'explosion');
      return list.length;
    },
    bossFile,
  });
});
