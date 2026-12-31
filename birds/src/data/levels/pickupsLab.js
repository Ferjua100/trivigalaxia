// LABORATORIO DE OBJETOS 3.0 (agente "pickups"): UN nivel de pruebas con todos los tipos de objeto.
// NO forma parte de la campaña ni de los secretos (no se importa desde data/levels/index.js); los
// diseñadores de niveles colocan los objetos de verdad en sus mundos. Se juega solo desde QA:
//   const { PICKUPS_LAB } = await import('/src/data/levels/pickupsLab.js');
//   __MB.goto('Game', { worldId: 1, levelIndex: 0, customLevel: PICKUPS_LAB });
// (modo 'lab': no guarda progreso de campaña; los objetos SÍ se guardan en save.exploration con ids 'lab:…')
//
// Sirve de EJEMPLO de cada campo de level.pickups (data/pickups.js):
//   · objetos sueltos en el aire (gemas, estrella dorada, reliquia, mapa, fragmento)
//   · llave ESCONDIDA detrás de una estructura con tag (hiddenBehind)
//   · cofre de madera con CANDADO MATEMÁTICO (mathLock) y un objeto dentro (contains)
//   · cofre dorado con CERRADURA (key: gasta una llave)
//   · cofre legendario escondido + candado

import { G, box, foe, frame } from './helpers.js';

const F = frame('wood', 2060, G, 150, 110);

export const PICKUPS_LAB = {
  id: 'LAB-pickups',
  labId: 'lab-pickups',
  name: 'Laboratorio de objetos',
  world: 1,
  archetype: 'laboratorio-objetos',
  birds: ['red', 'red', 'red', 'red', 'red', 'red'],
  tables: [2, 5],
  objective: { type: 'destroyAll', text: '¡Recoge todos los objetos escondidos!' },
  starThresholds: [5000, 20000, 40000],
  randomEvents: false,
  randomEncounters: false,
  noCompanion: false,
  blocks: [
    // murete: estructura con tag que esconde la llave
    { ...box('wood', 1240, G, 48), tag: 'murete' },
    { ...box('wood', 1240, G - 48, 48), tag: 'murete' },
    // pila de cristal que esconde el cofre legendario
    { ...box('glass', 1760, G, 44), tag: 'vitrina' },
    { ...box('glass', 1760, G - 44, 44), tag: 'vitrina' },
    ...F.blocks,
  ],
  enemies: [foe('basic', 2060, G), foe('basic', 2060, F.top)],
  structures: [
    { tag: 'murete', name: 'El murete de madera' },
    { tag: 'vitrina', name: 'La vitrina de cristal' },
  ],
  pickups: [
    // sueltos (se cogen tocándolos con un pájaro)
    { id: 'lab:gema-roja', type: 'gem', variant: 'red', pos: { x: 560, y: 420 } },
    { id: 'lab:gema-azul', type: 'gem', variant: 'blue', pos: { x: 760, y: 330 } },
    { id: 'lab:gema-verde', type: 'gem', variant: 'green', pos: { x: 960, y: 330 } },
    { id: 'lab:estrella', type: 'goldStar', pos: { x: 1120, y: 420 } },
    { id: 'lab:reliquia', type: 'relic', pos: { x: 1400, y: 560 } },
    { id: 'lab:mapa', type: 'map', pos: { x: 1540, y: 430 } },
    { id: 'lab:fragmento', type: 'fragment', pos: { x: 1900, y: 380 } },
    // escondida detrás del murete
    { id: 'lab:llave', type: 'key', pos: { x: 1240, y: G - 50 }, hiddenBehind: 'murete', name: 'Llave del murete' },
    // cofre de madera con candado matemático (3 seguidas) y una gema dentro
    { id: 'lab:cofre', type: 'chest', pos: { x: 1480, y: G - 40 }, mathLock: { sequence: 3 }, reward: { coins: 40 }, contains: [{ type: 'gem', variant: 'blue' }] },
    // cofre dorado con cerradura: necesita una llave
    { id: 'lab:cofre-oro', type: 'chest', gold: true, key: true, pos: { x: 1620, y: G - 40 }, contains: [{ type: 'fragment' }] },
    // cofre legendario escondido tras la vitrina, con candado de 2
    { id: 'lab:cofre-legendario', type: 'chest', legendary: true, pos: { x: 1760, y: G - 44 }, hiddenBehind: 'vitrina', mathLock: { sequence: 2 } },
  ],
};

export default PICKUPS_LAB;
