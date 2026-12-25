// Doce ríos de Europa. Cada zona es la línea del río; de fondo, los países en un solo color.
import { trazo } from './_base.mjs';
import { H, W, project, sees } from './europa-mares.mjs';
import { smooth } from './espana-rios.mjs';
import { countryMap } from './_geo.mjs';
import { slug } from './claves.mjs';
import { RIOS_EUROPA } from '../datos/europa.mjs';

const ENDS = {
  danubio: 'larga, va de oeste a este', rin: 'mediana, sube hacia el norte', volga: 'muy larga, baja hacia el sureste', loira: 'mediana, acaba en la costa oeste', sena: 'corta, acaba en la costa noroeste', rodano: 'corta, baja hacia el sur',
  po: 'corta, va hacia el este', elba: 'mediana, sube hacia el noroeste', vistula: 'mediana, sube hacia el norte', tamesis: 'muy corta, en una isla', tajo: 'mediana, va hacia el oeste', dnieper: 'larga, baja hacia el sur',
};
// El Loira y el Ródano van un buen rato uno al lado del otro: más finos, para que el toque de uno no valga por el otro.
const NARROW = { loira: 9, rodano: 9 };
export default () => {
  const base = countryMap('europa', { w: W, h: H, project, sees, tol: 1.1, specks: 5, alt: '', deco: [['velero', 34, 330, 30], ['ballena-echando-agua', 60, 170, 40]] });
  return {
    w: W, h: H, project, alt: 'Mapa de Europa con doce ríos dibujados como líneas azules, sin nombres.', under: [base.under, trazo(Object.values(base.zones).map((zone) => zone.d).join(''), { fill: '#FFF3CF', stroke: '#C2BD9E', 'stroke-width': 0.8, 'stroke-linejoin': 'round' })],
    zones: Object.fromEntries(Object.entries(RIOS_EUROPA).map(([name, points]) => [slug(name), { line: smooth(points.map((point) => project(point)), 2), w: NARROW[slug(name)] ?? 18, ...(name === 'Ródano' && { at: project([4.83, 45.1]) }), fill: '#2C8FE0', say: `línea ${ENDS[slug(name)]}` }])),
  };
};
