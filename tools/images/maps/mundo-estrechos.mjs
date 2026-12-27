// Pasos de barco: once estrechos y canales naturales, dos canales hechos por personas y un cabo. Un punto y un aro en cada uno.
import { DOT, coast, physical, wide } from './_mundo2.mjs';
import { zonesOf } from './_geo.mjs';
import { SITIOS } from '../datos/sitios.mjs';

const map = wide(780, 76, -58), { project, w, h } = map;
export default () => {
  const rings = coast(map, { tol: 0.45, specks: 1.5 });
  return {
    w, h, project, alt: 'Mapa del mundo con un punto en catorce pasos importantes para los barcos, sin nombres ni fronteras.',
    under: physical('mundo-estrechos', map, rings, { deco: [['velero', 75, 250, 38], ['ballena', 320, 300, 38], ['velero', 545, 330, 32], ['velero', 300, 170, 30]] }),
    zones: Object.fromEntries(zonesOf('mundo-estrechos').map((key) => [key, { circle: [...project(SITIOS['mundo-estrechos'][key]), 6.5], fill: DOT, ring: 13, say: key.startsWith('cabo') ? 'un punto en una punta de tierra' : 'un punto en un paso de agua' }])),
  };
};
