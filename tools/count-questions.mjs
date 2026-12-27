#!/usr/bin/env node
// Cuántas preguntas hay de cada clase y en cada planeta, contadas en content/. La tabla de docs/SPEC.md §3 es la única del proyecto con los
// números por planeta: la escribe este guion, y los demás documentos remiten a ella (lo comprueba tests/unit/recuentos.test.js).
//
//   node tools/count-questions.mjs            la enseña
//   node tools/count-questions.mjs --write    la pone al día en docs/SPEC.md (entre las marcas «recuento»)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SPEC = join(ROOT, 'docs', 'SPEC.md');
const KINDS = [['packs', 'Texto'], ['image-questions', 'Con dibujo'], ['format-questions', 'Unir, ordenar y escribir'], ['map-questions', 'Tocar el mapa'],
  ['hands-questions', 'Reloj y monedas'], ['sound-questions', 'Con sonido']];
const START = '<!-- recuento: lo escribe tools/count-questions.mjs --write -->', END = '<!-- /recuento -->';
/** 27764 → «27.764» */
export const dots = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '.');
const read = (...path) => JSON.parse(readFileSync(join(ROOT, 'content', ...path), 'utf8'));

export function countQuestions() {
  const packs = read('packs.manifest.json').packs.map(({ id, name }) => {
    const kinds = {}, levels = [0, 0, 0, 0];
    for (const [folder] of KINDS) {
      const questions = existsSync(join(ROOT, 'content', folder, `${id}.json`)) ? read(folder, `${id}.json`).questions : [];
      kinds[folder] = questions.length;
      for (const q of questions) levels[q.d - 1] += 1;
    }
    return { id, name, kinds, levels, total: levels.reduce((a, b) => a + b, 0) };
  });
  const kinds = Object.fromEntries(KINDS.map(([folder]) => [folder, packs.reduce((sum, p) => sum + p.kinds[folder], 0)]));
  return { packs, kinds, levels: [0, 1, 2, 3].map((d) => packs.reduce((sum, p) => sum + p.levels[d], 0)), total: packs.reduce((sum, p) => sum + p.total, 0) };
}

export function countTable({ packs, kinds, levels, total } = countQuestions()) {
  const row = (cells) => `| ${cells.join(' | ')} |`;
  const cells = (p) => [...KINDS.map(([folder]) => (p.kinds[folder] ? dots(p.kinds[folder]) : '')), ...p.levels.map(dots)];
  return [START, row(['Planeta', 'Preguntas', ...KINDS.map(([, label]) => label), 'Fácil', 'Media', 'Difícil', 'Experto']), row(['---', ...Array(KINDS.length + 5).fill('---:')]),
    ...packs.map((p) => row([`${p.name} (\`${p.id}\`)`, dots(p.total), ...cells(p)])),
    row([`**${packs.length} planetas**`, `**${dots(total)}**`, ...cells({ kinds, levels })]), END].join('\n');
}

/** La tabla que hay ahora escrita en docs/SPEC.md. */
export const writtenTable = (text = readFileSync(SPEC, 'utf8')) => text.slice(text.indexOf(START), text.indexOf(END) + END.length);

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const table = countTable();
  if (process.argv.includes('--write')) {
    const text = readFileSync(SPEC, 'utf8');
    if (!text.includes(START) || !text.includes(END)) throw new Error('faltan las marcas del recuento en docs/SPEC.md');
    writeFileSync(SPEC, text.replace(writtenTable(text), () => table));
  }
  console.log(table);
}
