// Registro de JEFES (EXPANSIÓN 2.0): bossType → clase (todas extienden BossBase).
// Nivel: {type:'boss', bossType:'golem', x, y, ...}. Sin bossType → jefe v1 (entities/Boss.js) EXACTO.
// Este índice es de la fundación: para registrar otro jefe, NOTAS DE INTEGRACIÓN.
import Boss from '../Boss.js';
import BossBase from './BossBase.js';
import KingBoss from './KingBoss.js';
import GolemBoss from './GolemBoss.js';
import IceQueenBoss from './IceQueenBoss.js';
import LavaDragonBoss from './LavaDragonBoss.js';
import RobotBoss from './RobotBoss.js';
import ShadowLordBoss from './ShadowLordBoss.js';
import ShadowKingBoss from './ShadowKingBoss.js';
import GalacticEmperorBoss from './GalacticEmperorBoss.js';
import V4_BOSSES from './v4/index.js'; // 4.0: jefes finales 9-12 y los seis adicionales (un archivo por jefe)

export const BOSSES = {
  king: KingBoss,
  golem: GolemBoss,
  iceQueen: IceQueenBoss,
  lavaDragon: LavaDragonBoss,
  robot: RobotBoss,
  shadowLord: ShadowLordBoss,
  shadowKing: ShadowKingBoss,
  emperor: GalacticEmperorBoss,
  ...V4_BOSSES,
};

export const BOSS_IDS = Object.keys(BOSSES);

export function registerBoss(id, Cls) {
  BOSSES[id] = Cls;
}

/** Crea el jefe de una entrada de nivel {type:'boss', bossType?, ...} */
export function createBoss(scene, def) {
  const Cls = def.bossType && BOSSES[def.bossType];
  if (def.bossType && !Cls) console.warn('[bosses] bossType desconocido:', def.bossType, '→ jefe v1');
  return Cls ? new Cls(scene, def) : new Boss(scene, def);
}

/** Datos de presentación de un jefe (Colección, Selección de nivel…) */
export function bossInfo(bossType) {
  const Cls = BOSSES[bossType];
  if (!Cls) return { id: null, name: 'REY GREMLIN', texture: 'boss_king' };
  const cfg = BossBase.resolveConfig(Cls, {});
  return { id: bossType, name: cfg.name, texture: cfg.texture, hurtTexture: cfg.hurtTexture, color: cfg.color };
}

/** Textura del jefe de un nivel (boss_king si es un jefe v1 o no hay jefe) */
export function bossTextureForLevel(level) {
  const e = level && (level.enemies || []).find((x) => x.type === 'boss');
  return e && e.bossType ? bossInfo(e.bossType).texture : 'boss_king';
}

export { BossBase };
export default BOSSES;
