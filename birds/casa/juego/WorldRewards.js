// Multiplica Birds en la web · en lugar de src/progression/WorldRewards.js. El premio de cada mundo y de cada jefe lo da el servidor con el resultado de la
// partida; aquí solo se sabe cuál es y si ya se tiene, para enseñarlo.
import { WORLD_REWARDS, BOSS_REWARDS } from '../../src/data/collections.js';
import Cuenta from '../cuenta.js';

const adorno = (r) => (r?.cosmetic ? { cosmetic: r.cosmetic } : null), suyo = (r) => !!r?.cosmetic && Cuenta.tiene(r.cosmetic);
const nada = () => {};
export const WorldRewards = {
  rewardFor: (mundo) => adorno(WORLD_REWARDS[Number(mundo)]), isClaimed: (mundo) => suyo(WORLD_REWARDS[Number(mundo)]),
  bossRewardFor: (jefe) => adorno(BOSS_REWARDS[jefe]), isBossClaimed: (jefe) => suyo(BOSS_REWARDS[jefe]),
  checkWorld: () => null, grantBoss: () => null, checkAll: () => [], pending: () => [], attachGame: nada, showPending: nada,
};
export default WorldRewards;
