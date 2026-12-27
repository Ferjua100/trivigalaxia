// Dibujos de Planeta Probeta (tools/images/families/laboratorio-*.mjs y _fisica.mjs): que se dibujen todos, limpios, ligeros y legibles,
// que lo que dice _fisica.mjs sea lo que pasa de verdad (cada montaje se resuelve aquí otra vez por otro camino) y que un dibujo sin
// `:resuelto` no cuente la respuesta. No necesita los paquetes de tools/images.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as fuerzas from '../../tools/images/families/laboratorio-fuerzas.mjs';
import * as agua from '../../tools/images/families/laboratorio-agua.mjs';
import * as luces from '../../tools/images/families/laboratorio-luz.mjs';
import { COSAS, FISICA, LETRAS, SUELOS, respuesta } from '../../tools/images/families/_fisica.mjs';

const familias = new Map([fuerzas, agua, luces].flatMap((m) => m.familias).map((f) => [f.id, f]));
const pinta = (ref) => { const i = ref.indexOf(':'); return familias.get(ref.slice(0, i)).render(ref.slice(i + 1)).svg; };
const F = FISICA, cerca = (a, b, e = 1e-6) => Math.abs(a - b) <= e, suma = (xs) => xs.reduce((a, b) => a + b, 0);
const azar = (s) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

test('todo el catálogo se dibuja: limpio, igual siempre, ligero y legible en un móvil', () => {
  assert.equal(familias.size, [fuerzas, agua, luces].flatMap((m) => m.familias).length, 'ninguna familia repetida');
  for (const f of familias.values()) {
    assert.ok(f.help.length > 40, `${f.id} explica su sintaxis`); assert.equal(new Set(f.list()).size, f.list().length, `${f.id} no repite`);
    for (const p of f.list()) {
      const ref = `${f.id}:${p}`, a = f.render(p);
      assert.match(ref, /^[a-z][a-z0-9-]*:[a-z0-9:/.,+=x_-]+$/, ref);
      assert.doesNotMatch(a.svg, /NaN|undefined|null|false|<text|<title|<!--|Infinity|#@|\bid="(?!p\d)/, ref);
      assert.equal(f.render(p).svg, a.svg, `${ref} es determinista`);
      assert.ok(a.w >= 80 && a.h >= 80 && a.w <= 1200 && a.h <= 720, `${ref} mide ${a.w}×${a.h}`);
      assert.ok(a.svg.length <= 14 * 1024, `${ref} pesa ${a.svg.length} sin optimizar`);
      assert.ok((a.letra ?? Infinity) >= 10, `${ref}: la letra más pequeña queda en ${a.letra?.toFixed(1)} px`);
      assert.equal(typeof f.names(p), 'string', `${ref} tiene nombre`);
    }
  }
});

test('el nombre de un dibujo sin resolver no dice la respuesta, y resolverlo lo cambia', () => {
  for (const f of familias.values()) for (const p of f.list()) {
    if (!f.respuesta || f.id === 'objeto') continue;
    if (/:(resuelto|luz)\b/.test(p)) { const sin = p.replace(/:(resuelto|luz)(:tapado)?$/, ''); assert.notEqual(f.render(sin).svg, f.render(p).svg, `${f.id}:${p}`); continue; }
    assert.doesNotMatch(f.names(p).replace(/; la (primera|A) gira [^;]*$/, ''), /flota|hund|atrae|repel|luce\b|suena\b|gira\b|se cae|se queda|sostiene|más (agud|grav|fuerte|deprisa|lejos|larga|corta)|se moja|sigue seco|disuelve|derrit|se seca|apaga/i, `${f.id}:${p} → ${f.names(p)}`);
  }
  // Una cosa que flota y otra que se hunde tienen el mismo tanque: solo cambia la cosa.
  const [a, b] = ['corcho', 'piedra'].map((k) => pinta(`tanque:${k}`).replace(/<g transform="translate\(125 62\)[\s\S]*?<\/g>/, '')); assert.equal(a, b);
});

/** Corriente de cada bombilla por el método de los nudos: resistencias, pilas y cables sin saber nada de «ramas». */
function nudos({ ramas, principal, incognita }) {
  assert.ok(!incognita); const comp = []; let k = 2; // nudos: 0 = después de la pila, 1 = vuelta
  const cadena = (xs, a, b) => xs.forEach((x, i) => { const c = i === xs.length - 1 ? b : k++; comp.push({ x, a, b: c, R: ['bombilla', 'motor', 'timbre'].includes(x.k) ? 1 : x.pasa === false || ['abierto', 'corte', 'fundida'].includes(x.k) ? 1e9 : 1e-6, E: x.k === 'pila' ? 1 : x.k === 'pila-al-reves' ? -1 : 0 }); a = c; });
  const medio = principal.length ? k++ : 0; cadena(principal, 0, medio); ramas.forEach((r) => cadena(r, medio, 1)); comp.push({ a: 1, b: 0, R: 1e-6, E: 1 });
  const M = Array.from({ length: k }, () => Array(k + 1).fill(0)); // suma de corrientes que salen de cada nudo = 0
  for (const { a, b, R, E } of comp) { M[a][a] += 1 / R; M[a][b] -= 1 / R; M[a][k] -= E / R; M[b][b] += 1 / R; M[b][a] -= 1 / R; M[b][k] += E / R; }
  M[1].fill(0); M[1][1] = 1;
  for (let c = 0; c < k; c++) { let p = c; for (let r = c; r < k; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; [M[c], M[p]] = [M[p], M[c]]; for (let r = 0; r < k; r++) if (r !== c && M[r][c]) { const q = M[r][c] / M[c][c]; for (let j = c; j <= k; j++) M[r][j] -= q * M[c][j]; } }
  const V = M.map((f, i) => f[k] / f[i]); return comp.filter((c) => c.x).map((c) => [c.x, (V[c.a] - V[c.b] + c.E) / c.R]);
}
test('circuitos: la luz de cada bombilla sale igual resolviendo el circuito por nudos', () => {
  const serie = ['bombilla', 'motor', 'fundida', 'abierto', 'cerrado', 'corte', 'pila', 'pila-al-reves', 'clavo', 'corcho'], rama = ['bombilla', 'abierto', 'cerrado', 'fundida', 'clavo', 'palo']; const refs = [];
  for (const a of serie) { refs.push(a); for (const b of serie) { refs.push(`${a}+${b}`); for (const c of ['bombilla', 'abierto', 'cerrado', 'pila']) refs.push(`${a}+${b}+${c}`); } }
  const r2 = rama.flatMap((a) => [a, ...rama.map((b) => `${a}+${b}`)]); for (const a of r2) for (const b of r2) { refs.push(`paralelo:${a},${b}`); for (const m of /bombilla/.test(a + b) ? ['abierto', 'cerrado', 'bombilla'] : ['bombilla']) refs.push(`paralelo:${a},${b}:${m}`); }
  let vistos = 0, luce = 0;
  for (const r of refs) {
    let d; try { d = F.electrico(r); } catch (e) { assert.match(e.message, /hace falta al menos|cortocircuito|se fundiría|parte principal/, r); continue; }
    vistos++; for (const [x, i] of nudos(d)) { if (!['bombilla', 'motor', 'timbre'].includes(x.k)) continue; assert.ok(cerca(i ** 2, x.brillo, 1e-3), `${r}: ${x.k} ${x.letra} ${i ** 2} / ${x.brillo}`); if (x.brillo > 0) luce++; }
  }
  assert.ok(vistos > 2500 && luce > 1500, `${vistos} circuitos, ${luce} bombillas encendidas`);
  assert.match(F.electrico('bombilla+clavo').texto, /^La bombilla luce/); assert.match(F.electrico('bombilla+corcho').texto, /no luce/); assert.match(F.electrico('bombilla+hueco').texto, /^Depende del hueco/);
  assert.deepEqual(['abierto,abierto', 'abierto,cerrado', 'cerrado,cerrado'].map((r) => F.electrico(`paralelo:${r}:bombilla`).receptores[0].brillo), [0, 1, 1]); assert.throws(() => F.electrico('paralelo:bombilla,cerrado:bombilla'), /cortocircuito/);
  assert.deepEqual(F.electrico('paralelo:bombilla,bombilla+abierto').receptores.map((x) => x.brillo > 0), [true, false]); assert.throws(() => F.electrico('bombilla+lapiz'), /electrico:.*lapiz/);
});

test('imanes: cada hueco sale igual sumando la fuerza entre los polos; la brújula mira a donde menos energía cuesta', () => {
  const q = { n: 1, s: -1 }, ps = ['ns', 'sn'];
  for (const a of ps) for (const b of ps) for (const c of ps) {
    const xs = [a, b, c], d = F.imanes(xs.join('-')); xs.slice(1).forEach((v, i) => { const izq = [[q[xs[i][0]], 0], [q[xs[i][1]], 10]], der = [[q[v[0]], 12], [q[v[1]], 22]]; const empuja = suma(izq.flatMap(([m, x]) => der.map(([n, z]) => (m * n) / (z - x) ** 2))); assert.equal(d.pasa[i], empuja > 0 ? 'repelen' : 'atraen', xs.join('-')); });
    for (const oculto of [0, 1, 2]) { const vistos = F.imanes(xs.join('-')).pasa.join('+'); const t = F.imanes(`${xs.map((v, i) => (i === oculto ? 'xx' : v)).join('-')}:${vistos}`); assert.deepEqual(t.verdad, xs); }
  }
  for (const polo of ['n', 's']) { const energia = (punta) => (q[polo] * q[punta]) / 5 + (q[polo] * q[punta === 'n' ? 's' : 'n']) / 7, a = F.imanes(`brujula:${polo}`).aguja; assert.ok(energia(a) < energia(a === 'n' ? 's' : 'n'), polo); }
  assert.equal(F.electroiman('20x1+20x2+10x2').texto, 'De menos a más fuerza: A y C, luego B');
});

test('engranajes: los dientes encajan, siguen encajando al girar como se dice y un corro impar se atasca', () => {
  const G = 360, fase = (cs, fases, N, i, j, dir) => { const t = (Math.atan2(cs[j][0] - cs[i][0], cs[i][1] - cs[j][1]) * 180) / Math.PI; return (t - fases[i] - dir) / (G / N[i]); };
  const encaja = (m, N, i, j, gi, gj) => { const v = fase(m.cs, m.fases, N, i, j, gi) + fase(m.cs, m.fases, N, j, i, gj); return Math.abs(v - 0.5 - Math.round(v - 0.5)); };
  const casos = ['16-16:h', '10-20:a', '20-10:h', '16-10-12:h', '8-24-12-16:a', '12-12-12-12-12:h', '14-9-30:h', '12-12-12-12:h:cerrado'];
  for (const p of casos) { const d = F.engranes(p), m = fuerzas.monta(d), k = d.ruedas.length, pares = d.ruedas.slice(1).map((_, i) => [i, i + 1]); if (d.cerrado) pares.push([k - 1, 0]);
    for (const giro of [0, 3, 11.7, 40]) { const g = d.vueltas.map((v, i) => (d.giran[i] === 'h' ? 1 : -1) * v * giro); for (const [i, j] of pares) { assert.ok(encaja(m, d.ruedas, i, j, g[i], g[j]) < 0.02, `${p}: ${i}-${j} a ${giro}°`); assert.ok(cerca(Math.hypot(m.cs[i][0] - m.cs[j][0], m.cs[i][1] - m.cs[j][1]), m.r[i] + m.r[j], 0.2), `${p}: ${i} y ${j} se tocan`); } }
    for (let i = 0; i < k; i++) for (let j = i + 1; j < k; j++) if (!pares.some(([a, b]) => (a === i && b === j) || (a === j && b === i))) assert.ok(Math.hypot(m.cs[i][0] - m.cs[j][0], m.cs[i][1] - m.cs[j][1]) > m.r[i] + m.r[j] + 2 * m.m, `${p}: ${i} y ${j} no se tocan`); }
  for (const p of ['12-12-12:h:cerrado', '12-12-12-12-12:a:cerrado']) { const d = F.engranes(p), k = d.ruedas.length; assert.ok(d.bloqueado); for (let b = 0; b < 2 ** k; b++) { const s = Array.from({ length: k }, (_, i) => (b >> i) & 1); assert.ok(s.some((v, i) => v === s[(i + 1) % k]), 'siempre hay dos vecinas que girarían igual'); } }
  assert.equal(F.correa('50-30:h').gira, 'h'); assert.equal(F.correa('50-30:h:cruzada').gira, 'a'); assert.ok(F.correa('50-25:a').vueltas === 2);
});

test('palancas, balancines y poleas: lo que se gana en fuerza se paga en camino', () => {
  for (let a = 1; a <= 9; a++) for (let b = 1; b <= 4; b++) for (let c = 1; c <= 9; c += 2) for (let e = 1; e <= 4; e++) { // se deja bajar un poquito cada lado: gana el que más energía suelta
    const d = F.balancin(`${a}x${b}:${c}x${e}`), ang = 1e-3, suelta = a * b * ang - c * e * ang; assert.equal(d.baja, cerca(suelta, 0, 1e-12) ? null : suelta > 0 ? 'izquierda' : 'derecha'); assert.equal(F.balancin(`${c}x${e}:${a}x${b}`).baja, { izquierda: 'derecha', derecha: 'izquierda' }[d.baja] ?? null);
  }
  for (const [p, apoyos, manos] of [['2:4+5+6', [2, 2, 2], [4, 5, 6]], ['apoyos:1+3+5', [1, 3, 5], [6, 6, 6]]]) { const d = F.palanca(p); d.fuerza.forEach((f, i) => assert.ok(cerca(f * (manos[i] - apoyos[i]), apoyos[i]), p)); assert.match(d.texto, p[0] === '2' ? /en C/ : /en A/); }
  for (const k of [1, 2, 3, 4]) { const d = F.poleas(`${k}:60`); assert.ok(cerca(d.fuerza[0] * k, 60)); const cuerda = [...pinta(`poleas:${k}:60`).matchAll(/<path d="([^"]+)"[^>]*stroke="#FB8C3A"[^>]*>/g)].map((m) => m[1]); assert.equal(cuerda.length, 1); assert.equal(cuerda[0].split('V').length - 2, k, 'tramos dibujados que sostienen la carga, sin contar el de la mano'); }
});

test('rampas: cuando se dice que es seguro, lo es aunque el suelo roce un poco más o menos', () => {
  const r = azar(7), hs = { baja: 1, media: 2, alta: 3 }, S = Object.keys(SUELOS); let seguros = 0;
  for (const h1 of Object.keys(hs)) for (const s1 of S) for (const h2 of Object.keys(hs)) for (const s2 of S) {
    const d = F.rampa(`${h1}-${s1},${h2}-${s2}`); if (!d.seguro || (h1 === h2 && s1 === s2)) continue; seguros++;
    for (let i = 0; i < 40; i++) { const roce = (s) => SUELOS[s][1] * (0.82 + 0.36 * r()), a = roce(s1), b = s1 === s2 ? a : roce(s2), [x, z] = [hs[h1] / a, hs[h2] / b]; assert.equal(x > z, d.distancia[0] > d.distancia[1], `${h1}-${s1},${h2}-${s2}`); }
  }
  assert.ok(seguros > 100); assert.throws(() => F.rampa('alta-arena,baja-hielo:resuelto'), /no se sabe seguro/); assert.ok(F.rampa('alta-hielo,alta-arena').justo); assert.ok(!F.rampa('alta-hielo,baja-arena').justo);
});

test('torres: se caen justo cuando el centro de lo de encima, medido punto a punto, no tiene nada debajo', () => {
  const r = azar(11); let caen = 0, aguantan = 0;
  for (let i = 0; i < 400; i++) {
    const os = Array.from({ length: 1 + Math.floor(r() * 4) }, () => Math.round(r() * 140 - 70)), p = os.join('+'); let d; try { d = F.equilibrio(p); } catch (e) { assert.match(e.message, /límite/); continue; }
    const x0 = os.reduce((a, o) => [...a, a.at(-1) + o], [0]); let cae = false;
    for (let j = 0; j < x0.length - 1; j++) { let s = 0, c = 0; for (const x of x0.slice(j + 1)) for (let q = 0.5; q < 100; q++) { s += x + q; c++; } const centro = s / c; if (centro < x0[j] || centro > x0[j] + 100) cae = true; }
    assert.equal(d.torres[0].cae > 0, cae, p); if (cae) caen++; else aguantan++;
  }
  assert.ok(caen > 60 && aguantan > 60, `${caen} caen y ${aguantan} aguantan`);
});

test('péndulos y muelles: el tiempo sale igual moviéndolos paso a paso', () => {
  const periodo = (l, m) => { let a = 0.4, v = 0, t = 0; const dt = 1e-3; for (let cruces = 0; cruces < 4;) { const g = -9.8 * m * Math.sin(a) * l; v += (g / (m * l * l)) * dt; const b = a + v * dt; if ((a > 0) !== (b > 0)) cruces++; a = b; t += dt; } return t; };
  const t = [3, 6, 9].map((l) => periodo(l / 10, 1)), d = F.pendulo('3+6+9').tarda; t.slice(1).forEach((v, i) => assert.ok(cerca(v / t[0], d[i + 1] / d[0], 0.08))); assert.ok(cerca(periodo(0.5, 1), periodo(0.5, 3), 2e-3));
  assert.match(F.pendulo('6x1+6x3').texto, /lo mismo/); assert.throws(() => F.pendulo('3x1+6x3'), /una cosa/); assert.deepEqual(F.muelle('1+3+0').estira, [2, 6, 0]);
});

test('flotar: cada cosa flota si su densidad es menor que la del agua', () => {
  // g/cm³ de verdad (con el aire que lleva dentro, en lo que está hueco).
  const D = { clavo: 7.8, clip: 7.8, tuerca: 7.8, tornillo: 7.8, llave: 8.3, moneda: 8, cuchara: 7.9, anillo: 15, cobre: 8.9, palo: 0.6, tronco: 0.7, lapiz: 0.8, corcho: 0.24, tapon: 0.93, canica: 2.5, piedra: 2.6, ladrillo: 1.9, pluma: 0.1, hoja: 0.7, pelota: 0.08, globo: 0.01, vela: 0.93, hielo: 0.92, manzana: 0.84, naranja: 0.84, 'naranja-pelada': 1.16, uva: 1.08, patata: 1.08, huevo: 1.08, 'bola-plastilina': 1.7, 'barco-plastilina': 0.5, barco: 0.4 };
  for (const [k, c] of Object.entries(COSAS)) { if (c.flota == null) { assert.throws(() => F.tanque(k), /flota o se hunde/, k); continue; } assert.ok(D[k], `falta la densidad de ${k}`); assert.equal(c.flota, D[k] < 1, k); assert.equal(F.tanque(k).cosas[0].flota, c.flota); }
  assert.deepEqual([1, 1.02, 1.2].map((agua) => D.huevo < agua), [false, false, true]); assert.match(F.tanque('huevo-sal:dulce+mucha').texto, /en B/);
  assert.match(F.tanque('bloques:20+100+60').texto, /A, luego C, luego B/); const b = F.barcos('0+2+4').bajo; assert.equal(b[1] - b[0], b[2] - b[1]);
  assert.deepEqual(F.capas('agua+miel+aceite').deArriba.map((x) => x.k), ['aceite', 'agua', 'miel']);
});

test('imán y corriente: solo hierro y acero se pegan; lo que depende no se deja preguntar', () => {
  const HIERRO = ['clavo', 'clip', 'tuerca', 'tornillo'], METAL = [...HIERRO, 'llave', 'moneda', 'cuchara', 'anillo', 'aluminio', 'cobre'];
  for (const [k, c] of Object.entries(COSAS)) {
    if (c.iman == null) assert.throws(() => F.imanes(`cerca:${k}`), (e) => e.message.includes(k), k); else assert.equal(F.imanes(`cerca:${k}`).cosas[0].iman, HIERRO.includes(k), k);
    if (c.conduce == null) assert.throws(() => F.electrico(`bombilla+${k}`), (e) => e.message.includes(k), k); else assert.equal(F.electrico(`bombilla+${k}`).receptores[0].brillo > 0, METAL.includes(k), k);
    assert.ok(F.objeto(k).texto.length > 40);
  }
});

test('medir: cada raya vale lo que se dice, la piedra ocupa lo que sube el agua y la misma agua sube más en lo estrecho', () => {
  for (const [paso, div] of [[10, 1], [10, 2], [20, 4], [100, 2]]) for (let i = 1; i <= 4 * div; i++) { const v = (paso / div) * i, d = F.nivel(`probeta:${v}:${paso * 5}:${paso}${div > 1 ? `/${div}` : ''}`); assert.ok(cerca(d.raya * div, paso) && d.texto.includes(`${v} ml`)); }
  assert.match(F.nivel('probeta:40:100:20/2:piedra=70').texto, /ocupa 30 ml/); assert.throws(() => F.nivel('probeta:33:50:10/2'), /no cae en una raya/);
  const v = F.vasos('ancho=300+normal=300+estrecho=100').xs; assert.ok(cerca(v[0].alto * v[0].w ** 2, v[1].alto * v[1].w ** 2) && v[1].alto > v[0].alto && cerca(v[2].alto * v[2].w ** 2 * 3, v[0].alto * v[0].w ** 2));
  const chorros = [...pinta('agujeros:3:resuelto').matchAll(/M150 ([\d.]+)Q[\d.]+ [\d.]+ ([\d.]+) /g)].map((m) => m.slice(1).map(Number)); assert.equal(chorros.length, 3); assert.ok(chorros.every(([y, x], i) => !i || (y > chorros[i - 1][0] && x > chorros[i - 1][1])), 'el de más abajo sale con más fuerza');
});

test('mezclas: separar no pierde ni inventa nada, y un filtro no quita la sal', () => {
  const S = ['sal', 'azucar', 'colorante', 'arena', 'piedras', 'garbanzos', 'lentejas', 'corcho', 'limaduras', 'clips'];
  for (const m of ['colador', 'filtro', 'iman', 'evaporar']) for (const a of S) for (const b of S) { if (a === b) continue; const d = F.separar(`${m}:${m === 'iman' ? '' : 'agua.'}${a}.${b}`); assert.deepEqual([...d.queda, ...d.pasa].map((x) => x.k).sort(), [a, b].sort(), `${m} ${a} ${b}`); }
  assert.match(F.separar('filtro:agua.arena.sal').texto, /se queda arena y abajo cae agua y sal/); assert.match(F.separar('evaporar:agua.sal').texto, /queda sal/); assert.match(F.separar('iman:arena.limaduras').texto, /lleva limaduras de hierro y deja arena/); assert.match(F.separar('colador:garbanzos.arena').texto, /queda garbanzos y abajo cae arena/);
  assert.match(F.mezcla('sal+arena+aceite').texto, /A: sal se disuelve.*B: arena queda en el fondo.*C: aceite queda arriba/);
});

test('partículas: siempre las mismas y del mismo tamaño', () => {
  const bolas = (ref) => (pinta(ref).match(/<use href="#p\d+"/g) ?? []).length; for (const e of ['solido', 'liquido', 'gas']) assert.equal(bolas(`particulas:${e}`), 18, e); assert.equal(bolas('particulas:globo'), 24); assert.equal(bolas('particulas:azucar'), 72 + 2);
  const r = [...pinta('particulas:jeringa').matchAll(/<circle[^>]* r="9"/g)].length; assert.equal(r, 24);
});

test('calor y aire: las respuestas salen en el orden de verdad', () => {
  assert.match(F.hielos('guante+sol+plato').texto, /B, luego C, luego A/); assert.match(F.evapora('vaso+plato+botella').texto, /B, luego A, luego C/); assert.ok(!F.evapora('plato-sombra+vaso-sol').justo && !F.evapora('plato-sombra+vaso-sol').seguro); assert.throws(() => F.evapora('plato-sombra+vaso-sol:resuelto'), /no se sabe seguro/);
  assert.match(F.velas('grande+pequeno+mediano').texto, /B, luego C, luego A/); assert.deepEqual(F.globoBotella?.('caliente+fria').sopla ?? F['globo-botella']('caliente+fria').sopla, [1, -1]); assert.match(respuesta('campana:recto+inclinado'), /A: el papel sale seco.*B: el papel se moja/);
});

test('luz: la sombra acaba en línea con el Sol, el espejo devuelve el camino más corto y el tablero se puede recorrer al revés', () => {
  for (const a of [20, 35, 45, 60, 80]) { const l = F.luz(`sol:${a}`).largo[0], g = (a * Math.PI) / 180, sol = [-Math.cos(g) * 100, 1 + Math.sin(g) * 100]; assert.ok(cerca(sol[0] + ((0 - sol[1]) / (1 - sol[1])) * (0 - sol[0]), l, 1e-6), `${a}°`); }
  assert.equal(F.luz('lado:izquierda').sombra, 'derecha'); assert.match(F.luz('cerca:5+1+3').texto, /en B/); assert.match(F.luz('sombra:gato:pez+igual+color').texto, /es B/);
  const camino = (a, v, x) => { const p = (t, s) => [s * 100 * Math.sin((t * Math.PI) / 180), 100 * Math.cos((t * Math.PI) / 180)], [e, z] = [p(a, -1), p(v, 1)]; return Math.hypot(e[0] - x, e[1]) + Math.hypot(z[0] - x, z[1]); };
  for (const [a, xs] of [[40, [20, 40, 65]], [25, [25, 50]], [60, [15, 38, 60]]]) for (const v of xs) { const corto = camino(a, v, 0) < camino(a, v, 1.5) && camino(a, v, 0) < camino(a, v, -1.5); assert.equal(corto, v === a, `${a} → ${v}`); assert.equal(F.espejo(`${a}:${xs.join('+')}`).buena, LETRAS[xs.indexOf(a)]); }
  const r = azar(3), bordes = (c, f) => [...Array.from({ length: f }, (_, i) => [`i${i + 1}`, `d${i + 1}`]), ...Array.from({ length: c }, (_, i) => [`n${i + 1}`, `u${i + 1}`])].flat(); let hechos = 0;
  for (let i = 0; i < 300; i++) {
    const c = 3 + Math.floor(r() * 4), f = 2 + Math.floor(r() * 4), ms = new Map(Array.from({ length: 1 + Math.floor(r() * 5) }, () => [`${'abcdef'[Math.floor(r() * c)]}${1 + Math.floor(r() * f)}`, r() < 0.5 ? 's' : 'b'])), m = [...ms].map(([k, v]) => k + v).join('+'), bs = bordes(c, f), e = bs[Math.floor(r() * bs.length)], otro = bs.find((b) => b !== e);
    let fin; try { fin = F.espejos(`${c}x${f}:${e}:${m}:${otro}+${bs.find((b) => b !== e && b !== otro)}`).fin; } catch (x) { fin = /sale por (\w\d)/.exec(x.message)?.[1]; if (!fin) { assert.match(x.message, /no toca ningún espejo/); continue; } if (fin === e) continue; }
    let ida; try { ida = F.espejos(`${c}x${f}:${e}:${m}:${fin}+${bs.find((b) => b !== e && b !== fin)}`); } catch (x) { assert.match(x.message, /no toca ningún espejo/); continue; } const vuelta = F.espejos(`${c}x${f}:${fin}:${m}:${e}+${bs.find((b) => b !== e && b !== fin)}`); assert.equal(vuelta.fin, e); assert.equal(ida.choques, vuelta.choques); hechos++;
  }
  assert.ok(hechos > 120, `${hechos} tableros`); assert.match(F.focos('rojo+verde').texto, /amarillo/); assert.match(F.focos('rojo+verde+azul').texto, /blanco/); assert.throws(() => F.espejos('4x3:i2:c2s:d2+u3'), /sale por n3/);
});

test('sonido: la onda dibujada tiene las vibraciones que se dicen y cada instrumento suena como en su fórmula', () => {
  for (const p of ['3x1', '8x2', '5x3']) { const [c, f] = p.split('x').map(Number), d = /stroke-width="8"[^>]*d="([^"]+)"|d="([^"]+)"[^>]*stroke-width="8"/.exec(pinta(`onda:${p}`)), t = d[1] ?? d[2]; assert.equal(t.split('q').length - 1, c, p); assert.ok(t.includes(`-${f * 30}`), p); }
  const f = { golpear: (a) => 1 / Math.sqrt(0.4 + a / 100), soplar: (a) => 1 / Math.sqrt(1.02 - a / 100), cuerdas: (l) => 1 / l, tubos: (l) => 1 / (l + 0.3), regla: (l) => 1 / l ** 2 }; // bote con agua que vibra, aire que queda, cuerda, tubo y varilla
  for (const [k, g] of Object.entries(f)) for (const xs of [[20, 50, 80], [70, 20, 40]]) { const v = k === 'golpear' || k === 'soplar' ? xs : xs.map((x) => x / 10); const mio = [...v.keys()].sort((a, b) => g(v[a]) - g(v[b])).map((i) => LETRAS[i]).join(', luego '); assert.ok(F.suena(`${k}:${v.join('+')}`).texto.endsWith(mio), `${k} ${v}`); }
});

test('experimento justo: dos macetas valen solo si cambian en una cosa', () => {
  const T = ['sol', 'oscuro'].flatMap((l) => ['agua', 'seca'].flatMap((a) => ['tierra', 'arena'].map((s) => [l, a, s])));
  for (const a of T) for (const b of T) { const n = a.filter((v, i) => v !== b[i]).length; assert.equal(F.macetas(`${a.join('-')}+${b.join('-')}`).justas.length, n === 1 ? 1 : 0, `${a} / ${b}`); }
});

test('lo que no vale da un error que nombra la referencia', () => {
  for (const ref of ['electrico:cerrado', 'electrico:bombilla+queso', 'electrico:paralelo:bombilla', 'electrico:paralelo:bombilla,cerrado', 'electrico:bombilla+lata', 'imanes:nn-ns', 'imanes:ns', 'imanes:ns-xx', 'imanes:cerca:moneda', 'electroiman:4x1', 'electroiman:40x2', 'engranes:16:h', 'engranes:16-10', 'engranes:12-16-12:h:cerrado', 'correa:50-30', 'poleas:5:10', 'poleas:2:15:resuelto',
    'balancin:2x3', 'balancin:2x3:3x6', 'palanca:2:2', 'rampa:altisima-hielo', 'rampa:subir:3', 'equilibrio:50', 'cae:hoja-lisa', 'cae:hoja-lisa+sin-paracaidas', 'muelle:9+1', 'pendulo:1+2', 'tanque:goma', 'tanque:bloques:5+10', 'barcos:7', 'capas:agua+agua-salada', 'nivel:cubo:3:5:1', 'nivel:probeta:33:50:10/2', 'vasos:ancho=900+estrecho=900', 'agujeros:1', 'jeringas:arena', 'campana:torcido', 'comunicantes:4:2+6',
    'mezcla:queso', 'separar:iman:agua.clips', 'separar:evaporar:arena.sal', 'separar:filtro:agua.aceite', 'cromatografia:negro', 'particulas:plasma', 'particulas:toString', 'hielos:sol', 'evapora:cubo+plato', 'globo-botella:lejia', 'velas:grande', 'luz:sombra:taza:reves+color', 'luz:lado:arriba', 'luz:sol:5', 'luz:nada', 'espejo:40:20+65', 'espejo:40:35+40', 'espejos:4x3:i2:c2s:d2+u3', 'espejos:4x3:i2:c3s:d2+u3', 'focos:rojo+amarillo',
    'onda:1x1', 'suena:piano:3+4', 'suena:cuerdas:5+5', 'telefono:roto', 'macetas:sol', 'objeto:lejia', 'objeto:toString', 'aparato:mechero', 'aparato:matraz:marron', 'aparato:matraz+matraz', 'microscopio:rueda', 'peligro:bomba']) {
    assert.throws(() => pinta(ref), (e) => e.message.includes(ref.slice(0, ref.indexOf(':'))) && !/is not|undefined|null/.test(e.message), ref);
  }
});

test('respuesta.mjs dice lo que pasa sin instalar nada', () => {
  const dice = (...a) => execFileSync(process.execPath, ['tools/images/respuesta.mjs', ...a], { cwd: new URL('../..', import.meta.url), encoding: 'utf8' });
  assert.match(dice('tanque:corcho'), /Un tapón de corcho flota/); assert.match(dice('engranes:16-10:h', 'espejo:40:20+40'), /al revés que las agujas del reloj[\s\S]*Sale por B/); assert.throws(() => execFileSync(process.execPath, ['tools/images/respuesta.mjs', 'tanque:goma'], { cwd: new URL('../..', import.meta.url), stdio: 'ignore' }));
});
