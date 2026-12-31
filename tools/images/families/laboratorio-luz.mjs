// Planeta Probeta, luz, sonido, plantas y aparatos de laboratorio. Lo que pasa lo calcula _fisica.mjs.
import { COSAS, FIGURAS, FISICA, LAMINAS, LETRAS, LUCES, y } from './_fisica.mjs';
import { AGUA, C, L, METAL, P, VIDRIO, cable, chapa, circ, duda, elip, familia, gota, letra, linea, mano, mesa, mover, p, polar, pon, recta, rect, sol } from './_laboratorio.mjs';
import { lamina } from './_fino.mjs';
import { diagrama, fallo, lista, n } from './_trazo.mjs';

const RAYO = '#FFE98A', LUZ = '#FFF6CF', SOMBRA = '#57507A', PARED = '#EFEAF8';
/** Linterna que alumbra hacia la derecha; la luz sale de (20, 0). */
const linterna = (x, yy, k = 1, giro = 0) => mover([rect(-62, -13, 52, 26, p(C.azul), 5), rect(-46, -20, 16, 9, p(C.rojo, 4), 3), P('M-12-13L8-24V24L-12 13Z', p(C.amarillo)), rect(8, -27, 10, 54, p(METAL), 3)], x, yy, k, giro);
/** Todo el dibujo del mismo color oscuro: su sombra. */
const oscuro = (t) => [t].flat(9).join('').replace(/(fill|stroke)="#[0-9a-f]{3,6}"/gi, `$1="${SOMBRA}"`);

// ---------- Luz y sombras ----------
/** Figuras con arriba y abajo bien distintos, para que la sombra del revés se note. */
const FIG = {
  taza: () => [L('M20-14H30Q46-14 46 2T30 18H18', C.tinta, 17), L('M20-14H30Q46-14 46 2T30 18H18', C.rojo, 7), P('M-36-30H26L20 24Q18 36 6 36H-16Q-28 36-30 24Z', p(C.rojo)), L('M-24-18L-20 14', '#FF9A92', 6)],
  pez: () => [P('M-6-20Q6-50 26-34L18-14Z', p(C.amarillo)), P('M-46 2Q-14-36 20-4L46-24Q38 4 46 30L20 10Q-14 36-46 2Z', p(C.naranja)), circ(-26, -5, 5, { fill: C.tinta }), L('M-8-12q8 14 0 28', C.tinta, 4)],
  llave: () => [circ(0, -26, 21, p(C.dorado)), circ(0, -28, 8, p('#fff', 4)), P('M-7-6H7V20H22V30H7V36H16V46H-7Z', p(C.dorado))],
  arbol: () => [P('M-9 10H9L13 46H-13Z', p(C.marron)), P('M-20 16C-44 18-46-10-28-16C-30-40 0-48 10-34C32-38 40-14 30-4C38 12 20 22 8 14C0 22-12 22-20 16Z', p(C.verde))],
  gato: () => [L('M22 38Q48 34 40 6', C.tinta, 17), L('M22 38Q48 34 40 6', C.naranja, 7), P('M-24 44Q-28 6-10-2H10Q28 6 24 44Z', p(C.naranja)), P('M-24-40L-10-30H10L24-40V-14Q20 4 0 4T-24-14Z', p(C.naranja)), circ(-9, -17, 3.5, { fill: C.tinta }), circ(9, -17, 3.5, { fill: C.tinta })],
  cometa: () => [cable('M0 16q14 8 2 16t4 16', C.rosa, 5, 4), P('M0-46L30-14L0 20L-30-14Z', p(C.amarillo)), P('M0-46L30-14H0Z', p(C.rojo, 4)), P('M0 20L-30-14H0Z', p(C.azul, 4)), P('M-12 36L14 44V32L-12 46Z', p(C.rosa, 4))],
  casa: () => [rect(14, -42, 13, 24, p(C.marron)), rect(-32, -6, 64, 50, p(C.crema)), P('M-44-4L0-42L44-4Z', p(C.rojo)), rect(-9, 14, 18, 30, p(C.azul, 4))],
  tijeras: () => [P('M-3 12L-20-46Q-4-40 9 8ZM3 12L20-46Q4-40-9 8Z', p(METAL)), circ(-15, 28, 13, p('none', 19)), circ(-15, 28, 13, p('none', 9, C.rojo)), circ(15, 28, 13, p('none', 19)), circ(15, 28, 13, p('none', 9, C.rojo)), circ(0, 4, 4, { fill: C.tinta })],
};
const HOJAS = {
  cristal: () => [rect(-50, -38, 100, 76, p(VIDRIO), 4), L('M-30 8L-8-18M-14 14L20-24', '#fff', 7), L('M-50-38H50V38H-50Z')], 'plastico-transparente': () => [P('M-50-34Q-30-42-10-36T30-38L50-32L46 36Q20 42 0 36T-46 38Z', p('#E8F9FF')), L('M-36-20q10 6 4 18M20-22q-8 8 0 16M-8 20q12-4 20 4', '#A9DDF2', 4)],
  'papel-vegetal': () => [P('M-50-38H32L50-20V38H-50Z', p('#F3F0E6')), P('M32-38V-20H50Z', p('#D9D4C2', 4)), L('M-34-8H20M-34 10H26', '#D5CFBD', 4)], tela: () => [P('M-50-34Q-38-42-25-34T0-34T25-34T50-34V34Q38 42 25 34T0 34T-25 34T-50 34Z', p(C.lila)), L('M-28-28V28M0-28V28M28-28V28M-44-8H44M-44 14H44', '#A98CF0', 4)],
  carton: () => [rect(-50, -38, 100, 76, p('#C98F55'), 3), P('M-50-8H50V8H-50Z', { fill: '#E3B988' }), L('M-50-8H50M-50 8H50', '#A9713C', 3)], madera: () => [rect(-50, -38, 100, 76, p('#E8B878'), 3), L('M-50-12H50M-50 14H50', C.tinta, 4), L('M-36-25H-4M10-24H34M-30 1H6M20 2H38M-20 26H24', C.marron, 3)],
  libro: () => [rect(-46, -40, 92, 80, p(C.rojo), 6), L('M-32-40V40', C.tinta, 5), rect(-14, -20, 44, 18, p('#fff', 4), 3), L('M38-36V36', '#fff', 4)],
};
const luz = familia({
  id: 'luz',
  help: `Luz y sombras. \`luz:sombra:taza:reves+igual+color\`: una linterna, una figura y 2 o 3 sombras A, B, C (\`igual\` = la buena, \`reves\` = boca abajo, \`color\` = con sus colores, u otra figura). Figuras: ${lista(FIGURAS)}. \`luz:lado:izquierda\` (o \`derecha\`): ¿a qué lado cae la sombra, A o B? \`luz:sol:20+45+70\`: el mismo palo con el Sol a esa altura en grados; ¿en cuál es más larga? \`luz:cerca:1+3+5\`: sitios donde poner una pelota entre la linterna (0) y la pared (6). \`luz:lamina:cristal+carton+tela\`: ¿pasa la luz? Láminas: ${lista(LAMINAS)}. Con \`:resuelto\` se ve lo que pasa (en \`lado\`, \`sol\` y \`lamina\`).`,
  ejemplos: ['sombra:taza:reves+igual+color', 'sombra:gato:igual+pez+reves', 'sombra:llave:color+igual', 'sombra:cometa:arbol+reves+igual', 'sombra:arbol:igual+color+casa', 'sombra:tijeras:reves+igual', 'lado:izquierda', 'lado:derecha', 'lado:izquierda:resuelto', 'sol:20+45+70', 'sol:60', 'sol:20+45+70:resuelto', 'cerca:1+3+5', 'cerca:2+4', 'lamina:cristal+carton+papel-vegetal', 'lamina:libro', 'lamina:tela+madera+plastico-transparente', 'lamina:cristal+carton+tela:resuelto'],
  di: (d) => (d.modo === 'sombra' ? `Una linterna alumbra ${FIGURAS[d.figura]}; debajo hay ${d.ops.length} sombras para elegir` : d.modo === 'lado' ? `Una linterna alumbra un gato desde la ${d.luz}${d.resuelto ? '; se ve su sombra' : '; A es la izquierda y B, la derecha'}` : d.modo === 'sol' ? `${d.sol.length > 1 ? `El mismo palo ${d.sol.length} veces, con el Sol a distinta altura` : 'Un palo clavado en el suelo y el Sol'}` : d.modo === 'cerca' ? `Una linterna, una pared y ${d.sitios.length} sitios donde poner una pelota` : `Linternas que alumbran ${y(d.ks.map((k) => LAMINAS[k][0]))}`),
  pinta(d) {
    if (d.modo === 'sombra') {
      const k = d.ops.length, u = 156, W = 3 * u + 8, m = (W - k * u) / 2, f = FIG[d.figura], ver = { igual: () => oscuro(f()), reves: () => `<g transform="scale(1 -1)">${oscuro(f())}</g>`, color: () => f() };
      return [W, 352, [P('M112 74L190 14V134Z', { fill: LUZ }), linterna(92, 74, 0.95), mover(f(), 238, 74, 1.24), recta(306, 74, 352, 74, C.senal, 8, 18), duda(400, 74, 32), d.ops.map((q, i) => { const x = m + u * (i + 0.5); return [rect(x - 70, 156, 140, 140, p(PARED), 8), mover((ver[q] ?? (() => oscuro(FIG[q]())))(), x, 226, 1.18), chapa(LETRAS[i], x, 324, 20)]; })]];
    }
    if (d.modo === 'lado') { const s = d.luz === 'izquierda' ? 1 : -1, x = 210, q = (a, b) => `${n(x + a * s)} ${b}`; return [420, 296, [rect(0, 226, 420, 18, { fill: '#E4DCF5' }), P(`M${q(-114, 74)}L${q(24, 112)}L${q(30, 226)}H${n(x - 78 * s)}L${q(-124, 92)}Z`, { fill: LUZ }), d.resuelto && P(`M${q(-20, 234)}Q${q(60, 216)} ${q(160, 230)}Q${q(178, 236)} ${q(160, 241)}Q${q(60, 248)} ${q(-20, 240)}Z`, { fill: SOMBRA }), linea(0, 226, 420, 226, 6), mover(FIG.gato(), x, 172, 1.18), linterna(x - 134 * s, 72, 0.95, s > 0 ? 34 : 146), chapa('A', 74, 270, 21), chapa('B', 346, 270, 21)]]; }
    if (d.modo === 'sol') {
      // El Sol, la punta del palo y el final de la sombra van en línea recta: largo = palo / tan(altura).
      const k = d.sol.length, h = d.resuelto && k > 1 ? 52 : 66, R = 94, ws = d.largo.map((l) => (d.resuelto ? 146 + l * h : 172)), W = Math.max(ws.reduce((a, b) => a + b, 0) + 8, 220), suelo = 204; let x0 = (W - ws.reduce((a, b) => a + b, 0)) / 2;
      return [W, k > 1 ? 252 : 222, d.sol.map((a, i) => { const x = x0 + (d.resuelto ? 128 : 134), g = (a * Math.PI) / 180, ini = x0 + 5, fin = x0 + ws[i] - 5; x0 += ws[i]; return [linea(ini, suelo + 2, fin, suelo + 2, 6), d.resuelto && L(`M${n(x)} ${suelo + 9}h${n(d.largo[i] * h)}`, SOMBRA, 9), L(`M${n(x)} ${suelo}V${suelo - h}`, C.tinta, 15), L(`M${n(x)} ${suelo}V${suelo - h}`, '#E8B878', 6), sol(x - Math.cos(g) * R, suelo - h - Math.sin(g) * R, 15), k > 1 ? chapa(LETRAS[i], (ini + fin) / 2, 233, 16) : '']; })];
    }
    if (d.modo === 'cerca') { const x = (q) => 96 + q * 58; return [474, 246, [P('M96 96L446 6V196L96 96Z', { fill: LUZ }), linterna(76, 96, 0.95), mesa(4, 180, 432, 13), rect(446, 4, 16, 190, p(C.lila), 3), d.sitios.map((q, i) => [L(`M${x(q)} 176V112`, C.tinta, 5), circ(x(q), 94, 21, { ...p(C.naranja), strokeDasharray: '9 9' }), chapa(LETRAS[i], x(q), 220, 19)])]]; }
    const k = d.ks.length, u = 152, W = Math.max(k * u + 8, 220), m = (W - k * u) / 2;
    return [W, 316, d.ks.map((q, i) => { const x = m + u * (i + 0.5), v = d.pasa[i]; return [P(`M${x - 24} 74L${x - 46} 130H${x + 46}L${x + 24} 74Z`, { fill: LUZ }), linterna(x, 58, 0.8, 90), d.resuelto && v > 0 && P(`M${x - 46} 196L${x - 58} 268H${x + 58}L${x + 46} 196Z`, { fill: LUZ, fillOpacity: v === 1 ? 1 : 0.45 }), mover(HOJAS[q](), x, 158), letra(q === 'plastico-transparente' ? 'plástico' : { carton: 'cartón', 'papel-vegetal': 'papel vegetal' }[q] ?? q, x, 216, 23, { max: 142 }), d.resuelto ? elip(x, 268, 58, 15, p(v === 1 ? RAYO : v ? '#F7F0D2' : SOMBRA, 5)) : duda(x, 268, 26), k > 1 ? chapa(LETRAS[i], x - 56, 26, 18) : '']; })];
  },
});
const espejo = familia({
  id: 'espejo',
  help: '`espejo:40:20+40+65`: un rayo de luz llega a un espejo inclinado 40° (contados desde la línea de puntos, de 15 a 70) y hay 2 o 3 salidas A, B, C con esas inclinaciones; una tiene que ser la misma. `:resuelto` pinta la buena.',
  ejemplos: ['40:20+40+65', '25:25+50', '60:15+38+60', '35:0+35+60', '40:20+40+65:resuelto'],
  di: (d) => `Un rayo de luz llega a un espejo y hay ${d.xs.length} flechas de salida con letras`,
  pinta(d) {
    const cx = 240, cy = 250, R = 178, [x0, y0] = polar(cx, cy, R, -d.a);
    return [480, 286, [rect(cx - 190, cy, 380, 16, p('#D6F0FF')), L(Array.from({ length: 15 }, (_, i) => `M${cx - 176 + i * 25} ${cy + 30}l12-12`).join(''), C.grisOsc, 5), P(`M${cx} ${cy - 6}V${cy - 74}`, { ...p('none', 4, C.grisOsc), strokeDasharray: '3 10' }), d.xs.map((v, i) => { const [x1, y1] = polar(cx, cy, 150, v), [x2, y2] = polar(cx, cy, 176, v), buena = d.resuelto && v === d.a; return [buena ? recta(cx, cy - 4, x1, y1, C.dorado, 11, 24) : [P(`M${cx} ${cy - 4}L${n(x1)} ${n(y1)}`, { ...p('none', 5, C.morado), strokeDasharray: '12 11' })], chapa(LETRAS[i], x2, y2, 19)]; }), recta(x0, y0, cx - 3, cy - 5, C.dorado, 11, 26), linterna(...polar(cx, cy, R + 14, -d.a), 0.8, 90 - d.a)]];
  },
});
const espejos = familia({
  id: 'espejos',
  help: '`espejos:4x3:i2:c2s+c1b:n4+d1`: tablero de columnas × filas (de 3x2 a 6x5), por dónde entra el rayo (`i`, `d` + fila; `n` arriba, `u` abajo + columna), espejos (casilla `a1`… y `s` = / o `b` = \\) y salidas A, B, C, D. Una de las salidas tiene que ser la de verdad; si no, el error dice por dónde sale. `:resuelto` pinta el camino.',
  ejemplos: ['4x3:i2:c2s:n3+u3+d2', '4x3:i1:c1b+c3s:i3+d1+u3', '5x3:i2:b2s+b1s:d1+n4+u2', '5x4:n1:a3b+d3s+d1b:i1+d4+n4', '5x4:u5:e2b+b2s+b4b:d4+i2+n2', '4x3:i2:c2s:n3+u3+d2:resuelto'],
  di: (d) => `Tablero con ${d.espejos.length > 1 ? `${d.espejos.length} espejos` : 'un espejo'}, un rayo que entra y ${d.salidas.length} salidas con letras`,
  pinta(d) {
    const u = 66, m = 58, W = d.nc * u + m * 2, H = d.nf * u + m * 2, cc = ([c, f]) => [m + (c + 0.5) * u, m + (f + 0.5) * u], borde = (s, l) => { const k = s[1] - 1; return { i: [m - l, m + (k + 0.5) * u], d: [W - m + l, m + (k + 0.5) * u], n: [m + (k + 0.5) * u, m - l], u: [m + (k + 0.5) * u, H - m + l] }[s[0]]; };
    const camino = d.resuelto && [borde(d.entrada, 0), ...d.pasos.map(cc), borde(d.fin, 0)], [ex, ey] = borde(d.entrada, 52), [fx, fy] = borde(d.entrada, 4);
    return [W, H, [rect(m, m, W - 2 * m, H - 2 * m, p('#F7F4FF', 6), 5), L(Array.from({ length: d.nc - 1 }, (_, i) => `M${m + (i + 1) * u} ${m}V${H - m}`).join('') + Array.from({ length: d.nf - 1 }, (_, i) => `M${m} ${m + (i + 1) * u}H${W - m}`).join(''), C.gris, 3), d.espejos.map(([c, f, t]) => { const [x, yy] = cc([c, f]), s = t === 's' ? -1 : 1; return cable(`M${x - 22} ${yy - 22 * s}L${x + 22} ${yy + 22 * s}`, C.celeste, 7, 5); }), camino && L(`M${camino.map((q) => q.map(n).join(' ')).join('L')}`, C.dorado, 8), recta(ex, ey, fx, fy, C.dorado, 11, 24), d.salidas.map((s, i) => chapa(LETRAS[i], ...borde(s, 28), 20))]];
  },
});
const COLOR_LUZ = { rojo: '#FF4B4B', verde: '#35D45B', azul: '#4463FF' }, JUNTOS = { '110': '#FFE93B', '101': '#FF5BE3', '011': '#45E3FF', '111': '#fff' };
const focos = familia({
  id: 'focos',
  help: `\`focos:rojo+verde\`: 2 o 3 focos de luz de colores (${lista(LUCES)}) que se juntan en una pared blanca, con «?» donde se cruzan. Mezclar luces no da lo mismo que mezclar pinturas. \`:resuelto\` lo pinta.`,
  ejemplos: ['rojo+verde', 'rojo+azul', 'verde+azul', 'rojo+verde+azul', 'rojo+verde:resuelto', 'rojo+verde+azul:resuelto'],
  di: (d) => `Luces de color ${y(d.ks)} que se juntan en una pared blanca`,
  pinta(d) {
    const tres = d.ks.length === 3, r = tres ? 74 : 82, cs = tres ? [[200, 104], [158, 176], [242, 176]] : [[150, 126], [250, 126]], W = 400, H = tres ? 268 : 240, vv = (a, b) => [0, 1, 2].map((i) => LUCES[a][i] + LUCES[b][i]).join('');
    const lente = ([x1, y1], [x2, y2]) => { const dx = x2 - x1, dy = y2 - y1, q = Math.hypot(dx, dy), h = Math.sqrt(r * r - (q / 2) ** 2), mx = (x1 + x2) / 2, my = (y1 + y2) / 2, ax = mx - (dy / q) * h, ay = my + (dx / q) * h, bx = mx + (dy / q) * h, by = my - (dx / q) * h; return `M${n(ax)} ${n(ay)}A${r} ${r} 0 0 0 ${n(bx)} ${n(by)}A${r} ${r} 0 0 0 ${n(ax)} ${n(ay)}Z`; };
    const pares = tres ? [[0, 1], [0, 2], [1, 2]] : [[0, 1]], centro = [200, 152]; // el trozo común de los tres: tres arcos entre los cruces de dentro
    const dentro = tres && pares.map(([a, b], i) => { const [x1, y1] = cs[a], [x2, y2] = cs[b], q = Math.hypot(x2 - x1, y2 - y1), h = Math.sqrt(r * r - (q / 2) ** 2), mx = (x1 + x2) / 2, my = (y1 + y2) / 2, ux = -(y2 - y1) / q, uy = (x2 - x1) / q; return [[mx + ux * h, my + uy * h], [mx - ux * h, my - uy * h]].sort((s, t) => Math.hypot(s[0] - centro[0], s[1] - centro[1]) - Math.hypot(t[0] - centro[0], t[1] - centro[1]))[0]; });
    const [p01, p02, p12] = dentro || [], tres3 = tres && `M${p01.map(n).join(' ')}A${r} ${r} 0 0 1 ${p02.map(n).join(' ')}A${r} ${r} 0 0 1 ${p12.map(n).join(' ')}A${r} ${r} 0 0 1 ${p01.map(n).join(' ')}Z`;
    return [W, H, [rect(4, 4, W - 8, H - 8, p('#fff', 6), 12), cs.map((c, i) => circ(...c, r, p(COLOR_LUZ[d.ks[i]], 5))), pares.map(([a, b]) => P(lente(cs[a], cs[b]), p(tres || d.resuelto ? JUNTOS[vv(d.ks[a], d.ks[b])] : '#fff', 5))), tres && P(tres3, p('#fff', 5)), !d.resuelto && letra('?', 200, tres ? 152 : 126, tres ? 48 : 62, { color: C.senal, peso: 17 })]];
  },
});

// ---------- Sonido ----------
const arcos = (x, yy, k = 3, s = 1, c = C.senal) => L(Array.from({ length: k }, (_, i) => { const r = 10 + i * 9; return `M${x + s * (4 + i * 8)} ${yy - r}Q${x + s * (10 + i * 12)} ${yy} ${x + s * (4 + i * 8)} ${yy + r}`; }).join(''), c, 5);
const onda = familia({
  id: 'onda',
  help: '`onda:3x1+6x3`: de 1 a 3 sonidos A, B, C dibujados como ondas: vibraciones que caben (2 a 9; más juntas = más agudo) y altura (1 floja, 2 mediana, 3 fuerte).',
  ejemplos: ['3x2', '3x2+8x2', '4x1+4x3', '2x2+5x2+9x2', '3x3+8x1', '5x1+5x2+5x3'],
  di: (d) => `${d.xs.length > 1 ? `${d.xs.length} ondas` : 'Una onda'} de sonido`,
  pinta(d) { const k = d.xs.length, u = 116, W = 440, x0 = k > 1 ? 62 : 14, w = W - x0 - 14; return [W, k * u + 8, d.xs.map((q, i) => { const cy = 4 + u * (i + 0.5), h = w / q.ciclos / 2, A = q.fuerza * 15; return [rect(x0, cy - 52, w, 104, p('#F2F6FF', 5), 8), L(`M${x0} ${cy}H${W - 14}`, C.gris, 3), L(`M${x0} ${cy}${Array.from({ length: q.ciclos }, () => `q${n(h / 2)} ${-2 * A} ${n(h)} 0t${n(h)} 0`).join('')}`, C.azul, 8), k > 1 ? chapa(LETRAS[i], 30, cy, 20) : '']; })]; },
});
const suena = familia({
  id: 'suena',
  help: 'Qué suena más grave o más agudo. `suena:golpear:20+50+80`: botellas con esa agua (en %) y una cuchara para darles; `suena:soplar:20+50+80`: las mismas, soplando por la boca (¡sale al revés!); `suena:cuerdas:3+5+8`, `suena:tubos:3+5+8` y `suena:regla:3+5+8`: cuerdas iguales, tubos o reglas que asoman de la mesa, de distinto largo (2 a 9). De 2 a 4, con letras; una sola (`suena:regla:8`), para las tarjetas de ordenar.',
  ejemplos: ['golpear:20+50+80', 'golpear:70+10', 'soplar:20+50+80', 'soplar:60+15', 'cuerdas:3+5+8', 'cuerdas:9+4', 'tubos:3+5+8', 'tubos:8+2+6+4', 'regla:3+8', 'regla:8+5+2'],
  di: (d) => { const k = d.xs.length, uno = k === 1; return ({ golpear: uno ? 'Una botella con agua y una cuchara para golpearla' : `${k} botellas iguales con distinta agua y una cuchara para golpearlas`, soplar: uno ? 'Una botella con agua; se sopla por la boca' : `${k} botellas iguales con distinta agua; se sopla por la boca`, cuerdas: uno ? 'Una cuerda estirada entre dos clavos' : `${k} cuerdas igual de gruesas y de distinto largo`, tubos: uno ? 'Un tubo; se sopla por arriba' : `${k} tubos de distinto largo; se sopla por arriba`, regla: uno ? 'Una regla que asoma de la mesa' : `${k} reglas iguales que asoman de la mesa más o menos` })[d.modo]; },
  pinta(d) {
    const k = d.xs.length, u = 104, W = Math.max(k * u + 20, 240), m = (W - k * u) / 2;
    if (d.modo === 'golpear' || d.modo === 'soplar') {
      const top = d.modo === 'soplar' ? 52 : 40;
      return [W + 30, 306 + (top - 40), [mesa(6, 250 + top - 40, W + 18, 12), d.xs.map((v, i) => { const x = m + u * (i + 0.5), y0 = 248 + top - 40, h = 1.32 * v; return [v > 0 && [rect(x - 32, y0 - h, 64, h, { fill: AGUA }), linea(x - 32, y0 - h, x + 32, y0 - h, 5, C.azul)], L(`M${x - 12} ${top}V${top + 26}Q${x - 32} ${top + 40} ${x - 32} ${top + 64}V${y0 - 6}Q${x - 32} ${y0} ${x - 26} ${y0}H${x + 26}Q${x + 32} ${y0} ${x + 32} ${y0 - 6}V${top + 64}Q${x + 32} ${top + 40} ${x + 12} ${top + 26}V${top}Z`, C.tinta, 6), d.modo === 'soplar' && L(`M${x - 50} ${top - 26}q18-12 34 0t34 0M${x - 42} ${top - 10}q12-7 22 0`, C.agua, 6), k > 1 && chapa(LETRAS[i], x, y0 + 36, 18)]; }), d.modo === 'golpear' && mover([L('M0 40V-56', C.tinta, 13), L('M0 40V-56', METAL, 5), elip(0, 52, 15, 21, p(METAL))], W + 2, 150, 1, 24)]];
    }
    if (d.modo === 'tubos') return [W, 292, [d.xs.map((v, i) => { const x = m + u * (i + 0.5), h = 34 + v * 19; return [L(`M${x - 48} 22q18-12 34 0t34 0`, C.agua, 6), rect(x - 20, 46, 40, h, p(C.lima), 5), elip(x, 46, 20, 7, p(C.tinta, 4)), L(`M${x - 9} 62V${46 + h - 12}`, '#E6F9C4', 6), k > 1 && chapa(LETRAS[i], x, 272, 18)]; })]];
    const r = 74;
    if (d.modo === 'cuerdas') return [440, k * r + 20, [rect(56, 6, 376, k * r + 8, p('#E8B878'), 10), d.xs.map((v, i) => { const cy = 10 + r * (i + 0.5), x2 = 100 + v * 34; return [k > 1 && chapa(LETRAS[i], 28, cy, 19), cable(`M92 ${cy}H${x2}`, '#fff', 4, 3), circ(92, cy, 11, p(C.rojo)), circ(x2, cy, 11, p(C.rojo))]; })]];
    return [440, k * r + 14, d.xs.map((v, i) => { const cy = 8 + r * (i + 0.5), x2 = 150 + v * 29; return [k > 1 && chapa(LETRAS[i], 24, cy, 19), P(`M52 ${cy + 8}H150V${cy + 26}H52Z`, p('#E8B878')), rect(66, cy - 8, x2 - 66, 15, p(C.amarillo), 3), P(`M84 ${cy - 26}H136V${cy - 9}H84Z`, p(C.azul)), L(`M${x2 + 12} ${cy - 20}q8 20 0 40M${x2 + 24} ${cy - 14}q5 14 0 28`, C.senal, 5)]; })];
  },
});
const telefono = familia({
  id: 'telefono',
  help: '`telefono:tenso+flojo+pillado`: de 1 a 3 teléfonos de vasos A, B, C con la cuerda tirante, floja o pellizcada con los dedos. ¿Con cuál se oye?',
  ejemplos: ['tenso', 'flojo+tenso', 'tenso+pillado', 'pillado+tenso+flojo'],
  di: (d) => `Teléfonos de vasos con la cuerda ${y(d.ks.map((k) => ({ tenso: 'tirante', flojo: 'floja', pillado: 'tirante, pero pellizcada' })[k]))}`,
  pinta(d) {
    const k = d.ks.length, u = 124, vaso = (x, cy, s) => mover([P('M-26-22L26-32V32L-26 22Z', p(C.naranja)), elip(26 * 1, 0, 10, 32, p('#FFE0C2'))], x, cy, 1, s > 0 ? 0 : 180);
    return [506, k * u + 14, d.ks.map((q, i) => { const cy = 12 + u * (i + 0.5), x1 = 116, x2 = 382; return [q === 'flojo' ? cable(`M${x1} ${cy}Q249 ${cy + 100} ${x2} ${cy}`, '#fff', 4, 3) : cable(`M${x1} ${cy}H${x2}`, '#fff', 4, 3), vaso(x1 - 26, cy, -1), vaso(x2 + 26, cy, 1), arcos(46, cy, 3, -1, C.senal), duda(480, cy, 21), q === 'pillado' && mano(249, cy - 16, 0.95), k > 1 ? chapa(LETRAS[i], 249, q === 'flojo' ? cy - 6 : cy + 34, 17) : '']; })];
  },
});

// ---------- Plantas: experimento justo ----------
/** Una hoja en (x, y) que sale hacia la derecha (s = 1) o la izquierda (s = -1). */
const hojita = (x, yy, s, k, c, d = 'M0 0C6-20 30-22 42-10C32 6 12 10 0 0Z') => mover(P(d, p(c, 4)), x, yy, k).replace('scale(', `scale(${s} 1) scale(`);
const PLANTA = {
  sana: () => [L('M0 0V-84', C.verdeOsc, 8), hojita(0, -18, 1, 1.01, C.verde), hojita(0, -34, -1, 1.05, C.verde), hojita(0, -54, 1, 1.01, C.verde), hojita(0, -68, -1, 0.9, C.verde), P('M0-80C-20-90-16-112 0-116C16-112 20-90 0-80Z', p(C.lima, 4))],
  pequena: () => [L('M0 0V-34', C.verdeOsc, 7), hojita(0, -14, 1, 0.55, '#9CCB62'), hojita(0, -22, -1, 0.55, '#9CCB62'), P('M0-32C-10-37-8-48 0-50C8-48 10-37 0-32Z', p(C.lima, 4))],
  palida: () => [L('M0 0Q-14-50 6-84T26-122', '#C9CF6A', 6), hojita(-6, -44, -1, 0.45, '#F2EFA6'), hojita(6, -84, 1, 0.45, '#F2EFA6'), hojita(20, -108, -1, 0.4, '#F2EFA6')],
  mustia: () => [L('M0 0Q-2-50 14-62T44-34', C.marron, 7), [[2, -38, -1, 0.8], [16, -62, 1, 0.8], [44, -36, 1, 0.75]].map(([a, b, s, k]) => hojita(a, b, s, k, '#C79A5B', 'M0 0C10 6 20 24 14 40C2 32-6 14 0 0Z'))],
  joven: () => [L('M0 0V-54', C.verdeOsc, 7), hojita(0, -22, 1, 0.75, C.verde), hojita(0, -34, -1, 0.75, C.verde), P('M0-50C-12-56-10-70 0-73C10-70 12-56 0-50Z', p(C.lima, 4))],
};
const macetas = familia({
  id: 'macetas',
  help: '`macetas:sol-agua+oscuro-agua+sol-seca`: de 1 a 4 plantas iguales A, B, C, D con luz (`sol` u `oscuro`, dentro de un armario), riego (`agua` o `seca`) y, si se quiere, suelo (`tierra` o `arena`: `sol-agua-arena`). Sirve para el experimento justo: solo dos macetas que cambian en UNA cosa dejan saber por qué. `:resuelto` = a las tres semanas.',
  ejemplos: ['sol-agua', 'sol-agua+oscuro-agua', 'sol-agua+sol-seca', 'sol-agua+oscuro-agua+sol-seca', 'sol-agua+oscuro-seca+oscuro-agua', 'sol-agua-tierra+sol-agua-arena+oscuro-agua-arena', 'sol-agua+oscuro-agua:resuelto', 'sol-agua+oscuro-agua+sol-seca:resuelto', 'sol-agua-arena+sol-agua+sol-seca+oscuro-agua:resuelto'],
  di: (d) => `${d.xs.length > 1 ? 'Plantas iguales' : 'Una planta'}: ${d.xs.map((q) => `${q.luz === 'sol' ? 'al sol' : 'a oscuras'} y ${q.riego === 'agua' ? 'con agua' : 'sin agua'}${q.suelo === 'arena' ? ', en arena' : ''}`).join('; ')}`,
  pinta(d) {
    const k = d.xs.length, u = 148, W = Math.max(k * u + 8, 200), m = (W - k * u) / 2;
    return [W, k > 1 ? 306 : 266, d.xs.map((q, i) => {
      const x = m + u * (i + 0.5), o = q.luz === 'oscuro', seco = q.riego === 'seca';
      return [rect(x - 68, 4, 136, 252, p(o ? '#3B3566' : '#EAF7FF', 5), 10), o ? L(`M${x - 40} 22H${x + 40}`, C.tinta, 7) : sol(x - 27, 45, 15, 8), mover(PLANTA[d.resuelto ? q.fin : 'joven'](), x + (d.resuelto && q.fin === 'mustia' ? -14 : -4), 188), P(`M${x - 34} 186H${x + 34}L${x + 26} 244H${x - 26}Z`, p('#D9774B')), P(`M${x - 34} 188H${x + 34}Q${x + 26} 176 ${x} 176T${x - 34} 188Z`, p(q.suelo === 'arena' ? '#F2D27A' : '#7A4A2B', 4)), rect(x - 40, 186, 80, 13, p('#E8895C'), 3),
        gota(x + 46, 46, 0.62), seco && L(`M${x + 28} 28l36 38M${x + 64} 28l-36 38`, C.senal, 7), k > 1 ? chapa(LETRAS[i], x, 282, 19) : ''];
    })];
  },
});

// ---------- Cosas y aparatos ----------
const objeto = {
  id: 'objeto',
  help: `\`objeto:clavo\`: una sola cosa, para poner cuatro dibujos como opciones («¿Cuál flota?», «¿Cuál atrae el imán?»). Son las mismas de \`tanque:\`, \`imanes:cerca:\` y \`electrico:\`; de qué es y qué le pasa a cada una: \`node tools/images/respuesta.mjs objeto:clavo\`. Hay: ${lista(COSAS)}.`,
  list: () => Object.keys(COSAS), names: (k) => COSAS[k]?.nombre ?? k, respuesta: (k) => FISICA.objeto(k).texto,
  render(k) { FISICA.objeto(k); return lamina(120, 120, pon(k, 60, 60, 108)); },
};
const TINTE = { azul: '#7FD0F5', rojo: '#FF8A80', verde: '#A6E08A', amarillo: '#FFE27A', morado: '#C9B3FF', vacio: null };
const agua = (d, t) => t && P(d, { fill: t });
/** Aparatos centrados en (0, 0), en un cuadro de 120 × 160. `t` = color del líquido o null. */
const APARATOS = {
  matraz: ['matraz (cónico)', (t) => [agua('M-31 24H31L48 62Q50 70 42 70H-42Q-50 70-48 62Z', t), t && linea(-31, 24, 31, 24, 4), L('M-16-70V-26L-48 60Q-52 70-42 70H42Q52 70 48 60L16-26V-70M-23-70H23', C.tinta, 7), L('M26 40h10M20 22h9', C.tinta, 4)]],
  redondo: ['matraz redondo', (t) => [agua('M-46 26A47 47 0 0 0 46 26Z', t), t && linea(-46, 26, 46, 26, 4), L('M-14-70V-18A47 47 0 1 0 14-18V-70M-21-70H21', C.tinta, 7), L('M-28 30q4 16 18 22', '#fff', 6)]],
  probeta: ['probeta', (t) => [agua('M-20 0H20V62H-20Z', t), t && linea(-20, 0, 20, 0, 4), L('M-30-74H-20V62H20V-74', C.tinta, 7), L('M20-54h-14M20-36h-20M20-18h-14M20 0h-20M20 18h-14M20 36h-20', C.tinta, 4), rect(-38, 62, 76, 14, p(C.morado), 4)]],
  vaso: ['vaso de precipitados', (t) => [agua('M-40 6H40V70H-40Z', t), t && linea(-40, 6, 40, 6, 4), L('M-54-58L-40-46V64Q-40 70-34 70H34Q40 70 40 64V-56', C.tinta, 7), L('M40 40h-22M40 22h-14M40 4h-22M40-14h-14M40-32h-22', C.tinta, 4)]],
  tubo: ['tubo de ensayo', (t) => [agua('M-18-6H18V52A18 18 0 0 1-18 52Z', t), t && linea(-18, -6, 18, -6, 4), L('M-18-72V52A18 18 0 0 0 18 52V-72M-26-72H26', C.tinta, 7), L('M-7-56V-20', '#CFEFFF', 6)]],
  gradilla: ['gradilla con tubos', (t) => [[-34, 0, 34].map((x) => [agua(`M${x - 11} 0H${x + 11}V34A11 11 0 0 1${x - 11} 34Z`, t), L(`M${x - 11}-48V34A11 11 0 0 0${x + 11} 34V-48`, C.tinta, 6)]), P('M-58-26H58V-10H-58ZM-58 50H58V64H-58Z', p('#E8B878')), L('M-52-26V64M52-26V64', C.tinta, 6)]],
  cuentagotas: ['cuentagotas', (t) => [agua('M-10 10H10V30L4 48H-4L-10 30Z', t), P('M-13-26C-28-40-22-74 0-74S28-40 13-26Z', p(C.rojo)), L('M-11-24V30L-4 54H4L11 30V-24Z', C.tinta, 6), P('M0 58c6 8 8 11 8 14a8 8 0 0 1-16 0c0-3 2-6 8-14Z', p(t ?? C.agua, 4))]],
  embudo: ['embudo', () => [P('M-52-46H52L11 12V66H-11V12Z', p('#E3E7F2', 6)), elip(0, -46, 52, 12, p('#fff', 5))]],
  filtro: ['embudo con papel de filtro', () => [P('M-56-40H56L11 18V68H-11V18Z', p('#D6DBEE', 6)), P('M-44-62L0-46L44-62L4 4H-4Z', p('#fff', 5)), L('M0-46V0M-22-54L-2-2M22-54L2-2', C.grisOsc, 3)]],
  varilla: ['varilla para remover, en un vaso', (t) => [agua('M-36 0H36V66H-36Z', t), t && linea(-36, 0, 36, 0, 4), cable('M-18 54L38-70', '#DDF4FF', 7, 4), L('M-36-34V60Q-36 66-30 66H30Q36 66 36 60V-34', C.tinta, 7)]],
  pinzas: ['pinzas', () => [P('M-10-68H10V-46Q20 10 12 66L4 68Q4 10 0-24Q-4 10-4 68L-12 66Q-20 10-10-46Z', p(METAL)), L('M-8-46H8', C.tinta, 4)]],
  placa: ['placa de Petri', (t) => [P('M-54 0V22Q-54 40 0 40T54 22V0Z', p('#D6F0FF')), elip(0, 0, 54, 20, p(VIDRIO)), elip(0, 2, 42, 13, { fill: t ?? '#F6E3B8' }), circ(-14, 0, 5, p(C.verde, 3)), circ(8, 5, 4, p(C.rosa, 3)), circ(20, -2, 5, p(C.verde, 3))]],
  gafas: ['gafas de protección', () => [L('M-52-8Q-64-14-62-30M52-8Q64-14 62-30', C.tinta, 9), P('M-54-20Q-54-30-44-30H44Q54-30 54-20V6Q54 24 36 24H18Q8 24 0 10Q-8 24-18 24H-36Q-54 24-54 6Z', p('#CFEFFF', 8)), L('M-36-14L-20-22M12-12L28-20', '#fff', 7)]],
  guantes: ['guantes', () => [[-30, 30].map((x) => mover([P('M-20 40V0L-28-24Q-26-34-18-30L-10-10V-44Q-4-52 2-44V-12V-50Q8-58 14-50V-10L18-36Q26-42 28-32V4Q28 26 20 40Z', p(C.agua)), rect(-24, 38, 48, 16, p(C.azul), 4)], x, 0, 0.95).replace('scale(', `scale(${x < 0 ? 1 : -1} 1) scale(`))]],
  bata: ['bata de laboratorio', () => [P('M-22-62L-50-44L-60 20L-42 26L-36-8V66H36V-8L42 26L60 20L50-44L22-62L0-40Z', p('#fff', 6)), L('M0-40V66M-22-62L-6-20L0-26M22-62L6-20L0-26', C.tinta, 5), rect(10, 14, 18, 18, p('#fff', 4), 2), circ(-6, 6, 3, { fill: C.tinta }), circ(-6, 28, 3, { fill: C.tinta })]],
  lupa: ['lupa', () => [L('M20 22L50 60', C.tinta, 21), L('M20 22L50 60', C.rojo, 11), circ(-8, -16, 42, p('#D6F3FF', 9)), L('M-32-22q6-16 22-20', '#fff', 7)]],
  soporte: ['soporte con pinza', () => [rect(-50, 58, 88, 14, p(C.grisOsc), 4), L('M-32 58V-72', C.tinta, 13), L('M-32 58V-72', METAL, 5), L('M-32-22H16', C.tinta, 13), L('M-32-22H16', METAL, 5), circ(-32, -22, 9, p(C.rojo)), P('M16-32H30M16-12H30', p('none', 8)), L('M14-52V12A9 9 0 0 0 32 12V-52', C.tinta, 6)]],
  mortero: ['mortero', () => [L('M14 4L44-64', C.tinta, 23), L('M14 4L44-64', '#F1E6D2', 13), P('M-50-10H50Q46 44 20 50V62H-20V50Q-46 44-50-10Z', p('#E9DCC2', 6)), elip(0, -10, 50, 12, p('#C9B48E', 5)), L('M20-10L30-32', C.tinta, 23), L('M19-8L31-34', '#F1E6D2', 13)]],
  espatula: ['espátula', () => mover([P('M-9-70H9V-34L5-26V24Q18 30 16 66H-16Q-18 30-5 24V-26L-9-34Z', p(METAL))], 0, 0, 1, 25)],
  jeringa: ['jeringa sin aguja', (t) => mover([agua('M-15-4H15V34H-15Z', t), rect(-5, -72, 10, 56, p(METAL)), rect(-20, -80, 40, 9, p(METAL), 3), rect(-15, -16, 30, 12, p(C.negro)), L('M-26-32H26M-15-32V34L-6 46V64H6V46L15 34V-32', C.tinta, 6), L('M15-2h-10M15 12h-10M15 26h-10', C.tinta, 4)], 0, 4, 1, 35)],
  frasco: ['frasco con etiqueta', (t) => [agua('M-36-8H36V68H-36Z', t), t && linea(-36, -8, 36, -8, 4), rect(-20, -74, 40, 18, p(C.rojo), 4), L('M-14-56V-44Q-36-36-36-18V62Q-36 70-28 70H28Q36 70 36 62V-18Q36-36 14-44V-56', C.tinta, 7), rect(-26, 8, 52, 38, p('#fff', 4), 3), L('M-16 20H16M-16 33H6', C.grisOsc, 4)]],
  microscopio: ['microscopio', () => mover(MICRO(), -2, 9, 0.35)],
  cronometro: ['cronómetro', () => [rect(-9, -68, 18, 34, p(METAL), 3), mover(rect(-8, -14, 16, 26, p(METAL), 3), 41, -34, 1, 43), circ(0, 10, 50, p(C.amarillo, 7)), circ(0, 10, 37, p('#fff', 5)), L('M0-20v6M30 10h-6M0 40v-6M-30 10h6', C.tinta, 5), L('M0 10L16-10', C.senal, 7), circ(0, 10, 5, { fill: C.tinta })]],
  termometro: ['termómetro', () => [P('M-13-62A13 13 0 0 1 13-62V26A25 25 0 1 1-13 26Z', p('#fff', 7)), circ(0, 46, 14, { fill: C.rojo }), L('M0 46V-14', C.rojo, 10), L('M24-54h12M24-34h12M24-14h12M24 6h12', C.tinta, 5)]],
  balanza: ['balanza', () => [rect(-44, 58, 88, 14, p(C.morado), 4), L('M0 58V-50', C.tinta, 15), L('M0 58V-50', METAL, 6), L('M-50-46H50', C.tinta, 15), L('M-50-46H50', METAL, 6), circ(0, -48, 9, p(C.dorado)), [-46, 46].map((x) => [L(`M${x}-44L${x - 20} 4M${x}-44L${x + 20} 4`, C.tinta, 4), P(`M${x - 25} 4H${x + 25}Q${x + 18} 24 ${x} 24T${x - 25} 4Z`, p(C.dorado))])]],
  iman: ['imán', () => [P('M-46 60V-4A46 46 0 0 1 46-4V60H18V-4A18 18 0 0 0-18-4V60Z', p(C.rojo, 7)), P('M-46 36H-18V60H-46ZM18 36H46V60H18Z', p(METAL, 6))]],
  dinamometro: ['dinamómetro', () => [L('M0-74V-60M0 44V58Q0 72 12 68', C.tinta, 6), circ(0, -70, 8, p('none', 6)), rect(-19, -58, 38, 102, p('#EAF7FF', 6), 6), L('M0-54V-46l-8 5l16 8l-16 8l16 8l-8 5V-6', C.grisOsc, 4), rect(-9, -8, 18, 6, { fill: C.senal }), L('M19-34h-9M19-14h-9M19 6h-9M19 26h-9', C.tinta, 4)]],
};
/** Microscopio de perfil, en 420 × 420 (centrado en 0, 0); el diagrama lo usa entero. */
function MICRO() {
  return [P('M-130 200V176Q-130 160-114 160H110Q130 160 130 180V200Z', p(C.azul, 8)), P('M40 162Q120 120 104 20Q92-50 20-70L34-112Q140-90 154 20Q164 120 104 162Z', p(C.azul, 8)), rect(-120, 70, 190, 22, p(C.negro, 8), 5), rect(-74, 58, 90, 12, p(C.celeste, 6), 2), rect(-52, 118, 50, 26, p(C.amarillo, 7), 6), P('M-42 118L-50 96H-4L-12 118Z', { fill: RAYO }), mover([rect(-28, -120, 56, 176, p('#fff', 8), 8), rect(-22, -176, 44, 58, p(C.negro, 8), 6), rect(-30, 52, 60, 24, p(C.azul, 8), 6), P('M-13 76H13L9 118H-9Z', p(METAL, 7))], -30, -76, 1, 0), circ(116, 56, 25, p(C.dorado, 8)), circ(116, 56, 9, p(C.tinta, 0))];
}
const aparato = {
  id: 'aparato',
  help: `Aparatos de laboratorio, del mismo trazo. \`aparato:matraz\`, con el color del líquido si se quiere (\`aparato:matraz:rojo\`; ${lista(TINTE)}), o de 2 a 4 con letras A, B, C, D (\`aparato:matraz+probeta+vaso+tubo\`). Hay: ${Object.entries(APARATOS).map(([k, v]) => `\`${k}\` (${v[0]})`).join(', ')}. Mechero no hay, a propósito.`,
  list: () => [...Object.keys(APARATOS), 'matraz:rojo', 'matraz+probeta', 'vaso+matraz+probeta', 'tubo+cuentagotas+embudo+probeta', 'gafas+guantes+bata+lupa', 'cronometro+termometro+balanza+probeta'],
  names: (q) => y(q.split(':')[0].split('+').map((k) => APARATOS[k]?.[0] ?? k)),
  render(q) {
    const [ks, t = 'azul', ...z] = q.split(':'), xs = ks.split('+'); for (const k of xs) if (!Object.hasOwn(APARATOS, k)) fallo('aparato', q, `no hay ningún aparato «${k}». Hay: ${lista(APARATOS)}`);
    if (!Object.hasOwn(TINTE, t) || z.length) fallo('aparato', q, `el color es uno de ${lista(TINTE)}`); if (xs.length > 4 || new Set(xs).size !== xs.length) fallo('aparato', q, 'de 1 a 4 aparatos, sin repetir');
    if (xs.length === 1) return lamina(150, 170, mover(APARATOS[xs[0]][1](TINTE[t]), 75, 85)); const u = 142;
    return lamina(xs.length * u + 6, 222, xs.map((k, i) => { const x = 3 + u * (i + 0.5); return [mover(APARATOS[k][1](TINTE[t]), x, 86), chapa(LETRAS[i], x, 196, 20)]; }));
  },
};
const microscopio = diagrama({
  id: 'microscopio', nombre: 'Microscopio', w: 420, h: 472,
  partes: {
    ocular: ['ocular', 202, 38, 62, 96], tubo: ['tubo', 208, 130, 62, 96], objetivo: ['objetivo', 170, 284, 268, 110], platina: ['platina', 92, 343, 268, 90], preparacion: ['preparación', 140, 324, 300, 110], luz: ['luz', 160, 394, 262, 120], enfoque: ['tornillo de enfoque', 351, 318, 90, 74], brazo: ['brazo', 346, 226, 60, 90], base: ['base', 290, 452, 110, 126],
  },
  dibuja: () => mover(MICRO(), 210, 262),
});
const SIGNO = {
  inflamable: ['inflamable: arde con facilidad', () => [P('M0-44C10-24 34-10 34 16C34 40 18 50 0 50S-34 40-34 16C-34 2-24-8-20-20C-14-14-12-8-8-6C-10-22-8-34 0-44Z', { fill: C.tinta }), P('M2 6C10 16 16 22 16 32C16 42 8 46 0 46S-16 42-16 32C-16 24-8 18 2 6Z', { fill: '#fff' }), L('M-36 58H36', C.tinta, 8)]],
  corrosivo: ['corrosivo: se come la piel y los metales', () => [mover([rect(-34, -9, 52, 18, { fill: C.tinta }, 4)], -20, -34, 1, 22), mover([rect(-18, -9, 52, 18, { fill: C.tinta }, 4)], 20, -34, 1, -22), L('M0-18v5M-12-14v5M14-14v5M-4 0v6M8 0v6', C.tinta, 7), P('M-52 44H-24Q-20 26-10 28T8 28T22 44H52V54H-52Z', { fill: C.tinta }), P('M-22 14C-12 4 4 8 24 12L44 4L48 14L26 26Q0 30-22 24Z', { fill: C.tinta })]],
  toxico: ['tóxico: puede envenenar', () => [P('M0-48C-26-48-34-30-32-14C-31-4-24 0-20 4V16H20V4C24 0 31-4 32-14C34-30 26-48 0-48Z', { fill: C.tinta }), circ(-13, -16, 8, { fill: '#fff' }), circ(13, -16, 8, { fill: '#fff' }), P('M0-8l5 9h-10Z', { fill: '#fff' }), L('M-10 6v9M0 6v9M10 6v9', '#fff', 4), L('M-36 26L36 50M36 26L-36 50', C.tinta, 11)]],
  irritante: ['irritante: puede dar picor o irritar', () => [P('M-11-46H11L6 18H-6Z', { fill: C.tinta }), circ(0, 38, 11, { fill: C.tinta })]],
  ambiente: ['peligroso para el medio ambiente', () => [L('M-26 46V-6M-26 14L-44-8M-26 2L-8-22M-26-6L-34-30', C.tinta, 9), P('M-4 34Q18 14 38 32L52 22V48L38 38Q18 54-4 34Z', { fill: C.tinta }), circ(10, 31, 3.5, { fill: '#fff' }), L('M-56 50H-8', C.tinta, 7)]],
};
const peligro = {
  id: 'peligro',
  help: `Los rombos de peligro que llevan los botes, dibujados por nosotros: \`peligro:<signo>\`. Signos: ${Object.entries(SIGNO).map(([k, v]) => `\`${k}\` (${v[0]})`).join(', ')}. Para preguntar qué se hace al verlo en casa: no tocar y avisar a una persona adulta.`,
  list: () => Object.keys(SIGNO), names: (k) => SIGNO[k]?.[0] ?? k,
  render(k) { if (!Object.hasOwn(SIGNO, k)) fallo('peligro', k, `no hay ese signo. Hay: ${lista(SIGNO)}`); return lamina(240, 240, [P('M120 17L223 120L120 223L17 120Z', p('#fff', 26)), P('M120 17L223 120L120 223L17 120Z', p('#fff', 14, '#E2231A')), mover(SIGNO[k][1](), 120, 116, 0.98)]); },
};

export const familias = [luz, espejo, espejos, focos, onda, suena, telefono, macetas, objeto, aparato, microscopio, peligro];
