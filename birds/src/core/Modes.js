// MODOS DE JUEGO INYECTABLES (4.0, docs/V4_SPEC.md §6). Fundación.
// GameScene juega CUALQUIER nivel ya construido que le pase un modo registrado aquí, y le devuelve el resultado,
// de forma que añadir un modo (Torre del Caos, Supervivencia, versiones ascendidas, guaridas de jefes, desafíos
// legendarios…) NO obliga a tocar GameScene.
//
//   Modes.register('tower', {
//     label: 'Torre del Caos',
//     buildLevel(data) → nivel            // nivel completo (mismo esquema que los de campaña). Se llama UNA vez
//                                         // por partida; «Reiniciar» repite ese mismo nivel.
//     worldId(data, level) → n            // opcional: mundo que da fondo/suelo/música por defecto (si no: data.worldId
//                                         // → level.world → 1)
//     onStart(scene) {}                   // opcional: la partida está montada (añadir fichas al HUD, etc.)
//     onWin(result, scene) → void | {scene, data}
//         result = {mode, levelId, stars, score, birdsLeft, coins (editable), rewards: [] (editable), extra: {},
//                   timeMs, correct, wrong, bestStreak, shots, kills, bossType, run (data.run), firstClear}
//         Sin devolver nada → pantalla de Victoria estándar con los botones de nav(). Devolviendo {scene, data} se
//         va directamente a esa escena (p. ej. la pantalla de «piso superado» del modo).
//     onLose(info, scene) → void | {scene, data}     // info = {mode, levelId, score, enemiesLeft, timeMs, run, extra}
//     nav(data, outcome, result) → { exit: {scene, data, label?}, retry: {scene, data} | null, next: {scene, data, label?} | null }
//         outcome = 'win' | 'lose' | 'pause'. Botones de Victoria / Derrota / Pausa → Salir.
//     firstClear(data, level) → bool      // opcional (por defecto false): +20 monedas de «primera vez»
//     rules: { comeback: false, powerups: false, hud: 'Piso 7' }   // opcional
//   });
//
// Lanzar una partida:  scene.start('Game', { mode: 'tower', run: {floor: 7, seed: 123}, worldId: 11 })
//   - `run` es el estado propio del modo (serializable): vuelve intacto en result.run / info.run y en las pantallas.
//   - `level`: si se pasa un nivel ya construido, se juega ese (no se llama a buildLevel).
//   - `onResult(outcome, payload, scene)`: función opcional por partida; se llama además de los ganchos del modo.
// Modo no registrado + `level` → modo 'custom': se juega, se pagan las monedas y se vuelve a `data.returnTo`
// ({scene, data}) o al Menú.

const REGISTRY = {};

const Modes = {
  register(id, def) {
    if (typeof id !== 'string' || !id || !def || typeof def !== 'object') return null;
    REGISTRY[id] = { id, label: id, ...def };
    return REGISTRY[id];
  },
  get(id) {
    return REGISTRY[id] || null;
  },
  has(id) {
    return !!REGISTRY[id];
  },
  ids() {
    return Object.keys(REGISTRY);
  },
  /** Datos de lanzamiento normalizados (para botones «Jugar» de las escenas de modo) */
  launch(scene, id, data = {}) {
    scene.scene.start('Game', { mode: id, ...data });
  },
};

/** Modo de respaldo para partidas con `level` inyectado y sin modo registrado */
export const CUSTOM_MODE = {
  id: 'custom',
  label: 'Partida especial',
  nav(data) {
    const back = data.returnTo && data.returnTo.scene ? data.returnTo : { scene: 'Menu', data: {} };
    return { exit: { label: 'Volver', ...back }, retry: { scene: 'Game', data }, next: null };
  },
};

export default Modes;
export { Modes };
