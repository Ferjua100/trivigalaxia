// TriviGalaxia · Arte — CRUCIGRAMAS. Caja de dibujo de los mapas (docs/CRUCIGRAMAS.md, apartado «Arte»).
//
// Cada mapa es un lienzo de 2400 × 1240 unidades con cuatro zonas de 600. Un mapa se compone de:
//   · una lámina fija (un solo <svg> que se pinta una vez), y
//   · figuras sueltas que se mueven: cada una es su propio <svg>, colocado en tanto por ciento encima de la lámina, y la animación
//     mueve ese <svg> entero (transform y opacity). Así el navegador solo desplaza capas ya pintadas y no vuelve a dibujar el mapa.
//
//   const k = kit(defs());
//   k.pinta(nodos)                                    → añade a la lámina
//   k.figura([x, y, ancho, alto], nodos, 'cru-mece')  → figura con movimiento, dibujada en las MISMAS coordenadas del mapa
//   k.foto('#A9A0DC', '#EFC3A8', '#9CC45A')           → el fondo es la ilustración del mapa (/img/crucigramas/<id>.webp); de arriba abajo, sus colores
//                                                       mientras llega. k.sello('castillo', …) hace lo mismo con la estampa
//
// Reglas del dibujo: luz arriba a la izquierda, contorno del mismo tono (nunca negro), lejos = sin contorno y con el color del
// cielo, cerca = contorno y más contraste. Nada de filtros. Ningún atributo style (CSP).
import { el, g, P, C, E, R, f, stroke, tint, shade, ink, mix, rng, starD, spark, eye, root, sparkD } from '../core.js';
import { imagen } from './imagen.js';
export { el, g, P, C, E, R, f, stroke, tint, shade, ink, mix, rng, starD, spark, eye, root, sparkD };
export const W = 2400, H = 1240, ZONE_W = W / 4;

/** Camino suave que pasa por todos los puntos ([[x, y], …]): devuelve los tramos cúbicos. */
function curves(pts, t = 0.5) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    const s = t * 0.2;
    out.push([p1, [p1[0] + (p2[0] - p0[0]) * s, p1[1] + (p2[1] - p0[1]) * s], [p2[0] - (p3[0] - p1[0]) * s, p2[1] - (p3[1] - p1[1]) * s], p2]);
  }
  return out;
}
/** Atributo d de una curva suave por los puntos. t = 1 redondea más; 0 = recta. */
export function smooth(pts, t = 1) {
  return `M${f(pts[0][0])} ${f(pts[0][1])}` + curves(pts, t).map(([, a, b, c]) => `C${f(a[0])} ${f(a[1])} ${f(b[0])} ${f(b[1])} ${f(c[0])} ${f(c[1])}`).join('');
}
/** Puntos cada `step` unidades a lo largo de la curva: [{ x, y, a (grados), n }]. */
export function along(pts, step, t = 1, from = 0) {
  const out = []; let carry = from, prev = pts[0], n = 0;
  for (const [a, b, c, d] of curves(pts, t)) {
    for (let i = 1; i <= 40; i++) {
      const u = i / 40, v = 1 - u;
      const p = [0, 1].map((k) => v * v * v * a[k] + 3 * v * v * u * b[k] + 3 * v * u * u * c[k] + u * u * u * d[k]);
      const len = Math.hypot(p[0] - prev[0], p[1] - prev[1]);
      if (len && (carry -= len) <= 0) { out.push({ x: p[0], y: p[1], a: Math.atan2(p[1] - prev[1], p[0] - prev[0]) * 180 / Math.PI, n: n++ }); carry += step; }
      prev = p;
    }
  }
  return out;
}

/** Curva cerrada y suave por los puntos. */
export function blob(pts) {
  const n = pts.length, at = (i) => pts[(i + n) % n];
  return `M${f(pts[0][0])} ${f(pts[0][1])}` + pts.map((p, i) => {
    const p0 = at(i - 1), p2 = at(i + 1), p3 = at(i + 2);
    return `C${f(p[0] + (p2[0] - p0[0]) / 6)} ${f(p[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p[0]) / 6)} ${f(p2[1] - (p3[1] - p[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }).join('') + 'Z';
}
/** Mancha de terreno: un óvalo irregular, siempre el mismo para la misma semilla. */
export function spot(cx, cy, rx, ry, seed = 1, wob = 0.16) {
  const q = rng(`m${seed}`), pts = [];
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2, r = 1 + q.r(-wob, wob); pts.push([cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r]); }
  return blob(pts);
}
/** Muchas piezas iguales (adoquines, traviesas, tablas) en UN solo trazo: rectángulos girados [x, y, ángulo, ancho, alto]. */
export function tiles(list, r = 0) {
  return list.map(([x, y, a, w, h]) => {
    const c = Math.cos(a * Math.PI / 180), s = Math.sin(a * Math.PI / 180), p = (u, v) => `${f(x + u * c - v * s)} ${f(y + u * s + v * c)}`, W2 = w / 2, H2 = h / 2;
    if (!r) return `M${p(-W2, -H2)}L${p(W2, -H2)}L${p(W2, H2)}L${p(-W2, H2)}Z`;
    return `M${p(-W2 + r, -H2)}L${p(W2 - r, -H2)}Q${p(W2, -H2)} ${p(W2, -H2 + r)}L${p(W2, H2 - r)}Q${p(W2, H2)} ${p(W2 - r, H2)}L${p(-W2 + r, H2)}Q${p(-W2, H2)} ${p(-W2, H2 - r)}L${p(-W2, -H2 + r)}Q${p(-W2, -H2)} ${p(-W2 + r, -H2)}Z`;
  }).join('');
}
/** Desplaza un punto de along() hacia un lado del camino. */
export const side = ({ x, y, a }, v, u = 0) => { const r = a * Math.PI / 180; return [x - Math.sin(r) * v + Math.cos(r) * u, y + Math.cos(r) * v + Math.sin(r) * u]; };

export function kit(d) {
  const lamina = [], figuras = [], cache = new Map();
  const memo = (key, make) => { if (!cache.has(key)) cache.set(key, make()); return cache.get(key); };
  const k = {
    d, lamina, figuras, smooth, along, blob, spot, tiles, side,
    pinta(...nodes) { lamina.push(...nodes); return k; },
    fondo: null,
    foto(...tonos) { k.fondo = tonos; return k; },
    sello(id, ...tonos) { lamina.push(R(0, 0, 300, 380, 0, d.lin(tonos.map((c, i) => [i / (tonos.length - 1), c]))), imagen(`s-${id}`, { width: 300, height: 380, preserveAspectRatio: 'xMidYMid slice' })); return k; },
    /** Figura con movimiento propio. caja = [x, y, ancho, alto] en unidades del mapa. o: { origen: 'x% y%', dl: retraso s, dur: s, ...variables } */
    figura(caja, nodes, cls = '', o = {}) { figuras.push({ caja, nodes, cls, o }); return k; },

    // ── rellenos con volumen (se reutilizan: un degradado por color) ──
    v: (c, a = 0.2, b = 0.18) => memo(`v${c}${a}${b}`, () => d.lin([[0, tint(c, a)], [0.5, c], [1, shade(c, b)]])),
    h: (c, a = 0.28, b = 0.26) => memo(`h${c}${a}${b}`, () => d.lin([[0, shade(c, b * 0.5)], [0.28, tint(c, a)], [0.6, c], [1, shade(c, b)]], 0, 0, 1, 0)),
    r: (c, a = 0.38, b = 0.24) => memo(`r${c}${a}${b}`, () => d.rad([[0, tint(c, a)], [0.55, c], [1, shade(c, b)]])),
    /** Dos colores en vertical (de arriba abajo), con opacidad si se da. */
    vv: (c1, c2, o1 = 1, o2 = 1) => memo(`w${c1}${c2}${o1}${o2}`, () => d.lin([[0, c1, o1], [1, c2, o2]])),
    /** Contorno del mismo tono. */
    o: (c, w = 4, more) => stroke(ink(c, 0.46), w, more),

    // ── luz y sombra ──
    halo: (x, y, r, c = '#FFE9A8', op = 0.8, cls) => C(x, y, r, memo(`g${c}`, () => d.rad([[0, c, 1], [0.35, c, 0.55], [0.7, c, 0.15], [1, c, 0]], 0.5, 0.5, 0.5)), { opacity: op, class: cls }),
    sombra: (x, y, rx, ry = rx * 0.2, op = 0.24, c = '#12142E') => E(x, y, rx, ry, c, { opacity: op }),

    // ── piezas de construcción ──
    caja: (x, y, w, h, c, { r = 8, o = 4, luz = true, fill } = {}) => [
      R(x, y, w, h, r, fill ?? k.v(c), o ? k.o(c, o) : null),
      luz ? P(`M${f(x + r + 3)} ${f(y + o + 2)}H${f(x + w - r - 3)}`, null, stroke('#FFFFFF', Math.max(2, o * 0.8), { opacity: 0.4 })) : null,
    ],
    pol: (dd, c, { o = 4, fill } = {}) => P(dd, fill ?? k.v(c), o ? k.o(c, o) : null),
    /** Ventana con marco, cristal, reflejo y alféizar. luz: encendida. arco: medio punto. */
    ventana(x, y, w, h, { marco = '#FFF6E6', luz = false, arco = false, cruz = true, poyo = true, vidrio } = {}) {
      const c = vidrio ?? (luz ? '#FFD977' : '#8FD3F0'), D = arco ? `M${x} ${y + h}V${y + w / 2}A${w / 2} ${w / 2} 0 0 1 ${x + w} ${y + w / 2}V${y + h}Z` : `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
      return [
        P(D, luz ? k.vv('#FFF3B8', '#FFB84A') : k.vv(tint(c, 0.45), shade(c, 0.12)), stroke(ink(marco, 0.5), 11)),
        P(D, null, { stroke: marco, 'stroke-width': 6, 'stroke-linejoin': 'round' }),
        cruz ? P(`M${x + w / 2} ${y + 3}V${y + h}M${x} ${y + h * (arco ? 0.55 : 0.45)}H${x + w}`, null, stroke(marco, 4)) : null,
        luz ? null : P(`M${f(x + w * 0.16)} ${f(y + h * 0.36)}L${f(x + w * 0.4)} ${f(y + h * 0.12)}`, null, stroke('#FFFFFF', 5, { opacity: 0.75 })),
        poyo ? R(x - 8, y + h - 1, w + 16, 9, 4, k.v(marco), k.o(marco, 3)) : null,
      ];
    },
    /** Toldo de rayas con ondas. */
    toldo(x, y, w, h, c1, c2 = '#FFF8EC', n = 6) {
      const s = w / n, out = [];
      for (let i = 0; i < n; i++) out.push(P(`M${f(x + i * s)} ${y}H${f(x + (i + 1) * s)}V${y + h}A${f(s / 2)} ${f(s * 0.42)} 0 0 1 ${f(x + i * s)} ${y + h}Z`, i % 2 ? c2 : k.v(c1, 0.25, 0.1)));
      return [
        g({ transform: 'translate(0 9)', opacity: 0.22 }, [P(`M${x + 4} ${y + h}H${x + w - 4}V${y + h + s * 0.4}H${x + 4}Z`, '#1B1638')]),
        ...out,
        P(Array.from({ length: n }, (_, i) => `M${f(x + i * s)} ${y + h}A${f(s / 2)} ${f(s * 0.42)} 0 0 0 ${f(x + (i + 1) * s)} ${y + h}`).join('') + `M${x} ${y + h}V${y}H${x + w}V${y + h}`, null, k.o(c1, 4)),
        P(`M${x + 6} ${y + 6}H${x + w - 6}`, null, stroke('#FFFFFF', 4, { opacity: 0.5 })),
      ];
    },
    puerta(x, y, w, h, c, { arco = false, pomo = '#FFD166', cristal = false } = {}) {
      const D = arco ? `M${x} ${y + h}V${y + w / 2}A${w / 2} ${w / 2} 0 0 1 ${x + w} ${y + w / 2}V${y + h}Z` : `M${x} ${y + h}V${y + 6}Q${x} ${y} ${x + 6} ${y}H${x + w - 6}Q${x + w} ${y} ${x + w} ${y + 6}V${y + h}Z`;
      const m = w * 0.18;
      return [
        P(D, k.v(c), k.o(c, 5)),
        cristal ? R(x + m, y + m + (arco ? w * 0.16 : 0), w - 2 * m, h * 0.42, 6, k.vv('#D8F4FF', '#8CCBEA'), k.o(c, 3))
          : [R(x + m, y + m + (arco ? w * 0.16 : 0), w - 2 * m, h * 0.28, 5, shade(c, 0.14), { opacity: 0.8 }), R(x + m, y + h * 0.58, w - 2 * m, h * 0.3, 5, shade(c, 0.14), { opacity: 0.8 })],
        C(x + w - m * 0.8, y + h * 0.56, Math.max(3, w * 0.06), pomo, k.o(pomo, 2)),
      ];
    },
    /** Guirnalda de luces o de banderines entre dos puntos. */
    guirnalda(x1, y1, x2, y2, { n = 9, cae = 50, cs = ['#FFD166', '#FF6B8A', '#5AD1F0', '#7CF5C4'], modo = 'luz', cable = '#4A3B63' } = {}) {
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2 + cae * 2, out = [P(`M${x1} ${y1}Q${f(mx)} ${f(my)} ${x2} ${y2}`, null, stroke(cable, 3))];
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n, u = 1 - t, x = u * u * x1 + 2 * u * t * mx + t * t * x2, y = u * u * y1 + 2 * u * t * my + t * t * y2, c = cs[i % cs.length];
        if (modo === 'luz') out.push(k.halo(x, y + 8, 24, c, 0.5), C(x, y + 8, 7, tint(c, 0.25), stroke(shade(c, 0.25), 2)), C(x - 2, y + 6, 2, '#FFFFFF'));
        else { const s = Math.abs(x2 - x1) / n * 0.4; out.push(P(`M${f(x - s)} ${f(y)}H${f(x + s)}L${f(x)} ${f(y + s * 2.1)}Z`, k.v(c, 0.2, 0.12), k.o(c, 2.5))); }
      }
      return out;
    },
    farola(x, y, h = 210, { c = '#3D4A6B', luz = '#FFE39A', op = 0.55 } = {}) {
      return [
        k.sombra(x, y, 26, 7), k.halo(x, y - h, 80, luz, op),
        P(`M${x} ${y}V${y - h + 30}`, null, k.o(c, 15)), P(`M${x} ${y}V${y - h + 30}`, null, stroke(c, 8)), P(`M${x - 2} ${y - 20}V${y - h + 40}`, null, stroke(tint(c, 0.4), 2.5)),
        R(x - 16, y - 16, 32, 16, 5, k.v(c), k.o(c, 4)), R(x - 11, y - 30, 22, 14, 4, k.v(c), k.o(c, 4)),
        P(`M${x - 17} ${y - h + 28}L${x - 22} ${y - h - 14}H${x + 22}L${x + 17} ${y - h + 28}Z`, k.vv('#FFFBE0', luz), k.o(c, 4)),
        P(`M${x - 28} ${y - h - 14}L${x - 10} ${y - h - 34}H${x + 10}L${x + 28} ${y - h - 14}Z`, k.v(c), k.o(c, 4)), C(x, y - h - 38, 5, c, k.o(c, 3)),
      ];
    },

    // ── naturaleza ──
    nube(x, y, s = 1, c = '#FFFFFF', op = 1) {
      return g({ transform: `translate(${f(x)} ${f(y)}) scale(${s})`, opacity: op }, [
        P('M-110 30A34 34 0 0 1-98-34A52 52 0 0 1-8-62A46 46 0 0 1 72-40A38 38 0 0 1 112 30Z', k.vv(c, mix(c, '#9FC4E8', 0.35))),
        P('M-84-24A44 44 0 0 1-8-50M14-46A38 38 0 0 1 60-34', null, stroke('#FFFFFF', 7, { opacity: 0.8 })),
      ]);
    },
    /** Árbol de copa redonda. */
    arbol(x, y, s = 1, c = '#5DBB63', { tronco = '#9A6440', frutos } = {}) {
      const I = ink(c, 0.5);
      return g({ transform: `translate(${f(x)} ${f(y)}) scale(${s})` }, [
        k.sombra(0, 0, 70, 14),
        P('M-13 2C-7-40-10-60-12-92H14C11-60 9-40 16 2Z', k.h(tronco), k.o(tronco, 4)),
        P('M-4-60L-30-88M6-54L30-84', null, stroke(shade(tronco, 0.15), 8)),
        P('M-52-78A42 42 0 0 1-70-140A48 48 0 0 1-30-200A52 52 0 0 1 50-196A46 46 0 0 1 74-132A42 42 0 0 1 48-78Q0-58-52-78Z', k.r(c, 0.34, 0.24), stroke(I, 4.5)),
        P('M-48-128A24 24 0 0 0-26-104M4-150A28 28 0 0 0 44-146M-4-98A24 24 0 0 0 28-98', null, stroke(shade(c, 0.24), 6, { opacity: 0.55 })),
        P('M-54-148A34 34 0 0 1-22-186M4-190A34 34 0 0 1 30-184', null, stroke(tint(c, 0.6), 7, { opacity: 0.75 })),
        frutos ? [[-36, -112], [18, -124], [44, -100], [-8, -164], [-2, -90]].map(([a, b]) => C(a, b, 8, k.r(frutos), k.o(frutos, 2.5))) : null,
      ]);
    },
    /** Pino de tres pisos. lejos: silueta sin contorno. */
    pino(x, y, s = 1, c = '#2F7D5B', { lejos = false } = {}) {
      const t = 'M0-250L40-176H22L62-104H36L84-22H-84L-36-104H-62L-22-176H-40Z';
      if (lejos) return P(t, c, { transform: `translate(${f(x)} ${f(y)}) scale(${s})` });
      return g({ transform: `translate(${f(x)} ${f(y)}) scale(${s})` }, [
        k.sombra(0, 0, 76, 13), R(-12, -30, 24, 32, 4, k.h('#8A5A3C'), k.o('#8A5A3C', 4)),
        P(t, k.v(c, 0.22, 0.24), stroke(ink(c, 0.5), 5)),
        P('M-6-226L-26-184M-14-160L-44-114M-22-88L-60-34', null, stroke(tint(c, 0.45), 6, { opacity: 0.6 })),
        P('M22-176L4-168M36-104L6-92M-22-176L-6-170M-36-104L-10-94', null, stroke(shade(c, 0.3), 5, { opacity: 0.6 })),
      ]);
    },
    mata(x, y, s = 1, c = '#5DBB63', { flores } = {}) {
      return g({ transform: `translate(${f(x)} ${f(y)}) scale(${s})` }, [
        k.sombra(0, 0, 66, 11),
        P('M-66 0A27 27 0 0 1-50-42A32 32 0 0 1-4-62A32 32 0 0 1 46-46A25 25 0 0 1 66 0Z', k.r(c, 0.32, 0.22), stroke(ink(c, 0.5), 4.5)),
        P('M-44-30A22 22 0 0 1-20-46M4-50A22 22 0 0 1 26-44', null, stroke(tint(c, 0.55), 6, { opacity: 0.7 })),
        P('M-20-14A16 16 0 0 0 6-16M22-16A14 14 0 0 0 42-20', null, stroke(shade(c, 0.24), 5, { opacity: 0.5 })),
        flores ? [[-34, -16], [-8, -34], [24, -24], [44, -10], [8, -10]].map(([a, b], i) => k.flor(a, b, 0.62, Array.isArray(flores) ? flores[i % flores.length] : flores)) : null,
      ]);
    },
    flor(x, y, s = 1, c = '#FF8FB1', centro = '#FFD23F') {
      const pet = []; for (let i = 0; i < 5; i++) { const a = (i * 72 - 90) * Math.PI / 180; pet.push(C(Math.cos(a) * 8, Math.sin(a) * 8, 7.5)); }
      return g({ transform: `translate(${f(x)} ${f(y)}) scale(${s})` }, [g({ fill: c, ...stroke(ink(c, 0.62), 2.5) }, pet), g({ fill: c }, pet.map((p) => p.cloneNode())), C(0, 0, 6, centro, k.o(centro, 2))]);
    },
    hierba(x, y, s = 1, c = '#4FA35A') { return P('M-20 0Q-20-16-30-24Q-12-20-10-2Q-10-26-2-38Q6-24 4-2Q10-18 24-24Q14-12 16 0Z', c, { transform: `translate(${f(x)} ${f(y)}) scale(${s})` }); },
    piedra(x, y, w, c = '#B9B4C7') {
      return [k.sombra(x, y + w * 0.06, w * 0.56, w * 0.13), P(`M${f(x - w / 2)} ${f(y)}Q${f(x - w * 0.52)} ${f(y - w * 0.4)} ${f(x - w * 0.14)} ${f(y - w * 0.5)}Q${f(x + w * 0.36)} ${f(y - w * 0.56)} ${f(x + w / 2)} ${f(y)}Q${f(x)} ${f(y + w * 0.12)} ${f(x - w / 2)} ${f(y)}Z`, k.r(c), k.o(c, 4)), P(`M${f(x - w * 0.3)} ${f(y - w * 0.24)}Q${f(x - w * 0.2)} ${f(y - w * 0.38)} ${f(x)} ${f(y - w * 0.4)}`, null, stroke('#FFFFFF', 4, { opacity: 0.55 }))];
    },

    // ── vecinos ──
    /** Cara pequeña de la casa: ojos con brillo, boca y mofletes. */
    cara: (x, y, s = 1, { c = '#2A2350', mood = 'open', boca = true, mejillas = true } = {}) => g({ transform: `translate(${f(x)} ${f(y)}) scale(${s})` }, [
      eye(-11, 0, 5, { color: c, mood }), eye(11, 0, 5, { color: c, mood }),
      boca ? P('M-5 8Q0 14 5 8', null, stroke(c, 3)) : null, mejillas ? g({ fill: '#FF7FA5', opacity: 0.55 }, [E(-19, 8, 5, 3.4), E(19, 8, 5, 3.4)]) : null,
    ]),
    gato(x, y, s = 1, c = '#F2A65A', { sx = 1 } = {}) {
      return g({ transform: `translate(${f(x)} ${f(y)}) scale(${f(s * sx * 100) / 100} ${s})` }, [
        P('M34-10Q66-8 62-40Q60-54 70-58', null, k.o(c, 15)), P('M34-10Q66-8 62-40Q60-54 70-58', null, stroke(c, 8)),
        P('M-24 0Q-32-46 0-52Q34-50 34 0Z', k.r(c), k.o(c, 4)), E(2, -8, 14, 14, tint(c, 0.7)),
        P('M-34-62L-36-96L-14-84H10L32-96L30-62Q28-36-2-36Q-32-36-34-62Z', k.r(c), k.o(c, 4)), P('M-29-84L-28-72L-19-80ZM25-84L24-72L15-80Z', '#FF9EB0'),
        P('M-8-82V-72M0-84V-74M8-82V-72', null, stroke(shade(c, 0.3), 3.4)), k.cara(-2, -62, 0.95), P('M-16-4V0M18-4V0', null, k.o(c, 3)),
      ]);
    },
    pajaro(x, y, s = 1, c = '#5AB6F0', { sx = 1 } = {}) {
      return g({ transform: `translate(${f(x)} ${f(y)}) scale(${f(s * sx * 100) / 100} ${s})` }, [
        P('M-8 0V9M4 0V9', null, stroke('#D9822B', 3.5)), P('M-22-14L-46-18L-24-28Z', k.v(c), k.o(c, 3.5)),
        P('M-28-20Q-24 2 0 2Q26 2 26-24Q26-46 6-46Q-10-46-14-30Q-20-22-28-20Z', k.r(c), k.o(c, 4)), P('M2-2Q20-4 20-22Q8-22 2-2Z', tint(c, 0.72)),
        P('M24-32L40-26L24-22Z', '#FFB52E', k.o('#FFB52E', 3)), eye(12, -30, 4.4), P('M-16-20Q-6-8 6-14Q2-26-12-26Z', shade(c, 0.16), k.o(c, 3)),
      ]);
    },
    gaviota(x, y, s = 1, { sx = 1 } = {}) {
      return g({ transform: `translate(${f(x)} ${f(y)}) scale(${f(s * sx * 100) / 100} ${s})` }, [
        P('M-6 0V12M6 0V12', null, stroke('#F08A24', 4)), P('M-34-14L-62-10L-36-26Z', '#6F7C99', k.o('#6F7C99', 3.5)),
        P('M-40-18Q-26 4 6 2Q28 0 28-26V-44Q28-62 12-62Q-4-62-4-44Q-4-30-18-28Q-34-26-40-18Z', k.vv('#FFFFFF', '#DCE4F2'), k.o('#A7B4CE', 4)),
        P('M-34-18Q-16-2 6-12Q2-28-14-28Q-28-26-34-18Z', k.v('#A9B6D0'), k.o('#A9B6D0', 3)), P('M26-50L48-44L26-38Z', '#FFB52E', k.o('#FFB52E', 3)), eye(14, -48, 4.4),
      ]);
    },
    /** Vecino sencillo: cuerpo de gota con cara, brazos y un color de ropa. gorro: nodos encima de la cabeza (0,−98). */
    vecino(x, y, s = 1, { piel = '#F2C09A', ropa = '#5AB6F0', pelo = '#6B432C', gorro, mood = 'open', brazo = 'baja', extra, sx = 1, melena = false } = {}) {
      const up = brazo === 'sube';
      return g({ transform: `translate(${f(x)} ${f(y)}) scale(${f(s * sx * 100) / 100} ${s})` }, [
        k.sombra(0, 2, 34, 8),
        P('M-12-8V0M12-8V0', null, k.o('#4B3F66', 15)), P('M-12-8V0M12-8V0', null, stroke('#5D4F80', 9)),
        melena ? P('M-27-72Q-32-46-22-40H22Q32-46 27-72Z', k.v(pelo), k.o(pelo, 4)) : null,
        P('M-24-8Q-28-46 0-52Q28-46 24-8Q0 0-24-8Z', k.v(ropa, 0.24, 0.16), k.o(ropa, 4)),
        P('M-20-38Q-34-28-32-14', null, k.o(ropa, 13)), P('M-20-38Q-34-28-32-14', null, stroke(ropa, 7)), C(-32, -12, 5.5, piel, k.o(piel, 3)),
        P(up ? 'M20-38Q36-46 38-64' : 'M20-38Q34-28 32-14', null, k.o(ropa, 13)), P(up ? 'M20-38Q36-46 38-64' : 'M20-38Q34-28 32-14', null, stroke(ropa, 7)), C(up ? 38 : 32, up ? -68 : -12, 5.5, piel, k.o(piel, 3)),
        C(0, -72, 26, k.r(piel, 0.3, 0.14), k.o(piel, 4)),
        gorro && gorro !== true ? null : P('M-26-72Q-28-100 0-101Q28-100 26-72Q18-88 0-87Q-16-86-26-72Z', k.v(pelo), k.o(pelo, 4)),
        k.cara(1, -70, 0.86, { mood }), gorro && gorro !== true ? gorro : null, extra ?? null,
      ]);
    },

    /** Superficie del camino: varios trazos superpuestos de ancho y color distintos. capas = [[color, ancho, más], …] */
    senda: (pts, capas, t = 1) => { const D = smooth(pts, t); return capas.map(([c, w, more]) => P(D, null, stroke(c, w, more))); },
    /** Luz general y viñeta: se pinta lo último. */
    ambiente: (c = '#FFF3C4', op = 0.3, sombraC = '#1A1440', sop = 0.34) => [
      R(0, 0, W, H, 0, d.rad([[0, c, op], [0.6, c, 0]], 0.28, 0, 0.8)),
      R(0, 0, W, H, 0, d.lin([[0, sombraC, 0], [0.8, sombraC, 0], [1, sombraC, sop]])),
    ],
  };
  return k;
}
