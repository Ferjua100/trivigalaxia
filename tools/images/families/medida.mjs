// Recta numérica, regla, termómetro, balanza, dinero, bloques, dados, dominó, ábaco y calendario.
import { C, P, circ, elip, entero, fallo, linea, lista, mover, n, pinta, poli, rect, svg, texto } from './_trazo.mjs';

// ---------- Recta numérica ----------
const cifra = (v) => String(Math.round(v * 1000) / 1000).replace('.', ',');
const recta = {
  id: 'recta',
  help: '`recta:DESDE..HASTA:PASO:MARCA`, con una interrogación en la marca (`recta:0..10:1:7`, `recta:-5..5:1:-3`, `recta:0..1:0.1:0.7`, `recta:0..100:10:35`). De 2 a 20 pasos. La marca puede caer entre dos rayas. Escribe el número de cada raya si caben (si no, de dos en dos o de cinco en cinco), menos el de la marca. Con `:extremos` al final, solo los números de los extremos. Fracciones: `recta:0..1:1/4:3/4` (se escriben solo 0, 1, 2…). Salto: `recta:0..10:1:3+4` dibuja un salto de 3 a 7.',
  list: () => ['0..10:1:7', '0..10:1:4:extremos', '0..20:1:13', '0..100:10:60', '0..100:10:35', '-5..5:1:-3', '-10..10:1:4', '0..1:0.1:0.7', '0..1:1/4:3/4', '0..2:1/3:4/3', '0..10:1:3+4', '0..10:1:9-5', '20..40:5:30'],
  names: () => 'Recta numérica',
  render(params) {
    const [r, p, m, ext, sobra] = String(params).split(':'); const num = (t) => { const q = /^(-?\d+(?:\.\d+)?)(?:\/(\d+))?$/.exec(t ?? ''); return q ? Number(q[1]) / Number(q[2] ?? 1) : NaN; };
    const [a, b] = (r ?? '').split('..').map(num); const paso = num(p); const salto = /^(\d+(?:\.\d+)?)([+-])(\d+(?:\.\d+)?)$/.exec(m ?? ''); const marca = salto ? num(salto[1]) + (salto[2] === '+' ? 1 : -1) * num(salto[3]) : num(m);
    const k = Math.round((b - a) / paso);
    if (!(b > a) || !(paso > 0) || k < 2 || k > 20 || Math.abs(a + k * paso - b) > 1e-6) fallo('recta', params, 'el tramo se parte en 2 a 20 pasos justos');
    if (!(marca >= a && marca <= b) || (salto && !(num(salto[1]) >= a && num(salto[1]) <= b))) fallo('recta', params, 'la marca tiene que estar dentro del tramo');
    if (sobra !== undefined || (ext !== undefined && ext !== 'extremos')) fallo('recta', params, 'al final solo vale «extremos»');
    const L = 560; const X = (v) => 50 + ((v - a) / (b - a)) * L; const Y = salto ? 175 : 125; const frac = p.includes('/'); const s = [];
    s.push(linea(12, Y, 648, Y, 7), P(`M28 ${Y - 13}L12 ${Y}L28 ${Y + 13}M632 ${Y - 13}L648 ${Y}L632 ${Y + 13}`, pinta('none', 7)));
    const ancho = Math.max(...Array.from({ length: k + 1 }, (_, i) => cifra(a + i * paso).length)) * 20 + 14; const cada = [1, 2, 5, 10].find((c) => (L / k) * c >= ancho && (c === 1 || k % c === 0)) ?? k;
    for (let i = 0; i <= k; i++) {
      const v = Math.round((a + i * paso) * 1e6) / 1e6; const ent = Number.isInteger(v);
      const rotulo = (ext ? i === 0 || i === k : frac ? ent : i % cada === 0) && Math.abs(v - marca) > 1e-6;
      s.push(linea(X(v), Y - (rotulo ? 18 : 12), X(v), Y + (rotulo ? 18 : 12), rotulo ? 6 : 5));
      if (rotulo) s.push(texto(cifra(v), X(v) - (v < 0 ? 6 : 0), Y + 48, 34));
    }
    if (salto) {
      const x0 = X(num(salto[1])); const x1 = X(marca); const alto = Math.min(120, 50 + Math.abs(x1 - x0) * 0.25);
      s.push(P(`M${n(x0)} ${Y - 16}C${n(x0)} ${n(Y - alto)} ${n(x1)} ${n(Y - alto)} ${n(x1)} ${Y - 18}`, pinta('none', 7, C.senal)), P(`M${n(x1 - 15)} ${Y - 34}L${n(x1)} ${Y - 16}L${n(x1 + 13)} ${Y - 36}`, pinta('none', 7, C.senal)), circ(x0, Y, 13, { fill: C.senal }),
        texto(`${salto[2]}${cifra(num(salto[3]))}`, (x0 + x1) / 2, Y - alto * 0.76 - 28, 42, { color: C.senal }), circ(x1, Y + 48, 25, { fill: C.senal }), texto('?', x1, Y + 48, 38, { color: '#fff' }));
    } else s.push(P(`M${n(X(marca))} ${Y - 6}l-17-30h34z`, pinta(C.senal, 5, C.senal)), circ(X(marca), Y - 68, 36, { fill: C.senal }), texto('?', X(marca), Y - 68, 52, { color: '#fff' }));
    return svg(660, Y + 78, s);
  },
};

// ---------- Regla ----------
// Cada objeto se dibuja de 0 a w, apoyado en y = 0 y con unos 60 de alto.
const OBJETOS = {
  lapiz: ['Lápiz', (w) => [rect(0, -46, 16, 34, pinta(C.rosa, 5), 5), rect(16, -46, 14, 34, pinta(C.gris, 5)), rect(30, -46, w - 74, 34, pinta(C.amarillo, 5)), P(`M30-29H${n(w - 44)}`, pinta('none', 4)), P(`M${n(w - 44)}-46L${n(w)}-29L${n(w - 44)}-12Z`, pinta(C.piel, 5)), P(`M${n(w - 16)}-35L${n(w)}-29L${n(w - 16)}-23Z`, pinta(C.tinta, 5))]],
  pincel: ['Pincel', (w) => [P(`M0-29C${n(w * 0.3)}-44 ${n(w * 0.5)}-40 ${n(w - 70)}-38V-20C${n(w * 0.5)}-18 ${n(w * 0.3)}-14 0-29Z`, pinta(C.rojo, 5)), rect(w - 70, -42, 26, 26, pinta(C.gris, 5)), P(`M${n(w - 44)}-46C${n(w - 22)}-50 ${n(w - 14)}-34 ${n(w)}-29C${n(w - 14)}-24 ${n(w - 22)}-8 ${n(w - 44)}-12Z`, pinta(C.azul, 5))]],
  gusano: ['Gusano', (w) => { const k = Math.max(3, Math.round(w / 40)); const d = (w - 5) / k; return [Array.from({ length: k }, (_, i) => elip(2.5 + d * (i + 0.5), -28, d / 2, 21 + (i === k - 1 ? 4 : 0), pinta(i % 2 ? C.verde : C.lima, 5))), circ(w - d / 2 + 4, -36, 4.5, { fill: C.tinta }), P(`M${n(w - d / 2 - 2)}-22q6 6 12 0`, pinta('none', 4))]; }],
  cinta: ['Cinta', (w) => rect(2.5, -44, w - 5, 30, pinta(C.morado, 5), 2)],
  tornillo: ['Tornillo', (w) => [P('M2.5-52V-6H18V-52Z', pinta(C.grisOsc, 5)), P(`M18-38H${n(w - 22)}L${n(w - 2)}-29L${n(w - 22)}-20H18Z`, pinta(C.gris, 5)), P(Array.from({ length: Math.floor((w - 60) / 14) }, (_, i) => `M${34 + i * 14}-42l-6 26`).join(''), pinta('none', 4))]],
};
const regla = {
  id: 'regla',
  help: `\`regla:<objeto>:L\`: el objeto mide L centímetros desde el 0 (de 2 a 15; medios con \`.5\`; milímetros con \`.3\`). \`regla:lapiz:2-9\`: empieza en el 2 y acaba en el 9 (mide 7). Objetos: ${lista(OBJETOS)}.`,
  list: () => ['lapiz:7', 'lapiz:10', 'lapiz:4.5', 'pincel:12', 'pincel:8', 'gusano:5', 'gusano:3', 'cinta:9', 'cinta:6.5', 'tornillo:4', 'lapiz:2-9', 'gusano:3-8'],
  names: (p) => OBJETOS[p.split(':')[0]]?.[0],
  render(params) {
    const [ob, t, sobra] = String(params).split(':'); if (!Object.hasOwn(OBJETOS, ob)) fallo('regla', params, `objetos: ${lista(OBJETOS)}`);
    const m = /^(?:(\d+(?:\.\d)?)-)?(\d+(?:\.\d)?)$/.exec(t ?? ''); const a = Number(m?.[1] ?? 0); const b = Number(m?.[2]);
    if (!m || sobra !== undefined || !(b - a >= 2) || b > 15) fallo('regla', params, 'mide de 2 a 15 cm');
    const total = Math.max(10, Math.ceil(b) + 1); const K = 620 / total; const X = (v) => 25 + v * K; const Y = 92; let d5 = ''; let d1 = '';
    for (let i = 0; i <= total * 10; i++) { const largo = i % 10 === 0 ? 34 : i % 5 === 0 ? 24 : 14; if (i % 5 === 0) d5 += `M${n(X(i / 10))} ${Y}v${largo}`; else d1 += `M${n(X(i / 10))} ${Y}v${largo}`; }
    const guia = (v) => linea(X(v), 12, X(v), Y, 4, C.senal, { strokeDasharray: '7 9' });
    return svg(670, Y + 100, [rect(5, Y, 660, 92, pinta('#FFE38A', 6), 8), P(d1, { stroke: C.tinta, strokeWidth: 2, fill: 'none' }), P(d5, { stroke: C.tinta, strokeWidth: 4, fill: 'none' }),
      Array.from({ length: total + 1 }, (_, i) => texto(String(i), X(i), Y + 54, total > 12 ? 26 : 32)), guia(a), guia(b), mover(OBJETOS[ob][1]((b - a) * K), X(a), Y - 2)]);
  },
};

// ---------- Termómetro ----------
const termometro = {
  id: 'termometro',
  help: '`termometro:G` de -20 a 50 grados (escala de 10 en 10, con una raya cada 2 y otra más larga cada 10). Mejor números pares o acabados en 5 para que se lean bien.',
  list: () => ['25', '10', '0', '-10', '-4', '36', '18', '40', '5'],
  names: (p) => `Termómetro a ${p} grados`,
  render(params) {
    const G = entero(params); if (!(G >= -20 && G <= 50)) fallo('termometro', params, 'de -20 a 50');
    const Y = (v) => 40 + (50 - v) * 5.6; const s = []; const col = G <= 0 ? C.azul : C.rojo;
    for (let v = -20; v <= 50; v += 2) { const d = v % 10 === 0; s.push(linea(142, Y(v), d ? 172 : 158, Y(v), d ? 5 : 3)); if (d) s.push(texto(String(v), 238, Y(v), 32, { ancla: 'd', color: v === 0 ? C.azulOsc : C.tinta })); }
    return svg(250, 556, [P(`M76 40A34 34 0 0 1 144 40V${Y(-20) + 14}A58 58 0 1 1 76 ${Y(-20) + 14}Z`, { ...pinta('#fff', 8), transform: 'translate(-10 0)' }), linea(100, Y(-20) + 50, 100, Y(G), 30, col, { strokeLinecap: 'butt' }), circ(100, Y(-20) + 62, 42, { fill: col }),
      P(`M84 ${Y(-20) + 50}a20 20 0 0 1 12-10`, pinta('none', 7, '#fff')), s]);
  },
};

// ---------- Balanza ----------
const PIEZA = {
  cubo: () => rect(-24, -48, 48, 48, pinta(C.azul, 5), 4), bola: () => circ(0, -25, 24, pinta(C.rosa, 5)), estrella: () => mover(poli(Array.from({ length: 10 }, (_, i) => [Math.sin((i * 36 * Math.PI) / 180) * (i % 2 ? 13 : 29), -Math.cos((i * 36 * Math.PI) / 180) * (i % 2 ? 13 : 29)]), pinta(C.amarillo, 5)), 0, -25),
  triangulo: () => poli([[0, -50], [28, 0], [-28, 0]], pinta(C.verde, 5)), manzana: () => [P('M0-42C-12-52-30-42-28-22C-26-4-14 2 0-2C14 2 26-4 28-22C30-42 12-52 0-42Z', pinta(C.rojo, 5)), P('M0-42Q0-54 8-58', pinta('none', 5)), P('M4-50Q18-62 26-52Q14-44 4-50Z', pinta(C.verde, 3))],
};
const balanza = {
  id: 'balanza',
  help: `\`balanza:<izquierda>:<signo>:<derecha>\`; signo: \`igual\` (en equilibrio), \`mas\` (pesa más la izquierda) o \`menos\` (pesa más la derecha). En cada plato, cosas con \`+\`: pesas con su número (\`5\`, de 1 a 99) o ${lista(PIEZA)}; \`3x\` delante repite (\`balanza:3xcubo:igual:6\`). Hasta 6 cosas por plato. Si solo hay pesas, el signo tiene que ser verdad.`,
  list: () => ['3xcubo:igual:6', 'manzana:igual:2+1', 'cubo+cubo:igual:bola', 'bola:igual:3xestrella', '5:mas:3', '4+2:menos:9', 'manzana:mas:bola', 'cubo+2:igual:7', '2xtriangulo:menos:bola'],
  names: () => 'Balanza de platos',
  render(params) {
    const [iz, signo, de, sobra] = String(params).split(':');
    const lee = (t) => (t ?? '').split('+').flatMap((x) => { const m = /^(?:([2-6])x)?([a-z]+|\d{1,2})$/.exec(x); if (!m || (!/^[1-9]\d?$/.test(m[2]) && !Object.hasOwn(PIEZA, m[2]))) fallo('balanza', params, `no sé poner «${x}» en un plato`); return Array(Number(m[1] ?? 1)).fill(m[2]); });
    if (sobra !== undefined || !['igual', 'mas', 'menos'].includes(signo)) fallo('balanza', params, 'es izquierda:signo:derecha, con igual, mas o menos');
    const A = lee(iz); const B = lee(de); if (A.length > 6 || B.length > 6) fallo('balanza', params, 'caben 6 cosas por plato');
    if ([...A, ...B].every((x) => /^\d/.test(x))) { const [sa, sb] = [A, B].map((l) => l.reduce((t, x) => t + Number(x), 0)); if (signo !== (sa === sb ? 'igual' : sa > sb ? 'mas' : 'menos')) fallo('balanza', params, `a la izquierda hay ${sa} y a la derecha ${sb}: el signo no es verdad`); }
    const giro = { igual: 0, mas: 1, menos: -1 }[signo]; const dy = giro * 42; const s = [];
    const plato = (cosas, x, y) => {
      const abajo = cosas.length > 3 ? Math.ceil(cosas.length / 2) : cosas.length; const e = 1.05;
      const fila = (l, yy) => l.map((c, i) => mover(PIEZA[c] ? PIEZA[c]() : [P('M-22 0L-26-40H26L22 0Z', pinta('#AEB6D6', 5)), rect(-10, -53, 20, 12, pinta('#AEB6D6', 5), 4), texto(c, 0, -19, c.length > 1 ? 32 : 38)], x + (i - (l.length - 1) / 2) * 60, yy, e));
      return [fila(cosas.slice(abajo), y - 60), fila(cosas.slice(0, abajo), y - 6), P(`M${x - 102} ${y}H${x + 102}Q${x + 80} ${y + 34} ${x + 40} ${y + 34}H${x - 40}Q${x - 80} ${y + 34} ${x - 102} ${y}Z`, pinta(C.dorado, 6)), linea(x, y + 34, x, y + 62, 10)];
    };
    s.push(P('M240 210L200 362H280Z', pinta(C.morado, 6)), rect(150, 356, 180, 26, pinta(C.morado, 6), 10), linea(118, 236 + dy, 362, 236 - dy, 16, C.tinta), circ(240, 236, 17, pinta(C.amarillo, 6)));
    s.push(plato(A, 118, 172 + dy), plato(B, 362, 172 - dy));
    return svg(480, 392, s);
  },
};

// ---------- Dinero ----------
export const MONEDAS = { '1c': [1, 34], '2c': [2, 38], '5c': [5, 43], '10c': [10, 40], '20c': [20, 45], '50c': [50, 49], '1e': [100, 47], '2e': [200, 52] };
export const BILLETES = { '5e': [500, '#C7CCD6', '#7D8598'], '10e': [1000, '#F6A6A0', '#C2483F'], '20e': [2000, '#A5CCF5', '#2F6FBF'], '50e': [5000, '#FAC78C', '#D07A1E'], '100e': [10000, '#B3DFA6', '#458B3A'], '200e': [20000, '#F6E08A', '#B8921A'] };
/** Total en céntimos de '2e+50c+3x10c'. */
export function dineroDe(params) {
  return String(params).split('+').flatMap((x) => { const m = /^(?:(\d{1,2})x)?(\d+[ce])$/.exec(x); const v = m && (MONEDAS[m[2]] ?? BILLETES[m[2]]); if (!v || Number(m[1] ?? 1) < 1) fallo('dinero', params, `«${x}» no es una moneda ni un billete; hay ${lista(MONEDAS)}, ${lista(BILLETES)}`); return Array(Number(m[1] ?? 1)).fill([m[2], v[0]]); });
}
const moneda = (k, borde = 5) => {
  const [v, r] = MONEDAS[k]; const cobre = v <= 5; const dor = v >= 10 && v <= 50; const osc = C.tinta;
  const fuera = cobre ? '#D98A5B' : dor ? '#F2C94C' : v === 100 ? '#F2C94C' : '#D3D8E6'; const dentro = cobre ? '#E9A67C' : dor ? '#FBE08A' : v === 100 ? '#E3E7F1' : '#F7D66B';
  const num = String(v >= 100 ? v / 100 : v);
  return { r, d: [circ(0, 0, r, pinta(fuera, borde)), circ(0, 0, r * (v >= 100 ? 0.74 : 0.82), { fill: dentro }), v >= 100 ? [texto(num, -r * 0.2, 0, r * 1.05, { color: osc }), texto('€', r * 0.36, 0, r * 0.7, { color: osc })] : [texto(num, 0, -r * 0.16, r * 0.92, { color: osc }), texto('cént.', 0, r * 0.48, r * 0.4, { color: osc })]] };
};
const billete = (k) => { const [v, c, o] = BILLETES[k]; const w = 176; const h = 92; const t = String(v / 100); return [rect(0, 0, w, h, pinta(c, 5), 6), rect(10, 10, w - 20, h - 20, { fill: 'none', stroke: o, strokeWidth: 3 }, 3), P(`M${w - 62} ${h - 16}V38A21 21 0 0 1 ${w - 20} 38V${h - 16}`, pinta('#ffffff', 5, o)), texto(t, t.length > 2 ? 54 : 48, h / 2, t.length > 2 ? 40 : 48, { color: o }), texto('€', t.length > 2 ? 98 : t.length > 1 ? 88 : 74, h / 2, t.length > 2 ? 26 : 34, { color: o })]; };
const dinero = {
  id: 'dinero',
  help: `Monedas y billetes con \`+\`: \`dinero:2e+50c+20c\`, \`dinero:3x10c+5e\`. Monedas: ${lista(MONEDAS)}. Billetes: ${lista(BILLETES)}. Hasta 12 piezas. Son dibujos sencillos, no copias.`,
  list: () => [...Object.keys(MONEDAS), ...Object.keys(BILLETES), '1e+50c', '2e+1e+20c', '50c+20c+10c', '5e+2e', '10e+5e+1e', '20e+10e+2e+2e+50c', '3x10c+5c', '4x50c', '5c+2c+1c', '50e+20e+20e'],
  names: (p) => { const t = dineroDe(p); const v = t.reduce((s, x) => s + x[1], 0); if (t.length === 1) return `${v < 500 ? 'Moneda' : 'Billete'} de ${v < 100 ? `${v} ${v === 1 ? 'céntimo' : 'céntimos'}` : `${v / 100} ${v === 100 ? 'euro' : 'euros'}`}`; return 'Monedas y billetes'; },
  render(params) {
    const cosas = dineroDe(params).map((x) => x[0]); if (cosas.length > 12) fallo('dinero', params, 'caben 12 piezas');
    if (cosas.length === 1 && MONEDAS[cosas[0]]) { const { r, d } = moneda(cosas[0], 2); return svg(200, 200, mover(d, 100, 100, 95 / r)); }
    const bi = cosas.filter((k) => BILLETES[k]); const mo = cosas.filter((k) => MONEDAS[k]).map((k) => moneda(k)); const s = []; const cols = bi.length === 4 ? 2 : Math.min(3, bi.length); let y = 6; let W = cols * 190 - 14;
    const filas = []; const max = mo.length <= 4 ? 4 : mo.length <= 6 ? 3 : bi.length || mo.length > 8 ? Math.max(4, Math.ceil(mo.length / 2)) : 4; for (let i = 0; i < mo.length; i += max) filas.push(mo.slice(i, i + max));
    const an = (f) => f.reduce((t, m) => t + m.r * 2 + 12, -12); W = Math.max(W, ...filas.map(an));
    for (let i = 0; i < bi.length; i += cols) { const f = bi.slice(i, i + cols); f.forEach((k, j) => s.push(mover(billete(k), 6 + (W - (f.length * 190 - 14)) / 2 + j * 190, y))); y += 104; }
    for (const f of filas) { const alto = Math.max(...f.map((m) => m.r)); let x = 6 + (W - an(f)) / 2; for (const m of f) { s.push(mover(m.d, x + m.r, y + alto)); x += m.r * 2 + 12; } y += alto * 2 + 12; }
    return svg(W + 12, y - 6, s);
  },
};

// ---------- Bloques de base 10 ----------
const bloques = {
  id: 'bloques',
  help: '`bloques:N` de 1 a 999: placas de cien (azules), barras de diez (verdes) y cubitos sueltos (amarillos). `bloques:H-D-U` permite poner más de nueve de algo (`bloques:0-3-14`, hasta 9-15-15).',
  list: () => ['7', '10', '23', '45', '60', '99', '100', '124', '206', '350', '432', '999', '0-3-14'],
  names: () => 'Bloques de cien, de diez y de uno',
  render(params) {
    const m = /^(\d)-(\d{1,2})-(\d{1,2})$/.exec(params); const N = entero(params);
    const [h, d, u] = m ? m.slice(1).map(Number) : [Math.floor(N / 100), Math.floor(N / 10) % 10, N % 10];
    if (!(m || (N >= 1 && N <= 999)) || d > 15 || u > 15 || h + d + u === 0) fallo('bloques', params, 'de 1 a 999, o H-D-U con 9, 15 y 15 como mucho');
    const T = 13; const L = T * 10; const s = []; let x = 6; let alto = L;
    const caja = (X, Y, a, b, col) => { let r = ''; for (let i = 1; i < a; i++) r += `M${n(X + i * T)} ${n(Y)}v${b * T}`; for (let i = 1; i < b; i++) r += `M${n(X)} ${n(Y + i * T)}h${a * T}`; return [rect(X, Y, a * T, b * T, pinta(col, 4)), r ? P(r, { stroke: C.tinta, strokeWidth: 1.5, strokeOpacity: 0.65, fill: 'none' }) : '']; };
    if (h) { const c = h <= 3 ? h : h === 4 ? 2 : 3; for (let i = 0; i < h; i++) s.push(caja(x + (i % c) * (L + 12), 6 + Math.floor(i / c) * (L + 12), 10, 10, '#8FBCFF')); x += c * (L + 12) + 14; alto = Math.ceil(h / c) * (L + 12) - 12; }
    if (d) { const c = Math.min(d, alto > L ? 5 : 10); for (let i = 0; i < d; i++) s.push(caja(x + (i % c) * (T + 10), 6 + Math.floor(i / c) * (L + 12), 1, 10, C.verde)); alto = Math.max(alto, Math.ceil(d / c) * (L + 12) - 12); x += c * (T + 10) + 14; }
    if (u) { const c = u > 5 ? 3 : u > 2 ? 2 : 1; for (let i = 0; i < u; i++) s.push(caja(x + (i % c) * (T + 11), 6 + (i / c | 0) * (T + 11), 1, 1, C.amarillo)); x += c * (T + 11); }
    const w = x + (u ? -5 : -18); const W = Math.max(w, 142); // pocos bloques: con aire a los lados
    return svg(W, alto + 12, mover(s, (W - w) / 2, 0));
  },
};

// ---------- Dados y dominó ----------
const PUNTOS = [[], [4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8], [0, 2, 3, 4, 5, 6, 8], [0, 1, 2, 3, 5, 6, 7, 8], [0, 1, 2, 3, 4, 5, 6, 7, 8]];
const pintas = (v, cx, cy, d, r) => PUNTOS[v].map((i) => circ(cx + ((i % 3) - 1) * d, cy + (Math.floor(i / 3) - 1) * d, r, { fill: C.tinta }));
const dados = {
  id: 'dados', help: '`dados:5`, `dados:3-6` o hasta cuatro dados `dados:1-2-3-4` (cada uno de 1 a 6).',
  list: () => ['1', '2', '3', '4', '5', '6', '1-1', '3-4', '6-5', '2-6', '6-6', '1-3-5', '4-4-4', '2-3-5-6'],
  names: (p) => `${p.includes('-') ? 'Dados' : 'Dado'} con ${p.split('-').join(', ')}`,
  render(params) {
    const v = String(params).split('-').map(entero); if (v.length > 4 || v.some((x) => !(x >= 1 && x <= 6))) fallo('dados', params, 'de uno a cuatro dados del 1 al 6');
    const c = v.length === 4 ? 2 : v.length; const col = ['#FFF', '#FFE9A8', '#D7E8FF', '#FFD9E6'];
    return svg(c * 180 + 10, Math.ceil(v.length / c) * 180 + 10, v.map((x, i) => { const X = 95 + (i % c) * 180; const Y = 95 + Math.floor(i / c) * 180; return [rect(X - 80, Y - 80, 160, 160, pinta(col[i], 8), 34), pintas(x, X, Y, 44, 16)]; }));
  },
};
const domino = {
  id: 'domino', help: '`domino:A-B` con A y B de 0 a 6 (vale hasta 9). `domino:3-5+5-2` pone varias fichas seguidas (hasta 3).',
  list: () => ['3-5', '6-6', '0-4', '1-2', '6-3', '0-0', '3-5+5-2'],
  names: (p) => `Ficha de dominó ${p.replace(/\+/g, ', ')}`,
  render(params) {
    const f = String(params).split('+').map((x) => x.split('-').map(entero)); if (f.length > 3 || f.some((x) => x.length !== 2 || x.some((v) => !(v >= 0 && v <= 9)))) fallo('domino', params, 'de una a tres fichas A-B');
    const v = f.length > 1; // varias: tumbadas en fila
    return svg(f.length * 330 + 10, 170, f.map(([a, b], i) => mover([rect(5, 5, 315, 160, pinta('#FFFDF5', 8), 26), linea(162, 24, 162, 146, 6), pintas(a, 84, 85, 40, 14), pintas(b, 241, 85, 40, 14)], i * 330 + (v ? 0 : 2), 0)));
  },
};

// ---------- Ábaco ----------
const abaco = {
  id: 'abaco', help: '`abaco:N` de 0 a 9999, con las letras U, D, C (y UM si N pasa de 999). Para fijar las varillas: `abaco:0345` dibuja cuatro. Cada varilla, de 0 a 9 bolas.',
  list: () => ['3', '25', '40', '134', '206', '530', '999', '1352', '4071'].map((x) => x.padStart(3, '0')),
  names: () => 'Ábaco',
  render(params) {
    if (!/^\d{1,4}$/.test(params)) fallo('abaco', params, 'de 0 a 9999'); const v = String(params).padStart(3, '0'); const K = v.length; const w = K * 100 + 40; const nombres = ['U', 'D', 'C', 'UM'];
    return svg(w, 400, [rect(6, 306, w - 12, 86, pinta(C.marron, 7), 14), [...v].map((c, i) => { const x = 70 + i * 100; const col = [C.rojo, C.verde, C.azul, C.amarillo][K - 1 - i]; return [linea(x, 28, x, 306, 9, C.grisOsc), Array.from({ length: Number(c) }, (_, b) => rect(x - 36, 276 - b * 28, 72, 28, pinta(col, 5), 13)), circ(x, 349, 29, { fill: '#fff' }), texto(nombres[K - 1 - i], x, 349, K - 1 - i === 3 ? 27 : 36)]; })]);
  },
};

// ---------- Calendario ----------
const calendario = {
  id: 'calendario',
  help: '`calendario:DIAS:EMPIEZA[:MARCADOS]`: mes de 28 a 31 días que empieza en l, m, x, j, v, s o d; la semana empieza en lunes. MARCADOS: hasta 5 días con `+` (`calendario:30:x:12+15`). No lleva nombre de mes ni año.',
  list: () => ['30:l', '31:x:12', '30:v:1', '28:l:14', '31:d:25', '30:m:5+12+19'],
  names: () => 'Hoja de calendario',
  render(params) {
    const [t, e, m, sobra] = String(params).split(':'); const N = entero(t); const ini = 'lmxjvsd'.indexOf(e); const mar = m === undefined ? [] : m.split('+').map(entero);
    if (!(N >= 28 && N <= 31) || e?.length !== 1 || ini < 0 || sobra !== undefined || mar.length > 5 || mar.some((d) => !(d >= 1 && d <= N))) fallo('calendario', params, 'es DIAS (28-31), la letra del primer día y los días marcados');
    const T = 62; const Y = 82; const filas = Math.ceil((N + ini) / 7); const H = Y + 52 + filas * T + 14; const W = 7 * T + 32; const s = [rect(5, 24, W - 10, H - 29, pinta('#fff', 7), 24), P(`M5 ${Y}V48A24 24 0 0 1 29 24H${W - 29}A24 24 0 0 1 ${W - 5} 48V${Y}Z`, pinta(C.rojo, 7)), [0.22, 0.5, 0.78].map((q) => rect(W * q - 8, 5, 16, 42, pinta('#fff', 6), 8))];
    for (let i = 0; i < 7; i++) s.push(texto('LMXJVSD'[i], 16 + (i + 0.5) * T, Y + 32, 32, { color: i > 4 ? C.rojoOsc : C.azulOsc }));
    s.push(linea(24, Y + 56, W - 24, Y + 56, 4, C.gris));
    for (let d = 1; d <= N; d++) { const p = d - 1 + ini; const x = 16 + ((p % 7) + 0.5) * T; const y = Y + 64 + (Math.floor(p / 7) + 0.5) * T - 2; const si = mar.includes(d); if (si) s.push(circ(x, y, 27, { fill: C.senal })); s.push(texto(String(d), x, y, 32, { color: si ? '#fff' : p % 7 > 4 ? C.rojoOsc : C.tinta })); }
    return svg(W, H + 4, s);
  },
};
export const familias = [recta, regla, termometro, balanza, dinero, bloques, dados, domino, abaco, calendario];
