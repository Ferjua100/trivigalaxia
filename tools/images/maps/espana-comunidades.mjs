// Las 17 comunidades y las 2 ciudades autónomas, con Canarias en su recuadro.
import { H, REGIONS, REGION_IDS, W, areas, backdrop, project } from './_espana.mjs';

const SEA = new Set(['andalucia', 'asturias', 'cantabria', 'cataluna', 'comunidad-valenciana', 'galicia', 'murcia', 'pais-vasco']);
export default () => ({
  w: W, h: H, project, alt: 'Mapa de España partido en comunidades autónomas, sin nombres. Hay unas islas en un recuadro, abajo a la derecha.', under: backdrop('comunidades'),
  zones: areas(REGIONS, REGION_IDS, SEA, { canarias: 'unas islas dentro de un recuadro', 'islas-baleares': 'unas islas al este', ceuta: 'muy pequeña, al otro lado del mar', melilla: 'muy pequeña, al otro lado del mar' }),
});
