// Las frases del chat del clan (docs/CLAN.md §8.1), para el servidor y la pantalla: el mensaje lleva { id, v } y aquí se pone el texto, igual en las dos puntas.
//
// `phrases` es lo que da GET /api/clan/:id/chat:
//   { topics: [{ id, name, phrases: [{ id, text, slot, small, art, game }] }], slots: { juego: [{ id, text }], … }, often: [id], more: { phrases: [{ id, text, slot }], slots: { mapa: [{ id, text }] } } }
// `more`: lo que esta persona no puede elegir ahora, pero puede leer: un mapa que no tiene abierto, o una frase de un juego apagado o retirada.

const SLOT = /\{(\w+)\}/;

/** El hueco de una frase («¿Jugamos {cuando}?» → 'cuando'), o null. */
export const slotOfText = (text) => SLOT.exec(text)?.[1] ?? null;

/** La frase con ese id, se pueda elegir o no; null si no se conoce. */
export function findPhrase(phrases, id) {
  for (const topic of phrases.topics) { const found = topic.phrases.find((one) => one.id === id); if (found) return found; }
  return phrases.more?.phrases.find((one) => one.id === id) ?? null;
}

/** Lo que se lee. '' si esta versión no conoce la frase: entonces no se pinta. @param {{ id: string, v?: string|null }} body */
export function phraseText(phrases, body) {
  const phrase = findPhrase(phrases, body.id);
  if (!phrase) return '';
  const slot = slotOfText(phrase.text);
  if (!slot) return phrase.text;
  const value = [...(phrases.slots[slot] ?? []), ...(phrases.more?.slots[slot] ?? [])].find((one) => one.id === body.v);
  return value ? phrase.text.replace(SLOT, () => value.text) : '';
}
