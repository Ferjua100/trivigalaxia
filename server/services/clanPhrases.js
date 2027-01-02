// Las frases preparadas del chat del clan (docs/CLAN.md §8.1): cuáles puede elegir cada persona ahora y si la que manda vale. Están en content/clan/frases.json.
//
// Un id publicado no se cambia ni se borra: los mensajes guardan el id, no el texto. Para retirar una, `"old": true`: deja de ofrecerse y se sigue leyendo.
// Los huecos son siempre listas cerradas. Nunca el nombre de alguien, ni letras o cifras sueltas: con eso se deletrea o se pasa un teléfono.
import { readFileSync } from 'node:fs';
import { CROSSWORD_MAPS } from '../../shared/crosswords.js';
import { phraseText, slotOfText } from '../../shared/clan-frases.js';
import { errors } from '../lib/errors.js';

const { topics: TOPICS, slots: SLOTS } = JSON.parse(readFileSync(new URL('../../content/clan/frases.json', import.meta.url), 'utf8'));
const MAPS = CROSSWORD_MAPS.map(({ id, name }) => ({ id, text: `«${name}»` }));
const ALL = new Map(TOPICS.flatMap((topic) => topic.phrases.map((one) => [one.id, { ...one, topic: topic.id, teacher: topic.teacher === true }])));
const view = ({ id, text, game = null, small = false, art = null }) => ({ id, text, slot: slotOfText(text), small, art, game });
const option = ({ id, text }) => ({ id, text });
/** Con esto se lee cualquiera, sin mirar quién. */
const EVERYTHING = { topics: TOPICS, slots: { ...SLOTS, mapa: MAPS } };
/** El juego de una frase y los interruptores del Panel de los que depende. */
const NEEDS = { cards: ['classics', 'cards'], chess: ['classics', 'chess'], crosswords: ['crosswords', 'crosswords-online'], board: ['board'], private: ['private'], tournament: ['tournament'] };

/** @param {{ services: any }} ctx */
export default function createClanPhrasesService(ctx) {
  const on = (game) => (NEEDS[game] ?? [game]).every((mode) => ctx.services.control.isModeOn(mode));
  const canPick = (phrase, teacher) => !phrase.old && phrase.teacher === teacher && (!phrase.game || on(phrase.game)) && (slotOfText(phrase.text) !== 'mapa' || on('crosswords'));
  const optionsOf = (slot, userId) => (slot === 'mapa' ? MAPS.filter(({ id }) => ctx.services.crosswords?.openMaps(userId).includes(id)) : SLOTS[slot].filter(({ mode }) => !mode || on(mode)));

  /** Lo que puede elegir, con sus huecos. Un profe, las suyas. */
  function forUser({ id, isTeacher }, often = []) {
    const teacher = Boolean(isTeacher), can = (phrase) => canPick({ ...phrase, teacher: ALL.get(phrase.id).teacher }, teacher);
    const topics = TOPICS.map((topic) => ({ id: topic.id, name: topic.name, phrases: topic.phrases.filter(can).map(view) })).filter((topic) => topic.phrases.length);
    const offered = new Set(topics.flatMap((topic) => topic.phrases.map((one) => one.id))), slots = {}, rest = {};
    for (const slot of Object.keys(EVERYTHING.slots)) {
      const mine = optionsOf(slot, id), other = EVERYTHING.slots[slot].filter((one) => !mine.some((m) => m.id === one.id));
      slots[slot] = mine.map(option);
      if (other.length) rest[slot] = other.map(option);
    }
    return { topics, slots, often: often.filter((one) => offered.has(one)), more: { phrases: [...ALL.values()].filter((one) => !offered.has(one.id) && !one.teacher).map(view), slots: rest } };
  }

  /** La frase que manda, comprobada: { id, v }. */
  function parse({ id, isTeacher }, body) {
    const phrase = typeof body?.id === 'string' ? ALL.get(body.id) : null;
    if (!phrase || !canPick(phrase, Boolean(isTeacher))) throw errors.validation('Esa frase ahora no se puede mandar. Elige otra.', { field: 'body' });
    const slot = slotOfText(phrase.text), value = body.v ?? null;
    if (slot ? !optionsOf(slot, id).some((one) => one.id === value) : value !== null) throw errors.validation('Falta elegir una opción de la frase.', { field: 'body' });
    return { id: phrase.id, v: value };
  }

  return {
    forUser, parse, on,
    /** La frase entera, para el profe. */
    text: (body) => phraseText(EVERYTHING, body),
    /** ¿Es un saludo? Van juntos en la pantalla, y no cuentan para el freno de la clase. */
    isGreeting: (id) => ALL.get(id)?.topic === 'saludos',
    /** El juego que propone («¿Alguien para un ajedrez?»), o null. */
    gameOf: (id) => ALL.get(id)?.game ?? null,
  };
}
