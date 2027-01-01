// Planeta Píxel, escenas: desde dónde se mira un juego, pantallas partidas, corazones, caminos, notas que bajan, laberintos y tres animales de verdad.
import { AGUA, AZUL, C, CIELO, CLARO, FICHA, L, LILA, NARANJA, NOCHE, P, ROSA, SOL, arbol, chapa, circ, duda, elip, fallo, gota, lamina, letra, mover, n, nube, ojos, p, poli, raya, recorte, rect } from './_videojuegos.mjs';

// ---------- Desde dónde se mira ----------
const coche = (x, y, color, giro = 0, k = 1) => mover([rect(-17, -30, 34, 60, p(color, 4), 11), rect(-22, -22, 7, 14, p(C.tinta, 2), 2), rect(15, -22, 7, 14, p(C.tinta, 2), 2), rect(-22, 10, 7, 14, p(C.tinta, 2), 2), rect(15, 10, 7, 14, p(C.tinta, 2), 2), rect(-11, -16, 22, 11, p('#CFEBFF', 3), 3), rect(-11, 12, 22, 7, p('#CFEBFF', 3), 3)], x, y, k, giro);
const camino = (w, h, y0) => [rect(0, 0, w, h, { fill: '#BFE6FF' }), rect(0, y0, w, h, { fill: '#8EDB7C' }), P(`M${w * 0.44} ${y0}H${w * 0.56}L${w * 0.94} ${h}H${w * 0.06}Z`, p('#F3DDA0', 4)), [[0.14, 0.74], [0.27, 0.42], [0.86, 0.74], [0.74, 0.42]].map(([a, k]) => arbol(w * a, y0 + k * 62, k * 1.35)), nube(w * 0.24, 42, 0.62), nube(w * 0.8, 56, 0.5), L(`M0 ${y0}H${w * 0.44}M${w * 0.56} ${y0}H${w}`, C.tinta, 4)];
const casita = (x, y, t, c) => mover([poli([[0, 0], [-46, -23], [-46, -66], [0, -43]], p(c[0], 4)), poli([[0, 0], [46, -23], [46, -66], [0, -43]], p(c[1], 4)), poli([[0, -43], [-46, -66], [-23, -100], [23, -78]], p(t[0], 4)), poli([[0, -43], [46, -66], [23, -78]], p(c[1], 4)), poli([[-46, -66], [-23, -100], [23, -78], [0, -43]], p(t[0], 4)), poli([[-30, -15], [-30, -38], [-14, -30], [-14, -7]], p('#8A5A2C', 3)), poli([[16, -24], [16, -42], [32, -50], [32, -32]], p('#CFEBFF', 3))], x, y);
const VISTA = {
  primera: ['por los ojos del personaje', () => [camino(480, 320, 130), circ(240, 158, 15, p(SOL, 4)), L('M240 150v16', '#B77A10', 5),
    [-1, 1].map((s) => mover([P('M150 210L66 96Q52 74 34 86L10 102Q-4 114 8 130L70 224Z', p('#5B4BD0')), P('M62 92L26 118L10 96L44 68Z', p('#fff', 4)), P('M44 72L18 92Q-8 92-16 72Q-34 66-28 50L-14 22Q-6 10 4 20Q12 2 22 14Q34 2 40 20Q54 18 52 36Z', p('#F7C79C')), L('M4 22L0 44M22 16L20 40M40 22L36 44', C.tinta, 4)], s < 0 ? 102 : 378, 146, 1, 0).replace('scale', 'scale').replace(/translate\((\S+) (\S+)\)/, (m) => (s < 0 ? `${m} scale(-1 1)` : m)))]],
  tercera: ['por detrás del personaje', () => [camino(480, 320, 130), elip(240, 292, 62, 13, { fill: '#C9A453' }), mover(gota({ atras: true }), 240, 290, 1.5)]],
  lado: ['de lado', () => [rect(0, 0, 480, 320, { fill: '#BFE6FF' }), nube(90, 60, 0.8), nube(350, 46, 0.66), P('M0 250Q90 160 190 250T480 220V320H0Z', p('#BCE8B0', 0)), rect(-5, 250, 250, 80, p('#8A5A2C')), rect(-5, 250, 250, 20, p('#57BF62')), rect(320, 250, 170, 80, p('#8A5A2C')), rect(320, 250, 170, 20, p('#57BF62')), rect(244, 148, 108, 26, p(ROSA), 6), [268, 298, 328].map((x) => circ(x, 122, 11, p(SOL, 4))), mover(gota({ paso: 14 }), 120, 252, 1.05), arbol(430, 252, 0.95)]],
  arriba: ['desde arriba', () => [rect(0, 0, 480, 320, { fill: '#8EDB7C' }), L('M110 60H360Q420 60 420 120T360 190H300Q250 190 250 230T200 264H110Q56 264 56 206V116Q56 60 110 60Z', C.tinta, 82), L('M110 60H360Q420 60 420 120T360 190H300Q250 190 250 230T200 264H110Q56 264 56 206V116Q56 60 110 60Z', '#8C86C4', 72), L('M110 60H360Q420 60 420 120T360 190H300Q250 190 250 230T200 264H110Q56 264 56 206V116Q56 60 110 60Z', '#fff', 5, { strokeDasharray: '16 18' }), coche(230, 46, ROSA, 90, 0.9), coche(310, 74, SOL, 90, 0.9), coche(56, 170, CIELO, 0, 0.9), [[150, 150], [188, 176], [350, 262], [420, 270], [330, 126]].map(([x, y], i) => [circ(x, y, i % 2 ? 22 : 27, p('#3BA55F', 4)), circ(x - 6, y - 7, 9, { fill: '#7FD596' })])]],
  isometrica: ['en diagonal, con rombos', () => {
    const s = 46, at = (a, b) => [240 + (a - b) * s, 46 + (a + b) * s * 0.5]; const Q = [];
    for (let a = 0; a < 5; a++) for (let b = 0; b < 5; b++) { const [x, y] = at(a, b); Q.push(poli([[x, y], [x + s, y + s / 2], [x, y + s], [x - s, y + s / 2]], p(a === 2 || b === 2 ? '#CFC9F2' : (a + b) % 2 ? '#9BE08A' : '#8EDB7C', 3))); }
    const c = [[0, 0, ROSA], [3.6, 0, AGUA], [0, 3.6, SOL], [3.6, 3.6, LILA]].map(([a, b, t]) => { const [x, y] = at(a + 0.6, b + 0.6); return casita(x, y + s * 0.62, [t], ['#FFF3D6', '#F0DDB4']); });
    return [rect(0, 0, 480, 320, { fill: '#DFF1FF' }), Q, c];
  }],
};
const vista = {
  id: 'vista', help: `\`vista:<desde dónde>\`: la misma clase de juego vista por los ojos (\`primera\`), por detrás (\`tercera\`), de \`lado\`, desde \`arriba\` o \`isometrica\`.`, list: () => Object.keys(VISTA), names: (k) => `juego visto ${VISTA[k][0]}`,
  render(k) { if (!Object.hasOwn(VISTA, k)) fallo('vista', k, Object.keys(VISTA).join(', ')); return lamina(496, 336, recorte(8, 8, 480, 320, VISTA[k][1](), { borde: 7 })); },
};
const partidaEnTrozos = {
  id: 'partida', help: '`partida:2` o `partida:4`: una tele con la pantalla dividida, una carrera en cada trozo.', list: () => ['4'], names: () => 'pantalla partida',
  render(q) {
    const k = Number(q); if (k !== 2 && k !== 4) fallo('partida', q, '2 o 4'); const w = 276, h = k === 4 ? 164 : 332, col = [ROSA, AGUA, SOL, LILA];
    const carrera = (i) => { const cx = w / 2 + [-26, 34, 18, -38][i], y0 = 64; return recorte(18 + (i % 2) * w, 18 + Math.floor(i / 2) * h, w, h, [rect(0, 0, w, h, { fill: ['#BFE6FF', '#FFD9C2', '#CFC9F2', '#C9F2E4'][i] }), rect(0, y0, w, h, { fill: ['#8EDB7C', '#F3C98A', '#9AA0D8', '#7FD0A8'][i] }), P(`M${cx - 12} ${y0}h24L${w + 20} ${h}H-20Z`, p('#6C66B5', 4)), L(`M${cx} ${y0 + 6}L${w / 2} ${h}`, '#fff', 6, { strokeDasharray: '12 14' }), [0.1, 0.9].map((a) => arbol(w * a, y0 + 26, 0.55)), mover([P('M-44 0H44V-20Q40-28 28-28L20-48H-20L-28-28Q-40-28-44-20Z', p(col[i], 4)), rect(-16, -43, 32, 13, p('#CFEBFF', 3), 3), rect(-42, -2, 18, 14, p(C.tinta, 2), 3), rect(24, -2, 18, 14, p(C.tinta, 2), 3), circ(-33, -14, 5, { fill: '#F0524B' }), circ(33, -14, 5, { fill: '#F0524B' })], w / 2, h - 16, 0.95)], { borde: 5 }); };
    return lamina(w * 2 + 36, 332 + 76, [L('M200 356L170 396M388 356L418 396', C.tinta, 14), rect(5, 5, w * 2 + 26, 358, p('#3A3559'), 16), Array.from({ length: k }, (_, i) => carrera(i))]);
  },
};

// ---------- Señales de las pantallas ----------
const ritmo = {
  id: 'ritmo', help: '`ritmo:c5,a3,d2,b1`: cuatro carriles A, B, C y D con una nota cada uno; el número (1 a 6) dice lo que ha bajado.', list: () => ['c5,a3,d2,b1'], names: () => 'notas que bajan por cuatro carriles',
  render(q) {
    const v = q.split(',').map((t) => /^([a-d])([1-6])$/.exec(t)); if (v.length !== 4 || v.includes(null)) fallo('ritmo', q, 'cuatro notas como c5'); const w = 104, col = [ROSA, SOL, AGUA, LILA];
    return lamina(446, 470, [rect(5, 5, 436, 460, p(AZUL), 20), [0, 1, 2, 3].map((i) => [rect(19 + i * w, 16, w - 6, 438, { fill: NOCHE }, 10), circ(16 + (i + 0.5) * w, 396, 37, p('none', 7, col[i])), letra('ABCD'[i], 16 + (i + 0.5) * w, 397, 36, { color: col[i] })]), L('M14 396H432', '#fff', 4, { strokeOpacity: 0.35 }),
      v.map(([, c, k]) => { const i = 'abcd'.indexOf(c), x = 16 + (i + 0.5) * w, y = 10 + Number(k) * 54; return [L(`M${x - 14} ${y - 46}v-16M${x + 14} ${y - 46}v-16`, col[i], 6, { strokeOpacity: 0.6 }), circ(x, y, 34, p(col[i])), L(`M${x - 8} ${y + 10}V${y - 14}L${x + 12} ${y - 19}V${y + 5}`, C.tinta, 5), circ(x - 13, y + 11, 6, { fill: C.tinta }), circ(x + 7, y + 6, 6, { fill: C.tinta })]; })]);
  },
};
const CRIA = [
  (c) => [P('M-34 0Q-44-52 0-56T34 0Z', p(c, 4)), P('M-26-44L-34-74L-8-55ZM26-44L34-74L8-55Z', p(c, 4)), ojos(0, -28, 12, 8, 2), L('M-6-10q6 5 12 0', C.tinta, 4)],
  (c) => [L('M-14 0v-10M14 0v-10', C.tinta, 9), elip(0, -34, 36, 27, p(c, 4)), L('M0-60Q2-76 14-78', C.tinta, 5), circ(16, -78, 6, p(SOL, 3)), ojos(0, -38, 12, 8, 2), L('M-8-20h16', C.tinta, 4)],
  (c) => [P('M-40 0Q-36-20-28-22Q-30-60 0-60T28-22Q36-20 40 0Q20-8 0 0T-40 0Z', p(c, 4)), ojos(0, -38, 11, 8, 2), circ(0, -18, 5, { fill: C.tinta })],
  (c) => [P('M-30 0V-34L-38-52L-20-46L-12-64L0-48L12-64L20-46L38-52L30-34V0Z', p(c, 4)), ojos(0, -28, 12, 8, 2), L('M-7-9q7 6 14 0', C.tinta, 4)],
];
const barras = {
  id: 'barras-vida', help: '`barras-vida:70,35,90,15`: cuatro criaturas nuestras con su barra de vida (1 a 100) y su letra.', list: () => ['70,35,90,15'], names: () => 'cuatro criaturas con su barra de vida',
  render(q) {
    const v = q.split(',').map(Number); if (v.length !== 4 || v.some((x) => !(x > 0 && x <= 100))) fallo('barras-vida', q, 'cuatro números del 1 al 100');
    return lamina(640, 330, v.map((k, i) => { const x = 8 + (i % 2) * 316, y = 6 + Math.floor(i / 2) * 162; return [rect(x, y, 308, 154, p(['#FFE9EF', '#E4F9F5', '#FFF5DD', '#EFEAFF'][i], 4), 18), chapa('ABCD'[i], x + 28, y + 30, 20), elip(x + 84, y + 134, 48, 9, { fill: '#1D174722' }), mover(CRIA[i]([ROSA, AGUA, NARANJA, LILA][i]), x + 84, y + 134, 1.15), rect(x + 144, y + 62, 150, 32, p('#fff'), 16), rect(x + 149, y + 67, 140 * (k / 100), 22, { fill: k > 50 ? '#3FB56B' : k > 20 ? '#FFC21F' : '#F0524B' }, 11)]; }));
  },
};
const CORAZON = 'M0 40C-52 4-54-34-28-42C-12-46-2-36 0-26C2-36 12-46 28-42C54-34 52 4 0 40Z';
const corazon = (x, y, k, lleno) => mover([P(CORAZON, p(lleno === 2 ? ROSA : '#4A4592', 6)), lleno === 1 && P('M0 40C-52 4-54-34-28-42C-12-46-2-36 0-26Z', p(ROSA, 6)), lleno > 0 && L('M-30-14q0-12 9-15', '#fff', 7)], x, y, k);
const corazones = {
  id: 'corazones', help: '`corazones:13`: diez corazones en dos filas; cada punto pinta medio (0 a 20).', list: () => ['13'], names: (q) => `corazones con ${q} medios`,
  render(q) { const v = Number(q); if (!(v >= 0 && v <= 20)) fallo('corazones', q, 'de 0 a 20'); return lamina(600, 250, [rect(5, 5, 590, 240, p(AZUL), 20), Array.from({ length: 10 }, (_, i) => corazon(68 + (i % 5) * 116, 68 + Math.floor(i / 5) * 114, 1.02, Math.min(2, Math.max(0, v - i * 2))))]); },
};
/** Los cuatro cuartos de un corazón: arriba a la izquierda, arriba a la derecha, abajo a la izquierda y abajo a la derecha, centrados. */
const CUARTOS = [['M0-2H-42C-50-24-36-46-18-44C-8-43-2-36 0-26Z', 22, 22], ['M0-2H42C50-24 36-46 18-44C8-43 2-36 0-26Z', -22, 22], ['M0-2H-42C-38 14-20 28 0 40Z', 20, -18], ['M0-2H42C38 14 20 28 0 40Z', -20, -18]];
const trozos = {
  id: 'trozos', help: '`trozos:4`: cuartos de corazón sueltos (1 a 16) y, al lado, un corazón partido en cuatro.', list: () => ['4', '11'], names: (q) => `${q} cuartos de corazón`,
  render(q) {
    const v = Number(q); if (!(v >= 1 && v <= 16)) fallo('trozos', q, 'de 1 a 16'); const c = v > 4 ? 4 : 2, T = (x, y, k, i) => { const [d, a, b] = CUARTOS[i]; return mover(mover(P(d, p(ROSA)), a, b), x, y, k); };
    return lamina(v > 4 ? 650 : 450, 330, [rect(5, 45, 190, 220, p(CLARO), 20), mover([P(CORAZON, p(ROSA)), L('M0-28V40M-43-2H43', C.tinta, 5), L('M-32-14q2-14 12-17', '#fff', 6)], 100, 158, 1.75), Array.from({ length: v }, (_, i) => T(272 + (i % c) * 104, (v > 4 ? 64 : 104) + Math.floor(i / c) * 100, 1.45, [0, 3, 2, 1, 3, 0, 2, 1, 1, 2, 0, 3, 0, 1, 2, 3][i]))]);
  },
};
const receta = {
  id: 'receta', help: '`receta:arena`: arena que entra en un horno y un hueco con interrogación.', list: () => ['arena'], names: () => 'arena en el horno',
  render(q) {
    if (q !== 'arena') fallo('receta', q, 'solo hay arena');
    return lamina(680, 250, [P('M10 216Q30 120 86 92Q112 76 134 102Q182 140 190 216Z', p('#F3DDA0')), [[60, 170], [96, 134], [130, 176], [84, 196], [152, 200], [40, 200], [108, 158]].map(([x, y]) => circ(x, y, 4, { fill: '#C9A453' })), raya(206, 150, 248, 150), P('M268 232V86Q268 20 356 20T444 86V232Z', p('#D9774B')), L('M268 110h40M404 110h40M268 156h24M420 156h24M310 62h40M372 46v28', '#9E4A28', 6), P('M300 232V150Q300 108 356 108T412 150V232Z', p('#3A1F2B')), P('M356 222C318 222 314 190 334 168Q338 184 346 182Q342 154 366 132Q366 156 382 168Q402 188 390 208Q380 222 356 222Z', p(SOL, 4)), P('M356 220Q338 214 348 196Q354 188 358 178Q372 196 370 208Q368 218 356 220Z', { fill: '#F0524B' }), raya(462, 150, 504, 150), duda(594, 150, 62)]);
  },
};
const tiro = {
  id: 'tiro', help: '`tiro:torre`: un tirachinas, tres caminos en arco (A corto, B a la diana, C largo) y una torre con una diana.', list: () => ['torre'], names: () => 'tirachinas y tres caminos',
  render(q) {
    if (q !== 'torre') fallo('tiro', q, 'solo hay torre'); const col = [NARANJA, '#17957F', '#5B4BD0'], D = ['M112 234Q236 90 356 330', 'M112 234Q330-20 536 176', 'M112 234Q380-130 694 130'], M = [[250, 210], [330, 104], [440, 52]];
    return lamina(720, 400, recorte(6, 6, 708, 388, [rect(0, 0, 708, 388, { fill: '#DDF1FF' }), nube(90, 60, 0.7), rect(0, 326, 708, 70, { fill: '#8EDB7C' }), L('M0 326H708', C.tinta, 5), P('M556 326V120H636V326Z', p('#E8B878')), L('M556 188h80M556 258h80M556 120L636 188M636 188L556 258M556 258l80 68', '#B47B3F', 5), circ(556, 172, 30, p('#fff')), circ(556, 172, 18, p('#F0524B', 4)), circ(556, 172, 6, { fill: '#fff' }),
      D.map((d, i) => L(d, col[i], 8, { strokeDasharray: '1 17' })), M.map(([x, y], i) => chapa('ABC'[i], x, y, 24, col[i])), L('M100 326V268M100 276L72 226M100 276L130 226', C.tinta, 26), L('M100 326V268M100 276L72 226M100 276L130 226', '#B47B3F', 15), L('M72 230L54 246M130 228L66 254', C.tinta, 6), circ(58, 250, 21, p(ROSA)), L('M46 244q3-9 12-9', '#fff', 5)]));
  },
};
const fondo = {
  id: 'capas-fondo', help: 'Un paisaje en cuatro capas con letra: nubes (A), montañas (B), árboles (C) y una valla muy cerca (D).', list: () => [''], names: () => 'paisaje por capas',
  render: () => lamina(660, 410, recorte(6, 6, 648, 398, [rect(0, 0, 648, 398, { fill: '#C9EBFF' }), nube(150, 62, 1), nube(420, 46, 0.8), nube(590, 84, 0.7), P('M-10 230L110 106L196 196L300 86L430 226L520 140L660 236V300H-10Z', p('#A9A3D8')), L('M84 134l26 12l22-14M268 120l32 14l28-16', '#fff', 8), rect(-10, 226, 680, 190, p('#8EDB7C')), [60, 170, 290, 420, 540, 620].map((x, i) => arbol(x, 282, i % 2 ? 0.9 : 1.1)), mover(gota({ paso: 16 }), 330, 322, 0.9), L('M-10 350H670M-10 382H670', C.tinta, 24), L('M-10 350H670M-10 382H670', '#D9774B', 14), [20, 130, 240, 350, 460, 570].map((x) => P(`M${x} 410V330L${x + 20} 314L${x + 40} 330V410Z`, p('#F0A16D'))),
    [[34, 54], [34, 190], [34, 252], [610, 340]].map(([x, y], i) => chapa('ABCD'[i], x, y, 22, C.senal))])),
};

// ---------- Tres dimensiones ----------
/** Una bola de triángulos vista de frente: `f` franjas de norte a sur y `c` gajos en la vuelta entera. */
function bola(x, y, r, f, c, w) {
  const gira = 0.5, pt = (i, j) => { const a = Math.PI * i / f, b = 2 * Math.PI * (j + (i % 2) / 2) / c, X = Math.sin(a) * Math.cos(b), Y = -Math.cos(a), Z = Math.sin(a) * Math.sin(b); return [X, Y * Math.cos(gira) + Z * Math.sin(gira), -Y * Math.sin(gira) + Z * Math.cos(gira)]; };
  const out = [], tri = (...v) => {
    const [a, b, d] = v, u = [0, 1, 2].map((k) => b[k] - a[k]), q = [0, 1, 2].map((k) => d[k] - a[k]), m = [u[1] * q[2] - u[2] * q[1], u[2] * q[0] - u[0] * q[2], u[0] * q[1] - u[1] * q[0]], l = Math.hypot(...m);
    if (l < 1e-6) return;
    const s = m[0] * a[0] + m[1] * a[1] + m[2] * a[2] < 0 ? -1 : 1, N = m.map((k) => s * k / l); if (N[2] < 0.001) return;
    const luz = Math.max(0, Math.min(1, 0.5 + 0.5 * (-0.45 * N[0] - 0.6 * N[1] + 0.66 * N[2]))), mez = ['#1F7F74', '#25A594', AGUA, '#7FE5D5', '#C9F7EE'][Math.min(4, Math.floor(luz * 5))];
    out.push(poli(v.map((k) => [x + k[0] * r, y + k[1] * r]), p(mez, w)));
  };
  for (let i = 0; i < f; i++) for (let j = 0; j < c; j++) { const o = i % 2; tri(pt(i, j), pt(i, j + 1), pt(i + 1, j + o)); tri(pt(i + 1, j + o), pt(i + 1, j + o - 1), pt(i, j)); }
  return out;
}
const bolas = {
  id: 'bolas-triangulos', help: 'Dos bolas en 3D: la A, con pocos triángulos; la B, con muchos.', list: () => [''], names: () => 'dos bolas hechas con triángulos',
  render: () => lamina(700, 370, [elip(170, 344, 112, 14, { fill: '#DCD7F7' }), elip(530, 344, 112, 14, { fill: '#DCD7F7' }), bola(170, 190, 150, 4, 6, 6), bola(530, 190, 150, 10, 16, 3), chapa('A', 30, 34, 24), chapa('B', 390, 34, 24)]),
};
const piramide = {
  id: 'piramide', help: '`piramide:7`: una pirámide de cubos vista de frente, con 1, 2, 3… en cada fila (3 a 7).', list: () => ['7'], names: (q) => `pirámide de cubos de ${q} filas`,
  render(q) {
    const k = Number(q); if (!(k >= 3 && k <= 7)) fallo('piramide', q, 'de 3 a 7'); const a = 33, h = 50, W = k * a * 2 + 24, out = [];
    for (let f = 0; f < k; f++) for (let j = 0; j <= f; j++) { const x = W / 2 + (2 * j - f) * a, y = 14 + f * h; out.push(poli([[x, y], [x + a, y + 17], [x, y + 34], [x - a, y + 17]], p((f + j) % 2 ? SOL : '#FFE29A', 4)), poli([[x - a, y + 17], [x, y + 34], [x, y + 67], [x - a, y + 50]], p(AGUA, 4)), poli([[x + a, y + 17], [x, y + 34], [x, y + 67], [x + a, y + 50]], p('#1F8F7E', 4))); }
    return lamina(W, 14 + k * h + 26, out);
  },
};
const fachada = {
  id: 'fachada', help: 'Un rascacielos de noche con piezas de colores hechas de cuadros en la fachada.', list: () => [''], names: () => 'rascacielos con cuadros de colores',
  render() {
    const s = 25, x0 = 226, y0 = 60, F = ['00000000', '00330000', '00033000', '00000000', '00000000', '20000000', '20000011', '22000011', '55500444', '05066644', '11550777', '11556677'];
    return lamina(640, 440, recorte(6, 6, 628, 428, [rect(0, 0, 628, 428, { fill: '#1B1740' }), [[60, 50], [120, 110], [540, 60], [580, 140], [490, 36], [30, 160]].map(([x, y]) => circ(x, y, 3, { fill: '#fff' })), circ(90, 78, 26, { fill: '#FFF0A8' }), [[10, 250, 90], [110, 200, 80], [470, 230, 76], [550, 180, 84]].map(([x, y, w]) => [rect(x, y, w, 260, p('#3D3886', 4)), Array.from({ length: 12 }, (_, i) => rect(x + 12 + (i % 3) * (w / 3.4), y + 18 + Math.floor(i / 3) * 34, 12, 16, { fill: i % 4 ? '#FFD97A' : '#5B55A8' }))]),
      P('M206 430V60L242 20H404L446 62V430Z', p('#4A4592', 6)), L('M242 20L246 60M404 20L402 60', '#8C86C4', 4), F.map((f, i) => [...f].map((c, j) => rect(x0 + j * s, y0 + i * s * 1.06, s - 3, s - 2, { fill: c === '0' ? '#2A2558' : FICHA[c] }, 3))), rect(-5, 404, 640, 40, p('#2A2558', 4)), [70, 150, 500, 570].map((x, i) => [circ(x, 388, 10, p('#F7C79C', 3)), P(`M${x - 13} 418q0-20 13-20t13 20Z`, p([ROSA, SOL, AGUA, LILA][i], 3))])]));
  },
};

// ---------- Animales de verdad ----------
const ANIMAL = {
  ajolote: ['ajolote', 560, 320, () => [P('M330 210Q440 150 540 196Q548 210 530 214Q470 222 420 262Q380 282 330 266Z', p('#FFB3CC')), L('M400 202Q460 176 528 202', '#E8799F', 6), [[196, 262], [330, 262]].map(([x, y]) => [P(`M${x - 16} ${y - 20}Q${x - 24} ${y + 20} ${x - 40} ${y + 34}L${x - 22} ${y + 32}L${x - 16} ${y + 46}L${x - 4} ${y + 34}L${x + 10} ${y + 42}Q${x + 20} ${y + 10} ${x + 20} ${y - 20}Z`, p('#FFB3CC'))]), P('M120 176Q220 130 340 178Q392 210 350 262Q260 300 150 270Q100 230 120 176Z', p('#FFC4D8')),
    [-1, 1].map((s) => [[-46, -88, -40], [-62, -52, -6], [-58, -12, 26]].map(([a, b, r]) => { const x0 = 132 + s * 84, y0 = 150 + r * 0.9, x1 = 132 + s * (84 - a), y1 = 150 + b + 10; return [L(`M${x0} ${y0}Q${(x0 + x1) / 2} ${y0 - 14} ${x1} ${y1}`, C.tinta, 22), L(`M${x0} ${y0}Q${(x0 + x1) / 2} ${y0 - 14} ${x1} ${y1}`, '#E0436F', 12), L([0.35, 0.6, 0.85].map((t) => { const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; return `M${n(x)} ${n(y)}l${s * 3} -19M${n(x)} ${n(y)}l${s * 8} 15`; }).join(''), '#E0436F', 6)]; })),
    P('M36 168Q34 96 132 94T228 168Q228 232 132 234T36 168Z', p('#FFC4D8')), circ(78, 158, 8, { fill: C.tinta }), circ(186, 158, 8, { fill: C.tinta }), circ(75, 155, 2.6, { fill: '#fff' }), circ(183, 155, 2.6, { fill: '#fff' }), L('M88 192Q132 220 176 192', C.tinta, 6), elip(62, 186, 12, 7, { fill: '#FF9DBD' }), elip(202, 186, 12, 7, { fill: '#FF9DBD' })]],
  equidna: ['equidna', 600, 320, () => { const pts = []; for (let i = 0; i <= 15; i++) { const a = Math.PI * (0.98 - (i / 15) * 1.02), x = 340 + Math.cos(a) * 178, y = 226 - Math.sin(a) * 150, ux = Math.cos(a) * 0.9 + 0.35, uy = -Math.sin(a) * 0.95; pts.push([x, y, ux, uy]); }
    const pua = (x, y, u, v, l, c) => poli([[x - v * 11, y + u * 11], [x + u * l, y + v * l], [x + v * 11, y - u * 11]], p(c, 4));
    return [pts.map(([x, y, u, v]) => pua(x, y, u, v, 46, '#F3DDA0')), P('M152 246Q150 82 330 72Q520 80 520 244Q500 286 340 284Q190 286 152 246Z', p('#7B4E34')), [[0.8, 9, 24], [0.56, 7, 10], [0.3, 5, 0]].flatMap(([k, c, d]) => Array.from({ length: c }, (_, i) => { const a = Math.PI * (0.9 - (i / (c - 1)) * 0.82); return pua(346 + Math.cos(a) * 178 * k, 236 - Math.sin(a) * 150 * k + d * 0.4, Math.cos(a) * 0.55 + 0.62, -Math.sin(a) * 0.62 + 0.05, 40, c === 7 ? '#E9C87E' : '#F3DDA0'); })),
      [[232, 270], [438, 270]].map(([x, y]) => [P(`M${x - 34} ${y - 22}Q${x - 46} ${y + 30} ${x - 50} ${y + 36}H${x + 24}Q${x + 34} ${y} ${x + 32} ${y - 22}Z`, p('#5F3A26')), L(`M${x - 42} ${y + 32}v12M${x - 24} ${y + 34}v12M${x - 6} ${y + 34}v12`, C.tinta, 6)]), P('M212 160Q154 150 124 196Q86 226 18 232Q6 238 18 246Q92 254 140 250Q190 262 220 234Z', p('#9A6A4A')), circ(146, 200, 8, { fill: C.tinta }), circ(143, 197, 2.6, { fill: '#fff' }), circ(22, 236, 3.4, { fill: C.tinta }), L('M20 244Q2 262-2 276', '#F0708F', 5)].concat(L('M30 250h40', '#7B4E34', 4)); }],
  tapir: ['tapir', 560, 340, () => [[[196, '#3A3559'], [262, '#2C2848'], [408, '#3A3559'], [468, '#2C2848']].map(([x, c]) => [rect(x - 22, 214, 44, 100, p(c), 12), L(`M${x - 10} 312v-10M${x + 6} 312v-10`, '#8C86C4', 4)]), P('M150 130Q190 84 320 84T520 148Q536 200 512 244Q400 276 250 262Q160 250 150 200Z', p('#3A3559')), P('M268 87Q320 80 380 88Q470 104 486 122Q512 190 470 254Q400 270 300 264Q250 180 268 87Z', p('#F4F2FF')), L('M514 138q18 10 14 30', C.tinta, 12), P('M226 92Q170 62 124 92Q82 106 62 150Q34 164 32 204Q34 222 50 214Q58 196 78 198Q134 214 176 200Q232 180 226 92Z', p('#3A3559')), P('M176 80Q170 42 196 46Q214 54 206 90Z', p('#3A3559')), P('M184 74Q182 56 194 58Q202 64 198 80Z', { fill: '#fff' }), P('M138 82Q130 50 150 48Q166 54 164 82Z', p('#3A3559')), circ(128, 128, 9, { fill: '#fff' }), circ(126, 129, 5, { fill: C.tinta }), L('M78 198Q92 178 120 180', '#8C86C4', 5), circ(42, 196, 3.5, { fill: '#8C86C4' }), L('M58 156q-8 10-9 22M72 150q-6 12-6 26', '#6C66B5', 4)]],
};
const animal = {
  id: 'bicho-juego', help: `Animales de verdad que han inspirado a personajes: ${Object.keys(ANIMAL).join(', ')}.`, list: () => Object.keys(ANIMAL), names: (k) => ANIMAL[k][0],
  render(k) { if (!Object.hasOwn(ANIMAL, k)) fallo('bicho-juego', k, Object.keys(ANIMAL).join(', ')); const [, w, h, d] = ANIMAL[k]; return lamina(w + 24, h, mover(d(), 24, 0)); },
};
export const familias = [vista, partidaEnTrozos, ritmo, barras, corazones, trozos, receta, tiro, fondo, bolas, piramide, fachada, animal];
