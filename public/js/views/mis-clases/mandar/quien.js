// TriviGalaxia — MANDAR DEBERES · «Para»: toda la clase, uno o varios grupos, o personas sueltas (docs/DEBERES.md §2.2).
//
//   WhoField(M) → { el, refresh(), pick() → 'class'|'group'|'person', people() → [persona], names() → «Cometa», reset() }

import { h, mount } from '/js/core/dom.js';
import { Segmented, glyph } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { Face, Faces, Title, keepFocus } from './comun.js';
import { audiencePeople, dueText, listOf, peopleText } from './estado.js';
import { openGroup } from '../grupos.js';
import { nombrePartido } from '../nombre-partido.js';

export function WhoField(M) {
  const { S, ctx } = M, body = h('div'), el = h('div.mnd-campo.mnd-quien');
  let pick = 'class', key = null, bar = null;
  const of = (audience) => (audience.kind !== 'some' ? 'class' : audience.userIds.length && !audience.subgroupIds.length ? 'person' : 'group');
  const some = (patch) => M.set({ ...S.recipe, audience: { kind: 'some', userIds: [], subgroupIds: [], ...S.recipe.audience, ...patch, kind: 'some' } });
  const byName = (list) => [...list].sort((a, b) => a.alias.localeCompare(b.alias, 'es'));

  function choose(value) {
    pick = value;
    if (value === 'class') { M.set({ ...S.recipe, audience: { kind: 'class' } }); return; }
    if (S.recipe.groupIds.length > 1) S.recipe = { ...S.recipe, groupIds: [S.start.group.id] };     // varias clases, solo con toda la clase
    M.set({ ...S.recipe, audience: { kind: 'some', userIds: [], subgroupIds: [] } });
  }
  const toggle = (list, id) => (list.includes(id) ? list.filter((one) => one !== id) : [...list, id]);
  function groups() {
    const { subgroups, people } = S.start, chosen = S.recipe.audience.subgroupIds ?? [], byId = new Map(people.map((p) => [p.userId, p]));
    return [h('div.mnd-grupos', subgroups.map((g) => h('button', { type: 'button', aria: { pressed: String(chosen.includes(g.id)) }, dataset: { k: `grupo-${g.id}`, act: 'grupo' }, 'on:click': () => { ctx.sfx.play('select'); some({ subgroupIds: toggle(chosen, g.id), userIds: [] }); } },
      Faces(g.userIds.map((id) => byId.get(id)).filter(Boolean)), h('span', h('b', g.name), h('small', peopleText(g.userIds.length))))),
    h('button.es-nuevo', { type: 'button', dataset: { k: 'grupo-nuevo', act: 'grupo-nuevo' }, 'on:click': () => openGroup(ctx, { groupId: S.start.group.id, people, subgroups, onDone: (list, made) => { S.start.subgroups = list; if (made) some({ subgroupIds: [...chosen, made.id], userIds: [] }); key = null; M.refresh(); } }) }, glyph('plus'), 'Nuevo grupo')),
    h('p.mnd-pista', 'Los grupos solo los ves tú.')];
  }
  function persons() {
    const chosen = S.recipe.audience.userIds ?? [];
    return h('div.mnd-unos', { role: 'group', aria: { label: 'Personas de la clase' } }, byName(S.start.people).map((p) => h('button', { type: 'button', aria: { pressed: String(chosen.includes(p.userId)) }, dataset: { k: `persona-${p.userId}`, act: 'persona' }, 'on:click': () => { ctx.sfx.play('select'); some({ userIds: toggle(chosen, p.userId), subgroupIds: [] }); } }, Face(p), h('span', nombrePartido(p.alias)))));
  }
  return {
    el,
    pick: () => pick,
    reset() { pick = 'class'; key = null; },
    people() { const ids = new Set(audiencePeople(S.recipe, S.start, S.rest?.userIds)); return S.start.people.filter((p) => ids.has(p.userId)); },
    names() { const { audience } = S.recipe, list = [...(audience.subgroupIds ?? []).map((id) => S.start.subgroups.find((g) => g.id === id)?.name), ...(audience.userIds ?? []).map((id) => S.start.people.find((p) => p.userId === id)?.alias)].filter(Boolean); return list.length ? listOf(list) : 'quien elijas'; },
    refresh() {
      const { recipe, start } = S;
      if (recipe.audience.kind === 'some' && pick === 'class') pick = of(recipe.audience);
      if (recipe.audience.kind === 'class') pick = 'class';
      const next = JSON.stringify([pick, recipe.audience, recipe.groupIds, start.subgroups, start.people.length, !!S.rest, !!S.editing]);
      if (next === key) return;
      const fresh = key === null || !bar; key = next;
      if (S.rest || S.editing) {                                 // ya está decidido: se dice y no se toca
        mount(el, Title('amigos', 'Para'), h('p.mnd-fijo', icon('candado', { size: 20 }), S.rest ? `Los demás: ${peopleText(audiencePeople(recipe, start, S.rest.userIds).length)}. El mismo título y ${dueText(recipe.due.day, start.today)}.` : `${start.group.name} · ${peopleText(S.editing.item.people)}`));
        bar = null; return;
      }
      if (fresh) {
        bar = Segmented({ size: 'sm', fill: true, label: 'Para quién', value: pick, options: [{ value: 'class', label: 'Toda la clase' }, { value: 'group', label: 'Un grupo' }, { value: 'person', label: 'Una persona' }], onChange: choose });
        mount(el, Title('amigos', 'Para'), bar, body);
      } else if (bar.value !== pick) bar.setValue(pick);
      body.hidden = pick === 'class';
      keepFocus(body, () => mount(body, pick === 'group' ? groups() : pick === 'person' ? persons() : null));
    },
  };
}
