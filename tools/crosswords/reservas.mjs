#!/usr/bin/env node
// Reparto de palabras entre quienes escriben mapas nuevos a la vez (docs/CRUCIGRAMAS.md §14): nadie puede coger una que ya sale en otro crucigrama.
//
//   node tools/crosswords/reservas.mjs libre TRONO ALMENA                    ¿se pueden usar? No apunta nada
//   node tools/crosswords/reservas.mjs reservar castillo TRONO ALMENA        las coge para ese mapa; dice cuáles no se puede y con cuál chocan
//   node tools/crosswords/reservas.mjs reservar castillo --secretas CORONA   lo mismo, para palabras secretas (tampoco pueden salir en línea ni en un diario de ahora)
//   node tools/crosswords/reservas.mjs reservar castillo CASO --aun-asi "no es de la familia de CASA"        falso parecido: se apunta con su motivo
//   node tools/crosswords/reservas.mjs reservar castillo REY --repetir "sin él no hay castillo; pista nueva"      repetida de verdad: como mucho 3 por mapa
//   node tools/crosswords/reservas.mjs soltar castillo ALMENA                la deja libre
//   node tools/crosswords/reservas.mjs banco castillo [--limpiar]            reserva todo lo del banco; con --limpiar suelta lo que ya no está en él
//   node tools/crosswords/reservas.mjs ver [castillo]                        lo que lleva cada mapa, o la lista de uno
//   node tools/crosswords/reservas.mjs buscar --con Ñ [--letras 3-6] [--tope 80]      palabras libres que salen en los textos del juego
//
// Se apunta en CRUCI_RESERVAS o, si no se dice, en ../plan/reservas.json, al lado de la copia. Las excepciones van además a excepciones.json, que sí es del
// proyecto. Todo con candado: se puede usar desde varios sitios a la vez. Sale con 1 si alguna palabra se ha quedado sin apuntar.
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { boardText } from '../../shared/crosswords.js';
import { dayDiff } from '../../server/lib/dates.js';
import { BUILD } from './build.mjs';
import { NEW_MAPS, readBanks } from './bank.mjs';
import { EXCEPTIONS_FILE, REPEATS_MAX, Taken, phraseWords, publishedWords, readExceptions, seenElsewhere, wordsOfBank } from './repetidas.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const KINDS = ['fila', 'secreta', 'gigante'];
const wait = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const save = (file, data) => { const next = `${file}.${process.pid}`; writeFileSync(next, `${JSON.stringify(data, null, 1)}\n`); renameSync(next, file); };

/** Hace `work` sin que nadie más pueda escribir. Un candado de más de 20 segundos es de alguien que se paró a medias. */
function locked(file, work) {
  const lock = `${file}.candado`;
  for (let tries = 0; ; tries += 1) {
    try { mkdirSync(lock); break; } catch (err) {
      if (err.code !== 'EEXIST') throw err;
      let age = 0;
      try { age = Date.now() - statSync(lock).mtimeMs; } catch { continue; }
      if (age > 20_000) { try { rmdirSync(lock); } catch { /* otro lo ha quitado */ } continue; }
      if (tries > 1200) throw new Error(`no se puede escribir: ${lock} sigue puesto`);
      wait(25 + Math.random() * 50);
    }
  }
  try { return work(); } finally { rmdirSync(lock); }
}

/** @param {{ file: string, contentDir?: string, exceptionsFile?: string }} o file: reservas.json */
export function openReservations({ file, contentDir = join(root, 'content'), exceptionsFile = fileURLToPath(EXCEPTIONS_FILE) }) {
  const read = (name) => JSON.parse(readFileSync(join(contentDir, name), 'utf8'));
  const puzzles = read('crosswords.puzzles.json'), giants = read('crosswords.giants.json');
  const published = publishedWords(puzzles, giants), phrases = phraseWords(giants);
  const banks = () => readBanks(join(contentDir, 'crosswords')).banks;
  const data = () => (existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : { mapas: {} });
  const forbidden = () => seenElsewhere(puzzles, dayDiff(BUILD.dailyStart, BUILD.dailyAgain));

  /** Todo lo cogido ahora mismo: lo publicado, los bancos nuevos que haya y lo reservado. */
  function taken(state, all = banks()) {
    const index = new Taken();
    published.forEach((entry) => index.add(entry));
    const has = new Set();
    for (const map of NEW_MAPS) {
      for (const key of Object.keys(state.mapas[map] ?? {})) { has.add(`${map}|${key}`); index.add({ key, map, where: `reservada para ${map}` }); }
      if (all[map]) for (const entry of wordsOfBank(map, all[map])) if (!has.has(`${map}|${entry.key}`)) index.add(entry);
    }
    return index;
  }
  /** Lo que hay que saber de una palabra: { bad: choques que no la dejan, look: parecidas, notes } */
  function about(word, map, index, { secret = false, all = {} } = {}) {
    const key = boardText(word), list = index.clashes(key).filter((clash) => !(clash.map === map && clash.key === key)), notes = [];
    const bad = list.filter(({ kind }) => kind !== 'parecida');
    if (secret && forbidden().has(key)) bad.push({ key, map: '', where: 'un diario de ahora o la reserva en línea: no puede ser secreta (como fila, sí)', kind: 'igual', fixed: true });
    const bank = Object.entries(all).find(([id, one]) => !NEW_MAPS.includes(id) && wordsOfBank(id, { ...one, giant: undefined }).some((entry) => entry.key === key));
    if (bank && !bad.length) notes.push(`está en el banco de ${bank[0]} sin salir en su mapa: pista nueva`);
    if (phrases.has(key)) notes.push(`sale en la frase del gigante de ${phrases.get(key)}: mejor otra`);
    return { key, bad, look: list.filter((clash, i) => clash.kind === 'parecida' && clash.map !== map && list.findIndex((other) => other.key === clash.key) === i).slice(0, 3), notes };
  }

  return {
    data,
    free: (words) => { const all = banks(), index = taken(data(), all); return words.map((word) => ({ word, ...about(word, null, index, { all }) })); },
    /**
     * @param {string} map @param {string[]} words
     * @param {{ kind?: 'fila'|'secreta'|'gigante', similar?: string, repeat?: string }} [o] similar: motivo de un falso parecido · repeat: el de una repetida de verdad
     * @returns {Array<{ word: string, key: string, ok: boolean, already?: boolean, bad: object[], look: object[], notes: string[] }>}
     */
    reserve(map, words, { kind = 'fila', similar, repeat } = {}) {
      return locked(file, () => {
        const state = data(), all = banks(), index = taken(state, all), exceptions = readExceptions(exceptionsFile), mine = (state.mapas[map] ??= {});
        let touched = false;
        const out = words.map((word) => {
          const one = about(word, map, index, { secret: kind === 'secreta', all }), { key } = one, old = exceptions[map]?.[key];
          if (!/^[A-ZÑ]{3,12}$/.test(key)) return { word, ...one, ok: false, notes: ['de 3 a 12 letras, sin espacios ni signos'] };
          one.bad = one.bad.filter((clash) => clash.fixed || !old?.con.includes(clash.key));
          const hard = one.bad.some((clash) => clash.fixed || (clash.kind === 'igual' && !repeat));
          const why = repeat ?? similar;
          if (one.bad.length && (hard || !why)) return { word, ...one, ok: false };
          if (one.bad.length) {
            const list = (exceptions[map] ??= {}), tipo = repeat ? 'repetida' : 'parecida';
            if (repeat && Object.entries(list).filter(([w, x]) => w !== key && x.tipo === 'repetida').length >= REPEATS_MAX) return { word, ...one, ok: false, notes: [`${map} ya tiene sus ${REPEATS_MAX} repetidas`] };
            list[key] = { con: [...new Set([...(old?.con ?? []), ...one.bad.map((clash) => clash.key)])], tipo, motivo: why.trim() };
            touched = true;
          }
          const already = Object.hasOwn(mine, key);
          mine[key] = kind;
          index.add({ key, map, where: `reservada para ${map}` });
          return { word, ...one, bad: [], ok: true, already };
        });
        save(file, state);
        if (touched) save(exceptionsFile, exceptions);
        return out;
      });
    },
    release(map, words) {
      return locked(file, () => {
        const state = data(), mine = state.mapas[map] ?? {}, gone = words.map(boardText).filter((key) => Object.hasOwn(mine, key)), exceptions = readExceptions(exceptionsFile);
        for (const key of gone) delete mine[key];
        save(file, state);
        if (gone.some((key) => exceptions[map]?.[key])) { for (const key of gone) delete exceptions[map]?.[key]; save(exceptionsFile, exceptions); }
        return gone;
      });
    },
    bank: (map) => banks()[map] ?? null,
  };
}

/** Palabras de los textos del juego (y las de los bancos que no salen en ningún mapa), de más a menos usadas. */
function wordsInGame() {
  const count = new Map();
  const walk = (x) => { if (typeof x === 'string') { for (const t of x.split(/[^\p{L}]+/u)) if (t.length > 2 && t === t.toLowerCase()) { const w = t.toUpperCase(); count.set(w, (count.get(w) ?? 0) + 1); } } else if (x && typeof x === 'object') Object.values(x).forEach(walk); };
  for (const bank of Object.values(readBanks(join(root, 'content/crosswords')).banks)) for (const q of [...bank.words, ...bank.secrets]) count.set(q.w, 1000);
  for (const dir of ['crosswords', 'packs', 'format-questions', 'image-questions', 'sound-questions', 'hands-questions']) for (const f of readdirSync(join(root, 'content', dir))) if (f.endsWith('.json')) { try { walk(JSON.parse(readFileSync(join(root, 'content', dir, f), 'utf8'))); } catch { /* a medio escribir */ } }
  return [...count].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([w]) => w);
}

const tell = ({ word, bad, look, notes }) => [...bad.map((c) => `${c.kind === 'igual' ? 'ya está' : `variante de «${c.key}»`}: ${c.where}`), ...notes, ...(look.length ? [`se parece a ${look.map((c) => `«${c.key}» (${c.map})`).join(', ')}: si es de su familia, no la uses`] : [])].join(' · ') || (word ? 'libre' : '');

function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { en: { type: 'string' }, 'aun-asi': { type: 'string' }, repetir: { type: 'string' }, secretas: { type: 'boolean' }, gigante: { type: 'boolean' }, limpiar: { type: 'boolean' }, con: { type: 'string' }, letras: { type: 'string' }, tope: { type: 'string' } } });
  const [order, ...rest] = positionals, file = resolve(values.en ?? process.env.CRUCI_RESERVAS ?? join(root, '../plan/reservas.json'));
  const help = () => { console.error(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 16).map((line) => line.slice(3)).join('\n')); return 2; };
  if (!order) return help();
  if (!existsSync(dirname(file))) { console.error(`No existe ${dirname(file)}: di dónde se apunta con CRUCI_RESERVAS=<archivo>.`); return 2; }
  const book = openReservations({ file });
  const words = rest.slice(order === 'libre' ? 0 : 1).flatMap((w) => w.split(/[\s,]+/)).filter(Boolean), map = rest[0];
  if (['reservar', 'soltar', 'banco'].includes(order) && !NEW_MAPS.includes(map)) { console.error(`Di el mapa: ${NEW_MAPS.join(', ')}`); return 2; }
  const report = (list) => {
    const yes = list.filter((one) => one.ok), no = list.filter((one) => !one.ok);
    if (yes.length) console.log(`Reservadas para ${map}: ${yes.map((one) => one.word).join(' ')}`);
    yes.filter((one) => one.notes.length || one.look.length).forEach((one) => console.log(`  mira ${one.word}: ${tell(one)}`));
    no.forEach((one) => console.log(`  NO   ${one.word}: ${tell(one)}`));
    if (no.length) console.log('  Un falso parecido (CASA y CASO) se apunta con --aun-asi "motivo". Si es la misma palabra, busca otra.');
    return no.length ? 1 : 0;
  };
  if (order === 'libre') { const list = book.free(words); list.forEach((one) => console.log(`${one.bad.length ? 'NO   ' : 'libre'} ${one.word}${one.bad.length || one.notes.length || one.look.length ? `: ${tell(one)}` : ''}`)); return list.some((one) => one.bad.length) ? 1 : 0; }
  if (order === 'reservar') return report(book.reserve(map, words, { kind: values.secretas ? 'secreta' : values.gigante ? 'gigante' : 'fila', similar: values['aun-asi'], repeat: values.repetir }));
  if (order === 'soltar') { console.log(`Sueltas: ${book.release(map, words).join(' ') || 'ninguna estaba reservada'}`); return 0; }
  if (order === 'banco') {
    const bank = book.bank(map);
    if (!bank) { console.error(`content/crosswords/${map}.json no existe o no se puede leer.`); return 1; }
    const code = Math.max(...[[bank.words, 'fila'], [bank.secrets, 'secreta'], [bank.giant?.words ?? [], 'gigante']].map(([list, kind]) => (list.length ? report(book.reserve(map, list.map((q) => q.w), { kind })) : 0)));
    const inBank = new Set(wordsOfBank(map, bank).map(({ key }) => key)), extra = Object.keys(book.data().mapas[map] ?? {}).filter((key) => !inBank.has(key));
    if (extra.length) console.log(values.limpiar ? `Sueltas por no estar en el banco: ${book.release(map, extra).join(' ')}` : `Reservadas que no están en el banco (--limpiar las suelta): ${extra.join(' ')}`);
    return code;
  }
  if (order === 'ver') {
    const { mapas } = book.data();
    for (const id of map ? [map] : NEW_MAPS) {
      const list = Object.entries(mapas[id] ?? {}), of = (kind) => list.filter(([, k]) => k === kind).map(([w]) => w);
      console.log(`${id}: ${KINDS.map((kind) => `${of(kind).length} de ${kind}`).join(' · ')}`);
      if (map) KINDS.forEach((kind) => { if (of(kind).length) console.log(`  ${kind}: ${of(kind).sort().join(' ')}`); });
    }
    return 0;
  }
  if (order === 'buscar') {
    const [from, to = from] = (values.letras ?? '3-10').split('-').map(Number), letters = [...boardText(values.con ?? '')], top = Number(values.tope ?? 80), out = [], mine = new Taken();
    const fits = wordsInGame().filter((word) => { const key = boardText(word); return key.length >= from && key.length <= to && letters.every((c) => key.includes(c)); });
    for (const { word, key, bad } of book.free(fits)) {
      if (bad.length || mine.clashes(key).some((c) => c.kind !== 'parecida')) continue;
      mine.add({ key, map: '', where: '' }); out.push(word);
      if (out.length >= top) break;
    }
    console.log(`Libres en los textos del juego (con verbos conjugados y otras que no sirven: escoge):\n${out.join(' ')}`);
    return 0;
  }
  return help();
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = main();
