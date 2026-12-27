// El plano del puerto: el mar al norte, el espigón con su faro y, a lo largo del muelle, los barcos.
import { compassRose, outline } from './_base.mjs';

import { tag } from './_planos.mjs';
import { INK, art, caption, circulo, line, parked, rect, trazo, waterLines } from './_planos2.mjs';

const W = 640, H = 500, SHORE = 286;
/** Los amarres: clave → [x, ancho, color, rótulo] */
const DOCK = { veleros: [178, 76, '#CDEBFA', 'Veleros'], 'muelle-de-los-pescadores': [260, 94, '#CFEFE4', 'Pescadores'], ferri: [360, 94, '#D6E4FA', 'Ferri'] };
export default () => {
  const beach = [[0, 218], [26, 208], [54, 214], [82, 228], [104, 246], [112, 270], [112, 392], [0, 392]], jetty = [[122, 118], [168, 118], [168, 300], [122, 300]];
  const zones = {
    playa: { polygon: beach, fill: '#FFE9A8', say: 'pone «Playa»' }, espigon: { polygon: jetty, fill: '#D5D0DC', say: 'pone «Espigón»' }, faro: { circle: [145, 68, 47], fill: '#E9E6EF', say: 'pone «Faro»', ring: false },
    ...Object.fromEntries(Object.entries(DOCK).map(([key, [x, w, fill, label]]) => [key, { rect: [x, 146, w, 140, 8], fill, say: `pone «${label}»` }])),
    gruas: { rect: [460, 146, 94, 140, 8], fill: '#FFDDB8', say: 'pone «Grúas»' }, astillero: { rect: [560, 146, 74, 140, 8], fill: '#E3D8FF', say: 'pone «Astillero»' },
    lonja: { rect: [232, 322, 110, 118, 6], fill: '#FFDCE2', say: 'pone «Lonja»' }, aparcamiento: { rect: [349, 322, 116, 118, 6], fill: '#D9DCE6', say: 'pone «Aparcamiento»' }, contenedores: { rect: [472, 322, 116, 118, 6], fill: '#F3E3C2', say: 'pone «Contenedores»' },
  };
  const land = [[0, 380], [112, 380], [112, SHORE], [W, SHORE], [W, H], [0, H]], pile = (x) => rect(x - 3, 146, 6, 146, { fill: '#B98A55', stroke: INK, 'stroke-width': 1.4 });
  const rocks = [[124, 130, 8], [166, 150, 7], [123, 176, 7], [167, 206, 9], [123, 236, 8], [167, 262, 7]].map(([x, y, r]) => circulo(x, y, r, { fill: '#A9A3AE', stroke: INK, 'stroke-width': 1.4 }));
  const cars = [[362, '#E5383B'], [383, '#FFC93C'], [431, '#4CBDEB'], [452, '#fff']].map(([x, fill]) => parked(x, 352, fill));
  return {
    w: W, h: H, alt: 'Plano de un puerto visto desde arriba, con el mar en la parte del norte, barcos amarrados y el nombre de cada sitio.',
    under: [rect(0, 0, W, H, { fill: '#9AD6F2' }), waterLines([[24, 60], [40, 130], [20, 180], [250, 40], [330, 96], [420, 36], [520, 88], [590, 44], [230, 116], [440, 116]]), trazo(outline(land), { fill: '#EFE8D6' }), line(`M112,${SHORE}H${W}`, '#8E889B', 8), rect(0, 392, 226, 108, { fill: '#DDEFC4' }), rect(0, 448, W, 34, { fill: '#C9C6D2' }), line(`M6,465H${W}`, '#fff', 3).replace('/>', ' stroke-dasharray="16 14"/>'), rect(226, 440, W - 226, 8, { fill: '#EFE8D6' })],
    over: [line('M4,216Q28,204 54,210T106,246Q114,258 114,280', '#fff', 5), rocks, art('faro', 145, 50, 62), [174, 257, 357, 457, 557, 637].map(pile),
      art('sailboat', 201, 178, 44), art('sailboat', 230, 214, 44), art('pesquero', 307, 196, 76), art('transbordador', 407, 198, 84), art('grua', 507, 196, 80), art('astillero', 597, 198, 66),
      art('beach-with-umbrella', 54, 290, 78), art('palm-tree', 28, 420, 44), art('deciduous-tree', 78, 422, 40), art('evergreen-tree', 128, 420, 38), art('casas', 184, 414, 54),
      art('lonja', 287, 366, 68), cars, art('p-button', 407, 352, 24), art('contenedores', 530, 366, 64), art('deciduous-tree', 612, 352, 38), art('evergreen-tree', 614, 402, 36), art('motor-boat', 330, 62, 46), art('spouting-whale', 560, 46, 40), rect(395, 437, 24, 12, { fill: '#C9C6D2' }), compassRose(34, 36, 27)],
    labels: [Object.entries(DOCK).map(([, [x, w, , label]]) => caption(label, x + w / 2, 260, 16.5)), caption('Grúas', 507, 260, 16.5), caption('Astillero', 597, 260, 15.6), caption('Faro', 145, 95, 16.5), tag('Espigón', 145, 214, 16), caption('Playa', 54, 352, 18), caption('Lonja', 287, 420, 17.5), caption('Aparcamiento', 407, 420, 16), caption('Contenedores', 530, 420, 16), tag('Entrada', 407, 484, 16)],
    points: { entrada: [407, 462], bocana: [224, 70] }, zones,
  };
};
