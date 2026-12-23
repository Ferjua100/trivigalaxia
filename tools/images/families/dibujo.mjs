// Dibujos a color: los elegidos de Fluent Emoji (MIT), en datos/dibujos.txt, más los propios (_propios.mjs).
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { slug } from './_comun.mjs';
import { propios } from './_propios.mjs';
import { LETRAS } from './_letras.mjs';

const require = createRequire(import.meta.url);
const { icons } = require('@iconify-json/fluent-emoji/icons.json');
const { icons: planos } = require('@iconify-json/fluent-emoji-flat/icons.json');

// Fluent los dibuja con un dólar: aquí llevan el euro. (La versión plana solo se usa para sombras, donde no se ve.)
const euro = (x, y, alto, color, sombra, brillo) => {
  const k = alto / 71, capa = (fill, dx, op = 1) => `<path fill="${fill}" opacity="${op}" d="${LETRAS['€'][1]}" transform="translate(${(x - 28.7 * k + dx).toFixed(3)} ${(y + 34.5 * k + dx).toFixed(3)}) scale(${k.toFixed(4)})"/>`;
  return capa(brillo, alto * 0.03, 0.6) + capa(sombra, -alto * 0.025) + capa(color, 0);
};
/** Quita los grupos que contienen alguno de esos trazados (los del dólar) y pone encima el símbolo nuevo. */
const cambiar = (body, trazados, nuevo) => trazados.reduce((b, t) => {
  const i = b.indexOf(t), a = b.lastIndexOf('<g filter', i), z = b.indexOf('</g>', i);
  if (i < 0 || a < 0) throw new Error('ha cambiado un dibujo de Fluent Emoji: revisa RETOQUES en dibujo.mjs');
  return b.slice(0, a) + b.slice(z + 4);
}, body).replace('<defs>', `${nuevo}<defs>`);
const RETOQUES = {
  bank: (b) => cambiar(b, ['M17.28 8.956', 'M17.44 8.875', 'M16.922 6.86', 'M16.163 5.376', 'M16.131 9.592'], euro(15.98, 8, 5.2, '#734B9B', '#5B3283', '#E6DDF0')),
  'money-bag': (b) => cambiar(b, ['M16.8 14.258', 'M17 14.156'], euro(16.1, 20.6, 11, '#8C5543', '#6B3A33', '#FFD98A')),
};

/** slug → { name, tags, cat, svg() } */
const todos = new Map();
const poner = (name, tags, cat, dibujar) => {
  const s = slug(name);
  if (todos.has(s)) throw new Error(`dibujo:${s} está repetido`);
  todos.set(s, { name, tags, cat, dibujar });
};
const cuerpo = (icono, plano) => (plano ? planos[icono].body : RETOQUES[icono]?.(icons[icono].body) ?? icons[icono].body);
let cat = '';
for (const linea of readFileSync(new URL('../datos/dibujos.txt', import.meta.url), 'utf8').split('\n')) {
  if (linea.startsWith('## ')) cat = linea.slice(3).trim();
  if (!linea.includes('|') || linea.startsWith('#')) continue;
  const [icono, name, tags] = linea.split('|').map((x) => x.trim());
  if (!icons[icono]) throw new Error(`datos/dibujos.txt: no existe el icono «${icono}»`);
  poner(name, tags.split(',').map((x) => x.trim()), cat, (plano) => ({ svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="320" height="320">${cuerpo(icono, plano)}</svg>`, w: 320, h: 320 }));
}
for (const p of propios) poner(p.name, p.tags, p.cat, p.dibujar);

export const id = 'dibujo';
export const help = '`dibujo:<nombre>`: un dibujo a color, con el nombre sin tildes y con guiones (`dibujo:gato`, `dibujo:barra-de-pan`). Vale cualquiera de esta lista y ninguno más.';
export const list = () => [...todos.keys()];
export const names = (p) => todos.get(p)?.name;
export const group = (p) => todos.get(p)?.cat;
export const library = () => [...todos].map(([params, { name, tags, cat: c }]) => ({ params, name, tags, cat: c }));
/** `plano`: la versión sin degradados (para sombras). */
export function render(p, { plano = false } = {}) {
  const d = todos.get(p);
  if (!d) {
    const parecidos = [...todos.keys()].filter((s) => s.includes(p) || p.includes(s)).slice(0, 8);
    throw new Error(`no hay ningún dibujo «${p}»${parecidos.length ? `; ¿quizá ${parecidos.join(', ')}?` : ' (mira CATALOGO.md)'}`);
  }
  return d.dibujar(plano);
}
