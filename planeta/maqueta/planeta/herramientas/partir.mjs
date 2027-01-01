// Parte las líneas larguísimas por donde toca (sentencias, bloques, declaraciones y objetos) y comprueba que el programa es el mismo.
//   node --expose-internals partir.mjs archivo.js [más…]      Quien lo use no tiene que instalar nada: el analizador viene dentro de Node.
import { readFileSync, writeFileSync } from 'node:fs'; import { createRequire } from 'node:module';
const acorn = createRequire(import.meta.url)('internal/deps/acorn/acorn/dist/acorn'), LIM = 165;
const analiza = (t) => acorn.parse(t, { ecmaVersion: 'latest', sourceType: 'module' });
const huella = (t) => JSON.stringify(analiza(t), (k, v) => (k === 'start' || k === 'end' ? undefined : typeof v === 'bigint' ? String(v) : v));
function nodos(raiz) {                                                         // todos, de fuera adentro, sin entrar en plantillas
  const out = []; (function ve(n, hondo) { if (!n || typeof n !== 'object') return; if (Array.isArray(n)) { n.forEach((x) => ve(x, hondo)); return; } if (typeof n.type !== 'string' || n.type === 'TemplateLiteral') return; out.push([n, hondo]); for (const k of Object.keys(n)) if (k !== 'type') ve(n[k], hondo + 1); })(raiz, 0); return out;
}
const LISTA = { Program: 'body', BlockStatement: 'body', SwitchCase: 'consequent', VariableDeclaration: 'declarations', ObjectExpression: 'properties', ArrayExpression: 'elements' };
function pasada(t) {
  const L = nodos(analiza(t)); let ini = 0;
  for (const linea of t.split('\n')) {
    const fin = ini + linea.length, codigo = linea.replace(/\s*\/\/ .*$/, ''); if (codigo.length > LIM) {
      const san = /^\s*/.exec(linea)[0], dentro = (p) => p >= ini && p <= fin, cortes = [];
      for (const [n, hondo] of L) {
        const xs = (n[LISTA[n.type]] ?? []).filter((x) => x && dentro(x.start)); if (!xs.length) continue; const sent = /^(Program|BlockStatement|SwitchCase)$/.test(n.type), llaves = n.type === 'BlockStatement' || n.type === 'ObjectExpression' || n.type === 'ArrayExpression';
        if (llaves && dentro(n.start) && dentro(n.end)) { if (n.end - n.start > 46 && (sent || n.type === 'ObjectExpression' || xs.length > 2)) cortes.push({ n, xs, hondo, peso: sent ? 1 : 3, abre: true }); }
        else if (xs.length > 1 && (sent || n.type === 'VariableDeclaration')) cortes.push({ n, xs, hondo, peso: sent ? 0 : 2 });
        else if (xs.length > 1 && !dentro(n.start)) cortes.push({ n, xs, hondo, peso: 0 });
      }
      cortes.sort((a, b) => a.peso - b.peso || a.hondo - b.hondo); const c = cortes[0]; if (c) {
        const nl = []; let s2 = san; if (c.abre) { s2 = san + '  '; nl.push([c.xs[0].start, '\n' + s2]); const cierra = c.n.end - 1; nl.push([cierra, '\n' + san]); } else if (c.n.type === 'VariableDeclaration') s2 = san + '  ';
        let col = c.abre ? s2.length : c.xs[0].start - ini; for (let i = 1; i < c.xs.length; i++) { const largo = c.xs[i].end - c.xs[i].start, hasta = c.xs[i].end - c.xs[i - 1].end; if (col + (c.xs[i - 1].end - (c.xs[i - 1]._d ?? c.xs[i - 1].start)) + hasta > LIM - 10) { nl.push([c.xs[i].start, '\n' + s2]); col = s2.length; c.xs[i]._d = c.xs[i].start; } else c.xs[i]._d = c.xs[i - 1]._d ?? c.xs[i - 1].start; void largo; }
        if (nl.length) { nl.sort((a, b) => b[0] - a[0]); for (const [p, x] of nl) { let q = p; while (t[q - 1] === ' ') q--; t = t.slice(0, q) + x + t.slice(p); } return t; }
      }
    }
    ini = fin + 1;
  }
  return null;
}
for (const f of process.argv.slice(2)) {
  const antes = readFileSync(f, 'utf8'), h = huella(antes); let t = antes; for (let i = 0; i < 900; i++) { const q = pasada(t); if (!q) break; t = q; }
  t = t.replace(/[ \t]+$/gm, '').replace(/^(.*?\S) {4,}\/\/ /gm, (m, a) => (a.length > 60 ? a + '   // ' : m)); if (huella(t) !== h) { console.log('NO ES IGUAL, no se toca:', f); process.exitCode = 1; continue; }
  writeFileSync(f, t); const l = t.split('\n').map((x) => x.length); console.log(f.split('/').pop().padEnd(14), antes.split('\n').length, '→', l.length, 'líneas · la más larga', Math.max(...l), '· de más de', LIM, l.filter((x) => x > LIM).length);
}
