// Clásicos · DIBUJA Y ADIVINA, las listas de palabras del profe (docs/DIBUJA.md §10). Van en su cuenta (user_kv 'draw:lists'), sin tabla nueva: { next, list: [{ id, name, words, at }] }.
//
//   list(teacherId)                          las suyas, de la última que tocó a la primera
//   save(teacherId, { id, name, text })      la guarda (sin `id`, una nueva) → { list, dropped: [{ word, why }] }
//   remove(teacherId, id)
//   wordsOf(teacherId, id)                   las palabras de una, o null si no la tiene (o la ha borrado)
import { LIST, readList } from '../../../shared/clasicos/dibuja/lista.js';
import { errors } from '../../lib/errors.js';
import { findProfanity } from '../../lib/profanity.js';

const KEY = 'draw:lists';

export function createLists(ctx) {
  const read = (id) => ctx.services.users.getData(id, KEY) ?? { next: 1, list: [] }, write = (id, all) => ctx.services.users.setData(id, KEY, all);
  return {
    list: (teacherId) => read(teacherId).list,
    save(teacherId, { id = null, name, text }) {
      const { words, dropped } = readList(text), title = String(name ?? '').normalize('NFC').replace(/\s+/g, ' ').trim(), good = words.filter((w) => findProfanity(w) === null);
      for (const word of words) if (!good.includes(word)) dropped.push({ word, why: 'rude' });
      if (!title) throw errors.validation('Ponle un nombre.', { field: 'name' });
      if ([...title].length > LIST.name) throw errors.validation(`El nombre es muy largo: caben ${LIST.name} letras.`, { field: 'name' });
      if (findProfanity(title) !== null) throw errors.validation('Ese nombre no vale.', { field: 'name' });
      if (good.length < LIST.min) throw errors.validation(`Hacen falta ${LIST.min} palabras y valen ${good.length}.`, { field: 'text', dropped });
      return ctx.tx(() => {
        const mine = read(teacherId), old = id === null ? null : mine.list.find((x) => x.id === id);
        if (id !== null && !old) throw errors.notFound('Esa lista ya no está.');
        if (!old && mine.list.length >= LIST.kept) throw errors.conflict(`Caben ${LIST.kept} listas. Borra alguna.`);
        const list = { id: old?.id ?? mine.next, name: title, words: good, at: ctx.now() };
        write(teacherId, { next: mine.next + (old ? 0 : 1), list: [list, ...mine.list.filter((x) => x !== old)] });
        return { list, dropped };
      });
    },
    remove(teacherId, id) {
      ctx.tx(() => { const mine = read(teacherId); write(teacherId, { ...mine, list: mine.list.filter((x) => x.id !== id) }); });
    },
    wordsOf: (teacherId, id) => read(teacherId).list.find((x) => x.id === id)?.words ?? null,
  };
}
