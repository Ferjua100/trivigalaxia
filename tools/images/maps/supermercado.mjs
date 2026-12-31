// El plano del supermercado: los mostradores pegados a las paredes, tres estanterías en medio y las cajas abajo.
import { tag } from './_planos.mjs';
import { INK, art, caption, line, rect, sites, texto } from './_planos2.mjs';

const W = 640, H = 500, TOP = 14, STAND = 122;
const top = (i, fill, label, icon, size = 60) => ({ box: [15 + i * STAND, TOP, STAND, 118], fill, label, icon, size });
const shelf = (x, fill, label, icon, size = 52) => ({ box: [x, 168, 92, 178, 6], fill, label, icon, size, up: 34 });
const PLACES = {
  fruta: top(0, '#FFDCE2', 'Fruta', null), verdura: top(1, '#DDF0BE', 'Verdura', null), pan: top(2, '#FFE7C2', 'Pan', null), pescado: top(3, '#CFEBF8', 'Pescado', null), carne: top(4, '#FAD0C4', 'Carne', null),
  bebidas: { box: [15, 158, 104, 206], fill: '#FFF0B8', label: 'Bebidas', icon: null }, lacteos: { box: [521, 146, 104, 120], fill: '#EEF3FB', label: 'Lácteos', icon: null }, congelados: { box: [521, 266, 104, 120], fill: '#CDEBFA', label: 'Congelados', icon: null },
  'pasta-y-el-arroz': shelf(144, '#FFE9A8', 'Pasta|y arroz', 'spaghetti'), desayunos: shelf(276, '#FFDDB8', 'Desayunos', 'cereales'), limpieza: shelf(408, '#D9F3EC', 'Limpieza', null),
  cajas: { box: [206, 402, 268, 84, 8], fill: '#E3D8FF', label: 'Cajas', icon: null },
};
export default () => {
  const { zones, over, labels } = sites(Object.fromEntries(Object.entries(PLACES).filter(([, p]) => p.icon).map(([key, p]) => [key, { ...p, font: 16.5 }])));
  const wall = Object.entries(PLACES).filter(([, p]) => !p.icon), names = [];
  for (const [key, { box: [x, y, w, h, r = 0], fill, label }] of wall) { zones[key] = { rect: [x, y, w, h, r], fill, say: `pone «${label}»` }; names.push(caption(label, key === 'cajas' ? x + 134 : x + w / 2, key === 'cajas' ? y + 69 : y + h - (key === 'limpieza' ? 26 : 17), 17.5)); }
  const goods = (key, list) => { const [x, y] = PLACES[key].box; return list.map(([icon, dx, dy, size, ...more]) => art(icon, x + dx, y + dy, size, ...more)); };
  const edges = ['pasta-y-el-arroz', 'desayunos', 'limpieza'].map((key) => { const [x, y, w, h] = PLACES[key].box; return [rect(x, y, w, h, { rx: 6, fill: 'none', stroke: '#B9874F', 'stroke-width': 4 }), line(`M${x + 8},${y + 12}h${w - 16}`, '#B9874F', 5)]; });
  const tiles = line([...Array.from({ length: 12 }, (_, i) => `M${15 + i * 55.45},${TOP}V486`), ...Array.from({ length: 9 }, (_, i) => `M15,${TOP + i * 59}H625`)].join(''), '#E9E2CF', 1.6);
  const stands = [`M15,${TOP + 118}H625`, ...[1, 2, 3, 4].map((i) => `M${15 + i * STAND},${TOP}V${TOP + 118}`), 'M119,158V364H15M15,158H119', 'M521,146V386H625M521,146H625M521,266H625'].map((d) => line(d, '#8E7E63', 3));
  return {
    w: W, h: H, alt: 'Plano de un supermercado visto desde arriba, con el nombre de cada sección y la entrada abajo, a la izquierda.',
    under: [rect(0, 0, W, H, { fill: '#EDE7F8' }), rect(15, TOP, 610, 472, { fill: '#FFFBF0' }), tiles],
    over: [stands, edges,
      goods('fruta', [['red-apple', 32, 34, 40], ['grapes', 72, 36, 42], ['banana', 94, 70, 40], ['tangerine', 52, 72, 34], ['strawberry', 22, 70, 28]]),
      goods('verdura', [['broccoli', 34, 36, 44], ['carrot', 82, 34, 42], ['eggplant', 34, 74, 34], ['cucumber', 88, 74, 38]]),
      goods('pan', [['bread', 38, 38, 48], ['baguette-bread', 84, 46, 58], ['croissant', 50, 78, 32]]),
      goods('pescado', [['fish', 40, 40, 50], ['shrimp', 88, 36, 36], ['tropical-fish', 82, 74, 36]]),
      goods('carne', [['cut-of-meat', 38, 40, 48], ['poultry-leg', 86, 42, 48], ['bacon', 62, 78, 30]]),
      goods('bebidas', [['beverage-box', 32, 34, 44], ['cup-with-straw', 74, 36, 46], ['botella', 26, 92, 50], ['botella', 52, 92, 50, '#8BC34A'], ['botella', 78, 92, 50], ['tropical-drink', 34, 150, 40], ['teacup-without-handle', 74, 152, 36]]),
      goods('lacteos', [['glass-of-milk', 28, 40, 46], ['cheese-wedge', 74, 40, 46], ['yogur', 40, 78, 30], ['yogur', 68, 78, 30]]),
      goods('congelados', [['soft-ice-cream', 28, 40, 44], ['snowflake', 74, 34, 34], ['ice', 74, 72, 34], ['shaved-ice', 36, 80, 30]]),
      goods('pasta-y-el-arroz', [['cooked-rice', 46, 46, 44]]), goods('desayunos', [['honey-pot', 28, 48, 36], ['cookie', 65, 48, 34]]),
      goods('limpieza', [['bubbles', 27, 46, 34], ['lotion-bottle', 62, 48, 46], ['sponge', 28, 100, 38], ['broom', 64, 104, 48]]),
      over, [254, 340, 426].map((x) => art('caja', x, 432, 50)),
      rect(15, TOP, 610, 472, { fill: 'none', stroke: INK, 'stroke-width': 5, 'stroke-linejoin': 'round' }), rect(42, 482, 74, 8, { fill: '#8FD0EE' }), line('M42,478v16M116,478v16', INK, 4), art('shopping-cart', 170, 446, 42), line('M79,446V416', '#7C7FA3', 5), line('M68,427L79,414L90,427', '#7C7FA3', 5)],
    labels: [labels, names, tag('Entrada', 79, 462, 17)], points: { entrada: [79, 400], 'pasillo-1': [256, 262], 'pasillo-2': [388, 262] }, zones,
  };
};
