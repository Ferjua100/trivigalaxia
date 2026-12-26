// TriviGalaxia — MIS CLASES · DOCENTE · los grupos de una clase (docs/DEBERES.md §2.2) y quién lleva varios deberes sin hacer (§13.4).
// Los grupos solo los ve quien los hace: al alumno no le llega ni que existen.
//
//   openGroup(ctx, { groupId, people, subgroups, group, onDone(lista, elNuevo) })     hoja para hacer uno o cambiarlo
//   GroupsBox({ ctx, id, S }) → { el, load() }        «Grupos» en la pestaña Alumnos
//   IdleLine({ ctx, id }) → { el, load() }            «Llevan 3 seguidos sin hacer: 2 personas.»

import { h, mount, useCss } from '/js/core/dom.js';
import { Button, TextField, confirmDialog, glyph, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { ASSIGNMENTS, SUBGROUP_NAMES, isLoadedName } from '/shared/assignments.js';
import { actionFailed, today } from './profe-comun.js';
import { CheckRow, Face, Faces, Field, Pill, Sheet, TextButton, keepFocus } from './mandar/comun.js';
import { openCalendar } from './mandar/cuando.js';
import { addDays, dueText, neutralNames, peopleText } from './mandar/estado.js';

const byName = (a, b) => a.alias.localeCompare(b.alias, 'es');
export const iconOf = (name) => (SUBGROUP_NAMES.includes(name) ? name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase() : 'estrella');

export async function openGroup(ctx, { groupId, people, subgroups, group = null, openCount = null, onDone }) {
  await useCss('/css/views/mandar.css');
  const used = subgroups.filter((g) => g !== group).map((g) => g.name), free = SUBGROUP_NAMES.filter((name) => !used.includes(name));
  let name = group?.name ?? free[0] ?? '';
  const chosen = new Set(group?.userIds ?? []), had = new Set(chosen), names = h('div.mnd-chapas'), tip = h('div.mnd-ambar', { role: 'status', hidden: true }), wrong = h('p.mnd-falta', { role: 'alert' });
  const own = TextField({ ariaLabel: 'Otro nombre', placeholder: 'U otro nombre', value: SUBGROUP_NAMES.includes(name) ? '' : name, maxLength: ASSIGNMENTS.subgroupNameMax, onInput: (v) => { name = v.trim() || free[0] || ''; paintNames(); } });
  function paintNames() {
    wrong.textContent = '';
    keepFocus(names, () => mount(names, free.map((one) => Pill({ label: one, on: name === one, k: `n-${one}`, onClick: () => { name = one; own.value = ''; paintNames(); } }))));
    tip.hidden = !isLoadedName(name);                                    // es un aviso: no lo impide
    if (!tip.hidden) mount(tip, h('p', 'Mejor un nombre neutro, por si alguien lo ve en la pizarra.'), neutralNames(used).map((one) => h('button', { type: 'button', 'on:click': () => { name = one; own.value = ''; paintNames(); names.querySelector('[aria-pressed="true"]')?.focus(); } }, one)));
  }
  const save = Button({ label: 'Listo', block: true, dataset: { act: 'listo' }, onClick: async () => {
    if ([...name].length < 2) { wrong.textContent = 'El nombre lleva 2 letras o más.'; own.input.focus(); return; }
    if (!chosen.size) { wrong.textContent = 'Elige a alguien.'; return; }
    const userIds = people.map((p) => p.userId).filter((id) => chosen.has(id)), added = userIds.filter((id) => !had.has(id)), body = { name, icon: iconOf(name), userIds };
    save.setLoading(true);
    try {
      let alsoOpen = false;
      const open = group && added.length ? await (openCount?.(group) ?? 0) : 0;
      if (open) alsoOpen = await confirmDialog({ title: open === 1 ? `¿Le mandamos también el que está abierto de ${group.name}?` : `¿Le mandamos también los ${open} abiertos de ${group.name}?`, confirmLabel: 'Sí', cancelLabel: 'No' });
      const { subgroups: list } = await (group ? ctx.api.patch(`/assignments/subgroups/${group.id}`, { ...body, ...(alsoOpen && { alsoOpen: true }) }) : ctx.api.post('/assignments/subgroups', { groupId, ...body }));
      const ids = new Set(subgroups.map((g) => g.id)); sheet.close(); onDone(list, list.find((g) => !ids.has(g.id)) ?? null);
    } catch (e) { save.setLoading(false); wrong.textContent = ctx.api.messageOf(e); }
  } });
  const remove = group ? TextButton('Quitar el grupo', async () => {
    if (!await confirmDialog({ title: `¿Quitar el grupo ${group.name}?`, message: 'Los deberes que ya les has mandado no cambian.', confirmLabel: 'Quitar', cancelLabel: 'Dejarlo' })) return;
    try { const { subgroups: list } = await ctx.api.del(`/assignments/subgroups/${group.id}`); sheet.close(); onDone(list, null); } catch (e) { wrong.textContent = ctx.api.messageOf(e); }
  }, { icon: 'borrar' }) : null;
  const total = h('span'), count = () => { total.textContent = chosen.size ? ` · ${peopleText(chosen.size)}` : ''; };
  paintNames(); count();
  const sheet = Sheet({ title: group ? `Cambiar ${group.name}` : 'Nuevo grupo', doneButton: save, content: [
    h('p.mnd-pista', 'Los grupos solo los ves tú.'),
    Field('editar', 'Nombre', names, own, tip),
    Field('amigos', ['Quiénes', total], h('div.mnd-lista.son-caras', { role: 'group', aria: { label: 'Personas de la clase' } }, [...people].sort(byName).map((p) => CheckRow({ label: p.alias, art: Face(p), checked: chosen.has(p.userId), k: `p-${p.userId}`, onChange: (on) => { if (on) chosen.add(p.userId); else chosen.delete(p.userId); ctx.sfx.play('select'); wrong.textContent = ''; count(); } })))),
    wrong, remove] });
}

export function GroupsBox({ ctx, id, S }) {
  const el = h('section.mnd-seccion', { hidden: true });
  let list = [];
  const people = () => S.members.map((m) => ({ userId: m.userId, alias: m.alias || m.username, avatar: m.avatar }));
  function paint() {
    const everyone = people(), byId = new Map(everyone.map((p) => [p.userId, p]));
    const open = (group) => openGroup(ctx, { groupId: Number(id), people: everyone, subgroups: list, group, openCount: async (g) => (await ctx.api.get(`/assignments?groupId=${id}`)).now.filter((one) => one.subgroupIds?.includes(g.id)).length, onDone: (next, made) => { list = next; paint(); if (made) toast.success(`Grupo ${made.name}, hecho.`, { id: 'mnd-grupo' }); el.querySelector(`[data-k="gr-${made?.id ?? group?.id}"]`)?.focus({ preventScroll: true }); } });
    el.hidden = !S.members.length;
    mount(el, h('h2', 'Grupos'), h('div.mnd-grs', list.map((g) => { const who = g.userIds.map((one) => byId.get(one)).filter(Boolean); return h('button', { type: 'button', dataset: { k: `gr-${g.id}` }, aria: { label: `Cambiar el grupo ${g.name}, ${peopleText(who.length)}` }, 'on:click': () => open(g) }, Faces(who), h('span', h('b', g.name), h('small', peopleText(who.length)))); }),
      list.length < ASSIGNMENTS.subgroups ? h('button.es-nuevo', { type: 'button', dataset: { act: 'grupo-nuevo' }, 'on:click': () => open(null) }, glyph('plus'), 'Nuevo grupo') : null), h('p.mnd-pista', 'Los grupos solo los ves tú.'));
  }
  return { el, set(next) { list = next ?? []; paint(); }, refresh: paint };
}

/** Solo aquí: ni en Inicio ni en los resultados (§13.4). Y nunca con el nombre fuera de la hoja. */
export function IdleLine({ ctx, id }) {
  const el = h('div.mnd-seguidos', { role: 'status', hidden: true });
  let people = [];
  function paint() {
    el.hidden = !people.length;
    mount(el, icon('calendario', { size: 34 }), h('p', h('b', `Llevan 3 seguidos sin hacer: ${peopleText(people.length)}.`), ' Puede que no tengan dónde.'), h('button', { type: 'button', dataset: { act: 'ver-quienes' }, 'on:click': open }, 'Ver quiénes'));
  }
  async function load() { try { const data = await ctx.api.get(`/assignments/idle?groupId=${id}`, { signal: ctx.signal }); people = [...data.people].sort(byName); paint(); } catch { /* sin conexión no sale la línea: no es urgente */ } }
  function open() {
    const host = h('ul.mnd-parados'), say = h('p.sr-only', { aria: { live: 'polite' } });
    const did = (p, text, gone = false) => { say.textContent = text; toast.success(text, { id: 'mnd-parados' }); if (gone) { people = people.filter((one) => one !== p); paint(); keepFocus(host, fill); } };
    const Row = (p) => h('li', Face(p), h('b', p.alias), h('div',
      Button({ label: '¡Ánimo, empieza por una parada!', icon: 'voz', size: 'sm', variant: 'secondary', dataset: { k: `animo-${p.userId}` }, onClick: async () => {
        // El mensaje va en el más próximo de los que tiene abiertos.
        try { const { now } = await ctx.api.get(`/assignments?groupId=${id}`), one = now.find((x) => x.kind === 'path'); if (!one) { toast.info('Ahora no tiene deberes abiertos. Puedes ponerle más días en los últimos.', { id: 'mnd-parados' }); return; } await ctx.api.post(`/assignments/${one.id}/feedback`, { userIds: [p.userId], text: '¡Ánimo, empieza por una parada!' }); did(p, `Enviado a ${p.alias}.`); } catch (e) { actionFailed(ctx, e); }
      } }),
      Button({ label: 'Más días', icon: 'calendario', size: 'sm', variant: 'secondary', dataset: { k: `dias-${p.userId}` }, onClick: () => openCalendar({ title: `Más días para ${p.alias}`, inClass: false, today: today(), value: addDays(today(), 7), onPick: async (dueDay) => { try { await ctx.api.post('/assignments/away', { groupId: Number(id), userId: p.userId, dueDay }); did(p, `${p.alias} tiene hasta ${dueText(dueDay, today())}.`); } catch (e) { actionFailed(ctx, e); } } }) }),
      Button({ label: 'No hace falta que los haga', size: 'sm', variant: 'ghost', dataset: { k: `libre-${p.userId}` }, onClick: async () => { try { await ctx.api.post('/assignments/excuse', { groupId: Number(id), userId: p.userId }); did(p, `Hecho. ${p.alias} ya no los tiene pendientes.`, true); } catch (e) { actionFailed(ctx, e); } } })));
    const fill = () => mount(host, people.length ? people.map(Row) : h('li.es-nadie', 'Ya no hay nadie.'));
    fill();
    Sheet({ title: 'Llevan 3 seguidos sin hacer', class: 'es-ancha', content: [h('p.mnd-pista', 'Puede que no tengan dónde. Solo lo ves tú.'), say, host] });
  }
  return { el, load };
}
