// Astronomía: sistema solar, planetas, fases de la Luna, eclipses, constelaciones y movimientos de la Tierra.
import { C, P, RAD, azar, circ, diagrama, elip, fallo, g, linea, lista, mover, n, pinta, poli, rect, svg } from './_trazo.mjs';

const NOCHE = '#1B2358';
const cielo = (w, h, semilla, cuantas = 26) => { const r = azar(semilla); return [rect(0, 0, w, h, { fill: NOCHE }, 28), Array.from({ length: cuantas }, () => circ(8 + r() * (w - 16), 8 + r() * (h - 16), 1.2 + r() * 1.8, { fill: '#C9D3FF' }))]; };

// Cada planeta, con radio 100 y centro en (0,0). `b`: borde.
const manchas = (l, col) => l.map(([x, y, r, k = 1]) => elip(x, y, r, r * k, { fill: col }));
const franjas = (l) => l.map(([y, h, col]) => { const x = (v) => Math.sqrt(Math.max(0, 9604 - v * v)); return P(`M${n(-x(y))} ${y}Q0 ${y + 16} ${n(x(y))} ${y}L${n(x(y + h))} ${y + h}Q0 ${y + h + 16} ${n(-x(y + h))} ${y + h}Z`, { fill: col }); });
const sombra = P('M52-84A99 99 0 0 1-36 92A116 116 0 0 0 52-84Z', { fill: '#0B1036', fillOpacity: 0.22 });
const bola = (col, dentro, b) => [circ(0, 0, 100, { fill: col }), dentro, sombra, circ(0, 0, 100, pinta('none', b))];
const PLANETAS = {
  mercurio: ['Mercurio', (b) => bola('#B5AEA8', manchas([[-40, -36, 20], [30, -50, 12], [14, 8, 24], [-46, 34, 14], [44, 50, 13], [-8, 66, 10], [62, -8, 9]], '#928A84'), b)],
  venus: ['Venus', (b) => bola('#F3C877', [P('M-92-30Q-30-60 30-34T94-26L98 0Q40-20-10-4T-98 6ZM-96 26Q-40 8 20 30T92 36L78 62Q20 50-30 58T-84 52Z', { fill: '#E2A74E' }), P('M-50-70Q0-84 46-66', pinta('none', 9, '#FFE3AE'))], b)],
  tierra: ['La Tierra', (b) => bola('#3F8FEF', [P('M-66-62C-40-84-6-92 10-84C8-66-20-60-22-42C-44-34-40-14-60-12C-78-22-80-46-66-62ZM-56 4C-34-6-6 8-6 28C-10 50-28 60-32 84C-48 70-54 48-60 32C-68 20-66 10-56 4ZM30-46C52-60 78-50 86-30C94-6 84 6 70 4C76 28 58 58 44 58C32 40 40 20 26 8C12 0 14-32 30-46Z', { fill: '#54B948' }), P('M-20-20Q10-34 34-18M-90 4Q-70-6-56 2M8 70Q40 78 58 64', pinta('none', 9, '#fff'))], b)],
  marte: ['Marte', (b) => bola('#DE6B42', [manchas([[-34, -20, 18, 0.6], [30, 30, 26, 0.5], [-20, 48, 16, 0.6], [50, -34, 13, 0.7], [0, -4, 10]], '#B94A2B'), P('M-34-92Q0-72 36-92Q0-104-34-92Z', { fill: '#FFF' })], b)],
  jupiter: ['Júpiter', (b) => bola('#F2D3A7', [franjas([[-74, 18, '#D99B66'], [-36, 22, '#C97F4E'], [14, 16, '#E0A873'], [48, 20, '#C97F4E']]), elip(38, 40, 25, 15, { fill: '#D84B34', stroke: '#F7E3C6', strokeWidth: 4 })], b)],
  saturno: ['Saturno', (b) => { const o = (d) => g([P(d, pinta('none', 26 + b * 2)), P(d, pinta('none', 26, '#E3BC7C')), P(d, pinta('none', 5, '#B88A4E'))], { transform: 'rotate(-16)' }); return [o('M-158 0A158 42 0 0 1 158 0'), bola('#F0CF8D', franjas([[-60, 16, '#DDB06A'], [-20, 16, '#E4BB78'], [34, 18, '#DDB06A']]), b), o('M-158 0A158 42 0 0 0 158 0')]; }],
  urano: ['Urano', (b) => [P('M-20-117A28 119 -10 0 0 20 117', pinta('none', b * 2 + 6)), P('M-20-117A28 119 -10 0 0 20 117', pinta('none', 6, '#D5F6F7')), bola('#9FE3E6', P('M-90-30Q0-10 90-30M-96 10Q0 30 96 10', pinta('none', 8, '#C6F1F2')), b), P('M-20-117A28 119 -10 0 1 20 117', pinta('none', b * 2 + 6)), P('M-20-117A28 119 -10 0 1 20 117', pinta('none', 6, '#D5F6F7'))]],
  neptuno: ['Neptuno', (b) => bola('#3A62E0', [P('M-94-20Q-20-2 60-22M-80 46Q0 62 84 42', pinta('none', 9, '#6F92FF')), elip(-24, 14, 27, 15, { fill: '#223E9E' }), P('M-44-6Q-20-14 4-6M30-52Q50-60 66-50', pinta('none', 8, '#fff'))], b)],
};
const elSol = (b) => [Array.from({ length: 16 }, (_, i) => mover(poli([[-15, -106], [15, -106], [0, i % 2 ? -134 : -150]], pinta(C.naranja, b)), 0, 0, 1, i * 22.5)), circ(0, 0, 100, pinta('#FFCB2E', b)), P('M-60-40Q-40-70-8-74', pinta('none', 11, '#FFF0A8')), manchas([[30, 30, 12, 0.7], [-20, 48, 8, 0.8], [44, -20, 7]], '#F7A81E')];
const laLuna = (b) => bola('#E4E6EE', manchas([[-34, -34, 24, 0.85], [26, -46, 15], [18, 14, 30, 0.8], [-44, 34, 16], [34, 60, 13], [-8, 62, 8]], '#BFC3D3'), b);
const ESCALA = { mercurio: 1, venus: 1, tierra: 1, marte: 1, jupiter: 1, saturno: 0.6, urano: 0.78, neptuno: 1, sol: 0.7, luna: 1 };
const ASTROS = { ...PLANETAS, sol: ['El Sol', elSol], luna: ['La Luna', laLuna] };
const planeta = {
  id: 'planeta', help: `\`planeta:<cual>\`, grande y sobre blanco: ${lista(ASTROS)}.`, list: () => Object.keys(ASTROS), names: (p) => ASTROS[p]?.[0],
  render(p) { if (!Object.hasOwn(ASTROS, p)) fallo('planeta', p, `hay: ${lista(ASTROS)}`); return svg(400, 400, mover(ASTROS[p][1](4.5 / ESCALA[p]), 200, 200, 1.85 * ESCALA[p])); },
};

// Tamaños y distancias, no a escala (en orden sí).
const FILA = [['mercurio', 186, 17], ['venus', 246, 25], ['tierra', 316, 27], ['marte', 382, 21], ['jupiter', 520, 62], ['saturno', 656, 46], ['urano', 764, 37], ['neptuno', 856, 37]];
const solar = diagrama({
  id: 'sistema-solar', nombre: 'El sistema solar', w: 910, h: 320,
  partes: { sol: ['el Sol', 36, 138, 55, 130], ...Object.fromEntries(FILA.map(([k, x, r]) => [k, [PLANETAS[k][0], x, 160 - r * 0.6, 0, 84 + r * 0.4]])), asteroides: ['cinturón de asteroides', 447, 84, 0, 70] },
  dibuja: () => [cielo(910, 320, 7, 60), FILA.map(([, x]) => P(`M${x - 34} 8Q${x + 34} 160 ${x - 34} 312`, { fill: 'none', stroke: '#5361A8', strokeWidth: 3 })), P('M0 42A130 130 0 0 1 0 278Z', { fill: '#FFCB2E', stroke: '#FF9B2E', strokeWidth: 10 }),
    Array.from({ length: 34 }, (_, i) => { const t = i / 33; const r = azar(i + 3); return circ(410 + 4 * t * (1 - t) * 34 + r() * 14, 12 + t * 296, 2.5 + r() * 3, { fill: '#A79C92' }); }), FILA.map(([k, x, r]) => mover(PLANETAS[k][1](Math.min(14, 260 / r)), x, 160, r / 100))],
});

// ---------- Luna ----------
// Vista desde España: cuando crece, la luz está a la derecha.
export const FASES = { nueva: ['Luna nueva', 0], creciente: ['Luna creciente', 0.22], 'cuarto-creciente': ['Cuarto creciente', 0.5], 'gibosa-creciente': ['Gibosa creciente', 0.78], llena: ['Luna llena', 1], 'gibosa-menguante': ['Gibosa menguante', 0.78], 'cuarto-menguante': ['Cuarto menguante', 0.5], menguante: ['Luna menguante', 0.22] };
const fase = (k, R) => {
  const f = FASES[k][1]; const lado = k.includes('menguante') ? -1 : 1; const rx = Math.abs(1 - 2 * f) * R;
  const luz = f === 0 ? '' : f === 1 ? circ(0, 0, R, { fill: '#F6F1D5' }) : g(P(`M0 ${-R}A${R} ${R} 0 0 1 0 ${R}A${n(rx)} ${R} 0 0 ${f < 0.5 ? 0 : 1} 0 ${-R}Z`, { fill: '#F6F1D5' }), { transform: `scale(${lado} 1)` });
  return [circ(0, 0, R, { fill: '#343D7A', stroke: '#5C69B5', strokeWidth: 4 }), luz, manchas([[-R * 0.3, -R * 0.34, R * 0.2, 0.85], [R * 0.36, -R * 0.42, R * 0.13], [R * 0.24, R * 0.2, R * 0.24, 0.8], [-R * 0.44, R * 0.3, R * 0.14]], '#000').map((x) => x.replace('fill="#000"', 'fill="#5A5F86" fill-opacity="0.22"'))];
};
const luna = {
  id: 'luna', help: `Fase de la Luna vista desde España: \`luna:<fase>\`. Fases: ${lista(FASES)}. Al crecer, la parte iluminada está a la derecha (parece una D); al menguar, a la izquierda (parece una C).`,
  list: () => Object.keys(FASES), names: (p) => FASES[p]?.[0],
  render(p) { if (!Object.hasOwn(FASES, p)) fallo('luna', p, `fases: ${lista(FASES)}`); return svg(400, 400, [cielo(400, 400, 11, 24), mover(fase(p, 140), 200, 200)]); },
};

// ---------- Eclipses ----------
const ECLIPSES = { sol: 'Eclipse de Sol', luna: 'Eclipse de Luna', 'sol-visto': 'Eclipse total de Sol visto desde la Tierra', 'luna-vista': 'Eclipse de Luna visto desde la Tierra' };
const eclipse = {
  id: 'eclipse', help: '`eclipse:sol` (la Luna entre el Sol y la Tierra), `eclipse:luna` (la Tierra entre el Sol y la Luna), con sus sombras; `eclipse:sol-visto` y `eclipse:luna-vista`, como se ven en el cielo.', list: () => Object.keys(ECLIPSES), names: (p) => ECLIPSES[p],
  render(p) {
    if (!Object.hasOwn(ECLIPSES, p)) fallo('eclipse', p, `hay: ${lista(ECLIPSES)}`);
    if (p === 'sol-visto') return svg(400, 400, [cielo(400, 400, 5, 24), Array.from({ length: 18 }, (_, i) => mover(poli([[-19, -112], [19, -112], [0, i % 2 ? -150 : -174]], { fill: '#FFE9A8', fillOpacity: 0.55 }), 200, 200, 1, i * 20)), circ(200, 200, 124, { fill: '#FFF6D8' }), circ(200, 200, 110, { fill: '#0B1036' })]);
    if (p === 'luna-vista') return svg(400, 400, [cielo(400, 400, 6, 24), mover(bola('#C5502F', manchas([[-34, -34, 24, 0.85], [26, -46, 15], [18, 14, 30, 0.8], [-44, 34, 16], [34, 60, 13]], '#93341D'), 0), 200, 200, 1.4)]);
    const sol = mover(elSol(4), 104, 150, 0.62); const [cerca, lejos] = p === 'sol' ? [[laLuna, 424, 0.2], [PLANETAS.tierra[1], 568, 0.52]] : [[PLANETAS.tierra[1], 414, 0.52], [laLuna, 578, 0.22]];
    const [, xc, kc] = cerca; const [, xl, kl] = lejos; const rl = p === 'sol' ? 7 : 40;
    return svg(660, 300, [cielo(660, 300, 9, 40), P(`M104 88L${xc} ${150 - kc * 100}L${xc} ${150 + kc * 100}L104 212Z`, { fill: '#FFD23A', fillOpacity: 0.42 }), P(`M${xc} ${150 - kc * 100}L${xl - (p === 'sol' ? kl * 96 : -30)} ${150 - rl}V${150 + rl}L${xc} ${150 + kc * 100}Z`, { fill: '#05081F', fillOpacity: 0.8 }), sol, mover(lejos[0](9), xl, 150, kl), p === 'sol' ? elip(xl - kl * 88, 150, 5, 12, { fill: '#05081F', fillOpacity: 0.75 }) : circ(xl, 150, 22, { fill: '#7A1E12', fillOpacity: 0.6 }), mover(cerca[0](p === 'sol' ? 14 : 8), xc, 150, kc)]);
  },
};

// ---------- Movimientos ----------
const MOV = { rotacion: 'Rotación', traslacion: 'Traslación' };
const movimiento = {
  id: 'movimiento', help: '`movimiento:rotacion` (la Tierra gira sobre su eje) o `movimiento:traslacion` (la Tierra da la vuelta al Sol).', list: () => Object.keys(MOV), names: (p) => MOV[p],
  render(p) {
    if (!Object.hasOwn(MOV, p)) fallo('movimiento', p, 'rotacion o traslacion'); const fl = (x, y, a) => mover(poli([[-19, 6], [0, -26], [19, 6]], pinta(C.senal, 5, C.senal)), x, y, 1, a);
    if (p === 'rotacion') return svg(420, 420, [cielo(420, 420, 3, 26), g([linea(210, 30, 210, 390, 8, '#fff', { strokeDasharray: '16 14' }), mover(PLANETAS.tierra[1](4), 210, 210, 1.2), P('M74 178C70 280 330 292 350 196', pinta('none', 22, '#fff')), P('M74 178C70 280 330 292 350 196', pinta('none', 13, C.senal)), fl(352, 186, 8)], { transform: 'rotate(23 210 210)' })]);
    return svg(620, 380, [cielo(620, 380, 4, 44), elip(310, 190, 246, 132, { fill: 'none', stroke: '#8FA0E8', strokeWidth: 5, strokeDasharray: '14 13' }), mover(elSol(4), 310, 190, 0.52), mover(PLANETAS.tierra[1](8), 92, 252, 0.44), P('M150 306Q230 340 330 336', pinta('none', 20, '#fff')), P('M150 306Q230 340 330 336', pinta('none', 12, C.senal)), fl(336, 335, 92)]);
  },
};

// ---------- Constelaciones ----------
// Estrellas: [ascensión recta en horas, declinación en grados, magnitud]; líneas entre ellas.
const CONSTELACIONES = {
  'osa-mayor': ['Osa Mayor (el Carro)', [[11.062, 61.75, 1.8], [11.031, 56.38, 2.4], [11.897, 53.69, 2.4], [12.257, 57.03, 3.3], [12.9, 55.96, 1.8], [13.399, 54.93, 2.2], [13.792, 49.31, 1.9]], '0-1-2-3-0 3-4-5-6'],
  'osa-menor': ['Osa Menor', [[2.53, 89.26, 2], [17.537, 86.59, 4.3], [16.766, 82.04, 4.2], [15.734, 77.79, 4.3], [14.845, 74.16, 2.1], [15.345, 71.83, 3], [16.292, 75.76, 4.9]], '0-1-2-3-4-5-6-3'],
  casiopea: ['Casiopea', [[0.153, 59.15, 2.3], [0.675, 56.54, 2.2], [0.945, 60.72, 2.4], [1.43, 60.24, 2.7], [1.907, 63.67, 3.4]], '0-1-2-3-4'],
  orion: ['Orión', [[5.919, 7.41, 0.5], [5.418, 6.35, 1.6], [5.533, -0.3, 2.2], [5.604, -1.2, 1.7], [5.679, -1.94, 1.8], [5.242, -8.2, 0.1], [5.796, -9.67, 2.1], [5.585, 9.93, 3.4]], '7-0-1-7 0-4-3-2-1 2-5-6-4'],
  cisne: ['Cisne', [[20.69, 45.28, 1.3], [20.371, 40.26, 2.2], [19.938, 35.08, 3.9], [19.512, 27.96, 3.1], [20.77, 33.97, 2.5], [19.75, 45.13, 2.9], [21.216, 30.23, 3.2]], '0-1-2-3 6-4-1-5'],
  leo: ['Leo', [[10.14, 11.97, 1.4], [10.122, 16.76, 3.5], [10.333, 19.84, 2.2], [10.278, 23.42, 3.4], [9.879, 26, 3.9], [9.764, 23.77, 3], [11.235, 20.52, 2.6], [11.818, 14.57, 2.1], [11.237, 15.43, 3.3]], '5-4-3-2-1-0-8-7-6-2 6-8'],
  escorpio: ['Escorpio', [[16.091, -19.81, 2.6], [16.006, -22.62, 2.3], [15.981, -26.11, 2.9], [16.353, -25.59, 2.9], [16.49, -26.43, 1], [16.598, -28.22, 2.8], [16.836, -34.29, 2.3], [16.864, -38.05, 3], [16.91, -42.36, 3.6], [17.203, -43.24, 3.3], [17.622, -43, 1.9], [17.793, -40.13, 3], [17.708, -39.03, 2.4], [17.56, -37.1, 1.6]], '0-1-2 1-3-4-5-6-7-8-9-10-11-12-13'],
  'cruz-del-sur': ['Cruz del Sur', [[12.443, -63.1, 0.8], [12.519, -57.11, 1.6], [12.795, -59.69, 1.2], [12.252, -58.75, 2.8]], '0-1 2-3'],
};
const constelacion = {
  id: 'constelacion', help: `\`constelacion:<cual>\` con las líneas que unen sus estrellas (posiciones reales, norte arriba); con \`:puntos\`, solo las estrellas. Hay: ${lista(CONSTELACIONES)}.`,
  list: () => [...Object.keys(CONSTELACIONES), 'osa-mayor:puntos', 'orion:puntos'], names: (p) => CONSTELACIONES[p.split(':')[0]]?.[0],
  render(params) {
    const [k, modo, sobra] = String(params).split(':'); if (!Object.hasOwn(CONSTELACIONES, k) || sobra || (modo !== undefined && modo !== 'puntos')) fallo('constelacion', params, `hay: ${lista(CONSTELACIONES)}; y detrás solo «puntos»`);
    const [, est, lineas] = CONSTELACIONES[k]; const v = est.map(([a, d]) => [Math.cos(d * RAD) * Math.cos(a * 15 * RAD), Math.cos(d * RAD) * Math.sin(a * 15 * RAD), Math.sin(d * RAD)]);
    let c = [0, 1, 2].map((i) => v.reduce((s, q) => s + q[i], 0)); const l = Math.hypot(...c); c = c.map((t) => t / l);
    const h = Math.hypot(c[0], c[1]); const este = [-c[1] / h, c[0] / h, 0]; const norte = [-c[2] * c[0] / h, -c[2] * c[1] / h, h]; const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const q = v.map((s) => [-dot(s, este) / dot(s, c), -dot(s, norte) / dot(s, c)]); // el este queda a la izquierda, como al mirar al cielo
    const xs = q.map((s) => s[0]); const ys = q.map((s) => s[1]); const w = Math.max(...xs) - Math.min(...xs); const al = Math.max(...ys) - Math.min(...ys); const e = 330 / Math.max(w, al); const W = Math.max(260, w * e + 90); const Hh = Math.max(260, al * e + 90);
    const p2 = q.map(([x, y]) => [W / 2 + (x - (Math.max(...xs) + Math.min(...xs)) / 2) * e, Hh / 2 + (y - (Math.max(...ys) + Math.min(...ys)) / 2) * e]);
    return svg(W, Hh, [cielo(W, Hh, k.length, 14), modo ? '' : lineas.split(' ').map((t) => { const i = t.split('-').map(Number); return P(i.map((j, u) => `${u ? 'L' : 'M'}${p2[j].map(n).join(' ')}`).join(''), pinta('none', 4.5, '#8FA0E8')); }), p2.map(([x, y], i) => [circ(x, y, 17 - est[i][2] * 1.8, { fill: '#FFF2B0', fillOpacity: 0.25 }), circ(x, y, 11.5 - est[i][2] * 1.5, { fill: '#FFF7D1' })])]);
  },
};
export const familias = [solar, planeta, luna, eclipse, movimiento, constelacion];
