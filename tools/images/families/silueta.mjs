// Siluetas de un solo color: las elegidas de Game-icons.net (CC BY 3.0), en datos/siluetas.txt, más las propias.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { C, slug } from './_comun.mjs';
import { siluetasPropias } from './_propios.mjs';

const { icons } = createRequire(import.meta.url)('@iconify-json/game-icons/icons.json');
// El surtidor del cachalote original parece una palmera: se cambia por uno sencillo.
const RETOQUES = { 'sperm-whale': (b) => b.replace(/d="M388\.81[^"]*?m-22\.887 73\.38/, 'd="M149.04 216.52').replace('</path>', '') + '<path fill="none" stroke="currentColor" stroke-width="15" stroke-linecap="round" d="M424 202C424 160 430 132 462 122M418 202C414 150 400 124 366 120M421 196V104"/>' };
const todas = new Map();
let cat = '';
const poner = (name, tags, grupo, cuerpo) => {
  const s = slug(name);
  if (todas.has(s)) throw new Error(`silueta:${s} está repetida`);
  todas.set(s, { name, tags, grupo, cuerpo });
};
for (const linea of readFileSync(new URL('../datos/siluetas.txt', import.meta.url), 'utf8').split('\n')) {
  if (linea.startsWith('## ')) cat = linea.slice(3).trim();
  if (!linea.includes('|') || linea.startsWith('#')) continue;
  const [icono, name, tags] = linea.split('|').map((x) => x.trim());
  if (!icons[icono]) throw new Error(`datos/siluetas.txt: no existe el icono «${icono}»`);
  poner(name, tags.split(',').map((x) => x.trim()), cat, RETOQUES[icono]?.(icons[icono].body) ?? icons[icono].body);
}
for (const s of siluetasPropias) poner(s.name, s.tags, s.grupo, s.cuerpo);

export const id = 'silueta';
export const help = '`silueta:<nombre>`: dibujo de un solo color oscuro. Bueno para dinosaurios, monumentos, instrumentos y órganos. Para la sombra de un dibujo a color usa `sombra:<dibujo>`.';
export const list = () => [...todas.keys()];
export const names = (p) => todas.get(p)?.name;
export const group = (p) => todas.get(p)?.grupo;
export const library = () => [...todas].map(([params, { name, tags, grupo }]) => ({ params, name: `${name} (silueta)`, tags: [...tags, 'silueta', grupo.toLowerCase()], cat: 'Siluetas' }));
export function render(p) {
  const s = todas.get(p);
  if (!s) throw new Error(`no hay ninguna silueta «${p}» (mira CATALOGO.md)`);
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="320" height="320">${s.cuerpo.replaceAll('currentColor', C.tinta)}</svg>`, w: 320, h: 320 };
}
