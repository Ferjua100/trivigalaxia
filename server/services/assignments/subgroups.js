// Los grupos pequeños de una clase y el ajuste de cada persona (docs/DEBERES.md §2.2). Solo los ve su docente: ningún alumno sabe que existen.
import { ASSIGNMENTS } from '../../../shared/assignments.js';
import { GROUPS } from '../../../shared/constants.js';
import { errors } from '../../lib/errors.js';
import { v } from '../../lib/validate.js';
import { parseText, reasonError } from '../groups/common.js';

/** @param {object} ctx  @param {object} parts las demás piezas (services/assignments.js). Se usan al llamar, no al crear. */
export function createSubgroups(ctx, parts) {
  const { db } = ctx;
  const sql = {
    list: db.prepare('SELECT id, name, icon FROM class_subgroups WHERE group_id = ? ORDER BY id'),
    people: db.prepare('SELECT s.subgroup_id AS id, s.user_id AS userId FROM class_subgroup_members s JOIN class_subgroups g ON g.id = s.subgroup_id JOIN class_group_members m ON m.group_id = g.group_id AND m.user_id = s.user_id WHERE g.group_id = ? ORDER BY s.user_id'),
    one: db.prepare('SELECT id, group_id AS groupId, name, icon FROM class_subgroups WHERE id = ?'),
    insert: db.prepare('INSERT INTO class_subgroups (group_id, name, icon, created_at) VALUES (@groupId, @name, @icon, @now)'),
    update: db.prepare('UPDATE class_subgroups SET name = @name, icon = @icon WHERE id = @id'),
    remove: db.prepare('DELETE FROM class_subgroups WHERE id = ?'),
    clear: db.prepare('DELETE FROM class_subgroup_members WHERE subgroup_id = ?'),
    add: db.prepare('INSERT INTO class_subgroup_members (subgroup_id, user_id) VALUES (?, ?)'),
    mates: db.prepare('SELECT user_id FROM class_group_members WHERE group_id = ?').pluck(),
    setPref: db.prepare('INSERT INTO class_member_prefs (group_id, user_id, shift) VALUES (@groupId, @userId, @shift) ON CONFLICT (group_id, user_id) DO UPDATE SET shift = @shift'),
    dropPref: db.prepare('DELETE FROM class_member_prefs WHERE group_id = @groupId AND user_id = @userId'),
  };

  function ofGroup(groupId) {
    const people = sql.people.all(groupId);
    return sql.list.all(groupId).map((group) => ({ ...group, userIds: people.filter(({ id }) => id === group.id).map(({ userId }) => userId) }));
  }

  const nameOf = (value, taken) => {
    const name = parseText(value, 'nombre', { field: 'name', min: 2, max: ASSIGNMENTS.subgroupNameMax });
    if (taken.some((one) => one.toLowerCase() === name.toLowerCase())) throw errors.validation('Ya tienes un grupo con ese nombre.', { field: 'name' });
    return name;
  };
  const iconOf = (value) => {
    const icon = v.string(value, 'dibujo', { field: 'icon', max: 20, default: 'cometa' });
    if (!/^[a-z0-9-]*$/.test(icon)) throw errors.validation('Ese dibujo no existe.', { field: 'icon' });
    return icon;
  };
  function idsOf(value, groupId) {
    const userIds = v.array(value, 'personas', { field: 'userIds', min: 1, max: GROUPS.maxMembers, unique: true, of: (id) => v.id(id, 'persona', { field: 'userIds' }) }), mates = new Set(sql.mates.all(groupId));
    if (userIds.some((id) => !mates.has(id))) throw errors.validation('Alguien de los que has elegido no está en esta clase.', { field: 'userIds', reason: 'not_member' });
    return userIds;
  }
  const put = (id, userIds) => { sql.clear.run(id); for (const userId of userIds) sql.add.run(id, userId); };

  function create(user, { groupId, name, icon, userIds }) {
    return ctx.tx(() => {
      const have = sql.list.all(groupId);
      if (have.length >= ASSIGNMENTS.subgroups) throw reasonError('max_subgroups', `En una clase caben ${ASSIGNMENTS.subgroups} grupos. Quita alguno.`, { max: ASSIGNMENTS.subgroups });
      const clean = { groupId, name: nameOf(name, have.map((one) => one.name)), icon: iconOf(icon), now: ctx.now() }, ids = idsOf(userIds, groupId);
      put(Number(sql.insert.run(clean).lastInsertRowid), ids);
      return { subgroups: ofGroup(groupId) };
    });
  }

  /** Lo que no se mande se queda como está. `alsoOpen`: a quien entra en el grupo se le ponen también los que tenga abiertos. */
  function update(user, id, { name, icon, userIds, alsoOpen }) {
    return ctx.tx(() => {
      const row = sql.one.get(id), groups = ofGroup(row.groupId), before = new Set(groups.find((one) => one.id === id).userIds);
      sql.update.run({
        id, name: name === undefined ? row.name : nameOf(name, groups.filter((one) => one.id !== id).map((one) => one.name)), icon: icon === undefined ? row.icon : iconOf(icon),
      });
      if (userIds !== undefined) {
        const ids = idsOf(userIds, row.groupId);
        put(id, ids);
        if (v.boolean(alsoOpen, 'también los abiertos', { field: 'alsoOpen', default: false })) parts.manage.sendOpenTo(row.groupId, id, ids.filter((one) => !before.has(one)));
      }
      return { subgroups: ofGroup(row.groupId) };
    });
  }

  /** Lo que ya se le mandó no cambia. */
  function remove(user, id) {
    const { groupId } = sql.one.get(id);
    sql.remove.run(id);
    return { subgroups: ofGroup(groupId) };
  }

  /** El ajuste que se queda para otras veces: −1, 0 o +1. Solo para los próximos. */
  function setPref(user, { groupId, userId, shift }) {
    ctx.services.groups.requireMember(groupId, userId);
    if (shift) sql.setPref.run({ groupId, userId, shift }); else sql.dropPref.run({ groupId, userId });
  }

  return { ofGroup, create, update, remove, setPref };
}
