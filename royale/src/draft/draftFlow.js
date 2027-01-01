// ELECCIÓN (draft): máquina de estados PURA de la fase de elección (design/draft/ARCHITECTURE.md §3.4).
// La usan la pantalla local, la sala online y las pruebas. El tiempo siempre llega de fuera (segundos).
import { DRAFT_PAIRS, autoPick } from './draft.js';

const isBit = (v) => v === 0 || v === 1;

/**
 * createDraftFlow({ draft, side, pickSec, now }) →
 *   state() → { phase: 'pick'|'waiting'|'reveal'|'done', index, deadline, left(t), picks: [b|null ×4], auto: [bool ×4],
 *               rival: [b|null ×4], rivalCount, paused }
 *   pick(i, bit, t) → bool            solo la pareja actual; una vez
 *   tick(t) → { timedOut: i | null }  si venció el plazo: aplica autoPick y avanza
 *   pause(t) / resume(t)              «Ver carta» sin conexión (el reloj se para)
 *   setRival(picks)                   progreso del rival; con 4+4 pasa a 'reveal'
 *   finish()                          'reveal' → 'done'
 */
export function createDraftFlow({ draft, side = 0, pickSec = 15, now = 0 } = {}) {
  const sec = Math.max(1, Number(pickSec) || 15);
  const picks = Array(DRAFT_PAIRS).fill(null);
  const auto = Array(DRAFT_PAIRS).fill(false);
  let rival = Array(DRAFT_PAIRS).fill(null);
  let phase = 'pick';
  let index = 0;
  let deadline = (Number(now) || 0) + sec;
  let pausedAt = null;

  const rivalCount = () => rival.filter(isBit).length;
  function settle() {
    if (phase === 'done' || phase === 'reveal') return;
    if (index < DRAFT_PAIRS) { phase = 'pick'; return; }
    phase = rivalCount() >= DRAFT_PAIRS ? 'reveal' : 'waiting';
  }
  function advance(t) {
    index++;
    pausedAt = null;
    deadline = (Number(t) || 0) + sec;
    settle();
  }
  return {
    state() {
      return { phase, index, deadline, picks: picks.slice(), auto: auto.slice(), rival: rival.slice(), rivalCount: rivalCount(), paused: pausedAt != null,
        left: (t) => (phase !== 'pick' ? 0 : Math.max(0, deadline - (pausedAt != null ? pausedAt : (Number(t) || 0)))) };
    },
    pick(i, bit, t) {
      if (phase !== 'pick' || i !== index || !isBit(bit)) return false;
      picks[i] = bit;
      advance(t);
      return true;
    },
    tick(t) {
      if (phase !== 'pick' || pausedAt != null || (Number(t) || 0) < deadline) return { timedOut: null };
      const i = index;
      picks[i] = autoPick(draft, side, i);
      auto[i] = true;
      advance(t);
      return { timedOut: i };
    },
    pause(t) { if (phase === 'pick' && pausedAt == null) pausedAt = Number(t) || 0; },
    resume(t) {
      if (pausedAt == null) return;
      deadline += Math.max(0, (Number(t) || 0) - pausedAt);
      pausedAt = null;
    },
    setRival(list) {
      const src = list && typeof list === 'object' ? list : {};
      // Una elección ya vista no se «deshace» (los datos de la sala solo crecen).
      rival = rival.map((old, i) => (isBit(old) ? old : isBit(src[i]) ? src[i] : null));
      settle();
    },
    finish() { if (phase === 'reveal') phase = 'done'; return phase === 'done'; },
  };
}
