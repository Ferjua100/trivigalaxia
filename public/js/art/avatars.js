// TriviGalaxia · Arte — avatares y marcos.
//   avatarEl(idOrDef, { size = 96, frame = null, animated = false, title })
//   frameEl(idOrDef, { size = 96, animated = false, title })
//   avatarWithFrame(avatarIdOrDef, frameIdOrDef, opts)
// Requiere public/js/art/art.css enlazado para las animaciones (sin él se ve estático y correcto).
import { AVATARS, FRAMES } from '/shared/catalog.js';
import { GIANT_FRAMES, GIANT_FRAME_STYLES } from './marcos-gigantes.js';
import { TOURNAMENT_FRAMES, TOURNAMENT_FRAME_STYLES } from './marcos-torneo.js';
import { BIRDS_FRAME_STYLES, birdBody, birdsFrame } from './birds.js';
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
/** contorno blando y cerrado que pasa cerca de los puntos dados (curvas con el punto de control en cada vértice) */
function blobD(pts) {
  const n = pts.length, mid = (i) => `${f((pts[i % n][0] + pts[(i + 1) % n][0]) / 2)} ${f((pts[i % n][1] + pts[(i + 1) % n][1]) / 2)}`;
  let dd = `M${mid(n - 1)}`;
  for (let i = 0; i < n; i++) dd += `Q${pts[i][0]} ${pts[i][1]} ${mid(i)}`;
  return `${dd}Z`;
}

// ───────────────────────── 28 especies ─────────────────────────
// Cada una devuelve { back, body, face, a } con anclas `a` para los accesorios:
//   top: y de la coronilla · ey/ex/er: ojos · neck: y del cuello · hr/hy: radio/centro del casco · w: semiancho de la cabeza a la altura de los ojos
const SPECIES = {
  /** Los de Multiplica Birds: su dibujo del juego, sin accesorios. */
  birds: (_k, { art }) => ({ body: birdBody(art), a: {} }),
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
  // ── Camino de niveles (docs/NIVELES.md §4.5): solo salen en avatares de nivel ──
  perro(k) {
    const muzzle = lum(k.c2) > 0.8 ? k.c2 : tint(k.c0, 0.7), nose = ink(k.c1, 0.36), tongue = '#FF7A9A';
    return {
      body: [
        bust(k, k.c0, 80, 25),
        E(50, 97, 12, 9, muzzle, { opacity: 0.75 }),
        k.e(50, 53, 30, 27, k.c0),
        E(63.5, 50, 9.8, 10.8, k.c1, { opacity: 0.5, transform: 'rotate(-12 63.5 50)' }),
        E(50, 65, 14.5, 11, muzzle),
        both(() => k.p('M29 29C19 26 10 35 11 49C12 60 16 68 22 68C27 68 28 60 28 52C28 45 31 39 35 34Z', k.c1)),
        shine(41, 33, 8, 3.6),
      ],
      face: g(null, [
        face(k, 50, 13.5, 5.8, { mouth: 'none' }),
        P('M50 64v4M43.5 67.5Q46.5 71.5 50 68Q53.5 71.5 56.5 67.5', null, stroke(nose, 1.7)),
        P('M46.6 70.2Q46.4 78 50 78Q53.6 78 53.4 70.2Q50 72.4 46.6 70.2Z', tongue, stroke(ink(tongue, 0.55), 1.3)),
        P('M50 72.8v3.2', null, stroke(ink(tongue, 0.55), 1, { opacity: 0.7 })),
        E(50, 60.6, 5.6, 4, nose), E(48.4, 59.3, 1.7, 1, '#FFFFFF', { opacity: 0.6 }),
      ]),
      a: { top: 26, ey: 50, ex: 13.5, er: 5.8, neck: 80, hr: 41, hy: 52, w: 30 },
    };
  },
  capibara(k) {
    const dk = ink(k.c1, 0.4), r = 4.2;
    const calm = (x, y) => [
      P(`M${f(x - r * 0.96)} ${f(y - r * 0.3)}H${f(x + r * 0.96)}A${r} ${f(r * 1.12)} 0 1 1 ${f(x - r * 0.96)} ${f(y - r * 0.3)}Z`, DARK),
      C(x - r * 0.32, y + r * 0.14, r * 0.3, '#FFFFFF'),
      P(`M${f(x - r * 1.3)} ${f(y - r * 0.12)}Q${f(x)} ${f(y - r * 0.62)} ${f(x + r * 1.3)} ${f(y - r * 0.12)}`, null, stroke(dk, 1.8)),
    ];
    return {
      back: both(() => [k.e(26.5, 32, 6.8, 6.2, k.c0), E(27, 32.8, 3.3, 3, k.c1, { opacity: 0.8 })]),
      body: [
        bust(k, k.c0, 82, 27),
        k.p('M36 30H64C77 30 85 39 85 51V60C85 73 75 82 62 82H38C25 82 15 73 15 60V51C15 39 23 30 36 30Z', k.c0),
        P('M30 62C30 54 37 51 50 51C63 51 70 54 70 62V68C70 76 62 80.5 50 80.5C38 80.5 30 76 30 68Z', tint(k.c0, 0.32), { opacity: 0.85 }),
        P('M37.5 54C42 51 58 51 62.5 54C61 59 56 61 50 61C44 61 39 59 37.5 54Z', k.c1, { opacity: 0.7 }),
        g(stroke(k.c1, 2, { opacity: 0.5 }), [P('M44 34.5l1 4M50 33.5v4.5M56 34.5l-1 4')]),
        shine(29, 39, 8, 3.6, -18),
      ],
      face: g(null, [
        g({ fill: '#FF7FA5', opacity: 0.5 }, [E(24.5, 58, 4.6, 2.9), E(75.5, 58, 4.6, 2.9)]),
        g({ class: k.anim ? 'tga-blink' : null }, [calm(29.5, 47.5), calm(70.5, 47.5)]),
        g({ fill: dk }, [E(45.4, 57, 1.5, 2, false, { transform: 'rotate(14 45.4 57)' }), E(54.6, 57, 1.5, 2, false, { transform: 'rotate(-14 54.6 57)' })]),
        P('M50 64.5v4.5M44 69.6Q46.8 73.2 50 69Q53.2 73.2 56 69.6', null, stroke(dk, 1.7)),
      ]),
      a: { top: 30, ey: 47, ex: 20.5, er: 3.7, neck: 82, hr: 43, hy: 54, w: 34 },
    };
  },
  estrella(k) {
    const body = blobD(Array.from({ length: 10 }, (_, i) => polar(50, 51, i % 2 ? 24 : 54, -90 + i * 36)));
    return {
      body: [
        k.p(body, k.c0, 2.2),
        P(body, null, { stroke: tint(k.c0, 0.6), 'stroke-width': 1.4, opacity: 0.7, transform: 'translate(7.5 7.65) scale(0.85)' }),
        E(50, 60, 17, 11, tint(k.c0, 0.65), { opacity: 0.45 }),
        shine(45, 17.5, 4.6, 2.4, -50, 0.55), shine(22, 41.5, 5, 2.2, -12, 0.45),
        spark(71, 31, 3.4, '#FFFFFF', { opacity: 0.9, class: k.anim ? 'tga-twinkle' : null }),
      ],
      face: face(k, 49, 10.5, 6.2, { my: 60.5, mw: 5, mouth: 'open', line: ink(k.c1, 0.5) }),
      a: { top: 9, ey: 49, ex: 10.5, er: 6.2, neck: 68, hr: 0, hy: 51, w: 24 },
    };
  },
  ajolote(k) {
    const gill = (x, y, rot, s, i) => g({ transform: `translate(${x} ${y}) rotate(${rot}) scale(${s})` }, [g({ class: k.anim ? `tga-gill tga-d${i}` : null }, [
      k.p('M0-3Q1.6-8.6 5.6-4.4Q7.4-9.6 10.6-4.6Q13-8.8 14.8-3.4Q19.6 0 14.8 3.4Q13 8.8 10.6 4.6Q7.4 9.6 5.6 4.4Q1.6 8.6 0 3Z', k.c1, 1.5),
      P('M2 0H14', null, stroke(tint(k.c1, 0.55), 1.5, { opacity: 0.9 })),
    ])]);
    const ln = ink(k.c1, 0.5);
    return {
      back: both(() => [gill(27, 44, -146, 1.02, 1), gill(22, 56, 180, 1.06, 2), gill(26, 67.5, 146, 0.94, 3)]),
      body: [
        bust(k, k.c0, 82, 22), E(50, 96, 11, 8, tint(k.c0, 0.6), { opacity: 0.8 }),
        k.e(50, 57, 31, 24, k.c0),
        E(50, 68, 17, 8, tint(k.c0, 0.6), { opacity: 0.5 }),
        g({ fill: k.pop('#7CF5C4'), opacity: 0.85 }, [C(39.5, 41.5, 1.7), C(45, 38.2, 1.2), C(60.5, 40.5, 1.7), C(55, 37.6, 1.1)]),
        shine(33, 42, 8, 3.6),
      ],
      face: g(null, [
        g({ fill: '#FF4F8B', opacity: 0.4 }, [E(29.5, 62.5, 4.8, 3), E(70.5, 62.5, 4.8, 3)]),
        face(k, 54, 17, 3.9, { mouth: 'none', cheeks: false, sclera: false }),
        P('M33.5 61.5Q50 73.5 66.5 61.5', null, stroke(ln, 1.9)),
        P('M32.2 60q1.2 .6 2.2 2.6M67.8 60q-1.2 .6-2.2 2.6', null, stroke(ln, 1.5)),
      ]),
      a: { top: 33, ey: 54, ex: 17, er: 3.9, neck: 81, hr: 42, hy: 54, w: 30 },
    };
  },
  tiburon(k) {
    const belly = lum(k.c2) > 0.8 ? k.c2 : tint(k.c0, 0.8), ln = ink(k.c0, 0.5);
    let teeth = '';
    for (let i = 0; i < 6; i++) teeth += `M${f(34.4 + i * 5.2)} ${f(62.7 + (2.5 - Math.abs(i - 2.5)) * 0.66)}a2.6 3.3 0 0 0 5.2 0Z`;
    return {
      back: [
        k.p('M47 22Q53 5 67 3.5Q62 13 65 26Z', k.c1),
        both(() => k.p('M23 61Q9 63 5.5 76Q17 76 27 71Z', k.c1)),
      ],
      body: [
        bust(k, k.c0, 83, 23), E(50, 97, 13, 9, belly, { opacity: 0.9 }),
        k.p('M50 15C69 15 81 33 81 54C81 71 68 83 50 83C32 83 19 71 19 54C19 33 31 15 50 15Z', k.c0),
        P('M21.5 60C30 53 40 51 50 51C60 51 70 53 78.5 60C76 73 66 81.5 50 81.5C34 81.5 24 73 21.5 60Z', belly),
        P('M24.5 46q1.5 2.6 1 5.4M28 44.5q1.5 2.6 1 5.4M75.5 46q-1.5 2.6-1 5.4M72 44.5q-1.5 2.6-1 5.4', null, stroke(ln, 1.5, { opacity: 0.55 })),
        shine(36, 27, 8, 4),
      ],
      face: g(null, [
        face(k, 43, 13.5, 6.2, { mouth: 'none', cheeks: false }),
        P('M32 61.5Q50 66.5 68 61.5Q67 78 50 78Q33 78 32 61.5Z', '#7A2540', stroke(ln, 1.7)),
        E(50, 75, 7.5, 2.8, '#FF7A9A'),
        P(teeth, '#FFFFFF', stroke(ln, 0.9)),
        g({ fill: '#FF7FA5', opacity: 0.5 }, [E(26.5, 63, 3.6, 2.4), E(73.5, 63, 3.6, 2.4)]),
      ]),
      a: { top: 15, ey: 43, ex: 13.5, er: 6.2, neck: 83, hr: 42, hy: 50, w: 29 },
    };
  },
  koala(k) {
    const fluff = (cx, cy, r, n, b) => { let dd = ''; for (let i = 0; i <= n; i++) { const [x, y] = polar(cx, cy, r, -90 + i * 360 / n); dd += i ? `A${b} ${b} 0 0 1 ${x} ${y}` : `M${x} ${y}`; } return `${dd}Z`; };
    const nose = ink(k.c1, 0.32);
    return {
      back: both(() => [k.p(fluff(22, 35, 14, 9, 5.4), k.c0), P(fluff(22.6, 36, 7.6, 7, 3.5), tint(k.c0, 0.75), { opacity: 0.9 })]),
      body: [
        bust(k, k.c0, 81, 25), E(50, 96, 12, 9, tint(k.c0, 0.7), { opacity: 0.8 }),
        k.e(50, 56, 29.5, 26.5, k.c0),
        E(50, 71, 13, 7.5, tint(k.c0, 0.7), { opacity: 0.6 }),
        shine(34, 40, 8, 3.8),
      ],
      face: g(null, [
        face(k, 52, 15, 4.3, { mouth: 'none' }),
        P('M45.6 71Q50 74.4 54.4 71', null, stroke(nose, 1.7)),
        E(50, 60, 6.6, 8.6, nose), E(47.8, 55.4, 2.3, 1.5, '#FFFFFF', { opacity: 0.5, transform: 'rotate(-24 47.8 55.4)' }),
      ]),
      a: { top: 29.5, ey: 52, ex: 15, er: 4.3, neck: 81, hr: 43, hy: 51, w: 29 },
    };
  },
  rana(k) {
    const ln = ink(k.c0, 0.5);
    return {
      body: [
        bust(k, k.c0, 83, 24), E(50, 97, 13, 9, tint(k.c0, 0.6), { opacity: 0.8 }),
        k.p('M15.5 63C15.5 56 16.5 50 18.1 46A12 12 0 1 1 40.1 43.1Q50 40.5 59.9 43.1A12 12 0 1 1 81.9 46C83.5 50 84.5 56 84.5 63C84.5 75 69 83 50 83C31 83 15.5 75 15.5 63Z', k.c0),
        E(50, 73, 22, 8.5, tint(k.c0, 0.55), { opacity: 0.6 }),
        g({ fill: k.c1, opacity: 0.5 }, [C(21, 59, 1.8), C(24.5, 54.5, 1.2), C(79, 59, 1.8), C(75.5, 54.5, 1.2)]),
        g({ fill: '#FFFFFF', ...stroke(ln, 1.4) }, [E(28.5, 40, 8.6, 9.3), E(71.5, 40, 8.6, 9.3)]),
        shine(21.5, 32.5, 4, 2, -40, 0.45),
      ],
      face: g(null, [
        face(k, 40, 21.5, 7.2, { mouth: 'none', cheeks: false, sclera: true }),
        g({ fill: ln, opacity: 0.8 }, [E(46.6, 56, 1.1, 1.5), E(53.4, 56, 1.1, 1.5)]),
        P('M24 63.5Q50 79.5 76 63.5', null, stroke(ln, 2)),
        P('M22.4 61.2q1.4 1.2 2.6 3.6M77.6 61.2q-1.4 1.2-2.6 3.6', null, stroke(ln, 1.6)),
        g({ fill: '#FF7FA5', opacity: 0.55 }, [E(26, 69.5, 4.4, 2.8), E(74, 69.5, 4.4, 2.8)]),
      ]),
      a: { top: 39, ey: 40, ex: 21.5, er: 7.2, neck: 82, hr: 44, hy: 54, w: 33 },
    };
  },
  lobo(k) {
    const w = tint(k.c0, 0.85), nose = ink(k.c1, 0.36);
    return {
      back: both(() => [k.p('M25 44L26 9Q26.6 5.6 29.6 7.6L47 27Z', k.c0), P('M29.5 36L29.8 17L40.5 28.5Z', k.c1, { opacity: 0.8 })]),
      body: [
        bust(k, k.c0, 80, 24), E(50, 96, 12, 9, w, { opacity: 0.8 }),
        k.p('M50 25C64 25 74 33 77 45L88 55Q89.4 57 87 58L79.5 60L84 67.5Q84.6 69.6 82.4 69.6L76 69.4C69 78 60 82 50 82C40 82 31 78 24 69.4L17.6 69.6Q15.4 69.6 16 67.5L20.5 60L13 58Q10.6 57 12 55L23 45C26 33 36 25 50 25Z', k.c0),
        P('M50 26C56 26 61 29 62 33.5C57 36 52.5 42 50 51C47.5 42 43 36 38 33.5C39 29 44 26 50 26Z', k.c1, { opacity: 0.5 }),
        P('M50 53C55 53 59 58 63.5 62C68 66 65 76.5 50 79.5C35 76.5 32 66 36.5 62C41 58 45 53 50 53Z', w),
        shine(33, 35, 7.5, 3.4),
      ],
      face: g(null, [
        face(k, 49, 13.5, 5.6, { mouth: 'cat', my: 69.5, mw: 4.2, line: nose, cheeks: false }),
        P('M32.8 44.6q2.2-2.8 5.6-3.4M67.2 44.6q-2.2-2.8-5.6-3.4', null, stroke(ink(k.c1, 0.5), 1.4, { opacity: 0.8 })),
        g({ fill: '#FF7FA5', opacity: 0.45 }, [E(28.5, 58.5, 4, 2.6), E(71.5, 58.5, 4, 2.6)]),
        E(50, 64.6, 4.8, 3.4, nose), E(48.6, 63.5, 1.4, 0.9, '#FFFFFF', { opacity: 0.6 }),
      ]),
      a: { top: 25, ey: 49, ex: 13.5, er: 5.6, neck: 81, hr: 43, hy: 51, w: 31 },
    };
  },
  narval(k) {
    const horn = k.d.lin([[0, '#FFF8D0'], [1, GOLD]]), ln = ink(k.c0, 0.5);
    return {
      back: [
        both(() => k.p('M24 67Q10 66 6.5 78Q18 79 28 75Z', k.c1)),
        g({ transform: 'rotate(9 51 30)' }, [
          P('M44.6 32L50.4 2.6Q51 1.2 51.6 2.6L57.4 32Z', horn, stroke(ink(GOLD, 0.6), 1.8)),
          P('M46.2 25.6l9.2-3.200M47.5 18.6l6.6-2.400M48.8 11.8l3.9-1.5', null, stroke(ink(GOLD, 0.75), 1.3, { opacity: 0.7 })),
        ]),
      ],
      body: [
        bust(k, k.c0, 84, 22), E(50, 97, 12, 9, tint(k.c0, 0.7), { opacity: 0.85 }),
        k.c(50, 56, 30, k.c0),
        P('M22.5 64C32 70.5 68 70.5 77.5 64C75 77 65 85 50 85C35 85 25 77 22.5 64Z', tint(k.c0, 0.72)),
        g({ fill: k.c1, opacity: 0.4 }, [E(63, 34, 4.4, 3), E(70.5, 42, 2.6, 1.9), E(55, 30.5, 2, 1.4)]),
        shine(34, 38, 9, 4.6),
      ],
      face: g(null, [
        face(k, 54, 15, 5.6, { mouth: 'none' }),
        P('M43.5 65.500Q50 71 56.5 65.5', null, stroke(ln, 1.9)),
      ]),
      a: { top: 26, ey: 54, ex: 15, er: 5.6, neck: 84, hr: 41, hy: 54, w: 29 },
    };
  },
};

// ───────────────────────── 25 accesorios ─────────────────────────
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
    if (def.species === 'estrella') {   // la estrella no lleva penacho: arde por detrás, entre punta y punta
      const lick = 'M-8.5 2C-11-8-4-12-3-23C4-15 10-8 8.5 2Z', hot = lum(k.c2) > 0.9 ? '#FFB703' : k.c2;
      const one = (ang, r, sc, c, op, i) => g({ transform: `translate(${polar(50, 51, r, ang).join(' ')}) rotate(${f(ang + 90)}) scale(${sc})` }, [P(lick, c, { ...(op ? { opacity: op } : stroke(ink(hot), 1.5)), class: k.anim ? `tga-flick tga-d${(i % 5) + 1}` : null })]);
      return { back: [
        C(50, 51, 46, k.d.rad([[0, tint(hot, 0.3), 0.7], [0.7, hot, 0.35], [1, hot, 0]], 0.5, 0.5, 0.5)),
        Array.from({ length: 5 }, (_, i) => { const ang = -54 + i * 72; return [one(ang - 18, 27, 0.6, tint(hot, 0.3), 0, i), one(ang + 18, 27, 0.6, tint(hot, 0.3), 0, i + 2), one(ang, 24, 0.98, hot, 0, i + 1), one(ang, 25, 0.64, tint(k.c1, 0.2), 0.95, i + 1), one(ang, 26, 0.34, '#FFFFFF', 0.85, i + 1)]; }),
      ] };
    }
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
  // ── Camino de niveles (docs/NIVELES.md §4.5) ──
  mandarina(k, a) {
    const t = a.top, c = '#FF9A1F', lf = '#5FD068';
    return { front: [g({ class: k.anim ? 'tga-wob' : null }, [
      E(50, t - 5.4, 9.4, 8.2, k.G(c), stroke(ink(c), 1.8)),
      P(`M50 ${t - 13.4}q.4-2.2 2-3.4`, null, stroke(ink(lf, 0.5), 1.8)),
      P(`M51.6 ${t - 15.6}Q56 ${t - 21} 62 ${t - 18.6}Q59 ${t - 12.6} 51.6 ${t - 15.6}Z`, lf, stroke(ink(lf, 0.55), 1.4)),
      P(`M53.6 ${t - 16.3}Q57 ${t - 18} 60 ${t - 18}`, null, stroke(tint(lf, 0.5), 1, { opacity: 0.8 })),
      g({ fill: shade(c, 0.25), opacity: 0.55 }, [C(47, t - 3, 0.7), C(52.5, t - 1.6, 0.7), C(54.6, t - 6, 0.7), C(49.6, t - 7.4, 0.6)]),
      shine(45.6, t - 9, 3, 1.6, -30, 0.6),
    ])] };
  },
  gorra(k, a) {
    const y = a.top + 6, c = k.pop('#E63946'), visor = '#262B5E';
    return { front: [g({ transform: `rotate(-5 50 ${y})` }, [
      k.p(`M25.5 ${y - 5}C22 ${y - 19} 36 ${y - 25} 50 ${y - 25}C64 ${y - 25} 78 ${y - 19} 74.5 ${y - 5}Q50 ${y + 1} 25.5 ${y - 5}Z`, '#FFFFFF', 1.8),
      P(`M30 ${y - 16.5}Q38 ${y - 21.5} 47 ${y - 22}`, null, stroke('#FFFFFF', 1.6, { opacity: 0.9 })),
      k.p(`M28 ${y - 6.5}Q50 ${y - 0.5} 72 ${y - 6.5}L71 ${y + 1}Q50 ${y + 7} 29 ${y + 1}Z`, c, 1.6),
      k.p(`M30.5 ${y + 1.4}Q50 ${y + 7.4} 69.5 ${y + 1.4}Q70 ${y + 9.5} 50 ${y + 12}Q30 ${y + 9.5} 30.5 ${y + 1.4}Z`, visor, 1.6),
      P(`M35.5 ${y + 6}Q50 ${y + 10} 64.5 ${y + 6}`, null, stroke('#FFFFFF', 1.3, { opacity: 0.4 })),
      P(starD(50, y - 12, 5.6, 2.8), GOLD, stroke(ink(GOLD, 0.6), 1.3)),
    ])] };
  },
  'gafas-sol'(k, a) {
    const y = a.ey, x = a.ex, r = a.gr ?? a.er * 1.6, c = k.pop('#EF476F'), w = Math.min(r * 1.12, x - 1.2), h = r * 0.95;
    const glass = k.d.lin([[0, '#4B3A8C'], [1, '#17123A']]);
    const lens = (cx) => `M${f(cx - w)} ${f(y - h * 0.78)}Q${f(cx)} ${f(y - h * 1.08)} ${f(cx + w)} ${f(y - h * 0.78)}Q${f(cx + w * 1.04)} ${f(y + h * 0.92)} ${f(cx)} ${f(y + h)}Q${f(cx - w * 1.04)} ${f(y + h * 0.92)} ${f(cx - w)} ${f(y - h * 0.78)}Z`;
    const both2 = lens(50 - x) + lens(50 + x), bar = `M${f(50 - x + w - 1)} ${f(y - h * 0.62)}Q50 ${f(y - h * 0.98)} ${f(50 + x - w + 1)} ${f(y - h * 0.62)}M${f(50 - x - w)} ${f(y - h * 0.6)}L${f(50 - a.w)} ${f(y - h * 0.86)}M${f(50 + x + w)} ${f(y - h * 0.6)}L${f(50 + a.w)} ${f(y - h * 0.86)}`;
    return { front: [
      P(bar, null, stroke(ink(c, 0.5), 4.4)), P(both2, glass, stroke(ink(c, 0.5), 4.4)),
      P(bar, null, stroke(c, 2.2)), P(both2, null, stroke(c, 2.2)),
      g(stroke('#FFFFFF', 1.7, { opacity: 0.6 }), [P(`M${f(50 - x - w * 0.55)} ${f(y - h * 0.1)}l${f(w * 0.5)} ${f(-h * 0.5)}M${f(50 - x - w * 0.2)} ${f(y + h * 0.15)}l${f(w * 0.36)} ${f(-h * 0.36)}M${f(50 + x - w * 0.55)} ${f(y - h * 0.1)}l${f(w * 0.5)} ${f(-h * 0.5)}M${f(50 + x - w * 0.2)} ${f(y + h * 0.15)}l${f(w * 0.36)} ${f(-h * 0.36)}`)]),
    ] };
  },
  auriculares(k, a) {
    const y = a.ey + 1, xl = f(50 - a.w - 1.5), xr = f(50 + a.w + 1.5), c = k.pop('#4CC9F0'), band = '#3A4078';
    const cy = f((a.top - 5 - 0.25 * (y - 4)) / 0.75), arc = `M${xl} ${y - 4}C${xl} ${cy} ${xr} ${cy} ${xr} ${y - 4}`;
    const mic = `M${f(xl + 1)} ${y + 8}Q${f(xl + 2)} ${y + 17.5} ${f(xl + 11.5)} ${y + 17}`;
    const cup = (cx, sg) => [E(cx + sg * 3.6, y + 0.5, 3.2, 8.2, band, stroke(ink(band, 0.6), 1.4)), k.e(cx, y + 0.5, 6, 9.8, c, 1.8), E(cx - 1.6, y - 3.5, 1.7, 3.2, '#FFFFFF', { opacity: 0.45, transform: `rotate(18 ${cx - 1.6} ${y - 3.5})` })];
    return { front: [
      P(arc, null, stroke(ink(band, 0.6), 6.4)), P(arc, null, stroke(band, 3.8)),
      P(`M${f(50 - a.w * 0.45)} ${f(a.top - 3.2)}Q50 ${f(a.top - 6.4)} ${f(50 + a.w * 0.45)} ${f(a.top - 3.2)}`, null, stroke(tint(band, 0.45), 1.3, { opacity: 0.8 })),
      P(mic, null, stroke(ink(band, 0.6), 3.6)), P(mic, null, stroke(band, 1.6)),
      E(xl + 13, y + 16.8, 3.2, 2.5, band, stroke(ink(band, 0.6), 1.3)), C(xl + 12.2, y + 16, 0.9, '#FFFFFF', { opacity: 0.7 }),
      cup(xl, 1), cup(xr, -1),
    ] };
  },
  bicornio(k, a) {
    const y = a.top + 12, c = '#272C63', knot = '#4CC9F0';       // la escarapela, celeste: roja con estrella dorada recordaba a una insignia militar de verdad
    return { front: [
      k.p(`M21 ${y + 3}Q18.5 ${y - 3} 25 ${y - 6.5}Q37 ${y - 20} 50 ${y - 21}Q63 ${y - 20} 75 ${y - 6.5}Q81.5 ${y - 3} 79 ${y + 3}Q64 ${y - 3.5} 50 ${y - 3.5}Q36 ${y - 3.5} 21 ${y + 3}Z`, c, 1.8),
      P(`M26.5 ${y - 4.8}Q38 ${y - 17} 50 ${y - 18}Q62 ${y - 17} 73.5 ${y - 4.8}`, null, stroke(GOLD, 2)),
      P(`M23.6 ${y + 0.2}Q37 ${y - 6} 50 ${y - 6}Q63 ${y - 6} 76.4 ${y + 0.2}`, null, stroke(GOLD, 1.3, { opacity: 0.9 })),
      C(50, y - 11.6, 5.4, k.G(knot), stroke(ink(GOLD, 0.6), 1.4)),
      P(starD(50, y - 11.6, 4.2, 2), GOLD, stroke(ink(GOLD, 0.6), 0.8)),
    ] };
  },
  propulsor(k) {
    const metal = '#C9D2E6', c = k.pop('#EF476F'), hot = '#FF5D3A', fl = k.d.lin([[0, '#FFF3B0'], [0.5, '#FFB703'], [1, hot]]);
    return { back: both(() => g({ transform: 'rotate(-15 15 62)' }, [
      g({ class: k.anim ? 'tga-thrust' : null }, [P('M10 74Q8 82 15 90Q22 82 20 74Z', fl, stroke(ink(hot, 0.6), 1.5)), P('M12.6 74Q12 79 15 83.5Q18 79 17.4 74Z', '#FFF8D6', { opacity: 0.85 })]),
      k.p('M11 70h8l2.2 5h-12.4Z', '#565D8C', 1.5),
      k.p('M8.5 55a6.5 6.5 0 0 1 13 0v16h-13Z', metal, 1.8),
      P('M8.5 60.5h13v4.4h-13Z', c, stroke(ink(c, 0.6), 1.2)),
      P('M11 54.5v-1.2a3.6 3.6 0 0 1 2-3', null, stroke('#FFFFFF', 1.4, { opacity: 0.8 })),
    ])) };
  },
  anillo(k, a) {
    const cy = a.top + 7, rx = Math.min(44, a.w + 12), ry = 8, c = k.pop('#4CC9F0'), rot = `rotate(-13 50 ${cy})`;
    const half = (sw) => `M${50 - rx} ${cy}A${rx} ${ry} 0 0 ${sw} ${50 + rx} ${cy}`;
    const band = (sw) => [P(half(sw), null, { stroke: ink(c, 0.5), 'stroke-width': 6.8 }), P(half(sw), null, { stroke: c, 'stroke-width': 4.4 }), P(half(sw), null, { stroke: tint(k.c1, 0.35), 'stroke-width': 1.2 })];
    const moon = (deg, r, col, i) => { const x = 50 + rx * Math.cos(deg * Math.PI / 180), y = cy + ry * Math.sin(deg * Math.PI / 180); return g({ class: k.anim ? `tga-pop tga-d${i}` : null }, [C(x, y, r, k.G(col), stroke(ink(col, 0.55), 1.3)), C(x - r * 0.3, y - r * 0.3, r * 0.3, '#FFFFFF', { opacity: 0.75 })]); };
    return {
      back: [g({ transform: rot }, [band(1), moon(-52, 2.6, '#FFFFFF', 2)])],
      front: [g({ transform: rot }, [band(0), P(`M${f(50 - rx * 0.8)} ${f(cy + ry * 0.42)}A${rx} ${ry} 0 0 0 ${f(50 - rx * 0.2)} ${f(cy + ry * 0.86)}`, null, stroke('#FFFFFF', 1.2, { opacity: 0.65 })), moon(128, 3.6, '#FFE66D', 4)])],
    };
  },
  aura(k, a) {
    const cols = ['#FF5D73', '#FF9F1C', '#FFE66D', '#7CF5C4', '#4CC9F0', '#B388FF', '#FF8FC7'], n = 14;
    const t = a.top, dd = `M48 ${t + 1}Q47 ${t - 5.4} 55.5 ${t - 6.4}`, star = lum(k.c2) > 0.9 ? GOLD : k.c2;
    return {
      fx: [g({ class: k.anim ? 'tga-spin-slow' : null }, Array.from({ length: n }, (_, i) => {
        const [x, y] = polar(50, 50, i % 2 ? 39 : 42.5, i * 360 / n - 77), c = cols[i % cols.length];
        return i % 2 ? C(x, y, 1.8, c, { stroke: '#FFFFFF', 'stroke-width': 0.6 }) : P(sparkD(x, y, 5.2), c, { stroke: '#FFFFFF', 'stroke-width': 0.8, 'stroke-linejoin': 'round' });
      }))],
      back: [P(dd, null, stroke(ink(k.c1), 4.2)), P(dd, null, stroke(k.c1, 1.8))],
      front: [
        C(57.5, t - 6.4, 9, k.d.rad([[0, '#FFF3B0', 0.85], [1, '#FFF3B0', 0]], 0.5, 0.5, 0.5), { class: k.anim ? 'tga-pulse-soft' : null }),
        P(starD(57.5, t - 6.4, 6.2, 3.1, 5, -80), k.G(star), stroke(ink(star, 0.62), 1.5)),
        spark(66.5, t - 9.5, 2.6, '#FFFFFF', { class: k.anim ? 'tga-twinkle' : null }),
      ],
    };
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
    // ── Camino de niveles (docs/NIVELES.md §4.5) ──
    case 'comet': {
      const R0 = 54, a0 = -46, hot = ink(c2, 0.55);
      const tail = (w0, len) => { let out = '', back = ''; for (let i = 0; i <= 14; i++) { const t = i / 14, ang = a0 - t * len, w = w0 * (1 - t) ** 0.85; out += `${i ? 'L' : 'M'}${polar(50, 50, R0 + w, ang).join(' ')}`; back = `L${polar(50, 50, R0 - w, ang).join(' ')}${back}`; } return `${out}${back}Z`; };
      const [hx, hy] = polar(50, 50, R0, a0);
      return [
        ring(49.5, 4.4),
        g({ class: anim ? 'tga-spin-mid' : null }, [
          P(tail(6.4, 128), c2, stroke(hot, 1.5)),
          P(tail(4, 108), tint(c2, 0.5)), P(tail(1.7, 84), '#FFFFFF', { opacity: 0.95 }),
          g({ fill: tint(c2, 0.3), stroke: hot, 'stroke-width': 0.6, 'stroke-linejoin': 'round' }, [spark(...polar(50, 50, R0 + 8.5, a0 - 58), 3, false), spark(...polar(50, 50, R0 + 6.5, a0 - 104), 2.2, false), spark(...polar(50, 50, R0 + 4.5, a0 - 140), 1.6, false)]),
          C(hx, hy, 11.5, d.rad([[0, c2, 0.8], [1, c2, 0]], 0.5, 0.5, 0.5)),
          P(sparkD(hx, hy, 12, 0.3), tint(c2, 0.4), stroke(hot, 1.4)),
          C(hx, hy, 4.6, '#FFFFFF'), C(hx, hy, 4.6, null, { stroke: tint(c2, 0.1), 'stroke-width': 1 }),
        ]),
      ];
    }
    case 'paws': {
      const id = d.sym(g(null, [
        P('M0 6.6C-4.6 6.6-6.6 3.7-5.5 1.2C-4.5-1.3-2.3-2.7 0-2.7C2.3-2.7 4.5-1.3 5.5 1.2C6.6 3.7 4.6 6.6 0 6.6Z', false),
        E(-6, -3.3, 1.9, 2.5, false, { transform: 'rotate(-26 -6 -3.3)' }), E(-2.2, -6.5, 1.9, 2.6, false, { transform: 'rotate(-9 -2.2 -6.5)' }),
        E(2.2, -6.5, 1.9, 2.6, false, { transform: 'rotate(9 2.2 -6.5)' }), E(6, -3.3, 1.9, 2.5, false, { transform: 'rotate(26 6 -3.3)' }),
      ]));
      return [
        ring(49.5, 6),
        around(8, (i, a) => g({ transform: `rotate(${f(a)} 50 50) translate(50 ${i % 2 ? -4 : -4.6}) rotate(${i % 2 ? 14 : -12}) scale(${i % 2 ? 0.86 : 1.16})` }, [use(id, { fill: i % 2 ? tint(c0, 0.6) : c2, ...stroke(ik, 1.5), class: anim ? `tga-pop tga-d${(i % 5) + 1}` : null })]), 22.5),
        sparks,
      ];
    }
    case 'gears': {
      const gear = (ro, ri, n) => { let dd = ''; for (let i = 0; i < n; i++) { const a = i * 360 / n, w = 180 / n; dd += `${i ? 'L' : 'M'}${polar(0, 0, ri, a - w * 0.62).join(' ')}L${polar(0, 0, ro, a - w * 0.36).join(' ')}L${polar(0, 0, ro, a + w * 0.36).join(' ')}L${polar(0, 0, ri, a + w * 0.62).join(' ')}`; } return `${dd}Z`; };
      const hole = (r) => `M${-r} 0a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`;
      const eo = { 'fill-rule': 'evenodd', ...stroke(ik, 1.7) };
      const small = (ang, r, cl) => g({ transform: `translate(${polar(50, 50, 57.5, ang).join(' ')})` }, [g({ class: anim ? cl : null }, [
        P(gear(r, r * 0.72, 8) + hole(r * 0.32), c2, { 'fill-rule': 'evenodd', ...stroke(ink(c2, 0.5), 1.5) }),
        C(0, 0, r * 0.52, null, { stroke: '#FFFFFF', 'stroke-width': 0.9, opacity: 0.55 }),
      ])]);
      return [
        g({ transform: 'translate(50 50)' }, [P(gear(56.5, 52.6, 22) + hole(45.4), lg, eo)]),
        C(50, 50, 49.4, null, { stroke: tint(c0, 0.5), 'stroke-width': 1.1, opacity: 0.7 }),
        P(`M${polar(50, 50, 50.6, 195).join(' ')}A50.6 50.6 0 0 1 ${polar(50, 50, 50.6, 285).join(' ')}`, null, stroke('#FFFFFF', 1.8, { opacity: 0.7 })),
        g({ fill: tint(c0, 0.55), stroke: ik, 'stroke-width': 0.8 }, around(6, (i, a) => C(...polar(50, 50, 49.2, a + 12), 1.5, false))),
        small(-40, 9, 'tga-spin-self'), small(140, 7.4, 'tga-spin-self tga-d3'), sparks,
      ];
    }
    case 'pixels': {
      const u = 6.5, n = cs.length, sq = cs.map(() => '');
      let lights = '';
      for (let iy = -10; iy < 10; iy++) for (let ix = -10; ix < 10; ix++) {
        const x = 50 + ix * u, y = 50 + iy * u, dist = Math.hypot(x + u / 2 - 50, y + u / 2 - 50);
        if (dist < 49.6 || dist >= 57.4) continue;
        sq[(((ix * 3 + iy) % n) + n) % n] += `M${f(x)} ${f(y)}h${u}v${u}h${-u}Z`;
        lights += `M${f(x + 1.1)} ${f(y + 1.1)}h2.1v2.1h-2.1Z`;
      }
      const dark = '#1B1147', star = (x, y, s, c) => P(`M${f(x - s / 2)} ${f(y - s * 1.5)}h${s}v${s}h${s}v${s}h${-s}v${s}h${-s}v${-s}h${-s}v${-s}h${s}Z`, c, { stroke: dark, 'stroke-width': 0.8 });
      return [
        C(50, 50, 50.4, null, { stroke: dark, 'stroke-width': 9.2 }),
        sq.map((dd, i) => P(dd, cs[i], { stroke: dark, 'stroke-width': 1.1, 'stroke-linejoin': 'round', class: anim && i === n - 1 ? 'tga-neon' : null })),
        P(lights, '#FFFFFF', { opacity: 0.5 }),
        special ? [star(...polar(50, 50, 62.5, 222), 2.6, '#FFFFFF'), star(...polar(50, 50, 63, 24), 2.1, cs[2] ?? '#FFFFFF'), star(...polar(50, 50, 61.5, 112), 1.7, '#FFFFFF')] : null,
      ];
    }
    case 'flowers': {
      const leafC = shade(c2, 0.2), ip = ink(c0, 0.5);
      const fid = d.sym(g(null, [
        g({ ...stroke(ip, 1.1) }, Array.from({ length: 7 }, (_, i) => E(0, -4.7, 2.5, 3.9, false, { transform: `rotate(${f(i * 360 / 7)})` }))),
        C(0, 0, 2.9, c1, stroke(ink(c1, 0.55), 1)), C(-0.8, -0.9, 0.9, '#FFFFFF', { opacity: 0.7 }),
      ]));
      const lid = d.sym(g(null, [P('M0 0C-3.6-2.2-4.2-6.4 0-10C4.2-6.4 3.6-2.2 0 0Z', leafC, stroke(ink(leafC, 0.55), 1.2)), P('M0-1.6V-7', null, stroke(tint(c2, 0.5), 0.9, { opacity: 0.8 }))]));
      return [
        C(50, 50, 49.5, null, { stroke: ink(c2, 0.45), 'stroke-width': 8.2 }),
        C(50, 50, 49.5, null, { stroke: d.lin([[0, tint(c2, 0.3)], [1, shade(c2, 0.25)]], 0.15, 0, 0.85, 1), 'stroke-width': 5.6 }),
        P(`M${polar(50, 50, 50.4, 195).join(' ')}A50.4 50.4 0 0 1 ${polar(50, 50, 50.4, 285).join(' ')}`, null, stroke('#FFFFFF', 1.5, { opacity: 0.6 })),
        around(10, (i, a) => g({ transform: `rotate(${f(a)} 50 50) translate(50 -4) rotate(${i % 2 ? 38 : -38})` }, [use(lid)]), 18),
        around(10, (i, a) => g({ transform: `translate(${polar(50, 50, i % 2 ? 53 : 52, a - 90).join(' ')}) rotate(${i * 23}) scale(${i % 2 ? 0.78 : 1.08})` }, [use(fid, { fill: i % 2 ? tint(c0, 0.72) : c0, class: anim ? `tga-pop tga-d${(i % 5) + 1}` : null })])),
        sparks,
      ];
    }
    case 'galaxy': {
      const arm = (rot, w0, len) => { let out = '', back = ''; for (let i = 0; i <= 16; i++) { const t = i / 16, ang = rot + t * len, r = 50 + t * 10.5, w = w0 * (1 - t) ** 0.7 * Math.min(1, 0.3 + t * 9); out += `${i ? 'L' : 'M'}${polar(50, 50, r + w, ang).join(' ')}`; back = `L${polar(50, 50, r - w, ang).join(' ')}${back}`; } return `${out}${back}Z`; };
      const dust = Array.from({ length: 18 }, (_, i) => C(...polar(50, 50, 52 + ((i * 7) % 10), i * 137.5), i % 3 ? 0.8 : 1.3, i % 2 ? '#FFFFFF' : c2, { opacity: i % 3 ? 0.8 : 1 }));
      return [
        C(50, 50, 49.5, null, { stroke: ink(c0, 0.6), 'stroke-width': 9.4 }),
        C(50, 50, 49.5, null, { stroke: d.lin([[0, tint(c0, 0.3)], [0.5, c0], [1, mix(c0, c1, 0.45)]], 0.15, 0, 0.85, 1), 'stroke-width': 6.8 }),
        P(`M${polar(50, 50, 50.8, 195).join(' ')}A50.8 50.8 0 0 1 ${polar(50, 50, 50.8, 280).join(' ')}`, null, stroke('#FFFFFF', 1.6, { opacity: 0.55 })),
        g({ class: anim ? 'tga-spin-slow' : null }, [
          [0, 180].map((r0) => [
            P(arm(r0 - 60, 5.2, 205), c1, { ...stroke(ink(c1, 0.5), 1.4), 'fill-opacity': 0.9 }),
            P(arm(r0 - 56, 2.9, 180), tint(c1, 0.5)), P(arm(r0 - 52, 1.1, 140), '#FFFFFF', { opacity: 0.9 }),
            P(starD(...polar(50, 50, 57.5, r0 + 100), 3.6, 1.8), c2, stroke(ink(c2, 0.55), 1)),
          ]),
          dust,
        ]),
        sparks,
      ];
    }
    // ── Clásicos (docs/CLASICOS.md §9.4) ──
    case 'cards': {
      const arc = (i) => P(`M${polar(50, 50, 49.5, i * 90 - 90).join(' ')}A49.5 49.5 0 0 1 ${polar(50, 50, 49.5, i * 90).join(' ')}`, null, { stroke: cs[i % cs.length], 'stroke-width': 6.4 });
      const card = (c, j) => [R(-7.2, -10, 14.4, 20, 3.4, '#FFFFFF', stroke(ink(c, 0.5), 1.5)), R(-5, -7.8, 10, 15.6, 2.2, c), P(starD(0, 0, 3.9, 1.9, 5, -90), '#FFFFFF', { class: tw(j) })];
      return [
        C(50, 50, 49.5, null, { stroke: '#22304F', 'stroke-width': 9.4 }), [0, 1, 2, 3].map(arc),
        P(`M${polar(50, 50, 50.5, 195).join(' ')}A50.5 50.5 0 0 1 ${polar(50, 50, 50.5, 285).join(' ')}`, null, stroke('#FFFFFF', 1.7, { opacity: 0.7 })),
        around(4, (i, a) => g({ transform: `translate(${polar(50, 50, 53.5, a - 90).join(' ')}) rotate(${f(a)}) scale(0.94)` }, [
          g({ transform: 'translate(-5.6 0.9) rotate(-17)' }, card(cs[(i + 1) % cs.length], i)), g({ transform: 'translate(5 -0.6) rotate(12)' }, card(cs[i % cs.length], i + 2)),
        ]), 45),
      ];
    }
    case 'pencil': {      // una vuelta con lápices de colores, a mano: el trazo tiembla y repasa, y la punta aún está ahí
      const n = cs.length, from = -52, span = 316 / n, hand = (a0, a1, r, shake) => { const steps = 9; return Array.from({ length: steps + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / steps; return `${i ? 'L' : 'M'}${polar(50, 50, r + Math.sin(a * 0.31 + shake) * 0.9, a).join(' ')}`; }).join(''); };
      const tip = polar(50, 50, 50, from + 316);
      return [
        C(50, 50, 50, null, { stroke: '#FFFDF4', 'stroke-width': 9.6 }), C(50, 50, 55, null, { stroke: ink(cs[n - 1], 0.45), 'stroke-width': 1.5 }), C(50, 50, 45, null, { stroke: ink(cs[n - 1], 0.45), 'stroke-width': 1.3 }),
        cs.map((c, i) => [P(hand(from + i * span + 1.5, from + (i + 1) * span + 1.5, 50.6, i), null, stroke(c, 5)), P(hand(from + i * span + 5, from + (i + 1) * span - 3, 48.6, i + 2), null, stroke(shade(c, 0.22), 1.3, { opacity: 0.75 })), P(hand(from + i * span + 8, from + (i + 1) * span - 9, 52.4, i + 4), null, stroke('#FFFFFF', 1, { opacity: 0.65 }))]),
        g({ transform: `translate(${tip.join(' ')}) rotate(52) scale(0.72)` }, [
          P('M0 0L3.6-8.5L3.6-23.5C3.6-27.4-3.6-27.4-3.6-23.5L-3.6-8.5Z', cs[n - 1], stroke(ink(cs[n - 1], 0.55), 1.6)), P('M0 0L3.6-8.5C1.8-7.2-1.8-7.2-3.6-8.5Z', '#F6D9A8'), P('M0 0L1.4-3.2L-1.4-3.2Z', cs[n - 1]), P('M-1.2-10V-20', null, stroke('#FFFFFF', 1.4, { opacity: 0.6 })), P('M-3.6-20.6H3.6', null, stroke('#FFFFFF', 2, { opacity: 0.85 })),
        ]), sparks,
      ];
    }
    case 'abacus': {
      const rods = [[-48, 3], [48, 4], [132, 4], [-132, 3]];      // las cuentas van en los cuatro lados; arriba y abajo se ve la madera
      const bead = d.sym(g(null, [E(0, 0, 3.9, 5.6, false), P('M-1.4-3.4C-2.3-1.6-2.3 1-1.5 2.6', null, stroke('#FFFFFF', 1.1, { opacity: 0.75 }))]));
      const peg = (a) => g({ transform: `translate(${polar(50, 50, 52, a).join(' ')})` }, [C(0, 0, 5.4, lg, stroke(ik, 1.5)), C(-1.5, -1.6, 1.5, '#FFFFFF', { opacity: 0.7 })]);
      return [
        C(50, 50, 48.6, null, { stroke: ik, 'stroke-width': 7 }), C(50, 50, 48.6, null, { stroke: lg, 'stroke-width': 4.6 }),
        C(50, 50, 54.6, null, { stroke: ik, 'stroke-width': 3 }), C(50, 50, 54.6, null, { stroke: tint(c0, 0.45), 'stroke-width': 1.2 }),
        rods.map(([mid, n], r) => Array.from({ length: n * 2 }, (_, i) => {
          const a = mid - 45 + (i < n ? 8 + i * 8.6 : 82 - (2 * n - 1 - i) * 8.6), c = cs[2 + ((i < n ? r : r + 1) % (cs.length - 2))];
          return g({ transform: `rotate(${f(a + 90)} 50 50) translate(50 -4.6) rotate(0)` }, [use(bead, { fill: c, ...stroke(ink(c, 0.5), 1.3), class: i === n - 1 || i === n ? tw(r) : null })]);
        })),
        [-93, -3, 87, 177].map((a) => peg(a + 3)),
      ];
    }
    default:
      if (BIRDS_FRAME_STYLES.includes(fr.style)) return birdsFrame(fr.style).nodes;
      // Los de los crucigramas gigantes y los del modo torneo van en sus archivos; un estilo que no se conozca sale como un anillo.
      if (LAZY_FRAMES.includes(fr.style)) return lazyFrame(fr.style, { cs, d, anim, tw }, () => ring(49.5, 7));
      return (GIANT_FRAMES[fr.style] ?? TOURNAMENT_FRAMES[fr.style])?.({ cs, d, anim, tw }) ?? ring(49.5, 7);
  }
}

/** Los marcos de los ocho últimos mapas, y el del ajedrez, se piden al pintar el primero: hasta que llegan (o si no llegan), un anillo de sus colores. */
const LAZY_FRAMES = ['castle', 'cake', 'snow', 'wagon', 'rails', 'plane', 'sparks', 'wheat', 'chess'];
let lazyFrames = null;
function lazyFrame(style, o, ring) {
  if (lazyFrames) return lazyFrames[style](o);
  const hueco = g(null, ring());
  import('./marcos-ilustrados.js').then((mod) => { lazyFrames = mod.GIANT_FRAMES_2; hueco.replaceChildren(g(null, lazyFrames[style](o))); }).catch(() => {});
  return hueco;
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
  const sp = (SPECIES[def.species] ?? SPECIES.alien)(k, def);
  const ex = (EXTRAS[def.extra] ?? EXTRAS.ninguno)(k, sp.a, def) ?? {};
  const clip = k.clip = d.clip(C(50, 50, 47.2));
  const bg = backdrop(def, k, animated);
  s.appendChild(d.el);
  const hueco = fr && birdsFrame(fr.style)?.avatar;       // los de Multiplica Birds tienen el hueco más pequeño
  s.appendChild(g(hueco ? { transform: hueco } : null, [
    bg.nodes,
    g({ 'clip-path': clip }, [
      ex.fx,
      g({ class: animated ? 'tga-bob' : null }, [ex.back, sp.back, sp.body, ex.mid, sp.face, ex.front]),
    ]),
    C(50, 50, 47.6, null, { stroke: bg.rim, 'stroke-width': 2.2, opacity: fr ? 0 : 1 }),
    fr ? null : P('M12.5 33A41 41 0 0 1 33 12.5', null, stroke('#FFFFFF', 1.6, { opacity: 0.35 })),
  ]));
  if (fr) s.appendChild(g(null, frameNodes(fr, d, animated)));
  return s;
}

/** Atajo: avatar + marco. */
export const avatarWithFrame = (avatar, frame, opts = {}) => avatarEl(avatar, { ...opts, frame });

/** Especies, accesorios y estilos de marco soportados (para pruebas y galería). */
export const AVATAR_SPECIES = Object.keys(SPECIES);
export const AVATAR_EXTRAS = Object.keys(EXTRAS);
export const FRAME_STYLES = ['ring', 'flames', 'crystals', 'stars', 'rainbow', 'neon', 'laurel', 'orbit', 'comet', 'paws', 'gears', 'pixels', 'flowers', 'galaxy', 'cards', 'abacus', 'pencil', ...GIANT_FRAME_STYLES, ...LAZY_FRAMES, ...TOURNAMENT_FRAME_STYLES, ...BIRDS_FRAME_STYLES];
