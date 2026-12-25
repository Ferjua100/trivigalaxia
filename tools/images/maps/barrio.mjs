// El barrio: cuatro columnas y tres filas de manzanas, con sus calles. «barrio-calles» es el mismo, con las calles más anchas y para tocarlas.
import { compassRose } from './_base.mjs';
import { INK, art, grupo, line, rect, scaleBar, tag, texto } from './_planos.mjs';

const W = 640, H = 544, EDGE = 10, NAMES = { luna: 'Calle de la Luna', sol: 'Calle del Sol', estrella: 'Calle de la Estrella', mayor: 'Calle Mayor', rio: 'Calle del Río' };
const PLACES = [
  ['cole', 'Cole', 'school', '#FFE7C2'], ['panaderia', 'Panadería', 'baguette-bread', '#FFE0EA'], ['farmacia', 'Farmacia', 'pill', '#D9F3E4'], ['parque', 'Parque', 'deciduous-tree', '#D3EDB4'],
  ['biblioteca', 'Biblioteca', 'biblioteca', '#EADFFF'], ['mercado', 'Mercado', 'mercado', '#FFF0B8'], ['cine', 'Cine', 'clapper-board', '#DDE7FF'], ['ayuntamiento', 'Ayuntamiento', 'ayuntamiento', '#FFE0D0'],
  ['museo', 'Museo', 'classical-building', '#EADFFF'], ['hospital', 'Hospital', 'hospital', '#D8F3FA'], ['polideportivo', 'Polideportivo', 'stadium', '#D9F3E4'], ['estacion', 'Estación', 'station', '#FFE7C2'],
];
/** @param {number} street ancho de las calles  @returns {object} medidas y capas del barrio */
export function town(street) {
  const block = (W - 2 * EDGE - 3 * street) / 4, X = (i) => EDGE + i * (block + street), Y = X, high = 3 * block + 2 * street;
  const v = [0, 1, 2].map((i) => X(i + 1) - street / 2), h = [0, 1].map((i) => Y(i + 1) - street / 2), blocks = PLACES.map(([key, label, icon, fill], i) => ({ key, label, icon, fill, box: [X(i % 4), Y(Math.floor(i / 4)), block, block, 10] }));
  const dash = [v.map((x) => `M${x},${EDGE}v${high}`), h.map((y) => `M${EDGE},${y}H${W - EDGE}`)].flat().join(''), name = (text, x, y, size) => tag(text, x, y, size, { fill: street > 45 ? '#fff' : '#C9CEDA', opacity: street > 45 ? 0.75 : 1 }), turned = (...rest) => grupo(name(...rest), { transform: `rotate(-90 ${rest[1]} ${rest[2]})` });
  const size = street > 45 ? 17 : 15, mid = Y(1) + block / 2;
  return {
    block, street, X, Y, v, h, blocks, high,
    ground: [rect(0, 0, W, H, { fill: '#E3F1CF' }), rect(0, 0, W, EDGE * 2 + high, { fill: '#C9CEDA' })],
    lines: line(dash, '#fff', 2.4).replace('/>', ' stroke-dasharray="9 9"/>'),
    icons: blocks.map(({ icon, box: [x, y] }) => art(icon, x + block / 2, y + block * 0.42, block * 0.56)),
    names: blocks.map(({ label, box: [x, y] }) => texto(label, x + block / 2, y + block * 0.84, label.length > 11 ? 16.5 : 18, { color: INK })),
    streets: [turned(NAMES.luna, v[0], mid, size), turned(NAMES.sol, v[1], mid, size), turned(NAMES.estrella, v[2], mid, size), ...[0, 2].map((i) => [name(NAMES.mayor, X(i ? 3 : 1) + block / 2, h[0], size), name(NAMES.rio, X(i ? 3 : 1) + block / 2, h[1], size)])],
    foot: [scaleBar(24, EDGE * 2 + high + 14, block, '100 m'), compassRose(W - 44, H - 40, 32)],
  };
}
export const ALT = 'Plano de un barrio visto desde arriba: doce manzanas con el nombre de cada sitio, las calles con el suyo y una barra de escala.';
export default () => {
  const t = town(36), door = (key) => t.blocks.find((block) => block.key === key).box, [cx, cy, s] = door('cole'), [mx, my] = door('mercado'), [ex, ey] = door('estacion');
  const step = (x, y) => rect(x - 11, y - 4, 22, 8, { rx: 2, fill: '#8A5A2B' });
  return {
    w: W, h: H, alt: ALT, under: [t.ground, t.lines], over: [t.icons, step(cx + s / 2, cy + s), step(mx + s / 2, my), step(ex + s / 2, ey), t.foot], labels: [t.names, t.streets],
    points: { 'x1-y1': [t.v[0], t.h[0]], 'x2-y1': [t.v[1], t.h[0]], 'x3-y1': [t.v[2], t.h[0]], 'x1-y2': [t.v[0], t.h[1]], 'x2-y2': [t.v[1], t.h[1]], 'x3-y2': [t.v[2], t.h[1]], 'puerta-del-cole': [cx + s / 2, t.h[0]], 'puerta-del-mercado': [mx + s / 2, t.h[0]], 'puerta-de-la-estacion': [ex + s / 2, t.h[1]] },
    zones: Object.fromEntries(t.blocks.map(({ key, label, fill, box }) => [key, { rect: box, fill, say: `pone «${label}»` }])),
  };
};
