// Cadena alimentaria y pirámide de los alimentos, montadas con los dibujos a color.
import { C, diagrama, fallo, linea, pinta, poli, rect, svg, texto } from './_trazo.mjs';
import * as dibujo from './dibujo.mjs';

/** Un dibujo metido en un hueco de lado `t` centrado en (x, y). Cada copia lleva sus propios ids. */
let copia = 0;
function mete(nombre, x, y, t, plano = false) {
  const d = dibujo.render(nombre, { plano }); const id = `c${copia++}`;
  const dentro = d.svg.replace(/^<svg([^>]*)>/, (_, a) => `<svg x="${x - t / 2}" y="${y - t / 2}" width="${t}" height="${t}" viewBox="${/viewBox="([^"]+)"/.exec(a)[1]}">`);
  return dentro.replace(/\bid="([^"]+)"/g, `id="${id}$1"`).replace(/url\(#([^)]+)\)/g, `url(#${id}$1)`).replace(/href="#([^"]+)"/g, `href="#${id}$1"`);
}

const cadena = {
  id: 'cadena',
  help: '`cadena:<dibujo>,<dibujo>,…`: de 2 a 5 dibujos de `dibujo:` unidos por flechas, cada uno alimento del siguiente (`cadena:lechuga,conejo,zorro`). Un `_` es un hueco con interrogación (`cadena:brote,oruga,_,zorro`).',
  list: () => ['lechuga,conejo,zorro', 'brote,oruga,pajaro,gato', 'brote,grillo,rana,serpiente,aguila', 'gamba,pez,foca,oso-polar', 'gamba,_,tiburon', 'brote,_,buho', 'mazorca-de-maiz,raton,buho'],
  names: () => 'Cadena alimentaria',
  render(params) {
    copia = 0; const k = String(params).split(','); if (k.length < 2 || k.length > 5 || k.filter((x) => x === '_').length > 1) fallo('cadena', params, 'de 2 a 5 dibujos, con un hueco como mucho');
    const T = 190; return svg(k.length * T - 40, 170, k.map((x, i) => { const cx = 75 + i * T; return [rect(cx - 70, 15, 140, 140, x === '_' ? { ...pinta('#FFE4EE', 6, C.senal), strokeDasharray: '13 14' } : pinta('#F4F8EC', 4, '#B9D89A'), 26), x === '_' ? texto('?', cx, 85, 96, { color: C.senal }) : mete(x, cx, 85, 112), i ? [linea(cx - 114, 85, cx - 94, 85, 12, C.tinta), poli([[cx - 96, 68], [cx - 76, 85], [cx - 96, 102]], pinta(C.tinta, 4))] : '']; }));
  },
};

// Qué va en cada escalón: [dibujo, x, y, tamaño].
const COMIDA = [
  ['caramelo', 240, 104, 44],
  ['filete', 172, 184, 46], ['pez', 218, 184, 44], ['huevo', 262, 186, 40], ['queso', 306, 184, 42],
  ['zanahoria', 128, 268, 50], ['manzana-roja', 184, 268, 48], ['brocoli', 240, 268, 50], ['platano', 296, 268, 48], ['tomate', 350, 268, 46],
  ['barra-de-pan', 88, 352, 54], ['cuenco-de-arroz', 150, 352, 52], ['patata', 210, 352, 48], ['espaguetis', 270, 350, 54], ['mazorca-de-maiz', 332, 352, 50], ['pan-de-molde', 392, 352, 48],
];
const piramide = diagrama({
  id: 'piramide-alimentos', nombre: 'Pirámide de los alimentos', w: 480, h: 410,
  partes: { dulces: ['dulces y bollería', 266, 100, 75, 114], 'carne-lacteos': ['lácteos, carne, pescado, huevos y legumbres', 326, 186, 75, 108], 'frutas-verduras': ['frutas y verduras', 374, 271, 75, 92], cereales: ['cereales, pan, pasta, arroz y patatas', 422, 354, 75, 86] },
  dibuja: () => {
    copia = 0; const x = (y, s) => 240 + s * (y - 10) * 0.6; const y = [10, 140, 224, 308, 396]; const col = ['#FFC4D8', '#FFDCA8', '#C8EFB8', '#FFEFA8'];
    return [col.map((c, i) => poli([[x(y[i], -1), y[i]], [x(y[i], 1), y[i]], [x(y[i + 1], 1), y[i + 1]], [x(y[i + 1], -1), y[i + 1]]], pinta(c, 7))), COMIDA.map(([d, a, b, t]) => mete(d, a, b, t, true))];
  },
});
export const familias = [cadena, piramide];
