// La votación del escudo y el nombre del clan de la clase (docs/CLAN.md §4). La abre el profe; cada persona marca hasta 3 de cada, en secreto, y lo puede cambiar.
// A los alumnos no se les enseña ningún recuento, nunca. Al profe, solo cerrada, sin nombres y con 3 papeletas como poco: con menos se sabría de quién son, y elige él.
// Al poner escudo o nombre, las papeletas se borran.
import { CLAN, NAMES, SHIELDS, isName, isShield } from '../../shared/clan.js';
import { msUntilNextGameDay } from '../lib/dates.js';
import { AppError, errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';

const RULES = CLAN.vote;
export const VOTE_TIMES = Object.freeze(['five', 'tomorrow', 'days', 'hand']);
const FIVE_MS = 5 * 60_000;
const DAYS = Object.freeze({ tomorrow: 1, days: 3 });      // hasta que acabe ese día

/** @param {{ db: import('better-sqlite3').Database, tx: Function, now: () => number, services: any }} ctx */
export default function createClanVotesService(ctx) {
  const { db } = ctx;
  const sql = {
    clan: db.prepare('SELECT vote_state, vote_until FROM clans WHERE group_id = ?'),
    set: db.prepare('UPDATE clans SET vote_state = ?, vote_until = ?, updated_at = ? WHERE group_id = ?'),
    name: db.prepare('UPDATE clans SET shield = COALESCE(?, shield), name_id = COALESCE(?, name_id), updated_at = ? WHERE group_id = ?'),
    mine: db.prepare('SELECT shields, names FROM clan_votes WHERE group_id = ? AND user_id = ?'),
    save: db.prepare('INSERT INTO clan_votes (group_id, user_id, shields, names) VALUES (?, ?, ?, ?) ON CONFLICT (group_id, user_id) DO UPDATE SET shields = excluded.shields, names = excluded.names'),
    erase: db.prepare('DELETE FROM clan_votes WHERE group_id = ? AND user_id = ?'),
    clear: db.prepare('DELETE FROM clan_votes WHERE group_id = ?'),
    // las de quien sigue en la clase y con el visto bueno
    all: db.prepare('SELECT v.shields, v.names FROM clan_votes v JOIN class_group_members m ON m.group_id = v.group_id AND m.user_id = v.user_id AND m.message_ok_at IS NOT NULL WHERE v.group_id = ?'),
  };

  /** Cómo está, con la fila de `clans`. Se cierra sola a su hora, sin que nadie tenga que hacer nada. */
  const stateOf = (row) => (row.vote_state === 'open' && row.vote_until !== null && row.vote_until <= ctx.now() ? { state: 'closed', until: row.vote_until } : { state: row.vote_state, until: row.vote_until });
  const stateIn = (groupId) => stateOf(sql.clan.get(groupId));

  // ───────── el alumno ───────── (que pueda votar lo mira la ruta: clanAccess.check)

  function mine(userId, groupId) {
    const row = sql.mine.get(groupId, userId);
    return { ...stateIn(groupId), mine: { shields: JSON.parse(row?.shields ?? '[]'), names: JSON.parse(row?.names ?? '[]') } };
  }
  const picks = (value, name, field, exists) => {
    const ids = v.array(value, name, { field, max: RULES.picks, default: [] });
    if (!ids.every((id) => typeof id === 'string' && exists(id)) || new Set(ids).size !== ids.length) throw errors.validation('Eso no se puede votar.', { field });
    return ids;
  };
  function vote(userId, groupId, input) {
    const body = v.object(input), shields = picks(body.shields, 'escudos', 'shields', isShield), names = picks(body.names, 'nombres', 'names', isName);
    return ctx.tx(() => {
      if (stateIn(groupId).state !== 'open') throw new AppError('vote_closed', 'La votación ya se ha cerrado.', 409);
      if (shields.length || names.length) sql.save.run(groupId, userId, JSON.stringify(shields), JSON.stringify(names)); else sql.erase.run(groupId, userId);
      return mine(userId, groupId);
    });
  }
  /** ¿Está abierta y aún no ha votado? Para el punto del escudo. */
  const waitsFor = (userId, groupId) => stateIn(groupId).state === 'open' && !sql.mine.get(groupId, userId);

  // ───────── el profe ─────────

  /** De más a menos votado; si empatan, en el orden en que se enseñan. */
  function count(ballots, key, options) {
    const votes = new Map(options.map(({ id }) => [id, 0]));
    for (const ballot of ballots) for (const id of JSON.parse(ballot[key])) votes.set(id, votes.get(id) + 1);
    return [...votes].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ id, votes: n }));
  }
  function teacher(groupId) {
    const now = stateIn(groupId), ballots = now.state === 'closed' ? sql.all.all(groupId) : [], enough = ballots.length >= RULES.minVotes;
    return { ...now, shields: enough ? count(ballots, 'shields', SHIELDS) : [], names: enough ? count(ballots, 'names', NAMES) : [] };
  }

  /** Cuándo se cierra. null: cuando lo diga él. */
  function endOf(time) {
    if (time === 'hand') return null;
    if (time === 'five') return ctx.now() + FIVE_MS;
    let end = ctx.now();
    for (let day = 0; day <= DAYS[time]; day++) end += msUntilNextGameDay(end);
    return end;
  }
  const parseTime = (value, field) => v.oneOf(value, 'Cuánto dura la votación', VOTE_TIMES, { field, default: null });
  /** Empieza otra, de cero. */
  function open(groupId, time) {
    sql.clear.run(groupId);
    sql.set.run('open', endOf(time), ctx.now(), groupId);
    ctx.services.clanLive?.dot(groupId, 'clan');
  }

  /** { shield, name } de lo que manda el profe; null, el que no diga. */
  function parseLook(body) {
    const one = (value, what, field, exists) => {
      if (value === undefined || value === null) return null;
      if (!exists(value)) throw errors.validation(`Ese ${what} no existe.`, { field });
      return value;
    };
    return { shield: one(body.shield, 'escudo', 'shield', isShield), name: one(body.name, 'nombre', 'name', isName) };
  }
  /** El visto bueno, o sin votar. Cierra la votación que hubiera y borra las papeletas. */
  function name(groupId, { shield, name: nameId }) {
    if (shield === null && nameId === null) return;
    sql.name.run(shield, nameId, ctx.now(), groupId);
    sql.clear.run(groupId);
    sql.set.run('none', null, ctx.now(), groupId);
    const clan = ctx.services.clan.card(ctx.services.clanAccess.stateOf(groupId));
    ctx.services.clan.tell(groupId, { id: 'named', shield: clan.shield, name: clan.name });
  }

  /** `{ open }`, `{ close: true }` o `{ shield, name }`. */
  function act(teacherId, groupId, input) {
    const body = v.object(input), time = parseTime(body.open, 'open'), close = v.boolean(body.close, 'Cerrar la votación', { field: 'close', default: false }), look = parseLook(body);
    ctx.services.groups.requireOwned(teacherId, groupId);
    if (!time && !close && look.shield === null && look.name === null) throw errors.validation('Falta decir qué hacer con la votación.');
    return ctx.tx(() => {
      if (!sql.clan.get(groupId)) throw errors.conflict('Primero hay que preparar el clan.', { reason: 'clan_not_ready' });
      if (time) open(groupId, time);
      else if (close) { if (stateIn(groupId).state === 'open') { sql.set.run('closed', ctx.now(), ctx.now(), groupId); ctx.services.clanLive?.dot(groupId, 'clan'); } } else name(groupId, look);
      return teacher(groupId);
    });
  }

  return { mine, vote, waitsFor, teacher, act, stateOf, parseTime, open, parseLook, name };
}
