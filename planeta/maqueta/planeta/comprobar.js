// Lo que el servidor mira ANTES de guardar nada. Sin DOM y sin dibujos: solo datos. Todo devuelve null si está bien o una palabra que dice qué falla.
// Lo que llega de un navegador puede ser cualquier cosa: aquí no se arregla nada, o vale entero o no se guarda.
//   revisaCosas(cosas, { casa, topes, colores })            la lista de una tierra (casa: false) o de un jardín (casa: true)
//   revisaTurno(antes, cambio, { mias, eran, recientes, … }) lo que quiere hacer quien tiene turno: { pon, quita } → { mal } o { cosas, mias, eran, nuevas }
//   revisaCasa(datos, { habitaciones, tengo, copas })       una casa por dentro, ya con los cambios aplicados (casa/cambios.js)
import { ALTOS } from './altos.js';
import { cabe, FONDO, LADO } from './geometria.js';
import { MUEBLES, DENTRO } from '../casa/muebles-datos.js';
import { PAPELES, SUELOS } from '../casa/papeles.js';

export const TOPES = { tierra: { cosas: 40, iguales: 6, nuevas: 15 }, jardin: { cosas: 24, iguales: 6, nuevas: Infinity }, habitacion: 60, pisos: 3, bytes: 24000 };
const entero = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, objeto = (o) => o !== null && typeof o === 'object' && !Array.isArray(o), solo = (o, claves) => Object.keys(o).every((k) => claves.includes(k)), numero = (n) => entero(n, 0, 99999);
const deFuera = (id) => typeof id === 'string' && id.length < 40 && id.startsWith('d-') && Object.hasOwn(ALTOS, id.slice(2)), CLAVES = ['n', 'id', 'x', 'f', 't', 'v', 'c'];
const color = (c, id, colores) => c === null || c === undefined || (typeof c === 'string' && c.length < 12 && colores(id).includes(c));

/** Una cosa suelta de una tierra o de un jardín: que sea del catálogo y sus números sean de verdad números, enteros y dentro. */
export function revisaCosa(p, colores = () => []) {
  if (!objeto(p) || !solo(p, CLAVES)) return 'forma'; if (!numero(p.n)) return 'numero'; if (!deFuera(p.id)) return 'desconocida';
  if (!entero(p.x, -LADO, LADO) || !entero(p.f, ...FONDO)) return 'sitio'; if (!entero(p.t, 0, 2) || !entero(p.v, 0, 1)) return 'forma'; return color(p.c, p.id, colores) ? null : 'color';
}
export function revisaCosas(cosas, { casa = false, topes = casa ? TOPES.jardin : TOPES.tierra, colores, sitios = true } = {}) {
  if (!Array.isArray(cosas)) return 'forma'; if (cosas.length > topes.cosas) return 'llena'; const ns = new Set(), veces = new Map();
  for (const p of cosas) { const mal = revisaCosa(p, colores); if (mal) return mal; if (ns.has(p.n)) return 'repetida'; ns.add(p.n); veces.set(p.id, (veces.get(p.id) ?? 0) + 1); if (veces.get(p.id) > topes.iguales) return 'iguales'; }
  if (sitios) for (const p of cosas) { const mal = cabe(p, cosas.filter((o) => o !== p), { casa }); if (mal) return mal; } return null;
}

/** Un cambio de quien tiene turno. `mias`: números de lo suyo en este turno · `eran`: Map número → { id, c } de lo ajeno que ha cambiado por otra cosa · `recientes`: lo que otra persona ha puesto en los dos últimos días de clase.
    Lo ajeno se puede mover, girar y cambiar por otra cosa, pero no encoger ni quitar: al quitar lo que se puso en su lugar, vuelve lo que había. El profe no pasa por aquí. */
export function revisaTurno(antes, { pon = [], quita = [] } = {}, { mias = new Set(), eran = new Map(), recientes = new Set(), nuevas = 0, tengo = () => true, colores, topes = TOPES.tierra } = {}) {
  if (!Array.isArray(pon) || !Array.isArray(quita) || pon.length > topes.cosas || quita.length > topes.cosas) return { mal: 'forma' };
  const lista = new Map(antes.map((c) => [c.n, c])), M = new Set(mias), era = new Map(eran), tope = Math.max(0, ...lista.keys()), tocadas = new Set(); let mas = nuevas;
  for (const n of quita) { if (!lista.has(n)) return { mal: 'no-esta' }; if (!M.has(n)) return { mal: 'ajena' }; lista.delete(n); M.delete(n); }
  for (const p of pon) {
    const mal = revisaCosa(p, colores); if (mal) return { mal }; if (tocadas.has(p.n)) return { mal: 'repetida' }; tocadas.add(p.n); const a = lista.get(p.n);
    if (!a) { if (p.n <= tope || !tengo(p.id)) return { mal: p.n <= tope ? 'numero' : 'no-la-tiene' }; if (++mas > topes.nuevas) return { mal: 'nuevas' }; M.add(p.n); }
    else if (!M.has(p.n)) {
      if (recientes.has(p.n)) return { mal: 'reciente' }; if (p.t !== a.t) return { mal: 'ajena' }; const o = era.get(p.n) ?? { id: a.id, c: a.c ?? null };
      if (p.id === o.id) { if ((p.c ?? null) !== o.c) return { mal: 'ajena' }; era.delete(p.n); } else if (tengo(p.id)) era.set(p.n, o); else return { mal: 'no-la-tiene' };
    } else if (p.id !== a.id && !tengo(p.id)) return { mal: 'no-la-tiene' };
    lista.set(p.n, { n: p.n, id: p.id, x: p.x, f: p.f, t: p.t, v: p.v, c: p.c ?? null });
  }
  const cosas = [...lista.values()], mal = revisaCosas(cosas, { topes, colores, sitios: false }); if (mal) return { mal };
  for (const n of tocadas) { const p = lista.get(n), no = cabe(p, cosas.filter((o) => o !== p).map((o) => (recientes.has(o.n) ? { ...o, reciente: 1 } : o))); if (no) return { mal: no }; } return { cosas, mias: M, eran: era, nuevas: mas };
}

// ───────── la casa por dentro: libre, pero con datos de verdad
const DE = new Map([...MUEBLES, { id: 'i-balda', donde: 'pared' }].map((m) => [m.id, m])), dondeVa = (id, copas) => (copas.has(id) ? 'encima' : DE.get(id)?.donde ?? (deFuera(id) && Object.hasOwn(DENTRO, id) ? DENTRO[id].donde : null)), PINTURAS = ['rojo', 'rosa', 'naranja', 'amarillo', 'verde', 'celeste', 'azul', 'morado', 'blanco'], ids = (l) => new Set(l.map((p) => p.id)), P = ids(PAPELES), S = ids(SUELOS);
export function revisaCasa(d, { habitaciones = 1, tengo = () => true, copas = new Set() } = {}) {
  if (!objeto(d) || !solo(d, ['obras', 'cerrada', 'habitaciones']) || !entero(d.obras ?? 0, 0, 1) || !entero(d.cerrada ?? 0, 0, 1) || !Array.isArray(d.habitaciones)) return 'forma'; if (!d.habitaciones.length || d.habitaciones.length > Math.min(habitaciones, TOPES.pisos)) return 'pisos'; const usadas = new Set();
  for (const h of d.habitaciones) {
    if (!objeto(h) || !solo(h, ['papel', 'suelo', 'ventana', 'luz', 'cosas']) || !Array.isArray(h.cosas)) return 'forma'; if (h.cosas.length > TOPES.habitacion) return 'llena'; if (!P.has(h.papel) || !S.has(h.suelo)) return 'papel'; if (!entero(h.luz ?? 1, 0, 1)) return 'forma';
    if (h.ventana !== undefined && (!objeto(h.ventana) || !solo(h.ventana, ['x', 'y', 't']) || !entero(h.ventana.x, 0, 1000) || !entero(h.ventana.y, 0, 620) || !entero(h.ventana.t ?? 1, 0, 2))) return 'sitio';
    const por = new Map(); for (const c of h.cosas) {
      if (!objeto(c) || !solo(c, ['n', 'id', 'd', 'x', 'y', 't', 'v', 'c', 'en', 'l'])) return 'forma'; if (!entero(c.n, 1, 99999)) return 'numero'; if (por.has(c.n)) return 'repetida'; por.set(c.n, c);
      const va = typeof c.id === 'string' && c.id.length < 40 ? dondeVa(c.id, copas) : null; if (!va) return 'desconocida'; if (c.d !== va && !(va === 'suelo' && c.d === 'encima' && c.en !== undefined)) return 'sitio'; if (copas.has(c.id)) { if (usadas.has(c.id)) return 'repetida'; usadas.add(c.id); } else if (!tengo(c.id)) return 'no-la-tiene';
      if (!entero(c.t, 0, 2) || !entero(c.v, 0, 1) || !entero(c.l ?? 1, 0, 1)) return 'forma'; if (c.c !== undefined && !PINTURAS.includes(c.c)) return 'color'; if (c.en !== undefined ? !entero(c.x, -900, 900) || !entero(c.y, -900, 900) : !entero(c.x, 0, 1000) || !entero(c.y, 0, 620)) return 'sitio';
    }
    for (const c of h.cosas) { if (c.en === undefined) continue; if (c.d !== 'encima') return 'sitio'; let q = c; for (let k = 0; q.en !== undefined; k++) { q = por.get(q.en); if (!q || k > 12) return 'encima'; } if (q.d === 'alfombra' || q.d === 'techo' && !DE.has(q.id)) return 'encima'; }
  }
  return null;
}
