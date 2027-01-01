// TriviGalaxia — MIS CLASES · PROFE · pestaña «Alumnos»: tabla (tarjetas en el móvil) con el «nombre en clase» editable en el
// sitio, última vez, semana y deberes; ficha y quitar. Datos: S.members (GET /api/groups/:id). Arriba, quién espera el visto bueno para
// escribir mensajes, quién lleva 3 deberes sin hacer y los grupos (./grupos.js); debajo, los últimos premios.

import { h, mount, fx, plural } from '/js/core/dom.js';
import { GROUPS } from '/shared/constants.js';
import { Button, EmptyState, IconButton, Segmented, glyph, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { printerIcon } from '/js/views/registro/codigo.js';
import { GiftHistory } from './profe-premios.js';
import { GroupsBox, IdleLine } from './grupos.js';
import { removeStudent } from './profe-visto-bueno.js';
import { Note, PctPill, StudentAvatar, actionFailed, lastSeen, nameOf } from './profe-comun.js';

const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
const byName = (a, b) => collator.compare(nameOf(a), nameOf(b));
/** Deberes de una persona: los de antes más los nuevos. */
const tasksOf = (m) => ({ total: m.homework.total + (m.assignments?.total ?? 0), done: m.homework.done + (m.assignments?.done ?? 0) });
const missing = (m) => { const { total, done } = tasksOf(m); return total - done; };
const SORTS = {
  name: { label: 'Por nombre', compare: byName },
  quiet: { label: 'Menos activos', compare: (a, b) => (a.lastPlayedDay ?? '').localeCompare(b.lastPlayedDay ?? '') || a.week.answers - b.week.answers || byName(a, b) },
  homework: { label: 'Deben más', compare: (a, b) => missing(b) - missing(a) || byName(a, b) },
};

export function StudentsTab({ ctx, id, S, membersChanged, WaitingList }) {
  const el = h('div.mcp-tab'), gifts = GiftHistory(ctx, id);
  const waiting = WaitingList();
  const groups = GroupsBox({ ctx, id, S }), idle = IdleLine({ ctx, id });
  gifts.load(); idle.load();
  let sort = 'name';
  const body = h('tbody', { role: 'rowgroup' });
  const cell = (className, label, ...content) => h('td', { class: className, role: 'cell', dataset: { label } }, content);

  /** «Nombre en clase»: se escribe y ya está (se guarda al salir del campo o con Intro, que pasa al siguiente alumno). */
  function aliasInput(member) {
    const input = h('input.mcp-alias__input', { type: 'text', value: member.alias ?? '', maxlength: GROUPS.aliasMax, placeholder: 'Poner nombre', autocomplete: 'off', spellcheck: 'false', aria: { label: `Nombre en clase de ${member.username}` } });
    const status = h('span.mcp-alias__status', { role: 'status' });
    const box = h('span.mcp-alias', input, status);
    const say = (state, node) => { box.dataset.state = state; mount(status, node); };
    async function save() {
      const alias = input.value.trim().replace(/\s+/g, ' ');
      if (alias === (member.alias ?? '')) { input.value = alias; say('', null); return true; }
      say('saving', h('span.sr-only', 'Guardando'));
      try {
        const res = await ctx.api.patch(`/groups/${id}/members/${member.userId}`, { alias: alias || null });
        Object.assign(member, res.member);
        input.value = member.alias ?? '';
        input.removeAttribute('aria-invalid');
        say('ok', [glyph('check'), h('span.sr-only', 'Guardado')]);
        nameChanged(member);
        return true;
      } catch (e) {
        if (e.details?.field === 'alias') { input.setAttribute('aria-invalid', 'true'); say('error', e.message); ctx.sfx.play('error'); } else { say('', null); actionFailed(ctx, e); }
        return false;
      }
    }
    input.addEventListener('change', save);
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape') { ev.stopPropagation(); input.value = member.alias ?? ''; input.removeAttribute('aria-invalid'); say('', null); }
      if (ev.key !== 'Enter') return;
      ev.preventDefault();
      const all = [...body.querySelectorAll('.mcp-alias__input')];
      (all[all.indexOf(input) + 1] ?? input).focus();            // perder el foco ya lanza «change» y guarda
      if (all.at(-1) === input) input.blur();
    });
    return box;
  }
  /** Los textos que llevan el nombre (accesibilidad) se ponen al día sin repintar la tabla, para no perder el foco. */
  function nameChanged(member) {
    const row = body.querySelector(`[data-id="${member.userId}"]`);
    row?.querySelector('[data-act="ficha"]')?.setAttribute('aria-label', `Ficha de ${nameOf(member)}`);
    row?.querySelector('[data-act="quitar"]')?.setAttribute('aria-label', `Quitar a ${nameOf(member)} de la clase`);
  }

  function row(member) {
    const { week } = member, homework = tasksOf(member);
    const link = `#/mis-clases/${id}/alumno/${member.userId}`;
    const tr = h('tr.mcp-st', { role: 'row', dataset: { id: member.userId } },
      h('th.mcp-st__who', { scope: 'row', role: 'rowheader' }, h('a', { href: link, dataset: { focusKey: `alumno-${member.userId}` } }, StudentAvatar(member), h('span.mcp-who', h('b.mcp-who__name', member.username), h('span.mcp-who__user', `Nivel ${member.level}`)))),
      cell('mcp-st__alias', 'Nombre en clase', aliasInput(member)),
      cell('mcp-st__last', 'Última vez', lastSeen(member.lastPlayedDay)),
      cell('mcp-st__week', 'Esta semana', week.answers ? [PctPill(week.accuracy, { few: week.answers < GROUPS.minAnswersForTopic }), h('span.mcp-st__small', plural(week.answers, 'respuesta', 'respuestas'))] : h('span.mcp-st__small', 'Sin jugar')),
      cell('mcp-st__hw', 'Deberes', homework.total ? h('span', { class: ['mcp-st__hwn', missing(member) ? 'is-missing' : 'is-done'] }, icon(missing(member) ? 'reloj' : 'check', { size: 18 }), h('b.t-num', `${homework.done}/${homework.total}`)) : h('span.mcp-st__small', '–')),
      cell('mcp-st__act', '', h('div',
        Button({ label: 'Ficha', icon: 'ojo', size: 'sm', variant: 'secondary', href: link, ariaLabel: `Ficha de ${nameOf(member)}`, dataset: { act: 'ficha' } }),
        IconButton({ icon: 'borrar', label: `Quitar a ${nameOf(member)} de la clase`, size: 'sm', round: true, dataset: { act: 'quitar' }, onClick: () => remove(member, tr) }))));
    return tr;
  }

  async function remove(member, tr) {
    try { if (!await removeStudent(ctx, id, member)) return; } catch (e) { actionFailed(ctx, e); return; }
    S.members = S.members.filter((m) => m !== member);
    toast.success(`${nameOf(member)} ya no está en la clase.`, { icon: 'amigos', id: 'mcp-quitar' });
    await fx.popOut(tr);
    tr.remove();
    membersChanged();
    if (!S.members.length) refresh();
  }

  const paintRows = () => mount(body, [...S.members].sort(SORTS[sort].compare).map(row));

  function refresh() {
    waiting.refresh();
    if (!S.members.length) {
      mount(el, EmptyState({ guide: 'lumi', kind: 'amigos', size: 170, title: 'Aún no ha entrado nadie', text: 'Enseña el código de arriba o crea tú sus cuentas. En cuanto haya alguien, aparecerá aquí.' }), gifts.el);
      return;
    }
    const head = ['Alumno', 'Nombre en clase', 'Última vez', 'Esta semana', 'Deberes', ''].map((text) => h('th', { scope: 'col', role: 'columnheader' }, text || h('span.sr-only', 'Acciones')));
    groups.refresh();
    mount(el, waiting.el, idle.el, groups.el, h('h2.mcp-block__title', 'Todos'),
      h('div.mcp-tools',
        Note('escudo', h('b', '«Nombre en clase»: '), 'solo lo ves tú. Pon el nombre de pila o el número de lista, sin apellidos.'),
        Button({ label: 'Crear cuentas', icon: 'anadir', variant: 'secondary', size: 'sm', href: `#/adultos?seccion=cuentas&clase=${id}&crear=1`, title: 'Las de varios alumnos de una vez, en la Zona de adultos', dataset: { act: 'crear-cuentas' } }),
        Button({ label: 'Usuarios y contraseñas', icon: printerIcon(), variant: 'secondary', size: 'sm', href: `#/adultos?seccion=cuentas&clase=${id}`, title: 'Verlos o imprimir tarjetas, en la Zona de adultos', dataset: { act: 'claves' } }),
        Segmented({ size: 'sm', label: 'Orden de los alumnos', value: sort, options: Object.entries(SORTS).map(([value, s]) => ({ value, label: s.label })), onChange: (v) => { sort = v; paintRows(); } })),
      h('table.mcp-table', { role: 'table', aria: { label: 'Alumnos de la clase' } }, h('thead', { role: 'rowgroup' }, h('tr', { role: 'row' }, head)), body),
      gifts.el);
    paintRows();
  }
  /** ¿Está escribiendo un nombre? Repintar la tabla se lo quitaría de las manos. */
  const typing = () => body.contains(document.activeElement) && document.activeElement.matches('input');
  return { el, gifts, refresh, setGroups: groups.set, refreshWaiting: () => waiting.refresh(), refreshSoft: () => (typing() ? waiting.refresh() : refresh()) };
}
