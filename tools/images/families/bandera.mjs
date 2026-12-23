// Banderas con su proporción real y un borde fino para que el blanco se vea sobre blanco.
// Salen de @johnmorrisdotca/hata (dibujos de Wikimedia Commons, dominio público casi todos; ver docs/CREDITOS.md).
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { C, rect } from './_comun.mjs';
import { CONTINENTES, paises } from './_paises.mjs';

const DIR = path.dirname(createRequire(import.meta.url).resolve('@johnmorrisdotca/hata/manifest.json'));
/** Fuera: han cambiado de bandera hace poco o conviven dos (af, sy), o la licencia del dibujo es dudosa (om). */
const FUERA = new Set(['af', 'sy', 'om']);
const OTRAS = {
  eu: ['Unión Europea', 'Organizaciones', ['europa']],
  'gb-eng': ['Inglaterra', 'Partes del Reino Unido', ['reino unido', 'europa']],
  'gb-sct': ['Escocia', 'Partes del Reino Unido', ['reino unido', 'europa']],
  'gb-wls': ['Gales', 'Partes del Reino Unido', ['reino unido', 'europa', 'dragón']],
  gl: ['Groenlandia', 'América', ['isla', 'hielo']],
  'es-cn': ['Canarias', 'Comunidades de España', []], 'es-cl': ['Castilla y León', 'Comunidades de España', []],
  'es-cm': ['Castilla-La Mancha', 'Comunidades de España', []], 'es-ct': ['Cataluña', 'Comunidades de España', []],
  'es-ex': ['Extremadura', 'Comunidades de España', []], 'es-ga': ['Galicia', 'Comunidades de España', []],
  'es-ib': ['Islas Baleares', 'Comunidades de España', []], 'es-md': ['Comunidad de Madrid', 'Comunidades de España', []],
  'es-mc': ['Región de Murcia', 'Comunidades de España', []], 'es-nc': ['Navarra', 'Comunidades de España', []],
  'es-pv': ['País Vasco', 'Comunidades de España', []], 'es-ri': ['La Rioja', 'Comunidades de España', []],
  'es-vc': ['Comunidad Valenciana', 'Comunidades de España', []],
};
/** código → { name, tags, grupo } */
const todas = new Map();
for (const { cod, nombre, continente } of paises.values()) if (!FUERA.has(cod)) todas.set(cod, { name: nombre, grupo: CONTINENTES[continente], tags: ['bandera', 'país', CONTINENTES[continente].toLowerCase()] });
for (const [cod, [name, grupo, tags]] of Object.entries(OTRAS)) todas.set(cod, { name, grupo, tags: ['bandera', ...(grupo.startsWith('Com') ? ['españa', 'comunidad autónoma'] : []), ...tags] });

// La ikurriña, que no viene en el paquete: 28×50, con las medidas oficiales.
const PROPIAS = {
  'es-pv': `<svg viewBox="0 0 50 28"><path fill="#D52B1E" d="M0 0h50v28H0z"/><path stroke="#009B48" stroke-width="4.3" d="m0 0 50 28M50 0 0 28"/><path stroke="#fff" stroke-width="4.3" d="M25 0v28M0 14h50"/></svg>`,
};

export const id = 'bandera';
export const help = '`bandera:<código>`: el código de dos letras del país (`bandera:it`, `bandera:jp`), con su proporción real. También `bandera:eu`, `bandera:gb-eng` (Inglaterra), `gb-sct`, `gb-wls`, `gl` y las comunidades de España que hay (`bandera:es-ga`…); de Andalucía, Aragón, Asturias, Cantabria, Ceuta y Melilla no hay. '
  + 'Casi iguales entre sí (no las pongas juntas): Chad y Rumanía; Indonesia y Mónaco (y Polonia, al revés); Países Bajos y Luxemburgo; Irlanda y Costa de Marfil; Eslovenia, Eslovaquia y Rusia; Australia y Nueva Zelanda; Senegal y Mali; Noruega e Islandia; Venezuela, Colombia y Ecuador.';
export const list = () => [...todas.keys()];
export const names = (p) => todas.get(p)?.name;
export const group = (p) => todas.get(p)?.grupo;
export const library = () => [...todas].map(([params, { name, tags }]) => ({ params, name: `Bandera de ${name}`, tags, cat: 'Banderas' }));

const W = 640;
export function render(p) {
  if (!todas.has(p)) throw new Error(`no hay bandera «${p}» (códigos en CATALOGO.md)`);
  const orig = PROPIAS[p] ?? readFileSync(path.join(DIR, p === 'eu' ? 'organisations/eu.js' : `svg/${p}.svg`), 'utf8');
  const [, attrs, dentro] = /<svg([^>]*)>([\s\S]*)<\/svg>/.exec(orig.replace(/<(title|desc|metadata|text)\b[^>]*>[\s\S]*?<\/\1>/g, ''));
  const [, , vw, vh] = /viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/.exec(attrs).slice(1).map(Number);
  const h = Math.round(W * vh / vw);
  const limpios = attrs.replace(/\s(xmlns(:\w+)?|width|height|data-[\w-]+|id|x|y|preserveAspectRatio)="[^"]*"/g, '');
  // Nepal no es un rectángulo: lleva su propio borde azul.
  const g = 5, borde = p === 'np' ? '' : rect(g / 2, g / 2, W - g, h - g, { fill: 'none', stroke: C.tinta, 'stroke-opacity': 0.45, 'stroke-width': g });
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${h}" width="${W}" height="${h}"><svg${limpios} width="${W}" height="${h}" preserveAspectRatio="none">${dentro}</svg>${borde}</svg>`,
    w: W, h, decimales: Math.max(2, 5 - Math.floor(Math.log10(Math.max(vw, vh)))),
  };
}
