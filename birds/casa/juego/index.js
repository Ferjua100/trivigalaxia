// Multiplica Birds en la web · en lugar de src/progression/index.js: qué pasa al acertar, al ganar y al encontrar algo. El juego apunta lo jugado en su partida;
// monedas, cofres, misiones y logros los lleva la cuenta (../cuenta.js y el servidor).
import EventBus from '../../src/core/EventBus.js';
import SaveManager from '../../src/core/SaveManager.js';
import { WORLDS } from '../../src/data/worlds.js';
import { rankIndex } from '../../src/data/profile.js';
import OverlayScene, { Overlay } from '../../src/scenes/OverlayScene.js';
import { isWorldComplete } from '../../src/ui/MapProgress.js';
import { PREMIOS_ALBUM } from '../../../shared/birds/niveles.js';
import { TOPES_DICHO } from '../../../shared/birds/progreso.js';
import Cuenta from '../cuenta.js';
import Chests from './Chests.js';
import Progression, { bumpCounter, ensureSchema, persistSoon } from './Progression.js';

const cuantos = (x) => Object.keys(x ?? {}).length;
/** Lo encontrado, en totales: lo que pide POST /api/birds/contar. El servidor lo junta con lo que ya sabía, y cada cosa solo sube. */
const TOTALES = {
  descubrimientos: (s, e) => cuantos(e.objects) + cuantos(s.collection?.secrets) + cuantos(s.secretLevels?.discovered) + Object.values(e.encounters ?? {}).filter((v) => v?.seen || v?.defeated).length + cuantos(e.routes) + cuantos(e.structures),
  reliquias: (s, e) => e.relics, cofres: (s, e) => e.chests, sello: (s, e) => e.fragments, llaves: (s, e) => Math.max(e.keysFound || 0, e.keys || 0),
  enemigos: (s) => cuantos(s.collection?.enemiesSeen),
  alas: (s) => rankIndex(s.endgame?.rank?.id) + 1, torre: (s) => s.endgame?.tower?.bestFloor, oleada: (s) => s.endgame?.survival?.bestWave,
  bloques: (s) => s.achievements?.counters?.blocks,
};
function totales() {
  const s = ensureSchema(), sale = {};
  for (const [k, tope] of Object.entries(TOPES_DICHO)) { const n = Math.min(tope, Math.floor(Number(TOTALES[k]?.(s, s.exploration ?? {})) || 0)); if (n > 0) sale[k] = n; }
  const album = PREMIOS_ALBUM.filter((id) => s.album?.claimed?.[id]);
  return { ...sale, ...(album.length && { album }) };
}

function alContestar({ correct, ms, shielded } = {}) {
  const { progression: p, achievements } = ensureSchema();
  if (correct) {
    bumpCounter('correct'); p.streak += 1;
    achievements.counters.bestStreak = Math.max(achievements.counters.bestStreak || 0, p.streak);
    if (Number(ms) > 0 && ms < 3000) bumpCounter('fast');
  } else { if (!shielded) p.streak = 0; p.levelWrong += 1; }
  persistSoon();
}
let juego = null, ultimo = null;
function alGanar({ worldId, levelIndex, stars = 0 } = {}) {
  const { progression: p } = ensureSchema(), escena = juego?.scene.getScene('Game'), modo = escena?.mode || 'campaign';
  ultimo = escena?.level?.id || `${worldId}-${levelIndex + 1}`;
  if (p.levelWrong === 0) p.perfectLevels += 1;
  if (modo === 'campaign') {
    p.bestStars[ultimo] = Math.max(p.bestStars[ultimo] || 0, stars);
    for (const w of WORLDS) if (!p.worldsDone.includes(w.id) && isWorldComplete(w.id)) p.worldsDone.push(w.id);
    // los avisos de ahora los enseña la pantalla de Victoria
    Progression.quiet = true; Progression.checkWorldBirds(); Progression.quiet = false;
  }
  p.levelWrong = 0;
  SaveManager.save();
}
function alVencerJefe({ worldId } = {}) {
  const { bossesBeaten: ya } = ensureSchema().progression, id = ultimo || `boss-${worldId}`;
  bumpCounter('bosses');
  if (!ya.includes(id)) ya.push(id);
  SaveManager.save();
}

let hecho = false;
export function initProgression(game) {
  if (game) juego = game;
  if (hecho) return;
  hecho = true;
  ensureSchema(); Cuenta.espejo(); Cuenta.cuentaCon(totales);
  if (juego && !juego.scene.getScene('Overlay')) juego.scene.add('Overlay', OverlayScene, false);
  Overlay.setGame(juego);
  const cuando = { answer: alContestar, 'enemy:killed': () => { bumpCounter('kills'); persistSoon(); }, 'block:destroyed': () => { bumpCounter('blocks'); persistSoon(); }, 'level:complete': alGanar, 'boss:defeated': alVencerJefe, 'level:fail': () => { ensureSchema().progression.levelWrong = 0; }, 'settings:changed': ensureSchema };
  for (const [que, f] of Object.entries(cuando)) EventBus.on(que, f);
  for (const que of ['pickup:collected', 'secret:found']) EventBus.on(que, () => Cuenta.coge());
  Progression.quiet = true; Progression.checkWorldBirds(); Progression.quiet = false;      // los de una partida de antes, sin avisos
}
export default initProgression;
export { Progression, Chests, Overlay };
