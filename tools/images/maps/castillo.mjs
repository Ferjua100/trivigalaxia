// El plano del castillo: el foso alrededor, una torre en cada esquina, las salas pegadas a la muralla y el patio en medio.
import { compassRose, outline } from './_base.mjs';
import { GRASS, tag } from './_planos.mjs';
import { INK, art, caption, circulo, line, rect, trazo, waterLines } from './_planos2.mjs';
import { traceAreas } from './_raster.mjs';

const W = 640, H = 560, R = 60, L = 66, T = 60, RIGHT = 574, BOTTOM = 486; // la muralla por fuera
const TOWERS = { 'torre-del-vigia': [L + 48, T + 48, 'Torre|del vigía', 'telesc'], 'torre-del-homenaje': [RIGHT - 48, T + 48, 'Torre del|homenaje', 'bandera'], 'torre-del-reloj': [L + 48, BOTTOM - 48, 'Torre|del reloj', 'reloj'], 'torre-de-las-palomas': [RIGHT - 48, BOTTOM - 48, 'Torre de|las palomas', 'dove'] };
const ROOMS = {
  'salon-del-trono': [L + 6, T + 6, 254 - 6, 112, '#FFE9A8', 'Salón del|trono', 'trono', 245], 'sala-de-los-tapices': [320, T + 6, 254 - 6, 112, '#E8DEFF', 'Sala de los|tapices', 'tapiz', 395],
  cocina: [L + 6, 178, 116, 97, '#FFDDB8', 'Cocina', 'caldero'], caballerizas: [L + 6, 275, 116, 97, '#EBD3AE', 'Caballerizas', 'horse-face'], capilla: [RIGHT - 122, 178, 116, 97, '#FFE0EA', 'Capilla', 'church'], mazmorra: [RIGHT - 122, 275, 116, 97, '#D9D5E3', 'Mazmorra', 'barrotes'],
};
const FILL = { foso: '#A9DDF5', 'puente-levadizo': '#DDA86A', 'patio-de-armas': '#E6EFC4', 'torre-del-vigia': '#F0EBDC', 'torre-del-homenaje': '#F0EBDC', 'torre-del-reloj': '#F0EBDC', 'torre-de-las-palomas': '#F0EBDC' };
const BRIDGE = [272, BOTTOM - 6, 96, 68];
function zoneAt(x, y) {
  for (const [key, [cx, cy]] of Object.entries(TOWERS)) { const far = Math.hypot(x - cx, y - cy); if (far < R - 3) return key; if (far < R + 3) return ''; }
  const [bx, by, bw, bh] = BRIDGE;
  if (x > bx && x < bx + bw && y > by && y < by + bh) return 'puente-levadizo';
  if (x > L && x < RIGHT && y > T && y < BOTTOM) {
    for (const [key, [rx, ry, rw, rh]] of Object.entries(ROOMS)) if (x > rx && x < rx + rw && y > ry && y < ry + rh) return key;
    return x > L + 122 && x < RIGHT - 122 && y > T + 118 && y < BOTTOM - 6 ? 'patio-de-armas' : '';
  }
  return x > 10 && x < W - 10 && y > 8 && y < H - 14 ? 'foso' : '';
}
const areas = traceAreas(W, H, zoneAt, { step: 1, tol: 0.7, specks: 700 });
export default () => {
  const names = { ...Object.fromEntries(Object.entries(TOWERS).map(([key, [, , label]]) => [key, label])), ...Object.fromEntries(Object.entries(ROOMS).map(([key, room]) => [key, room[5]])), foso: 'Foso', 'puente-levadizo': 'Puente levadizo', 'patio-de-armas': 'Patio de armas' };
  const zones = Object.fromEntries(Object.entries(areas).map(([key, rings]) => [key, { d: rings.map((ring) => outline(ring)).join(''), fill: FILL[key] ?? ROOMS[key][4], say: `pone «${names[key].replace('|', ' ')}»`, ...(key === 'foso' && { at: [320, 34] }) }]));
  const stone = '#9A94A8', wall = (d, width = 9) => [line(d, INK, width + 3), line(d, stone, width)];
  const teeth = (cx, cy) => line(Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * 2 * Math.PI, at = (r) => `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`; return `M${at(R - 2)}L${at(R + 3)}`; }).join(''), '#E9E6EF', 7);
  const inner = `M${L + 122},${T + 118}H${RIGHT - 122}M320,${T + 6}V${T + 118}M${L + 122},${T + 118}V372M${RIGHT - 122},${T + 118}V372M${L + 6},275H${L + 122}M${RIGHT - 122},275H${RIGHT - 6}M${L + 6},178H${L + 122}M${RIGHT - 122},178H${RIGHT - 6}M${L + 6},372H${L + 122}M${RIGHT - 122},372H${RIGHT - 6}`;
  const gap = ([x, y, flat]) => [rect(x - (flat ? 15 : 6), y - (flat ? 6 : 15), flat ? 30 : 12, flat ? 12 : 30, { fill: '#F3EBCF' })], [bx, by, bw, bh] = BRIDGE;
  return {
    w: W, h: H, alt: 'Plano de un castillo visto desde arriba, con agua alrededor, cuatro torres y el nombre de cada sitio.',
    under: [rect(0, 0, W, H, { fill: GRASS }), rect(L, T, RIGHT - L, BOTTOM - T, { rx: 40, fill: stone })],
    over: [waterLines([[24, 150], [30, 270], [22, 390], [590, 180], [596, 300], [588, 420], [150, 30], [440, 28], [150, 526], [210, 510], [420, 528], [490, 512]]),
      [0, 1, 2, 3, 4].map((i) => line(`M${bx + 10 + i * 19},${by + 10}V${by + bh}`, '#A9672F', 2)), rect(bx, by + 4, bw, bh - 4, { fill: 'none', stroke: INK, 'stroke-width': 2.6 }), line(`M${bx + 3},${by + bh - 4}L${bx + 3},${by - 14}M${bx + bw - 3},${by + bh - 4}L${bx + bw - 3},${by - 14}`, '#5C6B84', 3),
      line(inner, INK, 7), line(inner, stone, 4.5), [[245, T + 118, 1], [395, T + 118, 1], [L + 122, 226, 0], [L + 122, 324, 0], [RIGHT - 122, 226, 0], [RIGHT - 122, 324, 0]].map(gap),
      wall(`M${bx - 2},${BOTTOM}H${L + 92}M${L},${BOTTOM - 92}V${T + 92}M${L + 92},${T}H${RIGHT - 92}M${RIGHT},${T + 92}V${BOTTOM - 92}M${RIGHT - 92},${BOTTOM}H${bx + bw + 2}`), Object.values(TOWERS).map(([cx, cy]) => [circulo(cx, cy, R, { fill: 'none', stroke: INK, 'stroke-width': 10 }), circulo(cx, cy, R, { fill: 'none', stroke: stone, 'stroke-width': 7 }), teeth(cx, cy)]),
      Object.values(TOWERS).map(([cx, cy, , icon]) => art(icon, cx, cy - 25, 36)), Object.values(ROOMS).map(([x, y, w, h, , label, icon, cx = x + w / 2]) => art(icon, cx, y + (label.includes('|') ? 38 : 40), label.includes('|') ? 58 : 58)),
      art('pozo', 320, 306, 64), [[214, 200], [424, 208], [220, 430], [236, 262], [420, 440], [414, 300]].map(([x, y]) => trazo(`M${x - 5},${y}l-2,-7m7,7v-9m5,9l3,-7`, { fill: 'none', stroke: '#B9CC86', 'stroke-width': 2.2, 'stroke-linecap': 'round' })), compassRose(320, 222, 26)],
    labels: [Object.values(TOWERS).map(([cx, cy, label]) => caption(label, cx, cy + 17, 15.4)), Object.values(ROOMS).map(([x, y, w, h, , label, , cx = x + w / 2]) => caption(label, cx, y + (label.includes('|') ? 87 : 82), 16.8)),
      tag('Patio de armas', 320, 372, 18, { opacity: 0.7 }), tag('Foso', 320, 32, 18), caption('Puente|levadizo', 320, by + 36, 17, { halo: '#F3D2A6' })],
    points: { puerta: [320, 452], pozo: [320, 306] }, zones,
  };
};
