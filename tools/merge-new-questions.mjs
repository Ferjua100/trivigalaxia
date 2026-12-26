#!/usr/bin/env node
// Añade preguntas nuevas (sin id) a los planetas oficiales, continuando la numeración de cada dificultad.
//
// Uso: node tools/merge-new-questions.mjs <carpeta> [planeta ...] [--dry-run]
//   <carpeta>/<planeta>/d1.json … d4.json: arrays de preguntas { d, t, q, o?, a, x } SIN id.
//   Sin planetas, fusiona todos los del manifiesto que tengan carpeta.
//
// Garantías (lo que ya está publicado no se toca):
//   - Las preguntas existentes se conservan tal cual, con su id y en su orden: las partidas guardadas, el repaso
//     y las estadísticas que apuntan a ellas siguen funcionando.
//   - Las nuevas reciben ids <planeta>-<d>-<NNN> a partir del siguiente número libre de su dificultad
//     (p. ej. de 031 a 100 en d1-d3 y de 001 a 100 en d4; pasado el 100, desde el 601) y se colocan detrás de las de su misma dificultad,
//     de modo que el archivo queda ordenado por dificultad.
//   - Se escribe una pregunta por línea; las líneas que ya existían no se tocan (el cambio son solo líneas nuevas)
//     y las nuevas imitan el estilo de su archivo. Se valida el resultado con
//     validatePack ANTES de escribir: si un planeta no queda válido no se escribe y el proceso sale con código 1.
//   - Es idempotente: una pregunta cuyo enunciado ya existe en el planeta (normalizado) se avisa y no se añade.
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { DIFFICULTY_IDS } from '../shared/constants.js';
import { EXTRA_TEXT, LIMITS, validatePack } from './validate-packs.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const KEYS = ['id', 'd', 't', 'q', 'o', 'a', 'x'];
const norm = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const pad = (n) => String(n).padStart(3, '0');

/** Una pregunta en una línea, con las claves siempre en el mismo orden: { "id": "…", "d": 1, "o": ["…", "…"], … } */
export function formatQuestion(q, { tight = false } = {}) {
  const value = (v) => (Array.isArray(v) ? `[${v.map((x) => JSON.stringify(x)).join(', ')}]` : JSON.stringify(v));
  const body = KEYS.filter((k) => k in q).map((k) => `${JSON.stringify(k)}: ${value(q[k])}`).join(', ');
  return tight ? `{${body} }` : `{ ${body} }`;
}

/**
 * Texto del paquete fusionado. Las líneas de las preguntas que ya existían se conservan TAL CUAL (byte a byte,
 * salvo la coma final), para que el cambio sea solo de líneas añadidas; las nuevas imitan el estilo del archivo
 * («{ "id"» o «{"id"») y, si el archivo separaba las dificultades con una línea en blanco, también se separan así.
 * @param {string} originalText  contenido actual del archivo
 * @param {{ id: string, questions: object[] }} merged  resultado de mergePack (en orden por dificultad)
 */
export function renderPack(originalText, merged) {
  const lines = originalText.replace(/\r\n/g, '\n').split('\n');
  const rawById = new Map();
  let blankSeparators = false;
  const footer = lines.findLastIndex((line) => line.trim() === '] }');
  for (const line of lines.slice(1, footer)) {
    const trimmed = line.trim();
    if (!trimmed) { blankSeparators = true; continue; }
    if (!trimmed.startsWith('{')) continue;
    const text = line.replace(/,\s*$/, '');
    const q = JSON.parse(text);
    rawById.set(q.id, text);
  }
  const tight = [...rawById.values()].some((t) => /^\s*\{"/.test(t));
  const parts = [];
  let prevD = null;
  for (const q of merged.questions) {
    const line = rawById.get(q.id) ?? `  ${formatQuestion(q, { tight })}`;
    if (prevD !== null) parts.push(q.d !== prevD && blankSeparators ? ',\n\n' : ',\n');
    parts.push(line);
    prevD = q.d;
  }
  return `${lines[0]}\n${parts.join('')}\n] }\n`;
}

/**
 * Fusiona en memoria. Devuelve { pack, added: {d: n}, skipped: [texto] }.
 * @param {{ id: string, questions: object[] }} pack  paquete actual
 * @param {Record<number, object[]>} incoming          nuevas por dificultad
 */
export function mergePack(pack, incoming) {
  const seen = new Set(pack.questions.map((q) => norm(q.q)));
  const byD = new Map(DIFFICULTY_IDS.map((d) => [d, pack.questions.filter((q) => q.d === d)]));
  const unknown = pack.questions.filter((q) => !DIFFICULTY_IDS.includes(q.d));
  if (unknown.length) throw new Error(`${pack.id}: hay preguntas con dificultad desconocida (${unknown[0].id})`);
  const added = {}, skipped = [];
  for (const d of DIFFICULTY_IDS) {
    const list = incoming[d] ?? [];
    const current = byD.get(d);
    let next = current.reduce((max, q) => Math.max(max, Number(String(q.id).split('-').at(-1)) || 0), 0) + 1;
    if (next > LIMITS.perDifficulty && next < EXTRA_TEXT.firstNumber) next = EXTRA_TEXT.firstNumber; // del 101 al 600 son de las que llevan imagen, sonido…
    added[d] = 0;
    for (const raw of list) {
      if (raw.d !== d) throw new Error(`${pack.id}: una pregunta de d${d}.json dice d=${raw.d}: «${String(raw.q).slice(0, 60)}»`);
      if ('id' in raw) throw new Error(`${pack.id}: las preguntas nuevas no llevan id («${String(raw.q).slice(0, 60)}»)`);
      const key = norm(raw.q);
      if (seen.has(key)) { skipped.push(`d${d}: ${raw.q}`); continue; }
      seen.add(key);
      if (next > 999) throw new Error(`${pack.id}: se acabaron los números de la dificultad ${d}`);
      current.push({ id: `${pack.id}-${d}-${pad(next++)}`, ...raw });
      added[d]++;
    }
  }
  return { pack: { id: pack.id, questions: DIFFICULTY_IDS.flatMap((d) => byD.get(d)) }, added, skipped };
}

function main() {
  const args = process.argv.slice(2);
  const dry = args.includes('--dry-run');
  const [dir, ...only] = args.filter((a) => !a.startsWith('--'));
  if (!dir) { console.log('Uso: node tools/merge-new-questions.mjs <carpeta> [planeta ...] [--dry-run]'); process.exit(2); }
  const manifest = JSON.parse(readFileSync(join(root, 'content/packs.manifest.json'), 'utf8'));
  const targets = only.length ? only : manifest.packs.map((p) => p.id).filter((id) => existsSync(join(dir, id)));
  let bad = 0, total = 0;
  for (const id of targets) {
    const file = join(root, 'content/packs', `${id}.json`);
    const original = readFileSync(file, 'utf8');
    const pack = JSON.parse(original);
    const incoming = {};
    for (const d of DIFFICULTY_IDS) {
      const src = join(dir, id, `d${d}.json`);
      if (existsSync(src)) incoming[d] = JSON.parse(readFileSync(src, 'utf8'));
    }
    const { pack: merged, added, skipped } = mergePack(pack, incoming);
    // Los ids antiguos no cambian: misma pregunta, mismo id.
    const before = new Map(pack.questions.map((q) => [q.id, JSON.stringify(q)]));
    const after = new Map(merged.questions.map((q) => [q.id, JSON.stringify(q)]));
    for (const [qid, json] of before) if (after.get(qid) !== json) throw new Error(`${id}: la pregunta ${qid} habría cambiado`);
    const { errors, warnings } = validatePack(merged, id);
    const sum = Object.values(added).reduce((a, b) => a + b, 0);
    total += sum;
    const counts = DIFFICULTY_IDS.map((d) => `d${d} +${added[d]}`).join(', ');
    console.log(`${errors.length ? '✗' : '✓'} ${id}: ${pack.questions.length} → ${merged.questions.length} (${counts})${skipped.length ? `, ${skipped.length} ya estaban` : ''}`);
    skipped.forEach((s) => console.log(`    ya estaba: ${s}`));
    errors.forEach((e) => console.log(`    ERROR ${e}`));
    warnings.forEach((w) => console.log(`    aviso ${w}`));
    if (errors.length) { bad++; continue; }
    if (!dry && sum > 0) {
      writeFileSync(`${file}.tmp`, renderPack(original, merged));
      JSON.parse(readFileSync(`${file}.tmp`, 'utf8')); // lo escrito se puede leer
      renameSync(`${file}.tmp`, file);
    }
  }
  console.log(`\n${dry ? '(prueba, sin escribir) ' : ''}${targets.length - bad}/${targets.length} planetas fusionados, ${total} preguntas nuevas`);
  process.exit(bad ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
