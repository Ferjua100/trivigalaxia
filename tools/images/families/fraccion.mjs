// Fracciones pintadas: círculo, barra, conjunto y cuadrícula.
import { C, circ, entero, fallo, lista, pinta, rect, sector, svg } from './_trazo.mjs';

const VACIO = '#fff';
const FORMAS = { circulo: 24, barra: 20, conjunto: 30, cuadricula: 100, 'mal-partida': 6 };
const COLOR = [C.azul, C.naranja, C.verde, C.rosa, C.morado];
/** Filas y columnas lo más cuadradas posible (6 → 2×3). */
export function reparto(d) { let f = Math.floor(Math.sqrt(d)); while (d % f) f--; return [f, d / f]; }

function leer(params) {
  const [fr, forma = 'circulo', ...sobra] = String(params).split(':');
  const [a, b] = fr.split('/'); const num = entero(a); const den = entero(b);
  if (!Object.hasOwn(FORMAS, forma) || sobra.length) fallo('fraccion', params, `la forma puede ser ${lista(FORMAS)}`);
  if (!(den >= 1 && den <= FORMAS[forma])) fallo('fraccion', params, `con ${forma}, el denominador va de 1 a ${FORMAS[forma]}`);
  const max = forma === 'circulo' ? 6 : forma === 'barra' ? 4 : 1;
  if (!(num >= 0 && num <= den * max)) fallo('fraccion', params, `con ${forma}, el numerador va de 0 a ${max > 1 ? `${max} veces el denominador` : 'el denominador'}`);
  return { num, den, forma };
}

export default {
  id: 'fraccion',
  help: '`fraccion:N/D[:forma]`. Formas: `circulo` (por defecto; D hasta 24), `barra` (D hasta 20), `conjunto` (D bolas, N pintadas; hasta 30), `cuadricula` (hasta 100: `fraccion:35/100:cuadricula` sirve para porcentajes y decimales) y `mal-partida` (una barra en D trozos DESIGUALES, D de 2 a 6, para preguntar cuál no vale). Con círculo y barra, N puede pasar de D (`5/4` pinta dos círculos). La parte pintada es N/D.',
  list: () => ['1/2', '1/3', '2/3', '1/4', '2/4', '3/4', '1/5', '2/5', '3/5', '4/5', '1/6', '5/6', '3/8', '5/8', '7/8', '7/10', '5/4', '3/2', '7/3', '4/4',
    '1/2:barra', '1/3:barra', '2/3:barra', '3/4:barra', '2/5:barra', '5/6:barra', '3/7:barra', '5/8:barra', '7/10:barra', '9/6:barra',
    '1/2:conjunto', '2/3:conjunto', '3/5:conjunto', '5/8:conjunto', '4/10:conjunto', '2/4:cuadricula', '4/9:cuadricula', '7/12:cuadricula', '25/100:cuadricula', '35/100:cuadricula', '50/100:cuadricula',
    '1/2:mal-partida', '1/3:mal-partida', '2/4:mal-partida'],
  names: (p) => { const { num, den } = leer(p); return `${num}/${den}`; },
  render(params) {
    const { num, den, forma } = leer(params);
    const color = COLOR[den % COLOR.length]; const borde = (lleno) => pinta(lleno ? color : VACIO, 6);
    const unidades = Math.max(1, Math.ceil(num / den));
    if (forma === 'circulo') {
      const cols = unidades > 4 ? 3 : unidades > 3 ? 2 : unidades; const filas = Math.ceil(unidades / cols); const s = []; const paso = 360 / den;
      for (let k = 0; k < unidades * den; k++) {
        const u = Math.floor(k / den); const i = k % den;
        s.push(sector(200 + (u % cols) * 380, 200 + Math.floor(u / cols) * 380, 178, i * paso, (i + 1) * paso, { ...pinta(k < num ? color : VACIO, 7) }));
      }
      return svg(400 + (cols - 1) * 380, 400 + (filas - 1) * 380, s);
    }
    if (forma === 'barra' || forma === 'mal-partida') {
      const W = 480; const s = [];
      // Trozos claramente desiguales: cada uno, medio más ancho que el anterior.
      if (forma === 'mal-partida' && den < 2) fallo('fraccion', params, 'para partir mal hacen falta 2 trozos o más');
      const pesos = Array.from({ length: den }, (_, i) => (forma === 'barra' ? 1 : [1, 2.4, 1.5, 3, 1.2, 2][i])); const suma = pesos.reduce((x, y) => x + y, 0);
      for (let u = 0; u < unidades; u++) {
        let x = 10;
        pesos.forEach((p, i) => { const w = (p / suma) * W; s.push(rect(x, 10 + u * 150, w, 120, borde(u * den + i < num))); x += w; });
      }
      return svg(W + 20, 140 + (unidades - 1) * 150, s);
    }
    let [f, c] = reparto(den);
    if (forma === 'conjunto') {
      if (f === 1 && c > 5) { c = Math.ceil(den / 2); f = 2; }
      return svg(c * 92 + 8, f * 92 + 8, Array.from({ length: den }, (_, i) => circ(50 + (i % c) * 92, 50 + Math.floor(i / c) * 92, 36, borde(i < num))));
    }
    const L = Math.min(100, 400 / Math.max(f, c)); const fino = L < 60 ? 3 : 6;
    return svg(c * L + 16, f * L + 16, [Array.from({ length: den }, (_, i) => rect(8 + (i % c) * L, 8 + Math.floor(i / c) * L, L, L, pinta(i < num ? color : VACIO, fino))), rect(8, 8, c * L, f * L, pinta('none', 6))]);
  },
};
