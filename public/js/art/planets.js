// TriviGalaxia · Arte — planetas y jefes (guardianes).
//   planetEl(packMeta, { size = 160, locked = false, animated = true, face = false, title })
//   bossEl(packMeta, { size = 200, mood = 'desafiante', animated = false, title })
// packMeta = entrada de content/packs.manifest.json: { id, colors: [c1, c2, c3], style, name }.
// viewBox 200×200. La esfera ocupa ~2/3 del lado: el resto es aire para atmósfera, anillos y lunas.
// Requiere public/js/art/art.css para la rotación de la superficie y las lunas.
import { el, g, P, C, E, R, f, stroke, root, defs, use, tint, shade, ink, mix, lum, hsl, fromHsl, rng, hash, starD, spark, polar, eye } from './core.js';

const TILE = 264;                     // ancho del mosaico de textura (coincide con @keyframes tga-scroll)
const TAU = Math.PI * 2;
export const PLANET_STYLES = ['rings', 'stripes', 'continents', 'spots', 'gas', 'craters', 'crystals', 'lava', 'ice'];
export const BOSS_MOODS = ['desafiante', 'danado', 'vencido'];

// ───────────────────────── generadores de formas ─────────────────────────
/** Mancha orgánica cerrada y suave. */
function blobD(rnd, cx, cy, rx, ry = rx, n = 8, v = 0.26) {
  const pts = [], a0 = rnd() * TAU;
  for (let i = 0; i < n; i++) { const a = a0 + i * TAU / n, k = 1 - v + rnd() * v * 2; pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]); }
  const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  let m = mid(pts[n - 1], pts[0]), d = `M${f(m[0])} ${f(m[1])}`;
  for (let i = 0; i < n; i++) { m = mid(pts[i], pts[(i + 1) % n]); d += `Q${f(pts[i][0])} ${f(pts[i][1])} ${f(m[0])} ${f(m[1])}`; }
  return d + 'Z';
}
/** Banda horizontal ondulada y periódica (encaja consigo misma cada TILE). */
function bandD(y1, y2, a1, k1, p1, a2 = a1, k2 = k1, p2 = p1, N = 22) {
  const edge = (y, a, k, p, rev) => {
    const pts = [];
    for (let i = 0; i <= N; i++) { const j = rev ? N - i : i; pts.push([j * TILE / N, y + a * Math.sin(TAU * k * j / N + p)]); }
    let d = `${f(pts[0][0])} ${f(pts[0][1])}`;
    for (let i = 1; i < N; i++) d += `Q${f(pts[i][0])} ${f(pts[i][1])} ${f((pts[i][0] + pts[i + 1][0]) / 2)} ${f((pts[i][1] + pts[i + 1][1]) / 2)}`;
    return d + `L${f(pts[N][0])} ${f(pts[N][1])}`;
  };
  return `M${edge(y1, a1, k1, p1, false)}L${edge(y2, a2, k2, p2, true)}Z`;
}
/** Reparte n posiciones x sin pisar los bordes del mosaico. */
function scatter(rnd, n, H, rMin, rMax, pad = 4) {
  const out = [];
  for (let i = 0, tries = 0; i < n && tries < n * 30; tries++) {
    const r = rnd.r(rMin, rMax), x = rnd.r(r + pad, TILE - r - pad), y = rnd.r(r * 0.4, H - r * 0.4);
    if (out.every((o) => Math.hypot(o.x - x, o.y - y) > (o.r + r) * 1.12)) { out.push({ x, y, r }); i++; }
  }
  return out;
}

// ───────────────────────── texturas por estilo ─────────────────────────
// Cada una recibe t = { rnd, H, c0, c1, c2, d } y devuelve { tex: nodos del mosaico (0..TILE × 0..H), over?: nodos fijos recortados, clouds? }
const TEX = {
  rings({ rnd, H, c0, c1, c2 }) {
    const out = [];
    const cols = [tint(c0, 0.35), mix(c0, c1, 0.55), tint(c2, 0.2), mix(c0, c1, 0.3)];
    let y = H * rnd.r(0.1, 0.18);
    for (let i = 0; i < 4; i++) { const h = H * rnd.r(0.07, 0.15); out.push(P(bandD(y, y + h, 2.5, rnd.i(1, 2), rnd() * 6, 2.5, rnd.i(1, 3), rnd() * 6), cols[i], { opacity: i === 2 ? 0.55 : 0.6 })); y += h + H * rnd.r(0.08, 0.14); }
    for (const s of scatter(rnd, 5, H, 3, 7)) out.push(E(s.x, s.y, s.r * 1.5, s.r * 0.7, tint(c0, 0.5), { opacity: 0.5 }));
    return { tex: out };
  },
  stripes({ rnd, H, c0, c1, c2, cols: own }) {
    const out = [], cols = own ?? [c1, c2, mix(c1, c0, 0.45), tint(c0, 0.5), c2, c1];
    const n = 5 + (rnd() > 0.5 ? 1 : 0), slot = H / n;
    for (let i = 0; i < n; i++) {
      const h = slot * rnd.r(0.36, 0.62), y = slot * i + (slot - h) * rnd.r(0.3, 0.7), a = rnd.r(2.2, 4.4), k = rnd.i(2, 3), p = rnd() * 6;
      out.push(P(bandD(y, y + h, a, k, p, a, k, p + rnd.r(-0.5, 0.5)), cols[i % cols.length]));
      out.push(P(bandD(y + h * 0.16, y + h * 0.3, a, k, p), '#FFFFFF', { opacity: 0.22 }));
    }
    return { tex: out };
  },
  continents({ rnd, H, c0, c1, c2 }) {
    let land = '', hi = '';
    for (const s of scatter(rnd, 7, H, 13, 26, 6)) {
      // cada continente = 2-3 lóbulos solapados → costas con entrantes, sin picos
      const lobes = rnd.i(2, 3), a0 = rnd() * TAU;
      land += blobD(rnd, s.x, s.y, s.r, s.r * 0.78, 10, 0.16);
      for (let i = 0; i < lobes; i++) { const a = a0 + i * TAU / lobes + rnd.r(-0.5, 0.5), rr = s.r * rnd.r(0.45, 0.7); land += blobD(rnd, s.x + Math.cos(a) * s.r * 0.75, s.y + Math.sin(a) * s.r * 0.55, rr, rr * 0.8, 8, 0.16); }
      hi += blobD(rnd, s.x - s.r * 0.18, s.y - s.r * 0.2, s.r * 0.5, s.r * 0.3, 8, 0.2);
      if (rnd() > 0.3) { const sg = rnd() > 0.5 ? 1 : -1; land += blobD(rnd, s.x + sg * s.r * 1.55, s.y + s.r * rnd.r(-0.7, 0.7), rnd.r(2.5, 5), rnd.r(2, 4), 6, 0.15); }
    }
    const clouds = scatter(rnd, 8, H, 6, 11).map((s) => g({ fill: '#FFFFFF', opacity: 0.82 }, [R(s.x - s.r * 1.5, s.y - s.r * 0.24, s.r * 3, s.r * 0.56, s.r * 0.28), R(s.x - s.r * 0.6, s.y - s.r * 0.6, s.r * 1.7, s.r * 0.5, s.r * 0.25)]));
    return {
      tex: [
        P(land, shade(c2, 0.38), { transform: 'translate(1.6 2.6)', opacity: 0.6 }),
        P(land, c2),
        P(land, null, { stroke: tint(c2, 0.5), 'stroke-width': 1.3, opacity: 0.55, transform: 'translate(-0.8 -1)' }),
        P(hi, tint(c2, 0.4), { opacity: 0.55 }),
      ],
      clouds,
    };
  },
  spots({ rnd, H, c0, c1, c2 }) {
    const out = [], variant = rnd.i(0, 1);
    const a = [], b = [], hl = [];
    scatter(rnd, 24, H, 5.5, 14).forEach((s, i) => {
      const dd = variant ? blobD(rnd, s.x, s.y, s.r, s.r * 0.86, 7, 0.22) : `M${f(s.x - s.r)} ${f(s.y)}a${f(s.r)} ${f(s.r * 0.92)} 0 1 0 ${f(s.r * 2)} 0a${f(s.r)} ${f(s.r * 0.92)} 0 1 0 ${f(-s.r * 2)} 0Z`;
      (i % 3 === 2 ? b : a).push(dd);
      if (s.r > 8) hl.push(`M${f(s.x - s.r * 0.55)} ${f(s.y - s.r * 0.1)}a${f(s.r * 0.5)} ${f(s.r * 0.42)} 0 0 1 ${f(s.r * 0.6)}-${f(s.r * 0.5)}`);
    });
    out.push(P(a.join(''), c1, stroke(shade(c1, 0.25), 1.5)), P(b.join(''), c2, stroke(shade(c2, 0.3), 1.5)), P(hl.join(''), null, stroke('#FFFFFF', 2, { opacity: 0.35 })));
    return { tex: out };
  },
  gas({ rnd, H, c0, c1, c2 }) {
    const out = [], cols = [mix(c0, c1, 0.5), tint(c0, 0.5), mix(c1, c2, 0.35), mix(c0, c2, 0.5), c1, tint(c2, 0.3)];
    const n = 7, slot = H / n;
    for (let i = 0; i < n; i++) {
      const y = slot * i + rnd.r(-2, 2), h = slot * rnd.r(0.5, 0.95);
      out.push(P(bandD(y, y + h, rnd.r(2.5, 5), rnd.i(2, 4), rnd() * 6, rnd.r(2.5, 5), rnd.i(2, 4), rnd() * 6), cols[i % cols.length], { opacity: rnd.r(0.55, 0.85) }));
    }
    for (const s of scatter(rnd, 3, H * 0.6, 9, 15, 8)) {
      const y = s.y + H * 0.2;
      out.push(E(s.x, y, s.r * 1.5, s.r * 0.82, tint(c2, 0.15), stroke(tint(c0, 0.6), 1.8, { 'stroke-opacity': 0.7 })), E(s.x, y, s.r * 0.9, s.r * 0.46, shade(c2, 0.18), { opacity: 0.7 }), E(s.x - s.r * 0.3, y - s.r * 0.12, s.r * 0.34, s.r * 0.16, '#FFFFFF', { opacity: 0.6 }));
    }
    for (const s of scatter(rnd, 7, H, 5, 10)) out.push(R(s.x - s.r * 1.4, s.y, s.r * 2.8, 2.4, 1.2, '#FFFFFF', { opacity: 0.32 }));
    return { tex: out };
  },
  craters({ rnd, H, c0, c1, c2 }) {
    const pit = [], rim = [], lip = [], dots = [];
    for (const s of scatter(rnd, 13, H, 4, 14)) {
      const { x, y, r } = s, ry = r * 0.9;
      pit.push(`M${f(x - r)} ${f(y)}a${f(r)} ${f(ry)} 0 1 0 ${f(r * 2)} 0a${f(r)} ${f(ry)} 0 1 0 ${f(-r * 2)} 0Z`);
      rim.push(`M${f(x - r * 0.9)} ${f(y + ry * 0.42)}A${f(r)} ${f(ry)} 0 0 0 ${f(x + r * 0.42)} ${f(y + ry * 0.9)}`);
      lip.push(`M${f(x - r * 0.72)} ${f(y - ry * 0.5)}A${f(r * 0.86)} ${f(ry * 0.86)} 0 0 1 ${f(x + r * 0.5)} ${f(y - ry * 0.72)}`);
    }
    for (const s of scatter(rnd, 16, H, 1, 2.2)) dots.push(C(s.x, s.y, s.r));
    return { tex: [
      P(bandD(H * 0.36, H * 0.5, 4, 2, rnd() * 6, 5, 3, rnd() * 6), mix(c0, c1, 0.4), { opacity: 0.45 }),
      P(pit.join(''), mix(c0, c1, 0.62), stroke(shade(c1, 0.12), 1.4)),
      P(lip.join(''), null, stroke(shade(c1, 0.3), 2.6, { opacity: 0.55 })),
      P(rim.join(''), null, stroke(tint(c0, 0.55), 2.2, { opacity: 0.8 })),
      g({ fill: c2 }, dots), g({ fill: c2, opacity: 0.3 }, dots.filter((_, i) => i % 3 === 0).map((n) => C(+n.getAttribute('cx'), +n.getAttribute('cy'), +n.getAttribute('r') * 2.4))),
    ] };
  },
  crystals({ rnd, H, c0, c1, c2 }) {
    const cols = [tint(c0, 0.45), c0, mix(c0, c1, 0.45), mix(c0, c1, 0.8), tint(c2, 0.1)], paths = cols.map(() => '');
    const nx = 9, ny = Math.round(H / (TILE / nx)), cw = TILE / nx, ch = H / ny, lat = [];
    for (let j = 0; j <= ny; j++) { lat.push([]); for (let i = 0; i < nx; i++) lat[j].push([i * cw + (i ? rnd.r(-cw, cw) * 0.24 : 0), j * ch + (j && j < ny ? rnd.r(-ch, ch) * 0.24 : 0)]); lat[j].push([TILE, lat[j][0][1]]); }
    const tri = (a, b, c2_, ci) => { paths[ci] += `M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}L${f(c2_[0])} ${f(c2_[1])}Z`; };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const A = lat[j][i], B = lat[j][i + 1], Cc = lat[j + 1][i + 1], D = lat[j + 1][i];
      const pick = () => (rnd() < 0.1 ? 4 : rnd.i(0, 3));
      if ((i + j) % 2) { tri(A, B, D, pick()); tri(B, Cc, D, pick()); } else { tri(A, B, Cc, pick()); tri(A, Cc, D, pick()); }
    }
    return { tex: [g({ 'stroke-linejoin': 'round', 'stroke-width': 1.1, stroke: tint(c0, 0.7), 'stroke-opacity': 0.55 }, paths.map((dd, i) => P(dd, cols[i])))] };
  },
  lava({ rnd, H, c0, c1, c2 }) {
    const rock = [], pool = [], river = [];
    for (const s of scatter(rnd, 7, H, 9, 20)) rock.push(blobD(rnd, s.x, s.y, s.r * 1.2, s.r * 0.8, 8, 0.3));
    for (let i = 0; i < 2; i++) { const y = H * (0.3 + i * 0.36) + rnd.r(-5, 5), a = rnd.r(6, 10), k = rnd.i(2, 3), p = rnd() * 6, w = rnd.r(4, 6); river.push(bandD(y, y + w, a, k, p, a * 0.9, k, p + 0.25)); }
    for (const s of scatter(rnd, 6, H, 4, 9)) pool.push(blobD(rnd, s.x, s.y, s.r * 1.3, s.r * 0.85, 7, 0.25));
    const hot = river.join('') + pool.join('');
    return { tex: [
      P(rock.join(''), mix(c0, c1, 0.75), stroke(shade(c1, 0.2), 1.4, { opacity: 0.8 })),
      P(hot, c2, stroke(c2, 7, { 'stroke-opacity': 0.3 })),
      P(hot, mix(c2, '#FFB703', 0.3), stroke(shade(c2, 0.3), 1.4)),
      P(river.join(''), null, stroke('#FFF3B0', 1.4, { opacity: 0.75, transform: 'translate(0 -0.6) scale(1 0.985)' })),
      P(pool.join(''), '#FFF3B0', { opacity: 0.6, transform: 'translate(0 -1)', 'stroke-width': 0 }),
      g({ fill: '#FFF3B0', opacity: 0.9 }, scatter(rnd, 9, H, 0.9, 1.8).map((s) => C(s.x, s.y, s.r))),
    ] };
  },
  ice({ rnd, H, c0, c1, c2, R: rad }) {
    const floe = [], crack = [];
    for (const s of scatter(rnd, 8, H * 0.56, 8, 17)) {
      const y = s.y + H * 0.22, n = rnd.i(5, 7), a0 = rnd() * TAU;
      let dd = '';
      for (let i = 0; i < n; i++) { const a = a0 + i * TAU / n, k = rnd.r(0.7, 1.15); dd += `${i ? 'L' : 'M'}${f(s.x + Math.cos(a) * s.r * 1.25 * k)} ${f(y + Math.sin(a) * s.r * 0.7 * k)}`; }
      floe.push(dd + 'Z');
      crack.push(`M${f(s.x - s.r * 0.5)} ${f(y)}l${f(s.r * 0.4)} ${f(-s.r * 0.2)}l${f(s.r * 0.3)} ${f(s.r * 0.25)}`);
    }
    const cap = (top) => { const y = top ? H * 0.17 : H * 0.85; return P(top ? bandD(-8, y, 0, 1, 0, 4.5, 6, rnd() * 6) : bandD(y, H + 8, 4.5, 5, rnd() * 6, 0, 1, 0), '#FFFFFF', stroke(tint(c2, 0.3), 1.6)); };
    return { tex: [
      P(bandD(H * 0.4, H * 0.5, 4, 2, rnd() * 6, 5, 3, rnd() * 6), tint(c0, 0.3), { opacity: 0.4 }),
      P(floe.join(''), tint(c2, 0.35), stroke(c2, 1.6, { opacity: 0.92 })),
      P(crack.join(''), null, stroke(mix(c0, c1, 0.3), 1.3, { opacity: 0.6 })),
      cap(true), cap(false),
      P(bandD(H * 0.17, H * 0.21, 4.5, 6, 0, 4.5, 6, 0.4), tint(c2, 0.2), { opacity: 0.5 }),
    ] };
  },
};

// ───────────────────────── candado ─────────────────────────
function padlock(d, x, y, s) {
  const gold = d.lin([[0, '#FFE9A0'], [0.5, '#FFC83D'], [1, '#F08A24']]);
  return g({ transform: `translate(${x} ${y}) scale(${s})` }, [
    P('M-11-8v-9a11 11 0 0 1 22 0v9', null, stroke('#5C3A21', 10)),
    P('M-11-8v-9a11 11 0 0 1 22 0v9', null, stroke('#D9E2F5', 5.6)),
    P('M-11-12v-5a11 11 0 0 1 8-10.6', null, stroke('#FFFFFF', 1.8, { opacity: 0.9 })),
    R(-21, -10, 42, 34, 9, gold, stroke('#5C3A21', 2.4)),
    R(-17, -6.5, 34, 6, 3, '#FFFFFF', { opacity: 0.45 }),
    P('M0 2a4.6 4.6 0 0 1 2.6 8.4l1.6 7h-8.4l1.6-7A4.6 4.6 0 0 1 0 2Z', '#5C3A21'),
  ]);
}

// ───────────────────────── Planeta Banderas ─────────────────────────
// Se reconoce por sus banderas, siempre inventadas (nunca la de un país): una ondeando y una cuerda de banderines.
const withFlags = (pack) => pack.id === 'banderas';
/** Bandera de cola de golondrina en su mástil. Pie del mástil en (0,0); alto L, tela de w × h (w negativo = ondea hacia la izquierda). */
function flag(L, w, h, { cloth, mark, pole = '#F4F6FF', wood = '#7C86B8', cls = null }) {
  const x = (k) => f(w * k), y = (v) => f(v - L), ly = (v) => f(v), sw = Math.max(2, h * 0.075);
  const d = `M0 ${y(3)}C${x(0.22)} ${y(-h * 0.2)} ${x(0.42)} ${y(3 + h * 0.3)} ${x(0.66)} ${y(3)}S${x(0.92)} ${y(-h * 0.1)} ${x(1)} ${y(0)}L${x(0.82)} ${y(h * 0.55)}L${x(1)} ${y(h)}C${x(0.92)} ${y(h * 0.94)} ${x(0.84)} ${y(h * 0.95)} ${x(0.66)} ${y(3 + h)}S${x(0.22)} ${y(h * 0.8)} 0 ${y(3 + h)}Z`;
  return [
    P(`M0 0V${ly(-L)}`, null, stroke(ink(wood, 0.6), sw * 2.9)), P(`M0 0V${ly(-L)}`, null, stroke(pole, sw * 1.35)),
    g({ class: cls }, [
      P(d, cloth, stroke(ink(cloth, 0.42), sw)),
      P(`M${x(0.06)} ${y(h * 0.22)}C${x(0.24)} ${y(-h * 0.02)} ${x(0.42)} ${y(h * 0.5)} ${x(0.66)} ${y(h * 0.24)}`, null, stroke('#FFFFFF', sw * 1.1, { opacity: 0.6 })),
      P(starD(w * 0.42, h * 0.64 - L, h * 0.3, h * 0.145), mark),
    ]),
    C(0, -L - sw * 0.6, sw * 1.7, cloth, stroke(ink(cloth, 0.42), sw * 0.8)),
  ];
}
/** La misma bandera sin viento: la tela cuelga, arrugada, a la izquierda del mástil. */
function limpFlag(L, cloth, mark) {
  return [
    P(`M0 0V${-L}`, null, stroke(ink('#8A6A3A', 0.6), 7)), P(`M0 0V${-L}`, null, stroke('#E2B26A', 3.2)),
    P(`M0 ${3 - L}C-10 ${1 - L} -20 ${8 - L} -22 ${20 - L}C-24 ${32 - L} -30 ${40 - L} -27 ${54 - L}L-18 ${47 - L}L-13 ${58 - L}L-8 ${46 - L}L0 ${50 - L}Z`, cloth, stroke(ink(cloth, 0.42), 2.6)),
    P(`M-7 ${7 - L}C-10 ${20 - L} -8 ${30 - L} -9 ${42 - L}M-15 ${12 - L}C-17 ${24 - L} -18 ${32 - L} -19 ${41 - L}`, null, stroke(shade(cloth, 0.3), 2.2)),
    P(starD(-13, 27 - L, 6, 2.9), mark), C(0, -L - 1.6, 4, cloth, stroke(ink(cloth, 0.42), 2)),
  ];
}
/** Banderines colgados de la curva pt(t) ∈ [x, y], t de 0 a 1. */
function bunting(pt, n, size, cols, { from = 0, to = 1, w = 2.2, cord = '#FFFFFF', edge = '#FFFFFF' } = {}) {
  const at = (t) => pt(from + (to - from) * t), line = [];
  for (let i = 0; i <= 28; i++) line.push(at(i / 28).map(f).join(' '));
  const out = [P(`M${line.join('L')}`, null, stroke(ink(edge, 0.4), w * 1.7)), P(`M${line.join('L')}`, null, stroke(cord, w))];
  for (let i = 0; i < n; i++) {
    const [ax, ay] = at((i + 0.1) / n), [bx, by] = at((i + 0.9) / n), c = cols[i % cols.length];
    out.push(P(`M${f(ax)} ${f(ay)}L${f(bx)} ${f(by)}L${f((ax + bx) / 2)} ${f((ay + by) / 2 + size)}Z`, c, stroke(ink(edge, 0.4), w * 0.75)));
  }
  return out;
}

// ───────────────────────── Planeta Fiesta ─────────────────────────
// Se reconoce por el confeti, las serpentinas y un antifaz de Carnaval con plumas.
const withParty = (pack) => pack.id === 'fiesta';
const PARTY = ['#FF5DA2', '#FFD23F', '#2EC4B6', '#FFFFFF', '#FF8A3D', '#8E7CFF'];
/** Confeti: círculos, papelitos y rizos de colores en los puntos `at` = [[x, y, r]…]. */
function confetti(rnd, at, cols, edge) {
  return at.map(([x, y, r], i) => {
    const c = cols[i % cols.length], turn = `rotate(${f(rnd.r(0, 180))} ${f(x)} ${f(y)})`, o = { ...stroke(ink(edge, 0.3), 0.9, { 'stroke-opacity': 0.45 }), transform: turn };
    if (i % 3 === 0) return C(x, y, r * 0.62, c, o);
    if (i % 3 === 1) return R(x - r, y - r * 0.42, r * 2, r * 0.84, f(r * 0.2), c, o);
    return P(`M${f(x - r)} ${f(y)}q${f(r * 0.5)} ${f(-r)} ${f(r)} 0t${f(r)} 0`, null, stroke(c, Math.max(1.6, r * 0.42), { transform: turn }));
  });
}
/** Serpentina: cinta que sigue la curva pt(t) ∈ [x, y], t de 0 a 1. */
function streamer(pt, col, { w = 4.6, edge = '#2A2350', n = 44 } = {}) {
  const line = [];
  for (let i = 0; i <= n; i++) line.push(pt(i / n).map(f).join(' '));
  const d = `M${line.join('L')}`;
  return [P(d, null, stroke(ink(edge, 0.4), w + 2.4)), P(d, null, stroke(col, w)), P(d, null, stroke('#FFFFFF', f(w * 0.28), { opacity: 0.55, 'stroke-dasharray': `${f(w * 0.6)} ${f(w * 2.4)}` }))];
}
/** Antifaz centrado en (0,0), con los ojos en (±15, 0). `holes`: color de los huecos (null si detrás hay ojos); `plume`: tres colores de pluma, o null. */
function eyeMask({ cloth, trim, holes = null, plume = null }) {
  const line = ink(trim, 0.5);
  const feather = (rot, col, L) => g({ transform: `translate(26 -9) rotate(${rot})` }, [
    P(`M0 2C-7-6-7-${L - 8} 0-${L}C7-${L - 8} 7-6 0 2Z`, col, stroke(ink(col, 0.45), 1.8)), P(`M0-2V-${L - 5}`, null, stroke('#FFFFFF', 1.2, { opacity: 0.7 })),
  ]);
  return [
    plume ? [feather(54, plume[2], 23), feather(30, plume[1], 28), feather(6, plume[0], 31)] : null,
    P('M-34-5C-31-15-12-14 0-7C12-14 31-15 34-5C37 5 29 14 17 12C9 11 5 5 0 5C-5 5-9 11-17 12C-29 14-37 5-34-5Z', cloth, stroke(line, 2.4)),
    P('M-29-6C-26-12-13-11-4-7', null, stroke('#FFFFFF', 1.6, { opacity: 0.65 })),
    holes ? [-1, 1].map((sg) => E(sg * 15, 0.5, 8.4, 5.6, holes, { ...stroke(line, 1.6), transform: `rotate(${sg * -8} ${sg * 15} 0.5)` })) : null,
    g({ fill: '#FFFFFF', ...stroke(line, 1) }, [C(-30.5, -2, 1.9), C(30.5, -2, 1.9), C(0, -1.2, 2.2)]),
  ];
}

// ───────────────────────── planeta ─────────────────────────
function grey(c, amt = 0.78) { const [h, s, l] = hsl(c); return mix(fromHsl(h, s * (1 - amt), l * 0.62 + 0.06), '#2A3270', 0.42); }

/**
 * Planeta ilustrado a partir de los colores y el estilo del manifiesto.
 * @param {{id:string, colors:string[], style:string, name?:string}} pack
 * @param {{size?:number|string|null, locked?:boolean, animated?:boolean, face?:boolean, title?:string}} o
 */
export function planetEl(pack, { size = 160, locked = false, animated = true, face = false, title } = {}) {
  const style = TEX[pack.style] ? pack.style : 'spots';
  const raw = pack.colors ?? ['#4CC9F0', '#4361EE', '#B5E48C'];
  const [c0, c1, c2] = (locked ? raw.map((c) => grey(c)) : raw).concat(['#FFFFFF', '#FFFFFF']).slice(0, 3);
  const rnd = rng(`planet:${pack.id ?? 'x'}`);
  const hasRings = style === 'rings', flags = withFlags(pack), party = withParty(pack);
  const rad = hasRings ? 54 : flags ? 57 : party ? 60 : 66, H = rad * 2, cx = 100, cy = flags ? 109 : party ? 103 : 100;     // con banderas, más abajo: arriba va el mástil
  const tone = (c) => (locked ? grey(c) : c), flagCols = [c2, '#FFFFFF', '#2EC4B6', c1, '#FF9ECD'].map((c, i) => (i % 3 ? tone(c) : c));   // c1 y c2 ya vienen en gris
  const partyCols = PARTY.map(tone);
  const anim = animated && !locked;
  const d = defs();
  const s = root('0 0 200 200', { size, title, cls: `tga-planet${locked ? ' tga-planet--locked' : ''}` });
  s.appendChild(d.el);
  const dark = mix(shade(c1, 0.6), '#140F3D', 0.45);
  const tilt = hasRings ? rnd.r(-24, -12) : rnd.r(-22, 22);

  // ── superficie ──
  const off = rnd.r(0, TILE - H);
  const t = party
    ? { tex: confetti(rnd, [...scatter(rnd, 40, H, 4.4, 7.4), ...scatter(rnd, 46, H, 2.4, 4)].map((s) => [s.x, s.y, s.r]), partyCols, c1) }
    : TEX[style]({ rnd, H, c0, c1, c2, d, R: rad, cols: flags ? [c1, c2, flagCols[2], tint(c0, 0.75), c1, c2] : null });
  const layer = (nodes, cls) => {
    if (!nodes?.length) return null;
    if (!anim) return g({ transform: `translate(${f(cx - rad - off)} ${cy - rad})` }, nodes);
    const id = d.sym(g(null, nodes));
    return g({ transform: `translate(${f(cx - rad - off)} ${cy - rad})` }, [g({ class: cls }, [use(id), use(id, { x: TILE })])]);
  };
  const speed = ['tga-scroll', 'tga-scroll tga-scroll--b', 'tga-scroll tga-scroll--c'][rnd.i(0, 2)];
  const clip = d.clip(C(cx, cy, rad));
  const sphere = [
    C(cx, cy, rad + 11, d.rad([[0, c0, 0], [f(rad / (rad + 11)) - 0.02, c0, locked ? 0.12 : 0.42], [1, c0, 0]], 0.5, 0.5, 0.5)),
    C(cx, cy, rad, d.rad([[0, tint(c0, 0.3)], [0.55, c0], [1, mix(c0, c1, 0.85)]], 0.34, 0.3, 0.85)),
    g({ 'clip-path': clip }, [
      g({ opacity: locked ? 0.5 : 1 }, [layer(t.tex, speed), layer(t.clouds, 'tga-scroll tga-scroll--fast')]),
      hasRings ? g({ transform: `rotate(${f(tilt)} ${cx} ${cy})` }, [E(cx, cy + rad * 0.2, rad * 1.5, rad * 0.26, dark, { opacity: 0.22 })]) : null,
      C(cx, cy, rad, d.rad([[0, dark, 0], [0.52, dark, 0], [0.8, dark, 0.34], [1, dark, 0.72]], 0.3, 0.26, 0.9)),
      C(cx - rad * 0.36, cy - rad * 0.4, rad * 0.62, d.rad([[0, '#FFFFFF', locked ? 0.25 : 0.55], [1, '#FFFFFF', 0]], 0.5, 0.5, 0.5)),
      E(cx - rad * 0.46, cy - rad * 0.56, rad * 0.24, rad * 0.11, '#FFFFFF', { opacity: locked ? 0.25 : 0.6, transform: `rotate(-36 ${f(cx - rad * 0.46)} ${f(cy - rad * 0.56)})` }),
      C(cx - rad * 0.74, cy - rad * 0.3, rad * 0.045, '#FFFFFF', { opacity: locked ? 0.2 : 0.6 }),
      C(cx, cy, rad - 1.6, null, { stroke: d.lin([[0, tint(c0, 0.75), 0.95], [0.5, tint(c0, 0.6), 0.25], [1, tint(c0, 0.5), 0]], 0.1, 0.1, 0.8, 0.8), 'stroke-width': 3.2 }),
      P(`M${polar(cx, cy, rad - 3.2, 100).join(' ')}A${rad - 3.2} ${rad - 3.2} 0 0 0 ${polar(cx, cy, rad - 3.2, 20).join(' ')}`, null, stroke(tint(c2, 0.4), 1.6, { opacity: locked ? 0.1 : 0.32 })),
    ]),
    C(cx, cy, rad, null, { stroke: ink(mix(c0, c1, 0.6), 0.5), 'stroke-width': 2.4 }),
  ];

  // ── anillos ──
  let ringBack = null, ringFront = null;
  if (hasRings) {
    const rx = rad * 1.7, ry = rad * 0.44, rc = lum(c2) > 0.45 ? c2 : tint(c2, 0.3);
    const arc = (r1, r2, sweep) => `M${cx - r1} ${cy}A${r1} ${r2} 0 0 ${sweep} ${cx + r1} ${cy}`;
    const bands = (sweep) => [
      P(arc(rx, ry, sweep), null, { stroke: ink(rc, 0.5), 'stroke-width': 15.5, 'stroke-linecap': 'round' }),
      P(arc(rx, ry, sweep), null, { stroke: rc, 'stroke-width': 12, 'stroke-linecap': 'round' }),
      P(arc(rx * 0.975, ry * 0.86, sweep), null, { stroke: ink(rc, 0.6), 'stroke-width': 2.2, opacity: 0.6 }),
      P(arc(rx * 0.93, ry * 0.7, sweep), null, { stroke: mix(rc, c0, 0.5), 'stroke-width': 2.6, opacity: 0.9 }),
      P(arc(rx * 1.03, ry * 1.16, sweep), null, { stroke: tint(rc, 0.6), 'stroke-width': 2.2, opacity: 0.9 }),
    ];
    const tr = { transform: `rotate(${f(tilt)} ${cx} ${cy})` };
    ringBack = g(tr, [g({ opacity: 0.8 }, bands(1))]);
    ringFront = g(tr, [bands(0), spark(cx - rx * 0.72, cy + ry * 0.72, 5, '#FFFFFF', { class: anim ? 'tga-twinkle' : null })]);
  }

  if (flags) {      // un anillo de banderines alrededor y una bandera clavada en lo alto
    const orbit = (a0, a1) => (t) => { const a = (a0 + (a1 - a0) * t) * Math.PI / 180; return [cx + Math.cos(a) * rad * 1.48, cy + rad * 0.2 + Math.sin(a) * rad * 0.44]; };
    const tr = { transform: `rotate(-8 ${cx} ${cy})` }, o = { cord: flagCols[1], edge: c1 };
    ringBack = g(tr, [g({ opacity: 0.75 }, bunting(orbit(180, 360), 8, 13, flagCols, o))]);
    ringFront = g(tr, bunting(orbit(180, 0), 9, 22, flagCols, o));
    const [x, y] = polar(cx, cy, rad - 3, -112);
    ringBack = [ringBack, g({ transform: `translate(${x} ${y}) rotate(-5)` }, flag(47, 61, 33, { cloth: c2, mark: c1, pole: tone('#F4F6FF'), cls: anim ? 'tga-wave' : null }))];
  }

  let mask = null;
  if (party) {      // una serpentina que lo rodea, otra que sale volando y, sobre los ojos, el antifaz
    const wave = (t, k, ph) => Math.sin(t * TAU * k + ph) * Math.sin(t * Math.PI) * 3.4;
    const orbit = (a0, a1, ph) => (t) => { const a = (a0 + (a1 - a0) * t) * Math.PI / 180; return [cx + Math.cos(a) * rad * 1.5, cy + rad * 0.14 + Math.sin(a) * rad * 0.4 + wave(t, 5, ph)]; };
    const tr = { transform: `rotate(-13 ${cx} ${cy})` }, o = { edge: c1 };
    const [x, y] = polar(cx, cy, rad - 3, -58);
    ringBack = [
      g({ class: anim ? 'tga-wob' : null }, streamer((t) => [x + 36 * t + Math.sin(t * TAU * 1.6) * 5 * t, y - 30 * t + Math.cos(t * TAU * 1.6) * 6 * t], partyCols[1], { ...o, w: 4, n: 30 })),
      g(tr, [g({ opacity: 0.8 }, streamer(orbit(180, 360, 0), partyCols[0], o))]),
    ];
    ringFront = g(tr, streamer(orbit(180, 0, 2), partyCols[0], o));
    if (!locked) {
      mask = g({ transform: `translate(${cx} ${f(cy + rad * 0.06)}) rotate(${face ? 0 : -7}) scale(${f(rad * 0.02)})` },
        eyeMask({ cloth: c2, trim: c1, holes: face ? null : mix(dark, c1, 0.25), plume: [partyCols[2], partyCols[0], partyCols[4]] }));
    }
  }

  // ── adornos fijos por estilo (sobresalen de la silueta) ──
  const deco = [];
  if (style === 'crystals') {
    const angs = [rnd.r(-70, -40), rnd.r(-150, -120), rnd.r(15, 45), rnd.r(120, 160)];
    angs.forEach((a, i) => {
      const [x, y] = polar(cx, cy, rad - 5, a), h = i < 2 ? rnd.r(22, 30) : rnd.r(13, 18), w = h * 0.3, col = i % 2 ? tint(c0, 0.35) : tint(c2, 0.15);
      deco.push({ behind: i > 1, node: g({ transform: `translate(${x} ${y}) rotate(${f(a + 90)})` }, [
        P(`M${f(-w)} 0L${f(-w * 0.8)} ${f(-h * 0.7)}L0 ${f(-h)}L${f(w * 0.8)} ${f(-h * 0.7)}L${f(w)} 0Z`, col, stroke(ink(mix(col, c1, 0.4), 0.55), 2)),
        P(`M0 ${f(-h)}L${f(w * 0.8)} ${f(-h * 0.7)}L${f(w)} 0H0Z`, shade(col, 0.28), { opacity: 0.6 }),
        P(`M${f(-w * 0.45)} ${f(-h * 0.62)}V${f(-h * 0.2)}`, null, stroke('#FFFFFF', 1.8, { opacity: 0.85 })),
      ]) });
    });
    if (!locked) deco.push({ node: spark(...polar(cx, cy, rad + 22, angs[0] + 26), 5.5, '#FFFFFF', { class: anim ? 'tga-twinkle tga-d2' : null }) });
  }
  if (style === 'lava') {
    const a = rnd.r(-115, -65), [x, y] = polar(cx, cy, rad - 6, a);
    deco.push({ behind: true, node: g({ transform: `translate(${x} ${y}) rotate(${f(a + 90)})` }, [
      P('M-17 4L-8-15Q0-19 8-15L17 4Z', mix(c0, c1, 0.7), stroke(ink(c1, 0.5), 2.2)),
      P('M-8-15Q0-10 8-15Q0-19-8-15Z', c2, stroke(shade(c2, 0.3), 1.4)),
      locked ? null : g({ class: anim ? 'tga-puff' : null, fill: mix(c2, '#FFD166', 0.4) }, [C(0, -25, 3.4), C(-7, -32, 2.3), C(6.5, -35, 2.8), C(1, -43, 1.8)]),
    ]) });
  }
  if (style === 'ice' && !locked) deco.push({ node: g({ fill: '#FFFFFF' }, [spark(...polar(cx, cy, rad + 13, -38), 6, false, { class: anim ? 'tga-twinkle' : null }), spark(...polar(cx, cy, rad + 9, 150), 4, false, { class: anim ? 'tga-twinkle tga-d3' : null })]) });
  if (style === 'spots' && hsl(c2)[0] > 70 && hsl(c2)[0] < 170 && (hsl(c0)[0] < 30 || hsl(c0)[0] > 330)) {   // rojo + verde = planeta-fruta con hojita
    const [x, y] = polar(cx, cy, rad - 2, -84), lc = c2;
    deco.push({ behind: true, node: g({ transform: `translate(${x} ${y})` }, [
      P('M0 3Q-1-6 3-12', null, stroke(ink(lc, 0.5), 5.4)), P('M0 3Q-1-6 3-12', null, stroke(shade(lc, 0.35), 2.6)),
      g({ class: anim ? 'tga-wob' : null }, [P('M3-11C8-24 22-26 30-22C26-10 14-6 3-11Z', lc, stroke(ink(lc, 0.5), 2.2)), P('M6-12Q16-18 26-21', null, stroke(tint(lc, 0.5), 1.6, { opacity: 0.8 }))]),
    ]) });
  }

  if (party && !locked) deco.push({ node: g(null, confetti(rnd, [[-152, 20, 4.2], [-118, 16, 3.6], [-22, 24, 4], [148, 22, 3.6], [112, 14, 4.2]].map(([a, out, r]) => [...polar(cx, cy, rad + out, a), r]), partyCols, c1)) });

  // ── lunas ──
  const moons = [];
  const nMoons = locked || flags || party ? 0 : hasRings ? (rnd() > 0.5 ? 1 : 0) : [0, 1, 1, 2, 0][rnd.i(0, 4)];
  for (let i = 0; i < nMoons; i++) {
    const mr = rnd.r(6.5, 9.5) - i * 2, mc = [tint(c2, 0.35), '#E8ECFF', tint(c1, 0.5)][rnd.i(0, 2)], rot = rnd.r(-26, 26) + i * 40;
    const moon = () => g(null, [C(0, 0, mr, d.rad([[0, tint(mc, 0.5)], [0.6, mc], [1, shade(mc, 0.38)]]), stroke(ink(mc, 0.5), 1.8)), C(mr * 0.25, mr * 0.2, mr * 0.26, shade(mc, 0.25), { opacity: 0.6 }), C(-mr * 0.3, -mr * 0.1, mr * 0.16, shade(mc, 0.25), { opacity: 0.6 })]);
    if (anim) {
      const k = i ? 'b' : 'a';
      // los transform de atributo son la pose de reposo (sin animación / reducir movimiento)
      const orbit = (vis) => g({ transform: `translate(${cx} ${cy}) rotate(${f(rot)})` }, [g({ class: `tga-orbx tga-orb-${k}`, transform: `translate(${i ? -70 : 74} 0)` }, [g({ class: `tga-orby tga-orb-${k}`, transform: 'translate(0 22)' }, [g({ class: `${vis} tga-orb-${k}` }, [moon()])])])]);
      moons.push({ back: orbit('tga-orb-back'), front: orbit('tga-orb-front') });
    } else {
      const a = i ? 205 : 28;
      moons.push({ front: g({ transform: `translate(${f(cx + Math.cos(a * Math.PI / 180) * 88)} ${f(cy + Math.sin(a * Math.PI / 180) * 44)})` }, [moon()]) });
    }
  }

  // ── cara opcional ──
  let faceNode = null;
  if (face && !locked) {
    const er = rad * 0.13, ey = cy + rad * 0.06, ex = rad * 0.3;
    faceNode = g(null, [
      g({ fill: '#FF7FA5', opacity: 0.6 }, [E(cx - ex - er * 1.5, ey + er * 1.7, er * 1.05, er * 0.66), E(cx + ex + er * 1.5, ey + er * 1.7, er * 1.05, er * 0.66)]),
      g({ class: anim ? 'tga-blink' : null }, [[-1, 1].map((sg) => [E(cx + sg * ex, ey, er * 1.16, er * 1.3, '#FFFFFF'), eye(cx + sg * ex, ey + 0.4, er)])]),
      P(`M${f(cx - er * 0.9)} ${f(ey + er * 1.8)}Q${cx} ${f(ey + er * 2.9)} ${f(cx + er * 0.9)} ${f(ey + er * 1.8)}`, null, stroke('#FFFFFF', 4.6)),
      P(`M${f(cx - er * 0.9)} ${f(ey + er * 1.8)}Q${cx} ${f(ey + er * 2.9)} ${f(cx + er * 0.9)} ${f(ey + er * 1.8)}`, null, stroke('#2A2350', 2.4)),
    ]);
  }

  s.appendChild(g(null, [
    moons.map((m) => m.back), ringBack, deco.filter((x) => x.behind).map((x) => x.node),
    sphere,
    deco.filter((x) => !x.behind).map((x) => x.node), mask, faceNode, ringFront, moons.map((m) => m.front),
    locked ? [C(cx, cy, rad, '#0B1030', { opacity: 0.28 }), padlock(d, cx, cy + 8, rad / 44)] : null,
  ]));
  return s;
}

// ───────────────────────── jefes (guardianes) ─────────────────────────
// Silueta por estilo + rasgos por semilla (cuernos, dientes, n.º de ojos) → 24 guardianes distintos (el de Banderas, además, con las suyas, y el de Fiesta, con antifaz, plumas y serpentinas).
const BODY = {
  rings: 'M100 52C140 52 160 82 160 114C160 148 136 170 100 170C64 170 40 148 40 114C40 82 60 52 100 52Z',
  stripes: 'M100 44C132 44 150 76 152 112C154 150 132 172 100 172C68 172 46 150 48 112C50 76 68 44 100 44Z',
  continents: 'M100 54C128 54 142 72 146 96C162 108 166 132 156 150C146 168 124 172 100 172C76 172 54 168 44 150C34 132 38 108 54 96C58 72 72 54 100 54Z',
  spots: 'M100 50C136 50 158 74 158 110C158 150 136 172 100 172C64 172 42 150 42 110C42 74 64 50 100 50Z',
  gas: 'M100 48C114 40 134 48 138 62C154 62 166 78 160 94C172 106 170 128 156 136C158 154 140 168 124 164C116 176 84 176 76 164C60 168 42 154 44 136C30 128 28 106 40 94C34 78 46 62 62 62C66 48 86 40 100 48Z',
  craters: 'M72 52H128C148 52 160 66 160 86V140C160 160 148 172 128 172H72C52 172 40 160 40 140V86C40 66 52 52 72 52Z',
  crystals: 'M100 46L142 70C154 78 160 92 158 108L152 144C148 162 134 172 116 172H84C66 172 52 162 48 144L42 108C40 92 46 78 58 70Z',
  lava: 'M82 54H118C132 54 140 64 144 78L162 140C168 160 154 172 136 172H64C46 172 32 160 38 140L56 78C60 64 68 54 82 54Z',
  ice: 'M100 50C112 40 124 54 134 56C150 60 160 78 158 96C168 112 164 140 150 154C138 170 118 172 100 172C82 172 62 170 50 154C36 140 32 112 42 96C40 78 50 60 66 56C76 54 88 40 100 50Z',
};

/**
 * Guardián simpático del planeta. mood: 'desafiante' | 'danado' | 'vencido' (alias: defiant, hurt, defeated).
 */
export function bossEl(pack, { size = 200, mood = 'desafiante', animated = false, title } = {}) {
  const style = BODY[pack.style] ? pack.style : 'spots';
  const [c0, c1, c2] = (pack.colors ?? ['#4CC9F0', '#4361EE', '#B5E48C']).concat(['#FFFFFF', '#FFFFFF']).slice(0, 3);
  mood = { defiant: 'desafiante', hurt: 'danado', 'dañado': 'danado', defeated: 'vencido' }[mood] ?? mood;
  if (!BOSS_MOODS.includes(mood)) mood = 'desafiante';
  const rnd = rng(`boss:${pack.id ?? 'x'}`);
  const d = defs();
  const s = root('0 0 200 200', { size, title, cls: 'tga-boss' });
  s.appendChild(d.el);
  const I = ink(c1, 0.5), DK = '#2A2350';
  const G0 = d.rad([[0, tint(c0, 0.42)], [0.5, c0], [1, mix(c0, c1, 0.75)]]);
  const G1 = d.rad([[0, tint(c1, 0.3)], [0.6, c1], [1, shade(c1, 0.3)]]);
  const pop = lum(c2) > 0.92 ? '#FFD166' : c2;
  const o = (w = 3) => stroke(I, w);
  const ko = mood === 'vencido', hurt = mood === 'danado';
  const flags = withFlags(pack), flagCols = [pop, '#FFFFFF', '#2EC4B6', c1, '#FF9ECD'], party = withParty(pack);
  const horn = rnd.i(0, 4), teeth = rnd.i(0, 2), cyclops = !flags && !party && rnd() < 0.22, tail = !flags && !party && rnd() > 0.5;
  const clip = d.clip(P(BODY[style]));
  const bodyTop = { rings: 52, stripes: 44, continents: 54, spots: 50, gas: 46, craters: 52, crystals: 46, lava: 54, ice: 48 }[style];

  // ── detrás del cuerpo: cola, cuernos, pinchos ──
  const back = [];
  if (tail) back.push(P('M150 150Q178 152 180 128Q181 122 186 127Q192 160 152 166Z', G0, o()));
  const hornL = [
    null,
    () => [P('M66 70Q52 52 62 38Q66 34 68 40Q72 54 84 60Z', pop, o()), P('M64 44Q62 52 68 60', null, stroke('#FFFFFF', 2, { opacity: 0.5 }))],
    () => [P('M62 76Q36 66 38 40Q39 34 44 38Q46 56 76 62Z', pop, o()), P('M43 44Q44 56 56 62', null, stroke('#FFFFFF', 2, { opacity: 0.5 }))],
    () => [P('M74 62Q70 44 60 36', null, stroke(I, 8)), P('M74 62Q70 44 60 36', null, stroke(c1, 3.6)), C(59, 34, 8, pop, o(2.6)), C(56.5, 31.5, 2.4, '#FFFFFF', { opacity: 0.7 })],
    () => [C(62, 62, 15, G0, o()), C(63, 63, 7.5, c1, { opacity: 0.7 })],
  ][style === 'ice' || style === 'crystals' || style === 'gas' ? 0 : horn];
  if (flags) {      // orejas de banderín: tiesas si te desafía, caídas si le va mal
    const ear = (sg) => g({ transform: `translate(${100 + sg * 29} 66) scale(${sg} 1) rotate(${ko ? 74 : hurt ? 46 : 0})` }, [
      P('M-13 2L15-34L17 12Z', sg < 0 ? pop : '#2EC4B6', o()), P('M-1-3L12-20L12 3Z', '#FFFFFF', { opacity: 0.4 })]);
    back.push(ear(-1), ear(1));
  } else if (party) {      // penacho de plumas: tieso si te desafía, caído si le va mal
    const plume = (rot, col, L) => g({ transform: `translate(100 ${bodyTop + 14}) rotate(${rot})` }, [
      P(`M0 0C-11-12-11-${L - 12} 0-${L}C11-${L - 12} 11-12 0 0Z`, col, o(2.6)), P(`M0-6V-${L - 7}`, null, stroke('#FFFFFF', 1.8, { opacity: 0.6 }))]);
    const fan = ko ? 2.5 : hurt ? 1.6 : 1;
    back.push(plume(-50 * Math.min(fan, 1.7), PARTY[2], 58), plume(50 * Math.min(fan, 1.7), PARTY[0], 58), plume(hurt ? 9 : 0, PARTY[4], 62));
  } else if (hornL) back.push(hornL(), g({ transform: 'matrix(-1 0 0 1 200 0)' }, hornL()));
  if (style === 'crystals') back.push([[-28, 70, 76], [0, 100, 50], [26, 130, 74], [-52, 52, 104], [50, 148, 102]].map(([rot, x, y], i) => g({ transform: `translate(${x} ${y}) rotate(${rot})` }, [
    P('M-9 6L-7-18L0-30L7-18L9 6Z', i % 2 ? tint(c0, 0.3) : pop, o(2.6)), P('M0-30L7-18L9 6H0Z', shade(i % 2 ? c0 : pop, 0.25), { opacity: 0.55 }), P('M-4-16V-4', null, stroke('#FFFFFF', 2, { opacity: 0.8 })),
  ])));
  if (style === 'ice') back.push(g({ fill: '#FFFFFF', ...stroke(mix(c0, c1, 0.5), 2.6) }, [P('M70 62L60 30L84 52Z'), P('M130 62L140 30L116 52Z'), P('M90 52L100 26L110 52Z', tint(c2, 0.4))]));
  if (style === 'lava') back.push(g({ class: animated && !ko ? 'tga-flame' : null }, [
    P('M78 60C70 44 82 40 80 26C90 32 92 40 96 34C98 26 102 22 104 16C112 26 110 36 116 40C120 34 120 30 124 26C130 40 130 50 122 60Z', d.lin([[0, '#FFF3B0'], [0.5, mix(pop, '#FF9F1C', 0.4)], [1, pop]]), o(2.6)),
  ]));
  if (style === 'continents') back.push(g({ class: animated ? 'tga-wob' : null }, [P('M100 58Q98 44 104 36', null, stroke(I, 7)), P('M100 58Q98 44 104 36', null, stroke(shade(pop, 0.3), 3)), P('M104 37C110 18 132 16 142 22C136 38 120 44 104 37Z', pop, o(2.6)), P('M104 37C92 26 76 30 70 38C80 48 94 46 104 37Z', tint(pop, 0.2), o(2.6))]));
  if (style === 'rings') back.push(g({ transform: 'rotate(-14 100 120)' }, [P('M22 120A78 20 0 0 1 178 120', null, stroke(I, 14)), P('M22 120A78 20 0 0 1 178 120', null, stroke(pop, 9))]));

  // la bandera que lleva en la mano (delante del cuerpo, detrás del puño)
  const ownFlag = !flags || ko ? null : hurt
    ? g({ transform: 'translate(162 146) rotate(10)' }, limpFlag(96, pop, c1))
    : g({ transform: 'translate(163 112) rotate(9)' }, flag(92, -49, 32, { cloth: pop, mark: c1, wood: '#8A6A3A', pole: '#E2B26A', cls: animated ? 'tga-wave tga-wave--l' : null }));

  const fist = hurt ? C(164, 101, 9.4, G0, o(2.8)) : C(168.5, 82, 9.8, G0, o(2.8));

  // ── brazos y pies ──
  const armL = ko ? 'M52 120Q34 132 30 148' : hurt ? 'M52 116Q36 124 34 142' : 'M52 112Q30 104 32 82';
  const armR = ko ? 'M148 120Q164 128 172 118' : hurt ? 'M148 116Q166 122 164 100' : 'M148 112Q170 104 168 82';
  const limb = (dd) => [P(dd, null, stroke(I, 21)), P(dd, null, stroke(c0, 15)), P(dd, null, stroke(tint(c0, 0.4), 4, { opacity: 0.5, transform: 'translate(-2 -3)' }))];
  const feet = g(null, [E(76, 172, 20, 10, G1, o()), E(124, 172, 20, 10, G1, o())]);

  // ── barriga con el motivo del planeta ──
  const belly = [];
  const bc = tint(c0, 0.55);
  if (party) belly.push(confetti(rnd, scatterBoss(rnd, 15).map(([x, y, r]) => [x, y, r * 0.6]), PARTY, c1));
  else if (style === 'stripes') belly.push(g({ fill: c1, opacity: 0.55 }, [P('M30 98Q100 84 170 98V110Q100 96 30 110ZM30 126Q100 112 170 126V138Q100 124 30 138ZM30 154Q100 140 170 154V164Q100 152 30 164Z', false)]), P('M30 70Q100 56 170 70V80Q100 66 30 80Z', pop, { opacity: 0.6 }));
  else if (style === 'spots') belly.push(g({ fill: c1, opacity: 0.6 }, scatterBoss(rnd, 9).map(([x, y, r]) => C(x, y, r))), g({ fill: pop, opacity: 0.75 }, scatterBoss(rnd, 4).map(([x, y, r]) => C(x, y, r * 0.7))));
  else if (style === 'craters') belly.push(g({ fill: mix(c0, c1, 0.6), ...stroke(shade(c1, 0.15), 2) }, [C(60, 74, 9), C(146, 132, 11), C(142, 70, 6), C(56, 150, 7), C(100, 60, 5)]), g({ fill: pop }, [C(132, 96, 2.4), C(66, 104, 2), C(120, 160, 2)]));
  else if (style === 'continents') belly.push(P(blobD(rnd, 58, 140, 20, 14) + blobD(rnd, 146, 124, 16, 20) + blobD(rnd, 74, 76, 12, 9), c2, stroke(shade(c2, 0.3), 2, { opacity: 0.9 })));
  else if (style === 'gas') belly.push(g({ fill: c1, opacity: 0.4 }, [P('M30 96Q66 84 100 96T170 96V108Q134 120 100 108T30 108ZM30 140Q66 128 100 140T170 140V150Q134 162 100 150T30 150Z', false)]), E(138, 80, 14, 8, pop, { opacity: 0.6 }), E(138, 80, 7, 3.6, tint(pop, 0.5), { opacity: 0.8 }));
  else if (style === 'lava') belly.push(P('M70 172L78 150L70 136L84 120M132 172L126 152L136 140M56 110L66 122', null, stroke(pop, 9, { opacity: 0.35 })), P('M70 172L78 150L70 136L84 120M132 172L126 152L136 140M56 110L66 122', null, stroke(mix(pop, '#FFD166', 0.4), 3.6)));
  else if (style === 'ice') belly.push(P('M30 60H170V84Q160 96 150 84Q140 98 128 84Q118 96 108 84Q98 98 88 84Q78 96 68 84Q58 98 48 84Q38 94 30 84Z', '#FFFFFF', { opacity: 0.85 }), g({ fill: '#FFFFFF', opacity: 0.8 }, [spark(60, 136, 5, false), spark(144, 150, 4, false)]));
  else if (style === 'crystals') belly.push(g({ opacity: 0.5 }, [P('M100 46L142 70L100 96Z', tint(c0, 0.5)), P('M100 46L58 70L100 96Z', mix(c0, c1, 0.35)), P('M42 108L58 70L100 96L70 150Z', tint(c0, 0.25)), P('M158 108L142 70L100 96L130 150Z', mix(c0, c1, 0.6)), P('M70 150L100 96L130 150L100 172Z', mix(c0, c1, 0.3))]));
  else belly.push(g({ fill: c1, opacity: 0.35 }, [P('M30 96Q100 84 170 96V106Q100 94 30 106Z', false)]));
  belly.push(E(100, 142, 34, 26, bc, { opacity: style === 'crystals' ? 0.5 : 0.75 }));

  // ── cara ──
  const ey = 104, ex = cyclops ? 0 : 23, er = cyclops ? 15 : 11.5;
  const eyes = [];
  const sides = cyclops ? [0] : [-1, 1];
  for (const sg of sides) {
    const x = 100 + sg * ex;
    if (ko) eyes.push(eye(x, ey, er * 0.8, { mood: 'x', color: DK }));
    else if (hurt && sg <= 0 && !cyclops) eyes.push(eye(x, ey, er * 0.8, { mood: 'wince', side: 1, color: DK }));
    else eyes.push(g(null, [E(x, ey, er * 1.12, er * 1.2, '#FFFFFF', stroke(I, 2.2)), eye(x + (hurt ? 0 : 1.5), ey + (hurt ? -1 : 1.5), er * 0.66, { color: DK })]));
  }
  const brow = ko ? null : hurt
    ? P(cyclops ? 'M84 82Q100 76 116 84' : 'M64 88Q74 80 88 84M112 82Q124 78 136 86', null, stroke(I, 5))
    : P(cyclops ? 'M80 80L100 88L120 80' : 'M62 80L90 91M138 80L110 91', null, stroke(I, 6.5));
  const my = 128;
  let mouth;
  if (ko) mouth = [P(`M86 ${my}Q100 ${my - 8} 114 ${my}`, null, stroke(DK, 4)), P(`M100 ${my - 3}c-7 0-8 14 0 14s7-14 0-14Z`, '#FF7A9A', stroke(ink('#FF7A9A', 0.6), 2))];
  else if (hurt) mouth = [P(`M82 ${my + 2}q4.5-6 9 0t9 0t9 0t9 0`, null, stroke(DK, 4))];
  else {
    mouth = [P(`M76 ${my - 4}Q100 ${my + 22} 124 ${my - 4}Q100 ${my + 3} 76 ${my - 4}Z`, '#7A2540', stroke(DK, 3.2)), P(`M88 ${my + 7.5}Q100 ${my + 3} 112 ${my + 7.5}Q100 ${my + 14} 88 ${my + 7.5}Z`, '#FF7A9A')];
    const tooth = (x, w = 7) => P(`M${x} ${my - 1.6}l${w / 2} 8l${w / 2}-7.4Z`, '#FFFFFF', stroke(DK, 1.6));
    mouth.push(teeth === 0 ? tooth(108) : teeth === 1 ? [tooth(84), tooth(109)] : R(93, my + 0.4, 14, 7.5, 2.4, '#FFFFFF', stroke(DK, 1.6)));
  }
  // el antifaz del guardián de Fiesta: bien puesto, torcido si va perdiendo y por el suelo si pierde
  const ownMask = (tr) => g({ transform: tr }, eyeMask({ cloth: pop, trim: c1, holes: ko ? mix(I, c1, 0.3) : null }));
  const faceG = g(null, [
    g({ fill: '#FF7FA5', opacity: 0.55 }, [E(62, 122, 10, 6.4), E(138, 122, 10, 6.4)]),
    party && !ko ? ownMask(hurt ? `translate(103 ${ey + 3}) rotate(9) scale(1.53 1.25)` : `translate(100 ${ey}) scale(1.53 1.25)`) : null,
    g({ class: animated && !ko ? 'tga-blink' : null }, eyes), brow, mouth,
  ]);

  // ── corona y efectos de estado ──
  const crown = (tr) => g({ transform: tr }, [
    P('M-22 8L-26-14L-11-4L0-20L11-4L26-14L22 8Z', d.lin([[0, '#FFF3B0'], [0.5, '#FFD166'], [1, '#F4A300']]), stroke('#8A5A00', 3)),
    P('M-20 3H20', null, stroke('#FFF8D6', 2.2, { opacity: 0.8 })),
    C(0, -1, 3.6, '#FF5D73', stroke('#8A1F3A', 1.4)), C(-12, 1.6, 2.2, '#7FE7FF'), C(12, 1.6, 2.2, '#7FE7FF'),
  ]);
  const fx = [];
  if (ko) {
    if (flags) fx.push(bunting((t) => [44 + 98 * t, 164 + 46 * t * (1 - t) + 10 * t], 7, 14, flagCols, { edge: c1 }));
    if (party) fx.push(streamer((t) => [66 + 78 * t, 187 + Math.sin(t * TAU * 3) * 2.6], PARTY[2], { edge: c1, w: 4.2, n: 30 }), ownMask('translate(108 181) rotate(-10) scale(1 0.72)'));
    fx.push(crown('translate(160 174) rotate(24) scale(0.9)'));
    fx.push(g({ transform: 'translate(29 150) rotate(-15)' }, [P('M0 0V-64', null, stroke('#6B4423', 6.5)), P('M0 0V-64', null, stroke('#C08A4E', 3)), P('M1-63Q10-70 18-63T34-61V-41Q26-45 18-41T1-41Z', '#FFFFFF', stroke('#8E9BD8', 2.6)), P('M6-56Q12-60 17-56', null, stroke('#DCE4FF', 2))]));
    fx.push(g({ transform: `translate(100 ${bodyTop - 12})` }, [g({ class: animated ? 'tga-halo' : null }, [E(0, 0, 36, 9, null, { stroke: '#FFFFFF', 'stroke-width': 1.6, 'stroke-dasharray': '2 6', opacity: 0.5 }), P(starD(-34, 0, 8, 4), '#FFD166', stroke('#8A5A00', 1.8)), P(starD(30, -5, 6, 3), '#FFFFFF', stroke('#9AA6D6', 1.6)), P(starD(8, 8, 7, 3.5), '#FF9ECD', stroke('#A03A6E', 1.6))])]));
  } else {
    fx.push(crown(`translate(${hurt ? 112 : 100} ${bodyTop - (style === 'lava' || style === 'ice' ? 2 : 4)}) rotate(${hurt ? 16 : -6})`));
    if (hurt) {
      fx.push(g({ transform: 'translate(132 84) rotate(-24)' }, [R(-14, -6, 28, 12, 6, '#FFD9B8', stroke('#B9805A', 2)), R(-5, -6, 10, 12, 0, '#FFF1E0'), g({ fill: '#B9805A' }, [C(-9.5, 0, 1.1), C(9.5, 0, 1.1)])]));
      fx.push(P('M36 76c-7 9-9 14-5 18s11 0 9-7Z', '#9BE3FF', stroke('#3A8CC4', 2.2)));
      fx.push(g({ fill: '#FFFFFF', transform: flags ? 'translate(-100 -28)' : null }, [spark(160, 60, 7, '#FFD166', { class: animated ? 'tga-twinkle' : null }), spark(172, 78, 4, false, { class: animated ? 'tga-twinkle tga-d2' : null })]));
    } else if (party) {      // agita dos serpentinas y le llueve confeti
      const wave = (sg, col) => { const dd = `M${100 + sg * 69} 73q${sg * 9}-5 ${sg * 3}-12t${sg * 4}-12t${sg * 3}-11`; return [P(dd, null, stroke(I, 6.6)), P(dd, null, stroke(col, 3.6))]; };
      fx.push(g({ class: animated ? 'tga-wob' : null }, [wave(-1, PARTY[0]), wave(1, PARTY[1])]), confetti(rnd, [[12, 96, 4.2], [188, 92, 4], [46, 22, 4], [156, 20, 4.4], [8, 136, 3.6], [192, 132, 3.8]], PARTY, c1));
    } else fx.push(g({ fill: pop, ...stroke(I, 2) }, [P('M24 62l4 10l10 2l-9 5l1 10l-8-7l-10 3l5-9l-6-8l10 1Z'), flags ? null : P('M172 58l3 7l7 1l-6 4l1 7l-6-5l-7 2l3-6l-4-6l7 1Z')]));
  }

  const whole = g({ class: animated ? (ko ? null : 'tga-float') : null, transform: ko ? 'rotate(-7 100 172) translate(0 4)' : null }, [
    back,
    limb(armL), limb(armR), ownFlag ? [ownFlag, fist] : null, feet,
    P(BODY[style], G0, o(3.4)),
    g({ 'clip-path': clip }, [belly, E(74, 76, 22, 12, '#FFFFFF', { opacity: 0.32, transform: 'rotate(-30 74 76)' }), P(BODY[style], null, { stroke: shade(c1, 0.2), 'stroke-width': 12, opacity: 0.16, transform: 'translate(-5 -6)' })]),
    P(BODY[style], null, o(3.4)),
    style === 'rings' ? g({ transform: 'rotate(-14 100 120)' }, [P('M22 120A78 20 0 0 0 178 120', null, stroke(I, 14)), P('M22 120A78 20 0 0 0 178 120', null, stroke(pop, 9)), P('M30 124A72 16 0 0 0 110 138', null, stroke('#FFFFFF', 2.4, { opacity: 0.6 }))]) : null,
    // cinturón de banderines (al vencerlo, se le cae a los pies)
    flags && !ko ? g({ 'clip-path': clip }, bunting((t) => [44 + 112 * t, 136 + 66 * t * (1 - t)], 8, 14, flagCols, { edge: c1 })) : null,
    // faja de serpentina (al vencerlo, se le cae a los pies)
    party && !ko ? g({ 'clip-path': clip }, streamer((t) => [38 + 124 * t, 150 + 50 * t * (1 - t) + Math.sin(t * TAU * 4) * 2.4], PARTY[2], { edge: c1, w: 5 })) : null,
    faceG,
  ]);
  s.appendChild(g(null, [E(100, 184, 58, 7, '#0B1030', { opacity: 0.25 }), ko ? g(null, [whole]) : whole, fx]));
  return s;
}
function scatterBoss(rnd, n) {
  const out = [];
  for (let i = 0, tries = 0; i < n && tries < 200; tries++) {
    const x = rnd.r(46, 154), y = rnd.r(56, 166), r = rnd.r(5, 11);
    if (Math.hypot(x - 100, y - 112) < 34 && y > 86) continue;      // deja libre la cara
    if (out.every(([ox, oy, or]) => Math.hypot(ox - x, oy - y) > (or + r) * 1.2)) { out.push([x, y, r]); i++; }
  }
  return out;
}
