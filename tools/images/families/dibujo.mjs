// Dibujos a color: los elegidos de Fluent Emoji (MIT), en datos/dibujos.txt, más los propios (_propios.mjs).
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { slug } from './_comun.mjs';
import { propios } from './_propios.mjs';

const require = createRequire(import.meta.url);
const { icons } = require('@iconify-json/fluent-emoji/icons.json');
const { icons: planos } = require('@iconify-json/fluent-emoji-flat/icons.json');

/** slug → { name, tags, cat, svg() } */
const todos = new Map();
const poner = (name, tags, cat, dibujar) => {
  const s = slug(name);
  if (todos.has(s)) throw new Error(`dibujo:${s} está repetido`);
  todos.set(s, { name, tags, cat, dibujar });
};
let cat = '';
for (const linea of readFileSync(new URL('../datos/dibujos.txt', import.meta.url), 'utf8').split('\n')) {
  if (linea.startsWith('## ')) cat = linea.slice(3).trim();
  if (!linea.includes('|') || linea.startsWith('#')) continue;
  const [icono, name, tags] = linea.split('|').map((x) => x.trim());
  const { body } = icons[icono] ?? {};
  if (!body) throw new Error(`datos/dibujos.txt: no existe el icono «${icono}»`);
  poner(name, tags.split(',').map((x) => x.trim()), cat, (plano) => ({ svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="320" height="320">${plano ? planos[icono].body : body}</svg>`, w: 320, h: 320 }));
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
