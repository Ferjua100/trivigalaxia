// Cuerpos geométricos en perspectiva y sus desarrollos planos.
import { C, P, RAD, circ, elip, fallo, lista, linea, pinta, poli, rect, sector, svg } from './_trazo.mjs';

// ---------- Poliedros convexos: { v: vértices [x, y (arriba), z], c: caras } ----------
const anillo = (k, r, y, giro = 0) => Array.from({ length: k }, (_, i) => [r * Math.cos((giro + (i * 360) / k) * RAD), y, r * Math.sin((giro + (i * 360) / k) * RAD)]);
const serie = (a, b) => Array.from({ length: b - a }, (_, i) => a + i);
const prisma = (k, r, h, giro) => ({ v: [...anillo(k, r, 0, giro), ...anillo(k, r, h, giro)], c: [serie(0, k), serie(k, 2 * k), ...serie(0, k).map((i) => [i, (i + 1) % k, k + ((i + 1) % k), k + i])] });
const piramide = (k, r, h, giro) => ({ v: [...anillo(k, r, 0, giro), [0, h, 0]], c: [serie(0, k), ...serie(0, k).map((i) => [i, (i + 1) % k, k])] });
const caja = (a, b, h) => ({ ...prisma(4, 1, 1, 45), v: [[a, 0, b], [-a, 0, b], [-a, 0, -b], [a, 0, -b], [a, h, b], [-a, h, b], [-a, h, -b], [a, h, -b]] });
export const POLIEDROS = {
  cubo: ['Cubo', caja(1, 1, 2)], 'prisma-rectangular': ['Prisma rectangular (ortoedro)', caja(1.6, 0.8, 1.2)],
  'prisma-triangular': ['Prisma triangular', prisma(3, 1.1, 2.3, 100)], 'prisma-cuadrangular': ['Prisma de base cuadrada', caja(0.75, 0.75, 2.4)],
  'prisma-pentagonal': ['Prisma pentagonal', prisma(5, 1.1, 2.2, 90)], 'prisma-hexagonal': ['Prisma hexagonal', prisma(6, 1.1, 2.2, 14)],
  'piramide-triangular': ['Pirámide triangular', piramide(3, 1.35, 2.2, 100)], 'piramide-cuadrada': ['Pirámide de base cuadrada', piramide(4, 1.5, 2.1, 45)],
  'piramide-pentagonal': ['Pirámide pentagonal', piramide(5, 1.35, 2.3, 90)], 'piramide-hexagonal': ['Pirámide hexagonal', piramide(6, 1.35, 2.3, 14)],
  octaedro: ['Octaedro', { v: [[1.4, 0, 0], [0, 0, 1.4], [-1.4, 0, 0], [0, 0, -1.4], [0, 1.4, 0], [0, -1.4, 0]], c: [0, 1, 2, 3].flatMap((i) => [[i, (i + 1) % 4, 4], [i, (i + 1) % 4, 5]]) }],
};
const REDONDOS = { cilindro: 'Cilindro', cono: 'Cono', esfera: 'Esfera', semiesfera: 'Semiesfera' };
export const NOMBRES = { ...Object.fromEntries(Object.entries(POLIEDROS).map(([k, v]) => [k, v[0]])), ...REDONDOS };
const TONOS = [['#FFE07A', '#FFC83A', '#EFA51F'], ['#A9D3FF', '#5C9BFA', '#3570DE'], ['#B4EDB4', '#62C96D', '#3A9F4D'], ['#FFC1DA', '#FF86B5', '#DE5A92'], ['#D8C7FF', '#A17DF5', '#7650DB'], ['#FFCB9E', '#FB9A4F', '#E07624']];
const ORDEN = Object.keys(NOMBRES);
/** Caras, aristas y vértices de un poliedro. */
export function cuenta(nombre) { const { v, c } = POLIEDROS[nombre][1]; return { caras: c.length, vertices: v.length, aristas: c.reduce((s, x) => s + x.length, 0) / 2 }; }

function poliedro(nombre, senala) {
  const { v, c } = POLIEDROS[nombre][1]; const tono = TONOS[ORDEN.indexOf(nombre) % TONOS.length];
  // Vista desde arriba y un poco de lado (proyección ortogonal).
  const [a, b] = [28 * RAD, 22 * RAD];
  const gira = ([x, y, z]) => { const x1 = x * Math.cos(a) + z * Math.sin(a); const z1 = -x * Math.sin(a) + z * Math.cos(a); return [x1, -(y * Math.cos(b) - z1 * Math.sin(b)), y * Math.sin(b) + z1 * Math.cos(b)]; };
  const q = v.map(gira); const xs = q.map((p) => p[0]); const ys = q.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]; const k = 340 / Math.max(x1 - x0, y1 - y0);
  const p2 = q.map(([x, y]) => [200 + (x - (x0 + x1) / 2) * k, 200 + (y - (y0 + y1) / 2) * k]);
  const centro = [0, 1, 2].map((i) => q.reduce((s, p) => s + p[i], 0) / q.length);
  const caras = c.map((cara) => {
    const [A, B, D] = cara.map((i) => q[i]); const u = [0, 1, 2].map((i) => B[i] - A[i]); const w = [0, 1, 2].map((i) => D[i] - A[i]);
    let m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...m); m = m.map((t) => t / l);
    const fuera = m.reduce((s, t, i) => s + t * (A[i] - centro[i]), 0) < 0 ? -1 : 1; m = m.map((t) => t * fuera);
    return { cara, vista: m[2] > 0.01, luz: -m[1] * 0.75 - m[0] * 0.5 + m[2] * 0.1 };
  });
  const visibles = caras.filter((f) => f.vista); const s = [];
  // Con más luz, más claro; el tono sale del orden entre las caras que se ven.
  const luces = [...visibles].sort((f, h) => h.luz - f.luz);
  for (const f of visibles) { const i = luces.indexOf(f); s.push(poli(f.cara.map((j) => p2[j]), pinta(tono[luces.length < 3 ? i * 2 : Math.min(2, Math.round((i * 2) / (luces.length - 1)))], 0))); }
  const clave = (i, j) => (i < j ? `${i},${j}` : `${j},${i}`); const ve = new Set(); const todas = new Set();
  for (const { cara, vista } of caras) cara.forEach((i, t) => { const e = clave(i, cara[(t + 1) % cara.length]); todas.add(e); if (vista) ve.add(e); });
  for (const e of todas) { const [i, j] = e.split(','); if (!ve.has(e)) s.push(linea(...p2[i], ...p2[j], 4, C.tinta, { strokeDasharray: '3 11', strokeOpacity: 0.6 })); }
  for (const e of ve) { const [i, j] = e.split(','); s.push(linea(...p2[i], ...p2[j], 7)); }
  if (senala === 'cara') {
    const f = visibles.reduce((m, x) => { const area = (z) => Math.abs(z.cara.reduce((t, i, u) => { const [ax, ay] = p2[i]; const [bx, by] = p2[z.cara[(u + 1) % z.cara.length]]; return t + ax * by - bx * ay; }, 0)); return area(x) > area(m) ? x : m; });
    s.push(poli(f.cara.map((j) => p2[j]), pinta(C.senal, 8)));
  } else if (senala === 'arista') {
    // La arista vista más cercana al centro del dibujo, que se distingue mejor que las del borde.
    const e = [...ve].map((t) => t.split(',').map((i) => p2[i])).sort((l, m) => Math.hypot(l[0][0] + l[1][0] - 400, l[0][1] + l[1][1] - 400) - Math.hypot(m[0][0] + m[1][0] - 400, m[0][1] + m[1][1] - 400))[0];
    s.push(linea(...e[0], ...e[1], 16, C.senal));
  } else if (senala === 'vertice') {
    const vs = [...new Set(visibles.flatMap((f) => f.cara))].map((i) => p2[i]).sort((l, m) => l[1] - m[1])[0];
    s.push(circ(...vs, 17, { fill: C.senal, stroke: '#fff', strokeWidth: 5 }));
  }
  return s;
}
function redondo(nombre) {
  const [c0, c1, c2] = TONOS[ORDEN.indexOf(nombre) % TONOS.length]; const o = { strokeDasharray: '3 11', strokeOpacity: 0.6 };
  if (nombre === 'cilindro') return [P('M80 80V320A120 42 0 0 0 320 320V80Z', pinta(c1, 7)), P('M240 118V360A120 42 0 0 0 320 320V80Q300 105 240 118Z', { fill: c2 }), P('M80 320A120 42 0 0 1 320 320', { ...pinta('none', 4), ...o }), P('M80 80V320A120 42 0 0 0 320 320V80Z', pinta('none', 7)), elip(200, 80, 120, 42, pinta(c0, 7))];
  if (nombre === 'cono') return [P('M200 35L70 318A130 46 0 0 0 330 318Z', { fill: c1 }), P('M200 35L250 360Q318 346 330 318Z', { fill: c2 }), P('M70 318A130 46 0 0 1 330 318', { ...pinta('none', 4), ...o }), P('M200 35L70 318A130 46 0 0 0 330 318Z', pinta('none', 7))];
  if (nombre === 'esfera') return [circ(200, 200, 165, { fill: c1 }), P('M317 84A165 165 0 0 1 84 317A190 190 0 0 0 317 84Z', { fill: c2 }), elip(140, 125, 42, 28, { fill: '#fff', fillOpacity: 0.75, transform: 'rotate(-38 140 125)' }), P('M35 200A165 45 0 0 1 365 200', { ...pinta('none', 4), ...o }), P('M35 200A165 45 0 0 0 365 200', pinta('none', 4)), circ(200, 200, 165, pinta('none', 7))];
  return [P('M35 170A165 165 0 0 0 365 170Z', { fill: c1 }), P('M365 170A165 165 0 0 1 180 334Q300 290 320 180Z', { fill: c2 }), P('M35 170A165 165 0 0 0 365 170', pinta('none', 7)), elip(200, 170, 165, 48, pinta(c0, 7))];
}
const solido = {
  id: 'solido',
  help: `\`solido:<cuerpo>\`, con las aristas ocultas en puntos. Cuerpos: ${lista(NOMBRES)}. En los que tienen caras planas (los once primeros): \`solido:cubo:cara\`, \`:arista\` o \`:vertice\` pintan ese elemento de rojo.`,
  list: () => [...ORDEN, 'cubo:cara', 'cubo:arista', 'cubo:vertice', 'piramide-cuadrada:cara', 'piramide-cuadrada:arista', 'piramide-cuadrada:vertice'],
  names: (p) => NOMBRES[p.split(':')[0]],
  render(params) {
    const [nombre, senala, sobra] = String(params).split(':');
    if (!Object.hasOwn(NOMBRES, nombre)) fallo('solido', params, `cuerpos: ${lista(NOMBRES)}`);
    if (sobra !== undefined || (senala !== undefined && (!POLIEDROS[nombre] || !['cara', 'arista', 'vertice'].includes(senala)))) fallo('solido', params, 'detrás solo vale cara, arista o vertice, y no en los cuerpos redondos');
    return svg(400, 400, POLIEDROS[nombre] ? poliedro(nombre, senala) : redondo(nombre));
  },
};

// ---------- Desarrollos ----------
/** ¿Se cierra en un cubo? Se pliega el desarrollo y se mira que las seis caras caigan en sitios distintos. */
export function esCubo(filas) {
  const celdas = filas.flatMap((f, y) => [...f].map((c, x) => (c === '1' ? `${x},${y}` : null)).filter(Boolean));
  if (celdas.length !== 6) return false;
  const neg = (v) => v.map((t) => -t || 0); const vistas = new Map();
  // Cada cara guarda su normal y hacia dónde quedan su derecha y su abajo.
  const dobla = (cl, N, D, B) => {
    if (vistas.has(cl) || !celdas.includes(cl)) return;
    vistas.set(cl, N.join()); const [x, y] = cl.split(',').map(Number);
    dobla(`${x + 1},${y}`, D, neg(N), B); dobla(`${x - 1},${y}`, neg(D), N, B); dobla(`${x},${y + 1}`, B, D, neg(N)); dobla(`${x},${y - 1}`, neg(B), D, N);
  };
  dobla(celdas[0], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
  return vistas.size === 6 && new Set(vistas.values()).size === 6;
}
export const CUBOS = { cubo: '0100/1111/0100', 'cubo-2': '1000/1111/0001', 'cubo-3': '0100/1111/1000', 'cubo-4': '1100/0110/0011', 'cubo-5': '11100/00111', 'cubo-6': '1000/1110/0011' };
export const FALSOS = { 'no-cubo-1': '111/111', 'no-cubo-2': '111111', 'no-cubo-3': '1111/1001', 'no-cubo-4': '1100/1111', 'no-cubo-5': '1110/0111', 'no-cubo-6': '11111/00100' };
const DES = {
  ...Object.fromEntries(Object.keys(CUBOS).map((k) => [k, 'Desarrollo de un cubo'])), ...Object.fromEntries(Object.keys(FALSOS).map((k) => [k, 'Seis cuadrados que no forman un cubo'])),
  'prisma-rectangular': 'Desarrollo de un prisma rectangular', 'prisma-triangular': 'Desarrollo de un prisma triangular', 'prisma-hexagonal': 'Desarrollo de un prisma hexagonal',
  'piramide-triangular': 'Desarrollo de una pirámide triangular', 'piramide-cuadrada': 'Desarrollo de una pirámide de base cuadrada', 'piramide-pentagonal': 'Desarrollo de una pirámide pentagonal', 'piramide-hexagonal': 'Desarrollo de una pirámide hexagonal',
  cilindro: 'Desarrollo de un cilindro', cono: 'Desarrollo de un cono',
};
const TAPA = pinta(C.amarillo, 7); const LADO = pinta(C.agua, 7);
/** Polígono regular de k lados construido hacia fuera del lado A→B. */
function sobreLado(A, B, k) {
  const pts = [A, B]; let ang = Math.atan2(B[1] - A[1], B[0] - A[0]); const l = Math.hypot(B[0] - A[0], B[1] - A[1]);
  for (let i = 2; i < k; i++) { ang -= (2 * Math.PI) / k; const u = pts.at(-1); pts.push([u[0] + l * Math.cos(ang), u[1] + l * Math.sin(ang)]); }
  return pts;
}
function encaja(piezas) { // [[puntos, estilo]] → svg a la medida
  const t = piezas.flatMap((p) => p[0]); const xs = t.map((p) => p[0]); const ys = t.map((p) => p[1]); const x0 = Math.min(...xs); const y0 = Math.min(...ys);
  const k = 400 / Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0);
  return svg((Math.max(...xs) - x0) * k + 16, (Math.max(...ys) - y0) * k + 16, piezas.map(([p, o]) => poli(p.map(([x, y]) => [8 + (x - x0) * k, 8 + (y - y0) * k]), o)));
}
const caja4 = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const desarrollo = {
  id: 'desarrollo',
  help: `\`desarrollo:<cuerpo>\`: el cuerpo desplegado. Hay: ${lista(DES)}. Los \`cubo…\` se pliegan de verdad en un cubo; los \`no-cubo-…\` no.`,
  list: () => Object.keys(DES),
  names: (p) => DES[p],
  render(params) {
    if (!Object.hasOwn(DES, params)) fallo('desarrollo', params, `hay: ${lista(DES)}`);
    const plano = CUBOS[params] ?? FALSOS[params];
    if (plano) return encaja(plano.split('/').flatMap((f, y) => [...f].map((c, x) => (c === '1' ? [caja4(x, y, 1, 1), LADO] : null)).filter(Boolean)));
    if (params === 'cilindro') { // el largo del rectángulo es el contorno de la tapa
      const r = 60; const w = 2 * Math.PI * r;
      return svg(w + 16, 420, [circ(8 + w / 2, 68, r, TAPA), circ(8 + w / 2, 352, r, TAPA), rect(8, 128, w, 164, LADO)]);
    }
    if (params === 'cono') { // el arco del sector mide lo mismo que el borde de la base
      const R = 250; const r = 75; const a = (360 * r) / R / 2;
      return svg(420, 420, [circ(210, 12 + R + r, r, TAPA), sector(210, 12, R, 180 - a, 180 + a, LADO)]);
    }
    if (params === 'prisma-rectangular') { const [a, b, h] = [3, 1.4, 2]; return encaja([[caja4(b, 0, a, b), TAPA], [caja4(b, b + h, a, b), TAPA], [caja4(0, b, b, h), LADO], [caja4(b, b, a, h), LADO], [caja4(b + a, b, b, h), LADO], [caja4(2 * b + a, b, a, h), LADO]]); }
    const k = { triangular: 3, cuadrada: 4, pentagonal: 5, hexagonal: 6 }[params.split('-')[1]];
    if (params.startsWith('prisma')) {
      const h = k === 3 ? 1.6 : 2; const m = Math.floor((k - 1) / 2);
      return encaja([...serie(0, k).map((i) => [caja4(i, 0, 1, h), LADO]), [sobreLado([m, 0], [m + 1, 0], k), TAPA], [sobreLado([m + 1, h], [m, h], k), TAPA]]);
    }
    const base = anillo(k, 1, 0, k === 4 ? 45 : -90 + (k === 6 ? 30 : 0)).map(([x, , z]) => [x, z]); const alto = k === 3 ? 1.5 : 1.45;
    return encaja([...base.map((A, i) => {
      const B = base[(i + 1) % k]; const M = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2]; const l = Math.hypot(...M);
      return [[A, B, [M[0] * (1 + alto / l), M[1] * (1 + alto / l)]], LADO];
    }), [base, TAPA]]);
  },
};
export const familias = [solido, desarrollo];
