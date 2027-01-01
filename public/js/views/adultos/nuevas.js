// TriviGalaxia — zona de adultos · CUENTAS · «Crear cuentas»: las de toda una clase de una vez (docs/CONTROL.md §1.5 bis).
//
//   const made = await openNewAccounts(ctx, zona, { groups, groupId })    { groupId, userIds } o null si no se ha creado ninguna
//
//   1. Se elige la clase y se pega la lista: un nombre por línea, o copiada de una hoja de cálculo.
//   2. Se repasa: nombre, usuario y contraseña de cada uno, que se pueden cambiar. Los avisos los da el servidor
//      (POST /adults/accounts/new/check), al pegar y cada vez que se retoca una casilla. Hasta aquí no se ha guardado nada.
//   «Crear N cuentas» → POST /adults/accounts/new: todas o ninguna. Repetirlo no las duplica. Las tarjetas las abre cuentas.js.

import { h, mount, plural } from '/js/core/dom.js';
import { GROUPS } from '/shared/constants.js';
import { Button, EmptyState, IconButton, Segmented, openModal, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { gradeName } from './comun.js';

const CREATE_TIMEOUT = 180_000;           // como las tarjetas: calcular 60 contraseñas en un servidor modesto puede tardar
const FIELDS = [['alias', 'Nombre en clase'], ['username', 'Usuario'], ['password', 'Contraseña']];

/** @param {{ groups: Array<{ id, name, grade, memberCount }>, groupId?: number|null }} o las clases de «Mis clases» de este profe */
export function openNewAccounts(ctx, z, { groups, groupId = null }) {
  let group = groups.find((g) => g.id === groupId) ?? (groups.length === 1 ? groups[0] : null);
  let grade = null, text = '', rows = [], skipped = [], turn = 0, busy = false, creating = null;
  const m = openModal({ title: 'Crear las cuentas de una clase', size: 'xl', align: 'left', class: 'adultos-nuevas', dismissible: false, closeButton: true });      // un clic fuera no tira lo escrito
  const cancel = () => Button({ label: 'Cancelar', variant: 'ghost', onClick: () => m.close(null) });
  const note = () => h('p.adultos-cards__error', { role: 'alert', hidden: true });
  const say = (el, message) => { el.hidden = !message; mount(el, message ? [icon('info', { size: 24 }), h('span', message)] : null); if (message) el.scrollIntoView({ block: 'nearest' }); };
  const messageOf = (e) => (e?.isNetwork ? 'Se ha cortado la conexión. Vuelve a pulsar: si ya estaban creadas, no se crean otra vez.' : ctx.api.messageOf(e));

  /* ---------------- 1. la clase y la lista ---------------- */
  function paste() {
    const error = note();
    const select = h('select.adultos-select', { aria: { label: 'Clase' }, dataset: { act: 'clase-nuevas' } },
      group ? null : h('option', { value: '' }, 'Elige la clase'), groups.map((g) => h('option', { value: String(g.id), selected: g === group }, `${g.name} (${g.memberCount})`)));
    const gradeBox = h('div.adultos-nuevas__campo');
    const paintGrade = () => mount(gradeBox, h('span.adultos-mini-title', 'Curso'), !group ? h('p', 'El de la clase.') : group.grade ? h('p', gradeName(group.grade)) : Segmented({
      size: 'sm', label: 'Curso', value: grade, options: [1, 2, 3, 4, 5, 6].map((g) => ({ value: g, label: `${g}.º` })), onChange: (g) => { grade = g; say(error, null); },
    }));
    select.addEventListener('change', () => { group = groups.find((g) => String(g.id) === select.value) ?? null; paintGrade(); say(error, null); });
    const area = h('textarea.adultos-nuevas__lista', { rows: 9, spellcheck: 'false', autocomplete: 'off', maxlength: 10_000, aria: { label: 'Nombres de los alumnos, uno por línea' }, attrs: { 'data-autofocus': '' }, placeholder: 'Lucía\nHugo\nAna María\n…' });
    area.value = text;
    const next = Button({
      label: 'Siguiente', iconRight: 'flecha-derecha', dataset: { act: 'revisar' },
      onClick: async () => {
        text = area.value;
        if (!group) { say(error, 'Elige la clase en la que van a estar.'); select.focus(); return; }
        if (!group.grade && !grade) { say(error, 'Elige el curso: esta clase no lo tiene puesto.'); return; }
        if (!text.trim()) { say(error, 'Escribe o pega los nombres, uno en cada línea.'); area.focus(); return; }
        next.setLoading(true);
        try {
          const res = await z.adult.post('/adults/accounts/new/check', { groupId: group.id, text });
          const before = [...rows], again = rows.length > 0;          // se ha vuelto atrás: lo que ya se había retocado se conserva
          rows = res.accounts.map((row) => { const at = before.findIndex((r) => r.alias === row.alias), old = at < 0 ? null : before.splice(at, 1)[0]; return old ? { ...row, username: old.username, password: old.password } : row; });
          skipped = res.skipped;
          if (m.isOpen) check(again);
        } catch (e) { if (e?.name !== 'AbortError') say(error, ctx.api.messageOf(e)); } finally { next.setLoading(false); }
      },
    });
    paintGrade();
    m.setTitle('Crear las cuentas de una clase');
    m.setContent(h('div.adultos-nuevas__paso', error,
      h('div.adultos-nuevas__dos',
        h('div.adultos-nuevas__lado',
          h('label.adultos-nuevas__campo', h('span.adultos-mini-title', 'Clase'), select), gradeBox,
          h('ul.adultos-nuevas__notas',
            h('li', icon('editar', { size: 22 }), h('span', h('b', 'Un nombre por línea.'), ' También vale copiar la columna de una hoja de cálculo.')),
            h('li', icon('escudo', { size: 22 }), h('span', h('b', 'Mejor sin apellidos.'), ' Con el nombre de pila o un apodo basta.')),
            h('li', icon('ojo', { size: 22 }), h('span', 'Antes de crear nada verás el usuario y la contraseña de cada uno.')))),
        h('div.adultos-nuevas__campo', h('span.adultos-mini-title', 'Nombres'), area))));
    m.setActions([cancel(), next]);
    (group ? area : select).focus({ preventScroll: true });
  }

  /* ---------------- 2. repasar ---------------- */
  function check(again = false) {
    const error = note(), summary = h('div.adultos-nuevas__resumen', { role: 'status' }), list = h('div.adultos-nuevas__filas', { role: 'list', aria: { label: 'Cuentas que se van a crear' } });
    const go = Button({ label: 'Crear', icon: 'check', dataset: { act: 'crear-cuentas' }, onClick: create });
    const back = Button({ label: 'Atrás', icon: 'flecha-atras', variant: 'ghost', dataset: { act: 'volver-lista' }, onClick: () => { text = rows.map((r) => r.alias).join('\n'); paste(); } });
    const errorsIn = () => rows.filter((r) => r.issues.some((i) => i.level === 'error'));

    function paintSummary() {
      const wrong = errorsIn().length, long = rows.filter((r) => r.short).length;
      mount(summary,
        h('p', h('b', plural(rows.length, 'cuenta', 'cuentas')), ` para ${group.name} · ${gradeName(group.grade ?? grade)}. Puedes cambiar lo que quieras.`),
        wrong ? h('p.is-mal', icon('info', { size: 20 }), h('span', `Hay que corregir ${wrong === 1 ? 'una fila' : `${wrong} filas`}.`)) : null,
        skipped.length ? h('p', icon('info', { size: 20 }), h('span', `Ya ${skipped.length === 1 ? 'está' : 'están'} en la clase y no se ${skipped.length === 1 ? 'crea' : 'crean'} otra vez: `, h('b', skipped.join(', ')), '.')) : null,
        long ? Button({ label: `Quitar los apellidos (${long})`, icon: 'escudo', variant: 'secondary', size: 'sm', dataset: { act: 'quitar-apellidos' }, onClick: () => { for (const r of rows) if (r.short) r.alias = r.short; paintRows(); recheck(); } }) : null);
      go.setLabel(`Crear ${plural(rows.length, 'cuenta', 'cuentas')}`);
      go.setDisabled(!rows.length);
    }

    /** Los avisos de una fila, sin tocar las casillas: se puede seguir escribiendo mientras llegan. */
    function paintIssues(row) {
      for (const [field] of FIELDS) {
        const level = row.issues.find((i) => i.field === field)?.level, input = row.inputs[field];
        input.classList.toggle('es-mal', level === 'error');
        input.classList.toggle('es-ojo', level === 'warn');
        if (level === 'error') input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
        if (document.activeElement !== input) input.value = row[field];
      }
      mount(row.says, row.issues.map((i) => h('span', { class: i.level === 'error' ? 'is-mal' : 'is-ojo' }, i.message)));
      row.says.hidden = !row.issues.length;
    }
    function Row(row, i) {
      row.inputs = Object.fromEntries(FIELDS.map(([field, label]) => {
        const input = h('input', { class: ['adultos-nuevas__in', `is-${field}`], type: 'text', value: row[field], maxlength: { alias: 200, username: 40, password: 65 }[field], autocomplete: 'off', autocapitalize: field === 'alias' ? 'words' : 'none', spellcheck: 'false', aria: { label: `${label}, fila ${i + 1}`, describedby: `nueva-${i}` }, dataset: { field } });
        input.addEventListener('input', () => { row[field] = input.value; });
        input.addEventListener('change', () => { row[field] = input.value.trim(); recheck(); });
        input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); (rows[rows.indexOf(row) + 1]?.inputs[field] ?? go).focus(); } });
        return [field, input];
      }));
      row.says = h('p.adultos-nuevas__avisos', { id: `nueva-${i}`, hidden: true });
      const el = h('div.adultos-nuevas__fila', { role: 'listitem' }, h('span.adultos-nuevas__num.t-num', String(i + 1)), FIELDS.map(([field]) => row.inputs[field]),
        IconButton({ icon: 'close', label: `Quitar a ${row.alias} de la lista`, size: 'sm', round: true, variant: 'ghost', dataset: { act: 'quitar-fila' }, onClick: () => { const at = rows.indexOf(row); rows.splice(at, 1); if (!rows.length) { text = ''; paste(); return; } paintRows(); recheck(); rows[Math.min(at, rows.length - 1)].inputs.alias.focus(); } }),
        row.says);
      paintIssues(row);
      return el;
    }
    function paintRows() {
      mount(list, h('div.adultos-nuevas__cab', { aria: { hidden: 'true' } }, h('span'), FIELDS.map(([, label]) => h('span', label)), h('span')), rows.map(Row));
      paintSummary();
    }
    const sent = () => rows.map(({ alias, username, password }) => ({ alias: alias.trim(), username: username.trim(), password: password.trim() }));
    /** Lo que se ha cambiado vuelve a pasar por el servidor. Solo cuenta la última respuesta. */
    async function recheck() {
      const mine = ++turn;
      paintSummary();
      try {
        const res = await z.adult.post('/adults/accounts/new/check', { groupId: group.id, accounts: sent() });
        if (mine !== turn || !m.isOpen) return;
        res.accounts.forEach((fresh, i) => {
          const row = rows[i];
          for (const [field] of FIELDS) if (!row[field].trim()) row[field] = fresh[field];      // lo que se dejó vacío; lo escrito no se toca
          Object.assign(row, { short: fresh.short, issues: fresh.issues });
          paintIssues(row);
        });
        say(error, null);
        paintSummary();
      } catch (e) { if (e?.name !== 'AbortError' && mine === turn) say(error, messageOf(e)); }
    }
    async function create() {
      if (busy) return;
      busy = true; go.setLoading(true); back.disabled = true;
      list.inert = true;
      try {
        await recheck();                             // lo último que se ha escrito, aunque no se haya salido de la casilla
        const wrong = errorsIn()[0];
        if (wrong) { list.inert = false; wrong.inputs[wrong.issues.find((i) => i.level === 'error').field].focus(); ctx.sfx.play('error'); return; }
        if (!error.hidden || !m.isOpen) return;
        creating = z.adult.post('/adults/accounts/new', { groupId: group.id, grade: group.grade ?? grade, accounts: sent() }, { timeout: CREATE_TIMEOUT }).then(({ userIds }) => ({ groupId: group.id, userIds }));
        const made = await creating;
        ctx.sfx.play('unlock');
        m.close(made);
      } catch (e) {
        if (e?.name === 'AbortError') return;
        if (!m.isOpen) toast.error(ctx.api.messageOf(e), { id: 'adultos-cuentas' });
        else if (e.details?.reason === 'accounts') await recheck(); else say(error, messageOf(e));      // alguien ha cogido un usuario mientras tanto
      } finally { busy = false; go.setLoading(false); back.disabled = false; list.inert = false; }
    }

    m.setTitle('Repasa antes de crear');
    m.setContent(h('div.adultos-nuevas__paso', error, summary, list));
    m.setActions([cancel(), back, go]);
    paintRows();
    if (again) recheck();
    (rows.find((r) => r.issues.some((i) => i.level === 'error'))?.inputs.alias ?? go).focus({ preventScroll: true });
  }

  if (groups.length) paste();
  else {
    m.setContent(EmptyState({ guide: 'lumi', size: 130, title: 'Primero, crea la clase', text: `Las cuentas nacen ya dentro de una clase tuya (hasta ${GROUPS.maxMembers} alumnos). Créala en «Mis clases» y allí tendrás «Crear sus cuentas».` }));
    m.setActions([cancel(), Button({ label: 'Ir a Mis clases', icon: 'clase', dataset: { act: 'ir-clases' }, onClick: () => { m.close(null); ctx.navigate('/mis-clases'); } })]);
  }
  return m.closed.then((made) => made ?? creating).catch(() => null);      // cerrada mientras se creaban: se crean igual, y hay que enseñarlas
}
