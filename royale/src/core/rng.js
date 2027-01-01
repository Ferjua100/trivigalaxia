// RNG determinista (mulberry32) — necesario para combates reproducibles y futuro online.
export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function createRng(seed = Math.floor(Math.random() * 4294967296)) {
  let a = (typeof seed === 'string' ? hashString(seed) : seed) >>> 0;
  const next = () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int(min, max) { return Math.floor(next() * (max - min + 1)) + min; },   // inclusivo
    range(min, max) { return next() * (max - min) + min; },
    pick(arr) { return arr[Math.floor(next() * arr.length)]; },
    chance(p) { return next() < p; },
    shuffle(arr) { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; },
    weighted(weights) { // { key: weight } → key
      const entries = Object.entries(weights).filter(([, w]) => w > 0);
      const total = entries.reduce((s, [, w]) => s + w, 0);
      let r = next() * total;
      for (const [k, w] of entries) { if ((r -= w) < 0) return k; }
      return entries.length ? entries[entries.length - 1][0] : null;
    },
    get seed() { return a; },
    // Online (instantáneas del combate): estado interno de 32 bits. setState no cambia la secuencia de next().
    getState() { return a >>> 0; },
    setState(v) { a = (Number(v) >>> 0) | 0; },
  };
}
export const rng = createRng();
