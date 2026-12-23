// La sombra de un dibujo a color: «¿De quién es esta sombra?». Sale de la versión plana, que tiene el borde limpio.
import { C } from './_comun.mjs';
import * as dibujo from './dibujo.mjs';

const [r, g, b] = [1, 3, 5].map((i) => parseInt(C.tinta.slice(i, i + 2), 16) / 255);

export const id = 'sombra';
export const help = '`sombra:<dibujo>`: la sombra oscura de cualquier `dibujo:`, para adivinar qué es (`sombra:elefante`). Mírala antes de usarla: los que son una cara redonda no se reconocen.';
export const list = () => ['elefante', 'jirafa', 'gato', 'canguro', 'pinguino', 'bicicleta', 'tijeras', 'llave'];
export const names = (p) => `${dibujo.names(p)} (sombra)`;
export function render(p) {
  const { svg, w, h } = dibujo.render(p, { plano: true });
  return { svg: svg.replace(/^(<svg[^>]*>)([\s\S]*)<\/svg>$/, `$1<filter id="s" color-interpolation-filters="sRGB"><feColorMatrix values="0 0 0 0 ${r.toFixed(3)} 0 0 0 0 ${g.toFixed(3)} 0 0 0 0 ${b.toFixed(3)} 0 0 0 1 0"/></filter><g filter="url(#s)">$2</g></svg>`), w, h };
}
