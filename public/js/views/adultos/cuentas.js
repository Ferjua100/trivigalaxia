// TriviGalaxia — zona de adultos · CUENTAS (decisión del dueño; docs/API.md §17.2).
//
//   const cuentas = Cuentas(ctx, zona);   (.load() al mostrarla)
//
//   Lista de TODAS las cuentas de alumno de este juego (las de profe no salen) con avatar, apodo, curso, nivel, fecha
//   de alta y última partida: GET /adults/accounts (buscador con espera, filtro por curso, orden y páginas).
//   Selección múltiple (también «todas las de esta página») y «Borrar seleccionadas…» con confirmación seria: el diálogo
//   enseña cuántas y cuáles y pide escribir BORRAR → POST /adults/accounts/delete (el mismo borrado completo que
//   «Borrar la cuenta»). La propia cuenta sale marcada y no se puede seleccionar.
//   «Contraseña nueva» en cada alumno (adultos/clave.js). Si se llega con `zona.wantedAccount` (#/adultos?seccion=cuentas&alumno=…,
//   desde la ficha de «Mis clases»), se busca esa cuenta y se abre su contraseña nueva.

import { h, fx, fmtNumber, plural } from '/js/core/dom.js';
import { Panel, Button, LinkButton, TextField, Segmented, EmptyState, openModal, toast } from '/js/ui/index.js';
import { glyph } from '/js/ui/glyphs.js';
import { avatarEl, icon } from '/js/art/index.js';
import { openPasswordDialog } from './clave.js';
import { SecHead, failBox, loadingBox, fmtDate, gradeName } from './comun.js';

const PAGE_SIZE = 25;
const MAX_DELETE = 50;                 // lo que admite el servidor en una sola petición
const CONFIRM_WORD = 'BORRAR';
const SORTS = [
  { value: 'name', label: 'Apodo', dir: 'asc' },
  { value: 'createdAt', label: 'Alta', dir: 'desc' },
  { value: 'lastPlayedAt', label: 'Última partida', dir: 'desc' },
  { value: 'level', label: 'Nivel', dir: 'desc' },
  { value: 'grade', label: 'Curso', dir: 'asc' },
];

/** «hace 3 días», «hoy», «nunca». */
function lastPlayed(iso) {
  if (!iso) return 'Todavía no ha jugado';
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  if (days <= 0) return 'Hoy';
  if (days === 1) return 'Ayer';
  if (days < 30) return `Hace ${days} días`;
  return shortDate(iso);
}
/** «22 dic 2026»: cabe en la tabla. */
const SHORT = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Madrid' });
const shortDate = (iso) => SHORT.format(new Date(iso)).replace(/\./g, '');

/** Casilla grande (mismo estilo que «Lo he guardado» del registro). */
function CheckBox({ label, checked = false, disabled = false, onChange, className }) {
  const input = h('input', { type: 'checkbox', checked, disabled, aria: { label } });
  const el = h('label', { class: ['adultos-check', className, { 'is-disabled': disabled }] }, input, h('span.adultos-check__box', glyph('check')));
  input.addEventListener('change', () => onChange?.(input.checked));
  el.input = input;
  el.set = (v, indeterminate = false) => { input.checked = !!v; input.indeterminate = indeterminate; };
  return el;
}

export function Cuentas(ctx, z) {
  let wanted = z.wantedAccount ?? '';           // el alumno al que se venía
  const state = { q: wanted, grade: null, sort: 'name', dir: 'asc', page: 1 };
  /** Seleccionadas (de cualquier página): id → { id, username, avatar, grade, level }. */
  const selected = new Map();
  let data = null, reqId = 0, searchTimer = 0;

  const body = h('div.adultos-sec__body.adultos-cuentas');
  const el = h('section.adultos-sec', SecHead({
    icon: 'clase', title: 'Cuentas de alumno',
    text: 'Todas las cuentas de alumno de este juego (las de profe no salen aquí). Puedes ponerle una contraseña nueva a quien la haya olvidado y borrar las que ya no se usan al acabar el curso.',
  }), body);

  /* ---------------- herramientas: buscar, curso y orden ---------------- */
  const search = TextField({
    ariaLabel: 'Buscar por apodo', name: 'buscar-cuenta', value: state.q, icon: 'buscar', placeholder: 'Buscar por apodo', maxLength: 40, class: 'adultos-cuentas__search',
    onInput: (v) => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { state.q = v.trim(); state.page = 1; fetchPage(); }, 320); },
    onEnter: (v) => { clearTimeout(searchTimer); state.q = v.trim(); state.page = 1; fetchPage(); },
  });
  ctx.onCleanup(() => clearTimeout(searchTimer));
  const gradeSel = Segmented({
    label: 'Curso', size: 'sm', value: 0,
    options: [{ value: 0, label: 'Todos' }, ...[1, 2, 3, 4, 5, 6].map((g) => ({ value: g, label: `${g}.º` }))],
    onChange: (g) => { state.grade = g || null; state.page = 1; fetchPage(); },
  });
  const sortSel = Segmented({
    label: 'Ordenar por', size: 'sm', value: state.sort, options: SORTS.map((s) => ({ value: s.value, label: s.label })),
    onChange: (v) => { state.sort = v; state.dir = SORTS.find((s) => s.value === v)?.dir ?? 'asc'; state.page = 1; fetchPage(); },
  });
  const dirBtn = Button({
    label: 'A-Z', icon: 'flecha-abajo', variant: 'ghost', size: 'sm', class: 'adultos-cuentas__dir',
    onClick: () => { state.dir = state.dir === 'asc' ? 'desc' : 'asc'; state.page = 1; fetchPage(); },
  });
  const tools = Panel({ pad: 'md', class: 'adultos-cuentas__tools' },
    h('div.adultos-cuentas__row', search, h('div.adultos-cuentas__filter', h('span.adultos-mini-title', 'Curso'), gradeSel)),
    h('div.adultos-cuentas__filter', h('span.adultos-mini-title', 'Ordenar por'), h('div.adultos-cuentas__sort', sortSel, dirBtn)));

  /* ---------------- barra de selección ---------------- */
  const pageCheck = CheckBox({ label: 'Seleccionar todas las de esta página', className: 'adultos-check--page', onChange: (on) => selectPage(on) });
  const selInfo = h('p.adultos-cuentas__selinfo', { role: 'status', aria: { live: 'polite' } });
  const clearBtn = LinkButton({ label: 'Quitar la selección', onClick: () => { selected.clear(); paintRows(); } });
  const deleteBtn = Button({ label: 'Borrar seleccionadas…', icon: 'borrar', variant: 'danger', onClick: () => { confirmDelete(); } });
  const bar = h('div.adultos-cuentas__bar', h('div.adultos-cuentas__barleft', pageCheck, selInfo, clearBtn), deleteBtn);

  const summary = h('p.adultos-cuentas__summary', { role: 'status' });
  const list = h('div.adultos-cuentas__list', { role: 'list', aria: { label: 'Cuentas de alumno' } });
  const pager = h('nav.adultos-cuentas__pager', { aria: { label: 'Páginas de cuentas' } });
  const results = h('div.adultos-cuentas__results', summary, bar, list, pager);

  el.load = async () => {
    if (!body.firstChild) body.replaceChildren(tools, results);
    paintDir();
    await fetchPage({ skeleton: !data });
  };

  function paintDir() {
    const asc = state.dir === 'asc';
    const labels = { name: ['A-Z', 'Z-A'], createdAt: ['Antiguas', 'Recientes'], lastPlayedAt: ['Hace más', 'Recientes'], level: ['Menor', 'Mayor'], grade: ['1.º → 6.º', '6.º → 1.º'] }[state.sort] ?? ['Asc.', 'Desc.'];
    dirBtn.setLabel(asc ? labels[0] : labels[1]);
    dirBtn.setIcon(asc ? 'flecha-abajo' : 'flecha-arriba');
    dirBtn.setAttribute('aria-label', `Orden: ${asc ? labels[0] : labels[1]}. Pulsa para invertirlo.`);
  }

  async function fetchPage({ skeleton = false } = {}) {
    paintDir();
    const id = ++reqId;
    if (skeleton) list.replaceChildren(loadingBox(5, { label: 'Cargando las cuentas' }));
    else results.classList.add('is-loading');
    try {
      const query = { q: state.q || undefined, grade: state.grade ?? undefined, sort: state.sort, dir: state.dir, page: state.page, pageSize: PAGE_SIZE };
      const res = await z.adult.get('/adults/accounts', { query });
      if (id !== reqId) return;
      data = res;
      state.page = res.page;
      paint();
      openWanted();
    } catch (e) {
      if (id !== reqId || e?.name === 'AbortError' || ctx.api.is(e, 'unauthorized')) return;
      list.replaceChildren(failBox(ctx, e, () => fetchPage({ skeleton: true })));
      summary.textContent = ''; pager.replaceChildren();
    } finally { if (id === reqId) results.classList.remove('is-loading'); }
  }

  /** Se venía a por un alumno concreto: su contraseña nueva se abre sola, una vez. */
  function openWanted() {
    const a = wanted ? data.accounts.find((x) => x.username.toLowerCase() === wanted.toLowerCase()) : null;
    if (!wanted) return;
    wanted = '';
    if (a && canReset(a)) newPassword(a);
    else if (a) toast.info('Esta cuenta cambia su contraseña ella misma, en Ajustes.', { id: 'adultos-cuentas' });
  }
  const canReset = (a) => !a.self && !a.protected;
  const newPassword = (a) => openPasswordDialog(ctx, z, a);

  function paint() {
    const { total, totalStudents, page, pages } = data;
    const filtered = state.q || state.grade;
    summary.replaceChildren(
      h('b', plural(totalStudents, 'cuenta de alumno', 'cuentas de alumno')), ' en este juego',
      ...(filtered ? [' · ', h('b', fmtNumber(total)), ` ${total === 1 ? 'coincide' : 'coinciden'} con la búsqueda`] : []));
    paintRows();
    pager.replaceChildren();
    if (pages > 1) {
      const prev = Button({ label: 'Anterior', icon: 'flecha-atras', variant: 'secondary', size: 'sm', disabled: page <= 1, onClick: () => { state.page = page - 1; fetchPage(); } });
      const next = Button({ label: 'Siguiente', iconRight: 'flecha-derecha', variant: 'secondary', size: 'sm', disabled: page >= pages, onClick: () => { state.page = page + 1; fetchPage(); } });
      pager.append(prev, h('span.adultos-cuentas__page.t-num', `Página ${page} de ${pages}`), next);
    }
  }

  function paintRows() {
    const accounts = data?.accounts ?? [];
    if (!accounts.length) {
      list.replaceChildren(EmptyState({
        kind: 'amigos', size: 150, class: 'adultos-cuentas__empty',
        title: state.q || state.grade ? 'Ninguna cuenta coincide' : 'Todavía no hay cuentas de alumno',
        text: state.q || state.grade ? 'Prueba con otra parte del apodo o con otro curso.' : 'Cuando los alumnos creen su jugador, aparecerán aquí.',
      }));
    } else {
      list.replaceChildren(h('div.adultos-cuentas__head', { aria: { hidden: 'true' } },
        h('span'), h('span', 'Alumno'), h('span', 'Curso'), h('span', 'Nivel'), h('span', 'Alta'), h('span', 'Última partida'), h('span')),
      ...accounts.map(row));
    }
    paintSelection();
  }

  function row(a) {
    const on = selected.has(a.id);
    const check = a.self
      ? h('span.adultos-check.is-disabled', { title: 'Es la cuenta con la que has entrado' }, h('span.adultos-check__box', icon('candado', { size: 18 })))
      : CheckBox({ label: `Seleccionar a ${a.username}`, checked: on, onChange: (v) => { if (v) selected.set(a.id, a); else selected.delete(a.id); r.classList.toggle('is-selected', v); paintSelection(); } });
    const r = h('div', { class: ['adultos-cuenta', { 'is-selected': on, 'is-self': a.self }], role: 'listitem' },
      h('span.adultos-cuenta__check', check),
      h('span.adultos-cuenta__who',
        h('span.adultos-cuenta__avatar', avatarEl(a.avatar, { size: 46, frame: a.frame })),
        h('span.adultos-cuenta__name', a.username, a.self ? h('span.adultos-cuenta__self', 'Esta cuenta') : null)),
      h('span.adultos-cuenta__cell', h('span.adultos-cuenta__lbl', 'Curso'), gradeName(a.grade).replace(' de primaria', '')),
      h('span.adultos-cuenta__cell', h('span.adultos-cuenta__lbl', 'Nivel'), h('b.t-num', fmtNumber(a.level))),
      h('span.adultos-cuenta__cell', h('span.adultos-cuenta__lbl', 'Alta'), h('span', { title: fmtDate(a.createdAt) }, shortDate(a.createdAt))),
      h('span', { class: ['adultos-cuenta__cell', { 'is-never': !a.lastPlayedAt }] }, h('span.adultos-cuenta__lbl', 'Última partida'), lastPlayed(a.lastPlayedAt)),
      h('span.adultos-cuenta__act', canReset(a) ? Button({ label: 'Contraseña', icon: 'candado', variant: 'secondary', size: 'sm', title: 'Poner una contraseña nueva', ariaLabel: `Contraseña nueva para ${a.username}`, dataset: { act: 'clave' }, onClick: () => newPassword(a) }) : null));
    if (!a.self) r.addEventListener('click', (e) => { if (!e.target.closest('label, button, a')) check.input.click(); });
    return r;
  }

  function selectPage(on) {
    for (const a of data?.accounts ?? []) {
      if (a.self) continue;
      if (on) selected.set(a.id, a); else selected.delete(a.id);
    }
    paintRows();
  }

  function paintSelection() {
    const n = selected.size;
    const page = (data?.accounts ?? []).filter((a) => !a.self);
    const onPage = page.filter((a) => selected.has(a.id)).length;
    pageCheck.set(page.length > 0 && onPage === page.length, onPage > 0 && onPage < page.length);
    pageCheck.input.disabled = page.length === 0;
    selInfo.textContent = n ? `${plural(n, 'cuenta seleccionada', 'cuentas seleccionadas')}${n > onPage ? ' (también de otras páginas)' : ''}` : 'Ninguna seleccionada';
    clearBtn.hidden = n === 0;
    deleteBtn.disabled = n === 0;
    deleteBtn.setLabel(n ? `Borrar ${plural(n, 'seleccionada', 'seleccionadas')}…` : 'Borrar seleccionadas…');
    bar.classList.toggle('has-selection', n > 0);
  }

  /* ---------------- borrar ---------------- */
  async function confirmDelete() {
    const chosen = [...selected.values()];
    if (!chosen.length) return;
    if (chosen.length > MAX_DELETE) { toast.warn(`Se pueden borrar como mucho ${MAX_DELETE} cuentas de una vez. Quita algunas de la selección.`, { id: 'adultos-cuentas' }); return; }
    const word = TextField({ label: `Para confirmar, escribe ${CONFIRM_WORD}`, name: 'confirmar-borrado', autocomplete: 'off', maxLength: 20, placeholder: CONFIRM_WORD,
      transform: (v) => v.toUpperCase(), onEnter: () => go.press() });
    const go = Button({
      label: `Borrar ${plural(chosen.length, 'cuenta', 'cuentas')} para siempre`, icon: 'borrar', variant: 'danger',
      onClick: async () => {
        if (word.value.trim() !== CONFIRM_WORD) { word.setError(`Escribe ${CONFIRM_WORD} (en mayúsculas) para confirmar.`); word.focus(); return; }
        go.disabled = true;
        try {
          const res = await z.adult.post('/adults/accounts/delete', { userIds: chosen.map((a) => a.id), confirm: CONFIRM_WORD }, { timeout: 30000 });
          m.close(res);
        } catch (e) {
          go.disabled = false;
          if (e?.name === 'AbortError') return;
          if (e.details?.reason === 'teacher') toast.error('Alguna de las cuentas es ahora de profe y no se puede borrar desde aquí. Vuelve a cargar la lista.', { id: 'adultos-cuentas' });
          else toast.error(ctx.api.messageOf(e), { id: 'adultos-cuentas' });
        }
      },
    });
    const m = openModal({
      title: `¿Borrar ${plural(chosen.length, 'cuenta', 'cuentas')} para siempre?`, size: 'md', align: 'left', class: 'adultos-del adultos-cuentas-del',
      hero: h('span.adultos-del__hero', icon('borrar', { size: 60 })),
      content: [
        h('p', 'Se borrará ', h('b', 'todo'), ' de estas cuentas: progreso, monedas, planetas, amigos, paquetes propios y estadísticas. Se cerrarán sus sesiones abiertas y sus apodos quedarán libres. ', h('b', 'No se puede deshacer.')),
        h('ul.adultos-cuentas-del__list', { aria: { label: 'Cuentas que se borrarán' } }, chosen.map((a) => h('li', avatarEl(a.avatar, { size: 30, frame: a.frame }), h('b', a.username), h('span', ` · ${gradeName(a.grade)} · nivel ${a.level}`)))),
        word,
      ],
      actions: [Button({ label: 'Cancelar', variant: 'ghost', onClick: () => m.close(null) }), go],
    });
    queueMicrotask(() => word.focus());
    const res = await m.closed;
    if (!res?.ok) return;
    for (const id of [...res.deletedIds, ...res.notFound]) selected.delete(id);
    ctx.sfx.play('whoosh');
    toast.success(`${res.deleted === 1 ? 'Se ha borrado 1 cuenta' : `Se han borrado ${res.deleted} cuentas`} de alumno.`, { id: 'adultos-cuentas' });
    await fetchPage();
    fx.popIn(summary, { duration: 300 });
  }

  return el;
}
