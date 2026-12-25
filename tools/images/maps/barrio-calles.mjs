// El mismo barrio, para tocar las calles. Los cruces no son de ninguna: ahí se juntan dos.
import { outline, rectPoints } from './_base.mjs';
import { ALT, town } from './barrio.mjs';
import { rect } from './_planos.mjs';

export default () => {
  const t = town(54), { X, Y, block, street, v, h } = t;
  const pieces = (boxes) => boxes.map((box) => outline(rectPoints(...box))).join(''), down = (i) => pieces([0, 1, 2].map((row) => [v[i] - street / 2, Y(row), street, block])), across = (i) => pieces([0, 1, 2, 3].map((column) => [X(column), h[i] - street / 2, block, street]));
  const zone = (d, fill, name, at) => ({ d, fill, say: `pone «${name}»`, at });
  return {
    w: 640, h: 544, alt: ALT.replace('doce manzanas', 'cinco calles, doce manzanas').replace(', las calles con el suyo', ' y de cada calle,'),
    under: [t.ground, t.blocks.map(({ fill, box }) => rect(...box.slice(0, 4), { rx: 10, fill, stroke: '#8894A8', 'stroke-width': 1.2 }))], over: [t.lines, t.icons, t.foot], labels: [t.names, t.streets],
    zones: {
      'calle-de-la-luna': zone(down(0), '#E6E9F2', 'Calle de la Luna', [v[0], Y(1) + block / 2]), 'calle-del-sol': zone(down(1), '#FFF3D0', 'Calle del Sol', [v[1], Y(1) + block / 2]), 'calle-de-la-estrella': zone(down(2), '#EFE6FF', 'Calle de la Estrella', [v[2], Y(1) + block / 2]),
      'calle-mayor': zone(across(0), '#FFE6EC', 'Calle Mayor', [X(1) + block / 2, h[0]]), 'calle-del-rio': zone(across(1), '#DCF1FA', 'Calle del Río', [X(1) + block / 2, h[1]]),
    },
  };
};
