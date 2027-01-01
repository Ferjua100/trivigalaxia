// Planeta Hechizo: trucos (vasos, naipes, monedas, cuerdas), juguetes ópticos, sombras de manos y objetos sueltos. La cuenta de cada truco está en _magia.mjs.
import { C, L, MADERA, METAL, VIDRIO, cable, chapa, circ, elip, letra, linea, mesa, mover, p, polar, rect, P } from './_laboratorio.mjs';
import { lamina, usa } from './_fino.mjs';
import { fallo, n } from './_trazo.mjs';
import { ABC, CUERDAS, PALOS, abracadabra, cordon, cruces, naipes, vasos } from './_magia.mjs';

const ROJO = '#E0263C', AZUL = '#1F63E8', NEGRO = '#1B1A2B', NOCHE = '#3B2F86';
const estrella = (x, y, r, fill, w = 0) => P(`M${Array.from({ length: 10 }, (_, i) => polar(x, y, i % 2 ? r * 0.46 : r, i * 36).map(n).join(' ')).join('L')}Z`, p(fill, w));
const falla = (id, q, hay) => fallo(id, q, `hay ${hay.join(', ')}`);
const hecho = (id, help, list, names, dibuja, extra = {}) => ({ id, help, list: () => list, names, render(q) { const [w, h, cuerpo] = dibuja(q); return lamina(w, h, [cuerpo].flat(9).filter((x) => x !== false)); }, ...extra });

// ---------- Vasos y bola ----------
const vaso = (x, y, giro = 0) => mover([P('M-35 42L-25-36Q-24-46-14-46H14Q24-46 25-36L35 42Q0 54-35 42Z', p(C.azul)), P('M-35 42Q0 54 35 42L33 26Q0 38-33 26Z', p(C.azulOsc, 4)), L('M-14-34L-20 14', '#A9C8FF', 7)], x, y, 1, giro);
const bolita = (x, y) => [circ(x, y, 15, p(C.rojo)), circ(x - 5, y - 5, 4, { fill: '#fff' })];
const sitio = (t, x, y) => [circ(x, y, 19, p('#fff', 4)), letra(t, x, y, 29)];
function cubiletes(q) {
  const v = vasos(q), x = (s) => 130 + (s - 1) * 150, W = 130 + (v.N - 1) * 150 + 70, R = v.cambios.length > 2 ? 50 : 62, fila = (y, bola) => [mesa(56, y + 44, W - 68, 12), Array.from({ length: v.N }, (_, i) => { const s = i + 1, aqui = bola === s; return [aqui && bolita(x(s) + 32, y + 28), aqui ? vaso(x(s) - 14, y - 10, -17) : vaso(x(s), y)]; })];
  const y0 = 66, y1 = y0 + 78, fin = y1 + 30 + v.cambios.length * R;
  return [W, v.tapado ? fin + 118 : fin + 4, [fila(y0, v.tapado ? 0 : v.sale), v.tapado && letra('?', 28, y0, 48, { color: C.senal, peso: 16 }), Array.from({ length: v.N }, (_, i) => sitio(i + 1, x(i + 1), y1 + 2)),
    v.cambios.map(([a, b], i) => { const y = y1 + 26 + (i + 0.5) * R, [A, B] = [Math.min(a, b), Math.max(a, b)].map(x), dobla = R * 0.42;
      return [i % 2 === 0 && rect(4, y - R / 2, W - 8, R, { fill: '#EEF0FF' }, 12), letra(`${i + 1}.º`, 36, y, 33), Array.from({ length: v.N }, (_, k) => circ(x(k + 1), y + 12, 6, { fill: [a, b].includes(k + 1) ? C.senal : '#A9AFCF' })),
        L(`M${A} ${y + 4}C${A + 8} ${y - dobla} ${B - 8} ${y - dobla} ${B} ${y + 4}`, C.senal, 7), [[A, 1], [B, -1]].map(([px, s]) => P(`M${px - 12 + s * 1} ${y - 7}L${px} ${y + 11}L${px + 12 + s * 1} ${y - 7}Z`, p(C.senal, 3, C.senal)))]; }),
    v.tapado && [fila(fin + 62, v.acaba)]]];
}

// ---------- Naipes ----------
const PALO = { // centrados, de unos 100 de alto
  corazon: () => P('M0 46C-62 6-50-42-22-42C-8-42 0-32 0-24C0-32 8-42 22-42C50-42 62 6 0 46Z', { fill: ROJO }), rombo: () => P('M0-50L36 0L0 50L-36 0Z', { fill: ROJO }),
  trebol: () => [circ(0, -24, 21, { fill: NEGRO }), circ(-24, 8, 21, { fill: NEGRO }), circ(24, 8, 21, { fill: NEGRO }), P('M-7-10H7Q6 28 20 46H-20Q-6 28-7-10Z', { fill: NEGRO })],
  pica: () => [P('M0-48C14-24 46-8 46 14C46 34 18 38 4 20H-4C-18 38-46 34-46 14C-46-8-14-24 0-48Z', { fill: NEGRO }), P('M-5 8H5Q6 32 20 47H-20Q-6 32-5 8Z', { fill: NEGRO })],
};
/** Una carta de 150 × 210 con su esquina en (0, 0): número arriba y un solo palo grande. */
const carta = ({ palo, n: v, dorso }) => (dorso
  ? [rect(0, 0, 150, 210, p('#fff'), 16), rect(12, 12, 126, 186, p(NOCHE, 4), 9), [[75, 105, 34], [40, 44, 12], [110, 44, 12], [40, 166, 12], [110, 166, 12]].map(([x, y, r]) => estrella(x, y, r, r > 20 ? C.amarillo : '#B9A6FF'))]
  : [rect(0, 0, 150, 210, p('#fff'), 16), letra(v, 34, 42, 58, { color: PALO[palo] && /corazon|rombo/.test(palo) ? ROJO : NEGRO, peso: 17 }), mover(PALO[palo](), 84, 128, 1.14)]);
const nombreCarta = (c) => (c.dorso ? 'carta boca abajo' : `${c.n === 1 ? 'as' : c.n} de ${PALOS[c.palo]}`);
const unaCarta = (q) => { const c = naipes(String(q).replace(':', '-')).flat(); if (c.length !== 1 || c[0].dorso) fallo('naipe', q, 'una carta: `naipe:trebol:9`'); return c[0]; };
function variosNaipes(q) {
  const ms = naipes(q), u = 166, hueco = 62; let x = 8; const letras = ms.flat().some((c) => c.letra);
  const nodos = ms.map((m, i) => { const x0 = x, cs = m.map((c) => { const nodo = [mover(carta(c), x, 12), c.letra && chapa(c.letra, x + 75, 252, 21)]; x += u; return nodo; }); if (i < ms.length - 1) x += hueco; return [ms.length > 1 && rect(x0 - 4, 232, m.length * u - 8, 13, p(MADERA), 5), cs]; });
  return [x, letras ? 280 : ms.length > 1 ? 252 : 234, nodos];
}

// ---------- Monedas ----------
const moneda = (r = 36, t, k = 'star') => [circ(0, 0, r, p(C.amarillo)), circ(0, 0, r * 0.76, p('#FFE48A', 3, C.dorado)), t !== undefined ? letra(t, 0, 0, r * 1.05, { peso: 15 }) : k === 'star' && estrella(0, 1, r * 0.46, C.dorado)];
const CARA = () => [circ(0, 0, 40, p(C.amarillo)), circ(-13, -9, 5, { fill: C.tinta }), circ(13, -9, 5, { fill: C.tinta }), L('M-18 9Q0 27 18 9', C.tinta, 6)];
const CRUZ = () => [circ(0, 0, 40, p('#D5DAEC')), L('M0-22V22M-22 0H22', C.tinta, 11)];
function monedas(q) {
  if (q.startsWith('caras:')) {
    const cs = q.slice(6).split('+'); if (cs.length < 2 || cs.length > 6 || cs.some((c) => !/^[cx]$/.test(c))) fallo('monedas', q, 'de 2 a 6 monedas con c (cara) o x (cruz): `monedas:caras:c+x+x`');
    return [cs.length * 100 + 8, 150, cs.map((c, i) => [mover(c === 'c' ? CARA() : CRUZ(), 54 + i * 100, 52), letra(c === 'c' ? 'cara' : 'cruz', 54 + i * 100, 124, 34)])];
  }
  const filas = { 'triangulo-6': 3, 'triangulo-10': 4 }[q]; if (!filas) falla('monedas', q, ['triangulo-6', 'triangulo-10', 'caras:…']);
  const r = filas === 3 ? 42 : 35, d = r * 2 + 6; let k = 0;
  return [filas * d + 12, filas * d * 0.88 + d * 0.12 + 14, Array.from({ length: filas }, (_, f) => Array.from({ length: f + 1 }, (_, i) => mover(moneda(r, filas === 3 ? ++k : undefined), (filas * d + 12) / 2 + (i - f / 2) * d, r + 8 + f * d * 0.88)))];
}
function vasosMonedas(q) {
  const ks = q.split('/').map(Number); if (ks.length !== 3 || ks.some((k) => !(k >= 0 && k <= 6))) fallo('vasos-monedas', q, 'tres vasos con 0 a 6 monedas: `vasos-monedas:5/3/1`');
  return [480, 316, [mesa(8, 246, 464), ks.map((k, i) => { const x = 86 + i * 154; return [P(`M${x - 60} 26H${x + 60}L${x + 46} 246H${x - 46}Z`, p(VIDRIO)), Array.from({ length: k }, (_, j) => { const y = 226 - j * 31; return [rect(x - 39, y - 12, 78, 25, p(C.amarillo, 4), 9), L(`M${x - 24} ${y - 5}v11M${x - 8} ${y - 5}v11M${x + 8} ${y - 5}v11M${x + 24} ${y - 5}v11`, C.dorado, 4)]; }), L(`M${x - 46} 48L${x - 41} 120`, '#fff', 7), chapa(ABC[i], x, 288, 22)]; })]];
}

// ---------- Letras y números ----------
function triangulo(q) {
  const fs = abracadabra(q), u = fs.length > 8 ? 33 : 45, W = 11 * u + 14;
  return [W, fs.length * u * 0.94 + 14, fs.map((f, i) => { const y = 8 + u * 0.47 + i * u * 0.94, w = f.t.length * u; return f.hueco ? rect((W - w) / 2, y - u * 0.4, w, u * 0.8, { ...p('#FFE4EE', 4, C.senal), strokeDasharray: '9 9' }, 9) : [...f.t].map((c, k) => usa(`l${c}${u}`, () => letra(c, 0, 0, u * 0.92, { peso: 16, color: '#4A35A8' }), W / 2 + (k - (f.t.length - 1) / 2) * u, y)); })];
}
function tarjetas(q) {
  const ts = q.split('/').map((t) => t.split('+')); if (ts.length !== 3 || ts.some((t) => t.length !== 4 || t.some((x) => !/^\d{1,2}$/.test(x)))) fallo('tarjetas', q, 'tres tarjetas con cuatro números: `tarjetas:1+3+5+7/2+3+6+7/4+5+6+7`');
  return [500, 214, ts.map((t, i) => { const x = 86 + i * 164; return [rect(x - 74, 8, 148, 148, p(['#FFF0C2', '#DDF3D0', '#E2DBFF'][i]), 16), t.map((v, k) => letra(v, x - 34 + (k % 2) * 68, 48 + Math.floor(k / 2) * 68, 56, { peso: 15 })), chapa(ABC[i], x, 186, 21)]; })];
}

// ---------- Mesa del mago ----------
const COSAS = {
  vela: ['vela', () => [rect(-15, -18, 30, 64, p('#FFF6E2')), L('M-15-4q7 12 14 2', '#D9CDB4', 5), L('M0-18V-28', C.tinta, 5), P('M0-54C10-42 14-36 10-28C6-22-6-22-10-28C-14-36-10-42 0-54Z', p('#FFB12E', 4)), rect(-30, 44, 60, 10, p(C.dorado, 4), 4)]],
  llave: ['llave', () => mover([circ(0, -28, 22, p(C.dorado)), circ(0, -28, 8, p('#fff', 4)), P('M-7-7H7V26H24V36H7V44H22V54H-7Z', p(C.dorado))], 0, 0)],
  dado: ['dado', () => [rect(-36, -18, 72, 72, p('#fff'), 13), [[-18, 0], [18, 0], [0, 18], [-18, 36], [18, 36]].map(([x, y]) => circ(x, y, 7, { fill: ROJO }))]],
  pluma: ['pluma', () => [P('M-14 40C-40 8-22-40 24-54C38-20 26 22-14 40Z', p('#63C2F2')), L('M-26 54Q-4 6 18-38', C.tinta, 5), L('M-16 22L-26 6M-4 0L-18-14M8-20L-2-34M-8 14L12 8M4-6L24-14', '#2A78AE', 4)]],
  anillo: ['anillo', () => [circ(0, 24, 27, p('none', 19)), circ(0, 24, 27, p('none', 9, C.dorado)), P('M-16-20H16L24-8L0 10L-24-8Z', p(C.celeste, 4))]], bola: ['bola roja', () => [circ(0, 18, 36, p(C.rojo)), L('M-20 6q6-14 18-16', '#FF9A92', 6)]],
};
function mesaMagica(q) {
  const ms = q.split(':').map((m) => m.split('+')); if (ms.length > 2 || ms.flat().some((c) => !COSAS[c]) || ms.some((m) => m.length < 2 || m.length > 5)) fallo('mesa-magica', q, `una o dos mesas con 2 a 5 cosas: ${Object.keys(COSAS).join(', ')}`);
  const u = 104, k = Math.max(...ms.map((m) => m.length)), dos = ms.length > 1, X = dos ? 128 : 8, W = X + k * u + 8;
  return [W, ms.length * 152 + 10, ms.map((m, i) => { const y = 66 + i * 152; return [dos && letra(['antes', 'después'][i], 60, y + 22, 31, { max: 112 }), mesa(X, y + 54, k * u, 13), L(`M${X + 22} ${y + 69}v12M${X + k * u - 22} ${y + 69}v12`, C.tinta, 9), m.map((c, j) => mover(COSAS[c][1](), X + (j + (k - m.length) / 2 + 0.5) * u, y))]; })];
}

// ---------- Cuerdas ----------
/** El cordón entero y, encima, un trocito por cada cruce en el que esa pasada va por arriba. */
function cuerda(q) {
  if (!CUERDAS[q]) falla('cuerda', q, Object.keys(CUERDAS));
  const pts = cordon(q), xs = cruces(pts), d = (a) => a.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)} ${n(y)}`).join(''), W = 17, tinta = (a) => L(d(a), C.tinta, W + 9, { strokeLinecap: 'butt' }), color = (a) => L(d(a), '#F2A33C', W, { strokeLinecap: 'butt' });
  const pasos = xs.flatMap(([i, j], c) => [{ i, c }, { i: j, c }]).sort((a, b) => a.i - b.i), arriba = pasos.filter((_, k) => k % 2 === 0); // una por encima, otra por debajo
  const trozo = (i) => { let a = Math.floor(i), b = a + 1, la = 0, lb = 0; while (a > 0 && la < 17) { la += Math.hypot(pts[a][0] - pts[a - 1][0], pts[a][1] - pts[a - 1][1]); a--; } while (b < pts.length - 1 && lb < 17) { lb += Math.hypot(pts[b][0] - pts[b + 1][0], pts[b][1] - pts[b + 1][1]); b++; } return pts.slice(a, b + 1); };
  const cabo = (P0, P1) => { const a = (Math.atan2(P0[0] - P1[0], P1[1] - P0[1]) * 180) / Math.PI; return mover(rect(-W / 2 - 4, -12, W + 8, 20, p(C.rojo, 4), 5), ...P0, 1, a); };
  return [240, 240, [tinta(pts), color(pts), arriba.map(({ i }) => { const t = trozo(i); return [tinta(t), L(d(trozo(i)), '#F2A33C', W, { strokeLinecap: 'round' })]; }), cabo(pts[0], pts[1]), cabo(pts.at(-1), pts.at(-2))]];
}

// ---------- Dibujos que se mueven ----------
function folio(q) {
  if (q === 'librito') {
    const palo = (x, y, k, a) => mover([circ(0, -42, 14, p('#fff', 6)), L(`M0-28V8M0-16L${-24 + a}${-6 - a}M0-16L${24 - a} ${-30 + a * 2}M0 8L${-20 + a} 40M0 8L${22 - a} 38`, C.tinta, 6)], x, y, k);
    return [420, 290, [[5, 4, 3, 2, 1].map((i) => mover(P('M0 0H214V160H0Z', p(i % 2 ? '#fff' : '#E9ECFA', 4)), 66 + i * 5, 34 + i * 9, 1, -i * 0.6)), mover([P('M0 0H214Q206 82 214 160H0Z', p('#fff')), rect(0, 0, 40, 160, p(C.rojo)), L('M12 40H28M12 120H28', '#FFD0CC', 6), palo(128, 86, 1.25, 6), L('M64 144H192', C.gris, 5)], 62, 28),
      L('M296 70L330 52M300 112H338M296 154L330 172', C.gris, 7), P('M420 208C376 196 338 190 306 168C292 158 276 162 272 174C268 188 282 202 300 212C320 224 332 240 340 262L346 290H420Z', p(C.piel)), P('M273 172Q276 160 290 162Q302 168 306 178Q292 190 278 186Z', p('#FFE3D0', 4)), L('M352 236Q376 246 420 246', C.pielOsc, 5)]];
  }
  const k = Number(/^pelota:([1-4])$/.exec(q)?.[1]); if (!k) falla('folio', q, ['pelota:1 a pelota:4', 'librito']);
  const y = [48, 94, 140, 176][k - 1];
  return [240, 240, [P('M22 22H226V230H22Z', p('#D9DEF2', 4)), P('M14 12H216V222H14Z', p('#fff')), rect(16.5, 200, 197, 20, { fill: '#9ADB8E' }), linea(14, 200, 216, 200, 5), k === 4 ? elip(114, y + 2, 25, 21, p(C.rojo)) : circ(114, y, 23, p(C.rojo)), circ(106, y - 8, 5, { fill: '#fff' }), k > 1 && k < 4 && L(`M100 ${y - 34}v-14M114 ${y - 36}v-18M128 ${y - 34}v-14`, C.gris, 5)]];
}
function optico(q) {
  if (q === 'taumatropo') return [480, 290, [cable('M10 128Q40 146 70 128T130 136', '#E9C48F', 6, 4), cable('M470 128Q440 146 410 128T350 136', '#E9C48F', 6, 4), circ(240, 136, 122, p('#FFF6E2')), circ(130, 136, 7, p('#fff', 4)), circ(350, 136, 7, p('#fff', 4)),
    P('M178 196V116Q178 56 240 56T302 116V196Z', p('#EAF4FF', 6)), L('M199 74V196M220 60V196M240 56V196M260 60V196M281 74V196M178 126H302', C.dorado, 6), rect(168, 192, 144, 18, p(C.dorado), 6), circ(240, 44, 12, p('none', 6)),
    L('M40 206q-22 28 6 44M440 206q22 28-6 44', C.senal, 7), P('M38 254L62 256L50 236Z', p(C.senal, 3, C.senal)), P('M442 254L418 256L430 236Z', p(C.senal, 3, C.senal))]];
  if (q !== 'zootropo') falla('optico', q, ['taumatropo', 'zootropo']);
  // la tira va por dentro: se ve en la pared del fondo, y los muñequitos dan un salto
  const en = (a, ry, cy) => [220 + 176 * Math.sin(a), cy - ry * Math.cos(a)], mu = (a, h) => { const [x, y] = en(a, 66, 100), k = 0.55 + 0.45 * Math.cos(a); return mover([circ(0, -17, 7, { fill: C.tinta }), L(`M0-10V5M0-5L-10${h > 5 ? -14 : 3}M0-5L10${h > 5 ? -14 : 3}M0 5L-8 17M0 5L8 17`, C.tinta, 4.5)], x, y + 38 - h, k * 0.92); };
  return [440, 340, [rect(206, 262, 28, 44, p(C.marron)), elip(220, 312, 96, 20, p(C.marron)), elip(220, 100, 180, 70, p('#241B5E')), P('M44 104A176 66 0 0 1 396 104V150A176 66 0 0 0 44 150Z', { fill: '#FFF6E2' }), [-1.02, -0.68, -0.34, 0, 0.34, 0.68, 1.02].map((a, i) => mu(a, [0, 6, 11, 13, 11, 6, 0][i])),
    P('M40 100A180 70 0 0 0 400 100V206A180 70 0 0 1 40 206Z', p(NOCHE)), Array.from({ length: 9 }, (_, i) => { const a = (-72 + i * 18) * (Math.PI / 180), x = 220 + 180 * Math.sin(a), y = 100 + 70 * Math.cos(a), w = Math.max(5, 14 * Math.cos(a)); return rect(x - w / 2, y + 14, w, 52, { fill: '#FFF6E2' }, 3); }), P('M40 188A180 70 0 0 0 400 188V206A180 70 0 0 1 40 206Z', p(C.dorado, 4)),
    L('M330 268Q388 252 412 226', C.senal, 8), P('M402 220L428 206L424 236Z', p(C.senal, 3, C.senal))]];
}

// ---------- Sombras de manos ----------
const LUZ = '#FFF0B8', dedo = (d, w = 25) => L(d, '#17132E', w), palma = (d) => P(d, { fill: '#17132E' });
const MANOS = {
  pajaro: ['Con dos alas abiertas', () => [[1, -1].map((s) => `<g transform="translate(120 0) scale(${s} 1)">${[palma('M-8 122Q18 100 50 106Q62 124 44 148Q20 164-8 156Z'), dedo('M40 118Q62 82 70 34', 18), dedo('M44 122Q78 92 94 52', 18), dedo('M46 130Q84 108 107 78', 18), dedo('M44 140Q82 128 108 108', 17), P('M4 142L34 148L48 240H8Z', { fill: '#17132E' })].join('')}</g>`), dedo('M126 130Q134 104 124 84', 23), dedo('M112 130Q104 106 114 86', 21), circ(117, 76, 16, { fill: '#17132E' }), P('M106 68L80 80L108 86Z', { fill: '#17132E' }), circ(113, 73, 4.5, { fill: LUZ }), L('M120 100V128', LUZ, 4)]],
  conejo: ['Con dos orejas largas', () => [dedo('M112 92Q92 58 98 20', 29), dedo('M142 92Q156 60 186 34', 29), palma('M68 116Q74 76 122 74Q172 76 176 118Q176 140 164 150L196 240H112L116 164Q70 160 68 116Z'), circ(74, 124, 15, { fill: '#17132E' }), dedo('M124 178Q96 170 82 186', 20), dedo('M130 200Q100 194 88 210', 19), circ(100, 108, 9, { fill: LUZ }), L('M66 134Q82 144 96 138', LUZ, 4), L('M160 98Q148 118 160 138', LUZ, 4)]],
  perro: ['Con el hocico abierto', () => [palma('M96 96Q130 70 164 94Q190 118 186 160L206 236H132L120 176Q92 150 96 96Z'), dedo('M112 104Q70 96 30 104', 27), dedo('M114 124Q74 120 36 124', 25), dedo('M124 160Q88 166 52 158', 23), dedo('M148 96Q150 62 134 36', 24), circ(118, 102, 8, { fill: LUZ }), L('M92 113Q62 110 34 114', LUZ, 4)]],
  elefante: ['Con una trompa que cuelga', () => [palma('M82 92Q92 48 142 50Q198 54 206 110Q212 150 200 176L212 240H146L150 170Q116 168 98 140Z'), dedo('M96 90Q54 102 46 146Q44 180 56 202', 24), dedo('M106 108Q76 122 72 154Q70 180 60 202', 22), dedo('M116 140Q106 162 88 180', 14), L('M92 102Q64 116 58 150Q56 176 60 190', LUZ, 4), P('M142 66Q196 62 196 108Q190 146 156 146Q136 118 142 66Z', { fill: 'none', stroke: LUZ, strokeWidth: 5 }), circ(112, 88, 7.5, { fill: LUZ })]],
};
const manos = (q) => { if (!MANOS[q]) falla('manos', q, Object.keys(MANOS)); return [240, 240, [circ(120, 120, 117, { fill: LUZ }), MANOS[q][1]().flat(9).join('')]]; };

// ---------- Objetos sueltos ----------
const aro = (x, y, base) => [linea(x, y + 36, x, base, 17), linea(x, y + 36, x, base, 8, C.dorado), circ(x, y, 33, p('none', 18)), circ(x, y, 33, p('none', 9, C.dorado))];
const SUELTOS = {
  'aros-altos': ['Tres aros en lo alto de tres postes', () => [240, 240, [rect(4, 216, 232, 18, p('#9ADB8E'), 6), aro(45, 46, 216), aro(120, 104, 216), aro(195, 70, 216)]]],
  barril: ['Barril', () => [240, 240, [P('M58 26H182C208 88 208 152 182 214H58C32 152 32 88 58 26Z', p('#C98542', 7)), L('M88 30C74 90 74 150 88 210M120 28V212M152 30C166 90 166 150 152 210', C.marronOsc, 6), P('M49 52Q120 66 191 52L198 78Q120 94 42 78Z', p(METAL)), P('M42 162Q120 148 198 162L191 188Q120 176 49 188Z', p(METAL)), elip(120, 27, 62, 13, p('#E3B17A'))]]],
  cuerno: ['Cuerno para soplar', () => [280, 240, [P('M20 200C40 214 60 210 78 204C150 182 178 132 180 92L262 74C262 162 190 236 86 230C54 230 28 222 14 214Z', p('#F3E3C3', 7)), P('M180 92C178 72 194 46 222 42S264 54 262 74C262 92 246 106 220 108S182 106 180 92Z', p('#6B4A2A', 7)), P('M172 124Q206 140 246 124L236 150Q200 164 164 142Z', p(C.dorado)), P('M78 204Q92 214 90 230L70 230Q60 218 62 208Z', p(C.dorado)), L('M112 206Q150 190 166 164', '#D8BF90', 7), L('M52 210Q80 90 206 134', C.rojo, 7)]]],
  'huevo-de-oro': ['Huevo dorado con adornos', () => [240, 260, [elip(120, 240, 62, 12, { fill: C.gris }), P('M120 14C172 14 204 92 204 148C204 204 168 238 120 238S36 204 36 148C36 92 68 14 120 14Z', p(C.amarillo, 7)), P('M39 128Q60 150 80 128T120 128T160 128T201 128V162Q180 144 160 162T120 162T80 162T39 162Z', p('#F29A2E')), [80, 120, 160].map((x) => circ(x, 146, 8, p('#fff', 4))), estrella(120, 86, 20, '#F29A2E', 4), L('M66 196Q120 222 174 196', '#F29A2E', 8), L('M72 92Q82 56 102 40', '#FFF6CF', 9)]]],
  'lampara-de-aceite': ['Lámpara de aceite antigua', () => [320, 230, [cable('M216 92C268 60 304 92 288 126S236 158 212 146', C.dorado, 13, 5), P('M84 118C54 116 40 92 16 88Q12 78 26 76C62 76 70 90 100 88H204C236 88 238 130 206 150C188 164 172 168 150 168S104 160 84 118Z', p(C.amarillo, 7)), P('M112 90C114 60 184 60 188 90Z', p('#F29A2E')), circ(150, 56, 11, p('#F29A2E')), P('M130 168H170L176 192H124Z', p('#F29A2E')), P('M100 192H200Q210 200 206 212H94Q90 200 100 192Z', p(C.amarillo)), L('M108 108Q150 122 196 106', '#F29A2E', 7), L('M112 128Q124 146 144 150', '#FFF6CF', 8)]]],
  rabano: ['Rábano', () => [240, 260, [P('M110 92C84 72 58 60 66 22C96 26 112 54 118 88Z', p(C.verde)), P('M130 92C152 74 184 66 180 26C148 26 130 54 124 88Z', p(C.verde)), P('M120 92C98 60 106 30 120 8C136 30 142 60 120 92Z', p('#7ED36E')), L('M120 28V84', C.verdeOsc, 5), P('M120 84C178 76 196 116 184 152C174 186 146 196 132 214C126 226 126 238 122 252C116 238 116 226 108 214C94 196 66 186 56 152C44 116 62 76 120 84Z', p('#E8336D', 7)), P('M107 212C94 196 66 186 57 156Q90 182 120 182T183 156C174 186 146 196 132 214C126 226 126 236 122 248C116 236 116 226 107 212Z', { fill: '#FFE3EC' }), L('M76 122Q80 104 96 100', '#FF9DBC', 8)]]],
  'sombrero-de-pico': ['Sombrero de pico con estrellas', () => [300, 260, [P('M74 200C90 150 104 96 136 58C152 38 178 22 204 26C218 30 214 44 200 48C186 54 184 66 190 82C202 118 214 160 228 200Q150 224 74 200Z', p('#5A46C8', 7)), P('M74 200Q80 184 84 168Q152 190 219 168Q224 184 228 200Q150 224 74 200Z', p(C.agua)), elip(150, 212, 136, 32, p('#5A46C8', 7)), P('M74 200Q150 226 228 200Q222 184 219 168Q152 190 84 168Q80 184 74 200Z', p(C.agua)), estrella(136, 122, 19, C.amarillo), estrella(174, 92, 11, C.amarillo), estrella(178, 146, 12, C.amarillo), estrella(210, 38, 14, C.amarillo, 4), L('M52 222Q90 236 140 236', '#9C8CF0', 7)]]],
};
const suelto = (q) => { if (!SUELTOS[q]) falla('hechizo', q, Object.keys(SUELTOS)); return SUELTOS[q][1](); };

export const familias = [
  hecho('cubiletes', '`cubiletes:3:1:1-3,2-3`: tres vasos (o 4), la bola empieza en el sitio 1 y los cambios van en orden, hasta cuatro. Con `x` y `:fin=2` se ve dónde acaba y hay que ir hacia atrás. Los números son de los sitios, no de los vasos. Dónde acaba lo calcula `_magia.mjs`.', ['3:1:1-3,2-3', '3:2:1-2', '3:3:2-3,1-2,1-3', '3:x:1-3,1-2,2-3,1-3:fin=2', '3:2:1-3,2-3,1-2', '4:1:1-4,2-4'],
    (q) => `Vasos boca abajo y ${vasos(q).cambios.length === 1 ? 'un cambio' : `${vasos(q).cambios.length} cambios`} con flechas`, cubiletes, { respuesta: (q) => { const v = vasos(q); return `sale del ${v.sale} y acaba en el ${v.acaba}`; } }),
  hecho('naipe', '`naipe:corazon:3`: una carta con su número (1 a 9) y un solo palo grande: corazon, rombo, trebol o pica. No es `carta:`, que es una pizarra de precios.', ['corazon:3', 'corazon:4', 'corazon:8', 'pica:1', 'pica:3', 'rombo:2', 'trebol:4', 'trebol:9'], (q) => { const t = nombreCarta(unaCarta(q)); return t[0].toUpperCase() + t.slice(1); }, (q) => [166, 226, mover(carta(unaCarta(q)), 8, 8)]),
  hecho('naipes', 'Hasta cinco cartas en fila: `naipes:trebol-3,rombo-9,reverso`. `reverso` es una carta boca abajo y `reverso-a`, con su letra. `/` separa dos montones.', ['corazon-4,trebol-5,reverso', 'reverso-a,reverso-b,reverso-c', 'reverso-a,reverso-b,reverso-c,reverso-d', 'rombo-8,pica-5,corazon-3/trebol-4,pica-6', 'trebol-3,trebol-7,rombo-9,trebol-5'], (q) => naipes(q).map((m) => m.map(nombreCarta).join(', ')).join(' y, en otro montón, '), variosNaipes),
  hecho('monedas', '`monedas:triangulo-6` (con números), `monedas:triangulo-10` y `monedas:caras:c+c+x`, de 2 a 6 monedas en cara (c) o cruz (x).', ['triangulo-6', 'triangulo-10', 'caras:c+c+x+x+x'], (q) => (q.startsWith('caras') ? 'Monedas en fila, unas en cara y otras en cruz' : `${q.slice(10)} monedas en triángulo`), monedas),
  hecho('vasos-monedas', '`vasos-monedas:5/3/1`: tres vasos A, B y C con esas monedas (0 a 6).', ['5/3/1'], () => 'Tres vasos con monedas', vasosMonedas),
  hecho('abracadabra', '`abracadabra:11`: el triángulo entero, con una letra menos en cada línea. `abracadabra:7:hueco=5`: siete líneas y la quinta vacía.', ['11', '7:hueco=5'], () => 'Triángulo de letras con ABRACADABRA', triangulo),
  hecho('tarjetas', '`tarjetas:1+3+5+7/2+3+6+7/4+5+6+7`: tres tarjetas A, B y C con cuatro números cada una.', ['1+3+5+7/2+3+6+7/4+5+6+7'], () => 'Tres tarjetas con números', tarjetas),
  hecho('mesa-magica', `Una mesa con 2 a 5 cosas en fila; con \`:\`, dos mesas, «antes» y «después». Cosas: ${Object.keys(COSAS).join(', ')}.`, ['vela+llave+dado+pluma', 'vela+llave+dado+pluma:pluma+llave+dado+vela', 'vela+llave+dado+pluma:vela+dado+pluma'], (q) => (q.includes(':') ? 'Dos mesas, antes y después' : `Una mesa con ${q.split('+').map((c) => COSAS[c][0]).join(', ')}`), mesaMagica),
  hecho('cuerda', `Un cordón con los cabos rojos. Solo \`lazada-falsa\` se deshace al tirar; los otros tres son nudos de verdad (los cruces van alternos). Hay ${Object.keys(CUERDAS).join(', ')}.`, Object.keys(CUERDAS), (q) => CUERDAS[q].nombre, cuerda),
  hecho('folio', '`folio:pelota:1` a `folio:pelota:4`: la misma hoja con la pelota cada vez más abajo; en la 4 toca el suelo. `folio:librito`: un librito de hojas que se pasan con el pulgar.', ['pelota:1', 'pelota:2', 'pelota:3', 'pelota:4', 'librito'], (q) => (q === 'librito' ? 'Librito de hojas que se pasan con el pulgar' : ['La pelota, arriba del todo', 'La pelota, un poco más abajo', 'La pelota, cerca del suelo', 'La pelota toca el suelo'][q.slice(-1) - 1]), folio),
  hecho('optico', '`optico:taumatropo` (cartón redondo con una jaula y dos hilos) y `optico:zootropo` (tambor con rendijas y una tira de dibujos).', ['taumatropo', 'zootropo'], (q) => (q === 'taumatropo' ? 'Cartón redondo con una jaula y dos hilos' : 'Tambor con rendijas y una tira de dibujos'), optico),
  hecho('manos', `Sombras hechas con las manos: ${Object.keys(MANOS).join(', ')}.`, Object.keys(MANOS), (q) => MANOS[q][0], manos),
  hecho('hechizo', `Objetos sueltos de cuento, corrientes y sin dueño: ${Object.keys(SUELTOS).join(', ')}.`, Object.keys(SUELTOS), (q) => SUELTOS[q][0], suelto),
];
