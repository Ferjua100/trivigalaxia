// TriviGalaxia · Arte — punto de entrada único (reexporta todos los módulos).
//   import { avatarEl, planetEl, createMascot, icon, logoEl, trophyEl } from '/js/art/index.js';
// Recuerda enlazar /js/art/art.css en el HTML. Guía completa: docs/CLIENT.md §9
export { avatarEl, frameEl, avatarWithFrame, AVATAR_SPECIES, AVATAR_EXTRAS, FRAME_STYLES } from './avatars.js';
export { planetEl, bossEl, PLANET_STYLES, BOSS_MOODS } from './planets.js';
export { createMascot, lumiEl, LUMI_MOODS } from './mascot.js';
export { guideEl, createGuide, currentGuide, guideInfo } from './guias/index.js';   // el guía elegido (docs/GUIAS.md); Lumi, si no hay otro
export { logoEl, appIconEl } from './logo.js';
export { icon, listIcons, hasIcon, coinEl, gemEl } from './icons.js';
export { rocketEl, ufoEl, podiumEl, emptyStateEl, EMPTY_KINDS, trophyEl, chestEl, wheelEl, medalEl, badgeEl } from './scenes.js';
export { rankEl, prizeEl, RANK_EMBLEMS } from './ranks.js';
