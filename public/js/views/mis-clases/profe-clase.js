// TriviGalaxia — MIS CLASES · PROFE · #/mis-clases/:id: una clase.
//
//   ?ver=deberes | alumnos | seguimiento | mensajes | ajustes    pestaña (se guarda en la dirección)
//   ?alumno=<id>                                      ficha de un alumno (mis-clases/profe-ficha.js)
//
// Sin alumnos todavía, lo principal es cómo se unen (JoinCard en grande) y la pantalla mira sola si entra alguien.

import { h, mount, fx, plural } from '/js/core/dom.js';
import { Button, Chip, EmptyState, ProgressBar, ScreenHeader, Skeleton, SkeletonRows, Tabs } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { DIFFICULTIES } from '/shared/constants.js';
import { ClassEmblem, PackStack, actionFailed, dayText, failBox, gradeText, pct } from './profe-comun.js';
import { porRevisar } from './avisos.js';
import { JoinCard } from './profe-codigo.js';
import { StudentsTab } from './profe-alumnos.js';
import { ProgressTab } from './profe-seguimiento.js';
import { SettingsTab } from './profe-ajustes.js';
import { MessagesTab } from './profe-mensajes.js';
import { WaitingBox, waitingOf } from './profe-visto-bueno.js';
import { StudentView } from './profe-ficha.js';
import { openGiftDialog } from './profe-premios.js';
import { gameAvailable } from '/js/core/games.js';
import { control, onControl } from '/js/core/control.js';
import { roomClient as rc } from '/js/online/room-client.js';

const TABS = ['deberes', 'alumnos', 'seguimiento', 'mensajes', 'ajustes'];
const WATCH_MS = 8000;                        // cada cuánto se mira si ha entrado alguien (solo cuando se está esperando)

export function GroupView(ctx) {
  if (ctx.query.alumno) return StudentView(ctx);
  const id = ctx.params.id;
  /** La clase tal como la manda GET /api/groups/:id. */
  const S = { group: null, members: [], homework: [], alerts: { n: 0, help: 0, waiting: 0 } };
  const newUrl = `#/mis-clases/${id}/deberes/nuevo`;

  const header = ScreenHeader({ title: 'Clase', icon: 'clase', back: '/mis-clases', backLabel: 'Volver a mis clases' });
  const sendBtn = Button({ label: 'Mandar deberes', icon: 'misiones', href: newUrl, dataset: { act: 'mandar' } });
  const giftBtn = Button({ ...(gameAvailable('crosswords') ? { label: 'Dar un premio', icon: 'regalo' } : { label: 'Dar monedas', icon: 'moneda' }), variant: 'secondary', dataset: { act: 'monedas' }, onClick: () => giveCoins() });
  const actions = h('div.mcp-actions',
    giftBtn,
    Button({ label: 'Partida en directo', icon: 'jugar', variant: 'secondary', dataset: { act: 'directo' }, onClick: () => ctx.navigate('/clase', { query: { nombre: S.group.name } }) }),
    sendBtn);
  actions.hidden = true;
  header.querySelector('.screen-head__actions').append(actions);
  const joinHost = h('div.mcp-join-host', Skeleton({ variant: 'card', height: '6rem' }));
  const tabsHost = h('div.mcp-tabs-host', SkeletonRows({ rows: 4 }));
  const alertHost = h('div.mcp-msg-alerta', { hidden: true, role: 'status' });       // quejas y peticiones de ayuda sin ver: nada más entrar
  const el = h('section.view--wide.mcp.mcp-class', header, alertHost, joinHost, tabsHost);
  let tabs = null;

  /* ---------- cuántos hay: para ver cómo van entrando ---------- */
  const watchers = new Set();
  const live = {
    get count() { return S.members.length; },
    subscribe(fn) { watchers.add(fn); return () => watchers.delete(fn); },
  };
  ctx.interval(async () => {
    if (!watchers.size || document.hidden || !S.group?.joinOpen) return;
    const fresh = await ctx.api.get(`/groups/${id}`, { signal: ctx.signal, retries: 0 }).catch(() => null);
    if (!fresh || fresh.members.length === S.members.length) return;
    const wasEmpty = !S.members.length;
    Object.assign(S, fresh);
    for (const fn of [...watchers]) fn(S.members.length);
    if (wasEmpty) paintJoin();
    paintHead(); students.refresh(); messages.refreshWaiting(); homework.refresh(); paintAlerts();
  }, WATCH_MS);
  /** Ha entrado alguien con los mensajes escritos encendidos: espera el visto bueno. */
  ctx.onCleanup(rc.on('class_waiting', async (m) => {
    if (String(m.groupId) !== String(id) || !S.group) return;
    const fresh = await ctx.api.get(`/groups/${id}`, { signal: ctx.signal, retries: 0 }).catch(() => null);
    if (!fresh) return;
    const wasEmpty = !S.members.length;
    Object.assign(S, fresh);
    for (const fn of [...watchers]) fn(S.members.length);
    if (wasEmpty) paintJoin();
    paintHead(); students.refreshSoft(); messages.refreshWaiting(); paintAlerts();
  }));
  onControl(ctx, () => { if (tabs) { students.refreshWaiting(); messages.load(); } });

  /* ---------- pintar ---------- */
  function paintHead() {
    const g = S.group;
    header.setTitle(g.name);
    header.setSubtitle(`${gradeText(g.grade)} · ${plural(S.members.length, 'alumno', 'alumnos')}`);
    header.querySelector('.screen-head__icon').replaceChildren(ClassEmblem(g));
    ctx.setTitle(g.name);
    actions.hidden = false;
    giftBtn.hidden = !S.members.length;
    // Sin alumnos lo principal es que entren: el botón dorado es «Proyectar».
    sendBtn.classList.toggle('btn--primary', !!S.members.length); sendBtn.classList.toggle('btn--secondary', !S.members.length);
    tabs?.setBadge('alumnos', S.members.length ? h('span.chip.mcp-tabcount', String(S.members.length)) : null);
  }
  let joinCard = null;
  function paintJoin() {
    joinCard?.stop?.();
    joinCard = JoinCard(ctx, S.group, { big: !S.members.length, live, onOpenJoin: () => patchGroup({ joinOpen: true }) });
    mount(joinHost, joinCard);
  }
  /** Cambia la clase en el servidor y repinta lo que dependa de ella. Lanza si falla (lo avisa quien llama con `quiet`). */
  async function patchGroup(patch, { quiet = false } = {}) {
    try {
      S.group = (await ctx.api.patch(`/groups/${id}`, patch)).group;
      groupChanged();
    } catch (e) { if (quiet) throw e; settings.refresh(); actionFailed(ctx, e); }
  }
  function groupChanged() { paintHead(); paintJoin(); settings.refresh(); }

  const giveCoins = () => openGiftDialog(ctx, { groupId: id, members: S.members, onGiven: () => students.gifts.load(), onGone: () => load() });

  function membersChanged() { paintHead(); if (!S.members.length) paintJoin(); students.refreshWaiting(); messages.refreshWaiting(); paintAlerts(); ctx.session.refresh(); }
  /** El recuadro del visto bueno: sale en «Alumnos» y en «Mensajes», y lo que se hace en uno se ve en el otro. */
  const WaitingList = () => WaitingBox(ctx, {
    group: () => S.group, members: () => S.members, failed: (e) => { actionFailed(ctx, e); if (e?.status === 404) load(); },
    approved: (ids) => { for (const m of S.members) if (ids.includes(m.userId)) m.approved = true; membersChanged(); },
    removed: (gone) => { S.members = S.members.filter((m) => m.userId !== gone.userId); students.refresh(); membersChanged(); },
  });

  const env = { ctx, id, S, patchGroup, groupChanged, newUrl, membersChanged, WaitingList, reload: load };
  const homework = HomeworkTab(env), students = StudentsTab(env), progress = ProgressTab(env), settings = SettingsTab(env), messages = MessagesTab(env, { onPending: paintAlerts });
  function paintAlerts(a = S.alerts) {                                 // { n, help }: lo que hay sin ver en «Mensajes»; lo mira también la pestaña de ajustes
    const waiting = control.messagesOn() ? waitingOf(S.members).length : 0, n = a.n + waiting;       // apagados, sin meter prisa
    S.alerts = { ...a, waiting };
    tabs?.setBadge('mensajes', n ? h('span.chip.mcp-tabcount.is-warn', String(n)) : null);
    alertHost.hidden = !n || tabs?.value === 'mensajes' || (!a.n && tabs?.value === 'alumnos');       // ya lo tiene delante
    if (n) mount(alertHost, icon('info', { size: 26 }), h('b', porRevisar(S.alerts)), Button({ label: 'Verlo', size: 'sm', dataset: { act: 'ver-mensajes' }, onClick: () => { tabs.select('mensajes'); tabChanged('mensajes', { toPending: true }); } }));
  }
  function tabChanged(tab, { toPending = false } = {}) {
    history.replaceState(history.state, '', `#/mis-clases/${id}${tab === 'deberes' ? '' : `?ver=${tab}`}`);
    if (tab === 'mensajes') { if (toPending) messages.openPending(); else messages.open(); }
    paintAlerts();
  }

  function paint() {
    const first = !tabs;
    if (first) {
      tabs = Tabs({
        label: 'Apartados de la clase', class: 'mcp-tabs', value: TABS.includes(ctx.query.ver) ? ctx.query.ver : 'deberes',
        tabs: [
          { id: 'deberes', label: 'Deberes', icon: 'misiones', content: homework.el },
          { id: 'alumnos', label: 'Alumnos', icon: 'amigos', content: students.el },
          { id: 'seguimiento', label: 'Seguimiento', icon: 'ranking', content: () => { progress.load(); return progress.el; } },
          { id: 'mensajes', label: 'Mensajes', icon: 'editar', content: messages.el },
          { id: 'ajustes', label: 'Ajustes', icon: 'ajustes', content: settings.el },
        ],
        onChange: tabChanged,
      });
      mount(tabsHost, tabs);
    }
    paintHead(); paintJoin();
    homework.refresh(); students.refresh(); settings.refresh(); messages.load(); paintAlerts();
    if (first) fx.stagger([joinHost, tabsHost], { step: 60 });
  }

  async function load() {
    try {
      Object.assign(S, await ctx.api.get(`/groups/${id}`, { signal: ctx.signal }));
      paint();
    } catch (e) {
      if (e.name === 'AbortError') return;
      if (tabs) { actionFailed(ctx, e); return; }
      mount(joinHost, failBox(ctx, e, () => { mount(joinHost, Skeleton({ variant: 'card', height: '6rem' })); mount(tabsHost, SkeletonRows({ rows: 4 })); return load(); }));
      mount(tabsHost);
    }
  }

  load();
  ctx.keys({ Escape: () => ctx.back('/mis-clases') });
  fx.stagger([header, joinHost, tabsHost], { step: 60 });
  return { el };
}

/* ==================================================================== */
/* Pestaña «Deberes»                                                     */
/* ==================================================================== */
/** Estado de unos deberes para el profe: abiertos, fuera de plazo o cerrados. */
export function homeworkState(hw) {
  if (hw.closed) return { id: 'closed', chip: Chip({ icon: 'candado', label: 'Cerrados' }) };
  if (hw.overdue) return { id: 'overdue', chip: Chip({ icon: 'reloj', label: 'Fuera de plazo' }) };
  return { id: 'open', chip: Chip({ icon: 'check', label: 'Abiertos', variant: 'ok' }) };
}

function HomeworkTab({ S, id, newUrl }) {
  const el = h('div.mcp-tab');

  function row(hw) {
    const state = homeworkState(hw);
    const share = hw.memberCount ? hw.doneCount / hw.memberCount : 0;
    return h('li.mcp-hw', { class: `is-${state.id}` },
      PackStack(hw.packs),
      h('div.mcp-hw__what',
        h('a.mcp-hw__title', { href: `#/mis-clases/${id}/deberes/${hw.id}`, dataset: { focusKey: `deberes-${hw.id}` } }, hw.title),
        h('span.mcp-hw__meta', `${hw.questionCount} preguntas · ${DIFFICULTIES[hw.difficulty].name}`, hw.withSounds ? ' · Con sonido' : null)),
      h('div.mcp-hw__when', state.chip, h('span', `${hw.overdue ? 'Era para' : 'Para'} ${dayText(hw.dueDay)}`)),
      h('div.mcp-hw__done',
        h('span.mcp-hw__count', h('b.t-num', `${hw.doneCount} de ${hw.memberCount}`), hw.openCount ? ` hechos · ${hw.openCount}\u00a0a\u00a0medias` : ' hechos'),
        ProgressBar({ value: share, color: share === 1 ? 'ok' : 'info', size: 'sm', shine: false, ariaLabel: `${hw.doneCount} de ${hw.memberCount} alumnos los han hecho` })),
      h('div.mcp-hw__avg', h('b.t-num', pct(hw.avgBestPct)), h('span', 'nota media')));
  }

  function refresh() {
    if (!S.homework.length) {
      mount(el, EmptyState({
        guide: 'lumi', kind: 'misiones', size: 170, title: 'Todavía no hay deberes',
        text: S.members.length ? 'Elige los temas, mira las preguntas y mándalos: son dos pasos.' : 'Puedes dejarlos preparados: quien entre en la clase antes de la fecha también los tendrá.',
        action: Button({ label: 'Mandar deberes', icon: 'misiones', variant: S.members.length ? 'primary' : 'secondary', href: newUrl }),
      }));
      return;
    }
    const active = S.homework.filter((hw) => !hw.closed && !hw.overdue).sort((a, b) => a.dueDay.localeCompare(b.dueDay));
    const past = S.homework.filter((hw) => hw.closed || hw.overdue);
    const block = (title, list) => (list.length ? h('section.mcp-block', h('h2.mcp-block__title', title, h('span.mcp-block__n', String(list.length))), h('ul.mcp-hws', list.map(row))) : null);
    mount(el, block('Abiertos', active), block('Vencidos y cerrados', past));
  }
  return { el, refresh };
}
