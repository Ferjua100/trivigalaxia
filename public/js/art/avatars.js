// TriviGalaxia · Arte — avatares y marcos.
//   avatarEl(idOrDef, { size = 96, frame = null, animated = false, title })
//   frameEl(idOrDef, { size = 96, animated = false, title })
//   avatarWithFrame(avatarIdOrDef, frameIdOrDef, opts)
// Requiere public/js/art/art.css enlazado para las animaciones (sin él se ve estático y correcto).
import { AVATARS, FRAMES } from '/shared/catalog.js';
import { el, g, P, C, E, R, f, stroke, root, defs, use, tint, shade, ink, mix, lum, hsl, fromHsl, withL, starD, spark, sparkD, polar, eye, resolve } from './core.js';

const SKIN = '#FFD2A8';
const DARK = '#2A2350';
const GOLD = '#FFD166';

// ───────────────────────── contexto de dibujo ─────────────────────────
function ctx(def, d, anim) {
  const [c0, c1 = c0, c2 = '#FFFFFF'] = def.colors;
  const cache = {};
  const k = {
    d, c0, c1, c2, anim, dark: lum(c0) < 0.42,
    /** degradado de volumen (luz arriba-izquierda) para un color, cacheado por instancia */
    G: (c) => (cache[c] ??= d.rad([[0, tint(c, 0.42)], [0.5, c], [1, shade(c, 0.3)]])),
    /** forma con volumen + contorno del mismo tono */
    p: (dd, c, w = 2, more) => P(dd, k.G(c), { ...stroke(ink(c), w), ...more }),
    c: (cx, cy, r, c, w = 2) => C(cx, cy, r, k.G(c), stroke(ink(c), w)),
    e: (cx, cy, rx, ry, c, w = 2, more) => E(cx, cy, rx, ry, k.G(c), { ...stroke(ink(c), w), ...more }),
    /** color de acento que nunca es blanco (para bufandas, gemas…) */
    pop: (alt = '#3EC6E0') => (lum(c2) > 0.9 ? alt : c2),
  };
  return k;
}
const shine = (x, y, rx, ry, rot = -28, op = 0.38) => E(x, y, rx, ry, '#FFFFFF', { opacity: op, transform: `rotate(${rot} ${x} ${y})` });

/** Cara de la casa: dos ojos, mofletes y boca. */
function face(k, y, dx, r, o = {}) {
  const sclera = o.sclera ?? k.dark;
  const line = o.line ?? (k.dark ? tint(k.c0, 0.75) : ink(k.c0, 0.5));
  const one = (sg) => {
    const x = 50 + sg * dx;
    return sclera
      ? g(null, [E(x, y, r * 1.1, r * 1.2, '#FFFFFF'), C(x + 0.4, y + 0.6, r * 0.68, DARK), C(x - r * 0.2, y - r * 0.3, r * 0.3, '#FFFFFF')])
      : eye(x, y, r, { color: o.eyeColor ?? DARK });
  };
  const my = o.my ?? y + r * 1.9, mw = o.mw ?? r * 0.95;
  const mouths = {
    smile: () => P(`M${f(50 - mw)} ${f(my)}Q50 ${f(my + mw * 1.1)} ${f(50 + mw)} ${f(my)}`, null, stroke(line, 1.9)),
    cat: () => P(`M${f(50 - mw)} ${f(my)}Q${f(50 - mw / 2)} ${f(my + mw * 0.9)} 50 ${f(my)}Q${f(50 + mw / 2)} ${f(my + mw * 0.9)} ${f(50 + mw)} ${f(my)}`, null, stroke(line, 1.7)),
    open: () => g(null, [
      P(`M${f(50 - mw)} ${f(my)}Q50 ${f(my + mw * 2.1)} ${f(50 + mw)} ${f(my)}Z`, '#7A2540', stroke(line, 1.6)),
      E(50, my + mw * 0.72, mw * 0.5, mw * 0.3, '#FF7A9A'),
    ]),
    none: () => null,
  };
  return g(null, [
    o.cheeks === false ? null : g({ fill: o.blush ?? '#FF7FA5', opacity: k.dark ? 0.6 : 0.5 }, [E(50 - dx - r * 1.05, y + r * 1.75, r * 0.95, r * 0.62), E(50 + dx + r * 1.05, y + r * 1.75, r * 0.95, r * 0.62)]),
    g({ class: k.anim ? 'tga-blink' : null }, [one(-1), o.oneEye ? null : one(1)]),
    mouths[o.mouth ?? 'smile'](),
  ]);
}
const mirror = (node) => g({ transform: 'matrix(-1 0 0 1 100 0)' }, node);
const both = (make) => [make(), mirror(make())];
/** hombros / busto genérico */
const bust = (k, c, y = 82, rx = 27) => k.p(`M${50 - rx} 104C${50 - rx} ${y + 6} ${50 - rx * 0.6} ${y} 50 ${y}C${50 + rx * 0.6} ${y} ${50 + rx} ${y + 6} ${50 + rx} 104Z`, c);

// ───────────────────────── 19 especies ─────────────────────────
// Cada una devuelve { back, body, face, a } con anclas `a` para los accesorios:
//   top: y de la coronilla · ey/ex/er: ojos · neck: y del cuello · hr/hy: radio/centro del casco · w: semiancho de la cabeza a la altura de los ojos
const SPECIES = {
  alien(k) {
    return {
      body: [
        bust(k, k.c0, 84, 22),
        E(50, 95, 11, 8, tint(k.c0, 0.55), { opacity: 0.7 }),
        k.p('M50 17C73 17 85 34 83 53C81 71 67 82 50 82C33 82 19 71 17 53C15 34 27 17 50 17Z', k.c0),
        E(50, 70, 17, 9, tint(k.c0, 0.6), { opacity: 0.45 }),
        shine(33, 31, 9, 5),
      ],
      face: face(k, 53, 14.5, 7.6, { my: 68, mw: 5 }),
      a: { top: 17, ey: 53, ex: 14.5, er: 7.6, neck: 82, hr: 40, hy: 50, w: 32 },
    };
  },
  robot(k) {
    const scr = shade(k.c1, 0.72);
    return {
      back: both(() => k.p('M14 45h9v16h-9a3 3 0 0 1-3-3v-10a3 3 0 0 1 3-3Z', k.c1)),
      body: [
        k.p('M25 104V94a10 10 0 0 1 10-10h30a10 10 0 0 1 10 10v10Z', k.c0),
        R(43, 78, 14, 8, 2, k.G(k.c1), stroke(ink(k.c1), 2)),
        C(50, 95, 4, k.c2, stroke(ink(k.c2), 1.4)),
        R(21, 25, 58, 54, 16, k.G(k.c0), stroke(ink(k.c0), 2)),
        R(28, 35, 44, 34, 11, scr, stroke(ink(k.c1, 0.3), 1.6)),
        shine(32, 31, 8, 3, -8, 0.5),
        P('M31 44Q33 38 40 38', null, stroke('#FFFFFF', 1.6, { opacity: 0.25 })),
      ],
      face: g(null, [
        g({ class: k.anim ? 'tga-blink' : null, fill: tint(k.c2, 0.15) }, [
          E(39, 50, 5.6, 6.6), E(61, 50, 5.6, 6.6),
          C(37.4, 47.6, 2, '#FFFFFF'), C(59.4, 47.6, 2, '#FFFFFF'),
        ]),
        P('M43 60Q50 65 57 60', null, stroke(tint(k.c2, 0.15), 2)),
        g({ fill: '#FF7FA5', opacity: 0.55 }, [E(32, 58, 3, 2), E(68, 58, 3, 2)]),
      ]),
      a: { top: 25, ey: 50, ex: 11, er: 6, neck: 81, hr: 40, hy: 52, w: 29 },
    };
  },
  gato(k) {
    const inner = lum(k.c2) > 0.9 ? '#FF9EBB' : k.c2;
    return {
      back: both(() => [k.p('M21 44L23 12Q24 9 27 11L49 27Z', k.c0), P('M27 36L27.5 19L40 28Z', inner, { opacity: 0.9 })]),
      body: [
        bust(k, k.c0, 80, 24),
        k.e(50, 54, 32, 27, k.c0),
        E(50, 66, 13, 9, tint(k.c0, 0.62), { opacity: k.dark ? 0.25 : 0.8 }),
        g(stroke(k.c1, 2.6, { opacity: 0.75 }), [P('M50 29v7M42 30l1.5 6M58 30l-1.5 6')]),
        shine(31, 38, 8, 4),
      ],
      face: g(null, [
        face(k, 53, 13.5, 6.6, { mouth: 'cat', my: 64.5, mw: 4.6 }),
        P('M47.4 60.5h5.2l-2.6 3.2Z', '#FF7FA5', stroke(ink('#FF7FA5', 0.6), 1)),
        g(stroke(k.dark ? tint(k.c0, 0.7) : ink(k.c0, 0.5), 1.1, { opacity: 0.6 }), [P('M22 60l9 1.5M22.5 66.5l8.5-1.5M78 60l-9 1.5M77.5 66.5l-8.5-1.5')]),
      ]),
      a: { top: 27, ey: 53, ex: 13.5, er: 6.6, neck: 80, hr: 41, hy: 52, w: 31 },
    };
  },
  pulpo(k) {
    const leg = (dd) => [P(dd, null, stroke(ink(k.c0), 12.6)), P(dd, null, stroke(k.c0, 8.8))];
    const dots = g({ fill: tint(k.c0, 0.55), opacity: 0.8 }, [C(20, 76, 1.7, false), C(13.5, 78, 1.5, false), C(80, 76, 1.7, false), C(86.5, 78, 1.5, false), C(38, 84, 1.5, false), C(62, 84, 1.5, false)]);
    return {
      back: [leg('M30 62Q25 79 14 80Q6 80 8 72'), leg('M70 62Q75 79 86 80Q94 80 92 72'), leg('M42 68Q41 82 33 90'), leg('M58 68Q59 82 67 90'), dots],
      body: [
        k.p('M50 14C70 14 82 28 82 46C82 62 70 76 50 76C30 76 18 62 18 46C18 28 30 14 50 14Z', k.c0),
        g({ fill: k.c1, opacity: 0.45 }, [E(64, 25, 5, 3.4), E(72, 34, 3, 2.2), E(55, 20.5, 2.4, 1.6)]),
        shine(33, 28, 9, 5),
      ],
      face: face(k, 49, 13.5, 7.4, { my: 63, mw: 4.2, mouth: 'open' }),
      a: { top: 14, ey: 49, ex: 13.5, er: 7.4, neck: 80, hr: 40, hy: 48, w: 31 },
    };
  },
  oso(k) {
    return {
      back: both(() => [k.c(26, 30, 10.5, k.c0), C(26.5, 30.5, 5.6, k.c1, { opacity: 0.85 })]),
      body: [
        bust(k, k.c0, 80, 25),
        k.e(50, 54, 32, 28, k.c0),
        E(50, 65.5, 13.5, 10.5, tint(k.c0, 0.6)),
        shine(31, 38, 8, 4),
      ],
      face: g(null, [
        face(k, 51, 14, 5.6, { mouth: 'cat', my: 67, mw: 4.4, line: ink(k.c1, 0.5) }),
        E(50, 61.4, 5, 3.6, ink(k.c1, 0.5)), E(48.6, 60.3, 1.5, 0.9, '#FFFFFF', { opacity: 0.6 }),
      ]),
      a: { top: 26, ey: 51, ex: 14, er: 5.6, neck: 80, hr: 41, hy: 52, w: 31 },
    };
  },
  zorro(k) {
    const w = lum(k.c2) > 0.8 ? k.c2 : tint(k.c0, 0.75);
    return {
      back: both(() => [k.p('M19 44L17 11Q17.5 7.5 21 9.5L46 27Z', k.c0), P('M19 22L17.6 11Q17.8 8 21 9.6L29 15.5Z', ink(k.c1, 0.55)), P('M24.5 36L24 21L38 29Z', w, { opacity: 0.85 })]),
      body: [
        bust(k, k.c0, 80, 23),
        k.p('M50 25C66 25 77 33 81 45L92 58Q93 61 90 62C80 66 70 80 50 80C30 80 20 66 10 62Q7 61 8 58L19 45C23 33 34 25 50 25Z', k.c0),
        P('M9.5 60.5C22 60 30 51 38 51C45 51 48 57 50 61C52 57 55 51 62 51C70 51 78 60 90.5 60.5C80 66 70 79 50 79C30 79 20 66 9.5 60.5Z', w),
        shine(33, 35, 8, 3.6),
      ],
      face: g(null, [
        face(k, 50, 14, 6, { mouth: 'cat', my: 70, mw: 4, line: ink(k.c1, 0.5), cheeks: false }),
        E(50, 66, 4.4, 3.2, ink(k.c1, 0.42)), E(48.8, 65, 1.3, 0.8, '#FFFFFF', { opacity: 0.6 }),
      ]),
      a: { top: 25, ey: 50, ex: 14, er: 6, neck: 81, hr: 43, hy: 51, w: 33 },
    };
  },
  conejo(k) {
    const inner = lum(k.c2) > 0.9 ? '#FF9EBB' : k.c2;
    return {
      back: both(() => g({ transform: 'rotate(-9 37 40)' }, [k.e(36, 26, 8.6, 18, k.c0), E(36, 27, 4.2, 12.5, inner, { opacity: 0.85 })])),
      body: [
        bust(k, k.c0, 82, 22),
        k.e(50, 60, 28, 24, k.c0),
        g({ fill: tint(k.c0, 0.7) }, [E(43.5, 69, 8, 6), E(56.5, 69, 8, 6)]),
        shine(34, 46, 7, 3.6),
      ],
      face: g(null, [
        face(k, 58, 12.5, 6, { mouth: 'none' }),
        R(47.2, 69.5, 5.6, 5.4, 1.4, '#FFFFFF', stroke(ink(k.c1, 0.6), 1)), P('M50 69.8v4.8', null, stroke(ink(k.c1, 0.6), 0.8)),
        P('M47.5 65.4h5l-2.5 3Z', inner, stroke(ink(inner, 0.6), 1)),
        P('M45 70Q47.5 71.5 50 68.4Q52.5 71.5 55 70', null, stroke(ink(k.c1, 0.5), 1.4)),
      ]),
      a: { top: 36, ey: 58, ex: 12.5, er: 6, neck: 82, hr: 43, hy: 51, w: 27 },
    };
  },
  pinguino(k) {
    const beak = lum(k.c2) > 0.9 ? '#FFB703' : k.c2;
    return {
      body: [
        bust(k, k.c0, 80, 26),
        E(50, 98, 15, 13, '#FFFFFF'),
        P('M44 22Q46 13 52 12Q50 17 54 21', k.c0, stroke(ink(k.c0), 2)),
        k.e(50, 54, 31, 30, k.c0),
        P('M50 39C56 30 73 34 73 52C73 68 61 77 50 77C39 77 27 68 27 52C27 34 44 30 50 39Z', '#FFFFFF'),
        P('M50 39C56 30 73 34 73 52C73 60 70 66 66 70', null, stroke(shade('#FFFFFF', 0.25), 1.2, { opacity: 0.5 })),
        shine(31, 34, 7, 3.4, -30, 0.3),
      ],
      face: g(null, [
        face(k, 52, 11.5, 5.6, { mouth: 'none', sclera: false }),
        P('M42.5 60Q50 55 57.5 60Q54 68 50 68Q46 68 42.5 60Z', beak, stroke(ink(beak, 0.6), 1.6)),
        P('M45.5 60Q50 58 54.5 60', null, stroke('#FFFFFF', 1.2, { opacity: 0.6 })),
      ]),
      a: { top: 24, ey: 52, ex: 11.5, er: 5.6, neck: 80, hr: 40, hy: 52, w: 30 },
    };
  },
  dragon(k) {
    return {
      back: [
        both(() => k.p('M23 50L8 40Q6 39 7 42L14 60Z', k.c1)),
        both(() => k.p('M33 31Q23 18 30 8Q32 6 33 9Q35 19 44 25Z', k.c2)),
        k.p('M43 27L50 13L57 27Z', k.c1),
      ],
      body: [
        bust(k, k.c0, 82, 23),
        E(50, 96, 12, 10, tint(k.c2, 0.3), { opacity: 0.85 }),
        k.p('M50 23C67 23 77 35 77 49C83 58 80 80 50 81C20 80 17 58 23 49C23 35 33 23 50 23Z', k.c0),
        E(50, 69, 21, 10.5, tint(k.c0, 0.45), { opacity: 0.7 }),
        shine(34, 33, 8, 4),
      ],
      face: g(null, [
        face(k, 47, 13.5, 6.4, { mouth: 'none', cheeks: false }),
        g({ fill: ink(k.c0, 0.5) }, [E(44.5, 63, 1.8, 2.3), E(55.5, 63, 1.8, 2.3)]),
        P('M36 70Q50 79 64 70', null, stroke(ink(k.c0, 0.5), 1.9)),
        P('M57 73.4l2.2 3.6l2-5Z', '#FFFFFF', stroke(ink(k.c0, 0.5), 0.9)),
      ]),
      a: { top: 23, ey: 47, ex: 13.5, er: 6.4, neck: 82, hr: 42, hy: 50, w: 28 },
    };
  },
  buho(k) {
    const disc = tint(k.c0, 0.62), beak = lum(k.c2) > 0.9 ? '#FFB703' : k.c2;
    return {
      back: both(() => k.p('M21 40L19 15Q19.5 12 22.5 14L44 28Z', k.c1)),
      body: [
        bust(k, k.c0, 80, 26),
        g(stroke(k.c1, 1.8, { opacity: 0.8 }), [P('M40 88q3 4 6 0M54 88q3 4 6 0M47 94q3 4 6 0')]),
        k.e(50, 54, 32, 29, k.c0),
        P('M20 42Q36 30 50 42Q64 30 80 42Q72 24 50 25Q28 24 20 42Z', k.c1, { opacity: 0.55 }),
        C(36.5, 53, 14, disc, stroke(ink(k.c0), 1.4)), C(63.5, 53, 14, disc, stroke(ink(k.c0), 1.4)),
      ],
      face: g(null, [
        face(k, 53, 13.5, 7.4, { mouth: 'none', cheeks: false, sclera: false }),
        P('M45.5 58.5Q50 56 54.5 58.5L50 67.5Z', beak, stroke(ink(beak, 0.6), 1.6)),
      ]),
      a: { top: 25, ey: 53, ex: 13.5, er: 7.4, neck: 81, hr: 41, hy: 52, w: 31, gr: 14 },
    };
  },
  panda(k) {
    return {
      back: both(() => k.c(26, 30, 10.5, k.c1)),
      body: [
        bust(k, k.c1, 80, 25),
        k.e(50, 54, 32, 28, k.c0),
        both(() => E(36.5, 52, 8.8, 10.6, k.c1, { transform: 'rotate(18 36.5 52)' })),
        shine(33, 37, 8, 4, -28, 0.5),
      ],
      face: g(null, [
        face(k, 52, 13, 4.6, { mouth: 'cat', my: 67, mw: 4.2, sclera: true, line: ink(k.c1, 0.9) }),
        E(50, 62.6, 4.2, 3, k.c1), E(48.8, 61.7, 1.2, 0.7, '#FFFFFF', { opacity: 0.5 }),
      ]),
      a: { top: 26, ey: 52, ex: 13, er: 5, neck: 80, hr: 41, hy: 52, w: 31 },
    };
  },
  dinosaurio(k) {
    return {
      back: [
        k.p('M70 86Q88 86 90 70Q91 66 94 69Q98 90 74 97Z', k.c0),
        k.p('M32 30L35 13Q36 10.5 38 13L45 25ZM43 25L48.6 7.5Q50 5 51.4 7.5L57 25ZM55 25L62 13Q64 10.5 65 13L68 30Z', k.c2),
      ],
      body: [
        bust(k, k.c0, 82, 23),
        E(50, 96, 12, 10, tint(k.c0, 0.55), { opacity: 0.8 }),
        k.p('M50 21C66 21 75 32 75 46C75 51 84 55 84 65C84 77 68 83 50 83C32 83 16 77 16 65C16 55 25 51 25 46C25 32 34 21 50 21Z', k.c0),
        E(50, 68, 26, 11, tint(k.c0, 0.42), { opacity: 0.6 }),
        g({ fill: k.c1, opacity: 0.55 }, [C(66, 33, 2.6, false), C(60, 28, 1.7, false), C(69.5, 41, 1.6, false), C(33, 31, 2, false)]),
        shine(33, 31, 8, 4),
      ],
      face: g(null, [
        face(k, 42, 12.5, 6.4, { mouth: 'none', cheeks: false }),
        g({ fill: ink(k.c0, 0.5) }, [E(43, 58, 2, 2.6), E(57, 58, 2, 2.6)]),
        P('M26 68Q50 81 74 68', null, stroke(ink(k.c0, 0.5), 2)),
        g({ fill: '#FFFFFF', ...stroke(ink(k.c0, 0.5), 1) }, [P('M33 71.6l1.4 4.6l3.2-2.8ZM43 75.2l1.6 4.4l2.8-3.4ZM67 71.6l-1.4 4.6l-3.2-2.8ZM57 75.2l-1.6 4.4l-2.8-3.4Z')]),
        g({ fill: '#FF7FA5', opacity: 0.5 }, [E(24, 62, 4, 2.6), E(76, 62, 4, 2.6)]),
      ]),
      a: { top: 21, ey: 42, ex: 12.5, er: 6.4, neck: 82, hr: 42, hy: 51, w: 26 },
    };
  },
  astronauta(k) {
    const glass = k.d.lin([[0, '#3B4CCA'], [1, '#1A1446']], 0, 0, 1, 1);
    return {
      body: [
        k.p('M22 104V95a12 12 0 0 1 12-12h32a12 12 0 0 1 12 12v9Z', k.c0),
        R(41, 90, 18, 10, 3, k.G(k.c1), stroke(ink(k.c1), 1.6)),
        C(46, 95, 2, k.c2), C(54, 95, 2, '#FF5D73'),
        both(() => k.p('M14 44h7v18h-7a3 3 0 0 1-3-3v-12a3 3 0 0 1 3-3Z', k.c1)),
        k.c(50, 50, 33, k.c0),
        E(50, 82.5, 20, 4.6, k.G(k.c2), stroke(ink(k.c2), 1.8)),
        R(25, 32, 50, 36, 17, SKIN, stroke(ink(k.c0), 2)),
        P('M27 44Q30 32 44 32h12Q70 32 73 44Q62 37 50 40Q38 37 27 44Z', '#7A4A2B'),
      ],
      face: g(null, [
        face({ ...k, dark: false, c0: SKIN }, 51, 10.5, 5, { my: 60, mw: 4 }),
        R(25, 32, 50, 36, 17, glass, { opacity: 0.22 }),
        P('M31 46Q33 37 41 36', null, stroke('#FFFFFF', 2.4, { opacity: 0.7 })), C(66, 60, 1.8, '#FFFFFF', { opacity: 0.6 }),
        shine(31, 26, 8, 3.4, -32, 0.6),
      ]),
      a: { top: 17, ey: 51, ex: 10.5, er: 5, neck: 84, hr: 0, hy: 50, w: 25 },
    };
  },
  leon(k) {
    let mane = '';
    const n = 11;
    for (let i = 0; i <= n; i++) { const [x, y] = polar(50, 52, 34, -90 + i * 360 / n); mane += i ? `A10.5 10.5 0 0 1 ${x} ${y}` : `M${x} ${y}`; }
    return {
      back: [k.p(mane + 'Z', k.c1), both(() => [k.c(29, 27, 7, k.c0, 1.8), C(29, 27.5, 3.4, k.c2, { opacity: 0.6 })])],
      body: [
        bust(k, k.c0, 86, 20),
        k.c(50, 54, 25, k.c0),
        E(50, 64, 11.5, 8.6, tint(k.c0, 0.65)),
        shine(37, 40, 6.5, 3.2),
      ],
      face: g(null, [
        face(k, 51, 11, 4.8, { mouth: 'cat', my: 65.5, mw: 4 }),
        P('M46.4 59.4h7.2l-3.6 4.2Z', k.c2, stroke(ink(k.c2, 0.6), 1.2)),
      ]),
      a: { top: 20, ey: 51, ex: 11, er: 4.8, neck: 84, hr: 44, hy: 51, w: 24 },
    };
  },
  unicornio(k) {
    const horn = k.d.lin([[0, '#FFF3B0'], [1, GOLD]]);
    return {
      back: [
        k.p('M52 24C70 14 88 26 84 46C90 54 88 68 80 76C80 64 74 54 70 44C66 34 58 30 52 24Z', k.c2),
        both(() => [k.p('M27 40Q20 24 27 15Q37 20 40 33Z', k.c0), P('M28.5 34Q25.5 25 28.5 20.5Q33 24 35 31Z', k.c1, { opacity: 0.8 })]),
      ],
      body: [
        bust(k, k.c0, 82, 22),
        k.p('M50 28C66 28 76 40 76 54C76 62 74 68 70 72C68 80 60 84 50 84C40 84 32 80 30 72C26 68 24 62 24 54C24 40 34 28 50 28Z', k.c0),
        E(50, 73, 15, 8.6, tint(k.c1, 0.35), { opacity: 0.85 }),
        k.p('M48 26C34 16 14 26 18 46C12 56 16 68 22 74C22 62 28 54 31 46C34 38 42 34 50 30Z', k.c1),
        P('M24 40C28 30 38 27 46 29', null, stroke(tint(k.c1, 0.6), 1.6, { opacity: 0.8 })),
        P('M43.5 30L50 5Q50.6 3.6 51.4 5L57 30Z', horn, stroke(ink(GOLD, 0.6), 1.8)),
        P('M46 21l8-2.4M47.6 14l5-1.6M44.6 27l10.8-2.6', null, stroke(ink(GOLD, 0.75), 1.2, { opacity: 0.7 })),
      ],
      face: g(null, [
        face(k, 54, 12.5, 6, { mouth: 'none' }),
        g(stroke(DARK, 1.3), [P('M30.5 50.5l-3-2.4M31.5 47.5l-2-3M69.5 50.5l3-2.4M68.5 47.5l2-3')]),
        g({ fill: ink(k.c1, 0.75), opacity: 0.7 }, [E(46, 72, 1.4, 1.8), E(54, 72, 1.4, 1.8)]),
        P('M45 77Q50 80.5 55 77', null, stroke(ink(k.c1, 0.7), 1.6)),
      ]),
      a: { top: 28, ey: 54, ex: 12.5, er: 6, neck: 83, hr: 44, hy: 50, w: 26 },
    };
  },
  ninja(k) {
    return {
      body: [
        bust(k, k.c0, 80, 26),
        P('M38 86l12 10l12-10', null, stroke(k.c1, 2.4)),
        k.c(50, 52, 31, k.c0),
        P('M24 40Q50 30 76 40', null, stroke(k.c1, 1.6, { opacity: 0.6 })),
        R(26, 42, 48, 21, 10.5, SKIN, stroke(ink(k.c0, 0.7), 1.8)),
        shine(34, 30, 8, 3.6, -28, 0.22),
      ],
      face: g(null, [
        face({ ...k, dark: false, c0: SKIN }, 53, 11.5, 5.4, { mouth: 'none', cheeks: true }),
        g(stroke(DARK, 2), [P('M33 45.5l9 2.2M67 45.5l-9 2.2')]),
      ]),
      a: { top: 21, ey: 53, ex: 11.5, er: 5.4, neck: 81, hr: 40, hy: 52, w: 30 },
    };
  },
  mago(k) {
    const b = '#FFFFFF';
    return {
      body: [
        bust(k, k.c0, 80, 27),
        k.c(50, 52, 23, SKIN),
        both(() => k.p('M28 46C22 50 22 60 27 66C28 58 30 52 33 48Z', b)),
        k.p('M27 56C24 76 36 94 50 96C64 94 76 76 73 56C68 62 60 64 50 61C40 64 32 62 27 56Z', b),
        P('M40 76q3 6 2 11M60 76q-3 6-2 11M50 80v9', null, stroke(shade(b, 0.3), 1.3, { opacity: 0.6 })),
      ],
      face: g(null, [
        face({ ...k, dark: false, c0: SKIN }, 50, 10, 4.6, { mouth: 'none' }),
        k.p('M50 62C45 57 36 59 33 66C40 69 46 68 50 65C54 68 60 69 67 66C64 59 55 57 50 62Z', b, 1.6),
        C(50, 58.5, 3.8, shade(SKIN, 0.16), stroke(ink(SKIN, 0.75), 1.2)),
        g(stroke('#FFFFFF', 3), [P('M35 44.5q4.5-3 9-.5M56 44q4.5-2.5 9 .5')]),
      ]),
      a: { top: 29, ey: 50, ex: 10, er: 4.6, neck: 96, hr: 40, hy: 52, w: 23 },
    };
  },
  pirata(k) {
    const st = '#FFFFFF';
    return {
      back: [k.p('M73 37Q88 36 92 47Q84 44 80 48Q88 52 86 61Q77 54 72 44Z', k.c0)],
      body: [
        bust(k, st, 81, 26),
        g({ fill: k.c0, opacity: 0.9 }, [P('M25 90.5Q50 84 75 90.5v4Q50 88 25 94.5ZM23 99Q50 92 77 99v5H23Z')]),
        k.c(50, 55, 25, SKIN),
        C(24.6, 60, 3, 'none', stroke(GOLD, 1.8)),
        k.p('M23 49C23 28 36 19 50 19C64 19 77 28 77 49C64 41 36 41 23 49Z', k.c0),
        g({ fill: '#FFFFFF', opacity: 0.85 }, [C(38, 31, 2, false), C(50, 27, 2, false), C(62, 31, 2, false), C(44, 37, 1.6, false), C(56, 37, 1.6, false)]),
        P('M23.4 48.6C36 40.6 64 40.6 76.6 48.6', null, stroke(k.c1, 3)),
        shine(36, 25, 7, 3, -24, 0.3),
      ],
      face: face({ ...k, dark: false, c0: SKIN }, 55, 10.5, 5.4, { mouth: 'open', my: 65.5, mw: 5 }),
      a: { top: 19, ey: 55, ex: 10.5, er: 5.4, neck: 82, hr: 40, hy: 52, w: 25 },
    };
  },
  fenix(k) {
    const fl = k.d.lin([[0, k.c2], [0.55, k.c0], [1, k.c1]]);
    return {
      back: [
        both(() => P('M26 62C12 60 6 48 8 38C14 44 18 44 22 42C18 50 22 56 30 56Z', fl, stroke(ink(k.c1), 1.8))),
        P('M34 34C30 22 36 16 36 8C42 12 44 18 44 22C46 14 48 8 50 2C52 8 54 14 56 22C56 18 58 12 64 8C64 16 70 22 66 34Z', fl, stroke(ink(k.c1), 1.8)),
      ],
      body: [
        P('M24 104C24 90 34 82 50 82C66 82 76 90 76 104Z', fl, stroke(ink(k.c1), 2)),
        k.c(50, 55, 27, k.c0),
        P('M50 82C36 82 29 72 29 64C36 70 44 68 50 62C56 68 64 70 71 64C71 72 64 82 50 82Z', tint(k.c2, 0.25), { opacity: 0.9 }),
        P('M42 31Q46 22 50 30Q54 22 58 31Q50 37 42 31Z', k.c2, { opacity: 0.9 }),
        shine(35, 40, 7, 3.4),
      ],
      face: g(null, [
        face(k, 52, 12, 5.8, { mouth: 'none' }),
        P('M44 60Q50 56.5 56 60Q53 69 50 70Q47 69 44 60Z', k.c2, stroke(ink(k.c0, 0.7), 1.6)),
        P('M46.4 60.6Q50 58.8 53.6 60.6', null, stroke('#FFFFFF', 1.2, { opacity: 0.7 })),
      ]),
      a: { top: 28, ey: 52, ex: 12, er: 5.8, neck: 82, hr: 40, hy: 52, w: 26 },
    };
  },
};

// ───────────────────────── 17 accesorios ─────────────────────────
function crownD(y) { return `M37 ${y + 4}L34.5 ${y - 8}L43 ${y - 2.5}L50 ${y - 12}L57 ${y - 2.5}L65.5 ${y - 8}L63 ${y + 4}Z`; }
const EXTRAS = {
  ninguno: () => ({}),
  antena(k, a, def) {
    const t = a.top, robot = def.species === 'robot';
    const dd = robot ? `M50 ${t + 1}V${t - 9}` : `M48 ${t + 1}Q47 ${t - 6} 56 ${t - 7.5}`;
    const [tx, ty] = robot ? [50, t - 11] : [58, t - 7.6];
    return { back: [P(dd, null, stroke(ink(k.c1), 4.2)), P(dd, null, stroke(k.c1, 1.8))], front: [
      C(tx, ty, 7.5, k.c2, { opacity: 0.3, class: k.anim ? 'tga-pulse' : null }),
      robot ? [C(tx, ty, 4.4, k.G(k.c2), stroke(ink(k.c2), 1.6)), C(tx - 1.4, ty - 1.4, 1.3, '#FFFFFF', { opacity: 0.8 })]
        : P(starD(tx, ty, 5.8, 2.9, 5, -80), k.c2, stroke(ink(k.c2, 0.62), 1.5)),
    ] };
  },
  'tres-ojos'(k, a) {
    const y = a.ey - a.er * 2.35;
    return { back: both(() => [P(`M38 ${a.top + 5}Q34 ${a.top - 4} 29 ${a.top - 5}`, null, stroke(ink(k.c1), 4)), P(`M38 ${a.top + 5}Q34 ${a.top - 4} 29 ${a.top - 5}`, null, stroke(k.c1, 1.7)), C(28.5, a.top - 5.5, 3.6, k.G(k.c2), stroke(ink(k.c2, 0.6), 1.4))]),
      front: [g({ class: k.anim ? 'tga-blink tga-d2' : null }, [k.dark
        ? g(null, [E(50, y, a.er * 0.95, a.er * 1.02, '#FFFFFF'), C(50.3, y + 0.5, a.er * 0.6, DARK), C(48.8, y - 1.6, a.er * 0.26, '#FFFFFF')])
        : eye(50, y, a.er * 0.82)])] };
  },
  casco(k, a) {
    if (!a.hr) return {};
    const r = a.hr, y = a.hy, col = k.pop('#7FD8FF');
    return {
      back: [C(50, y, r, '#BFE9FF', { opacity: 0.2 })],
      front: [
        C(50, y, r, '#FFFFFF', { 'fill-opacity': 0.08, ...stroke('#FFFFFF', 2.2, { 'stroke-opacity': 0.85 }) }),
        P(`M${f(50 - r * 0.74)} ${f(y - r * 0.36)}A${r * 0.82} ${r * 0.82} 0 0 1 ${f(50 - r * 0.2)} ${f(y - r * 0.8)}`, null, stroke('#FFFFFF', 3.4, { opacity: 0.75 })),
        C(50 - r * 0.8, y - r * 0.12, 1.5, '#FFFFFF', { opacity: 0.8 }),
        P(`M${f(50 + r * 0.5)} ${f(y + r * 0.72)}A${r * 0.88} ${r * 0.88} 0 0 0 ${f(50 + r * 0.82)} ${f(y + r * 0.3)}`, null, stroke('#FFFFFF', 1.6, { opacity: 0.4 })),
        E(50, y + r - 2.5, r * 0.72, 6.5, k.G(col), stroke(ink(col), 2)),
        E(50, y + r - 4, r * 0.5, 2, '#FFFFFF', { opacity: 0.4 }),
      ],
    };
  },
  bufanda(k, a) {
    const c = k.pop(), y = a.neck - 3;
    return { front: [
      k.p(`M60 ${y + 6}Q68 ${y + 10} 67 ${y + 22}L58 ${y + 23}Q59 ${y + 14} 54 ${y + 9}Z`, c, 1.8),
      k.p(`M27 ${y + 1}Q50 ${y + 9} 73 ${y + 1}Q77 ${y + 6} 74 ${y + 10}Q50 ${y + 19} 26 ${y + 10}Q23 ${y + 6} 27 ${y + 1}Z`, c, 1.8),
      g(stroke(shade(c, 0.28), 2, { opacity: 0.7 }), [P(`M37 ${y + 6}l-1.5 8M47 ${y + 7.5}l-.5 8M57 ${y + 7.5}l1 8M66 ${y + 5.5}l2 7.5`)]),
    ] };
  },
  helice(k, a) {
    const t = a.top;
    return { back: [P(`M50 ${t + 1}V${t - 8}`, null, stroke(ink(k.c1), 4.4)), P(`M50 ${t + 1}V${t - 8}`, null, stroke(k.c1, 1.8))], front: [
      g({ class: k.anim ? 'tga-prop' : null }, [k.e(38, t - 9, 11, 3.6, k.c2, 1.6), k.e(62, t - 9, 11, 3.6, k.c2, 1.6)]),
      C(50, t - 9, 3.2, k.G(k.c1), stroke(ink(k.c1), 1.4)),
    ] };
  },
  alas(k) {
    return { back: both(() => [k.p('M27 80C14 82 5 74 3 60Q3 57 6 58.5C10 61 13 61 16 59Q17 57 19 59.5C22 63 26 66 30 68Z', k.c1), P('M26 76C17 76 10 71 8 64M27 73C22 72 18 68 17 63', null, stroke(tint(k.c2, 0.2), 1.5, { opacity: 0.7 }))]) };
  },
  gafas(k, a) {
    const y = a.ey, x = a.ex, r = a.gr ?? a.er * 1.55, c = '#3B2A55';
    return { front: [
      g({ fill: '#FFFFFF', 'fill-opacity': 0.16, ...stroke(c, 2.2) }, [C(50 - x, y, r, false), C(50 + x, y, r, false)]),
      P(`M${f(50 - x + r)} ${y - 1}Q50 ${y - 4} ${f(50 + x - r)} ${y - 1}`, null, stroke(c, 2.2)),
      g(stroke('#FFFFFF', 1.5, { opacity: 0.75 }), [P(`M${f(50 - x - r * 0.55)} ${f(y - r * 0.35)}l${f(r * 0.4)} ${f(-r * 0.36)}M${f(50 + x - r * 0.55)} ${f(y - r * 0.35)}l${f(r * 0.4)} ${f(-r * 0.36)}`)]),
    ] };
  },
  corona(k, a) {
    const y = a.top + 1, gem = lum(k.c2) > 0.9 || hsl(k.c2)[0] < 70 && hsl(k.c2)[0] > 30 ? '#FF5D73' : k.c2;
    return { front: [g({ transform: `rotate(-7 50 ${y})` }, [
      k.p(crownD(y), GOLD, 1.8),
      P(`M37.4 ${y + 1}h25.2`, null, stroke('#FFF3B0', 1.4, { opacity: 0.8 })),
      C(50, y - 0.4, 2.3, gem, stroke(ink(gem, 0.6), 1)), C(42.5, y + 0.6, 1.4, '#7FE7FF'), C(57.5, y + 0.6, 1.4, '#7FE7FF'),
      g({ fill: '#FFF3B0', ...stroke(ink(GOLD), 1) }, [C(34.5, y - 8.4, 1.8, false), C(50, y - 12.4, 2, false), C(65.5, y - 8.4, 1.8, false)]),
    ])] };
  },
  antifaz(k, a) {
    const y = a.ey, w = a.w - 1, c = k.pop('#EF476F');
    return { mid: [
      k.p(`M${50 - w} ${y - 2}C${50 - w * 0.7} ${y - 12} ${50 - w * 0.2} ${y - 10} 50 ${y - 6}C${50 + w * 0.2} ${y - 10} ${50 + w * 0.7} ${y - 12} ${50 + w} ${y - 2}C${50 + w * 0.75} ${y + 11} ${50 + w * 0.25} ${y + 11} 50 ${y + 5}C${50 - w * 0.25} ${y + 11} ${50 - w * 0.75} ${y + 11} ${50 - w} ${y - 2}Z`, c, 1.8),
    ] };
  },
  estrellas(k) {
    const c = lum(k.c2) > 0.9 ? '#FFE66D' : k.c2;
    return { fx: [
      spark(16, 30, 6.5, c, { class: k.anim ? 'tga-twinkle' : null }), spark(86, 44, 4.6, '#FFFFFF', { class: k.anim ? 'tga-twinkle tga-d2' : null }),
      spark(80, 17, 5.4, c, { class: k.anim ? 'tga-twinkle tga-d3' : null }), spark(13, 62, 3.4, '#FFFFFF', { class: k.anim ? 'tga-twinkle tga-d4' : null }),
    ], front: [g({ fill: '#FFFFFF', opacity: 0.9 }, [spark(36, 31, 3.4), C(62, 28, 1.3, false), C(68, 36, 1, false), C(44, 25, 0.9, false), spark(71, 68, 2.4)])] };
  },
  cinta(k, a) {
    const y = a.top + 13, c = k.pop('#EF476F');
    return { back: [
      g({ class: k.anim ? 'tga-sway' : null }, [k.p(`M78 ${y + 1}Q90 ${y - 6} 97 ${y + 2}Q92 ${y + 3} 90 ${y + 6}Q85 ${y + 2} 79 ${y + 6}Z`, c, 1.6), k.p(`M78 ${y + 3}Q86 ${y + 8} 89 ${y + 19}Q84 ${y + 17} 81 ${y + 19}Q82 ${y + 11} 76 ${y + 7}Z`, c, 1.6)]),
    ], mid: [
      k.p(`M20.5 ${y + 4.5}Q50 ${y - 8.5} 79.5 ${y + 4.5}L77.5 ${y - 3.5}Q50 ${y - 16} 22.5 ${y - 3.5}Z`, c, 1.8),
      P(`M26 ${y - 1}Q50 ${y - 12.5} 74 ${y - 1}`, null, stroke('#FFFFFF', 1.3, { opacity: 0.45 })),
      k.c(78.5, y + 1.5, 3.6, c, 1.6),
    ] };
  },
  llamas(k, a, def) {
    const cy = a.ey, R0 = cy - a.top - 3, fl = k.d.lin([[0, tint(k.c2, 0.25)], [0.45, mix(k.c1, '#FFB703', 0.35)], [1, k.c1]]);
    const crown = (lens, lean, r0) => {
      const n = lens.length, step = 170 / n, pt = (r, a2) => polar(50, cy, r, a2).join(' ');
      let dd = `M${pt(r0, 185)}`;
      lens.forEach((len, i) => { const a2 = 185 + step * (i + 0.5); dd += `Q${pt(r0 + len * 0.5, a2 - step * 0.42)} ${pt(r0 + len, a2 + lean)}Q${pt(r0 + len * 0.3, a2 + step * 0.36)} ${pt(r0, a2 + step * 0.5)}`; });
      return dd + `L50 ${cy + 8}Z`;
    };
    const room = Math.max(8, 46.5 - Math.abs(cy - 50) - R0), t = a.top;
    const tuft = `M35 ${t + 8}Q32 ${t - 2} 40 ${t - 8}Q40 ${t - 2} 44.5 ${t - 1}Q45 ${t - 9} 52 ${t - 14}Q52.5 ${t - 6} 57 ${t - 3}Q61 ${t - 6} 62.5 ${t - 10}Q69 ${t - 1} 65 ${t + 8}Q50 ${t + 13} 35 ${t + 8}Z`;
    if (def.species !== 'fenix') return { front: [g({ transform: `translate(-11 ${f(-(t + 8) * 0.22)}) scale(1.22)` }, [g({ class: k.anim ? 'tga-flame' : null }, [P(tuft, fl, stroke(ink(k.c1), 1.6)), P(tuft, '#FFF3B0', { opacity: 0.6, transform: `translate(17.5 ${f(t * 0.42 + 3)}) scale(0.65 0.58)` })])])] };
    return { back: [g({ class: k.anim ? 'tga-flame' : null }, [
      P(crown([0.6, 0.9, 0.8, 1.15, 0.8, 0.9, 0.6].map((v) => v * room), 5, R0), fl, stroke(ink(k.c1), 1.8)),
      P(crown([0.5, 0.75, 0.6, 0.9, 0.6, 0.75, 0.5].map((v) => v * room * 0.55), 4, R0), '#FFF3B0', { opacity: 0.7 }),
    ])] };
  },
  cristales(k, a) {
    const t = a.top, c = k.c2, c2 = tint(k.c0, 0.5);
    const shard = (x, y, w, h, rot, col) => g({ transform: `rotate(${rot} ${x} ${y})` }, [
      P(`M${x - w} ${y}L${x - w * 0.55} ${y - h * 0.72}L${x} ${y - h}L${x + w * 0.55} ${y - h * 0.72}L${x + w} ${y}Z`, col, stroke(ink(k.c1), 1.6)),
      P(`M${x} ${y - h}L${x + w * 0.55} ${y - h * 0.72}L${x + w} ${y}H${x}Z`, shade(col, 0.2), { opacity: 0.6 }),
      P(`M${x - w * 0.45} ${y - h * 0.62}L${x - w * 0.5} ${y - h * 0.2}`, null, stroke('#FFFFFF', 1.2, { opacity: 0.8 })),
    ]);
    return { back: [shard(36, t + 5, 5, 15, -22, c2), shard(64, t + 5, 5, 15, 22, c2)], front: [shard(50, t + 3, 6.5, 20, 0, c), shard(74, a.neck + 8, 4.6, 12, 24, c), spark(61, t - 12, 3.4, '#FFFFFF', { class: k.anim ? 'tga-twinkle' : null })] };
  },
  sombrero(k, a) {
    const y = a.top + 9;
    return { front: [
      k.p(`M28 ${y}Q38 ${y - 16} 52 ${y - 33}Q58 ${y - 37} 66 ${y - 31}Q59 ${y - 30} 60 ${y - 25}Q64 ${y - 10} 72 ${y}Z`, k.c0),
      P(`M30.5 ${y - 3.5}Q50 ${y + 1.5} 70 ${y - 4}L67.6 ${y - 9.5}Q50 ${y - 4.5} 33.6 ${y - 8.6}Z`, k.c2, stroke(ink(k.c2, 0.6), 1.4)),
      k.e(50, y + 1, 31, 6.6, k.c1),
      E(50, y - 0.4, 22, 2.6, tint(k.c1, 0.4), { opacity: 0.45 }),
      spark(50, y - 17, 4, k.c2, { class: k.anim ? 'tga-twinkle' : null }), C(56.5, y - 25, 1.2, k.c2), C(42, y - 12, 1.2, k.c2),
    ] };
  },
  parche(k, a) {
    const x = 50 + a.ex, y = a.ey, c = '#2A2350';
    return { front: [
      P(`M${50 - a.w + 1} ${y - 15}L${x + a.er * 1.4} ${y - 2}`, null, stroke(c, 2.2)),
      E(x, y + 0.5, a.er * 1.5, a.er * 1.6, c, stroke(ink(c, 0.5), 1.2)),
      P(`M${f(x - a.er * 0.7)} ${f(y - a.er * 0.7)}q${f(a.er * 0.5)} ${f(-a.er * 0.5)} ${f(a.er * 1.1)} ${f(-a.er * 0.2)}`, null, stroke('#FFFFFF', 1.2, { opacity: 0.35 })),
    ] };
  },
  capa(k, a) {
    const c = k.pop('#2EC4B6');
    return { back: [g({ class: k.anim ? 'tga-sway' : null }, [k.p('M31 87L15 70Q13 68.5 12 71Q8 90 -2 106H102Q92 90 88 71Q87 68.5 85 70L69 87Z', c), P('M13 100q2-12 8-20M87 100q-2-12-8-20', null, stroke(shade(c, 0.3), 1.6, { opacity: 0.6 }))])],
      front: [P(starD(50, a.neck + 5, 5.4, 2.7), GOLD, stroke(ink(GOLD, 0.6), 1.3))] };
  },
};

// ───────────────────────── fondo y rareza ─────────────────────────
function backdrop(def, k, anim) {
  const { d } = k;
  const [bh, bs] = hsl(k.c0), [dh, ds] = hsl(k.c1), [ah, as] = hsl(k.c2);
  let a, b;
  if (k.dark) {                       // cuerpo oscuro → fondo claro del tono del acento
    const hue = as < 0.12 ? (ds < 0.12 ? 225 : dh) : ah;
    a = fromHsl(hue, 0.8, 0.88); b = fromHsl(hue, 0.7, 0.66);
  } else if (bs < 0.12) {             // cuerpo blanco/gris → fondo medio del tono del detalle
    const hue = ds < 0.12 ? 225 : dh, sat = ds < 0.12 ? 0.4 : Math.min(0.8, Math.max(0.5, ds));
    a = fromHsl(hue + 8, sat, 0.5); b = fromHsl(hue - 14, sat * 0.95, 0.22);
  } else {                            // cuerpo de color → fondo profundo de un tono vecino «espacial» para que destaque
    const hue = bh < 75 || bh >= 300 ? bh - 70 : bh < 200 ? bh + 62 : bh < 240 ? bh + 48 : bh - 42;
    a = fromHsl(hue, 0.58, 0.4); b = fromHsl(hue + 12, 0.62, 0.15);
  }
  const out = [C(50, 50, 48, d.rad([[0, a], [1, b]], 0.4, 0.3, 0.85))];
  const tw = (i) => (anim ? `tga-twinkle tga-d${i}` : null);
  const r = def.rarity;
  if (r === 'legendario') {
    let rays = '';
    for (let i = 0; i < 8; i++) { const [x1, y1] = polar(50, 50, 60, i * 45 - 9), [x2, y2] = polar(50, 50, 60, i * 45 + 9); rays += `M50 50L${x1} ${y1}L${x2} ${y2}Z`; }
    out.push(g({ 'clip-path': k.clip }, [g({ class: anim ? 'tga-spin-slow' : null }, [P(rays, '#FFFFFF', { opacity: k.dark ? 0.4 : 0.13 })])]));
    out.push(C(50, 54, 38, d.rad([[0, '#FFF3B0', 0.75], [1, '#FFF3B0', 0]], 0.5, 0.5, 0.5)));
  } else if (r === 'epico') {
    out.push(C(50, 54, 40, d.rad([[0, tint(k.c2, 0.3), 0.6], [1, k.c2, 0]], 0.5, 0.5, 0.5)));
  }
  if (r === 'legendario' || r === 'epico') {
    out.push(g({ fill: '#FFFFFF' }, [spark(17, 26, r === 'legendario' ? 5 : 4, false, { class: tw(1) }), spark(85, 34, 3.4, false, { class: tw(3) }), r === 'legendario' ? spark(87, 66, 4.4, '#FFF3B0', { class: tw(2) }) : null, r === 'legendario' ? spark(12, 60, 3, false, { class: tw(4) }) : null]));
  } else {
    out.push(g({ fill: '#FFFFFF', opacity: 0.55 }, [C(16, 32, 1.2, false), C(84, 26, 1.5, false), C(88, 58, 1, false), r === 'raro' ? spark(14, 58, 3, false) : C(12, 60, 0.9, false)]));
  }
  return { nodes: out, rim: r === 'legendario' ? '#FFD166' : r === 'epico' ? tint(k.c2, 0.35) : mix(b, '#0B1030', 0.35) };
}

// ───────────────────────── marcos ─────────────────────────
function frameNodes(fr, d, anim) {
  const cs = fr.colors, c0 = cs[0], c1 = cs[1] ?? shade(c0, 0.22), c2 = cs[2] ?? '#FFFFFF';
  const lg = d.lin([[0, tint(c0, 0.35)], [0.5, c0], [1, c1]], 0.15, 0, 0.85, 1);
  const ik = ink(c1, 0.5);
  const ring = (r = 49.5, w = 7) => [
    C(50, 50, r, null, { stroke: ik, 'stroke-width': w + 2.6 }),
    C(50, 50, r, null, { stroke: lg, 'stroke-width': w }),
    P(`M${polar(50, 50, r + w * 0.14, 195).join(' ')}A${r + w * 0.14} ${r + w * 0.14} 0 0 1 ${polar(50, 50, r + w * 0.14, 285).join(' ')}`, null, stroke('#FFFFFF', w * 0.26, { opacity: 0.7 })),
  ];
  const around = (n, make, off = 0) => Array.from({ length: n }, (_, i) => make(i, off + i * 360 / n));
  const tw = (i) => (anim ? `tga-twinkle tga-d${(i % 5) + 1}` : null);
  const special = fr.rarity === 'legendario' || fr.rarity === 'epico';
  const sparks = special ? g({ fill: '#FFFFFF', stroke: ik, 'stroke-width': 0.7, 'stroke-opacity': 0.55 }, [spark(...polar(50, 50, 55, 220), 5.5, false, { class: tw(0) }), spark(...polar(50, 50, 56, 20), 4, false, { class: tw(2) }), spark(...polar(50, 50, 54, 110), 3.2, false, { class: tw(3) })]) : null;
  switch (fr.style) {
    case 'flames': {
      const id = d.sym(g(null, [
        P('M-6.5 0C-8.5-7-2.5-9-4-17C2.5-13 5-8 3.5-3.5C6-5 7-7.5 7.5-9.5C9.5-4 8 0 6.5 1Z', c1, stroke(ik, 1.6)),
        P('M-3 0C-4-4 0-5.5-.5-10C3-7 3.5-3 2.5 0Z', tint(c0, 0.35)),
      ]));
      return [
        around(14, (i, a) => g({ transform: `rotate(${f(a)} 50 50) translate(50 -2.6) scale(${i % 2 ? '0.62 0.44' : '0.84 0.68'})` }, [use(id, { class: anim ? `tga-flick tga-d${(i % 5) + 1}` : null })])),
        ring(49, 6.5), sparks,
      ];
    }
    case 'crystals': {
      const id = d.sym(g(null, [
        P('M-5.5 0L-4-9L0-15L4-9L5.5 0Z', tint(c0, 0.1), stroke(ik, 1.5)),
        P('M0-15L4-9L5.5 0H0Z', c1, { opacity: 0.75 }),
        P('M-2.6-8.5L-3-3', null, stroke('#FFFFFF', 1.2, { opacity: 0.9 })),
      ]));
      return [
        around(12, (i, a) => g({ transform: `rotate(${f(a)} 50 50) translate(50 -2) rotate(${i % 2 ? 12 : -7}) scale(${i % 3 === 0 ? '0.95 0.8' : i % 2 ? 0.52 : 0.66})` }, [use(id)]), 15),
        ring(49, 6.5), sparks,
      ];
    }
    case 'stars': {
      return [
        ring(49, 6),
        around(8, (i, a) => { const [x, y] = polar(50, 50, 52, a - 90); const big = i % 2 === 0; return g({ class: anim ? `tga-pop tga-d${(i % 5) + 1}` : null }, [P(starD(x, y, big ? 9 : 6, big ? 4.6 : 3.1, 5, a - 90), big ? c0 : c1, stroke(ink(c0, 0.5), 1.5))]); }),
        g({ fill: '#FFFFFF', opacity: 0.85 }, around(4, (i, a) => C(...polar(50, 50, 52, a - 93.5), 1.5, false))),
      ];
    }
    case 'rainbow': {
      const n = cs.length, w = 12 / n;
      const cloud = (x, y, s) => g({ transform: `translate(${x} ${y}) scale(${s})`, fill: '#FFFFFF', ...stroke('#8E9BD8', 1.4) }, [P('M-11 5a5 5 0 0 1 1-9.8a7 7 0 0 1 13-1.6a5.6 5.6 0 0 1 7.6 6a3 3 0 0 1-1.2 5.4Z', false)]);
      return [
        C(50, 50, 51, null, { stroke: '#4A3A8C', 'stroke-width': 16.4 }),
        C(50, 50, 51, null, { stroke: '#FFFFFF', 'stroke-width': 13.6 }),
        cs.map((c, i) => C(50, 50, 56 - w * (i + 0.5), null, { stroke: c, 'stroke-width': f(w + 0.3) })),
        P(`M${polar(50, 50, 55, 200).join(' ')}A55 55 0 0 1 ${polar(50, 50, 55, 280).join(' ')}`, null, stroke('#FFFFFF', 1.6, { opacity: 0.6 })),
        cloud(13, 91, 1.05), cloud(89, 92, 0.9), sparks,
      ];
    }
    case 'neon': {
      const tube = (r, c, cl) => g({ class: anim ? cl : null }, [
        C(50, 50, r, null, { stroke: c, 'stroke-width': 9, opacity: 0.22 }),
        C(50, 50, r, null, { stroke: c, 'stroke-width': 5, opacity: 0.5 }),
        C(50, 50, r, null, { stroke: tint(c, 0.25), 'stroke-width': 2.6 }),
        C(50, 50, r, null, { stroke: '#FFFFFF', 'stroke-width': 0.9, opacity: 0.9 }),
      ]);
      return [C(50, 50, 52, null, { stroke: '#1B1147', 'stroke-width': 13 }), tube(55, c0, 'tga-neon'), tube(49.5, c1, 'tga-neon tga-d3'), sparks];
    }
    case 'laurel': {
      const id = d.sym(g(null, [P('M0 0C-5.5-3-6.5-9 0-15C6.5-9 5.5-3 0 0Z', lg, stroke(ik, 1.4)), P('M0-2.5V-11', null, stroke('#FFF8D6', 1, { opacity: 0.7 }))]));
      const side = (sg) => Array.from({ length: 8 }, (_, i) => { const a = 90 + sg * (20 + i * 19.5); const [x, y] = polar(50, 50, 52.5, a); return [0, 1].map((j) => use(id, { transform: `translate(${x} ${y}) rotate(${f(a + (sg > 0 ? 180 : 0) + sg * (j ? 55 : -35))}) scale(${f((j ? 0.62 : 0.74) - i * 0.02)})` })); });
      return [
        ring(49, 4.5), side(1), side(-1),
        P('M43 101.5l-7 7.5l6.6-.6l1.8 5.4l5.6-10ZM57 101.5l7 7.5l-6.6-.6l-1.8 5.4l-5.6-10Z', '#E5484D', stroke(ink('#E5484D', 0.6), 1.3)),
        C(50, 101.5, 5, lg, stroke(ik, 1.5)), C(48.6, 100.2, 1.5, '#FFFFFF', { opacity: 0.7 }),
        P(starD(50, -3, 7.5, 3.7), tint(c0, 0.3), stroke(ik, 1.5)), sparks,
      ];
    }
    case 'orbit': {
      const lg2 = d.lin([[0, c1], [1, c0]], 0, 0, 1, 1);
      return [
        C(50, 50, 49.5, null, { stroke: ink(c0, 0.5), 'stroke-width': 9 }),
        C(50, 50, 49.5, null, { stroke: lg2, 'stroke-width': 6.4 }),
        P(`M${polar(50, 50, 50.6, 195).join(' ')}A50.6 50.6 0 0 1 ${polar(50, 50, 50.6, 280).join(' ')}`, null, stroke('#FFFFFF', 1.7, { opacity: 0.65 })),
        g({ class: anim ? 'tga-spin-slow' : null }, [
          C(50, 50, 58.5, null, { stroke: tint(c1, 0.3), 'stroke-width': 1.2, 'stroke-dasharray': '1 4.1', 'stroke-linecap': 'round', opacity: 0.9 }),
          g({ transform: `translate(${polar(50, 50, 58.5, -52).join(' ')})` }, [E(0, 0, 9.5, 2.8, null, { stroke: tint(c1, 0.5), 'stroke-width': 1.6, transform: 'rotate(-24)' }), C(0, 0, 5.4, c2, stroke(ink(c2, 0.55), 1.4)), C(-1.6, -1.8, 1.6, '#FFFFFF', { opacity: 0.7 })]),
          g({ transform: `translate(${polar(50, 50, 58.5, 132).join(' ')})` }, [C(0, 0, 4.2, c1, stroke(ink(c1, 0.5), 1.4)), C(-1.2, -1.3, 1.2, '#FFFFFF', { opacity: 0.7 })]),
          g({ transform: `translate(${polar(50, 50, 58.5, 222).join(' ')})` }, [C(0, 0, 2.8, tint(c0, 0.45), stroke(ink(c0, 0.5), 1.2))]),
          P(starD(...polar(50, 50, 58.5, 30), 4.6, 2.3), c2, stroke(ink(c2, 0.55), 1.2)),
        ]),
        sparks,
      ];
    }
    default:
      return ring(49.5, 7);
  }
}

const VB_FRAME = '-15 -15 130 130';

/**
 * Marco suelto (transparente por dentro). El hueco interior ocupa el 74 % del lado: coloca debajo
 * cualquier contenido circular centrado con ese diámetro.
 */
export function frameEl(idOrDef, { size = 96, animated = false, title } = {}) {
  const fr = resolve(FRAMES, idOrDef) ?? FRAMES[0];
  const d = defs();
  const s = root(VB_FRAME, { size, title, cls: 'tga-frame' });
  s.appendChild(d.el);
  s.appendChild(g(null, frameNodes(fr, d, animated)));
  return s;
}

/**
 * Avatar dentro de un medallón circular.
 * @param {string|object} idOrDef  id de AVATARS o definición { species, colors, extra, rarity }
 * @param {{size?:number|string|null, frame?:string|object|null, animated?:boolean, title?:string}} o
 */
export function avatarEl(idOrDef, { size = 96, frame = null, animated = false, title } = {}) {
  const def = resolve(AVATARS, idOrDef) ?? AVATARS[0];
  const fr = frame ? resolve(FRAMES, frame) : null;
  const d = defs();
  const s = root(fr ? VB_FRAME : '0 0 100 100', { size, title, cls: 'tga-avatar' });
  const k = ctx(def, d, animated);
  const sp = (SPECIES[def.species] ?? SPECIES.alien)(k);
  const ex = (EXTRAS[def.extra] ?? EXTRAS.ninguno)(k, sp.a, def) ?? {};
  const clip = k.clip = d.clip(C(50, 50, 47.2));
  const bg = backdrop(def, k, animated);
  s.appendChild(d.el);
  s.appendChild(g(null, [
    bg.nodes,
    g({ 'clip-path': clip }, [
      ex.fx,
      g({ class: animated ? 'tga-bob' : null }, [ex.back, sp.back, sp.body, ex.mid, sp.face, ex.front]),
    ]),
    C(50, 50, 47.6, null, { stroke: bg.rim, 'stroke-width': 2.2, opacity: fr ? 0 : 1 }),
    fr ? null : P('M12.5 33A41 41 0 0 1 33 12.5', null, stroke('#FFFFFF', 1.6, { opacity: 0.35 })),
    fr ? frameNodes(fr, d, animated) : null,
  ]));
  return s;
}

/** Atajo: avatar + marco. */
export const avatarWithFrame = (avatar, frame, opts = {}) => avatarEl(avatar, { ...opts, frame });

/** Especies, accesorios y estilos de marco soportados (para pruebas y galería). */
export const AVATAR_SPECIES = Object.keys(SPECIES);
export const AVATAR_EXTRAS = Object.keys(EXTRAS);
export const FRAME_STYLES = ['ring', 'flames', 'crystals', 'stars', 'rainbow', 'neon', 'laurel', 'orbit'];
