// Crucigramas con tus palabras y crucigramas en la pizarra (docs/DEBERES.md §4.4 y §13.7). Las reglas de cada fila están en shared/ownWords.js y el
// montaje, en lib/ownWords.js. Aquí: comprobar lo que llega, elegir la palabra secreta, los que guarda cada docente y lo que se ve en la pizarra.
//
//   clean(task, { loose, avoid })   la parada de la receta, comprobada. Con `auto`, la palabra secreta queda ELEGIDA y escrita: lo que se ve es lo que se manda
//   build(task)                     el tablero (lo guarda la parada en content.boards.easy) y los avisos
//   preview / list / save / remove  la pantalla y «Tus crucigramas» (user_kv: van con la cuenta, como sus borradores)
//   ofAssignment / ofSaved          para la pizarra: el tablero CON sus soluciones, solo a su docente. No se guarda nada de lo que pase allí
import { CROSSWORD_MAP_IDS, clueLevel } from '../../../shared/crosswords.js';
import { OWN_WORDS, isBlank, rowProblems, shownWord, wordsProblem } from '../../../shared/ownWords.js';
import { readBanks } from '../../../tools/crosswords/bank.mjs';
import { parseJson } from '../../db/index.js';
import { errors } from '../../lib/errors.js';
import { messageWords, openMessage } from '../../lib/messagePuzzle.js';
import { LONG_SECRETS, badOnes, buildOwn, proposeSecret } from '../../lib/ownWords.js';
import { v } from '../../lib/validate.js';
import { cleanText, findBadWord } from '../custom/validate.js';
import { reasonError } from '../groups/common.js';

const KEY = 'assignments:words', SEED_MAX = 2 ** 31 - 1;
const RAW = { word: 60, clue: 400 };                 // lo que se admite a medio escribir; lo que vale de verdad lo dice shared/ownWords.js

/** @param {object} ctx  @param {object} parts las demás piezas (services/assignments.js). Se usan al llamar, no al crear. */
export function createWords(ctx, parts) {
  const { db } = ctx;
  const stopOf = db.prepare("SELECT k.id, k.content, g.id AS groupId, g.grade FROM assignment_tasks k JOIN assignments a ON a.id = k.assignment_id JOIN class_groups g ON g.id = a.group_id WHERE a.id = ? AND k.kind = 'crossword' ORDER BY k.pos LIMIT 1");
  const boardMap = () => ctx.services.crosswordContent?.maps ?? CROSSWORD_MAP_IDS;

  let pool = null;
  /** De dónde se propone la palabra secreta: las secretas de los bancos (de 4 a 9 letras) y las largas de aquí. Se leen una vez y solo quedan las palabras. */
  function secrets() {
    if (!pool) {
      const { banks } = readBanks(`${ctx.config.CONTENT_DIR}/crosswords`);
      pool = [...new Set([...Object.values(banks).flatMap((bank) => (bank.secrets ?? []).map(({ w }) => w)), ...LONG_SECRETS])].filter((word) => findBadWord(word) === null);
    }
    return pool;
  }

  const rowsOf = (value, { loose }) => v.array(value ?? [], 'palabras', { field: 'words', max: loose ? 30 : OWN_WORDS.max + 8, of: (one) => {
    const row = v.object(one, 'palabra', { field: 'words' }), text = (raw, name, max) => cleanText(v.string(raw, name, { field: 'words', max, default: '' }) ?? '');
    return { word: shownWord(text(row.word, 'palabra', RAW.word)), clue: text(row.clue, 'pista', RAW.clue) };
  } });
  const wordError = (problem, rows) => errors.validation(problem.text, { reason: 'words', field: 'words', row: problem.row ?? null, rows: rowProblems(rows).map((one) => one?.text ?? null) });

  /** Cuál sale: la que propone el juego, la suya o ninguna. La propuesta de antes se queda mientras valga. */
  function secretFor({ words, secret, auto, map, seed }, avoid) {
    if (!auto) return secret;
    const said = ` ${avoid.flatMap(messageWords).join(' ')} `, free = (text) => !said.includes(` ${messageWords(text).join(' ')} `);
    if (secret && free(secret) && buildOwn({ words, secret, map, seed }).ok) return secret;
    return proposeSecret(words, { pool: secrets(), seed, avoid }) ?? '';
  }

  /**
   * @param {object} task como llega @param {{ loose?: boolean, avoid?: string[] }} [how] loose: un borrador, que puede estar a medias · avoid: título y nota
   * @returns {{ kind: 'crossword', words: Array<{ word: string, clue: string }>, secret: string, auto: boolean, map: string, clues: 'auto', seed: number }}
   */
  function clean(task, { loose = false, avoid = [] } = {}) {
    const maps = boardMap(), words = rowsOf(task.words, { loose }), auto = v.boolean(task.auto, 'la propone el juego', { field: 'auto', default: false });
    const map = loose ? v.string(task.map, 'mapa', { field: 'map', max: 40, default: maps[0] }) : v.oneOf(task.map, 'mapa', maps, { field: 'map', default: maps[0] });
    const out = {
      kind: 'crossword', words, secret: cleanText(v.string(task.secret, 'palabra secreta', { field: 'secret', max: 80, default: '' }) ?? '').toLocaleUpperCase('es'), auto, map, clues: 'auto',
      seed: v.int(task.seed, 'semilla', { field: 'seed', min: 0, max: SEED_MAX, default: 1 }),
    };
    if (loose) return out;
    out.words = words.filter((row) => !isBlank(row));
    const problem = wordsProblem(words);
    if (problem) throw wordError(problem, words);
    return { ...out, secret: secretFor(out, avoid.filter(Boolean)) };
  }

  /** @returns {{ board: object, warnings: object[] }} */
  function build(task) {
    const got = buildOwn(task);
    if (!got.ok) throw reasonError('secret_not_possible', got.text, { letter: got.letter, letters: got.letters, missing: got.missing });
    const bad = badOnes(task);
    return { board: got.board, warnings: bad.length ? [{ code: 'secret', text: `«${bad[0]}» puede sonar mal. Míralo antes de mandarlo.` }] : [] };
  }

  // ───────── lo que se ve en la pantalla y en la pizarra ─────────

  const imageOf = (ref) => { const { image } = ctx.services.images.fields({ img: ref, alt: 'Dibujo de la pista' }); return image?.src ? image : null; };
  /** El tablero para la pizarra, CON las soluciones: solo sale en rutas de docente y de lo suyo. */
  function classView(puzzle, clues) {
    const easy = clues === 'easy';
    return {
      map: puzzle.map, cols: puzzle.cols, col: puzzle.col, secret: puzzle.secret?.w ?? '', ...(puzzle.sheets ? { sheets: puzzle.sheets } : {}),
      rows: puzzle.rows.map((row) => ({ start: row.start, at: row.at, key: row.key, word: row.w, clue: easy ? row.e : row.h, other: row.e === row.h ? null : easy ? row.h : row.e, image: row.img && imageOf(row.img), fact: row.x })),
    };
  }
  const open = (task) => { const { board, warnings } = build(task); return { puzzle: openMessage(null, board, { id: 'h-0' }), warnings }; };

  /** Comprobar y montar sin mandar nada: lo que enseña «Así queda». @returns {{ task: object, board: object, warnings: object[] }} */
  function preview(user, body) {
    const task = clean(body), { puzzle, warnings } = open(task);
    return { task, board: classView(puzzle, 'easy'), warnings };
  }

  // ───────── «Tus crucigramas» ─────────

  const read = (userId) => { const kept = ctx.services.users.getData(userId, KEY); return Array.isArray(kept?.list) ? kept : { next: 1, list: [] }; };
  const write = (userId, kept) => ctx.services.users.setData(userId, KEY, kept);
  const sameWords = (a, b) => JSON.stringify(a.map(({ word }) => word).sort()) === JSON.stringify(b.map(({ word }) => word).sort());
  const shown = ({ id, words, secret, auto, map, seed, at }) => ({ id, words, secret, auto, map, seed, at });
  const find = (user, id) => { const one = read(user.id).list.find((kept) => kept.id === id); if (!one) throw errors.notFound('Ese crucigrama ya no está entre los tuyos.'); return one; };

  const list = (user) => ({ list: read(user.id).list.map(shown), max: OWN_WORDS.kept });
  /**
   * Guarda uno que ya sale. Se guarda solo: al dar a «Listo» y al llevarlo a la pizarra. Si es el mismo (`id`, o las mismas palabras), se cambia el que
   * había. Caben los últimos; el más antiguo se cae, y los que se han mandado siguen en sus deberes.
   */
  const save = (user, body) => ctx.tx(() => {
    const task = clean(body), id = v.id(body.id, 'crucigrama', { field: 'id', default: null }), kept = read(user.id);
    build(task);
    const before = kept.list.find((one) => one.id === id) ?? kept.list.find((one) => sameWords(one.words, task.words));
    const { words, secret, auto, map, seed } = task, one = { id: before?.id ?? kept.next, words, secret, auto, map, seed, at: ctx.now() };
    write(user.id, { next: Math.max(kept.next, one.id + 1), list: [one, ...kept.list.filter(({ id: other }) => other !== one.id)].slice(0, OWN_WORDS.kept) });
    return { crossword: shown(one) };
  });
  const remove = (user, id) => ctx.tx(() => { find(user, id); const kept = read(user.id); write(user.id, { ...kept, list: kept.list.filter((one) => one.id !== id) }); });

  // ───────── en la pizarra (§13.7): no guarda nada ─────────

  /** El de unos deberes suyos (ya se ha comprobado que lo son). Sirve también para el de un mapa y el de palabra secreta. */
  function ofAssignment(id) {
    const row = stopOf.get(id), content = parseJson(row?.content, {}), clues = !row ? null : content.clues === 'easy' || content.clues === 'hard' ? content.clues : clueLevel(row.grade);
    const puzzle = row && parts.play.puzzleOf({ id: row.id, content }, clues);
    if (!puzzle) throw errors.notFound('Estos deberes no llevan crucigrama.');
    return { groupId: row.groupId, board: classView(puzzle, clues) };
  }
  const ofSaved = (user, id) => ({ groupId: null, board: classView(open(clean(find(user, id))).puzzle, 'easy') });

  return { clean, build, preview, list, save, remove, ofAssignment, ofSaved };
}
