// Buscar preguntas para elegirlas a mano y escribir una propia (docs/DEBERES.md §4.1 y §14.3). Lleva la solución: solo sale en rutas de docente.
import { isNewFormat } from '../../../shared/formats.js';
import { errors } from '../../lib/errors.js';

const PAGE = 30, MAX_WORDS = 8;
/** Palabras que un docente escribe y no buscan nada: «restas llevando», «problemas de fracciones». */
const LOOSE = new Set(['de', 'del', 'la', 'el', 'las', 'los', 'y', 'e', 'con', 'en', 'a', 'llevando', 'llevadas', 'preguntas']);
/** Sin tildes ni mayúsculas, y «7x8», «7*8» o «7 × 8» son lo mismo. */
const fold = (text) => String(text ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/(\d)\s*[x*×·]\s*(?=\d)/g, '$1×').replace(/(\d)\s*([+\-−:÷=])\s*(?=\d)/g, '$1$2').replace(/−/g, '-').replace(/÷/g, ':').replace(/\s+/g, ' ').trim();
/** Una cifra se busca entera: «7» no es «17». */
const has = (text, word) => (/^\d+$/.test(word) ? new RegExp(`(?<!\\d)${word}(?!\\d)`).test(text) : text.includes(word));
const KINDS = {
  img: (q) => Boolean(q.image ?? q.img ?? q.optionImages ?? q.oi ?? q.photo), snd: (q) => Boolean(q.snd),
};
for (const t of ['write', 'match', 'order', 'tap', 'clock', 'pay']) KINDS[t] = (q) => q.t === t;

/** @param {object} ctx  @param {object} parts las demás piezas (services/assignments.js). Se usan al llamar, no al crear. */
export function createSearch(ctx, parts) {
  const texts = new WeakMap();
  /** Todo lo que se lee de una pregunta. Las del juego se preparan una vez. */
  function textOf(q) {
    if (!texts.has(q)) {
      const { a, ok, l, r, s } = q, more = [q.o, l, r, s, ok, isNewFormat(q.t) ? a : null].flat(3).filter((one) => typeof one === 'string' || typeof one === 'number');
      texts.set(q, fold([q.q, ...more, q.t === 'tap' ? ctx.services.maps.texts(q) : null].flat(2).filter(Boolean).join(' ')));
    }
    return texts.get(q);
  }

  const topics = new Map();
  /** De qué va: su asignatura, su planeta y su contenido. Así «fracciones», «tildes» o «matemáticas» encuentran las suyas aunque no lo digan. */
  function topicOf(q) {
    const { packs } = ctx.services, book = parts.recipe.concepts(q.packId), concept = book?.of.get(q.id) ?? '', key = `${q.packId}|${concept}`;
    if (!topics.has(key)) { const pack = packs.get(q.packId), one = book?.list.find(({ id }) => id === concept); topics.set(key, fold([pack?.subject, pack?.name, one?.label, one?.short].filter(Boolean).join(' '))); }
    return topics.get(key);
  }

  /**
   * De 30 en 30. Lo buscado puede estar en la pregunta o en el nombre de su tema. Primero, las que lo llevan en el enunciado; y, dentro, las del curso de la clase. Sin temas, busca en todos los encendidos y en los paquetes propios.
   * @param {{ q: string, packIds: string[], difficulty: number[], types: string[], fresh: boolean, groupId: number|null, after: number }} o fresh: que no haya salido en esa clase
   * @returns {{ questions: object[], total: number, next: number|null }}
   */
  function questions(user, { q = '', packIds = [], difficulty = [], types = [], fresh = false, groupId = null, after = 0 }) {
    const { packs, customPacks, control, homework } = ctx.services, { build } = parts;
    if (types.some((type) => !Object.hasOwn(KINDS, type))) throw errors.validation('Ese tipo de pregunta no existe.', { field: 'types' });
    const ids = packIds.length ? [...new Set(packIds)] : [...customPacks.list(user.id).map(({ packId }) => packId), ...packs.list().map(({ id }) => id).filter((id) => control.isPackOn(id))];
    // «Mis preguntas» aún no llega a 5 y no se puede jugar, pero sus preguntas sí se pueden elegir.
    if (packIds.length) for (const id of ids) if (customPacks.lookOf(id)?.authorId !== user.id) homework.tools.describePack(user.id, id);
    const levels = new Set(difficulty.length ? difficulty : [1, 2, 3, 4]), typed = fold(q), table = /^tablas? del? (\d{1,2})$/.exec(typed)?.[1], every = typed.split(' ').filter(Boolean), kept = every.filter((word) => !LOOSE.has(word)), words = table ? [table] : (kept.length ? kept : every).slice(0, MAX_WORDS), allowed = new Set(build.allowedNow()), sounds = control.isSoundsOn(), wantSound = types.includes('snd');
    const used = fresh && groupId !== null ? build.usedIn([groupId]).ids : null, notYet = groupId === null ? new Set() : build.notYetOf(user, [groupId]);
    const found = [];
    for (const id of ids) {
      for (const one of build.questionsOf(user, id)) {
        if (!levels.has(one.d) || !allowed.has(one.d) || (one.snd && (!sounds || !(wantSound || words.length))) || used?.has(one.id) || notYet.has(one.id)) continue;
        if (types.length && !types.some((type) => KINDS[type](one))) continue;
        if (table && !new RegExp(`(?<!\\d)${table}×\\d|\\d×${table}(?!\\d)`).test(fold(one.q))) continue;
        if (words.length && !table) { const text = `${textOf(one)} ${topicOf(one)}`; if (!words.every((word) => has(text, word))) continue; }
        found.push(one);
      }
    }
    // Primero, las que llevan lo buscado en el enunciado y no solo en las respuestas; a igualdad, las más cercanas a la dificultad de la clase.
    const usual = groupId === null ? null : build.usualOf(build.gradeOf(groupId)), far = (one) => (usual === null ? 0 : Math.abs(one.d - usual));
    const inTitle = new Map(found.map((one) => [one, words.length ? Number(words.every((word) => has(fold(one.q), word))) : 0]));
    found.sort((a, b) => inTitle.get(b) - inTitle.get(a) || far(a) - far(b));
    const page = found.slice(after, after + PAGE), names = new Map();
    for (const { packId } of page) if (!names.has(packId)) names.set(packId, build.subjectOf(packId));
    return { questions: page.map((one) => homework.tools.teacherQuestion(one, names)), total: found.length, next: after + PAGE < found.length ? after + PAGE : null };
  }

  /** Guarda en «Mis preguntas» una recién escrita, con las reglas del editor de paquetes. @returns {{ question: object }} */
  function ownQuestion(user, question) {
    const { customPacks, questions: all, homework } = ctx.services, { question: made, pack } = customPacks.addOwnQuestion(user.id, question);
    const real = all.getQuestion(`${pack.packId}:${made.id}`);
    return { question: homework.tools.teacherQuestion(real, new Map([[real.packId, pack.name]])) };
  }

  return { questions, ownQuestion };
}
