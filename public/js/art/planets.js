// TriviGalaxia · Arte — planetas y jefes (guardianes).
//   planetEl(packMeta, { size = 160, locked = false, animated = true, face = false, title })
//   bossEl(packMeta, { size = 200, mood = 'desafiante', animated = false, title })
// packMeta = entrada de content/packs.manifest.json: { id, colors: [c1, c2, c3], style, name }.
// viewBox 200×200. La esfera ocupa ~2/3 del lado: el resto es aire para atmósfera, anillos y lunas.
// Requiere public/js/art/art.css para la rotación de la superficie y las lunas.
import { el, g, P, C, E, R, f, stroke, root, defs, use, tint, shade, ink, mix, lum, hsl, fromHsl, rng, hash, starD, spark, polar, eye } from './core.js';
import { MAGIC_BODY, magicBoss, magicPlanet, magicTexture, withHat } from './planeta-magia.js';
import { withHero, heroPlanet, heroBoss } from './planeta-super.js';
import { tileBossEl, tilePlanet, withTiles } from './planeta-pixel.js';
import { seatBossEl, seatPlanet, withSeat } from './planeta-cine.js';
import { bookBossEl, bookPlanet, withBook } from './planeta-libros.js';
import { pitchBossEl, pitchPlanet, withPitch } from './planeta-golazo.js';
import { rackBossEl, rackPlanet, withRack } from './planeta-personajes.js';
import { PARTY, confetti, eyeMask, streamer, withParty } from './planeta-fiesta.js';
import { drumBossEl, drumPlanet, withDrum } from './planeta-musica.js';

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

// ───────────────────────── Planeta Brújula ─────────────────────────
// Un globo terráqueo metido en una brújula: meridianos, aro con sus rayitas, y la aguja que asoma por detrás. Su guardián lleva la brújula en el cinturón y un mapa en la mano.
const withCompass = (pack) => pack.id === 'mapas';
const BRASS = '#FFC64D', NEEDLE = '#F0445A';
/** Rosa de cuatro puntas largas y cuatro cortas, centrada en (0, 0); la del norte, roja. */
function rose(r, { north = NEEDLE, light = '#FFFFFF', dark = '#9FB3D1', edge = '#1B4965' } = {}) {
  const tip = (a, long, wide, l, k) => { const [x, y] = polar(0, 0, long, a - 90), [ax, ay] = polar(0, 0, wide, a - 135), [bx, by] = polar(0, 0, wide, a - 45); return [P(`M0 0L${ax} ${ay}L${x} ${y}Z`, l), P(`M0 0L${x} ${y}L${bx} ${by}Z`, k), P(`M0 0L${ax} ${ay}L${x} ${y}L${bx} ${by}Z`, null, stroke(edge, r * 0.055))]; };
  return [[45, 135, 225, 315].map((a) => tip(a, r * 0.62, r * 0.2, BRASS, shade(BRASS, 0.25))), [90, 180, 270, 0].map((a) => tip(a, r, r * 0.24, a ? light : tint(north, 0.35), a ? dark : north)), C(0, 0, r * 0.12, BRASS, stroke(edge, r * 0.05))];
}
/** Los meridianos y paralelos de un globo de radio r centrado en (cx, cy). */
function graticule(cx, cy, r, color, w, opacity) {
  const lines = [0.34, 0.74].map((k) => E(cx, cy, r * k, r)), rows = [-0.5, 0, 0.5].map((k) => { const half = r * Math.sqrt(1 - k * k), y = cy + r * k * 0.94; return P(`M${f(cx - half)} ${f(y)}Q${f(cx)} ${f(y + r * 0.2)} ${f(cx + half)} ${f(y)}`); });
  return g({ fill: 'none', stroke: color, 'stroke-width': w, opacity }, [P(`M${cx} ${f(cy - r)}V${f(cy + r)}`), lines, rows]);
}
/** Mapa del tesoro abierto, centrado en (0, 0): dobleces, camino a rayas y una X roja. */
function chart(w, h, { limp = false } = {}) {
  const [x, y] = [w / 2, h / 2], sag = limp ? h * 0.3 : 0, edge = '#8A5A2B', third = w / 3;
  return [
    P(`M${f(-x)} ${f(-y + sag)}L${f(-x + third)} ${f(-y - 3)}L${f(x - third)} ${f(-y + 3)}L${f(x)} ${f(-y - 3 + sag)}V${f(y - 3 + sag)}L${f(x - third)} ${f(y + 3)}L${f(-x + third)} ${f(y - 3)}L${f(-x)} ${f(y + sag)}Z`, '#FFEFC4', stroke(edge, 2.8)),
    P(`M${f(-x + third)} ${f(-y - 3)}L${f(x - third)} ${f(-y + 3)}V${f(y + 3)}L${f(-x + third)} ${f(y - 3)}Z`, '#F2D795', { opacity: 0.7 }), P(`M${f(-x + third)} ${f(-y - 3)}V${f(y - 3)}M${f(x - third)} ${f(-y + 3)}V${f(y + 3)}`, null, stroke(edge, 1.4, { opacity: 0.6 })),
    P(`M${f(-x * 0.72)} ${f(y * 0.4 + sag * 0.6)}Q${f(-x * 0.4)} ${f(-y * 0.7)} ${f(-x * 0.02)} ${f(y * 0.05)}T${f(x * 0.5)} ${f(-y * 0.1 + sag * 0.4)}`, null, stroke('#2A7F9E', 2.6, { 'stroke-dasharray': '4 4.4' })),
    P(`M${f(x * 0.5)} ${f(-y * 0.55 + sag * 0.7)}l9 9m0-9l-9 9`, null, stroke(NEEDLE, 3.6)),
  ];
}

// ───────────────────────── Planeta Tictac ─────────────────────────
// Un despertador hecho planeta: el globo es la esfera, con su aro, dos campanas, patitas y las agujas dando la vuelta despacio. Su guardián lleva las agujas de bigote y un reloj de arena en la mano.
const withClock = (pack) => pack.id === 'relojes';
/** Cifras a trazos (la fuente del juego no se puede dar por cargada dentro de un dibujo): 12, 3, 6 y 9, centradas en (0, 0) y de 12 de alto. */
const CLOCK_DIGITS = [
  [0, 'M-7-4L-4.5-6V6M0.5-3.4C1-7 7.4-7 7-3C6.7-0.6 2-2 0.6 6H7.4'], [90, 'M-3-5C1.5-8 4.6-1.6-0.4-0.4C5.6 0.4 3.4 8-3.4 5.2'],
  [180, 'M2.6-6C-1.6-4-3.4-0.6-3.4 2.2A3.4 3.7 0 1 0 3.4 2.2A3.4 3.7 0 0 0-3.2 1.4'], [270, 'M-2.6 6C1.6 4 3.4 0.6 3.4-2.2A3.4 3.7 0 1 0-3.4-2.2A3.4 3.7 0 0 0 3.2-1.4'],
];
/** Aguja apuntando hacia arriba desde (0, 0), con la punta en flecha. */
const clockHand = (long, w, color, edge) => P(`M${f(-w * 0.42)} ${f(w * 0.9)}L${f(-w * 0.5)} ${f(-long * 0.62)}H${f(-w)}L0 ${f(-long)}L${f(w)} ${f(-long * 0.62)}H${f(w * 0.5)}L${f(w * 0.42)} ${f(w * 0.9)}Z`, color, stroke(edge, 2));
/** Campana de despertador apoyada en (0, 0), hacia arriba. */
const alarmBell = (r, color, edge, w = 2.4) => [P(`M0 4V${f(-r * 0.4)}`, null, stroke(edge, r * 0.42)), P(`M${f(-r)} 0A${f(r)} ${f(r * 0.98)} 0 0 1 ${f(r)} 0Q0 ${f(r * 0.34)} ${f(-r)} 0Z`, color, stroke(edge, w)), P(`M${f(-r * 0.62)} ${f(-r * 0.22)}Q${f(-r * 0.5)} ${f(-r * 0.66)} ${f(-r * 0.1)} ${f(-r * 0.76)}`, null, stroke('#FFFFFF', r * 0.13, { opacity: 0.75 })), C(0, -r * 1.08, r * 0.2, color, stroke(edge, w * 0.8))];
/** Reloj de arena de h de alto, centrado en (0, 0). `left` = parte de la arena que queda arriba. */
function hourglass(h, { left = 0.6 } = {}) {
  const y = h / 2, x = h * 0.3, wood = '#B9773B', edge = '#5C3A21', sand = '#FFC64D', bulb = (sg) => `M${f(-x * 0.78)} ${f(sg * (y - 5))}C${f(-x * 0.8)} ${f(sg * h * 0.2)} ${f(-2.6)} ${f(sg * h * 0.12)} -2 0H2C2.600 ${f(sg * h * 0.12)} ${f(x * 0.8)} ${f(sg * h * 0.2)} ${f(x * 0.78)} ${f(sg * (y - 5))}Z`;
  const top = y - 8 - (y - 14) * (1 - left), w = x * 0.66 * (0.5 + left * 0.5), low = x * 0.68;
  return [
    P(bulb(-1), '#E8F7FF', stroke(edge, 2.2)), P(bulb(1), '#E8F7FF', stroke(edge, 2.2)),
    left > 0 ? P(`M${f(-w)} ${f(-top)}Q${f(-w * 0.8)} ${f(-h * 0.14)} 0 -2Q${f(w * 0.8)} ${f(-h * 0.14)} ${f(w)} ${f(-top)}Z`, sand) : null,
    P(`M0 0V${f(y - 8)}`, null, stroke(sand, 2)), P(`M${f(-low)} ${f(y - 6)}Q${f(-low * 0.5)} ${f(y - 8 - h * 0.16 * (1.3 - left))} 0 ${f(y - 9 - h * 0.2 * (1.3 - left))}Q${f(low * 0.5)} ${f(y - 8 - h * 0.16 * (1.3 - left))} ${f(low)} ${f(y - 6)}Z`, sand),
    P(`M${f(-x * 0.48)} ${f(-y + 9)}Q${f(-x * 0.46)} ${f(-h * 0.24)} ${f(-x * 0.24)} ${f(-h * 0.15)}`, null, stroke('#FFFFFF', 2.4, { opacity: 0.9 })),
    [-1, 1].map((sg) => [R(-x, sg > 0 ? y - 6 : -y, x * 2, 6.4, 3, wood, stroke(edge, 2.2)), P(`M${f(-x + 4)} ${f(sg > 0 ? y - 4 : -y + 2.2)}H${f(x * 0.4)}`, null, stroke('#FFFFFF', 1.6, { opacity: 0.45 }))]),
  ];
}

// ───────────────────────── Planeta Hucha ─────────────────────────
// Una hucha de barro pintada a mano: redonda, con orejas de osito, patas cortas, cenefa, ranura arriba y monedas en órbita. Las monedas llevan una estrella: son de la galaxia, no de un país.
const withMoneybox = (pack) => pack.id === 'dinero';
const COIN = '#FFCB3D';
/** Moneda de radio r centrada en (0, 0). */
const starCoin = (r, color = COIN) => [C(0, 0, r, color, stroke(ink(color, 0.45), Math.max(1.6, r * 0.13))), C(0, 0, r * 0.74, tint(color, 0.35), stroke(shade(color, 0.2), Math.max(1, r * 0.08))), P(starD(0, r * 0.03, r * 0.5, r * 0.24), shade(color, 0.28)), P(`M${f(-r * 0.6)} ${f(-r * 0.34)}A${f(r * 0.7)} ${f(r * 0.7)} 0 0 1 ${f(-r * 0.1)} ${f(-r * 0.68)}`, null, stroke('#FFFFFF', Math.max(1.2, r * 0.13), { opacity: 0.9 }))];
/** Ranura con su borde y una moneda a medio entrar. w = ancho; `up` = cuánto asoma la moneda. */
function coinSlot(w, { up = 0.72, coin = COIN, rim = COIN, cls = null } = {}) {
  const r = w * 0.43, edge = ink(rim, 0.42), clip = `M${f(-w)} ${f(-w * 1.6)}H${f(w)}V0H${f(-w)}Z`;
  return { r, clip, back: [R(-w / 2 - 5, -6.5, w + 10, 15, 7.5, rim, stroke(edge, 2.4)), R(-w / 2, -2.6, w, 7.4, 3.7, '#3A1633')], coin: g({ class: cls }, [g({ transform: `translate(0 ${f(r * (1 - 2 * up))})` }, starCoin(r, coin))]) };
}
/** Oreja redonda de barro centrada en (0, 0). */
const clayEar = (r, color, inner, edge, w = 2.6) => [C(0, 0, r, color, stroke(edge, w)), C(0, r * 0.12, r * 0.56, inner)];
/** La cenefa: una franja con picos y puntos, de x0 a x1 a la altura y. `step` tiene que dividir el ancho si se repite. */
function clayBand(x0, x1, y, h, step, { band, line, dot }) {
  let zig = '', dots = [];
  for (let x = x0, i = 0; x < x1 - 0.1; x += step, i++) { zig += `${i ? 'L' : 'M'}${f(x)} ${f(y + h * 0.78)}L${f(x + step / 2)} ${f(y + h * 0.22)}`; dots.push(C(x + step, y + h * 0.42, h * 0.09, dot)); }
  return [R(x0, y, x1 - x0, h, 0, band), P(`${zig}L${f(x1)} ${f(y + h * 0.78)}`, null, stroke(line, h * 0.13)), dots, P(`M${f(x0)} ${f(y)}H${f(x1)}M${f(x0)} ${f(y + h)}H${f(x1)}`, null, stroke(line, h * 0.08))];
}

// ───────────────────────── Planeta Probeta ─────────────────────────
// Un matraz hecho planeta: cristal, tres líquidos en capas que ondean despacio y burbujas que suben y se escapan por el cuello. Su guardián es otro matraz, con gafas de laboratorio y un tubo de ensayo en la mano.
const withFlask = (pack) => pack.id === 'laboratorio';
/** Silueta de un matraz: una bola de radio r centrada en (cx, cy) y un cuello de 2·n de ancho que sube hasta `top`. */
function flaskD(cx, cy, r, n, top) {
  const x = n * 1.6, dy = Math.sqrt(r * r - x * x), y = cy - dy, k = y - (x - n) * x / dy, v = f(k - n * 0.55);
  return `M${f(cx - n)} ${f(top)}V${v}Q${f(cx - n)} ${f(k)} ${f(cx - x)} ${f(y)}A${r} ${r} 0 1 0 ${f(cx + x)} ${f(y)}Q${f(cx + n)} ${f(k)} ${f(cx + n)} ${v}V${f(top)}Z`;
}
/** Burbuja de radio r en (x, y). */
const bubble = (x, y, r, more) => g(more, [C(x, y, r, '#FFFFFF', { opacity: 0.5 }), C(x, y, r, null, stroke('#FFFFFF', Math.max(1, r * 0.3), { opacity: 0.9 })), C(x - r * 0.32, y - r * 0.32, r * 0.28, '#FFFFFF')]);
/** Tubo de ensayo de h de alto, centrado en (0, 0) y con la boca arriba. `full` = parte llena; `level` = cuánto se tuerce el líquido. */
function testTube(d, h, color, edge, { full = 0.6, level = 0, w = h * 0.36 } = {}) {
  const x = w / 2, y = h / 2, top = y - (h - 6) * full, tube = `M${f(-x)} ${f(-y + 3)}V${f(y - x)}A${f(x)} ${f(x)} 0 0 0 ${f(x)} ${f(y - x)}V${f(-y + 3)}Z`;
  return [
    P(tube, '#F2FFFB', { opacity: 0.92 }),
    full > 0 ? g({ 'clip-path': d.clip(P(tube)) }, [P(`M${f(-x)} ${f(top + level)}Q0 ${f(top - 1.5)} ${f(x)} ${f(top - level)}V${f(y + 2)}H${f(-x)}Z`, color), P(`M${f(-x)} ${f(top + level)}Q0 ${f(top - 1.5)} ${f(x)} ${f(top - level)}`, null, stroke(tint(color, 0.6), 2.2))]) : null,
    P(tube, null, stroke(edge, 2.6)), R(-x - 3.2, -y - 1.4, w + 6.4, 6.4, 3.2, '#F2FFFB', stroke(edge, 2.6)),
    P(`M${f(-x * 0.42)} ${f(-y + 10)}V${f(y - x - 3)}`, null, stroke('#FFFFFF', 2.6, { opacity: 0.9 })),
  ];
}
/** Las gafas de laboratorio del guardián, para una cara centrada en (100, 104): el cristal va detrás de los ojos y la montura, delante. */
const GOGGLES = 'M60 91Q100 82 140 91Q148 93 147 104Q145 123 129 123.500Q113 124 107 115Q100 107 93 115Q87 124 71 123.500Q55 123 53 104Q52 93 60 91Z';

// ───────────────────────── Planeta Maravilla ─────────────────────────
// Un mundo pequeño al que le crecen monumentos por todas partes y que rueda muy despacio con ellos encima. Su guardián es una torre de piedra con tejadillos, puerta con rastrillo y una llave en la mano.
const withLandmarks = (pack) => pack.id === 'monumentos';
/** Borde de dentro de la hierba: una rosca de n ondas, de radio r − w a r − w / 2, centrada en (0, 0). */
function meadowD(r, w, n) {
  let d = '';
  for (let i = 0; i <= n; i++) { const [x, y] = polar(0, 0, r - w, i * 360 / n), [qx, qy] = polar(0, 0, r - (i % 2 ? w * 2 : w * 0.7), (i - 0.5) * 360 / n); d += i ? `Q${qx} ${qy} ${x} ${y}` : `M${x} ${y}`; }
  return d + 'Z';
}
/** Siete monumentos de juguete, de pie en (0, 0) y hacia arriba: torre de hierro, cúpula, pirámide, castillo, templo, acueducto y pagoda. */
function landmarks(tone, edge) {
  const [cream, sand, coral, sea, rose, white] = ['#FFE9C2', '#FFC861', '#FF8566', '#45D3C1', '#F4558F', '#FFFFFF'].map(tone), o = stroke(edge, 2.3);
  const arch = (x, w, y0, y1) => `M${f(x - w / 2)} ${y0}V${f(y1 + w / 2)}A${f(w / 2)} ${f(w / 2)} 0 0 1 ${f(x + w / 2)} ${f(y1 + w / 2)}V${y0}Z`;
  return [
    [P('M-15.500 5Q-6-14-3.600-43H3.600Q6-14 15.500 5H8.600Q0-9-8.600 5Z', coral, o), R(-10.6, -16, 21.2, 4.6, 1.6, tint(coral, 0.4), o), R(-6.8, -30, 13.6, 4, 1.4, tint(coral, 0.4), o), P('M0-43V-50', null, stroke(edge, 3))],
    [P('M0-43V-49', null, stroke(edge, 3)), R(-17, -14, 34, 19, 1.6, white, o), P('M-12.500-14C-21-26-8-31 0-44C8-31 21-26 12.500-14Z', sea, o), P('M-9.600-19C-12-25-5-29-1.600-34', null, stroke('#FFFFFF', 2.6, { opacity: 0.75 })), P(`${arch(0, 9, 5, -9)}${arch(-11, 4.4, -1, -8.6)}${arch(11, 4.4, -1, -8.6)}`, edge)],
    [P('M-26 5L0-33L26 5Z', sand, o), P('M0-30.600L23 4H8Z', shade(sand, 0.24)), P('M-10.600-14H-1M-17-4.600H1.600', null, stroke(edge, 1.8, { opacity: 0.55 })), P('M-26 5L0-33L26 5Z', null, o)],
    [P('M-19 5V-33H-14.600V-28.600H-10.400V-33H-6V-19H-2.400V-23H2.400V-19H6V-33H10.400V-28.600H14.600V-33H19V5Z', cream, o), P(`${arch(0, 11, 5, -9)}${arch(-12.4, 3.8, -13, -22)}${arch(12.4, 3.8, -13, -22)}`, edge)],
    [R(-19.5, -21, 39, 20, 0, shade(cream, 0.5)), [-17, -5.7, 5.7, 17].map((x) => R(x - 2.7, -21, 5.4, 21, 0.8, white, stroke(edge, 1.9))), R(-24, -2.6, 48, 7.6, 1.6, white, o), P('M-25-20.500L0-36L25-20.500Z', cream, o)],
    [P(`M-26 5V-29H26V5Z${[-16.4, 0, 16.4].map((x) => arch(x, 11, 5, -13)).join('')}${[-18.6, -6.2, 6.2, 18.6].map((x) => arch(x, 7, -17, -25)).join('')}`, sand, { 'fill-rule': 'evenodd', ...o })],
    [[[11, -12, 17], [8.6, -26, 14], [6.2, -39, 12]].map(([x, y, h]) => R(-x, y, x * 2, h, 0, cream, o)), P('M-21-9Q-13-13-9.600-19H9.600Q13-13 21-9Q0-13-21-9ZM-17-23.600Q-10-27-7.400-32H7.400Q10-27 17-23.600Q0-27-17-23.600ZM-13.500-36.600Q-5-40 0-50Q5-40 13.500-36.600Q0-40-13.500-36.600Z', rose, o), P(arch(0, 6.4, 5, -5), edge)],
  ];
}
/** Torrecilla del guardián, de pie en (0, 0), con su tejado de punta (o sin él, si se le ha caído). */
const turret = (stone, roof, edge, { bare = false } = {}) => [R(-10, -24, 20, 30, 2, stone, stroke(edge, 3)), P('M-2.600-9V-14A2.600 2.600 0 0 1 2.600-14V-9Z', edge), bare ? null : roofCone(roof, edge)];
const roofCone = (color, edge) => [P('M-15-22Q-4-30 0-50Q4-30 15-22Q0-17-15-22Z', color, stroke(edge, 3)), P('M-8.500-25Q-2.500-31 0-40', null, stroke('#FFFFFF', 2.4, { opacity: 0.6 }))];
/** Llave antigua de h de alto, centrada en (0, 0): el anillo arriba y los dientes abajo. */
function bigKey(h, color, edge) {
  const y = h / 2, r = h * 0.17, shape = () => [C(0, -y + r, r), P(`M0 ${f(-y + r * 2)}V${f(y)}M0 ${f(y - 1)}H${f(h * 0.2)}M0 ${f(y - h * 0.17)}H${f(h * 0.15)}`)];
  return [g({ fill: 'none', ...stroke(edge, h * 0.19) }, shape()), g({ fill: 'none', ...stroke(color, h * 0.1) }, shape()), P(`M${f(-r * 0.75)} ${f(-y + r * 0.6)}A${f(r)} ${f(r)} 0 0 1 ${f(r * 0.2)} ${f(-y)}`, null, stroke('#FFFFFF', h * 0.04, { opacity: 0.9 }))];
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
  const hasRings = style === 'rings', flags = withFlags(pack), compass = withCompass(pack), clock = withClock(pack), box = withMoneybox(pack), flask = withFlask(pack), marvel = withLandmarks(pack), party = withParty(pack);
  const rad = hasRings || withBook(pack) || withPitch(pack) || withRack(pack) || withDrum(pack) || withTiles(pack) || withSeat(pack) || withHero(pack) ? 54 : flags || compass || box ? 57 : clock || flask || party ? 60 : withHat(pack) ? 54 : marvel ? 50 : 66, H = rad * 2, cx = 100, cy = flags ? 109 : box ? 112 : clock ? 107 : flask ? 120 : withHat(pack) ? 126 : party ? 103 : 100;     // más abajo si arriba va algo: el mástil, las campanas, la moneda o el cuello del matraz
  const hero = withBook(pack) ? bookPlanet({ cx, cy, rad, c0, c1, c2, locked, anim: animated && !locked }) : withPitch(pack) ? pitchPlanet({ cx, cy, rad, c0, c1, c2, locked, anim: animated && !locked, face }) : withRack(pack) ? rackPlanet({ cx, cy, rad, c0, c1, c2, locked, anim: animated && !locked }) : withDrum(pack) ? drumPlanet({ cx, cy, rad, c0, c1, c2, locked, anim: animated && !locked }) : withSeat(pack) ? seatPlanet({ cx, cy, rad, c0, c1, c2, locked, anim: animated && !locked }) : withHero(pack) ? heroPlanet({ cx, cy, rad, c0, c1, c2, locked, anim: animated && !locked }) : withTiles(pack) ? tilePlanet({ cx, cy, rad, c0, c1, c2, locked, anim: animated && !locked }) : null;
  const magic = withHat(pack);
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
  const own = clock ? [0.16, 0.42, 0.68].map((k, i) => P(bandD(H * k, H * (k + 0.15), 4, 2, i * 2, 5, 3, i), mix(c0, i % 2 ? c1 : c2, 0.16)))       // nubes suaves: encima van las cifras
    : box ? [P(blobD(rnd, 40, H * 0.12, 26, 9) + blobD(rnd, 170, H * 0.16, 30, 8) + blobD(rnd, 96, H * 0.93, 34, 7), shade(c0, 0.16), { opacity: 0.5 }), clayBand(0, TILE, H * 0.64, H * 0.24, 33, { band: c1, line: tint(c0, 0.8), dot: c2 })]
    : magic ? magicTexture(H, TILE, { c0, c1 })
    : party ? confetti(rnd, [...scatter(rnd, 40, H, 4.4, 7.4), ...scatter(rnd, 46, H, 2.4, 4)].map((s) => [s.x, s.y, s.r]), partyCols, c1)
    : flask || marvel || hero ? [] : null;      // lo suyo va aparte: los líquidos del matraz y el suelo de Maravilla
  const t = own ? { tex: own } : TEX[style]({ rnd, H, c0, c1, c2, d, R: rad, cols: flags ? [c1, c2, flagCols[2], tint(c0, 0.75), c1, c2] : null });
  const layer = (nodes, cls) => {
    if (!nodes?.length) return null;
    if (!anim) return g({ transform: `translate(${f(cx - rad - off)} ${cy - rad})` }, nodes);
    const id = d.sym(g(null, nodes));
    return g({ transform: `translate(${f(cx - rad - off)} ${cy - rad})` }, [g({ class: cls }, [use(id), use(id, { x: TILE })])]);
  };
  const speed = ['tga-scroll', 'tga-scroll tga-scroll--b', 'tga-scroll tga-scroll--c'][rnd.i(0, 2)];
  const glass = flask ? flaskD(cx, cy, rad, 18, 38) : null, glow = tint(c1, 0.45), clip = d.clip(flask ? P(glass) : C(cx, cy, rad));
  const around = (nodes) => g({ transform: `translate(${cx} ${cy})` }, [g({ class: anim ? 'tga-turn' : null }, nodes)]);
  const ball = magic ? mix(c1, tone('#6C63E0'), 0.62) : c0;      // la bola de Hechizo es de noche: su color claro es el de las pociones y el gorro
  const sphere = flask ? [      // cristal, líquidos en capas y burbujas
    C(cx, cy, rad + 11, d.rad([[0.8, glow, 0], [f(rad / (rad + 11)) - 0.02, glow, locked ? 0.12 : 0.5], [1, glow, 0]], 0.5, 0.5, 0.5)),
    P(glass, d.lin([[0, '#FFFFFF', locked ? 0.2 : 0.5], [1, tone('#BDF3FF'), locked ? 0.2 : 0.6]])),
    g({ 'clip-path': clip }, [
      g({ opacity: locked ? 0.6 : 1 }, [[0.35, c0, 'tga-scroll'], [0.55, c2, 'tga-scroll tga-scroll--c'], [0.77, mix(c1, c2, 0.12), 'tga-scroll tga-scroll--b']].map(([k, c, cls], i) => layer([P(bandD(H * k, H + 8, 2.8, 4 - i, i * 2.2, 0, 1, 0), c, stroke(c, 1)), P(bandD(H * k, H * k + 4, 2.8, 4 - i, i * 2.2), tint(c, 0.5), stroke(tint(c, 0.5), 1))], cls))),
      locked ? null : [[66, 146, 4.4, 'a'], [84, 160, 3, 'b'], [126, 150, 5.2, 'c'], [112, 116, 3.6, 'b'], [74, 118, 2.8, 'c'], [102, 62, 4, 'a']].map(([x, y, r, k]) => bubble(x, y, r, { class: anim ? `tga-bub tga-bub--${k}` : null })),
      C(cx, cy, rad, d.rad([[0, dark, 0], [0.62, dark, 0], [0.86, dark, 0.26], [1, dark, 0.58]], 0.32, 0.28, 0.9)),
      P(glass, null, stroke('#FFFFFF', 6, { opacity: locked ? 0.12 : 0.4 })),
    ]),
    P(`M${polar(cx, cy, rad - 11, 172).join(' ')}A${rad - 11} ${rad - 11} 0 0 1 ${polar(cx, cy, rad - 11, 232).join(' ')}M${polar(cx, cy, rad - 11, 156).join(' ')}A${rad - 11} ${rad - 11} 0 0 1 ${polar(cx, cy, rad - 11, 161).join(' ')}M89 47V66`, null, stroke('#FFFFFF', 6, { opacity: locked ? 0.3 : 0.85 })),
    P(`M${cx + 35} ${cy - 14}h12M${cx + 41} ${cy}h9M${cx + 35} ${cy + 14}h12`, null, stroke('#FFFFFF', 3, { opacity: locked ? 0.3 : 0.85 })),
    P(glass, null, stroke(ink(c1, 0.62), 2.8)),
    R(cx - 26, 30, 52, 12, 6, locked ? tint(c0, 0.2) : '#F2FFFB', stroke(ink(c1, 0.62), 2.8)), P(`M${cx - 18} 34.500H${cx + 4}`, null, stroke('#FFFFFF', 2.4, { opacity: locked ? 0.3 : 1 })),
  ] : [
    C(cx, cy, rad + 11, d.rad([[0, c0, 0], [f(rad / (rad + 11)) - 0.02, c0, locked ? 0.12 : 0.42], [1, c0, 0]], 0.5, 0.5, 0.5)),
    C(cx, cy, rad, d.rad([[0, tint(ball, 0.3)], [0.55, ball], [1, mix(ball, c1, 0.85)]], 0.34, 0.3, 0.85)),
    g({ 'clip-path': clip }, [
      g({ opacity: locked ? 0.5 : 1 }, [layer(t.tex, speed), layer(t.clouds, 'tga-scroll tga-scroll--fast')]),
      marvel ? around([      // la hierba del borde, donde crecen los monumentos, y unas cuantas piedras a la vista
        P(`${meadowD(rad, 7.5, 14)}M${-rad - 4} 0A${rad + 4} ${rad + 4} 0 1 0 ${rad + 4} 0A${rad + 4} ${rad + 4} 0 1 0 ${-rad - 4} 0Z`, tone('#7EDC7A'), { 'fill-rule': 'evenodd', ...stroke(shade(tone('#7EDC7A'), 0.35), 1.6) }),
        [[26, 20], [26, 96], [27, 168], [25, 236], [27, 304], [7, 60]].map(([r, a], i) => { const [x, y] = polar(0, 0, r, a); return g({ transform: `translate(${x} ${y}) rotate(${a + 90})`, fill: i % 2 ? tint(c0, 0.32) : mix(c0, c1, 0.3) }, [R(-9.4, -6.4, 9.2, 5.4, 2), R(1, -6.4, 7.4, 5.4, 2), R(-5, 0.4, 11, 5.4, 2)]); }),
      ]) : null,
      hero?.clipped,
      compass ? g({ transform: `rotate(16 ${cx} ${cy})` }, [graticule(cx, cy, rad, '#FFFFFF', 2.2, locked ? 0.25 : 0.55)]) : null,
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

  if (compass) {    // la aguja por detrás y, alrededor, el aro de la brújula con una raya por rumbo
    const brass = tone(BRASS), dk = ink(brass, 0.5), tick = (a, long, w) => { const [x1, y1] = polar(cx, cy, rad + 16.5, a), [x2, y2] = polar(cx, cy, rad + 16.5 - long, a); return P(`M${x1} ${y1}L${x2} ${y2}`, null, stroke(a === -90 ? tone('#C22338') : dk, w)); };
    const half = (sg, a, b) => [P(`M100 ${cy - sg * 96}L62 ${cy}H100Z`, a), P(`M100 ${cy - sg * 96}L138 ${cy}H100Z`, b), P(`M62 ${cy}L100 ${cy - sg * 96}L138 ${cy}`, null, stroke(ink(b, 0.55), 2.4))];
    ringBack = [
      g({ class: anim ? 'tga-wob' : null }, [g({ transform: `rotate(34 ${cx} ${cy})` }, [half(-1, '#FFFFFF', tone('#C9D3EA')), half(1, tone(tint(NEEDLE, 0.3)), tone(NEEDLE))])]),
      C(cx, cy, rad + 13, null, stroke(dk, 15)), C(cx, cy, rad + 13, null, stroke(brass, 11)), C(cx, cy, rad + 17.4, null, stroke(tint(brass, 0.6), 1.8, { opacity: 0.9 })),
      Array.from({ length: 16 }, (_, i) => tick(i * 22.5 - 90, i % 4 ? 4.6 : 8, i % 4 ? 1.8 : 3.2)),
    ];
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
  const deco = hero ? [{ behind: true, node: hero.behind }, { node: hero.front }] : [];
  if (clock) {      // campanas, martillo y patas por detrás; aro, cifras y agujas por delante
    const rim = c1, edge = ink(c1, 0.55), at = (a, long, kids) => { const [x, y] = polar(cx, cy, long, a); return g({ transform: `translate(${x} ${y}) rotate(${a + 90})` }, kids); };
    deco.push({ behind: true, node: [
      [56, 124].map((a) => at(a, rad + 6, [P('M0-8V14', null, stroke(edge, 12)), P('M0-8V13', null, stroke(tint(rim, 0.25), 7))])),
      P(`M${cx - 15} ${cy - rad - 8}V${cy - rad - 21}Q${cx} ${cy - rad - 35} ${cx + 15} ${cy - rad - 21}V${cy - rad - 8}`, null, stroke(edge, 8)), P(`M${cx - 15} ${cy - rad - 8}V${cy - rad - 21}Q${cx} ${cy - rad - 35} ${cx + 15} ${cy - rad - 21}V${cy - rad - 8}`, null, stroke(tint(rim, 0.35), 3.8)),
      g({ class: anim ? 'tga-wob' : null }, [P(`M${cx} ${cy - rad}V${cy - rad - 15}`, null, stroke(edge, 6)), R(cx - 8, cy - rad - 21, 16, 9, 4, tone('#FFFFFF'), stroke(edge, 2.2))]),
      [-128, -52].map((a) => at(a, rad + 7, alarmBell(22, c2, ink(c2, 0.48), 2.6))),
    ] });
    const hand = (cls, turn, node) => g({ transform: `translate(${cx} ${cy}) rotate(${turn})` }, [g({ class: anim ? cls : null }, node)]);
    deco.push({ node: [
      C(cx, cy, rad - 3, null, stroke(edge, 15)), C(cx, cy, rad - 3, null, stroke(rim, 10.6)), P(`M${polar(cx, cy, rad - 0.6, 168).join(' ')}A${rad - 0.6} ${rad - 0.6} 0 0 1 ${polar(cx, cy, rad - 0.6, 285).join(' ')}`, null, stroke(tint(rim, 0.6), 2.4, { opacity: locked ? 0.3 : 0.9 })),
      Array.from({ length: 12 }, (_, i) => (i % 3 ? C(...polar(cx, cy, rad - 17, i * 30 - 90), 2.2, edge) : null)),
      CLOCK_DIGITS.map(([a, dd]) => { const [x, y] = polar(cx, cy, rad - 20.5, a - 90); return g({ transform: `translate(${x} ${y}) scale(1.08)` }, [P(dd, null, stroke(edge, 3))]); }),
      hand('tga-hand-h', -54, clockHand(24, 5.4, c1, edge)), hand('tga-hand-m', 62, clockHand(37, 4.4, tone('#FF5A4F'), edge)), C(cx, cy, 5.4, c2, stroke(edge, 2.2)),
    ] });
  }
  if (box) {        // orejas y patas por detrás y, arriba, la ranura con una moneda que entra
    const edge = ink(c1, 0.5), gold = tone(COIN), slot = coinSlot(48, { coin: gold, rim: gold, cls: anim ? 'tga-dip' : null }), y = cy - rad * 0.72;
    deco.push({ behind: true, node: [
      [62, 118].map((a) => { const [x, y] = polar(cx, cy, rad + 1, a); return E(x, y, 11.5, 9.5, mix(c0, c1, 0.42), stroke(edge, 2.6)); }),
      [-1, 1].map((sg) => { const [x, y] = polar(cx, cy, rad + 5, sg < 0 ? -143 : -37); return g({ transform: `translate(${x} ${y})` }, clayEar(16, mix(c0, c1, 0.12), mix(c0, c1, 0.62), edge)); }),
    ] });
    deco.push({ node: g({ transform: `translate(${cx} ${f(y)})` }, [slot.back, g({ 'clip-path': d.clip(P(slot.clip)) }, slot.coin), P('M-19 6.600H19', null, stroke(tint(gold, 0.6), 1.6))]) });
  }
  if (flask && !locked) deco.push({ behind: true, node: [[93, 20, 4.6, 'a'], [107, 14, 3.4, 'c'], [98, 8, 2.6, 'b']].map(([x, y, r, k]) => bubble(x, y, r, { class: anim ? `tga-bub tga-bub--${k} tga-bub--out` : null })) });
  if (marvel) {     // siete monumentos alrededor y, entre uno y otro, un arbolito
    const edge = ink(c1, 0.5), leaf = tone('#7EDC7A'), step = 360 / 7;
    deco.push({ behind: true, node: around(landmarks(tone, edge).map((node, i) => { const a = i * step, [x, y] = polar(0, 0, rad - 1, a - 90), [tx, ty] = polar(0, 0, rad + 5, a + step / 2 - 90); return [
      g({ transform: `translate(${tx} ${ty})` }, [C(0, 0, 6.4, leaf, stroke(edge, 2.2)), C(-1.8, -1.8, 2.2, tint(leaf, 0.5))]), g({ transform: `translate(${x} ${y}) rotate(${f(a)}) scale(.95)` }, node)]; })) });
  }
  if (magic) {      // el gorro y una estela de chispas en vez de anillo
    const m = magicPlanet({ cx, cy, rad, c0, c2, tone, anim, locked });
    ringBack = m.back;
    ringFront = m.front;
    deco.push({ node: m.hat });
  }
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
  const nMoons = hero || locked || flags || compass || clock || flask || marvel || magic || party ? 0 : box ? 2 : hasRings ? (rnd() > 0.5 ? 1 : 0) : [0, 1, 1, 2, 0][rnd.i(0, 4)];
  for (let i = 0; i < nMoons; i++) {
    const mr = rnd.r(6.5, 9.5) - i * 2, mc = [tint(c2, 0.35), '#E8ECFF', tint(c1, 0.5)][rnd.i(0, 2)], rot = box ? 14 - i * 34 : rnd.r(-26, 26) + i * 40;
    const moon = () => (box ? g(null, starCoin(12 - i * 2.5)) : g(null, [C(0, 0, mr, d.rad([[0, tint(mc, 0.5)], [0.6, mc], [1, shade(mc, 0.38)]]), stroke(ink(mc, 0.5), 1.8)), C(mr * 0.25, mr * 0.2, mr * 0.26, shade(mc, 0.25), { opacity: 0.6 }), C(-mr * 0.3, -mr * 0.1, mr * 0.16, shade(mc, 0.25), { opacity: 0.6 })]));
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
    const er = rad * 0.13, ey = cy + rad * (box ? -0.09 : 0.06), ex = rad * 0.3;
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
// Silueta por estilo + rasgos por semilla (cuernos, dientes, n.º de ojos) → un guardián distinto por planeta (y los de Banderas, Brújula, Tictac, Hucha, Probeta, Maravilla, Súper, Hechizo, Palomitas, Píxel, Compás, Personajes Célebres, Golazo, Libros y Fiesta, además, con los suyos).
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
/** Los guardianes de Probeta y Maravilla tienen silueta propia: un matraz y una torre con almenas. */
const FLASK_BODY = flaskD(100, 118.5, 55, 20, 44), TOWER_BODY = 'M51 61Q51 58 54 58H64Q67 58 67 61V68H81V58H119V68H133V61Q133 58 136 58H146Q149 58 149 61V92L155 152Q157 172 137 172H63Q43 172 45 152L51 92Z';

/**
 * Guardián simpático del planeta. mood: 'desafiante' | 'danado' | 'vencido' (alias: defiant, hurt, defeated).
 */
export function bossEl(pack, { size = 200, mood = 'desafiante', animated = false, title } = {}) {
  const style = BODY[pack.style] ? pack.style : 'spots';
  const flags = withFlags(pack), compass = withCompass(pack), clock = withClock(pack), box = withMoneybox(pack), flask = withFlask(pack), marvel = withLandmarks(pack), magic = withHat(pack);
  const own = (pack.colors ?? ['#4CC9F0', '#4361EE', '#B5E48C']).concat(['#FFFFFF', '#FFFFFF']).slice(0, 3);
  const [c0, c1, c2] = clock ? [tint(own[1], 0.26), own[1], own[2]] : own;      // el de Tictac es la caja del reloj: el color claro de su planeta se queda para la esfera
  mood = { defiant: 'desafiante', hurt: 'danado', 'dañado': 'danado', defeated: 'vencido' }[mood] ?? mood;
  if (!BOSS_MOODS.includes(mood)) mood = 'desafiante';
  if (withBook(pack)) return bookBossEl(pack, { size, mood, animated, title });      // Tochón no tiene el cuerpo de los demás
  if (withPitch(pack)) return pitchBossEl(pack, { size, mood, animated, title });      // el portero no tiene el cuerpo de los demás
  if (withRack(pack)) return rackBossEl(pack, { size, mood, animated, title });      // el Perchero no tiene el cuerpo de los demás
  if (withDrum(pack)) return drumBossEl(pack, { size, mood, animated, title });      // el tambor no tiene el cuerpo de los demás
  if (withTiles(pack)) return tileBossEl(pack, { size, mood, animated, title });      // el Mosaico no tiene el cuerpo de los demás
  if (withSeat(pack)) return seatBossEl(pack, { size, mood, animated, title });      // la Butaca no tiene el cuerpo de los demás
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
  const party = withParty(pack), flagCols = [pop, '#FFFFFF', '#2EC4B6', c1, '#FF9ECD'];
  const horn = rnd.i(0, 4), teeth = rnd.i(0, 2), custom = withHero(pack) || flags || compass || clock || box || flask || marvel || magic || party, cyclops = !custom && rnd() < 0.22, tail = !custom && rnd() > 0.5;
  const shape = flask ? FLASK_BODY : marvel ? TOWER_BODY : magic ? MAGIC_BODY : BODY[style], clip = d.clip(P(shape));
  const bodyTop = flask ? 40 : marvel ? 60 : magic ? (ko ? 56 : hurt ? 53 : 52) : { rings: 52, stripes: 44, continents: 54, spots: 50, gas: 46, craters: 52, crystals: 46, lava: 54, ice: 48 }[style];

  const hero = withHero(pack) ? heroBoss({ c0, c1, c2: pop, mood, animated, edge: I }) : null;

  // ── detrás del cuerpo: cola, cuernos, pinchos ──
  const back = [], mago = magic ? magicBoss({ c0, c2, mood, animated }) : null;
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
  } else if (compass) {     // cuernos de aguja: el rojo señala el norte; caídos si le va mal
    const point = (sg) => { const [a, b] = sg < 0 ? [tint(NEEDLE, 0.3), NEEDLE] : ['#FFFFFF', '#C9D3EA']; return g({ transform: `translate(${100 + sg * 33} 70) rotate(${sg * (ko ? 84 : hurt ? 56 : 26)})` }, [P('M0-44L-11 6H0Z', a), P('M0-44L11 6H0Z', b), P('M-11 6L0-44L11 6', null, o())]); };
    back.push(point(-1), point(1));
  } else if (clock) {       // campanas de despertador en vez de cuernos: tiesas, torcidas o caídas
    back.push([-1, 1].map((sg) => g({ transform: `translate(${100 + sg * 40} ${ko ? 58 : 54}) rotate(${sg * (ko ? 74 : hurt ? 50 : 28)})` }, [g({ class: animated && !ko ? 'tga-wob' : null }, alarmBell(20, pop, ink(pop, 0.46), 3))])));
  } else if (box) {         // orejas de osito
    back.push([-1, 1].map((sg) => g({ transform: `translate(${100 + sg * (ko ? 52 : 44)} ${ko ? 78 : hurt ? 70 : 63})` }, clayEar(17, G0, mix(c0, c1, 0.62), I, 3))));
  } else if (flask) {       // la espuma que rebosa por el cuello: mucha, poca o ninguna
    back.push(ko ? null : g({ class: animated ? 'tga-beat' : null, fill: tint(c2, 0.72), ...o(2.8) }, (hurt ? [[75, 45, 8], [126, 44, 7]] : [[66, 48, 9], [134, 48, 9], [73, 36, 11], [127, 36, 11], [86, 27, 8], [114, 27, 8]]).map(([x, y, r]) => C(x, y, r))));
  } else if (magic) {       // la capa, las mangas y la varita
    back.push(mago.back);
  } else if (marvel) {      // torrecillas con tejado de punta: tiesas, torcidas o sin tejado
    back.push([-1, 1].map((sg) => g({ transform: `translate(${100 + sg * 40} ${ko ? 70 : 64}) rotate(${sg * (ko ? 40 : hurt ? 24 : 7)})` }, turret(mix(c0, c1, 0.18), pop, I, { bare: ko && sg > 0 }))));
  } else if (party) {      // penacho de plumas: tieso si te desafía, caído si le va mal
    const plume = (rot, col, L) => g({ transform: `translate(100 ${bodyTop + 14}) rotate(${rot})` }, [
      P(`M0 0C-11-12-11-${L - 12} 0-${L}C11-${L - 12} 11-12 0 0Z`, col, o(2.6)), P(`M0-6V-${L - 7}`, null, stroke('#FFFFFF', 1.8, { opacity: 0.6 }))]);
    const fan = ko ? 2.5 : hurt ? 1.6 : 1;
    back.push(plume(-50 * Math.min(fan, 1.7), PARTY[2], 58), plume(50 * Math.min(fan, 1.7), PARTY[0], 58), plume(hurt ? 9 : 0, PARTY[4], 62));
  } else if (hero) back.push(hero.back);
  else if (hornL) back.push(hornL(), g({ transform: 'matrix(-1 0 0 1 200 0)' }, hornL()));
  if (style === 'crystals') back.push([[-28, 70, 76], [0, 100, 50], [26, 130, 74], [-52, 52, 104], [50, 148, 102]].map(([rot, x, y], i) => g({ transform: `translate(${x} ${y}) rotate(${rot})` }, [
    P('M-9 6L-7-18L0-30L7-18L9 6Z', i % 2 ? tint(c0, 0.3) : pop, o(2.6)), P('M0-30L7-18L9 6H0Z', shade(i % 2 ? c0 : pop, 0.25), { opacity: 0.55 }), P('M-4-16V-4', null, stroke('#FFFFFF', 2, { opacity: 0.8 })),
  ])));
  if (style === 'ice') back.push(g({ fill: '#FFFFFF', ...stroke(mix(c0, c1, 0.5), 2.6) }, [P('M70 62L60 30L84 52Z'), P('M130 62L140 30L116 52Z'), P('M90 52L100 26L110 52Z', tint(c2, 0.4))]));
  if (style === 'lava') back.push(g({ class: animated && !ko ? 'tga-flame' : null }, [
    P('M78 60C70 44 82 40 80 26C90 32 92 40 96 34C98 26 102 22 104 16C112 26 110 36 116 40C120 34 120 30 124 26C130 40 130 50 122 60Z', d.lin([[0, '#FFF3B0'], [0.5, mix(pop, '#FF9F1C', 0.4)], [1, pop]]), o(2.6)),
  ]));
  if (style === 'continents' && !compass && !marvel) back.push(g({ class: animated ? 'tga-wob' : null }, [P('M100 58Q98 44 104 36', null, stroke(I, 7)), P('M100 58Q98 44 104 36', null, stroke(shade(pop, 0.3), 3)), P('M104 37C110 18 132 16 142 22C136 38 120 44 104 37Z', pop, o(2.6)), P('M104 37C92 26 76 30 70 38C80 48 94 46 104 37Z', tint(pop, 0.2), o(2.6))]));
  if (style === 'rings') back.push(g({ transform: 'rotate(-14 100 120)' }, [P('M22 120A78 20 0 0 1 178 120', null, stroke(I, 14)), P('M22 120A78 20 0 0 1 178 120', null, stroke(pop, 9))]));

  // el mapa del guardián de Brújula
  const ownChart = !compass || ko ? null : hurt ? g({ transform: 'translate(166 116) rotate(16)' }, chart(50, 32, { limp: true })) : g({ transform: 'translate(166 66) rotate(8)' }, chart(56, 38));

  // la bandera que lleva en la mano (delante del cuerpo, detrás del puño)
  const ownFlag = !flags || ko ? null : hurt
    ? g({ transform: 'translate(162 146) rotate(10)' }, limpFlag(96, pop, c1))
    : g({ transform: 'translate(163 112) rotate(9)' }, flag(92, -49, 32, { cloth: pop, mark: c1, wood: '#8A6A3A', pole: '#E2B26A', cls: animated ? 'tga-wave tga-wave--l' : null }));

  // el reloj de arena del guardián de Tictac y la moneda grande que levanta el de Hucha
  const ownGlass = !clock || ko ? null : hurt ? g({ transform: 'translate(174 112) rotate(38)' }, hourglass(48, { left: 0.12 })) : g({ transform: 'translate(170 60) rotate(10)' }, hourglass(54));
  const ownCoin = !box || ko ? null : g({ transform: hurt ? 'translate(168 116) rotate(24)' : 'translate(170 62) rotate(10)' }, starCoin(hurt ? 17 : 21));

  // el tubo de ensayo del guardián de Probeta y la llave del de Maravilla
  const ownTube = !flask || ko ? null : hurt ? [g({ transform: 'translate(173 117) rotate(152)' }, testTube(d, 46, '#FF9F1C', I, { full: 0 })), g({ fill: '#FF9F1C', ...o(2) }, [P('M185 145c-5 7-6 10.500-2 12.500s8-1 6-5.500Z'), P('M179 163c-4 5.500-4.600 8.500-1.400 10s6.200-1 4.600-4.600Z')])]
    : [g({ transform: 'translate(170 64) rotate(12)' }, testTube(d, 54, '#FF9F1C', I)), [[176, 26, 4.4, 'a'], [184, 16, 3, 'b'], [172, 13, 2.4, 'c']].map(([x, y, r, k]) => bubble(x, y, r, { class: animated ? `tga-bub tga-bub--${k} tga-bub--out` : null }))];
  const ownKey = !marvel || ko ? null : g({ transform: hurt ? 'translate(167 116) rotate(34)' : 'translate(170 64) rotate(12)' }, bigKey(hurt ? 50 : 60, COIN, ink(COIN, 0.42)));

  const buckle = () => [C(0, 0, 17, BRASS, stroke(ink(BRASS, 0.5), 2.8)), C(0, 0, 12.6, '#FFFFFF', stroke(ink(BRASS, 0.5), 1.6)), g({ transform: `rotate(${ko ? 130 : hurt ? 70 : 0})` }, rose(11.4))];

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
  if (magic) belly.splice(0, belly.length, E(100, 142, 34, 26, bc, { opacity: 0.75 }));
  if (clock) {      // la esfera ocupa toda la barriga, y la cara va dentro
    const at = (i, long) => polar(100, 113, long, i * 30 - 90);
    belly.length = 0;
    belly.push(C(100, 113, 53, null, stroke(I, 7)), C(100, 113, 53, d.rad([[0, tint(own[0], 0.5)], [0.7, own[0]], [1, mix(own[0], c1, 0.28)]]), stroke(pop, 3.4)),
      Array.from({ length: 12 }, (_, i) => P(`M${at(i, 48).join(' ')}L${at(i, i % 3 ? 45 : 40.5).join(' ')}`, null, stroke(I, i % 3 ? 2.4 : 4))));
  } else if (flask) {       // los líquidos: hasta arriba si te desafía, y casi vacío cuando se rinde
    belly.length = 0;
    const [a, b, e] = ko ? [null, 150, 160] : hurt ? [112, 134, 156] : [86, 121, 152];
    belly.push(g({ transform: `translate(-32 0) rotate(${ko ? 7 : hurt ? -9 : 0} 132 130)` }, [[a, c0], [b, c2], [e, c1]].map(([y, c], i) => (y ? [P(bandD(y, 230, 3, 4 - i, i * 2.2 + 1, 0, 1, 0), c), P(bandD(y, y + 4.4, 3, 4 - i, i * 2.2 + 1), tint(c, 0.5))] : null))),
      ko ? null : [[62, 142, 4.6, 'a'], [78, 158, 3.2, 'b'], [137, 146, 5, 'c'], [122, 162, 3, 'a']].map(([x, y, r, k]) => bubble(x, y, r, { class: animated ? `tga-bub tga-bub--${k}` : null })));
  } else if (marvel) {      // piedras a la vista y la puerta: con el rastrillo echado, torcido o abierta de par en par
    belly.length = 0;
    belly.push(g({ fill: mix(c0, c1, 0.26) }, [[56, 78], [130, 82], [58, 138], [131, 128], [62, 160]].map(([x, y]) => [R(x, y, 11, 6.6, 2), R(x + 12.4, y, 7, 6.6, 2), R(x + 4, y + 8, 12, 6.6, 2)])),
      P('M80 176V155A20 20 0 0 1 120 155V176Z', ko ? '#FFE9A8' : '#3A2350', o(4)),
      g({ 'clip-path': d.clip(P('M80 176V155A20 20 0 0 1 120 155V176Z')) }, g({ transform: ko ? 'translate(0 -30)' : hurt ? 'rotate(9 100 150) translate(0 -7)' : null }, [P('M87 130V171M100 130V171M113 130V171M76 146H124M76 159H124', null, stroke('#D9C9F2', 3.6)), [87, 100, 113].map((x) => P(`M${x - 3.6} 169H${x + 3.6}L${x} 176Z`, '#D9C9F2'))])),
      P('M80 176V155A20 20 0 0 1 120 155V176', null, o(3.4)));
  } else if (box) belly.splice(0, belly.length, P(blobD(rnd, 66, 84, 16, 7) + blobD(rnd, 146, 104, 10, 12), shade(c0, 0.16), { opacity: 0.45 }), clayBand(37, 163, 140, 22, 18, { band: c1, line: tint(c0, 0.8), dot: pop }));
  else belly.push(E(100, 142, 34, 26, bc, { opacity: style === 'crystals' ? 0.5 : 0.75 }));

  if (hero) belly.splice(0, belly.length, hero.belly);

  // ── cara ──
  const ey = clock ? 97 : marvel ? 94 : 104, ex = cyclops ? 0 : 23, er = cyclops ? 15 : 11.5;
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
  const my = box ? 124 : clock ? (ko ? 137 : 131) : flask ? 135 : marvel ? 117 : 128;
  const goggles = flask ? { transform: ko ? 'translate(101 66) rotate(11) scale(.74) translate(-100 -104)' : hurt ? 'rotate(-7 100 104)' : null } : null;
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
    flask ? g(goggles, P(GOGGLES, '#D8FBFF', { opacity: 0.6 })) : g({ fill: '#FF7FA5', opacity: 0.55, transform: marvel ? 'translate(0 -9)' : null }, [E(62, 122, 10, 6.4), E(138, 122, 10, 6.4)]),
    party && !ko ? ownMask(hurt ? `translate(103 ${ey + 3}) rotate(9) scale(1.53 1.25)` : `translate(100 ${ey}) scale(1.53 1.25)`) : null,
    hero?.mask, g({ class: animated && !ko ? 'tga-blink' : null }, eyes),
    flask ? g(goggles, [ko ? null : [stroke(I, 11), stroke('#FF9F1C', 6)].map((w) => P('M53 101L38 97.500M147 101L162 97.500', null, w)), P(GOGGLES, null, stroke(I, 9)), P(GOGGLES, null, stroke('#FF9F1C', 4.6)), P('M62 100L67 94M66 106L75 95M112 100L117 94', null, stroke('#FFFFFF', 2.6, { opacity: 0.9 }))]) : null,
    (clock || flask || marvel || hero) && brow ? g({ transform: `translate(0 -${clock ? 7 : hero ? 18 : 9})` }, brow) : brow, mouth,
    // el bigote son las dos agujas: hacia arriba si está contento y colgando (a las ocho y veinte) si le va mal
    clock ? g({ transform: 'translate(100 117)' }, [clockHand(27, 5, c1, I), clockHand(37, 4.2, '#FF5A4F', I)].map((n, i) => g({ transform: `rotate(${(i ? 1 : -1) * (ko ? 122 : hurt ? 108 : 82)})` }, n)).concat(C(0, 0, 5, pop, stroke(I, 2.2)))) : null,
    hero?.front,
  ]);

  // ── corona y efectos de estado ──
  const crown = (tr) => g({ transform: tr }, [
    P('M-22 8L-26-14L-11-4L0-20L11-4L26-14L22 8Z', d.lin([[0, '#FFF3B0'], [0.5, '#FFD166'], [1, '#F4A300']]), stroke('#8A5A00', 3)),
    P('M-20 3H20', null, stroke('#FFF8D6', 2.2, { opacity: 0.8 })),
    C(0, -1, 3.6, '#FF5D73', stroke('#8A1F3A', 1.4)), C(-12, 1.6, 2.2, '#7FE7FF'), C(12, 1.6, 2.2, '#7FE7FF'),
  ]);
  const fx = [];
  if (ko) {
    if (hero) fx.push(hero.fx);
    if (compass) fx.push(g({ transform: 'translate(68 180) rotate(-8)' }, chart(50, 20)), g({ transform: 'translate(114 176) rotate(20) scale(.8)' }, buckle()));
    if (clock) fx.push(g({ transform: 'translate(70 181) rotate(84)' }, hourglass(44, { left: 0 })));
    if (box) fx.push([[60, 182, 9], [77, 185, 8], [118, 184, 9.5], [137, 181, 7.5]].map(([x, y, r]) => g({ transform: `translate(${x} ${y}) rotate(${x}) scale(1 .82)` }, starCoin(r))));
    if (flask) fx.push(E(82, 185, 32, 6.4, '#FF9F1C', o(2.4)), E(72, 183.600, 9, 1.8, '#FFFFFF', { opacity: 0.6 }), g({ transform: 'translate(92 180) rotate(-82)' }, testTube(d, 46, c2, I, { full: 0 })));
    if (marvel) fx.push(g({ transform: 'translate(62 182) rotate(-98) scale(.92)' }, bigKey(52, COIN, ink(COIN, 0.42))), g({ transform: 'translate(140 188) rotate(-72) scale(.8)' }, roofCone(pop, I)));
    if (magic) fx.push(mago.floor);
    if (flags) fx.push(bunting((t) => [44 + 98 * t, 164 + 46 * t * (1 - t) + 10 * t], 7, 14, flagCols, { edge: c1 }));
    if (party) fx.push(streamer((t) => [66 + 78 * t, 187 + Math.sin(t * TAU * 3) * 2.6], PARTY[2], { edge: c1, w: 4.2, n: 30 }), ownMask('translate(108 181) rotate(-10) scale(1 0.72)'));
    fx.push(crown(magic ? 'translate(74 182) rotate(-10) scale(0.8)' : 'translate(160 174) rotate(24) scale(0.9)'));
    fx.push(g({ transform: 'translate(29 150) rotate(-15)' }, [P('M0 0V-64', null, stroke('#6B4423', 6.5)), P('M0 0V-64', null, stroke('#C08A4E', 3)), P('M1-63Q10-70 18-63T34-61V-41Q26-45 18-41T1-41Z', '#FFFFFF', stroke('#8E9BD8', 2.6)), P('M6-56Q12-60 17-56', null, stroke('#DCE4FF', 2))]));
    fx.push(g({ transform: `translate(100 ${bodyTop - 12})` }, [g({ class: animated ? 'tga-halo' : null }, [E(0, 0, 36, 9, null, { stroke: '#FFFFFF', 'stroke-width': 1.6, 'stroke-dasharray': '2 6', opacity: 0.5 }), P(starD(-34, 0, 8, 4), '#FFD166', stroke('#8A5A00', 1.8)), P(starD(30, -5, 6, 3), '#FFFFFF', stroke('#9AA6D6', 1.6)), P(starD(8, 8, 7, 3.5), '#FF9ECD', stroke('#A03A6E', 1.6))])]));
  } else {
    if (magic) fx.push(mago.hat);
    fx.push(crown(`translate(${hurt ? 112 : 100} ${bodyTop - (style === 'lava' || style === 'ice' ? 2 : 4)}) rotate(${hurt ? 16 : -6})`));
    if (hurt) {
      fx.push(g({ transform: 'translate(132 84) rotate(-24)' }, [R(-14, -6, 28, 12, 6, '#FFD9B8', stroke('#B9805A', 2)), R(-5, -6, 10, 12, 0, '#FFF1E0'), g({ fill: '#B9805A' }, [C(-9.5, 0, 1.1), C(9.5, 0, 1.1)])]));
      fx.push(P('M36 76c-7 9-9 14-5 18s11 0 9-7Z', '#9BE3FF', stroke('#3A8CC4', 2.2)));
      fx.push(g({ fill: '#FFFFFF', transform: magic ? 'translate(-128 -8)' : custom ? 'translate(-100 -28)' : null }, [spark(160, 60, 7, '#FFD166', { class: animated ? 'tga-twinkle' : null }), spark(172, 78, 4, false, { class: animated ? 'tga-twinkle tga-d2' : null })]));
    } else if (party) {      // agita dos serpentinas y le llueve confeti
      const wave = (sg, col) => { const dd = `M${100 + sg * 69} 73q${sg * 9}-5 ${sg * 3}-12t${sg * 4}-12t${sg * 3}-11`; return [P(dd, null, stroke(I, 6.6)), P(dd, null, stroke(col, 3.6))]; };
      fx.push(g({ class: animated ? 'tga-wob' : null }, [wave(-1, PARTY[0]), wave(1, PARTY[1])]), confetti(rnd, [[12, 96, 4.2], [188, 92, 4], [46, 22, 4], [156, 20, 4.4], [8, 136, 3.6], [192, 132, 3.8]], PARTY, c1));
    } else if (!magic) fx.push(g({ fill: pop, ...stroke(I, 2) }, [P('M24 62l4 10l10 2l-9 5l1 10l-8-7l-10 3l5-9l-6-8l10 1Z'), custom ? null : P('M172 58l3 7l7 1l-6 4l1 7l-6-5l-7 2l3-6l-4-6l7 1Z')]));
  }

  const whole = g({ class: animated ? (ko ? null : 'tga-float') : null, transform: ko ? 'rotate(-7 100 172) translate(0 4)' : null }, [
    back,
    magic ? null : [limb(armL), limb(armR)], ownFlag ? [ownFlag, fist] : ownChart ? [ownChart, fist] : ownGlass ? [ownGlass, fist] : ownCoin ? [ownCoin, fist] : ownTube ? [ownTube, fist] : ownKey ? [ownKey, fist] : hero?.own ? [hero.own, fist] : null, feet,
    P(shape, flask ? d.lin([[0, '#FFFFFF'], [1, tint(c0, 0.72)]]) : G0, o(3.4)),
    g({ 'clip-path': clip }, [belly, compass ? graticule(100, 113, 62, '#FFFFFF', 2, 0.3) : null, E(74, 76, 22, 12, '#FFFFFF', { opacity: 0.32, transform: 'rotate(-30 74 76)' }), P(shape, null, { stroke: shade(c1, 0.2), 'stroke-width': 12, opacity: 0.16, transform: 'translate(-5 -6)' })]),
    P(shape, null, o(3.4)),
    // el brillo del cristal y la boca del matraz
    flask ? [P('M55 128Q53 100 72 84M58 141L61 147', null, stroke('#FFFFFF', 5.6, { opacity: 0.9 })), R(73, 38, 54, 12.6, 6.3, '#F2FFFB', o(3.2))] : null,
    style === 'rings' ? g({ transform: 'rotate(-14 100 120)' }, [P('M22 120A78 20 0 0 0 178 120', null, stroke(I, 14)), P('M22 120A78 20 0 0 0 178 120', null, stroke(pop, 9)), P('M30 124A72 16 0 0 0 110 138', null, stroke('#FFFFFF', 2.4, { opacity: 0.6 }))]) : null,
    // cinturón de banderines (al vencerlo, se le cae a los pies)
    flags && !ko ? g({ 'clip-path': clip }, bunting((t) => [44 + 112 * t, 136 + 66 * t * (1 - t)], 8, 14, flagCols, { edge: c1 })) : null,
    // cinturón con una brújula de hebilla (al vencerlo, se le cae a los pies)
    compass && !ko ? [g({ 'clip-path': clip }, [P('M34 150Q100 172 166 150', null, stroke(ink('#8A5A2B', 0.4), 13)), P('M34 150Q100 172 166 150', null, stroke('#B9773B', 8.5))]), g({ transform: 'translate(100 158)' }, buckle())] : null,
    // la ranura de la hucha, en la frente
    box ? g({ transform: 'translate(100 71)' }, coinSlot(38).back) : null,
    // faja de serpentina (al vencerlo, se le cae a los pies)
    party && !ko ? g({ 'clip-path': clip }, streamer((t) => [38 + 124 * t, 150 + 50 * t * (1 - t) + Math.sin(t * TAU * 4) * 2.4], PARTY[2], { edge: c1, w: 5 })) : null,
    faceG, magic ? mago.cards : null,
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
