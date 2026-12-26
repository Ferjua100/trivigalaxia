#!/usr/bin/env node
// Revisa lo escrito de un mapa para el nivel experto y su gigante (docs/CRUCIGRAMAS.md §13), mientras se escribe. No escribe nada.
// Si el mapa es de los nuevos (§14), mira además que no repita ninguna palabra y monta aquí mismo sus veinte, aunque no estén en content/.
//
//   node tools/crosswords/revisar.mjs pirata              errores, cosas que mirar, lo que falta y el gigante pintado
//   node tools/crosswords/revisar.mjs pirata teatro       varios
//   node tools/crosswords/revisar.mjs --todo              todos los que tengan banco, una línea por mapa (y los errores)
//   node tools/crosswords/revisar.mjs pirata --bancos <carpeta>     otro sitio (los montados son siempre los de content/)
//
// Sale con 0 solo si está todo escrito y sin errores. ERROR hay que arreglarlo; MIRA es para leerlo y decidir: puede estar bien.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { CROSSWORD_MAP_IDS } from '../../shared/crosswords.js';
import { NEW_MAPS, checkBank, readBanks } from './bank.mjs';
import { buildNewMap } from './build.mjs';
import { checkRepeats } from './repetidas.mjs';
import { buildGiant, checkExpert, checkGiant, drawGiant, sizeOf } from './especiales.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const { values, positionals } = parseArgs({ allowPositionals: true, options: { todo: { type: 'boolean' }, bancos: { type: 'string' } } });
const dir = resolve(values.bancos ?? join(root, 'content/crosswords'));
const maps = values.todo ? CROSSWORD_MAP_IDS.filter((id) => !NEW_MAPS.includes(id) || existsSync(join(dir, `${id}.json`))) : positionals;
const strange = maps.filter((id) => !CROSSWORD_MAP_IDS.includes(id));
if (!maps.length || strange.length) { console.error(`${strange.length ? `No hay ningún mapa «${strange.join(', ')}». ` : ''}Di uno de estos, o --todo: ${CROSSWORD_MAP_IDS.join(', ')}`); process.exit(2); }

const puzzles = JSON.parse(readFileSync(join(root, 'content/crosswords.puzzles.json'), 'utf8')), giants = JSON.parse(readFileSync(join(root, 'content/crosswords.giants.json'), 'utf8'));
let bad = 0;
for (const id of maps) {
  const file = join(dir, `${id}.json`);
  let bank;
  try { if (!existsSync(file)) throw new Error('no existe'); bank = JSON.parse(readFileSync(file, 'utf8')); } catch (err) { console.log(`✗ ${id}: ${file} no se puede leer (${err.message})`); bad += 1; continue; }
  const base = checkBank(bank, id), isNew = NEW_MAPS.includes(id);
  let list = puzzles.maps[id];
  if (isNew) {
    // sin las medidas del banco bien no se puede montar: primero, eso
    try { list = base.errors.length ? null : buildNewMap(id, bank); } catch (err) { base.errors.push(err.message); list = null; }
    const { banks } = readBanks(join(root, 'content/crosswords')), repeats = checkRepeats({ ...banks, [id]: bank }, { puzzles, giants, only: [id] });
    base.errors.push(...repeats.errors.map((e) => e.replace(`${id}: `, ''))); base.warnings.push(...repeats.warnings.map((w) => w.replace(`${id}: `, '')));
  }
  if (!list) {
    bad += 1;
    console.log(`✗ ${id}: ${bank.words?.length ?? 0} palabras, ${bank.secrets?.length ?? 0} secretas · sin montar todavía · ${base.errors.length} errores`);
    base.errors.forEach((e) => console.log(`    ERROR ${e}`));
    if (!values.todo) base.warnings.forEach((w) => console.log(`    MIRA  ${w}`));
    continue;
  }
  const expert = checkExpert(id, bank, list), giant = checkGiant(id, bank, list);
  const errors = [...new Set([...base.errors, ...expert.errors, ...(giant?.errors ?? [])])], warnings = [...(isNew ? base.warnings : []), ...expert.warnings, ...(giant?.warnings ?? [])];
  const ready = !errors.length && !expert.missing.length && giant;
  if (!ready) bad += 1;
  console.log(`${ready ? '✓' : '✗'} ${id}: experto ${expert.written} de ${expert.needed} · gigante ${giant ? (giant.errors.length ? 'con errores' : 'bien') : 'sin escribir'} · ${errors.length} errores, ${warnings.length} que mirar`);
  errors.forEach((e) => console.log(`    ERROR ${e}`));
  if (values.todo) continue;
  warnings.forEach((w) => console.log(`    MIRA  ${w}`));
  if (expert.missing.length) console.log('  Falta la pista «n» de:');
  expert.missing.forEach(({ id: puzzle, words }) => console.log(`    ${puzzle}: ${words.join(', ')}`));
  if (giant && !giant.errors.length) { const p = buildGiant(id, bank.giant); console.log(`\n${drawGiant(p)}\n  ${JSON.stringify(sizeOf(p))}`); }
}
process.exitCode = bad ? 1 : 0;
