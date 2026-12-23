// Los países de datos/paises.txt: código → { cod, num, nombre, continente }.
import { readFileSync } from 'node:fs';

export const paises = new Map();
let continente = '';
for (const linea of readFileSync(new URL('../datos/paises.txt', import.meta.url), 'utf8').split('\n')) {
  if (linea.startsWith('## ')) continente = linea.slice(3).trim();
  if (!linea.includes('|') || linea.startsWith('#')) continue;
  const [cod, num, nombre] = linea.split('|').map((x) => x.trim());
  paises.set(cod, { cod, num, nombre, continente });
}
export const CONTINENTES = { europa: 'Europa', asia: 'Asia', africa: 'África', america: 'América', oceania: 'Oceanía' };
