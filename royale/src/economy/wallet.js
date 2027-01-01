// Monedero: oro y gemas. Sin dinero real. Toda la economía pasa por aquí.
// La lógica pura (normalizePrice, affordable) se exporta para poder probarla sin DOM.

/** Precio normalizado { gold, gems } con enteros >= 0. Precio vacío = gratis. */
export function normalizePrice(price) {
  const p = price || {};
  return { gold: Math.max(0, Math.floor(Number(p.gold) || 0)), gems: Math.max(0, Math.floor(Number(p.gems) || 0)) };
}
export const isFree = (price) => { const p = normalizePrice(price); return p.gold === 0 && p.gems === 0; };

/** ¿Llega el saldo para el precio? */
export function affordable(balance, price) {
  const p = normalizePrice(price);
  return (balance?.gold || 0) >= p.gold && (balance?.gems || 0) >= p.gems;
}

/** Cuánto falta para poder pagar → { gold, gems } (0 si no falta). */
export function missingFor(balance, price) {
  const p = normalizePrice(price);
  return { gold: Math.max(0, p.gold - (balance?.gold || 0)), gems: Math.max(0, p.gems - (balance?.gems || 0)) };
}

export function createWallet(ctx) {
  const emit = (e, p) => ctx.bus?.emit?.(e, p);
  const read = () => { const w = ctx.store.get().wallet || {}; return { gold: w.gold || 0, gems: w.gems || 0 }; };

  function add(amount = {}, source = 'unknown') {
    const gems = 0;   // [web] no hay gemas; las monedas son las de la cuenta y cuánto se paga lo dice la caja (royale/casa/caja.js)
    const gold = ctx.caja.paga(Math.max(0, Math.round(Number(amount.gold) || 0)), source);
    if (!gold) return { ...read(), dado: 0 };
    ctx.store.update((s) => {
      s.wallet = s.wallet || { gold: 0, gems: 0 };
      s.wallet.gold = ctx.caja.estado.saldo;
      s.stats = s.stats || {};
      s.stats.goldEarned = (s.stats.goldEarned || 0) + gold;
      s.stats.gemsEarned = (s.stats.gemsEarned || 0) + gems;
    });
    const w = read();
    emit('wallet:changed', { gold: w.gold, gems: w.gems, delta: { gold, gems }, source });
    return { ...w, dado: gold };
  }

  function canAfford(price) { return ctx.caja.llega(normalizePrice(price).gold); }

  /** Cobra el precio. Devuelve false (sin cambiar nada) si no llega el saldo. */
  function spend(price, reason = 'unknown') {
    const p = normalizePrice(price);
    if (!p.gold && !p.gems) return true;
    if (p.gems || !ctx.caja.cobra(p.gold, reason)) return false;
    ctx.store.update((s) => {
      s.wallet.gold = ctx.caja.estado.saldo;
    });
    const w = read();
    emit('wallet:changed', { gold: w.gold, gems: w.gems, delta: { gold: -p.gold, gems: -p.gems }, source: reason });
    emit('wallet:spent', { gold: p.gold, gems: p.gems, reason });
    return true;
  }

  return { get: read, add, canAfford, spend, missing: (price) => (canAfford(price) ? { gold: 0, gems: 0 } : missingFor(read(), price)) };
}
