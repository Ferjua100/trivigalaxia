// Las 50 provincias. Ceuta y Melilla, que no son provincia, se ven sin zona.
import { trazo } from './_base.mjs';
import { H, PROVINCES, PROVINCE_IDS, REGIONS, W, areas, backdrop, flat, project } from './_espana.mjs';

const SEA = new Set(['a-coruna', 'alicante', 'almeria', 'asturias', 'barcelona', 'bizkaia', 'cadiz', 'cantabria', 'castellon', 'gipuzkoa', 'girona', 'granada', 'huelva', 'lugo', 'malaga', 'murcia', 'pontevedra', 'tarragona', 'valencia', 'sevilla']);
export default () => {
  const zones = areas(PROVINCES, PROVINCE_IDS, SEA, { 'islas-baleares': 'unas islas al este', 'las-palmas': 'islas de la derecha del recuadro', 'santa-cruz-de-tenerife': 'islas de la izquierda del recuadro' });
  for (const zone of Object.values(zones)) zone.ring = false;
  return {
    w: W, h: H, project, alt: 'Mapa de España partido en provincias, sin nombres. Hay unas islas en un recuadro, abajo a la derecha.', under: backdrop('provincias'),
    over: trazo(flat.borders(REGIONS), { fill: 'none', stroke: '#5E6F86', 'stroke-width': 2, 'stroke-linejoin': 'round' }), zones,
  };
};
