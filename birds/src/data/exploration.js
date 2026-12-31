// RECOMPENSAS DE EXPLORACIÓN (3.0). Dueño: agente "pickups". Sin dependencias de Phaser.
// La lógica vive en progression/Exploration.js; aquí solo hay datos.
//
//  ARTIFACT / ARTIFACT_MILESTONES  el artefacto legendario (8 fragmentos) y lo que da por el camino
//  BADGES                          insignias de explorador por nº de descubrimientos
//  ALT_BACKGROUNDS                 fondos alternativos para la pantalla de título y el entrenamiento
//  HINT_PRICE / HINT_EVERY_CORRECT pistas: se compran con monedas o se ganan acertando
//  KEYS_PER_CHEST                  llaves que hacen falta para forjar un cofre legendario en el Álbum
//
// Requisito genérico `req` (lo evalúa Exploration.meets): {kind, n?, id?}
//   kind: 'discoveries' | 'fragments' | 'chests' | 'relics' | 'goldStars' | 'maps' | 'keys' (llaves
//         encontradas en total) | 'gems' (gemas de colección) | 'gemSets' (tríos rojo+azul+verde) |
//         'secretLevels' (niveles secretos descubiertos) | 'encounters' | 'routes' | 'badge' (id)
//
// Campos que este agente añade DENTRO de save.exploration (sin migración; ver docs/V3_SPEC.md §2):
//   keysFound (nº)            llaves encontradas en total (keys = llaves sin gastar)
//   artifactClaimed {id: t}   hitos del artefacto ya cobrados
//   badgeRewards {id: t}      insignias cuyo premio ya se entregó
//   legendaryChests (nº)      cofres legendarios por abrir   ·   legendaryOpened (nº)
//   hintTokens (nº)           pistas disponibles sin gastar  ·   hintCorrect (nº) aciertos hacia la siguiente
//   altBg (string)            fondo alternativo elegido ('' = el clásico)
//   phoenixCompanion (bool)   el Fénix se une como pájaro extra en campaña y secretos (por defecto sí)

import { ARTIFACT_FRAGMENTS } from './pickups.js';

export const ARTIFACT = {
  id: 'phoenix_seal',
  name: 'El Sello del Fénix',
  texture: 'obj_artifact',
  fragmentTexture: 'obj_fragment',
  total: ARTIFACT_FRAGMENTS,
  description: 'Un sello antiguo roto en 8 trozos. Dicen que, al unirlo, despierta el pájaro más raro de todos: el Fénix.',
};

/** Lo que se consigue al reunir fragmentos (además de los niveles secretos con condición 'fragments') */
export const ARTIFACT_MILESTONES = [
  { id: 'art2', n: 2, label: '100 monedas y una pista', reward: { coins: 100, hints: 1 } },
  { id: 'art4', n: 4, label: 'Estela «Brasas del fénix»', reward: { cosmetic: 'trail_embers', gems: 5 } },
  { id: 'art6', n: 6, label: 'Un cofre legendario', reward: { legendaryChests: 1, gems: 5 } },
  { id: 'art8', n: 8, label: 'El pájaro secreto: Fénix', reward: { bird: 'phoenix', cosmetic: 'acc_medallion' } },
];

/** Insignias de explorador: `need` descubrimientos (objetos, secretos, niveles secretos, encuentros, rutas…) */
export const BADGES = [
  { id: 'explorer_bronze', name: 'Explorador de bronce', icon: 'icon_badge_bronze', color: 0xcd7f32, need: 5, reward: { coins: 100, hints: 1 }, text: 'Tus primeros 5 descubrimientos.' },
  { id: 'explorer_silver', name: 'Explorador de plata', icon: 'icon_badge_silver', color: 0xb8c4d0, need: 15, reward: { coins: 200, gems: 5, legendaryChests: 1 }, text: '15 descubrimientos: ¡ya nada se te escapa!' },
  { id: 'explorer_gold', name: 'Explorador de oro', icon: 'icon_badge_gold', color: 0xffc93c, need: 30, reward: { gems: 10, legendaryChests: 1, hints: 2 }, text: '30 descubrimientos. Un auténtico buscatesoros.' },
  { id: 'explorer_legend', name: 'Explorador legendario', icon: 'icon_badge_legend', color: 0xb388ff, need: 50, reward: { gems: 25, legendaryChests: 2 }, text: '50 descubrimientos. ¡Leyenda de la exploración!' },
];

export function getBadge(id) {
  return BADGES.find((b) => b.id === id) || null;
}

/** Fondos alternativos (pantalla de título y entrenamiento). Se eligen en Álbum → Descubrimientos → Fondos. */
export const ALT_BACKGROUNDS = [
  { id: '', name: 'Clásico', key: null, req: null, text: 'El de siempre.' },
  { id: 'bg_v_forestfalls', name: 'Las cascadas del bosque', key: 'bg_v_forestfalls', req: { kind: 'goldStars', n: 3 } },
  { id: 'bg_s_6', name: 'La cala pirata', key: 'bg_s_6', req: { kind: 'maps', n: 2 } },
  { id: 'bg_s_4', name: 'La cámara del tesoro', key: 'bg_s_4', req: { kind: 'chests', n: 5 } },
  { id: 'bg_v_floatisles', name: 'Las islas flotantes', key: 'bg_v_floatisles', req: { kind: 'gemSets', n: 1 } },
  { id: 'bg_s_3', name: 'La caverna de la aurora', key: 'bg_s_3', req: { kind: 'badge', id: 'explorer_silver' } },
  { id: 'bg_s_8', name: 'El observatorio cósmico', key: 'bg_s_8', req: { kind: 'fragments', n: ARTIFACT_FRAGMENTS } },
];

export const HINT_PRICE = 80; //          monedas por pista
export const HINT_EVERY_CORRECT = 25; //  cada N aciertos se gana una pista
export const KEYS_PER_CHEST = 3; //       llaves para forjar un cofre legendario

/** Texto de un requisito para niños ('Abre 5 cofres') */
export function reqText(req) {
  if (!req) return 'Disponible';
  const n = req.n || 1;
  switch (req.kind) {
    case 'discoveries':
      return `Haz ${n} descubrimientos`;
    case 'fragments':
      return n >= ARTIFACT_FRAGMENTS ? 'Completa el Sello del Fénix' : `Reúne ${n} fragmentos del artefacto`;
    case 'chests':
      return `Abre ${n} ${n === 1 ? 'cofre' : 'cofres'} en los niveles`;
    case 'relics':
      return `Encuentra ${n} ${n === 1 ? 'reliquia' : 'reliquias'}`;
    case 'goldStars':
      return `Encuentra ${n} ${n === 1 ? 'estrella dorada' : 'estrellas doradas'}`;
    case 'maps':
      return `Encuentra ${n} ${n === 1 ? 'mapa del tesoro' : 'mapas del tesoro'}`;
    case 'keys':
      return `Encuentra ${n} ${n === 1 ? 'llave' : 'llaves'}`;
    case 'gems':
      return `Reúne ${n} gemas de colección`;
    case 'gemSets':
      return n === 1 ? 'Reúne una gema de cada color' : `Reúne ${n} juegos de gemas (una de cada color)`;
    case 'secretLevels':
      return `Descubre ${n} ${n === 1 ? 'nivel secreto' : 'niveles secretos'}`;
    case 'encounters':
      return `Vence a ${n} ${n === 1 ? 'enemigo especial' : 'enemigos especiales'}`;
    case 'routes':
      return `Encuentra ${n} ${n === 1 ? 'camino secreto' : 'caminos secretos'}`;
    case 'badge': {
      const b = getBadge(req.id);
      return b ? `Consigue la insignia «${b.name}»` : 'Consigue una insignia de explorador';
    }
    default:
      return 'Sigue explorando';
  }
}

export default { ARTIFACT, ARTIFACT_MILESTONES, BADGES, ALT_BACKGROUNDS, HINT_PRICE, HINT_EVERY_CORRECT, KEYS_PER_CHEST };
