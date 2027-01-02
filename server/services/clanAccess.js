// QUIÉN ENTRA Y QUIÉN RECIBE en el clan de la clase (docs/CLAN.md §3). Nadie más comprueba permisos del clan: ni las rutas, ni el chat, ni las misiones.
//
//   stateOf(groupId)               { on, chatOn, group, clan, chat }
//   whyNot(user, groupId, what)    null si puede; si no, 'off' | 'member' | 'waiting' | 'welcome' | 'online'      what: 'clan' | 'vote' | 'people' | 'chat'
//   check(user, groupId, what)     lo mismo, pero lanza el error que toca y devuelve el estado de la clase
//   people(groupId)                ids de alumnos que pueden salir en listas
//   audience(groupId)              ids que pueden recibir cosas del chat AHORA, con el del profe
//   hiddenFrom(authorId, groupId)  ids que no quieren ver nada de esa persona
//   recipients(groupId, authorId)  audience() sin los de hiddenFrom(): a quién se le manda UN mensaje
//   gone(groupId, userIds | null)  alguien puede haberse quedado fuera: se mira otra vez, y a quien ya no pueda se le avisa (clan_out)
//
// NADA DE ESTO SE GUARDA: cada pregunta se lee de la base en ese momento, también en cada mensaje que se reparte. Por eso salir de la clase, perder el visto bueno, que un
// adulto apague el juego en línea o que el profe apague el clan valen desde el envío siguiente, aunque nadie avise. gone() es solo cortesía, para que la pantalla se cierre sola.
// Tampoco se fía del `user` que le dan, que en un WebSocket es el de cuando se conectó: de él solo usa el número.
//
// Estos clanes son los de la clase. Los de Operation Royale tienen los suyos (server/realtime/royale-lib/piezas/clanes.js) y no pasan por aquí.
import { AppError } from '../lib/errors.js';

export const WHATS = Object.freeze(['clan', 'vote', 'people', 'chat']);

const OUT = 'Ese clan no existe, o ahora está apagado.';
const ERRORS = Object.freeze({
  off: () => new AppError('clan_off', OUT, 404),
  member: () => new AppError('clan_off', OUT, 404),      // a quien no es de la clase no se le dice ni que la hay
  waiting: () => new AppError('clan_waiting', 'Falta un paso: tu profe todavía no ha dicho que eres de esta clase.', 403),
  welcome: () => new AppError('clan_welcome', 'Antes, lee cómo va el clan y pulsa «Entendido».', 403),
  online: () => new AppError('clan_online_off', 'El juego online está apagado para ti. Se cambia en la Zona de adultos.', 403),
});

/** @param {{ db: import('better-sqlite3').Database, gateway: any, services: any }} ctx */
export default function createClanAccessService(ctx) {
  const { db } = ctx;
  const AUDIENCE = `class_group_members m
    JOIN class_groups g ON g.id = m.group_id
    JOIN users t        ON t.id = g.teacher_id AND t.is_teacher = 1
    JOIN clans c        ON c.group_id = g.id AND c.enabled = 1
    JOIN clan_people p  ON p.group_id = g.id AND p.user_id = m.user_id AND p.welcomed_at IS NOT NULL
    JOIN users u        ON u.id = m.user_id AND u.is_teacher = 0`;
  const sql = {
    group: db.prepare(`SELECT g.id, g.name, g.color, g.grade, g.teacher_id AS teacherId, t.username AS teacher, t.is_teacher AS teaches
      FROM class_groups g JOIN users t ON t.id = g.teacher_id WHERE g.id = ?`),
    clan: db.prepare('SELECT * FROM clans WHERE group_id = ?'),
    chat: db.prepare('SELECT * FROM clan_chat WHERE group_id = ?'),
    person: db.prepare(`SELECT u.is_teacher AS isTeacher, u.online_permission AS online, m.user_id AS member, m.message_ok_at AS okAt, p.welcomed_at AS welcomedAt
      FROM users u LEFT JOIN class_group_members m ON m.user_id = u.id AND m.group_id = @groupId
      LEFT JOIN clan_people p ON p.user_id = u.id AND p.group_id = @groupId WHERE u.id = @userId`),
    people: db.prepare(`SELECT m.user_id FROM ${AUDIENCE} WHERE m.group_id = ? AND m.message_ok_at IS NOT NULL ORDER BY m.user_id`).pluck(),
    audience: db.prepare(`SELECT m.user_id FROM ${AUDIENCE} AND u.online_permission <> 'off'
      JOIN clan_chat k ON k.group_id = g.id AND k.enabled = 1
      WHERE m.group_id = ? AND m.message_ok_at IS NOT NULL ORDER BY m.user_id`).pluck(),
    members: db.prepare('SELECT user_id FROM class_group_members WHERE group_id = ?').pluck(),
    quiet: db.prepare('SELECT user_id FROM crossword_message_quiet WHERE other_id = ?').pluck(),
    complained: db.prepare(`SELECT DISTINCT r.user_id FROM clan_messages m JOIN clan_reports r ON r.message_id = m.id AND r.reviewed_at IS NULL WHERE m.user_id = ?`).pluck(),
    groupsOf: db.prepare(`SELECT c.group_id FROM clans c JOIN class_group_members m ON m.group_id = c.group_id AND m.user_id = ?`).pluck(),
    taughtBy: db.prepare('SELECT c.group_id FROM clans c JOIN class_groups g ON g.id = c.group_id AND g.teacher_id = ?').pluck(),
    withClan: db.prepare('SELECT group_id FROM clans').pluck(),
    runs: db.prepare(`SELECT 1 FROM clans c JOIN class_groups g ON g.id = c.group_id JOIN users t ON t.id = g.teacher_id AND t.is_teacher = 1 WHERE c.group_id = ? AND c.enabled = 1`).pluck(),
  };
  const listeners = [];
  const allOn = () => ctx.services.control.isClansOn();

  /** ¿Tiene clan esa clase, ahora? La regla entera de §2: el interruptor general, su profe lo sigue siendo, y está preparado y encendido. */
  const isOn = (groupId) => allOn() && sql.runs.get(groupId) === 1;

  function stateOf(groupId) {
    const row = sql.group.get(groupId), clan = row ? sql.clan.get(groupId) ?? null : null, chat = clan ? sql.chat.get(groupId) ?? null : null;
    const on = allOn() && row?.teaches === 1 && clan?.enabled === 1;
    const group = row ? { id: row.id, name: row.name, color: row.color, grade: row.grade, teacherId: row.teacherId, teacher: row.teacher } : null;
    return { on, chatOn: on && chat?.enabled === 1, group, clan, chat };
  }

  function why(state, userId, what) {
    if (!WHATS.includes(what)) throw new TypeError(`clanAccess: no existe el permiso «${what}»`);
    if (!state.on) return 'off';
    const person = sql.person.get({ groupId: state.group.id, userId });
    if (!person) return 'member';
    if (person.isTeacher) {      // en las suyas lo ve todo, sin ser del clan: no vota. En las de otro, nada
      if (state.group.teacherId !== userId || what === 'vote') return 'member';
      return what === 'chat' && !state.chatOn ? 'off' : null;
    }
    if (person.member === null) return 'member';
    if (what === 'clan') return null;
    if (what === 'chat' && !state.chatOn) return 'off';
    if (person.okAt === null) return 'waiting';
    if (what === 'vote') return null;
    if (person.welcomedAt === null) return 'welcome';
    return what === 'chat' && person.online === 'off' ? 'online' : null;
  }
  /** @param {{ id: number }} user */
  const whyNot = (user, groupId, what) => why(stateOf(groupId), user.id, what);

  /** El error que toca, para las rutas y el WebSocket. @returns el estado de la clase, con `teacher`: quien pregunta es su profe */
  function check(user, groupId, what) {
    const state = stateOf(groupId), no = why(state, user.id, what);
    if (no) throw ERRORS[no]();
    return { ...state, teacher: state.group.teacherId === user.id };
  }

  const people = (groupId) => (allOn() ? sql.people.all(groupId) : []);

  function audience(groupId) {
    if (!allOn()) return [];
    const state = stateOf(groupId);
    return state.chatOn ? [...sql.audience.all(groupId), state.group.teacherId] : [];
  }

  /**
   * Quien se ha quejado de algo suyo que su profe no ha mirado, aquí o en los mensajes secretos (§12.1). Vale en todas las clases que compartan. Nunca el profe de la clase.
   * La queja de los mensajes secretos la sigue decidiendo quien la guarda (crosswordMessages.isQuiet).
   */
  function hiddenFrom(authorId, groupId) {
    const { crosswordMessages } = ctx.services, teacherId = sql.group.get(groupId)?.teacherId;
    const ids = new Set(sql.complained.all(authorId));
    for (const id of sql.quiet.all(authorId)) if (!crosswordMessages || crosswordMessages.isQuiet(authorId, id)) ids.add(id);
    ids.delete(teacherId); ids.delete(authorId);
    return [...ids];
  }

  function recipients(groupId, authorId = null) {
    const all = audience(groupId);
    if (authorId === null || !all.length) return all;
    const not = new Set(hiddenFrom(authorId, groupId));
    return not.size ? all.filter((id) => !not.has(id)) : all;
  }

  /** `fn(groupId, userId, what)`: esa persona ya no puede con eso ('clan' = con nada). Para quitarla de las listas en memoria. */
  const onGone = (fn) => { listeners.push(fn); };

  /**
   * Se llama DESPUÉS de guardar el cambio. `userIds`: a quién mirar; null, a toda la clase y su profe. Si la clase se ha borrado, hay que decir quiénes eran.
   * A quien sigue pudiendo no le pasa nada, así que llamarla de más no molesta.
   */
  function gone(groupId, userIds = null) {
    const state = stateOf(groupId), ids = new Set(userIds ?? [...sql.members.all(groupId), ...(state.group ? [state.group.teacherId] : [])]);
    for (const userId of ids) {
      const what = why(state, userId, 'clan') ? 'clan' : why(state, userId, 'chat') ? 'chat' : null;
      if (!what) continue;
      for (const fn of listeners) fn(groupId, userId, what);
      ctx.gateway.sendToUser(userId, { t: 'clan_out', groupId, what });
    }
  }
  /** Ha cambiado la persona, no la clase: su permiso en línea, o que sea profe. */
  function userChanged(userId) {
    for (const groupId of sql.groupsOf.all(userId)) gone(groupId, [userId]);
    for (const groupId of sql.taughtBy.all(userId)) gone(groupId);
  }

  let was = true;
  function init() {
    was = allOn();
    ctx.services.control.onChange(() => {
      const on = allOn();
      if (was && !on) for (const groupId of sql.withClan.all()) gone(groupId);
      was = on;
    });
  }

  return { init, isOn, stateOf, whyNot, check, people, audience, hiddenFrom, recipients, gone, onGone, userChanged, groupsOf: (userId) => sql.groupsOf.all(userId).filter(isOn), taughtBy: (userId) => sql.taughtBy.all(userId).filter(isOn) };
}
