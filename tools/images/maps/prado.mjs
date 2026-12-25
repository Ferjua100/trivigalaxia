// Un prado con un árbol en el centro y un sitio en cada rumbo. Se ve la N, y nada más: los otros rumbos hay que saberlos.
import { compassRose } from './_base.mjs';
import { GRASS, meadow, rect, road, spots } from './_planos.mjs';

const W = 640, H = 620, LAND = '#EEF7DC';
const PLACES = {
  arbol: [320, 306, 72, '#E9F6CC', 'Árbol', 'deciduous-tree', 92], molino: [320, 92, 70, LAND, 'Molino', 'molino', 90], iglesia: [548, 92, 70, LAND, 'Iglesia', 'church', 78], pozo: [556, 306, 70, LAND, 'Pozo', 'pozo', 76], puente: [548, 524, 70, '#E3F3FB', 'Puente', 'puente', 92],
  granja: [320, 528, 70, LAND, 'Granja', 'granja', 82], 'tienda-de-campana': [96, 524, 72, LAND, 'Tienda', 'camping', 78], lago: [84, 306, 70, '#BFE6F8', 'Lago', 'duck', 60], cueva: [92, 92, 70, LAND, 'Cueva', 'cueva', 82],
};
export default () => {
  const { zones, over, labels } = spots(PLACES);
  zones['tienda-de-campana'].say = 'pone «Tienda» y hay una de campaña';
  const spokes = Object.values(PLACES).slice(1).map(([x, y]) => `M320,306L${x},${y}`).join('');
  return { w: W, h: H, alt: 'Prado visto desde arriba: algo en el centro y ocho sitios alrededor, cada uno con su nombre.', under: [rect(0, 0, W, H, { fill: GRASS }), road(spokes, 20), meadow('prado', W, H, [...Object.values(PLACES), [206, 60, 34], ...[0.36, 0.5, 0.64].flatMap((t) => Object.values(PLACES).slice(1).map(([x, y]) => [320 + (x - 320) * t, 306 + (y - 306) * t, 16]))], 46)], over: [over, compassRose(206, 58, 32)], labels, zones };
};
