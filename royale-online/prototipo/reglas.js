// Las reglas del original (database.rules.json) tal cual. Un lector pequeño del lenguaje de reglas de Firebase, sin eval: texto → funciones.
import { en, esNodo, partes, pon } from './arbol.js';
class Falla extends Error {}
const falla = () => { throw new Falla('regla'); };
const iguales = (x, y) => (x ?? null) === (y ?? null) && !esNodo(x);
class Foto {
  constructor(raiz, ps) { this.r = raiz; this.p = ps; this.v = undefined; }
  get valor() { return this.v === undefined ? (this.v = en(this.r, this.p)) : this.v; }
}
const METODOS = {
  foto: {
    val: (f) => f.valor, exists: (f) => f.valor !== null,
    child: (f, p) => (typeof p === 'string' ? new Foto(f.r, [...f.p, ...partes(p)]) : falla()),
    parent: (f) => (f.p.length ? new Foto(f.r, f.p.slice(0, -1)) : falla()),
    hasChild: (f, p) => en(f.valor, partes(p)) !== null,
    hasChildren: (f, l) => (l ? l.every((k) => en(f.valor, partes(k)) !== null) : esNodo(f.valor)),
    isString: (f) => typeof f.valor === 'string', isNumber: (f) => typeof f.valor === 'number', isBoolean: (f) => typeof f.valor === 'boolean',
  },
  texto: {
    matches: (s, re) => re.test(s), contains: (s, x) => s.includes(x), beginsWith: (s, x) => s.startsWith(x), endsWith: (s, x) => s.endsWith(x),
    replace: (s, a, b) => s.split(a).join(b), toLowerCase: (s) => s.toLowerCase(), toUpperCase: (s) => s.toUpperCase(),
  },
};
const FICHA = /\s*(?:(\d+(?:\.\d+)?)|('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")|([A-Za-z_$][\w$]*)|(===|!==|==|!=|<=|>=|&&|\|\||[-+*/%<>!?:()[\].,]))/y;
export function compila(txt) {
  let i = 0, t;
  const sig = (regex) => {
    FICHA.lastIndex = i; while (/\s/.test(txt[i])) i++;
    if (i >= txt.length) return (t = { k: 'fin' });
    if (regex && txt[i] === '/') { const m = /^\/((?:[^/\\\n]|\\.)+)\/([i]?)/.exec(txt.slice(i)); if (!m) throw new Error('regex'); i += m[0].length; return (t = { k: 're', v: new RegExp(m[1], m[2]) }); }
    const m = FICHA.exec(txt); if (!m) throw new Error(`no entiendo «${txt.slice(i, i + 20)}»`); i = FICHA.lastIndex;
    return (t = m[1] ? { k: 'n', v: +m[1] } : m[2] ? { k: 's', v: m[2].slice(1, -1).replace(/\\(.)/g, '$1') } : m[3] ? { k: 'id', v: m[3] } : { k: 'op', v: m[4] });
  };
  const es = (v) => t.k === 'op' && t.v === v, come = (v, regex) => { if (!es(v)) throw new Error(`esperaba ${v}`); sig(regex); };
  const bool = (v) => (typeof v === 'boolean' ? v : falla()), tipo = (v) => (v instanceof Foto || v === null || v === undefined ? falla() : v);
  const BIN = [
    { '||': (a, b) => (c) => bool(a(c)) || bool(b(c)) }, { '&&': (a, b) => (c) => bool(a(c)) && bool(b(c)) },
    Object.fromEntries(['===', '=='].map((o) => [o, (a, b) => (c) => iguales(a(c), b(c))]).concat(['!==', '!='].map((o) => [o, (a, b) => (c) => !iguales(a(c), b(c))]))),
    Object.fromEntries([['<', (x, y) => x < y], ['>', (x, y) => x > y], ['<=', (x, y) => x <= y], ['>=', (x, y) => x >= y]].map(([o, f]) => [o, (a, b) => (c) => { const x = tipo(a(c)), y = tipo(b(c)); return typeof x === typeof y && typeof x !== 'boolean' ? f(x, y) : falla(); }])),
    { '+': (a, b) => (c) => { const x = tipo(a(c)), y = tipo(b(c)); return typeof x === 'boolean' || typeof y === 'boolean' ? falla() : x + y; }, '-': num((x, y) => x - y) }, { '*': num((x, y) => x * y), '/': num((x, y) => x / y), '%': num((x, y) => x % y) },
  ];
  function num(f) { return (a, b) => (c) => { const x = a(c), y = b(c); return typeof x === 'number' && typeof y === 'number' ? f(x, y) : falla(); }; }
  const binario = (n) => { if (n === BIN.length) return unario(); let a = binario(n + 1); while (t.k === 'op' && Object.hasOwn(BIN[n], t.v)) { const f = BIN[n][t.v]; sig(true); a = f(a, binario(n + 1)); } return a; };
  const ternario = () => { const a = binario(0); if (!es('?')) return a; sig(true); const b = ternario(); come(':', true); const d = ternario(); return (c) => (bool(a(c)) ? b(c) : d(c)); };
  const unario = () => { if (es('!')) { sig(true); const a = unario(); return (c) => !bool(a(c)); } if (es('-')) { sig(true); const a = unario(); return (c) => -a(c); } return sufijo(); };
  const lista = (fin) => { const l = []; while (!es(fin)) { l.push(ternario()); if (es(',')) sig(true); } sig(); return l; };
  const sufijo = () => {
    let a = primario();
    for (;;) {
      if (es('.')) {
        sig(); const n = t.v; if (t.k !== 'id') throw new Error('nombre'); sig();
        const de = a;
        if (es('(')) { sig(true); const args = lista(')'); a = (c) => { const o = de(c), m = o instanceof Foto ? METODOS.foto : typeof o === 'string' ? METODOS.texto : null; return m && Object.hasOwn(m, n) ? m[n](o, ...args.map((x) => x(c))) : falla(); }; }
        else a = (c) => { const o = de(c); if (typeof o === 'string' && n === 'length') return o.length; if (o === null) return null; return typeof o !== 'object' || o instanceof Foto ? falla() : Object.hasOwn(o, n) ? o[n] : null; };
      } else if (es('[')) { sig(true); const k = ternario(); come(']'); const de = a; a = (c) => { const o = de(c); return o === null || typeof o !== 'object' ? falla() : o[k(c)] ?? null; }; } else return a;
    }
  };
  const primario = () => {
    const { k, v } = t;
    if (k === 'n' || k === 's' || k === 're') { sig(); return () => v; }
    if (es('(')) { sig(true); const a = ternario(); come(')'); return a; }
    if (es('[')) { sig(true); const l = lista(']'); return (c) => l.map((f) => f(c)); }
    if (k !== 'id') throw new Error(`inesperado ${v}`);
    sig();
    if (v === 'true' || v === 'false') return () => v === 'true';
    if (v === 'null') return () => null;
    if (v[0] === '$') return (c) => (Object.hasOwn(c.vars, v) ? c.vars[v] : falla());
    if (!['auth', 'root', 'data', 'newData', 'now'].includes(v)) throw new Error(`no conozco ${v}`);
    return (c) => c[v];
  };
  sig(true); const f = ternario(); if (t.k !== 'fin') throw new Error(`sobra ${t.v}`);
  return (c) => { try { return f(c) === true; } catch (e) { if (e instanceof Falla) return false; throw e; } };
}
export function creaReglas(json) {
  const cuenta = { expresiones: 0 }, cache = new Map();
  const expr = (v) => { if (typeof v === 'boolean') return () => v; if (!cache.has(v)) { cache.set(v, compila(v)); cuenta.expresiones++; } return cache.get(v); };
  const nodo = (o) => {
    const n = { lee: null, escribe: null, vale: null, hijos: new Map(), comodin: null };
    for (const [k, v] of Object.entries(o)) {
      if (k === '.read') n.lee = expr(v); else if (k === '.write') n.escribe = expr(v); else if (k === '.validate') n.vale = expr(v); else if (k[0] === '.') continue;
      else if (k[0] === '$') n.comodin = { nombre: k, nodo: nodo(v) }; else n.hijos.set(k, nodo(v));
    }
    return n;
  };
  const raiz = nodo((typeof json === 'string' ? JSON.parse(json) : json).rules);
  const baja = (n, k, vars) => { const h = n?.hijos.get(k); if (h) return [h, vars]; return n?.comodin ? [n.comodin.nodo, { ...vars, [n.comodin.nombre]: k }] : [null, vars]; };
  const ctx = (auth, antes, ahora, now, ps, vars) => ({ auth, now, vars, root: new Foto(antes, []), data: new Foto(antes, ps), newData: new Foto(ahora, ps) });
  function puedeLeer(auth, datos, ps, now) {
    let n = raiz, vars = {};
    for (let i = 0; ; i++) {
      if (n?.lee?.(ctx(auth, datos, datos, now, ps.slice(0, i), vars))) return true;
      if (i === ps.length || !n) return false;
      [n, vars] = baja(n, ps[i], vars);
    }
  }
  function valida(n, vars, auth, antes, ahora, now, ps) {
    const v = en(ahora, ps); if (v === null || !n) return null;
    if (n.vale && !n.vale(ctx(auth, antes, ahora, now, ps, vars))) return ps;
    if (esNodo(v)) for (const k in v) { const [h, x] = baja(n, k, vars), mal = h && valida(h, x, auth, antes, ahora, now, [...ps, k]); if (mal) return mal; }
    return null;
  }
  /** → null si se puede, o el motivo. */
  function puedeEscribir(auth, antes, ahora, ps, now) {
    let n = raiz, vars = {}, ok = false;
    for (let i = 0; ; i++) {
      const aqui = ps.slice(0, i);
      if (!ok && n?.escribe?.(ctx(auth, antes, ahora, now, aqui, vars))) ok = true;
      if (i === ps.length) break;
      // Las .validate de los nodos de encima también cuentan, al borrar también.
      if (n?.vale && en(ahora, aqui) !== null && !n.vale(ctx(auth, antes, ahora, now, aqui, vars))) return `validate /${aqui.join('/')}`;
      if (n) [n, vars] = baja(n, ps[i], vars);
    }
    if (!ok) return 'write';
    const mal = valida(n, vars, auth, antes, ahora, now, ps);
    return mal ? `validate /${mal.join('/')}` : null;
  }
  return { puedeLeer, puedeEscribir, ...cuenta, pon };
}
