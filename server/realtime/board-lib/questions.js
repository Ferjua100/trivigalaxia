// «El Gran Viaje» en línea · LAS PREGUNTAS DEL TABLERO: las del turno, la final y las de la ballena (docs/TABLERO-ONLINE.md §3.3).
// Las de los minijuegos son de minis/material.js.
//
//   levelOf(member)                   la dificultad con la que juega: la suya, si el profe la tiene encendida
//   levels()                          las que se pueden elegir
//   usablePacks(userId)               los planetas que puede elegir quien crea la sala: suyos (un profe, todos), encendidos y con preguntas bastantes
//   assertPacks(userId, ids, { kept }) lanza `locked` o `packs_short` (dice cuáles) si alguno no vale. `kept`: los que ya estaban en la sala (valen aunque quien manda ahora no los tenga)
//   forTurn(room, packId)             una por NIVEL del mismo planeta: quien tiene el de quien juega contesta exactamente la suya → Map id de jugador → { q, key, question }
//   forWhale(room, members)           a cada uno la suya, de cualquier planeta de la partida y distinta de las de los demás de su nivel mientras haya
//   ms(served)                        lo que se tiene para contestar: la más larga de las servidas
//   check({ q, key }, answer) · reveal({ q, key, answer })     `answer`: la suya; al tocar el mapa, la corrección dice también cómo se llama lo tocado
//   refresh(game)                     tras una actualización: el mapa de las que estaban en juego, por si se ha vuelto a dibujar
// Ninguna se repite en la partida mientras queden (`game.asked`, que comparte con los minijuegos). Sonido, solo si lo quieren todos los de la sala.
// Tocar el mapa (docs/MAPAS.md §7), solo si las pestañas de todos los que siguen saben enseñarlo; en los planetas de mapas, una de cada dos.
// Poner el reloj y pagar (docs/HACER.md §6), igual: solo si saben enseñarlo todas las pestañas. Aquí sí; en los minijuegos, no. Como en una partida hay al
// menos tres planetas, siempre es una mezcla: en las casillas de Tictac y Hucha no se busca que salgan 4 de cada 10 (`own: null`).
import { FORMATS_VERSION, knowsFormat, savedFormats } from '../../../shared/formats.js';
import { wantsTap } from '../../../shared/maps.js';
import { BOARD_CONFIG, BOARD_ERRORS, answerMs } from '../../../shared/tablero/online.js';
import { AppError, errors } from '../../lib/errors.js';
import { describePacks, rtError } from '../lib/config.js';
import { isTap } from '../../services/maps.js';
import { activePlayers } from './views.js';

const MAX_DIFFICULTY = Math.max(...BOARD_CONFIG.difficulties);
const RECENT = 9;                    // las últimas que cuentan para repartir las de tocar, como en una partida suelta

export function createQuestions(hub) {
  const { ctx } = hub;
  const { access, control, packs, questions, customPacks } = ctx.services;
  /** planeta → ¿tiene bastantes en cada nivel? Sin contar las de sonido, que pueden no salir. Se olvida si el profe cambia algo (hub.controlChanged). */
  const enough = new Map();

  const levels = () => BOARD_CONFIG.difficulties.filter((d) => control.isDifficultyOn(d));
  const levelOf = (member) => Math.min(MAX_DIFFICULTY, control.effectiveDifficulty(member.difficulty));

  function hasEnough(packId) {
    if (!enough.has(packId)) {
      enough.set(packId, BOARD_CONFIG.difficulties.every((difficulty) => questions.pickQuestions({
        packIds: [packId], difficulty, count: BOARD_CONFIG.minQuestions, avoidSeen: false, formats: true, mix: false, running: true,
      }).length >= BOARD_CONFIG.minQuestions));
    }
    return enough.get(packId);
  }
  /** Los de los profes se pueden cambiar: se cuentan cada vez, con todos los tipos (uno puede ser solo de tocar el mapa o de poner el reloj). */
  const customEnough = (packId, userId) => questions.pickQuestions({
    userId, packIds: [packId], difficulty: 'any', count: BOARD_CONFIG.minQuestions, avoidSeen: false, formats: FORMATS_VERSION, sounds: control.isSoundsOn(), mix: false,
  }).length >= BOARD_CONFIG.minQuestions;

  function usablePacks(userId) {
    const own = control.activePacks().filter((pack) => access.canPlay(userId, pack.id) && hasEnough(pack.id)).map((pack) => pack.id);
    const custom = (customPacks?.listPlayable(userId) ?? []).filter(Boolean).map((pack) => pack.id).filter((id) => usableCustom(userId, id, false) === null);
    return [...own, ...custom];
  }
  /** null si vale; si no, el error. */
  function usableCustom(userId, packId, kept) {
    try {
      if (kept ? !customPacks.isRoomPack(packId, userId) : !customPacks.requirePlayable(userId, packId)) return 'short';
      return customEnough(packId, userId) ? null : 'short';
    } catch (err) {
      if (!(err instanceof AppError)) throw err;
      if (err.code === 'locked' && err.details?.reason !== 'pack_off') return errors.locked(err.message, { field: 'packs', ...err.details });
      return kept || err.code !== 'not_found' ? 'short' : errors.validation('Ese paquete propio no existe o no es tuyo.', { field: 'packs' });
    }
  }
  function assertPacks(userId, ids, { kept = [] } = {}) {
    const short = [];
    for (const id of ids) {
      const stays = kept.includes(id);
      if (questions.isProviderPack(id)) {
        const problem = usableCustom(userId, id, stays);
        if (problem === 'short') short.push(id); else if (problem) throw problem;
        continue;
      }
      if (!packs.get(id)) throw errors.validation('Uno de los planetas elegidos no existe.', { field: 'packs' });
      if (!stays && !access.canPlay(userId, id)) throw errors.locked('Solo puedes elegir planetas que ya sean tuyos.', { field: 'packs' });
      if (!control.isPackOn(id) || !hasEnough(id)) short.push(id);
    }
    if (!short.length) return;
    const names = describePacks(ctx, short, userId).map((pack) => `«${pack.name}»`);
    throw rtError(BOARD_ERRORS.packsShort, short.length === 1 ? `${names[0]} no se puede usar ahora. Elige otro.` : `Ahora no se pueden usar ${names.slice(0, -1).join(', ')} y ${names.at(-1)}. Elige otros.`, 409, { packIds: short });
  }

  /** ¿Pueden salir preguntas con sonido? Solo si las quieren y las saben reproducir todos los que siguen (las capacidades son de su última conexión). */
  const soundsOk = (room) => control.isSoundsOn() && activePlayers(room).every((member) => member.sounds && ctx.services.users.getById(member.userId)?.settings.questionSounds !== false);

  /**
   * Qué formatos saben enseñar TODOS: manda la pestaña más antigua de los que siguen (la de su última conexión). Unir, ordenar y escribir los sabe
   * cualquiera que tenga el tablero; en una sala guardada por una versión anterior no está el dato, y se cuenta como de las antiguas.
   */
  const formatsOf = (room) => Math.max(1, Math.min(...activePlayers(room).map((member) => savedFormats(member.formats ?? true))));

  /** Una pregunta de ese nivel. Si ya no quedan sin repetir, se repite, y en último caso sale una que alguien no sabe enseñar: mejor eso que quedarse sin turno. */
  function pickOne(room, { packIds, level, userId }) {
    const { game } = room, formats = formatsOf(room), onMaps = knowsFormat(formats, 'tap') && questions.isMapGame(packIds);
    const recent = game.mapTypes?.[level] ?? [], base = { userId, packIds, count: 1, fillMax: MAX_DIFFICULTY, fillOnly: control.difficultyLimit(), difficulty: level, formats, sounds: soundsOk(room), running: true, own: onMaps ? Number(wantsTap(recent)) : null };
    const [q] = [{ excludeIds: game.asked }, { excludeIds: game.asked, fill: true }, { fill: true }, { fill: true, packIds: game.packs }, { fill: true, packIds: game.packs, sounds: true, fillMax: Infinity, fillOnly: null }, { fill: true, packIds: game.packs, sounds: true, fillMax: Infinity, fillOnly: null, formats: FORMATS_VERSION }]
      .reduce((found, extra) => (found.length ? found : questions.pickQuestions({ ...base, ...extra })), []);
    if (!q) throw errors.internal('No quedan preguntas para seguir.');
    if (!game.asked.includes(q.id)) game.asked.push(q.id);
    if (onMaps) game.mapTypes = { ...game.mapTypes, [level]: [...recent, q.t].slice(-RECENT) };
    const { question, key } = questions.toPublicQuestion(q);
    return { q, key, question };
  }

  function forTurn(room, packId) {
    const byLevel = new Map(), out = new Map(), turn = room.players.get(room.game.players[room.game.turn].id);
    // El primero, quien juega: la pregunta de su nivel se elige con SU historial.
    for (const member of [turn, ...activePlayers(room).filter((m) => m !== turn)]) {
      const level = levelOf(member);
      if (!byLevel.has(level)) byLevel.set(level, pickOne(room, { packIds: [packId], level, userId: member.userId }));
      out.set(member.id, byLevel.get(level));
    }
    return out;
  }
  const forWhale = (room, members) => new Map(members.map((member) => [member.id, pickOne(room, { packIds: room.game.packs, level: levelOf(member), userId: member.userId })]));

  /** El tiempo es para todos el mismo: el de la que más pide. Con sonido, además, lo que tarda en oírse. */
  const ms = (served) => Math.round(Math.max(...[...served.values()].map(({ q }) => answerMs(Math.min(MAX_DIFFICULTY, q.d), q.t) + ctx.services.sounds.leadMs(q))) * hub.timings.secondMs / 1000);

  return {
    levels, levelOf, forget: () => enough.clear(), usablePacks, assertPacks, forTurn, forWhale, ms,
    check: ({ q, key }, answer) => questions.checkAnswer(q, key, answer),
    reveal: ({ q, key, answer = null }) => questions.reveal(q, key, { answers: [answer] }),
    refresh: ({ question }) => { for (const mine of Object.values(question?.served ?? {})) if (isTap(mine.q)) mine.question = questions.publicQuestion(mine.q, mine.key.order); },
  };
}
