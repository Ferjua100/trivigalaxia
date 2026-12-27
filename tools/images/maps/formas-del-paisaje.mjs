// Las formas del paisaje: una costa inventada con diecisiete formas, dibujada como los mapas de los cuentos. Sin rótulos.
import { compassRose, outline } from './_base.mjs';
import { smooth } from './espana-rios.mjs';
import { mask, traceAreas } from './_raster.mjs';
import { art, line, shape, trazo, waterLines } from './_planos2.mjs';

const W = 640, H = 540;
const closed = (points, steps = 6) => { const wide = [points.at(-1), ...points, points[0], points[1]]; return smooth(wide, steps).slice(steps, steps * (points.length + 1)); };
/** La costa, de oeste a este y hacia el norte. Cabo, playa, desembocadura, bahía, istmo, península y acantilado. */
const COAST = [[-20, 348], [10, 352], [30, 372], [42, 402], [58, 436], [76, 446], [90, 428], [98, 398], [112, 376], [140, 368], [180, 371], [220, 372], [262, 368], [284, 374], [316, 374], [334, 372], [350, 364], [356, 342], [372, 322], [402, 312], [434, 318], [452, 338], [459, 362], [462, 386], [454, 404], [438, 420], [438, 448], [462, 476], [512, 486], [560, 476], [588, 448], [586, 418], [560, 401], [530, 398], [513, 386], [510, 364], [516, 342], [538, 326], [568, 314], [592, 300]];
const land = [...smooth(COAST, 5), ...smooth([[592, 300], [604, 250], [598, 214], [606, 176], [598, 140], [604, 104], [596, 60], [602, -20]], 5), [-20, -20]];
const RIVER = smooth([[172, 124], [190, 126], [210, 136], [224, 154], [228, 180], [236, 206], [252, 230], [270, 252], [282, 280], [290, 312], [298, 344], [300, 370]], 6), BRANCH = smooth([[462, 156], [446, 176], [420, 190], [394, 212], [358, 226], [322, 236], [290, 246], [272, 256]], 6);
const inside = (rings) => { const m = mask(rings, W, H, 0.5); return (x, y) => x >= 0 && y >= 0 && x < W && y < H && m[Math.floor(y * 2) * W * 2 + Math.floor(x * 2)] === 1; };
const near = (path) => (x, y) => { let best = Infinity; for (let i = 1; i < path.length; i += 1) { const [ax, ay] = path[i - 1], [bx, by] = path[i], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1))); best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy)); } return best; };

const PEAKS = [[14, 164], [34, 116], [48, 124], [78, 54], [94, 76], [112, 40], [140, 90], [152, 84], [174, 134], [182, 164]];
const V = 32, CONE = [[246, 176], [272, 128], [290, 82], [300, 74], [342, 74], [352, 82], [370, 128], [398, 176]].map(([x, y]) => [x + V, y]);
const TOP = closed([[448, 86], [470, 62], [518, 52], [568, 60], [592, 84], [568, 108], [518, 118], [470, 110]]), MESA = [...TOP.filter(([x, y]) => y < 86), [592, 86], [589, 124], ...closed([[448, 126], [470, 102], [518, 92], [568, 100], [590, 124], [566, 148], [518, 158], [470, 150]]).filter(([, y]) => y > 126), [450, 126]];
const SHAPES = {
  montana: PEAKS, volcan: CONE, meseta: MESA, lago: closed([[34, 252], [58, 226], [98, 222], [128, 240], [130, 272], [104, 298], [62, 300], [36, 282]]),
  isla: closed([[262, 480], [282, 452], [318, 444], [354, 454], [370, 482], [352, 510], [312, 518], [276, 508]]),
};
const VALLEY = closed([[178, 84], [204, 72], [246, 70], [284, 82], [284, 110], [274, 142], [264, 172], [262, 200], [240, 212], [212, 208], [200, 188], [194, 160], [186, 122]]), PLAIN = closed([[156, 232], [190, 216], [260, 220], [340, 210], [430, 206], [510, 214], [540, 240], [536, 284], [500, 300], [430, 298], [350, 304], [280, 308], [200, 306], [160, 290]]), CLIFF = [...smooth([[620, 172], [566, 170], [554, 200], [560, 236], [550, 272], [560, 300], [620, 306]], 6)];
const ISLETS = [[96, 484, 25, 15], [140, 464, 19, 13], [150, 500, 25, 15], [196, 482, 19, 14]].map(([x, y, rx, ry]) => closed([[x - rx, y], [x - rx * 0.6, y - ry * 0.8], [x + rx * 0.2, y - ry], [x + rx, y - ry * 0.2], [x + rx * 0.6, y + ry * 0.9], [x - rx * 0.4, y + ry]], 4));
const FILL = { montana: '#C9A98C', volcan: '#B99A94', meseta: '#E9C48E', valle: '#BFE08C', llanura: '#E9F0A6', lago: '#7CCBEF', isla: '#FFE3A8', archipielago: '#FFD0B5', peninsula: '#E3D3F5', istmo: '#F7B7C9', cabo: '#F2C9A0', bahia: '#9FE0E6', playa: '#FFE27A', acantilado: '#C8BFCB', desembocadura: '#A8D8F7' };
const SAY = {
  montana: 'muy alta, con nieve en la punta', volcan: 'muy alto, echa humo y lava', meseta: 'alta, con la parte de arriba llana', valle: 'hueco largo entre dos sitios altos', llanura: 'tierra baja y lisa, con campos', lago: 'agua con tierra por todos los lados', isla: 'tierra sola, con agua por todos los lados', archipielago: 'cuatro trozos de tierra juntos en el mar',
  peninsula: 'tierra con mar por casi todos los lados', istmo: 'trozo estrecho de tierra, con mar a los dos lados', cabo: 'punta de tierra que se mete en el mar', bahia: 'mar que entra en la tierra', playa: 'arena junto al mar', acantilado: 'pared de roca junto al mar', desembocadura: 'donde el agua dulce llega al mar',
};
export default () => {
  const on = Object.fromEntries(Object.entries({ valle: VALLEY, llanura: PLAIN, acantilado: CLIFF, land }).map(([key, ring]) => [key, inside([ring])])), toRiver = near(RIVER), toBranch = near(BRANCH), wet = (x, y) => toRiver(x, y) < 12 || toBranch(x, y) < 12;
  const areas = traceAreas(W, H, (x, y) => {
    if (Math.hypot(x - 300, y - 374) < 27) return 'desembocadura';
    if (!on.land(x, y)) return x > 340 && x < 468 && y > 306 && y < 362 + 8 * Math.sin(((x - 350) / 110) * Math.PI) ? 'bahia' : '';
    if (wet(x, y)) return '';
    for (const key of ['valle', 'acantilado', 'llanura']) if (on[key](x, y)) return key;
    if (x > 430 && y > 398) return 'peninsula';
    if (x > 446 && x < 526 && y > 337 && y <= 398) return 'istmo';
    if (x < 114 && y > 380 - 14 * Math.sin((x / 114) * Math.PI)) return 'cabo';
    return x > 118 && x < 268 && y > 366 - 48 * Math.sqrt(Math.sin(((x - 118) / 150) * Math.PI)) ? 'playa' : '';
  }, { step: 0.5, tol: 0.8, specks: 260 });
  for (const [key, ring] of Object.entries(SHAPES)) areas[key] = [ring];
  areas.archipielago = ISLETS;
  const zones = Object.fromEntries(Object.entries(areas).map(([key, rings]) => [key, { d: rings.map((ring) => outline(ring)).join(''), fill: FILL[key], say: SAY[key], ring: false }]));
  zones.rio = { line: RIVER.filter(([x, y]) => Math.hypot(x - 300, y - 374) > 38), w: 22, fill: '#2C8FE0', say: 'agua que baja hasta el mar: la línea larga' };
  zones.afluente = { line: BRANCH.filter(([x, y]) => toRiver(x, y) > 23), w: 22, fill: '#49A8E8', say: 'agua que se junta con otra: la línea corta' };
  const sea = (ring) => trazo(outline(ring), { fill: 'none', stroke: '#DDF3FC', 'stroke-width': 16, 'stroke-linejoin': 'round' }), soft = { 'stroke-width': 1.4 };
  const tree = (x, y, size = 24, kind = 'evergreen-tree') => art(kind, x, y, size);
  return {
    w: W, h: H, alt: 'Dibujo de una costa vista desde arriba, con tierra alta y nieve en el norte, agua que baja y mar al sur y al este. Sin nombres.',
    under: [
      trazo(`M0,0H${W}V${H}H0Z`, { fill: '#A6DBF5' }), sea(land), sea(SHAPES.isla), ISLETS.map(sea), waterLines([[24, 494], [230, 420], [400, 428], [410, 508], [610, 508], [612, 380], [180, 430], [380, 400], [612, 60]]),
      trazo(outline(land), { fill: '#D6EBB0', stroke: '#8DA57A', 'stroke-width': 2, 'stroke-linejoin': 'round' }), ISLETS.map((ring) => trazo(outline(ring), { fill: '#FFD0B5' })),
      line(outline(BRANCH, false), '#49A8E8', 5), line(outline(RIVER, false), '#2C8FE0', 5), // enteros: las zonas se quedan un poco antes de donde se juntan
    ],
    over: [
      // La montaña y sus nieves
      shape('M78,54L94,76L112,40L140,90L128,84L116,94L104,82L92,98L80,86L64,90Z', '#fff', soft), shape('M34,116L48,124L40,132L26,134Z', '#fff', soft), shape('M152,84L166,112L154,108L146,118L140,90Z', '#fff', soft),
      line('M112,40L130,96L124,130M78,54L70,112L84,146M152,84L160,134M34,116L38,150', '#8E6B4E', 2.4), trazo('M112,40L140,90L152,84L178,138L184,164H130L138,120Z', { fill: '#7A5638', 'fill-opacity': 0.25 }),
      // El volcán
      `<g transform="translate(${V} 0)">${[trazo('M342,74L352,82L370,128L398,176H338L344,130Z', { fill: '#5B3A3A', 'fill-opacity': 0.25 }), shape('M300,74Q321,64 342,74Q321,84 300,74Z', '#5B3A3A', soft), shape('M306,75Q321,68 336,75L342,104Q344,120 334,118Q328,112 326,130Q323,146 315,138Q312,122 306,112Q298,116 297,106Q301,90 306,75Z', '#EE5A24', soft), line('M315,82V104M327,82V98', '#FFC93C', 3),
      [[318, 48, 13], [334, 34, 15], [354, 20, 13], [312, 60, 8]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#E6E4EC" stroke="#B9B4C2" stroke-width="1.6"/>`)].flat(9).join('')}</g>`,
      // La meseta: arriba llano, y la pared alrededor
      shape(outline(TOP), '#CFE59A', soft), line('M456,106V132M474,115V148M496,118V154M520,120V156M546,117V152M568,110V144M584,98V130', '#B98A55', 3), [[494, 82], [548, 78], [522, 98]].map(([x, y]) => tree(x, y, 24, 'deciduous-tree')),
      // Valle, llanura y lago
      line('M200,92q24,14 62,2M232,122q16,8 34,0', '#8FBF5E', 2.6), line('M284,92l-13,8M286,106l-13,8M280,124l-13,7M275,142l-12,6M268,160l-10,5M182,96l12,8M186,112l10,5M194,150l9,4M197,168l9,4', '#7FAE52', 2.4), [[250, 150], [256, 108], [212, 108], [214, 186]].map(([x, y]) => tree(x, y, 20)),
      [[340, 274, '#F6D860'], [396, 264, '#CFE07A'], [452, 270, '#F2B84B'], [212, 268, '#CFE07A']].map(([x, y, fill]) => [trazo(`M${x - 22},${y - 13}h38l8,26h-40Z`, { fill, stroke: '#A9B45C', 'stroke-width': 1.4 }), line(`M${x - 15},${y - 9}l6,18M${x - 5},${y - 9}l6,18M${x + 5},${y - 9}l6,18`, '#A98F2E', 1.4)]), art('casas', 500, 242, 38), waterLines([[62, 254], [92, 270], [58, 282]]),
      // Costa
      [[140, 352], [196, 344], [244, 354]].map(([x, y], i) => (i === 1 ? art('umbrella-on-ground', x, y - 2, 36) : `<circle cx="${x}" cy="${y}" r="2" fill="#D9A95A"/>`)), art('spiral-shell', 158, 346, 17), art('crab', 240, 344, 20), art('faro', 74, 404, 38), art('sailboat', 408, 346, 34),
      line('M568,172L560,184L567,196L556,210L565,224L561,238L566,250L553,264L560,278L552,288L560,300', '#5F566B', 4), line('M572,182l24,10M568,200l14,4l14,12M570,226l26,4M572,240l28,14M562,262l20,4l16,12M568,284l22,6', '#8E8496', 3),
      [[612, 190, 6], [608, 232, 7], [614, 262, 5], [604, 292, 6]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#A9A3AE" stroke="#5F566B" stroke-width="1.6"/>`), line('M608,172q10,16 4,34t4,40t-6,40', '#fff', 2.6),
      [[520, 446], [554, 440]].map(([x, y]) => tree(x, y, 28, 'deciduous-tree')), [[486, 450]].map(([x, y]) => tree(x, y, 26)), art('palm-tree', 304, 474, 38), art('palm-tree', 336, 486, 32), ISLETS.map((_, i) => art('palm-tree', [96, 140, 150, 196][i], [480, 460, 495, 478][i], 20)),
      line('M286,392q5,-5 10,0t10,0M292,404q5,-5 10,0t10,0', '#fff', 2.4), compassRose(42, 42, 27),
    ],
    zones,
  };
};
