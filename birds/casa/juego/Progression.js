// Multiplica Birds en la web · en lugar de src/progression/Progression.js. Monedas, ayudas y adornos salen de la cuenta (../cuenta.js); aquí no se suma nada.
// Se queda lo que es del juego: las claves de la partida que otros leen, las cuentas de lo jugado y los pájaros que se abren al avanzar.
import EventBus from '../../src/core/EventBus.js';
import SaveManager from '../../src/core/SaveManager.js';
import { BIRDS, getBird } from '../../src/data/birds.js';
import { getSkin } from '../../src/data/shop.js';
import { isWorldComplete, isWorldUnlocked } from '../../src/ui/MapProgress.js';
import { Overlay } from '../../src/scenes/OverlayScene.js';
import Cuenta from '../cuenta.js';

const objeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);
const seccion = (donde, clave) => { if (!objeto(donde[clave])) donde[clave] = {}; return donde[clave]; };

let reloj = 0;
/** Agrupa los guardados de una ráfaga. */
export function persistSoon() { clearTimeout(reloj); reloj = setTimeout(() => SaveManager.save(), 400); }

/** Las claves de más que el juego espera en la partida. */
export function ensureSchema() {
  const s = SaveManager.get();
  seccion(s, 'inventory'); seccion(s.birds, 'selectedSkin'); seccion(s.achievements, 'counters'); seccion(s.achievements, 'unlocked');
  if (!Array.isArray(seccion(s, 'skins').owned)) s.skins.owned = [];
  const nueva = !objeto(s.progression), p = seccion(s, 'progression');
  if (nueva) p.bestStars = Object.fromEntries(Object.entries(s.progress.levels ?? {}).map(([id, l]) => [id, l?.stars || 0]));
  seccion(p, 'bestStars');
  for (const k of ['worldsDone', 'bossesBeaten']) if (!Array.isArray(p[k])) p[k] = [];
  for (const k of ['perfectLevels', 'streak', 'levelWrong']) if (!Number.isFinite(p[k])) p[k] = 0;
  return s;
}
/** Lo jugado, en números: aciertos, racha, enemigos, bloques, jefes. */
export const counters = () => ensureSchema().achievements.counters;
export function bumpCounter(clave, n = 1) { const c = counters(); return (c[clave] = (c[clave] || 0) + n); }

const nada = () => {};
const Progression = {
  /** true mientras se cierra un nivel: los avisos los enseña la pantalla de Victoria. */
  quiet: false,
  get coins() { return Cuenta.monedas; },
  // Lo que daba el juego por su cuenta ya no lo da nadie más que el servidor
  addCoins: nada, addGems: nada, grantChest: nada, addItem: nada, resetSession: nada, addXP: () => [],

  isBirdUnlocked: (id) => ensureSchema().birds.unlocked.includes(id),
  unlockBird(id, source = '') {
    const s = ensureSchema(), bird = getBird(id);
    if (!bird || s.birds.unlocked.includes(id)) return false;
    s.birds.unlocked.push(id); s.birds.selectedSkin[id] ||= 'default';
    SaveManager.save();
    EventBus.emit('bird:unlocked', { id, source });
    if (!this.quiet) Overlay.notify({ kind: 'bird', title: '¡Nuevo pájaro!', text: bird.name, icon: bird.texture });
    return true;
  },
  /** Los que se abren al llegar a un mundo, al completar el de antes o al completar el suyo. */
  checkWorldBirds() {
    const abre = { worldComplete: isWorldComplete, world: (w) => isWorldUnlocked(w) || (w > 1 && isWorldComplete(w - 1)) };
    return BIRDS.filter((b) => !this.isBirdUnlocked(b.id) && abre[b.unlock?.type]?.(Number(b.unlock.value)) && this.unlockBird(b.id, 'world')).map((b) => b.id);
  },

  ownsSkin: (id) => id === 'default' || Cuenta.tiene(id),
  getEquippedSkin(birdId) { const id = (ensureSchema().birds.selectedSkin || {})[birdId]; return !id || id === 'default' ? null : getSkin(id); },
  getInventory: () => ({ ...ensureSchema().inventory }),
  consumeItem: (id) => Cuenta.gasta(id),
};
export default Progression;
export { Progression };
