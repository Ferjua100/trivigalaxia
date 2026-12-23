// Preguntas con sonido en las salas (docs/SONIDO.md §3): quién las puede oír y qué se dice si no pueden salir.
//   · Sala privada y Batalla rápida: solo si TODOS las quieren (y saben reproducirlas): suenan en cada uno.
//   · Clase: basta con que todas las pestañas sepan. Suena en la pizarra: un alumno no puede quitárselas a los demás.
import { rtError } from './config.js';

/** Nombres para un aviso: los tres primeros y «…». El profesor de la clase es «tú». */
export const namesOf = (members) => members.slice(0, 3).map((member) => (member.role === 'host' ? 'tú' : member.name)).join(', ') + (members.length > 3 ? '…' : '');

/**
 * @param {object} ctx  @param {object} room  @param {object[]} members los que juegan y, en clase, el profesor
 * @returns {{ on: boolean, sounds: boolean, outdated: object[], unwilling: object[] }} on = el profe no las ha apagado; sounds = pueden
 *          salir; outdated = pestañas antiguas (las que, al recargar, dejarían que salieran);
 *          unwilling = quienes las tienen apagadas en Ajustes (en clase da igual)
 */
export function roomSounds(ctx, room, members) {
  const on = ctx.services.control.isSoundsOn();
  const wants = (member) => member.sounds && ctx.services.users.getById(member.userId)?.settings.questionSounds !== false;
  const unwilling = on && room.mode !== 'class' ? members.filter((member) => member.knowsSounds && !wants(member)) : [];
  const old = members.filter((member) => !member.knowsSounds);
  return { on, sounds: on && !old.length && !unwilling.length, outdated: on && !unwilling.length ? old : [], unwilling };
}

/** Con esos paquetes solo hay preguntas con sonido y no pueden salir. */
export function onlySoundsError(ctx, room, { on, unwilling }) {
  if (!on) return ctx.services.control.soundsOffError({ teacher: room.mode === 'class' });
  return rtError('sounds_unwanted', `Aquí solo hay preguntas con sonido, y no todos las tienen encendidas en Ajustes: ${namesOf(unwilling)}. Elige otros planetas.`, 409, { players: unwilling.map((member) => member.id) });
}

/** Aviso para quien manda en la sala: la partida sale corta porque las demás preguntas llevan sonido. */
export function shorterBySounds(room, { on, unwilling }, total) {
  const why = !on ? (room.mode === 'class' ? 'están apagadas en el Panel del profe' : 'tu profe las ha apagado por ahora') : `no todos las tienen encendidas en Ajustes: ${namesOf(unwilling)}`;
  return {
    t: 'error', code: 'sounds_left_out', re: null,
    message: `Esta vez ${total === 1 ? 'solo hay 1 pregunta' : `solo hay ${total} preguntas`}. Las demás llevan sonido, y ${why}.`,
    details: { players: unwilling.map((member) => member.id), total },
  };
}
