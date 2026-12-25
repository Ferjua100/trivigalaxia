// Los nueve ríos grandes. Cada zona es la línea del río; de fondo, las comunidades.
import { H, W, backdrop, mainland, plainSpain } from './_espana.mjs';
import { RIOS } from '../datos/espana.mjs';
import { slug } from './claves.mjs';

// Los tres nacen casi en el mismo sitio, en la sierra de Cuenca y Teruel: aquí se separan un poco para que no se crucen.
const SOURCES = { Tajo: [[-1.74, 40.46], [-1.95, 40.64]], Júcar: [[-1.98, 40.26], [-2.14, 40.08]], Turia: [[-1.52, 40.44], [-1.38, 40.41]] };
export const RIVERS = Object.fromEntries(Object.entries(RIOS).map(([name, points]) => [slug(name), SOURCES[name] ? [...SOURCES[name], ...points.slice(2)] : points]));

/** Curva que pasa por todos los puntos (Catmull-Rom), hecha de rectas cortas. */
export function smooth(points, steps = 4) {
  return points.flatMap((b, i) => {
    if (i === points.length - 1) return [b];
    const a = points[i - 1] ?? b, c = points[i + 1], d = points[i + 2] ?? c;
    return Array.from({ length: steps }, (_, k) => { const t = k / steps; return [0, 1].map((x) => 0.5 * (2 * b[x] + (c[x] - a[x]) * t + (2 * a[x] - 5 * b[x] + 4 * c[x] - d[x]) * t * t + (3 * b[x] - a[x] - 3 * c[x] + d[x]) * t ** 3)); });
  });
}
const ENDS = { mino: 'acaba al oeste', duero: 'cruza hacia el oeste', tajo: 'cruza hacia el oeste', guadiana: 'baja hacia el sur por la frontera', guadalquivir: 'acaba al suroeste', ebro: 'acaba al este', jucar: 'acaba al este', segura: 'acaba al sureste', turia: 'acaba al este' };
export default () => ({
  w: W, h: H, project: mainland, alt: 'Mapa de España con nueve ríos dibujados como líneas azules, sin nombres.',
  under: [backdrop('rios'), plainSpain()],
  zones: Object.fromEntries(Object.entries(RIVERS).map(([key, points]) => { const line = smooth(points.map((p) => mainland(p))), long = line.reduce((sum, p, i) => sum + (i ? Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) : 0), 0); return [key, { line, w: 22, fill: '#2C8FE0', say: `línea ${long > 280 ? 'larga' : long > 170 ? 'mediana' : 'corta'}, ${ENDS[key]}` }]; })),
});
