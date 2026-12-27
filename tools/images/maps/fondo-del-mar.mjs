// El fondo del mar en un corte de lado: el suelo es una línea que baja de la costa a la fosa. Cada zona, un trozo de suelo hasta el borde de abajo.
import { outline } from './_base.mjs';
import { smooth } from './espana-rios.mjs';
import { art, circulo, line, shape, trazo, waterLines } from './_planos2.mjs';

const W = 640, H = 480, SEA = 104;
const at = (points, steps = 5) => smooth(points, steps);
/** El perfil del suelo, de izquierda a derecha, por trozos: el final de uno es el principio del siguiente. */
const GROUND = [
  ['costa', at([[0, 58], [22, 62], [44, 74], [64, 92], [78, SEA]])],
  ['plataforma-continental', at([[78, SEA], [98, 128], [122, 144], [152, 150], [180, 156]])],
  ['talud-continental', at([[180, 156], [194, 190], [206, 240], [218, 290], [234, 326]])],
  ['llanura-abisal', at([[234, 326], [252, 336], [278, 334], [302, 338]])],
  ['montana-submarina', at([[302, 338], [320, 314], [334, 262], [344, 232], [354, 234], [366, 270], [378, 316], [392, 338]])],
  ['dorsal-oceanica', at([[392, 338], [406, 320], [418, 304], [430, 272], [440, 256]]).concat([[446, 288], [452, 256]], at([[452, 256], [464, 274], [476, 306], [488, 322], [500, 338]]).slice(1))],
  ['isla-volcanica', at([[500, 338], [512, 292], [524, 200], [534, 116], [541, 70]]).concat([[546, 77], [553, 70]], at([[553, 70], [560, 114], [566, 196], [572, 300]]).slice(1))],
  ['fosa-oceanica', at([[572, 300], [582, 372], [594, 428], [604, 436], [614, 404], [624, 352], [632, 330], [640, 326]])],
];
const TINT = { costa: '#D7EEAE', 'plataforma-continental': '#FFE7A8', 'talud-continental': '#FFCDA8', 'llanura-abisal': '#E3D8F7', 'montana-submarina': '#D9B99B', 'dorsal-oceanica': '#F5B9A6', 'isla-volcanica': '#C9E3C4', 'fosa-oceanica': '#B8B2D6' };
const SAY = { costa: 'tierra que asoma, con árboles y una casa', 'plataforma-continental': 'fondo casi llano y poco hondo', 'talud-continental': 'cuesta muy empinada', 'llanura-abisal': 'fondo llano y muy hondo', 'montana-submarina': 'pico que no llega a salir del agua', 'dorsal-oceanica': 'dos cumbres con una grieta y lava en medio', 'isla-volcanica': 'pico que sale del agua y echa humo', 'fosa-oceanica': 'grieta estrecha, lo más hondo de todo' };
export default () => {
  const line0 = GROUND.flatMap(([, points]) => points), layer = (d) => outline([...line0.filter((_, i) => i % 2 === 0).map(([x, y]) => [x, Math.min(H + 4, y + d)]), [W, H + 4], [0, H + 4]]);
  return {
    w: W, h: H, alt: 'Un corte del mar visto de lado: a la izquierda, tierra; a la derecha, el suelo baja, sube y vuelve a bajar bajo el agua. Sin nombres.',
    under: [
      '<defs><linearGradient id="z1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9FDDF6"/><stop offset=".35" stop-color="#4FB2E0"/><stop offset=".75" stop-color="#2C6FB0"/><stop offset="1" stop-color="#233F7D"/></linearGradient></defs>',
      trazo(`M0,0H${W}V${H}H0Z`, { fill: '#E4F5FD' }), trazo(`M56,${SEA}H${W}V${H}H56Z`, { fill: 'url(#z1)' }), line(`M78,${SEA}${Array.from({ length: 29 }, (_, i) => `q5,${i % 2 ? 4 : -4} 10,0t10,0`).join('')}`, '#fff', 3), art('sun', 330, 36, 40), [[210, 36], [450, 30]].map(([x, y]) => trazo(`M${x - 26},${y + 8}a11,11 0 0 1 8,-18a15,15 0 0 1 28,-1a11,11 0 0 1 12,19Z`, { fill: '#fff' })),
    ],
    over: [
      [16, 40].map((d, i) => trazo(layer(d + 8), { fill: ['#7A5638', '#4A3A55'][i], 'fill-opacity': 0.13 })), line(outline(line0, false), '#5B4636', 4),
      art('casita', 26, 38, 42), art('palm-tree', 57, 58, 36), art('sailboat', 146, 90, 42), art('buzo', 148, 126, 34), art('submarino', 268, 258, 60),
      art('fish', 214, 150, 26), art('octopus', 322, 190, 28), art('spouting-whale', 288, 130, 46), art('jellyfish', 416, 170, 30), art('shark', 484, 196, 42), art('coral', 166, 142, 20), art('blowfish', 392, 236, 24),
      shape('M441,266L446,288L451,266L449,252L446,260L443,250Z', '#EE5A24', { 'stroke-width': 1.2 }), line('M446,288V356', '#EE5A24', 6), line('M446,290V352', '#FFC93C', 2.4), [[446, 236, 4], [440, 222, 5], [449, 208, 6]].map(([x, y, r]) => circulo(x, y, r, { fill: '#DDEBF7', 'fill-opacity': 0.75 })),
      shape('M541,70L546,77L553,70L557,94Q552,102 548,92Q544,106 538,92Z', '#EE5A24', { 'stroke-width': 1.2 }), line('M547,86V356', '#EE5A24', 5), [[548, 54, 7], [558, 42, 9], [572, 30, 10]].map(([x, y, r]) => circulo(x, y, r, { fill: '#E6E4EC', stroke: '#B9B4C2', 'stroke-width': 1.6 })),
      waterLines([[92, 116], [226, 116], [370, 118], [460, 118], [596, 118]], '#DDF3FC', 2), [[256, 336], [284, 334]].map(([x, y]) => circulo(x, y - 2, 3.4, { fill: '#B9A6D9' })), art('squid', 606, 306, 28),
    ],
    points: { velero: [146, 90], buceador: [148, 126], submarino: [268, 258] },
    zones: Object.fromEntries(GROUND.map(([key, points]) => [key, { polygon: [...points, [points.at(-1)[0], H], [points[0][0], H]], fill: TINT[key], say: SAY[key], ring: false }])),
  };
};
