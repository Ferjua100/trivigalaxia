// Parches pequeños sobre un juego copiado de su propio repositorio (Multiplica Birds, Multiplication Royale). Cada .diff lleva el texto de antes: se puede quitar y queda el original, byte a byte.
//
//   const { PARCHES, poner, quitar } = parches(carpeta)      carpeta: donde están los <archivo>.diff
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

export function parches(CARPETA) {
  const PARCHES = Object.freeze(!existsSync(CARPETA) ? [] : readdirSync(CARPETA, { recursive: true }).filter((f) => f.endsWith('.diff')).map((f) => relative('.', f).replaceAll('\\', '/').slice(0, -5)).sort());

  /** Los trozos de un .diff: { de, a, desde, hasta }, las líneas de antes y de ahora con las de alrededor, y dónde empiezan en cada uno (desde 0). */
  function trozos(f) {
    const lista = [];
    for (const l of readFileSync(join(CARPETA, `${f}.diff`), 'utf8').split('\n')) {
      const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(l);
      if (m) lista.push({ de: [], a: [], desde: m[1] - (m[2] === '0' ? 0 : 1), hasta: m[3] - (m[4] === '0' ? 0 : 1) });
      else if (lista.length && ' -+'.includes(l[0]) && l !== '') { const t = lista.at(-1); if (l[0] !== '+') t.de.push(l.slice(1)); if (l[0] !== '-') t.a.push(l.slice(1)); }
    }
    return lista;
  }
  function cambia(f, texto, [antes, despues, sitio], que) {
    const lineas = texto.split('\n'), sale = [];
    let por = 0;
    for (const t of trozos(f)) {
      const en = t[sitio], hay = lineas.slice(en, en + t[antes].length);
      if (en < por || hay.join('\n') !== t[antes].join('\n')) throw new Error(`${f}: para ${que}, la línea ${en + 1} no es la que tenía que ser: ${hay[0]?.slice(0, 80)}`);
      sale.push(...lineas.slice(por, en), ...t[despues]); por = en + t[antes].length;
    }
    return [...sale, ...lineas.slice(por)].join('\n');
  }
  const poner = (f, texto) => (PARCHES.includes(f) ? cambia(f, texto, ['de', 'a', 'desde'], 'poner el parche') : texto);
  const quitar = (f, texto) => (PARCHES.includes(f) ? cambia(f, texto, ['a', 'de', 'hasta'], 'quitar el parche') : texto);
  return { PARCHES, poner, quitar };
}
