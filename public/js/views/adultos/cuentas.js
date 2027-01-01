// TriviGalaxia — zona de adultos · CUENTAS (decisión del dueño; docs/API.md §17.2).
//
//   const cuentas = Cuentas(ctx, zona);   (.load() al mostrarla)
//
//   Lista de TODAS las cuentas de alumno de este juego (las de profe no salen) con avatar, usuario, curso, nivel, fecha
//   de alta y última partida: GET /adults/accounts (buscador por usuario o por nombre en clase, filtro por curso y por clase de «Mis clases», orden y páginas).
//   De cada alumno, «Usuario» y «Contraseña»: si la puso un adulto, puntos y «Ver» (POST /adults/accounts/passwords/view; se
//   oculta sola a los HIDE_MS, al salir de la sección o al caducar la sesión de adulto); si no, «La eligió el alumno».
//   Con alumnos marcados, «Tarjetas de acceso» (adultos/tarjetas.js).
//   Selección múltiple (también «todas las de esta página») y «Borrar…» con confirmación seria: el diálogo
//   enseña cuántas y cuáles y pide escribir BORRAR → POST /adults/accounts/delete (el mismo borrado completo que
//   «Borrar la cuenta»). La propia cuenta sale marcada y no se puede seleccionar.
//   «Contraseña nueva» en cada alumno (adultos/clave.js). Si se llega con `zona.wantedAccount` (#/adultos?seccion=cuentas&alumno=…,
//   desde la ficha de «Mis clases»), se busca esa cuenta y se enseña su contraseña o, si no se puede ver, se abre la contraseña
//   nueva. Con `zona.wantedGroup` (…&clase=…), la lista sale ya con esa clase.
//   «Crear cuentas» (solo profes; adultos/nuevas.js): las de toda una clase. Al acabar, la lista sale con esa clase, las nuevas
//   marcadas y sus tarjetas abiertas. Con `zona.wantedNew` (…&crear=1, desde «Mis clases») se abre nada más llegar.

import { h, fx, fmtNumber, plural } from '/js/core/dom.js';
import { Panel, Button, LinkButton, TextField, Segmented, EmptyState, openModal, toast } from '/js/ui/index.js';
import { glyph } from '/js/ui/glyphs.js';
import { avatarEl, icon } from '/js/art/index.js';
import { printerIcon } from '/js/views/registro/codigo.js';
import { openPasswordDialog } from './clave.js';
import { openNewAccounts } from './nuevas.js';
import { MAX_CARDS, openCards } from './tarjetas.js';
import { SecHead, failBox, gameDayOf, loadingBox, fmtDate, gradeName } from './comun.js';

const PAGE_SIZE = 25;
const GROUP_PAGE_SIZE = 60;            // una clase entera en la misma página: se marca de un toque
const HIDE_MS = 30_000;                // una contraseña a la vista se oculta sola
const DOTS = '••••••••';
const LONG = 24;                       // hasta aquí la contraseña va en una línea: partida por un guion no se sabe si el guion es suyo
const MAX_DELETE = 50;                 // lo que admite el servidor en una sola petición
const CONFIRM_WORD = 'BORRAR';
const SORTS = [
  { value: 'name', label: 'Usuario', dir: 'asc' },
  { value: 'createdAt', label: 'Alta', dir: 'desc' },
  { value: 'lastPlayedAt', label: 'Última partida', dir: 'desc' },
  { value: 'level', label: 'Nivel', dir: 'desc' },
  { value: 'grade', label: 'Curso', dir: 'asc' },
];

/** «hace 3 días», «hoy», «nunca». */
function lastPlayed(iso) {
  if (!iso) return 'Todavía no ha jugado';
  const days = Math.round((Date.parse(gameDayOf(new Date())) - Date.parse(gameDayOf(iso))) / 86_400_000);      // días de calendario: lo de anoche es «Ayer»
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
  const state = { q: wanted, grade: null, groupId: z.wantedGroup, sort: 'name', dir: 'asc', page: 1 };
  /** Seleccionadas (de cualquier página): id → { id, username, avatar, grade, level }. */
  const selected = new Map();
  let data = null, reqId = 0, searchTimer = 0, groups = null;
  /** Contraseñas a la vista ahora mismo: función que oculta cada una. */
  const shown = new Set();
  const hideAll = () => { for (const hide of [...shown]) hide(); };

  const body = h('div.adultos-sec__body.adultos-cuentas');
  const teacher = Boolean(ctx.session.me?.isTeacher);          // solo un profe pone «nombres en clase», y solo ve los suyos
  const el = h('section.adultos-sec', SecHead({
    icon: 'clase', title: 'Cuentas de alumno',
    action: teacher ? Button({ label: 'Crear cuentas', icon: 'anadir', dataset: { act: 'crear-de-golpe' }, onClick: () => { createMany(); } }) : null,
    text: 'Todas las cuentas de alumno de este juego (las de profe no salen aquí). Si a alguien se le olvida, aquí ves su usuario y la contraseña que le hayas puesto. Las que eligen ellos no se pueden ver: ponles una nueva.',
  }), body);

  /* ---------------- herramientas: buscar, curso y orden ---------------- */
  const search = TextField({
    ariaLabel: teacher ? 'Buscar por usuario o nombre en clase' : 'Buscar por usuario', name: 'buscar-cuenta', value: state.q, icon: 'buscar',
    placeholder: teacher ? 'Usuario o nombre en clase' : 'Buscar por usuario', maxLength: 40, class: 'adultos-cuentas__search',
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
  const groupSel = h('select.adultos-select', { aria: { label: 'Clase' }, dataset: { act: 'clase' } });
  groupSel.addEventListener('change', () => { state.groupId = Number(groupSel.value) || null; state.page = 1; fetchPage(); });
  const groupBox = h('label.adultos-cuentas__filter', { hidden: true }, h('span.adultos-mini-title', 'Clase'), groupSel);
  const tools = Panel({ pad: 'md', class: 'adultos-cuentas__tools' },
    h('div.adultos-cuentas__row', search, groupBox, h('div.adultos-cuentas__filter', h('span.adultos-mini-title', 'Curso'), gradeSel)),
    h('div.adultos-cuentas__filter', h('span.adultos-mini-title', 'Ordenar por'), h('div.adultos-cuentas__sort', sortSel, dirBtn)));

  /* ---------------- barra de selección ---------------- */
  const pageCheck = CheckBox({ label: 'Seleccionar todas las de esta página', className: 'adultos-check--page', onChange: (on) => selectPage(on) });
  const selInfo = h('p.adultos-cuentas__selinfo', { role: 'status', aria: { live: 'polite' } });
  const clearBtn = LinkButton({ label: 'Quitar selección', onClick: () => { selected.clear(); paintRows(); } });
  const deleteBtn = Button({ label: 'Borrar…', icon: 'borrar', variant: 'danger', size: 'sm', onClick: () => { confirmDelete(); } });
  const cardsBtn = Button({ label: 'Tarjetas de acceso', icon: printerIcon(), size: 'sm', dataset: { act: 'tarjetas' }, onClick: () => { cards(); } });
  const bar = h('div.adultos-cuentas__bar', h('div.adultos-cuentas__barleft', pageCheck, selInfo, clearBtn), h('div.adultos-cuentas__baracts', cardsBtn, deleteBtn));

  const summary = h('p.adultos-cuentas__summary', { role: 'status' });
  const list = h('div.adultos-cuentas__list', { role: 'list', aria: { label: 'Cuentas de alumno' } });
  const pager = h('nav.adultos-cuentas__pager', { aria: { label: 'Páginas de cuentas' } });
  const results = h('div.adultos-cuentas__results', summary, bar, list, pager);

  el.load = async () => {
    if (!body.firstChild) body.replaceChildren(tools, results);
    paintDir();
    await loadGroups();
    await fetchPage({ skeleton: !data });
    if (z.wantedNew && groups) { z.wantedNew = false; createMany(); }
  };

  el.leave = hideAll;
  const onHide = () => { if (document.hidden) hideAll(); };
  document.addEventListener('visibilitychange', onHide);
  const offAdult = z.adult.onChange(() => { if (!z.adult.active) hideAll(); });
  ctx.onCleanup(() => { hideAll(); offAdult(); document.removeEventListener('visibilitychange', onHide); });

  /** Las clases de «Mis clases» de este profe, para filtrar. Sin ellas (o si no cargan) la lista funciona igual. */
  async function loadGroups({ fresh = false } = {}) {
    if ((groups && !fresh) || !ctx.session.me?.isTeacher) { if (!groups) state.groupId = null; return; }
    try { ({ groups } = await ctx.api.get('/groups', { signal: ctx.signal })); } catch (e) { if (e?.name === 'AbortError') throw e; state.groupId = null; return; }
    if (!groups.some((g) => g.id === state.groupId)) state.groupId = null;
    groupSel.replaceChildren(h('option', { value: '' }, 'Todas'), ...groups.map((g) => h('option', { value: String(g.id) }, `${g.name} (${g.memberCount})`)));
    groupSel.value = String(state.groupId ?? '');
    groupBox.hidden = !groups.length;
  }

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
      const query = { q: state.q || undefined, grade: state.grade ?? undefined, groupId: state.groupId ?? undefined, sort: state.sort, dir: state.dir, page: state.page, pageSize: state.groupId ? GROUP_PAGE_SIZE : PAGE_SIZE };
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

  /** Se venía a por un alumno concreto: se enseña su contraseña o, si no se puede ver, se abre la contraseña nueva. Una vez. */
  function openWanted() {
    const a = wanted ? data.accounts.find((x) => x.username.toLowerCase() === wanted.toLowerCase()) : null;
    if (!wanted) return;
    wanted = '';
    if (a?.password === 'visible') list.querySelector(`[data-id="${a.id}"] [data-act="ver"]`)?.click();
    else if (a && canReset(a)) newPassword(a);
    else if (a) toast.info('Esta cuenta cambia su contraseña ella misma, en Ajustes.', { id: 'adultos-cuentas' });
  }
  const canReset = (a) => !a.self && !a.protected;
  async function newPassword(a) {
    let reload = null;
    await openPasswordDialog(ctx, z, a, { onChanged: () => { reload = fetchPage(); } }).closed;
    await reload;
    focusRow(a.id);
  }
  /** La lista se vuelve a pintar entera: con teclado, se sigue por el alumno en el que se estaba y no desde arriba. */
  function focusRow(id) {
    const at = document.activeElement;
    if (at && at !== document.body && !el.contains(at)) return;     // ya está en otra parte (otro diálogo)
    list.querySelector(`[data-id="${id}"] [data-act="clave"]`)?.focus();
  }

  function paint() {
    const { total, totalStudents, page, pages } = data;
    for (const a of data.accounts) if (selected.has(a.id)) selected.set(a.id, a);
    const filtered = isFiltered();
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

  const isFiltered = () => Boolean(state.q || state.grade || state.groupId);

  function paintRows() {
    hideAll();
    const accounts = data?.accounts ?? [];
    if (!accounts.length) {
      list.replaceChildren(EmptyState({
        guide: 'lumi', kind: 'amigos', size: 150, class: 'adultos-cuentas__empty',
        title: isFiltered() ? 'Ninguna cuenta coincide' : 'Todavía no hay cuentas de alumno',
        text: isFiltered() ? `Prueba con otra parte del usuario${teacher ? ' o del nombre en clase, con otra clase' : ''} o con otro curso.` : 'Cuando los alumnos creen su jugador, aparecerán aquí.',
      }));
    } else {
      list.replaceChildren(h('div.adultos-cuentas__head', { aria: { hidden: 'true' } },
        h('span'), h('span', 'Usuario'), h('span', 'Contraseña'), h('span', 'Curso'), h('span', 'Nivel'), h('span', 'Alta'), h('span', 'Última partida'), h('span')),
      ...accounts.map(row));
    }
    paintSelection();
  }

  function row(a) {
    const on = selected.has(a.id);
    const check = a.self
      ? h('span.adultos-check.is-disabled', { title: 'Es la cuenta con la que has entrado' }, h('span.adultos-check__box', icon('candado', { size: 18 })))
      : CheckBox({ label: `Seleccionar a ${a.username}`, checked: on, onChange: (v) => { if (v) selected.set(a.id, a); else selected.delete(a.id); r.classList.toggle('is-selected', v); paintSelection(); } });
    const r = h('div', { class: ['adultos-cuenta', { 'is-selected': on, 'is-self': a.self }], role: 'listitem', dataset: { id: a.id } },
      h('span.adultos-cuenta__check', check),
      h('span.adultos-cuenta__who',
        h('span.adultos-cuenta__avatar', avatarEl(a.avatar, { size: 46, frame: a.frame })),
        h('span.adultos-cuenta__id', h('span.adultos-cuenta__lbl', 'Usuario'),
          h('span.adultos-cuenta__name', a.username, a.self ? h('span.adultos-cuenta__self', 'Esta cuenta') : null),
          a.alias ? h('span.adultos-cuenta__alias', { title: 'Nombre en clase' }, a.alias) : null)),
      h('span.adultos-cuenta__pass', h('span.adultos-cuenta__lbl', 'Contraseña'), passwordCell(a)),
      h('span.adultos-cuenta__cell', h('span.adultos-cuenta__lbl', 'Curso'), gradeName(a.grade).replace(' de primaria', '')),
      h('span.adultos-cuenta__cell', h('span.adultos-cuenta__lbl', 'Nivel'), h('b.t-num', fmtNumber(a.level))),
      h('span.adultos-cuenta__cell', h('span.adultos-cuenta__lbl', 'Alta'), h('span', { title: fmtDate(a.createdAt) }, shortDate(a.createdAt))),
      h('span', { class: ['adultos-cuenta__cell', { 'is-never': !a.lastPlayedAt }] }, h('span.adultos-cuenta__lbl', 'Última partida'), lastPlayed(a.lastPlayedAt)),
      h('span.adultos-cuenta__act', canReset(a) ? Button({ label: 'Poner nueva', icon: 'candado', variant: 'secondary', size: 'sm', title: 'Poner una contraseña nueva', ariaLabel: `Contraseña nueva para ${a.username}`, dataset: { act: 'clave' }, onClick: () => newPassword(a) }) : null));
    if (!a.self) r.addEventListener('click', (e) => { if (!e.target.closest('label, button, a')) check.input.click(); });
    return r;
  }

  /** Con puntos y «Ver» si la puso un adulto; si no, por qué no se puede ver. */
  function passwordCell(a) {
    if (a.password !== 'visible') {
      const [text, title] = a.self ? ['Se cambia en «Cuenta»', 'Es la cuenta con la que has entrado']
        : a.password === 'own' ? ['La eligió el alumno', 'La contraseña que elige el alumno no se puede ver. Si la ha olvidado, ponle una nueva.']
          : a.password === 'unreadable' ? ['No se puede ver', 'Se guardó con una clave que este servidor ya no tiene. Ponle una nueva.']
            : ['No se puede ver', 'Es una cuenta de administración'];
      return h('span.adultos-cuenta__nopass', { title }, text);
    }
    const value = h('span.adultos-cuenta__secret', { aria: { label: 'Contraseña oculta' } }, DOTS);
    const status = h('span', { role: 'status' }, value);
    let timer = 0, busy = false;
    const btn = Button({ label: 'Ver', icon: 'ojo', variant: 'ghost', size: 'sm', ariaLabel: `Ver la contraseña de ${a.username}`, dataset: { act: 'ver' }, onClick: () => (shown.has(hide) ? hide() : show()) });
    function hide() {
      clearTimeout(timer);
      shown.delete(hide);
      value.textContent = DOTS;
      value.classList.remove('is-shown', 'is-long');
      value.setAttribute('aria-label', 'Contraseña oculta');
      btn.setLabel('Ver'); btn.setIcon('ojo'); btn.setAttribute('aria-label', `Ver la contraseña de ${a.username}`);
    }
    async function show() {
      if (busy) return;
      busy = true;
      try {
        const { accounts: [found] } = await z.adult.post('/adults/accounts/passwords/view', { userIds: [a.id] });
        if (!value.isConnected || el.closest('[hidden]')) return;            // ya se había salido de aquí
        if (!found) { toast.info(`${a.username} acaba de cambiar su contraseña: ya no se puede ver.`, { id: 'adultos-cuentas' }); fetchPage().then(() => focusRow(a.id)); return; }
        value.textContent = found.password;
        value.classList.toggle('is-long', found.password.length > LONG);
        value.classList.add('is-shown');
        value.removeAttribute('aria-label');
        btn.setLabel('Ocultar'); btn.setIcon('ojo-off'); btn.setAttribute('aria-label', `Ocultar la contraseña de ${a.username}`);
        shown.add(hide);
        timer = setTimeout(hide, HIDE_MS);
      } catch (e) {
        if (e?.name !== 'AbortError' && !ctx.api.is(e, 'adult_required')) toast.error(ctx.api.messageOf(e), { id: 'adultos-cuentas' });
      } finally { busy = false; }
    }
    return [status, btn];
  }

  /** Tarjetas para imprimir de los alumnos marcados. */
  async function cards() {
    const chosen = [...selected.values()];
    if (!chosen.length) return;
    if (chosen.length > MAX_CARDS) { toast.warn(`Se pueden preparar como mucho ${MAX_CARDS} tarjetas de una vez. Quita algunos de la selección.`, { id: 'adultos-cuentas' }); return; }
    hideAll();
    if (await openCards(ctx, z, chosen)) await fetchPage();
  }

  /** Las cuentas de toda una clase. Al acabar quedan en la lista, marcadas, y se abren sus tarjetas. */
  async function createMany() {
    hideAll();
    await loadGroups({ fresh: true });
    if (!groups) { toast.error('No se han podido cargar tus clases. Inténtalo de nuevo.', { id: 'adultos-cuentas' }); return; }
    const made = await openNewAccounts(ctx, z, { groups, groupId: state.groupId });
    if (!made) { await fetchPage(); return; }          // puede que se cortara la conexión y sí se crearan
    toast.success(`${made.userIds.length === 1 ? 'Se ha creado 1 cuenta' : `Se han creado ${made.userIds.length} cuentas`}.`, { id: 'adultos-cuentas' });
    Object.assign(state, { q: '', grade: null, groupId: made.groupId, page: 1 });
    search.value = ''; gradeSel.setValue(0);
    await loadGroups({ fresh: true });
    await fetchPage();
    selected.clear();
    for (const a of data.accounts) if (made.userIds.includes(a.id)) selected.set(a.id, a);
    paintRows();
    await cards();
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
    selInfo.textContent = n ? `${plural(n, 'seleccionada', 'seleccionadas')}${n > onPage ? ' (también de otras páginas)' : ''}` : 'Ninguna seleccionada';
    clearBtn.hidden = n === 0;
    deleteBtn.disabled = n === 0;
    cardsBtn.disabled = n === 0;
    deleteBtn.setLabel(n ? `Borrar ${fmtNumber(n)}…` : 'Borrar…');
    deleteBtn.setAttribute('aria-label', n ? `Borrar ${plural(n, 'cuenta seleccionada', 'cuentas seleccionadas')}…` : 'Borrar las cuentas seleccionadas…');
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
      title: `¿Borrar ${plural(chosen.length, 'cuenta', 'cuentas')} para siempre?`, size: 'lg', align: 'left', class: 'adultos-del adultos-cuentas-del',
      hero: h('span.adultos-del__hero', icon('borrar', { size: 60 })),
      content: [
        h('p', 'Se borrará ', h('b', 'todo'), ' de estas cuentas: progreso, monedas, planetas, amigos, paquetes propios y estadísticas. Se cerrarán sus sesiones abiertas y sus nombres de usuario quedarán libres. ', h('b', 'No se puede deshacer.')),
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
