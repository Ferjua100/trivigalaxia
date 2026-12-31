// TriviGalaxia — editar una pregunta del juego (docs/AVISOS.md §6): de la pregunta al borrador del editor de paquetes (paquetes/borrador.js) y, de lo escrito, solo
// lo que ha cambiado. Sin pantallas.
//
//   draftOf(question)                      la pregunta de un `Item` → borrador, con lo que no se toca (reloj, monedero) tal como es
//   changeOf(draft, base, editable)        → { q, o, … } para PUT …/questions/:id, o null si no ha cambiado nada
//   carryOver(mine, base, next, editable)  otro profe la ha cambiado mientras: la suya con lo mío encima

import { readMoney, readPurse } from '/shared/teacher-formats.js';
import { cleanText } from '../paquetes/comun.js';
import { toDraft, toPayload } from '../paquetes/borrador.js';

export function draftOf(question) {
  const draft = toDraft(question);
  // En un paquete, el monedero y la hora de salida que se ponen solos siguen al precio y a la hora. Aquí no se pueden cambiar.
  if (question.t === 'pay') Object.assign(draft, { propia: true, bolsa: readPurse(question.purse) ?? [] });
  if (question.t === 'clock') draft.from = question.from ?? '';
  return draft;
}

/** Lo escrito, con la forma de la pregunta. Vacío, en lo que se puede quitar: null. */
function valuesOf(draft) {
  const body = toPayload(draft);
  if (draft.t === 'pay' && draft.modo !== 'change') body.a = readMoney(body.a) ?? body.a;      // en céntimos, como se guarda; si no se entiende, tal cual, y el servidor lo dice
  if (draft.t === 'write' && !body.ok.length) body.ok = null;
  return body;
}
const print = (value) => JSON.stringify(value ?? null, (_, one) => (typeof one === 'string' ? cleanText(one) : one));

export function changeOf(draft, base, editable) {
  const now = valuesOf(draft), before = valuesOf(base);
  const changed = editable.filter((key) => print(now[key]) !== print(before[key]));
  return changed.length ? Object.fromEntries(changed.map((key) => [key, now[key] ?? null])) : null;
}

/** Qué hay en el borrador de cada campo. Lo que va junto (las opciones y cuál es la buena, las tarjetas y sus dibujos) se lleva junto. */
const PARTS = {
  multiple: { o: ['o', 'a'], a: ['o', 'a'] }, truefalse: { a: ['tf'] }, write: { a: ['w'], ok: ['ok'], unit: ['unit'] }, tap: { a: ['za'] }, clock: { a: ['ha'] }, pay: { a: ['precio'] },
  match: Object.fromEntries(['l', 'r', 'li', 'ri'].map((key) => [key, ['l', 'r', 'li', 'ri']])), order: { o: ['it', 'ii'], oi: ['it', 'ii'], ends: ['ends'] },
};
export function carryOver(mine, base, next, editable) {
  const out = structuredClone(next);
  for (const key of Object.keys(changeOf(mine, base, editable) ?? {})) for (const part of PARTS[mine.t]?.[key] ?? [key]) out[part] = structuredClone(mine[part]);
  return out;
}
