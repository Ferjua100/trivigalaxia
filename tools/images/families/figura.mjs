// Figuras planas, elementos de la circunferencia, tipos de líneas y ángulos.
import { C, P, RAD, VIVOS, circ, elip, entero, fallo, lista, linea, mover, n, pinta, polar, poli, sector, svg, texto } from './_trazo.mjs';

const regular = (k, giro = 0) => Array.from({ length: k }, (_, i) => polar(0, 0, 100, giro + (i * 360) / k));
// Vértices en su propia escala: al dibujar se encajan en el lienzo.
export const POLIGONOS = {
  triangulo: ['Triángulo', [[0, 100], [55, 0], [130, 100]]],
  'triangulo-equilatero': ['Triángulo equilátero', regular(3)],
  'triangulo-isosceles': ['Triángulo isósceles', [[0, 150], [45, 0], [90, 150]]],
  'triangulo-escaleno': ['Triángulo escaleno', [[0, 90], [145, 90], [110, 0]]],
  'triangulo-rectangulo': ['Triángulo rectángulo', [[0, 0], [0, 100], [135, 100]]],
  'triangulo-acutangulo': ['Triángulo acutángulo', [[0, 115], [50, 0], [118, 115]]],
  'triangulo-obtusangulo': ['Triángulo obtusángulo', [[0, 80], [95, 80], [165, 0]]],
  cuadrado: ['Cuadrado', [[0, 0], [100, 0], [100, 100], [0, 100]]],
  rectangulo: ['Rectángulo', [[0, 0], [160, 0], [160, 90], [0, 90]]],
  rombo: ['Rombo', [[60, 0], [120, 85], [60, 170], [0, 85]]],
  romboide: ['Romboide', [[45, 0], [175, 0], [130, 85], [0, 85]]],
  trapecio: ['Trapecio', [[45, 0], [120, 0], [175, 90], [0, 90]]],
  'trapecio-isosceles': ['Trapecio isósceles', [[40, 0], [130, 0], [170, 90], [0, 90]]],
  'trapecio-rectangulo': ['Trapecio rectángulo', [[0, 0], [85, 0], [160, 95], [0, 95]]],
  trapezoide: ['Trapezoide', [[12, 24], [104, 0], [150, 112], [0, 84]]],
  pentagono: ['Pentágono', regular(5)], hexagono: ['Hexágono', regular(6, 30)], heptagono: ['Heptágono', regular(7)], octogono: ['Octógono', regular(8, 22.5)],
  eneagono: ['Eneágono', regular(9)], decagono: ['Decágono', regular(10, 18)], dodecagono: ['Dodecágono', regular(12, 15)],
  'pentagono-irregular': ['Pentágono irregular', [[0, 40], [70, 0], [160, 35], [130, 120], [25, 110]]],
  'pentagono-casa': ['Pentágono con forma de casa', [[0, 60], [65, 0], [130, 60], [130, 140], [0, 140]]],
  'hexagono-irregular': ['Hexágono irregular', [[0, 0], [70, 0], [70, 60], [140, 60], [140, 130], [0, 130]]],
  'heptagono-irregular': ['Heptágono irregular', [[20, 20], [90, 0], [150, 35], [165, 90], [110, 135], [40, 125], [0, 80]]],
  'octogono-irregular': ['Octógono irregular', [[45, 0], [90, 0], [90, 55], [150, 55], [150, 100], [0, 100], [0, 55], [45, 55]]],
  cruz: ['Cruz', [[1, 0], [2, 0], [2, 1], [3, 1], [3, 2], [2, 2], [2, 3], [1, 3], [1, 2], [0, 2], [0, 1], [1, 1]].map(([x, y]) => [x * 50, y * 50])],
  estrella: ['Estrella', Array.from({ length: 10 }, (_, i) => polar(0, 0, i % 2 ? 45 : 100, i * 36))],
  flecha: ['Flecha', [[0, 35], [90, 35], [90, 0], [160, 60], [90, 120], [90, 85], [0, 85]]],
};
const CURVAS = { circulo: 'Círculo', ovalo: 'Óvalo', semicirculo: 'Semicírculo', corazon: 'Corazón', luna: 'Luna' };
export const COLORES = { rojo: C.rojo, azul: C.azul, verde: C.verde, amarillo: C.amarillo, naranja: C.naranja, morado: C.morado, rosa: C.rosa };

/** Dibuja la figura centrada en (0,0) para que quepa en un cuadrado de lado `lado`. */
export function forma(nombre, lado, o) {
  const r = lado / 2;
  if (nombre === 'circulo') return circ(0, 0, r * 0.94, o);
  if (nombre === 'ovalo') return elip(0, 0, r, r * 0.64, o);
  if (nombre === 'semicirculo') return P(`M${n(-r)} ${n(r / 2)}A${n(r)} ${n(r)} 0 0 1 ${n(r)} ${n(r / 2)}Z`, o);
  if (nombre === 'corazon') return mover(P('M0 88C-30 62-96 24-96-28C-96-66-68-86-42-86C-22-86-8-74 0-56C8-74 22-86 42-86C68-86 96-66 96-28C96 24 30 62 0 88Z', { ...o, strokeWidth: (o.strokeWidth ?? 0) / (r / 98) }), 0, 0, r / 98);
  if (nombre === 'luna') return mover(P('M30-95A98 98 0 1 0 30 95A112 112 0 0 1 30-95Z', { ...o, strokeWidth: (o.strokeWidth ?? 0) / (r / 100) }), r * 0.3, 0, r / 100);
  const pts = POLIGONOS[nombre][1]; const xs = pts.map((p) => p[0]); const ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]; const k = lado / Math.max(x1 - x0, y1 - y0);
  return poli(pts.map(([x, y]) => [(x - (x0 + x1) / 2) * k, (y - (y0 + y1) / 2) * k]), o);
}
export const FORMAS = Object.fromEntries([...Object.entries(POLIGONOS).map(([k, v]) => [k, v[0]]), ...Object.entries(CURVAS)]);

const figura = {
  id: 'figura',
  help: `\`figura:<nombre>[:<color>][:girada]\`. Nombres: ${lista(FORMAS)}. Colores: ${lista(COLORES)}. \`girada\` la inclina 20 grados (p. ej. un cuadrado que no se apoya en un lado).`,
  list: () => [...Object.keys(FORMAS), 'cuadrado:girada', 'rectangulo:girada', 'triangulo-equilatero:girada'],
  names: (p) => FORMAS[p.split(':')[0]],
  render(params) {
    const [nombre, ...extra] = String(params).split(':');
    if (!Object.hasOwn(FORMAS, nombre)) fallo('figura', params, `no conozco esa figura. Hay: ${lista(FORMAS)}`);
    const sobra = extra.filter((e) => e !== 'girada' && !Object.hasOwn(COLORES, e));
    if (sobra.length || extra.length > 2) fallo('figura', params, `detrás del nombre solo vale un color (${lista(COLORES)}) y «girada»`);
    const color = COLORES[extra.find((e) => e !== 'girada')] ?? VIVOS[[...nombre].reduce((s, c) => s + c.charCodeAt(0), 0) % VIVOS.length];
    const giro = extra.includes('girada') ? 20 : 0;
    return svg(400, 400, mover(forma(nombre, giro ? 270 : 340, pinta(color, 8)), 200, 200, 1, giro));
  },
};

// ---------- Circunferencia ----------
const PARTES = {
  centro: 'Centro', radio: 'Radio', diametro: 'Diámetro', cuerda: 'Cuerda', arco: 'Arco', tangente: 'Recta tangente', secante: 'Recta secante', exterior: 'Recta exterior',
  sector: 'Sector circular', segmento: 'Segmento circular', semicirculo: 'Semicírculo', corona: 'Corona circular', circunferencia: 'Circunferencia', circulo: 'Círculo',
};
const circunferencia = {
  id: 'circulo',
  help: `\`circulo:<elemento>\`: una circunferencia con ese elemento en rojo. Elementos: ${lista(PARTES)}.`,
  list: () => Object.keys(PARTES),
  names: (p) => PARTES[p],
  render(params) {
    if (!Object.hasOwn(PARTES, params)) fallo('circulo', params, `elementos: ${lista(PARTES)}`);
    const R = 150; const c = [200, 200]; const V = C.senal; const base = pinta('#fff', 7); const punto = circ(...c, 8, { fill: C.tinta });
    const pt = (a, r = R) => polar(...c, r, a); const relleno = pinta(C.rosa, 9, V); const seg = (a, b) => linea(...a, ...b, 11, V);
    const arco = (a, b) => P(`M${pt(a).map(n).join(' ')}A${R} ${R} 0 0 1 ${pt(b).map(n).join(' ')}`, pinta('none', 14, V));
    const dentro = {
      centro: () => [circ(...c, 14, { fill: V })],
      radio: () => [seg(c, pt(60)), punto], diametro: () => [seg(pt(290), pt(110)), punto], cuerda: () => [punto, seg(pt(305), pt(75))],
      arco: () => [punto, arco(15, 100)],
      tangente: () => [punto, seg([20, 50], [380, 50])], secante: () => [punto, seg([15, 150], [385, 90])], exterior: () => [punto, seg([15, 28], [385, 28])],
      sector: () => [sector(...c, R, 20, 100, relleno), punto],
      segmento: () => [P(`M${pt(10).map(n).join(' ')}A${R} ${R} 0 0 1 ${pt(120).map(n).join(' ')}Z`, relleno), punto],
      semicirculo: () => [P(`M${pt(270).map(n).join(' ')}A${R} ${R} 0 0 1 ${pt(90).map(n).join(' ')}Z`, relleno), punto],
      corona: () => [circ(...c, R, relleno), circ(...c, 80, pinta('#fff', 9, V)), punto],
      circunferencia: () => [circ(...c, R, pinta('#fff', 12, V))], circulo: () => [circ(...c, R, pinta(C.rosa, 7))],
    }[params]();
    return svg(400, 400, [circ(...c, R, base), dentro]);
  },
};

// ---------- Líneas ----------
const LINEAS = {
  paralelas: 'Rectas paralelas', perpendiculares: 'Rectas perpendiculares', secantes: 'Rectas secantes', recta: 'Recta', semirrecta: 'Semirrecta', segmento: 'Segmento',
  curva: 'Línea curva', quebrada: 'Línea quebrada', 'curva-cerrada': 'Línea curva cerrada', 'quebrada-cerrada': 'Línea quebrada cerrada', ondulada: 'Línea ondulada', espiral: 'Espiral',
  horizontal: 'Línea horizontal', vertical: 'Línea vertical', inclinada: 'Línea inclinada',
};
const lineas = {
  id: 'lineas',
  help: `\`lineas:<tipo>\`. Tipos: ${lista(LINEAS)}. Las rectas acaban en puntas de flecha (siguen sin fin); los extremos de segmentos y semirrectas llevan un punto.`,
  list: () => Object.keys(LINEAS),
  names: (p) => LINEAS[p],
  render(params) {
    if (!Object.hasOwn(LINEAS, params)) fallo('lineas', params, `tipos: ${lista(LINEAS)}`);
    const A = 14; const A1 = C.azul; const N1 = C.naranja;
    const punta = (x, y, ang, col) => mover(P('M-20 18L0 0L20 18', pinta('none', A, col)), x, y, 1, ang);
    const recta = (x1, y1, x2, y2, col = A1) => { const a = Math.atan2(x2 - x1, y1 - y2) / RAD; return [linea(x1, y1, x2, y2, A, col), punta(x1, y1, a + 180, col), punta(x2, y2, a, col)]; };
    const p = (x, y, col = A1) => circ(x, y, 18, { fill: col }); const t = (d) => P(d, pinta('none', A, A1));
    const cuerpo = {
      paralelas: () => [recta(50, 200, 350, 90), recta(50, 310, 350, 200, N1)],
      perpendiculares: () => [recta(40, 200, 360, 200), recta(200, 360, 200, 40, N1), P('M200 160H240V200', pinta('none', 6))],
      secantes: () => [recta(45, 270, 355, 130), recta(130, 50, 270, 350, N1)],
      recta: () => recta(40, 260, 360, 140), semirrecta: () => [recta(70, 260, 360, 140)[0], recta(70, 260, 360, 140)[2], p(70, 260)],
      segmento: () => [linea(60, 260, 340, 140, A, A1), p(60, 260), p(340, 140)],
      curva: () => t('M50 260C110 60 210 80 220 190S310 330 350 130'), quebrada: () => t('M40 250L120 110L190 280L270 120L360 240'),
      'curva-cerrada': () => t('M110 110C190 30 330 60 340 160S250 210 270 280S150 360 80 290S50 170 110 110Z'), 'quebrada-cerrada': () => t('M90 80L230 130L330 70L340 260L220 330L60 270Z'),
      ondulada: () => t('M40 200Q80 110 120 200T200 200T280 200T360 200'), espiral: () => t(`M200 200${Array.from({ length: 240 }, (_, i) => `L${polar(200, 200, 4 + i * 0.65, i * 14 / 3).map(n).join(' ')}`).join('')}`),
      horizontal: () => linea(50, 200, 350, 200, A, A1), vertical: () => linea(200, 50, 200, 350, A, A1), inclinada: () => linea(80, 310, 320, 90, A, A1),
    }[params]();
    return svg(400, 400, cuerpo);
  },
};

// ---------- Ángulos ----------
/** Recto, agudo… según los grados. */
export const tipoAngulo = (a) => (a < 90 ? 'agudo' : a === 90 ? 'recto' : a < 180 ? 'obtuso' : a === 180 ? 'llano' : a < 360 ? 'cóncavo' : 'completo');
const angulo = {
  id: 'angulo',
  help: '`angulo:G` con G de 5 a 360 grados. Variantes: `angulo:60:medida` (escribe los grados), `angulo:60:girado` (ningún lado horizontal) y `angulo:60:transportador` (de 5 a 180, para leer la medida). El recto lleva su cuadradito.',
  list: () => ['20', '30', '45', '60', '75', '90', '100', '120', '135', '150', '180', '270', '300', '360', '90:girado', '40:girado', '130:girado', '45:medida', '120:medida', '30:transportador', '70:transportador', '90:transportador', '110:transportador', '150:transportador'],
  names: (p) => `Ángulo ${tipoAngulo(entero(p.split(':')[0]))}`,
  render(params) {
    const [t, modo, sobra] = String(params).split(':'); const G = entero(t);
    if (!(G >= 5 && G <= 360)) fallo('angulo', params, 'los grados van de 5 a 360');
    if (sobra !== undefined || (modo !== undefined && !['medida', 'girado', 'transportador'].includes(modo))) fallo('angulo', params, 'variantes: medida, girado, transportador');
    // Ángulo matemático: 0 a la derecha y creciendo hacia arriba.
    const dir = (a, r, [cx, cy]) => [cx + r * Math.cos(a * RAD), cy - r * Math.sin(a * RAD)];
    if (modo === 'transportador') {
      if (G > 180) fallo('angulo', params, 'el transportador llega a 180');
      const c = [240, 270]; const R = 205; const s = [];
      for (let a = 0; a <= 180; a += 5) {
        s.push(linea(...dir(a, R, c), ...dir(a, R - (a % 10 ? 10 : 20), c), a % 10 ? 2 : 3));
        if (a % 20 === 0 || a === 90) s.push(a === 80 || a === 100 ? '' : texto(String(a), ...dir(a, R - 39, c), 23));
      }
      return svg(480, 330, [P(`M${c[0] - R} ${c[1]}A${R} ${R} 0 0 1 ${c[0] + R} ${c[1]}V${c[1] + 22}H${c[0] - R}Z`, pinta('#DDF3FF', 5)), s,
        linea(...c, ...dir(0, 230, c), 9, C.senal), linea(...c, ...dir(G, 240, c), 9, C.senal), circ(...c, 11, { fill: C.senal })]);
    }
    const g0 = modo === 'girado' ? 25 : 0; const L = 100;
    const c = [0, 0]; const pts = [c, dir(g0, L, c), dir(g0 + G, L, c)];
    for (let a = g0; a <= g0 + G; a += 5) pts.push(dir(a, 45, c)); // que quepa también el arco
    const xs = pts.map((q) => q[0]); const ys = pts.map((q) => q[1]); const w = Math.max(...xs) - Math.min(...xs); const h = Math.max(...ys) - Math.min(...ys);
    const k = 330 / Math.max(w, h, 110); const o = [200 - ((Math.max(...xs) + Math.min(...xs)) / 2) * k, 200 - ((Math.max(...ys) + Math.min(...ys)) / 2) * k];
    const r = Math.min(75, 42 * k); const color = C.naranja;
    const [ax, ay] = dir(g0, r, o); const [bx, by] = dir(g0 + G, r, o);
    const marca = G === 90 ? poli([o, dir(g0, r * 0.75, o), dir(g0 + 45, r * 0.75 * Math.SQRT2, o), dir(g0 + 90, r * 0.75, o)], pinta(C.amarillo, 6))
      : G === 360 ? circ(...o, r, pinta(C.amarillo, 6)) : P(`M${n(o[0])} ${n(o[1])}L${n(ax)} ${n(ay)}A${n(r)} ${n(r)} 0 ${G > 180 ? 1 : 0} 0 ${n(bx)} ${n(by)}Z`, pinta(C.amarillo, 6));
    const s = [marca, linea(...o, ...dir(g0, L * k, o), 12, color), linea(...o, ...dir(g0 + G, L * k, o), 12, color), circ(...o, 12, { fill: C.tinta })];
    if (modo === 'medida') s.push(texto(`${G}°`, ...(G < 45 ? dir(g0 - 14, r + 60, o) : dir(g0 + G / 2, r + 50, o)), 46));
    return svg(400, 400, s);
  },
};
export const familias = [figura, circunferencia, lineas, angulo];
