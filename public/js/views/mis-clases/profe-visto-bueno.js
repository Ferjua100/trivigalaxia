// TriviGalaxia — EL VISTO BUENO DEL PROFE (docs/CRUCIGRAMAS.md §12.1): quien entra en una clase no escribe con sus palabras hasta que su profe
// dice que lo conoce. Todo lo demás de la clase lo tiene desde el primer momento, y aquí se dice.
//
//   const espera = WaitingBox(ctx, { group(), members(), removed(member), approved(ids) });     en «Alumnos» y en «Mensajes» de la clase
//   espera.el · espera.refresh()
//   const { groups } = await loadWaiting(ctx);  await approveDialog(ctx, groups)      los de varias clases (Panel del profe). Nº de aprobados
//
// El visto bueno vale para dos cosas: los mensajes escritos del crucigrama y el clan de la clase (docs/CLAN.md §3.1).
// Con las dos apagadas no corre prisa: el recuadro queda plegado y sin número de aviso.

import { h, mount, plural, useCss } from '/js/core/dom.js';
import { control } from '/js/core/control.js';
import { Button, confirmDialog, glyph, openModal, toast } from '/js/ui/index.js';
import { avatarEl, icon } from '/js/art/index.js';

const DIA = new Intl.DateTimeFormat('es-ES', { timeZone: 'Europe/Madrid', day: 'numeric', month: 'long' });
const nombre = (s) => s.alias || s.username;
const entro = (s) => (s.joinedAt ? `Entró el ${DIA.format(new Date(s.joinedAt))}` : '');
const cara = (s) => h('span.visto__cara', { aria: { hidden: 'true' } }, avatarEl(s.avatar, { size: null }));
/** El apodo siempre: es por lo que se le reconoce. Si el profe le ha puesto nombre, detrás. */
const quien = (s) => h('span.visto__quien', h('b', s.username), h('span', [s.alias, entro(s)].filter(Boolean).join(' · ')));
const hoja = () => useCss('/css/views/visto-bueno.css');

export const waitingOf = (members) => members.filter((m) => m.approved === false);
export const loadWaiting = (ctx) => ctx.api.get('/groups/waiting', { signal: ctx.signal });

/** Quita a alguien de la clase, preguntando antes. @returns {Promise<boolean>} si ya no está */
export async function removeStudent(ctx, groupId, member) {
  const ok = await confirmDialog({
    title: `¿Quitar a ${nombre(member)}?`, danger: true, confirmLabel: 'Quitar', cancelLabel: 'Cancelar',
    message: 'Dejarás de ver sus datos y no tendrá los deberes de esta clase. Su cuenta y lo que ha ganado no cambian. Si tiene el código, puede volver a entrar.',
  });
  if (!ok) return false;
  try { await ctx.api.del(`/groups/${groupId}/members/${member.userId}`); } catch (e) { if (e.status !== 404) throw e; }
  return true;
}

/** Los apunta, clase por clase. @returns {Promise<number>} cuántos lo tienen ahora y antes no */
async function approve(ctx, groupId, ids) {
  return (await ctx.api.post(`/groups/${groupId}/approvals`, { userIds: ids })).approved.length;
}
/** Para qué les sirve, según lo que esté encendido: «escribirse con sus palabras y entrar en el clan de la clase». */
const paraQue = (clan) => [control.messagesOn() && 'escribirse con sus palabras', clan && 'entrar en el clan de la clase'].filter(Boolean).join(' y ') || 'escribirse con sus palabras';
const dicho = (names, clan) => toast.success(clan
  ? (names.length === 1 ? `${names[0]} ya puede ${paraQue(true)}.` : `${names.length} alumnos ya pueden ${paraQue(true)}.`)
  : control.messagesOn()
  ? (names.length === 1 ? `${names[0]} ya puede escribir con sus palabras.` : `${names.length} alumnos ya pueden escribir con sus palabras.`)
  : (names.length === 1 ? `${names[0]} tiene tu visto bueno.` : `${names.length} alumnos tienen tu visto bueno.`), { id: 'visto-bueno', icon: 'amigos' });

/**
 * «¿Son todos tus alumnos?»: la lista con los apodos, marcados, y un solo botón. Se aprueba a los que se ven aquí y a nadie más: si alguien entra
 * mientras se mira, sigue esperando. `groups`: [{ id, name, joinOpen, students }]. `marked: false`, para volver a mirar quién queda: nadie sale marcado
 * (puede ser justo a quien el profe acaba de quitarle la marca) y cada fila tiene «Quitar de la clase». @returns {Promise<number[]>} a quiénes se les ha dado
 */
export async function approveDialog(ctx, groups, { later = 'Cancelar', lead = null, marked = true } = {}) {
  await hoja();
  const chosen = new Map(groups.map((g) => [g.id, new Set(marked ? g.students.map((s) => s.userId) : [])]));
  const total = () => [...chosen.values()].reduce((n, set) => n + set.size, 0);
  const done = [], inputs = [], clan = groups.some((g) => g.clan), para = paraQue(clan);
  let left = groups.reduce((n, g) => n + g.students.length, 0);
  async function out(g, s, li, input) {
    try { if (!await removeStudent(ctx, g.id, s)) return; } catch (e) { toast.error(ctx.api.messageOf(e), { id: 'visto-bueno' }); return; }
    toast.success(`${nombre(s)} ya no está en la clase.`, { icon: 'amigos', id: 'mcp-quitar' });
    chosen.get(g.id).delete(s.userId); inputs.splice(inputs.indexOf(input), 1);
    const next = li.nextElementSibling ?? li.previousElementSibling;
    li.remove(); left -= 1; paint();
    if (!left) m.close(); else (next ?? m.el).querySelector('input')?.focus();
  }
  const fila = (g, s) => {
    const set = chosen.get(g.id);
    const input = h('input', { type: 'checkbox', checked: marked, 'on:change': () => { if (input.checked) set.add(s.userId); else set.delete(s.userId); paint(); } });
    inputs.push(input);
    const li = h('li', h('label.visto__marca', input, h('span.visto__caja', { aria: { hidden: 'true' } }, glyph('check')), cara(s), quien(s)),
      marked ? null : Button({ label: 'Quitar de la clase', size: 'sm', variant: 'ghost', ariaLabel: `Quitar a ${nombre(s)} de la clase`, dataset: { act: 'visto-quitar' }, onClick: () => out(g, s, li, input) }));
    return li;
  };
  const every = marked || left < 2 ? null : Button({ label: 'Marcar a todos', size: 'sm', variant: 'secondary', dataset: { act: 'visto-marcar' }, onClick: () => { for (const i of inputs) if (!i.checked) i.click(); } });
  const abiertas = groups.filter((g) => g.joinOpen);
  const go = Button({ label: '', icon: 'check', dataset: { act: 'visto-varios' }, onClick: save });
  const paint = () => { const n = total(); go.setLabel(n ? `Dar el visto bueno (${n})` : 'Dar el visto bueno'); go.setDisabled(!n); };
  const m = openModal({
    title: marked ? '¿Son todos tus alumnos?' : 'Esperan tu visto bueno', size: 'lg', align: 'left', class: 'visto-modal',
    content: h('div.visto', lead ? h('p', lead) : null,
      h('p', marked ? `Con tu visto bueno podrán ${para}. Quita la marca a quien no conozcas.` : `Con tu visto bueno podrán ${para}. Marca a quien conozcas; a quien no, quítalo de la clase.`), every,
      groups.map((g) => h('section', groups.length > 1 ? h('h3.visto__clase', g.name) : null, h('ul.visto__lista', { class: { 'es-de-uno': !marked }, aria: { label: `Alumnos de ${g.name} que esperan` } }, g.students.map((s) => fila(g, s))))),
      abiertas.length ? h('p.visto__nota', icon('info', { size: 20 }), h('span', `Cualquiera que tenga el código puede entrar${groups.length > 1 ? ` en ${new Intl.ListFormat('es').format(abiertas.map((g) => g.name))}` : ''}. Cuando estén todos, cierra la entrada en «Ajustes» de la clase.`)) : null),
    actions: [Button({ label: later, variant: 'ghost', dataset: { act: 'visto-luego' }, onClick: () => m.close() }), go],
  });
  async function save() {
    try {
      for (const g of groups) {
        const ids = [...chosen.get(g.id)];
        if (!ids.length) continue;
        await approve(ctx, g.id, ids);
        done.push(...ids); chosen.get(g.id).clear();                  // si falla la siguiente clase, estos ya están
      }
      const names = new Map(groups.flatMap((g) => g.students.map((s) => [s.userId, nombre(s)])));
      dicho([...new Set(done)].map((id) => names.get(id)), clan);
      m.close();
    } catch (e) { if (e?.name !== 'AbortError') toast.error(e?.isNetwork ? 'No hay conexión: no se ha guardado.' : ctx.api.messageOf(e), { id: 'visto-bueno' }); }
  }
  paint();
  await m.closed;
  return done;
}

export function WaitingBox(ctx, { group, members, approved, removed, failed }) {
  hoja();
  const el = h('section.visto-caja', { hidden: true, tabindex: '-1', aria: { label: 'Esperan tu visto bueno' } });
  let open = false;                       // plegado, mientras no corra prisa
  let busy = false;

  /** Tras aprobar o quitar a uno, el foco pasa al siguiente. */
  function focusNext() {
    (el.hidden ? null : el.querySelector('[data-act="visto-uno"]') ?? el)?.focus({ preventScroll: true });
  }
  async function one(s) {
    if (busy) return;
    busy = true;
    try { await approve(ctx, group().id, [s.userId]); dicho([nombre(s)], group().clan); approved([s.userId]); focusNext(); } catch (e) { failed(e); } finally { busy = false; }
  }
  async function all() {
    const g = group(), done = await approveDialog(ctx, [{ ...g, students: waitingOf(members()) }]);
    if (done.length && !ctx.signal.aborted) { approved(done); focusNext(); }
  }
  async function out(s) {
    try {
      if (!await removeStudent(ctx, group().id, s)) return;
      toast.success(`${nombre(s)} ya no está en la clase.`, { icon: 'amigos', id: 'mcp-quitar' });
      removed(s); focusNext();
    } catch (e) { failed(e); }
  }
  const fila = (s) => h('li.visto__uno', cara(s), quien(s), h('span.visto__botones',
    Button({ label: 'Dar el visto bueno', icon: 'check', size: 'sm', variant: 'secondary', ariaLabel: `Dar el visto bueno a ${nombre(s)}`, dataset: { act: 'visto-uno' }, onClick: () => one(s) }),
    Button({ label: 'Quitar de la clase', size: 'sm', variant: 'ghost', ariaLabel: `Quitar a ${nombre(s)} de la clase`, dataset: { act: 'visto-quitar' }, onClick: () => out(s) })));

  function refresh() {
    const list = waitingOf(members()), write = control.messagesOn(), clan = group()?.clan === true, on = write || clan;
    el.hidden = !list.length;
    el.classList.toggle('es-tranquilo', !on);
    if (!list.length) { mount(el); return; }
    const cuerpo = [
      h('p', on ? `Hasta que se lo des no pueden ${[write && 'escribir con sus palabras', clan && 'estar en el clan de la clase'].filter(Boolean).join(' ni ')}. Todo lo demás de la clase ya lo tienen. Si no conoces a alguien, quítalo.`
        : 'Solo hace falta para que se escriban con sus palabras y para el clan de la clase, y las dos cosas están apagadas: no corre prisa. Al encender una de ellas podrás dárselo a todos a la vez.'),
      on && group()?.joinOpen ? h('p.visto__nota', icon('info', { size: 20 }), h('span', 'Cualquiera que tenga el código puede entrar. Cuando estén todos, cierra la entrada en «Ajustes».')) : null,
      h('ul.visto__lista', list.map(fila))];
    const todos = list.length > 1 ? Button({ label: `A todos (${list.length})`, icon: 'check', size: 'sm', variant: on ? 'primary' : 'secondary', ariaLabel: `Dar el visto bueno a todos: ${list.length}`, dataset: { act: 'visto-todos' }, onClick: all }) : null;
    if (on) { mount(el, h('div.visto__cabeza', h('h2', 'Esperan tu visto bueno', h('span.visto__n', String(list.length))), todos), cuerpo); return; }
    const plegado = h('details', { open, 'on:toggle': () => { open = plegado.open; } }, h('summary', `${plural(list.length, 'alumno', 'alumnos')} sin tu visto bueno`), h('div.visto', todos, cuerpo));
    mount(el, plegado);
  }
  return { el, refresh };
}
