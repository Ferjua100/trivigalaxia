// El almacén: el árbol, quién escucha qué y las reglas. No sabe de red.
import { en, esNodo, igual, normal, partes, pon } from './arbol.js';
export function creaAlmacen({ reglas, now = Date.now, maxBytes = 200_000 }) {
  let datos = null; const hoja = () => ({ h: new Map(), o: new Set() }), oyentes = hoja(), ganchos = [], stats = { escrituras: 0, negadas: 0, avisos: 0, reglasMs: 0 };
  const sigue = (ps, crea) => { let n = oyentes; for (const p of ps) { let x = n.h.get(p); if (!x) { if (!crea) return null; n.h.set(p, x = hoja()); } n = x; } return n; };
  const lee = (auth, ps, t) => { const a = performance.now(), r = auth === true || A.reglas.puedeLeer(auth, datos, ps, t); stats.reglasMs += performance.now() - a; return r; };
  function escucha(auth, ruta, fn, corta) {
    const ps = partes(ruta); if (!lee(auth, ps, now())) return null;
    const o = { auth, ps, fn, corta }; sigue(ps, true).o.add(o); fn(null, en(datos, ps));
    return () => quita(o);
  }
  function quita(o) { const sube = (n, i) => { if (i === o.ps.length) n.o.delete(o); else { const h = n.h.get(o.ps[i]); if (h && sube(h, i + 1)) n.h.delete(o.ps[i]); } return !n.o.size && !n.h.size; }; sube(oyentes, 0); }
  function avisa(cambios, antes, t) {
    const por = new Map();                                                         // oyente → lo que le toca, junto
    for (const ps of cambios) {
      let n = oyentes;
      for (let i = 0; n; i++) { if (i === ps.length) break; for (const o of n.o) { if (!por.has(o)) por.set(o, []); por.get(o)?.push(ps.slice(i)); } n = n.h.get(ps[i]); }
      const baja = (m) => { for (const o of m.o) por.set(o, null); for (const h of m.h.values()) baja(h); };
      if (n) baja(n);
    }
    for (const [o, rel] of por) {
      const v = en(datos, o.ps); if (igual(en(antes, o.ps), v)) continue;
      if (!lee(o.auth, o.ps, t)) { quita(o); o.corta?.(); continue; }               // ya no puede mirar aquí: se le corta
      stats.avisos++;
      if (rel && v !== null) o.fn(rel.map((r) => [r.join('/'), en(v, r)])); else o.fn(null, v);
    }
  }
  /** sets: [[ruta, valor crudo]]. auth true = el propio servidor. → { error } | { puestos } (con las horas resueltas). */
  function escribe(auth, sets) {
    const t = now(), antes = datos; let ahora = datos, L;
    try { L = sets.map(([r, v]) => { const ps = partes(r); if (ps.length > 32 || ps.some((p) => p.length > 768 || /[.$#[\]]/.test(p))) throw new Error('ruta'); return [ps, normal(v, t)]; }); } catch (e) { return { error: 'invalid', por: e.message }; }
    for (const [ps, v] of L) ahora = pon(ahora, ps, v);
    if (auth !== true) {
      const a = performance.now(); let mal = null;
      for (const [ps] of L) { mal = A.reglas.puedeEscribir(auth, antes, ahora, ps, t); if (mal) break; }
      stats.reglasMs += performance.now() - a;
      mal ??= ganchos.reduce((m, g) => m ?? g.antes?.(auth, L, antes, ahora) ?? null, null);
      if (mal) { stats.negadas++; return { error: 'permission_denied', por: mal }; }
    }
    stats.escrituras++; datos = ahora;
    avisa(L.map(([ps]) => ps), antes, t);
    for (const g of ganchos) g.despues?.(auth, L, antes, ahora);
    return { puestos: L };
  }
  const A = {
    reglas, stats, ganchos, escucha, escribe, now,
    lee: (auth, ruta) => { const ps = partes(ruta); return lee(auth, ps, now()) ? { v: en(datos, ps) } : { error: 'permission_denied' }; },
    compara: (auth, ruta, esperado, nuevo) => { const cur = en(datos, partes(ruta)); return igual(cur, normal(esperado, 0)) ? escribe(auth, [[ruta, nuevo]]) : { error: 'datastale', v: A.lee(auth, ruta).error ? undefined : cur, ciego: !!A.lee(auth, ruta).error }; },
    get datos() { return datos; }, set datos(v) { datos = v; }, maxBytes, esNodo,
    oyentes: () => { let n = 0; const b = (m) => { n += m.o.size; for (const h of m.h.values()) b(h); }; b(oyentes); return n; },
  };
  return A;
}
