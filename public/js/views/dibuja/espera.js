// Clásicos · DIBUJA Y ADIVINA · LA ESPERA (docs/DIBUJA.md §14.3). La monta views/clasicos-sala.js.
//
//   LobbyScreen(env) → { el, update(room), onEmote(msg), onShow(), destroy() }      la misma forma que la de las cartas: env { ctx, code, shown, go(ruta, opciones), exit() }
//
// Cada cual ve ya en qué equipo está y se puede cambiar. Lo suyo («Prefiero adivinar» y las fichas) no lo ve nadie más. En una mesa que ha repartido el profe no hay
// código, ni a quién invitar, ni opciones: la gente la ha puesto él y empieza él.
import { h, mount, listText } from '/js/core/dom.js';
import { Button, Switch, confirmDialog, openModal, toast } from '/js/ui/index.js';
import { closeAllModals } from '/js/ui/modal.js';
import { icon } from '/js/art/index.js';
import { rotuloDibujaEl } from '/js/art/clasicos/dibuja.js';
import { CopyButton } from '/js/views/sala/comun.js';
import { tables } from '/js/online/tables-client.js';
import { MODES, SIGNS, TEAMS, WORDS, advice, describe, fits, howFor, minutesOf, seatsOf, teamsFor } from '/shared/clasicos/dibuja/opciones.js';
import { Back, enterError, openInvite } from '../clasicos/comun.js';
import { tocaInvitar } from '../clasicos/volver.js';
import { classes } from './crear.js';
import { asiEl, bandosEl } from './fuera.js';
import { Options } from './opciones.js';

const LINE_ICON = { english: 'voz', together: 'rayo', pace: 'cronometro', help: 'ayuda', minutes: 'cronometro', watch: 'ojo-off' };
const SEATS = 3;                         // sitios que se ven de cada equipo, como poco
const WIDE = window.matchMedia('(min-width: 64rem)');

/** Lo que se va a jugar, en cuatro cosas: y lo que se haya cambiado de lo de siempre. */
export function lines(config, people) {
  const n = Math.max(MODES[config.mode].min, people), rest = describe(config, n).filter((l) => LINE_ICON[l.id]);
  return [['amigos', config.mode === 'teams' ? `${teamsFor(config, n)} equipos` : MODES[config.mode].name], ['reloj', `Unos ${minutesOf(config, n)} min`], ['cerebro', config.list ? 'Una lista de tu profe' : WORDS[config.words]],
    config.mode === 'all' ? null : config.answer === 'voice' ? ['altavoz-voz', 'Se contesta en voz alta'] : ['editar', 'Se contesta escribiendo'], ...rest.map((l) => [LINE_ICON[l.id], l.text])].filter(Boolean);
}

export function LobbyScreen(env) {
  const { ctx, code } = env, boss = Boolean(ctx.session.me?.isTeacher), batch = Boolean(tables.room?.draw?.batch), sign = tables.room?.draw?.sign ?? null;
  let dead = false, starting = false, box = null, options = null, now = null, inviting = null;
  const fail = (e) => { if (!dead) enterError(ctx, e, env.go); };

  /* ---------- de qué clase es: sus materias, sus listas y mis amistades de ella ---------- */
  let known = null;
  const load = () => (known ??= classes(ctx).then((data) => ({ ...data, group: data.groups.find((g) => g.open.some((t) => t.code === code)) ?? data.groups.find((g) => g.id === tables.room?.draw?.group?.id) ?? null }), (e) => { known = null; throw e; }));
  load().catch(() => {});

  /* ---------- el código, o de qué mesa es ---------- */
  const ask = () => { if (!inviting?.isOpen) inviting = openInvite({ ...env, mates: async () => { known = null; return (await load()).group?.friends ?? []; } }); };
  const invite = Button({ label: 'Invitar a un amigo', icon: 'amigos', size: 'sm', variant: 'secondary', dataset: { act: 'invitar' }, onClick: ask });
  const copied = (ok, text) => toast(ok ? text : `No se ha podido copiar. El código es ${code}.`, { type: ok ? 'success' : 'info', id: 'sala-copia', icon: ok ? 'copiar' : undefined });
  const place = SIGNS[sign] ?? null;
  const codeBox = batch ? h('section.cla-panel.cla-codigo.dib-lamesa', h('span', { aria: { hidden: 'true' } }, icon(sign ?? 'juegos', { size: null })), h('div', h('h2', place ? `Mesa ${place}` : 'Tu mesa'), h('p.cla-fino', 'La ha preparado tu profe.')))
    : h('section.cla-panel.cla-codigo', h('h2', 'Código de la sala'), h('div.cla-letras', { role: 'img', aria: { label: `Código ${[...code].join(' ')}` } }, [...code].map((c) => h('span', c))),
      h('div.cla-codigo__b', CopyButton({ label: 'Copiar código', text: code, variant: 'info', size: 'sm', dataset: { act: 'copiar' }, onCopy: (ok) => copied(ok, '¡Código copiado! Pásalo a la gente de tu clase.') }),
        CopyButton({ label: 'Copiar enlace', icon: 'compartir', variant: 'info', size: 'sm', text: `${location.origin}/#/unirse/${code}`, onCopy: (ok) => copied(ok, '¡Enlace copiado! Quien lo abra entrará en tu sala, si es de tu clase.') })), invite,
      h('p.cla-fino', 'Dilo en clase: solo entra gente de tu clase.'));

  /* ---------- quién juega ---------- */
  const who = h('h2'), count = h('span.cla-chapa'), bands = h('div'), news = h('p.sr-only', { role: 'status' }), looking = h('p.cla-fino.cla-miran', { hidden: true }), here = new Map();
  let bandsKey = '', held = false, late = false;      // held: con el dedo puesto no se cambia lo que se está tocando
  function paintPeople(room) {
    const { you, config } = room, teams = config.mode === 'teams', ids = new Set(room.people.map((p) => p.id));
    for (const [id, name] of here) if (!ids.has(id)) { here.delete(id); ctx.sfx.play('leave'); news.textContent = `${name} ha salido.`; }
    for (const p of room.people) if (!here.has(p.id)) { here.set(p.id, p.name); if (now) { ctx.sfx.play('join'); news.textContent = `${p.name} ha entrado.`; } }
    const people = room.people.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, frame: p.frame, connected: p.connected, team: teams ? TEAMS[p.team]?.id : undefined })), n = people.length;
    const max = seatsOf(config).max, seated = you.seat !== null, free = seated && !batch && n < max, list = teams ? TEAMS.slice(0, teamsFor(config, n)) : [], sizes = list.map((t) => people.filter((p) => p.team === t.id).length), big = Math.max(0, ...sizes);
    // de cada equipo, tres sitios como poco, y uno libre si aún cabe alguien
    const size = !teams ? Math.max(n, batch ? MODES[config.mode].min : Math.min(max, Math.max(4, n + 1))) : batch ? Math.max(2, big) : Math.max(SEATS, big + (n < max && sizes.every((s) => s === big) ? 1 : 0));
    who.textContent = teams ? 'Los equipos' : 'Quién juega'; count.textContent = batch ? `Sois ${n}` : `${n} de ${max}`;
    looking.hidden = !room.watching.length; looking.textContent = room.watching.length ? `${room.watching.length === 1 ? 'Mira' : 'Miran'}: ${listText(room.watching.map((p) => p.name))}` : '';
    invite.hidden = !free;
    if (!free) { inviting?.close(); inviting = null; }
    const kicks = !batch && you.host, key = JSON.stringify([people, list.length, size, you.id, room.host, free, kicks, seated]);
    if (key === bandsKey) return;
    if (held) { late = true; return; }
    bandsKey = key;
    const at = bands.contains(document.activeElement) ? document.activeElement.dataset : null;
    mount(bands, bandosEl({ teams: list, people, me: people.find((p) => p.id === you.id) ?? null, host: batch ? null : people.find((p) => p.id === room.host), size, onKick: kicks ? kick : null,
      onInvite: free ? () => { ctx.sfx.play('click'); ask(); } : null, onTeam: seated ? (id) => { ctx.sfx.play('click'); tables.me({ team: TEAMS.findIndex((t) => t.id === id) }).catch(fail); } : null }));
    if (at) (bands.querySelector(`[data-act="${at.act}"]${at.id ? `[data-id="${CSS.escape(at.id)}"]` : ''}`) ?? bands.querySelector('button') ?? title).focus({ preventScroll: true });
  }
  const release = () => { held = false; if (late) { late = false; setTimeout(() => { if (!dead && tables.room) paintPeople(tables.room); }); } };
  bands.addEventListener('pointerdown', () => { held = true; });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, release);
  async function kick(p) {
    if (await confirmDialog({ title: `¿Sacar a ${p.name}?`, message: 'No podrá volver a esta sala.', confirmLabel: 'Sacar', cancelLabel: 'No', danger: true })) tables.kick(p.id).catch(fail);
  }

  /* ---------- la partida ---------- */
  const deal = h('ul'), edit = Button({ label: 'Cambiar', icon: 'ajustes', variant: 'info', size: 'sm', dataset: { act: 'cambiar' }, onClick: () => openOptions() }), how = h('div.dib-asi__sitio');
  let gameKey = '', howKey = '';
  function paintGame(room) {
    const { config } = room, key = `${JSON.stringify(config)}·${room.people.length}`, next = `${config.mode}·${config.answer}`;
    edit.hidden = batch ? !boss : !room.you.host;
    if (key !== gameKey) { gameKey = key; mount(deal, lines(config, room.people.length).map(([i, t]) => h('li', icon(i, { size: 22 }), t))); }
    if (next !== howKey) { howKey = next; mount(how, asiEl({ mode: config.mode, voice: config.answer === 'voice' })); }
  }
  /** Los cambios salen de uno en uno; lo que se toca mientras tanto se junta en el siguiente. */
  let waiting = null, sending = false;
  async function sendConfig(patch) {
    waiting = { ...waiting, ...patch };
    if (sending) return;
    sending = true;
    try { while (waiting && !dead) { const p = waiting; waiting = null; await tables.config(p); } } catch (e) { waiting = null; fail(e); } finally {
      sending = false;
      if (tables.room && !dead) options?.set(tables.room.config);
    }
  }
  async function openOptions() {
    if (box) return;
    const data = await load().catch(() => null);
    if (dead || box || !tables.room) return;
    if (!data) { fail({ isNetwork: true }); return; }
    options = Options({ config: tables.room.config, subjects: data.subjects, lists: data.group?.teacher ? data.lists : [], own: ctx.session.me?.grade ?? null, onChange: (patch) => { sendConfig(patch); } });
    box = openModal({ title: 'La partida', size: 'xl', class: 'cla-ventana dib-ventana', content: options.el, actions: [Button({ label: '¡Así está bien!', size: 'lg', block: true, dataset: { act: 'hecho' }, onClick: () => box?.close() })] });
    box.closed.then(() => { box = null; options = null; });
  }

  /* ---------- lo de cada cual ---------- */
  const guessing = Switch({ label: 'Prefiero adivinar', sub: 'No te tocará dibujar. Solo lo ves tú.', onChange: (on) => tables.me({ draws: !on }).catch((e) => { guessing.setChecked(!on); fail(e); }) });
  const tiles = Switch({ label: 'Contestar con fichas de letras', onChange: (on) => tables.me({ how: on ? 'tiles' : 'write' }).catch((e) => { tiles.setChecked(!on); fail(e); }) });
  guessing.dataset.act = 'adivinar'; tiles.dataset.act = 'fichas';
  const mine = h('section.dib-mio', { aria: { label: 'Para ti' } }, guessing, tiles);
  function paintMine({ you, config, draw }) {
    mine.hidden = you.seat === null || (config.mode === 'duo' && (config.answer === 'voice' || !draw.you.tiles));
    guessing.hidden = config.mode === 'duo';      // a dúo dibujan las dos personas
    guessing.setChecked(!draw.you.draws);
    tiles.hidden = config.answer === 'voice' || !draw.you.tiles;
    tiles.setChecked(howFor(config, ctx.session.me?.isTeacher ? null : ctx.session.me?.grade, draw.you.how) === 'tiles');
  }

  /* ---------- empezar ---------- */
  const hint = h('p.cla-pie__fino', { role: 'status' }), fix = Button({ label: '', size: 'md', variant: 'info', dataset: { act: 'arreglar' }, onClick: () => { if (patch) sendConfig(patch); } });
  const begin = Button({ label: '¡Empezar!', icon: 'jugar', size: 'xl', shine: true, sound: 'clickBig', dataset: { act: 'empezar' }, onClick: start });
  const sit = Button({ label: 'Sentarme', icon: 'jugar', size: 'lg', dataset: { act: 'sentarme' }, onClick: () => tables.join(code).catch(fail) });
  const foot = h('footer.cla-pie', hint, fix, sit, begin);
  let patch = null;
  function paintFoot(room) {
    const { people, you, config } = room, n = people.filter((p) => p.connected).length, no = fits(config, n), tip = no ? null : advice(config, n), leads = batch ? boss : you.host, seated = you.seat !== null;
    patch = leads ? (no ?? tip)?.patch ?? null : null;
    begin.hidden = !leads; begin.setDisabled(Boolean(no));
    fix.hidden = !patch; foot.classList.toggle('con-consejo', Boolean(patch)); if (patch) fix.setLabel((no ?? tip).button);
    sit.hidden = seated || people.length >= seatsOf(config).max;
    const text = !seated && !leads ? 'Estás mirando' : batch && !boss ? 'Empieza tu profe.' : no ? no.message : tip && leads ? tip.text : leads ? 'Ya podéis empezar.' : `Empieza cuando quiera ${people.find((p) => p.id === room.host)?.name ?? 'quien manda'}.`;
    if (hint.textContent !== text) hint.textContent = text;
  }
  async function start() {
    if (starting) return;
    starting = true;
    try { await tables.start(); } catch (e) { fail(e); } finally { starting = false; }
  }

  const title = h('h1', { tabindex: '-1' }, rotuloDibujaEl({ lines: 1, title: 'Dibuja y adivina: sala de espera' })), grid = h('div.dib-espera__r', codeBox, h('section.cla-panel.dib-trato', h('div.cla-h', h('h2', 'La partida'), edit), deal), h('section.cla-panel.dib-gente', h('div.cla-h', who, count), bands, looking, news), how);
  const el = h('div.cla-espera.dib-espera', h('header.cla-cab', Back({ label: 'Salir de la sala', text: 'Salir', onClick: () => { ctx.sfx.play('back'); env.exit(); } }), title, !batch && place ? h('p.dib-cual', icon(sign, { size: 28 }), `Mesa ${place}`) : null), grid, foot);
  /** En el ordenador lo mío va abajo, al lado de «¡Empezar!»: siempre a la vista. En lo demás no cabe, y va detrás de lo que se va a jugar. */
  const arrange = () => { if (WIDE.matches) foot.prepend(mine); else grid.append(mine); };
  arrange(); WIDE.addEventListener('change', arrange);

  function update(room) {
    if (!room) return;
    const at = el.contains(document.activeElement) ? document.activeElement : null;
    paintPeople(room); paintGame(room); paintMine(room); paintFoot(room);
    if (at && (!at.isConnected || at.closest('[hidden]')) && !el.contains(document.activeElement)) (el.querySelector('[data-act=empezar]:not([hidden], :disabled)') ?? title).focus({ preventScroll: true });
    if (box && edit.hidden) box.close(); else if (!sending) options?.set(room.config);
    now = room;
  }
  /** Se ha creado con «Invitar a un amigo»: la ventana. */
  const offer = () => { if (env.shown && !dead && tables.room && !invite.hidden && tocaInvitar(code)) ask(); };
  const offs = [tables.on('invite_result', (m) => toast(m.accepted ? `¡${m.username} viene a jugar!` : `${m.username} ahora no puede. ¡Otra vez será!`, { type: m.accepted ? 'success' : 'info', id: `inv-${m.userId}` })),
    () => WIDE.removeEventListener('change', arrange), ...['pointerup', 'pointercancel'].map((type) => () => window.removeEventListener(type, release))];
  update(tables.room); offer();
  return { el, update, onEmote() {}, onShow() { offer(); }, destroy() { dead = true; offs.forEach((off) => off()); closeAllModals(); } };
}
