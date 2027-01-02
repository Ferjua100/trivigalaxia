// TriviGalaxia — MIS CLASES · PROFE · #/mis-clases/:id: una clase.
//
//   ?ver=deberes | torneos | alumnos | seguimiento | mensajes | clan | ajustes    pestaña (se guarda en la dirección)
//   ?alumno=<id>                                      dirección de antes de la ficha: lleva a #/mis-clases/:id/alumno/:uid
//
// La pestaña «Deberes» es de mis-clases/nuevos-lista.js: junta los de antes y los nuevos (docs/DEBERES.md §14.5).
// La pestaña «Torneos» es de mis-clases/profe-torneos.js (docs/TORNEO-AJEDREZ.md §13): se carga al abrirla, con las piezas del torneo de ajedrez.
//
// Sin alumnos todavía, lo principal es cómo se unen (JoinCard en grande) y la pantalla mira sola si entra alguien.

import { h, mount, fx, plural } from '/js/core/dom.js';
import { Button, Chip, ScreenHeader, Skeleton, SkeletonRows, Tabs } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { FeaturedGame } from './juego-hoy.js';
import { ClassEmblem, actionFailed, failBox, gradeText } from './profe-comun.js';
import { porRevisar } from './avisos.js';
import { JoinCard } from './profe-codigo.js';
import { HomeworkTab } from './nuevos-lista.js';
import { StudentsTab } from './profe-alumnos.js';
import { ProgressTab } from './profe-seguimiento.js';
import { SettingsTab } from './profe-ajustes.js';
import { MessagesTab } from './profe-mensajes.js';
import { WaitingBox, waitingOf } from './profe-visto-bueno.js';
import { openGiftDialog } from './profe-premios.js';
import { gameAvailable } from '/js/core/games.js';
import { control, onControl } from '/js/core/control.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { ws } from '/js/core/ws.js';

const TABS = ['deberes', 'torneos', 'alumnos', 'seguimiento', 'mensajes', 'clan', 'ajustes'];
const WATCH_MS = 8000;                        // cada cuánto se mira si ha entrado alguien (solo cuando se está esperando)

export function GroupView(ctx) {
  const id = ctx.params.id;
  if (ctx.query.alumno) { queueMicrotask(() => ctx.navigate(`/mis-clases/${id}/alumno/${ctx.query.alumno}`, { replace: true, force: true })); return { el: h('section') }; }
  /** La clase tal como la manda GET /api/groups/:id. */
  const S = { group: null, members: [], homework: [], alerts: { n: 0, help: 0, waiting: 0 } };
  const newUrl = `#/mis-clases/${id}/deberes/nuevo`;

  const header = ScreenHeader({ title: 'Clase', icon: 'clase', back: '/mis-clases', backLabel: 'Volver a mis clases' });
  const sendBtn = Button({ label: 'Mandar deberes', icon: 'misiones', href: newUrl, dataset: { act: 'mandar' } });
  const giftBtn = Button({ ...(gameAvailable('crosswords') ? { label: 'Dar un premio', icon: 'regalo' } : { label: 'Dar monedas', icon: 'moneda' }), variant: 'secondary', dataset: { act: 'monedas' }, onClick: () => giveCoins() });
  // «Dibuja y adivina»: el número son los avisos sin mirar. Con el juego apagado, solo si queda alguno
  const drawBtn = Button({ label: 'Dibuja y adivina', icon: 'editar', variant: 'secondary', dataset: { act: 'dibuja' }, onClick: () => ctx.navigate(`/mis-clases/${id}/dibuja`) }), drawCount = h('span.chip', { hidden: true });
  drawBtn.append(drawCount); drawBtn.hidden = true;
  let drawNotes = 0;
  function paintDraw() {
    drawBtn.hidden = !drawNotes && !(gameAvailable('classics') && control.modeOn('draw'));
    // cuatro botones no caben al lado del nombre en un portátil: con este, todos un poco más pequeños
    for (const b of actions.querySelectorAll('.btn')) { b.classList.toggle('btn--sm', !drawBtn.hidden); b.classList.toggle('btn--md', drawBtn.hidden); }
    drawCount.hidden = !drawNotes; drawCount.textContent = String(drawNotes);
    if (drawNotes) drawBtn.setAttribute('aria-label', `Dibuja y adivina, ${plural(drawNotes, 'aviso', 'avisos')}`); else drawBtn.removeAttribute('aria-label');
  }
  const actions = h('div.mcp-actions',
    giftBtn, drawBtn,
    Button({ label: 'Partida en directo', icon: 'jugar', variant: 'secondary', dataset: { act: 'directo' }, onClick: () => ctx.navigate('/clase', { query: { nombre: S.group.name } }) }),
    sendBtn);
  actions.hidden = true;
  header.querySelector('.screen-head__actions').append(actions);
  const joinHost = h('div.mcp-join-host', Skeleton({ variant: 'card', height: '6rem' }));
  const tabsHost = h('div.mcp-tabs-host', SkeletonRows({ rows: 4 }));
  const alertHost = h('div.mcp-msg-alerta', { hidden: true, role: 'status' });       // quejas y peticiones de ayuda sin ver: nada más entrar
  const clanAlertHost = h('div.mcp-msg-alerta', { hidden: true, role: 'status' });   // lo mismo, del chat del clan
  const today = FeaturedGame(ctx);
  const el = h('section.view--wide.mcp.mcp-class', header, alertHost, clanAlertHost, h('div.mcp-codigo-y-hoy', joinHost, today.button({ id, get name() { return S.group.name; } })), tabsHost);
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
    paintHead(); students.refreshSoft(); messages.refreshWaiting(); clanTab?.refresh(); paintAlerts();
  }));
  onControl(ctx, () => { paintDraw(); if (tabs) { students.refreshWaiting(); messages.load(); } });
  paintDraw();
  ctx.api.get(`/draw/groups/${id}`, { signal: ctx.signal, retries: 0 }).then((r) => { drawNotes = r.notes; paintDraw(); }, () => {});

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

  function membersChanged() { paintHead(); if (!S.members.length) paintJoin(); students.refreshWaiting(); messages.refreshWaiting(); clanTab?.refresh(); paintAlerts(); ctx.session.refresh(); }
  /** El recuadro del visto bueno: sale en «Alumnos» y en «Mensajes», y lo que se hace en uno se ve en el otro. */
  const WaitingList = () => WaitingBox(ctx, {
    group: () => S.group, members: () => S.members, failed: (e) => { actionFailed(ctx, e); if (e?.status === 404) load(); },
    approved: (ids) => { for (const m of S.members) if (ids.includes(m.userId)) m.approved = true; membersChanged(); },
    removed: (gone) => { S.members = S.members.filter((m) => m.userId !== gone.userId); students.refresh(); membersChanged(); },
  });

  const env = { ctx, id, S, patchGroup, groupChanged, newUrl, membersChanged, WaitingList, reload: load, homeworkChanged: () => homework.load(), openMessages: () => { tabs.select('mensajes'); tabChanged('mensajes'); } };
  const students = StudentsTab(env), homework = HomeworkTab({ ...env, onSubgroups: (list) => students.setGroups(list) }), progress = ProgressTab(env), settings = SettingsTab(env), messages = MessagesTab(env, { onPending: paintAlerts });
  /** «Torneos»: su archivo, y las piezas del torneo de ajedrez, solo se piden al abrir la pestaña. */
  const tourHost = h('div.mcp-tab', SkeletonRows({ rows: 3 })), clanHost = h('div.mcp-tab', SkeletonRows({ rows: 3 }));
  let clan = null, clanTab = null, clanNotes = 0;
  const clanPending = (n) => { clanNotes = S.clanNotes = n; paintClanAlert(); };
  /** Cuánto hay que mirar en el clan, sin abrir la pestaña: esto no cuenta como mirar. */
  const countClan = () => { if (S.group?.clan && !clanTab) ctx.api.get(`/groups/${id}/clan`, { signal: ctx.signal, retries: 0 }).then((r) => { if (!clanTab) clanPending(r.attention ?? 0); }, () => {}); };
  function paintClanAlert() {
    tabs?.setBadge('clan', clanNotes ? h('span.chip.mcp-tabcount.is-warn', String(clanNotes)) : null);
    clanAlertHost.hidden = !clanNotes || tabs?.value === 'clan';
    if (clanNotes) mount(clanAlertHost, icon('info', { size: 26 }), h('b', porRevisar({ clan: clanNotes }) || 'Hay algo que mirar en el clan'), Button({ label: 'Verlo', size: 'sm', dataset: { act: 'ver-clan' }, onClick: () => { tabs.select('clan'); tabChanged('clan'); } }));
  }
  ctx.onCleanup(ws.on('clan_alert', (m) => { if (String(m.groupId) === String(id)) countClan(); }));
  function openClan() {
    clan ??= import('./profe-clan.js').then(({ ClanTab }) => { const tab = clanTab = ClanTab(env, { onPending: clanPending }); mount(clanHost, tab.el); tab.load(); return tab; })
      .catch((e) => { clan = null; if (!ctx.signal.aborted) mount(clanHost, failBox(ctx, e, () => { mount(clanHost, SkeletonRows({ rows: 3 })); openClan(); })); return null; });
    return clanHost;
  }
  let tours = null;
  function openTours() {
    tours ??= import('./profe-torneos.js').then(({ TournamentsTab }) => { const tab = TournamentsTab(env); mount(tourHost, tab.el); tab.load(); return tab; })
      .catch((e) => { tours = null; if (!ctx.signal.aborted) mount(tourHost, failBox(ctx, e, () => { mount(tourHost, SkeletonRows({ rows: 3 })); openTours(); })); return null; });
    return tourHost;
  }
  function paintAlerts(a = S.alerts) {                                 // { n, help }: lo que hay sin ver en «Mensajes»; lo mira también la pestaña de ajustes
    const waiting = control.messagesOn() || S.group.clan ? waitingOf(S.members).length : 0, n = a.n + waiting;       // apagados, sin meter prisa
    S.alerts = { ...a, waiting };
    tabs?.setBadge('mensajes', n ? h('span.chip.mcp-tabcount.is-warn', String(n)) : null);
    alertHost.hidden = !n || tabs?.value === 'mensajes' || (!a.n && tabs?.value === 'alumnos');       // ya lo tiene delante
    if (n) mount(alertHost, icon('info', { size: 26 }), h('b', porRevisar(S.alerts)), Button({ label: 'Verlo', size: 'sm', dataset: { act: 'ver-mensajes' }, onClick: () => { tabs.select('mensajes'); tabChanged('mensajes', { toPending: true }); } }));
  }
  function tabChanged(tab, { toPending = false } = {}) {
    history.replaceState(history.state, '', `#/mis-clases/${id}${tab === 'deberes' ? '' : `?ver=${tab}`}`);
    if (tab === 'mensajes') { if (toPending) messages.openPending(); else messages.open(); }
    if (tab === 'clan') clanTab?.open();
    paintAlerts(); paintClanAlert();
  }

  function paint() {
    const first = !tabs;
    if (first) {
      tabs = Tabs({
        label: 'Apartados de la clase', class: 'mcp-tabs', value: TABS.includes(ctx.query.ver) ? ctx.query.ver : 'deberes',
        tabs: [
          { id: 'deberes', label: 'Deberes', icon: 'misiones', content: homework.el },
          { id: 'torneos', label: 'Torneos', icon: 'trofeo', content: openTours },
          { id: 'alumnos', label: 'Alumnos', icon: 'amigos', content: students.el },
          { id: 'seguimiento', label: 'Seguimiento', icon: 'ranking', content: () => { progress.load(); return progress.el; } },
          { id: 'mensajes', label: 'Mensajes', icon: 'editar', content: messages.el },
          { id: 'clan', label: 'Clan', icon: 'escudo', content: openClan },
          { id: 'ajustes', label: 'Ajustes', icon: 'ajustes', content: settings.el },
        ],
        onChange: tabChanged,
      });
      mount(tabsHost, tabs);
    }
    paintHead(); paintJoin();
    homework.load(); students.refresh(); settings.refresh(); messages.load(); paintAlerts(); countClan();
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
/* Estado de unos deberes de antes (lo usan los informes y la ficha)      */
/* ==================================================================== */
/** Estado de unos deberes para el profe: abiertos, fuera de plazo o cerrados. */
export function homeworkState(hw) {
  if (hw.closed) return { id: 'closed', chip: Chip({ icon: 'candado', label: 'Cerrados' }) };
  if (hw.overdue) return { id: 'overdue', chip: Chip({ icon: 'reloj', label: 'Fuera de plazo' }) };
  return { id: 'open', chip: Chip({ icon: 'check', label: 'Abiertos', variant: 'ok' }) };
}
