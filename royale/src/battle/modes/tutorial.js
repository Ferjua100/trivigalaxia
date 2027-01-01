// Batallas de práctica del tutorial: 3 torres por bando como la clásica, pero deterministas y amables.
// - La mano sale en el orden del mazo (sin barajar) para que el entrenador pueda señalar «esta carta».
// - Si la IA no tiene energía (modifiers.aiElixirMult = 0) no juega nunca: el rival solo hace lo que pide el guion
//   con el comando { side: 1, type: 'tutorialSpawn', payload: { unit, x, y, count, level } }.
// - Al acabar el tiempo nadie pierde por empate: gana quien tenga más coronas y, si hay empate, el jugador.
import { setupTowers } from './classic.js';

export default {
  timed: true,
  usesAI: true,
  setup(eng, opts) {
    setupTowers(eng, opts, [0, 1]);
    const mods = opts.modifiers || {};
    for (const p of eng.state.players) {
      p.hand = p.deck.slice(0, 4);
      p.queue = p.deck.slice(4);
    }
    // (Sin energía de verdad: el motor lee aiElixirMult con «|| 1», así que aquí también se para la regeneración.)
    if ((mods.aiElixirMult ?? 1) === 0) { eng.state.players[1].elixir = 0; eng.state.players[1].elixirMult = 0; }
    eng.state.modeData = { tutorial: true, spawned: 0 };
  },
  // El poder especial de las cartas del jugador se carga enseguida (la lección no hace esperar 10 s).
  onTick(eng) {
    for (const e of eng.state.entities) if (e.side === 0 && e.active && !e.tutorialCd) { e.tutorialCd = true; e.active.cd = Math.min(e.active.cd, 1.5); }
  },
  onCommand(eng, cmd) {
    if (cmd.type !== 'tutorialSpawn' || cmd.side !== 1) return;
    const { unit, x = 9, y = 8, count = 1, level = 1 } = cmd.payload || {};
    const n = Math.max(1, Math.min(6, count));
    for (let i = 0; i < n; i++) {
      const u = eng.spawnUnit(unit, 1, x + (i - (n - 1) / 2) * 0.9, y, { level, deploy: true });
      if (u) { u.tutorialSpawn = true; eng.state.modeData.spawned++; }
    }
    eng.emit('tutorialSpawn', { unit, count: n });
  },
  onTimeUp(eng) {
    const [a, b] = eng.state.players;
    eng.end(b.crowns > a.crowns ? 1 : 0, 'time');
    return true;
  },
};
