#!/usr/bin/env node
// Valida los paquetes de preguntas. Uso: node tools/validate-packs.mjs [id ...] [--strict]
// Sin ids valida todos los del manifiesto. Sale con código 1 si hay errores.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { DIFFICULTY_IDS } from '../shared/constants.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(readFileSync(join(root, 'content/packs.manifest.json'), 'utf8'));
const args = process.argv.slice(2);
const strict = args.includes('--strict');
const ids = args.filter((a) => !a.startsWith('--'));
const targets = ids.length ? ids : manifest.packs.map((p) => p.id);

// 100 preguntas por dificultad (1-4: Fácil, Media, Difícil y Experto) = 400 por planeta. Entre el 12 y el 28 %
// de cada dificultad son de verdadero/falso (de 100: entre 12 y 28), mezclando verdaderas y falsas.
export const LIMITS = { q: 150, o: 42, x: 180, perDifficulty: 100, minTrueFalseShare: 0.12, maxTrueFalseShare: 0.28 };
const DIFFICULTY_LIST = DIFFICULTY_IDS.join(', ').replace(/, (\d+)$/, ' o $1'); // «1, 2, 3 o 4»
const ID_DIGITS = `[${DIFFICULTY_IDS.join('')}]`;
const norm = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

export function validatePack(pack, id) {
  const errors = [], warnings = [];
  const E = (m) => errors.push(m), W = (m) => warnings.push(m);
  if (!pack || typeof pack !== 'object') return { errors: ['no es un objeto JSON'], warnings };
  if (pack.id !== id) E(`"id" debe ser "${id}" (es "${pack.id}")`);
  if (!Array.isArray(pack.questions)) return { errors: [...errors, 'falta el array "questions"'], warnings };
  const seenIds = new Set(), seenQ = new Map();
  const zeros = () => Object.fromEntries(DIFFICULTY_IDS.map((d) => [d, 0]));
  const count = zeros(), tf = zeros(), tfTrue = zeros();
  pack.questions.forEach((qu, i) => {
    const at = `[${i}] ${qu?.id ?? '(sin id)'}`;
    if (!qu || typeof qu !== 'object') return E(`${at}: no es un objeto`);
    const extra = Object.keys(qu).filter((k) => !['id', 'd', 't', 'q', 'o', 'a', 'x'].includes(k));
    if (extra.length) E(`${at}: claves desconocidas ${extra.join(',')}`);
    if (typeof qu.id !== 'string' || !new RegExp(`^${id}-${ID_DIGITS}-\\d{3}$`).test(qu.id)) E(`${at}: id debe ser "${id}-<d>-<NNN>"`);
    if (seenIds.has(qu.id)) E(`${at}: id repetido`);
    seenIds.add(qu.id);
    if (!DIFFICULTY_IDS.includes(qu.d)) return E(`${at}: "d" debe ser ${DIFFICULTY_LIST}`);
    if (typeof qu.id === 'string' && qu.id.split('-').at(-2) !== String(qu.d)) E(`${at}: el id no coincide con la dificultad d=${qu.d}`);
    count[qu.d]++;
    if (typeof qu.q !== 'string' || qu.q.trim().length < 8) E(`${at}: pregunta "q" vacía o muy corta`);
    else {
      if (qu.q.length > LIMITS.q) E(`${at}: "q" supera ${LIMITS.q} caracteres (${qu.q.length})`);
      if (qu.q !== qu.q.trim()) E(`${at}: "q" con espacios al inicio/final`);
      const k = norm(qu.q);
      if (seenQ.has(k)) E(`${at}: pregunta duplicada de ${seenQ.get(k)}`);
      seenQ.set(k, qu.id);
    }
    if (typeof qu.x !== 'string' || qu.x.trim().length < 10) E(`${at}: falta la explicación "x"`);
    else if (qu.x.length > LIMITS.x) E(`${at}: "x" supera ${LIMITS.x} caracteres (${qu.x.length})`);
    if (qu.t === 'multiple') {
      if (!Array.isArray(qu.o) || qu.o.length !== 4) return E(`${at}: "o" debe tener exactamente 4 opciones`);
      qu.o.forEach((o, j) => {
        if (typeof o !== 'string' || !o.trim()) E(`${at}: opción ${j} vacía`);
        else if (o.length > LIMITS.o) E(`${at}: opción ${j} supera ${LIMITS.o} caracteres (${o.length})`);
        else if (o !== o.trim()) E(`${at}: opción ${j} con espacios al inicio/final`);
      });
      if (new Set(qu.o.map((o) => norm(String(o)))).size !== 4) E(`${at}: hay opciones repetidas`);
      if (!Number.isInteger(qu.a) || qu.a < 0 || qu.a > 3) E(`${at}: "a" debe ser el índice 0-3 de la opción correcta`);
      if (qu.o.some((o) => /todas las anteriores|ninguna de las anteriores|a y b/i.test(String(o)))) E(`${at}: no uses "todas/ninguna de las anteriores" (las opciones se barajan)`);
    } else if (qu.t === 'truefalse') {
      tf[qu.d]++;
      if (typeof qu.a !== 'boolean') E(`${at}: en truefalse "a" debe ser true o false`);
      else if (qu.a) tfTrue[qu.d]++;
      if ('o' in qu) E(`${at}: truefalse no lleva "o"`);
    } else E(`${at}: "t" debe ser "multiple" o "truefalse"`);
  });
  for (const d of DIFFICULTY_IDS) {
    if (count[d] !== LIMITS.perDifficulty) E(`dificultad ${d}: hay ${count[d]} preguntas, deben ser ${LIMITS.perDifficulty}`);
    const share = count[d] ? tf[d] / count[d] : 0;
    if (share < LIMITS.minTrueFalseShare || share > LIMITS.maxTrueFalseShare) {
      E(`dificultad ${d}: ${tf[d]} de verdadero/falso de ${count[d]} (${Math.round(share * 100)} %; deben ser entre el ${LIMITS.minTrueFalseShare * 100} y el ${LIMITS.maxTrueFalseShare * 100} %)`);
    }
    else if (tfTrue[d] === 0 || tfTrue[d] === tf[d]) E(`dificultad ${d}: los verdadero/falso deben mezclar verdaderas y falsas`);
  }
  const multi = pack.questions.filter((q) => q?.t === 'multiple' && Number.isInteger(q.a));
  const pos = [0, 0, 0, 0]; multi.forEach((q) => pos[q.a]++);
  if (multi.length >= 40 && Math.max(...pos) > multi.length * 0.45) W(`la respuesta correcta está casi siempre en la misma posición (${pos.join('/')}); varíala`);
  return { errors, warnings };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  let bad = 0, total = 0;
  for (const id of targets) {
    const file = join(root, 'content/packs', `${id}.json`);
    if (!existsSync(file)) { console.log(`✗ ${id}: no existe content/packs/${id}.json`); bad++; continue; }
    let pack;
    try { pack = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { console.log(`✗ ${id}: JSON inválido — ${e.message}`); bad++; continue; }
    const { errors, warnings } = validatePack(pack, id);
    total += pack.questions?.length ?? 0;
    if (errors.length || (strict && warnings.length)) bad++;
    console.log(`${errors.length ? '✗' : '✓'} ${id}: ${pack.questions?.length ?? 0} preguntas, ${errors.length} errores, ${warnings.length} avisos`);
    errors.forEach((e) => console.log(`    ERROR ${e}`));
    warnings.forEach((w) => console.log(`    aviso ${w}`));
  }
  console.log(`\n${targets.length - bad}/${targets.length} paquetes correctos, ${total} preguntas`);
  process.exit(bad ? 1 : 0);
}
