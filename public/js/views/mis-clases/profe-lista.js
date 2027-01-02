// TriviGalaxia — MIS CLASES · PROFE · #/mis-clases: sus clases y «Nueva clase» (GET y POST /api/groups).

import { h, mount, fx, plural, useCss } from '/js/core/dom.js';
import { GROUPS } from '/shared/constants.js';
import { Button, Card, ScreenHeader, Skeleton, Stage, openModal, toast } from '/js/ui/index.js';
import { ws } from '/js/core/ws.js';
import { icon, lumiEl } from '/js/art/index.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { porRevisar } from './avisos.js';
import { FeaturedGame } from './juego-hoy.js';
import { ClassEmblem, actionFailed, classForm, failBox, gradeText } from './profe-comun.js';

/** Deberes abiertos: los de antes más los nuevos. */
const openOf = (g) => (g.homeworkOpen ?? 0) + (g.assignmentsOpen ?? 0);

const STEPS = [
  { icon: 'clase', title: 'Crea la clase', text: 'Un nombre, el curso y un color. Es un momento.' },
  { icon: 'amigos', title: 'Comparte el código', text: 'Tus alumnos entran con su cuenta y el código (o el QR).' },
  { icon: 'misiones', title: 'Manda deberes', text: 'Tocas un tema y ya está todo puesto: son tres toques.' },
  { icon: 'ranking', title: 'Mira cómo van', text: 'Qué temas llevan bien, cuáles flojean y quién necesita ayuda.' },
];

export function GroupsView(ctx) {
  const today = FeaturedGame(ctx);
  let groups = [], alerts = {};                                  // alerts: mensajes por revisar y quién espera el visto bueno, por clase (docs/CRUCIGRAMAS.md §12.4)
  const newBtn = Button({ label: 'Nueva clase', icon: 'anadir', dataset: { act: 'nueva' }, onClick: () => createDialog() });
  const header = ScreenHeader({
    title: 'Mis clases', icon: 'clase', back: '/inicio', subtitle: 'Tus grupos, sus deberes y cómo van.',
    actions: [Button({ label: 'Panel del profe', icon: 'ajustes', variant: 'secondary', dataset: { act: 'panel' }, onClick: () => ctx.navigate('/panel') }),
      Button({ label: 'Partida en directo', icon: 'jugar', variant: 'secondary', class: 'hide-mobile', dataset: { act: 'directo' }, onClick: () => ctx.navigate('/clase') }), newBtn],
  });
  const body = h('div.mcp-list-host', loading());
  const el = h('section.view--wide.mcp', header, body);

  function loading() {
    return h('div.mcp-groups', { aria: { busy: 'true', label: 'Cargando tus clases' } }, [0, 1, 2].map(() => Skeleton({ variant: 'card', height: '11rem' })));
  }

  async function load() {
    mount(body, loading());
    try {
      ({ groups, messageAlerts: alerts = {} } = await ctx.api.get('/groups', { signal: ctx.signal }));
      paint();
    } catch (e) {
      if (e.name === 'AbortError') return;
      newBtn.hidden = true;
      mount(body, failBox(ctx, e, load));
    }
  }

  function paint() {
    newBtn.hidden = !groups.length;                                // sin clases, la acción principal está en la bienvenida
    newBtn.setDisabled(groups.length >= GROUPS.maxPerTeacher);
    if (!groups.length) { mount(body, welcome()); return; }
    const cards = groups.map(groupCard);
    if (groups.length < GROUPS.maxPerTeacher) cards.push(newCard());
    mount(body, h('div.mcp-groups', { role: 'list', aria: { label: 'Tus clases' } }, cards.map((card, i) => h('div.mcp-groups__cell', { role: 'listitem' }, card, groups[i] ? today.button(groups[i]) : null, groups[i]?.clan ? clanLine(groups[i]) : null))));
    fx.stagger(cards, { step: 50 });
  }

  function groupCard(g) {
    const card = Card({ href: `#/mis-clases/${g.id}`, pad: 'none', class: 'mcp-group', style: { '--clase': g.color }, ariaLabel: `${g.name}, ${gradeText(g.grade)}. ${plural(g.memberCount, 'alumno', 'alumnos')}, ${openOf(g)} deberes abiertos${alerts[g.id] ? `. ${porRevisar(alerts[g.id])}` : ''}` },
      h('span.mcp-group__top', ClassEmblem(g, { size: 'lg' }), h('span.mcp-group__titles', h('b.mcp-group__name', g.name), h('span.mcp-group__grade', gradeText(g.grade)))),
      h('span.mcp-group__facts',
        fact('amigos', g.memberCount, g.memberCount === 1 ? 'alumno' : 'alumnos'),
        fact('misiones', openOf(g), 'deberes abiertos')),
      alerts[g.id] ? h('span.mcp-group__alert', icon('info', { size: 22 }), porRevisar(alerts[g.id])) : null,
      h('span.mcp-group__code', icon(g.joinOpen ? 'sala' : 'candado', { size: 18 }), g.joinOpen ? h('span', 'Código ', h('b', g.code)) : 'Entrada cerrada'));
    card.setAttribute('data-focus-key', `clase-${g.id}`);
    return card;
  }
  /* ---------- el chat del clan, en una línea (docs/CLAN.md §14): cómo está, y abrirlo o cerrarlo sin entrar ---------- */
  const chats = new Map();                                       // Ajustes del chat de cada clase con clan
  function clanLine(g) {
    const host = h('div.mcp-group-clan', { hidden: true });
    async function paintLine() {
      const c = chats.get(g.id);
      host.hidden = !c?.on;
      if (!c?.on) return;
      const act = async (path, body) => { try { const r = await ctx.api.post(`/groups/${g.id}/clan/${path}`, body); chats.set(g.id, r.chat); paintLine(); return r.chat; } catch (e) { actionFailed(ctx, e); return null; } };
      const { closeChat, openChat } = await import('./clan/estado.js');
      mount(host, h('span', h('b', 'Chat del clan'), c.says), c.state.open ? Button({ label: 'Cerrar', size: 'sm', variant: 'secondary', ariaLabel: `Cerrar el chat de ${g.name}`, dataset: { act: 'chat-cerrar' }, onClick: () => closeChat(act) })
        : Button({ label: 'Abrir ahora', size: 'sm', variant: 'secondary', ariaLabel: `Abrir ahora el chat de ${g.name}`, dataset: { act: 'chat-abrir' }, onClick: () => { openChat(act); } }));
    }
    if (chats.has(g.id)) paintLine();
    Promise.all([ctx.api.get(`/groups/${g.id}/clan`, { signal: ctx.signal, retries: 0 }), useCss('/css/views/mis-clases-clan.css')]).then(([r]) => { chats.set(g.id, r.chat); paintLine(); }, () => {});     // sin esto, la línea no sale
    return host;
  }
  const fact = (iconName, n, label) => h('span.mcp-group__fact', icon(iconName, { size: 26 }), h('b.t-num', String(n)), h('span', label));

  function newCard() {
    return h('button.mcp-group-new', { type: 'button', dataset: { act: 'nueva-tarjeta' }, 'on:click': () => { ctx.sfx.play('click'); createDialog(); } },
      icon('anadir', { size: 40 }), h('b', 'Nueva clase'), h('span', `Puedes tener hasta ${GROUPS.maxPerTeacher}.`));
  }

  /** Sin clases todavía: qué es esto y un solo botón. */
  function welcome() {
    return Stage({ tone: 'aurora', pad: 'lg', class: 'mcp-welcome', aria: { label: 'Tu primera clase' } },
      h('div.mcp-welcome__lumi', lumiEl({ size: null, mood: 'wave', animated: true })),
      h('div.mcp-welcome__text',
        h('h2.mcp-welcome__title', 'Crea tu primera clase'),
        h('p.mcp-welcome__lead', 'Aquí tendrás a tus alumnos todo el curso: les mandas deberes y ves en qué necesitan ayuda.'),
        Button({ label: 'Nueva clase', icon: 'anadir', size: 'lg', shine: true, dataset: { act: 'primera' }, onClick: () => createDialog() })),
      h('ol.mcp-welcome__steps', STEPS.map((step) => h('li', h('span.mcp-welcome__icon', icon(step.icon, { size: null })), h('span', h('b', step.title), h('span', step.text))))));
  }

  function createDialog() {
    const form = classForm({ group: { color: GROUPS.colors[groups.length % GROUPS.colors.length] }, onEnter: () => send.press() });
    const send = Button({ label: 'Crear', icon: 'check', dataset: { act: 'crear' }, onClick: create });
    const dialog = openModal({ title: 'Nueva clase', size: 'lg', align: 'left', class: 'mcp-dialog', content: form.nodes, actions: [Button({ label: 'Cancelar', variant: 'ghost', onClick: () => dialog.close() }), send] });
    async function create() {
      if (!form.check()) return;
      try {
        const { group } = await ctx.api.post('/groups', form.values());
        ctx.sfx.play('unlock');
        toast.success(`Clase «${group.name}» creada.`, { icon: 'clase', id: 'mcp-creada' });
        dialog.close();
        ctx.navigate(`/mis-clases/${group.id}`);
      } catch (e) {
        if (e.details?.field === 'name') { form.nameField.setError(e.message); form.nameField.focus(); } else actionFailed(ctx, e);
      }
    }
  }

  load();
  ctx.onCleanup(rc.on('class_waiting', async () => {              // ha entrado alguien, y espera el visto bueno
    const fresh = groups.length && await ctx.api.get('/groups', { signal: ctx.signal, retries: 0 }).catch(() => null);
    if (fresh) { ({ groups, messageAlerts: alerts = {} } = fresh); paint(); }
  }));
  ctx.onCleanup(rc.on('cw_message_alert', ({ groupId, kind }) => { const a = alerts[groupId] ?? { n: 0, help: 0 }; alerts = { ...alerts, [groupId]: { ...a, n: a.n + 1, help: a.help + (kind === 'help' ? 1 : 0) } }; if (groups.length) paint(); }));
  ctx.onCleanup(ws.on('clan_alert', async () => { const fresh = groups.length && await ctx.api.get('/groups', { signal: ctx.signal, retries: 0 }).catch(() => null); if (fresh) { ({ groups, messageAlerts: alerts = {} } = fresh); paint(); } }));
  ctx.keys({ Escape: () => ctx.back('/inicio') });
  fx.stagger([header], { step: 60 });
  return { el };
}
