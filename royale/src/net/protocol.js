// Protocolo de las partidas online (design/online/ARCHITECTURE.md §4.1): codificación de comandos en la red.
// Los dos clientes encolan en el motor EXACTAMENTE la forma decodificada (posiciones redondeadas a 1/100 de casilla), así
// el que envía y el que recibe aplican el mismo comando bit a bit.
//
//   k  tipo del motor   p
//   d  deploy           { c: cardId, x: int, y: int, b: 0 | statMult·100 }
//   a  ability          { u: unitId, q: quality·100 (int), x?: int, y?: int }
//   e  emote            { e: emoteId }
//   b  bonusElixir      { a: amount·100 (int) }
//   s  surrender        {}
// Mensaje completo en la red: { n, t, k, p } (n = número de orden del que lo envía, desde 0; t = tick del motor).

// 2: partidas Amistosas (meta.friendly y retos con friendly). Un cliente sin ellas no se empareja con uno que las tiene.
// 3: Elección (meta.draft, retos con draft, cola draftQueue y elecciones en rooms/…/draft). Sin comandos nuevos.
export const PROTOCOL = 3;
const q100 = (v) => Math.round(Number(v) * 100) || 0;

/** Comando del motor { type, payload } → { k, p } de la red. null si el tipo no viaja por la red. */
export function encodeCommand(type, payload = {}) {
  switch (type) {
    case 'deploy': {
      const sm = Number(payload.buff?.statMult);
      return { k: 'd', p: { c: String(payload.cardId), x: q100(payload.x), y: q100(payload.y), b: sm > 1 ? q100(sm) : 0 } };
    }
    case 'ability': {
      const p = { u: Math.round(Number(payload.unitId)) || 0, q: q100(payload.quality) };
      if (payload.x != null && payload.y != null) { p.x = q100(payload.x); p.y = q100(payload.y); }
      return { k: 'a', p };
    }
    case 'emote': return { k: 'e', p: { e: String(payload.emoteId || '') } };
    case 'bonusElixir': return { k: 'b', p: { a: q100(payload.amount ?? 1) } };
    case 'surrender': return { k: 's', p: {} };
    default: return null;
  }
}

/** { k, p } de la red → { type, payload } del motor (null si no es válido). Tolera p ausente (la base de datos borra {}). */
export function decodeCommand(k, p = {}) {
  p = p || {};
  switch (k) {
    case 'd': {
      if (typeof p.c !== 'string' || !Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
      const b = Number(p.b) || 0;
      return { type: 'deploy', payload: { cardId: p.c, x: p.x / 100, y: p.y / 100, buff: b > 100 ? { statMult: b / 100 } : null } };
    }
    case 'a': {
      if (!Number.isFinite(p.u)) return null;
      const payload = { unitId: p.u, quality: (Number(p.q) || 0) / 100 };
      if (Number.isFinite(p.x) && Number.isFinite(p.y)) { payload.x = p.x / 100; payload.y = p.y / 100; }
      return { type: 'ability', payload };
    }
    case 'e': return { type: 'emote', payload: { emoteId: String(p.e || '') } };
    case 'b': return { type: 'bonusElixir', payload: { amount: (Number(p.a) || 0) / 100 } };
    case 's': return { type: 'surrender', payload: {} };
    default: return null;
  }
}

/** ¿Mensaje de comando bien formado? { n: entero ≥ 0, t: entero ≥ 1, k: d|a|e|b|s }. */
export function isWireCommand(m) {
  return !!m && Number.isInteger(m.n) && m.n >= 0 && Number.isInteger(m.t) && m.t >= 1 && /^[dabes]$/.test(String(m.k || ''));
}

/** Clave de la base de datos para el comando n («000042»): ordena bien como texto. */
export const cmdKey = (n) => String(n).padStart(6, '0');

/**
 * Filtro DETERMINISTA de comandos para el lockstep (opción guard de createLockstepDriver). Los dos clientes lo aplican
 * igual porque solo depende de la lista de comandos de ese bando (todos los anteriores, por n). Frena trampas de un
 * cliente modificado (design/online/ARCHITECTURE.md §11): no puede valer más que lo que consigue quien acierta todo.
 *   - deploy con potencia: solo cartas «×» (mathGate), como mucho su statMult, y no más de una cada
 *     (mathGateCooldown − 1) s; si no, sale sin potenciar.
 *   - bonusElixir: como mucho la energía del bonus matemático y no dos en menos de BONUS_GAP_TICKS.
 *   - ability: calidad entre 0 y 1.
 *   - Touchdown (allowMath false): sin potencias ni bonus (online no hay preguntas en Touchdown).
 * La pregunta se responde en el cliente: un tramposo puede «acertar» siempre, pero no ganar más que eso.
 * o = { content, rules, allowMath, ticksPerSec }
 */
export const BONUS_GAP_TICKS = 90;
export function createCommandGuard({ content = null, rules = {}, allowMath = true, ticksPerSec = 30 } = {}) {
  const gateGap = Math.max(0, ((rules?.mathGateCooldown ?? 18) - 1) * ticksPerSec);
  const bonusMax = Number(rules?.mathBonus?.elixir) || 2;
  const recent = (list, m, gap, pred) => {
    for (let i = m.n - 1, seen = 0; i >= 0 && seen < 400; i--, seen++) {
      const c = list[i];
      if (c && c.t > m.t - gap && c.t <= m.t && pred(c)) return true;
    }
    return false;
  };
  return function guard(side, m, dec, list = []) {
    if (!dec) return null;
    switch (dec.type) {
      case 'deploy': {
        const b = dec.payload.buff;
        if (!b) return dec;
        const def = content?.cardsById?.[dec.payload.cardId];
        const cap = Number(def?.mathGate?.bonus?.statMult) || 1.2;
        const ok = allowMath && !!def?.mathGate && !recent(list, m, gateGap, (c) => c.k === 'd' && Number(c.p?.b) > 100);
        return { ...dec, payload: { ...dec.payload, buff: ok ? { statMult: Math.min(cap, b.statMult) } : null } };
      }
      case 'bonusElixir': {
        if (!allowMath || recent(list, m, BONUS_GAP_TICKS, (c) => c.k === 'b')) return null;
        const a = Math.max(0, Math.min(bonusMax, Number(dec.payload.amount) || 0));
        return a > 0 ? { ...dec, payload: { amount: a } } : null;
      }
      case 'ability': return { ...dec, payload: { ...dec.payload, quality: Math.max(0, Math.min(1, Number(dec.payload.quality) || 0)) } };
      default: return dec;
    }
  };
}
