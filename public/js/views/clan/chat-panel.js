// El chat del clan (docs/CLAN.md §8 a §12 y §16.2): en su pantalla en el móvil, y al lado del escudo en el ordenador. env, en views/clan.js.
//
//   await ChatPanel(env)   → { el, dots, onShow(), destroy() }, o null si el profe no lo tiene encendido. `dots`: el botón de los avisos, que en el móvil va en la cabecera
//
// Lo de antes, con GET; lo nuevo, por el WebSocket, y solo mientras está abierto. Todo lo que se puede o no se puede lo dice el servidor con `clan_state`.
import { h, mount } from '/js/core/dom.js';
import { Button, IconButton, Switch, confirmDialog, openModal, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { guideEl } from '/js/art/guias/index.js';
import { ws } from '/js/core/ws.js';
import { setDot } from '/js/core/clan.js';
import { openCare } from '/js/online/cruci-message.js';
import { say, tellClan } from '/js/online/clan-say.js';
import { CLAN } from '/shared/clan.js';
import { findPhrase } from '/shared/clan-frases.js';
import { cara, wide } from './comun.js';
import { Lista, hourOf, textOf } from './mensajes.js';
import { Pie, opening, when } from './escribir.js';
import { openRoom } from './salas.js';

const SOON_MS = 120_000, KEEP = 300, BURST = { n: 3, ms: 5_000 }, ASKED_MS = 600_000;
const ANSWERS = ['responder.yo-me-apunto', 'responder.ahora-no-puedo', 'responder.espera-que-acabo-una-cosa'], HELLOS = ['saludos.hola-clan', 'saludos.que-tal-estais'];
/** Para jugar ya, sin esperar a nadie. */
const ALONE = { private: '/online', crosswords: '/crucigramas', board: '/online', cards: '/clasicos', chess: '/ajedrez', draw: '/clasicos', tournament: '/jugar', 'chess-tournament': '/ajedrez' };

/** Lo que le falta para entrar. */
function Puerta({ ctx, clan }) {
  const off = clan.gate === 'online' || clan.chat === 'online';
  return h('div.clan-chat__puerta', guideEl({ guide: 'lumi', mood: off ? 'think' : 'happy', size: 130, animated: true }), h('h2', off ? 'El juego online está apagado para ti' : 'Falta un paso'),
    h('p', off ? 'Se cambia en la Zona de adultos.' : `${clan.teacher} todavía no ha dicho que eres de esta clase. En cuanto lo haga, entras al chat.`), h('p', h('b', 'El escudo y las misiones ya son tuyos.')),
    Button({ label: 'Ver las misiones', icon: 'misiones', onClick: () => ctx.navigate('/clan/misiones') }));
}

export async function ChatPanel({ ctx, clan, reload }) {
  const why = clan.gate ?? clan.chat, root = (kids) => h('section.clan-chat', { aria: { label: 'El chat del clan' } }, kids);
  if (why === 'off') return null;
  if (why) return { el: root(Puerta({ ctx, clan })), destroy: ws.on('class_approved', (m) => { if (m.groupId === clan.groupId) reload(); }) };

  const { groupId } = clan, url = `/clan/${groupId}/chat`, small = !clan.teaches && (ctx.session.me?.grade ?? 3) <= 2, me = ctx.session.me?.id;
  let { messages, more, state, pinned, phrases, dotOff } = await ctx.api.get(url, { signal: ctx.signal });
  let dead = false, read = 0, readTimer = 0, soon = 0, asked = null, heard = [], seenPins = null, lost = ws.status !== 'open', asking = null;

  /* ---------- arriba ---------- */
  const dots = clan.teaches ? null : h('button.clan-avisos', { type: 'button', aria: { label: 'Avisos del chat' }, dataset: { act: 'avisos' }, 'on:click': () => { ctx.sfx.play('click'); openSettings(); } }, h('span.clan-puntos', { aria: { hidden: 'true' } }, h('i'), h('i'), h('i')));
  const now = h('b'), top = h('div.clan-chat__estado', h('i', { aria: { hidden: 'true' } }), now, h('span', icon('ojo', { size: 20 }), 'Tu profe lo lee todo'), wide() ? dots : null);
  const pin = h('div.clan-fijo', { hidden: true }), voice = h('p.sr-only', { role: 'status', aria: { live: 'polite' } });
  function openSettings() {
    const m = openModal({ title: 'Avisos del chat', size: 'sm', class: 'modal--clan', content: [Switch({ checked: !dotOff, label: 'Avisarme', sub: 'Un punto en el escudo cuando hay mensajes', onChange: async (on) => { dotOff = !on; try { await ctx.api.patch(url, { dotOff }); } catch (e) { toast.error(ctx.api.messageOf(e), { id: 'clan' }); } } })], actions: [Button({ label: '¡Listo!', block: true, onClick: () => m.close() })] });
  }
  function paintTop() {
    now.textContent = opening(state);
    el.classList.toggle('es-abierto', state.open);
    pin.hidden = !pinned || seenPins === pinned.id;
    if (!pin.hidden) mount(pin, cara(pinned.by, 32), h('p', h('b', pinned.by.username), ' ', textOf(pinned, phrases)), IconButton({ icon: 'close', label: 'Quitarlo de arriba', size: 'sm', round: true, variant: 'ghost', onClick: () => { seenPins = pinned.id; paintTop(); } }));
    clearTimeout(soon);
    const ms = state.open && state.until !== null ? state.until - ws.serverNow() : 0;
    if (ms > 5_000 && ms < 86_400_000) soon = setTimeout(() => {      // para que nadie se quede a medias
      const id = `cierra-${state.until}`;
      if (!messages.some((m) => m.id === id)) { messages.push({ id, kind: 'local', body: `El chat cierra ${when(state.until).replace(/^\S+ /, '')}.`, at: ws.serverNow() }); paint(); }
    }, Math.max(0, ms - SOON_MS));
  }

  /* ---------- los mensajes ---------- */
  const list = Lista({ ctx, clan, small, onMenu, onOlder: older, onSolo: (game) => ctx.navigate(ALONE[game] ?? '/juegos') });
  const pie = Pie({ ctx, clan, small, onSay: send, onRoom: withRoom, onHelp: help });
  const el = root([top, pin, list.el, pie.el, voice]);
  const real = () => messages.filter((m) => m.kind !== 'local'), lastId = () => real().at(-1)?.id ?? 0;
  const canWrite = () => state.open && !state.me.muted;
  const paint = (to) => { list.paint({ messages, more, phrases, canWrite: canWrite(), to }); pie.update(context()); if (list.atEnd()) markRead(); };
  /** Las frases que vienen a cuento: detrás de una tarjeta, contestar; detrás de un saludo, saludar; y si alguien se apunta a lo que pregunté, crear la sala. */
  function context() {
    const last = real().at(-1), mine = asked && ws.serverNow() - asked.at < ASKED_MS ? messages.find((m) => !m.mine && m.at > asked.at && m.kind === 'phrase' && m.body?.id === ANSWERS[0]) : null;
    const asks = last?.kind === 'game' || (last?.kind === 'phrase' && findPhrase(phrases, last.body?.id)?.game), hello = last?.kind === 'phrase' && last.body?.id.startsWith('saludos.');
    return { hints: !last || last.mine ? [] : asks ? ANSWERS : hello ? HELLOS : [], extra: mine ? h('button.clan-frase.es-si', { type: 'button', dataset: { act: 'crear-sala' }, 'on:click': () => withRoom(asked.phrase) }, icon('jugar', { size: 26 }), `Crear la sala con ${mine.by.username}`) : null };
  }
  function add(m, fresh = true) {
    asking?.came.push(m);
    if (messages.some((one) => one.id === m.id)) return;
    const mine = m.by?.id === me, near = list.atEnd();
    messages.push({ ...m, mine, fresh });
    messages.sort((a, b) => a.at - b.at || (Number(a.id) || Infinity) - (Number(b.id) || Infinity));
    if (messages.length > KEEP && near) { messages = messages.slice(-KEEP); more = true; }
    paint(mine ? 'end' : undefined);
    if (fresh && !mine) announce(m);
  }
  /** Para quien no lo ve: de uno en uno y, si llegan muchos juntos, cuántos. */
  function announce(m) {
    const at = Date.now();
    heard = [...heard.filter((t) => at - t < BURST.ms), at];
    const text = m.by ? textOf(m, phrases) : '';
    voice.textContent = heard.length > BURST.n ? `${heard.length} mensajes nuevos` : text ? `${m.by.username}: ${text}` : voice.textContent;
  }
  async function older() {
    const first = real()[0];
    if (!first) return;
    try { const page = await ctx.api.get(url, { query: { before: first.id }, signal: ctx.signal }); messages = [...page.messages, ...messages]; more = page.more; paint('same'); } catch (e) { if (e?.name !== 'AbortError') toast.error(ctx.api.messageOf(e), { id: 'clan' }); }
  }
  /** Leído, como mucho cada 5 s. Solo con la pantalla a la vista. */
  function markRead() {
    const id = lastId();
    setDot(groupId, false);
    if (!id || id <= read || document.hidden || readTimer) return;
    read = id; ws.send('clan_read', { groupId, id }, { queue: false });
    readTimer = setTimeout(() => { readTimer = 0; if (!dead && list.atEnd()) markRead(); }, CLAN.chat.readMs);
  }

  /* ---------- mandar ---------- */
  async function send(kind, body, { sure = false } = {}) {
    try {
      const { wait } = await say(groupId, kind, body, { sure });
      pie.rest(wait);
      if (kind === 'phrase') { const phrase = findPhrase(phrases, body.id); if (phrase?.game) asked = { phrase, at: ws.serverNow() }; }
      return true;
    } catch (e) {
      const { code, details = {} } = e;
      if (code === 'clan_slow') { if (details.waitMs <= CLAN.chat.gap.max * 10) pie.rest(details.waitMs); else pie.note(e.message); } else if (code === 'clan_ask') pie.note(e.message, [Button({ label: 'Cambiarlo', size: 'sm', onClick: () => { pie.note(); pie.focus(); } }), Button({ label: 'Mandarlo', size: 'sm', variant: 'secondary', dataset: { act: 'mandarlo' }, onClick: () => pie.own(true) })]);
      else if (code === 'message_help') openCare(ctx, e.message);
      else if (code === 'rate_limited' && details.pausedUntil) change({ ...state, me: { ...state.me, pausedUntil: details.pausedUntil } });
      else if (code === 'clan_closed') { change({ ...state, open: false, next: details.next ?? null }); watch(); } else if (code === 'clan_muted') { change({ ...state, me: { ...state.me, muted: true, mutedUntil: details.mutedUntil ?? null } }); watch(); } else if (code === 'clan_phrases_only') { change({ ...state, me: { ...state.me, own: false } }); pie.note(e.message); } else pie.note(e.message);
      return false;
    }
  }
  /** «Sí, y aviso»: la sala de siempre, su tarjeta aquí, y a esperar en ella. */
  async function withRoom({ game }) {
    const room = await openRoom(ctx, game);
    if (!room || dead) return;
    tellClan(groupId, room.code).then(() => toast('Tu clan ya lo sabe.', { type: 'success', icon: 'check', id: 'clan-aviso' }), (e) => toast(e.message, { type: 'info', id: 'clan-aviso' }));
    room.go();
  }
  async function help() {
    if (!await confirmDialog({ title: 'Hablar con mi profe', message: `${clan.teacher} sabrá que quieres hablar. No sale en el chat.`, confirmLabel: 'Sí, avísale', cancelLabel: 'Ahora no' })) return;
    try { openCare(ctx, (await ctx.api.post(`${url}/help`)).message); } catch (e) { toast.error(ctx.api.messageOf(e), { id: 'clan' }); }
  }

  /* ---------- «···» ---------- */
  function onMenu(m) {
    if (m.removed || document.documentElement.classList.contains('has-modal')) return;
    const text = textOf(m, phrases);
    const act = (o) => Button({ block: true, ...o });
    const box = openModal({ title: m.mine ? 'Tu mensaje' : `De ${m.by.username}`, size: 'sm', class: 'modal--clan', content: h('p.clan-cita', text), actions: [
      act({ label: 'Escuchar', icon: 'altavoz-voz', variant: 'secondary', sound: false, onClick: () => ctx.tts.speak(text, { force: true }) }),
      m.mine ? act({ label: 'Borrar', icon: 'borrar', variant: 'danger', dataset: { act: 'borrar' }, onClick: async () => { try { await ctx.api.del(`${url}/${m.id}`); } catch (e) { toast.error(ctx.api.messageOf(e), { id: 'clan' }); } box.close(); } })
        : m.by.teacher ? null : act({ label: 'Esto no me ha gustado', icon: 'cruz', dataset: { act: 'no-me-gusta' }, onClick: async () => {
          try { await ctx.api.post(`${url}/report`, { id: m.id }); } catch (e) { box.close(); toast.error(ctx.api.messageOf(e), { id: 'clan' }); return; }
          box.close(); messages = messages.filter((one) => one.by?.id !== m.by.id || one.by?.teacher); paint('same');
          toast('Hecho. Ya no lo ves, y tu profe lo va a mirar. No se lo decimos a nadie más.', { type: 'success', id: 'clan-queja', duration: 9000 });
        } }),
    ].filter(Boolean) });
  }

  /* ---------- lo que llega ---------- */
  function change(next) { state = next; paintTop(); pie.update({ state }); if (!messages.length) list.paint({ messages, more, phrases, canWrite: canWrite(), to: 'same' }); }
  const watch = () => ws.send('clan_watch', { groupId, after: lastId() }, { queue: false });
  const mine = (fn) => (m) => { if (!dead && m.groupId === groupId) fn(m); };
  const offs = [
    ws.on('clan_state', mine(({ t: _t, groupId: _g, rid: _r, reload: again, ...next }) => {
      const shape = (s) => `${s.mode} ${s.by}`, other = shape(next) !== shape(state);
      change(next);
      if (again || other) refresh(again);
    })),
    ws.on('clan_msg', mine(({ m }) => add(m))),
    ws.on('clan_gone', mine(({ ids, by }) => {
      for (const id of ids) asking?.went.add(id);
      if (by === 'teacher') for (const m of messages) if (ids.includes(m.id) && m.mine) { m.removed = true; m.body = null; }
      messages = messages.filter((m) => !ids.includes(m.id) || m.removed); paint('same');
    })),
    ws.on('clan_game', mine(({ id, state: s, missing, alone }) => { const m = messages.find((one) => one.id === id); if (m?.body) { Object.assign(m, { alone }); m.body = { ...m.body, state: s, missing }; paint('same'); } })),
    ws.on('clan_dot', mine(() => { if (!document.hidden && list.atEnd()) setDot(groupId, false); })),
    ws.onStatus((s) => { el.classList.toggle('es-sin-red', s !== 'open'); if (s !== 'open') { lost = true; return; } watch(); if (lost) { lost = false; refresh(true); } }),
  ];
  /** Se ha perdido demasiado, o han cambiado las frases. Con `all`, también al volver de un corte: lo que ya no está (lo quitó el profe, se escondió, lo borraron) solo se sabe pidiéndolo entero. */
  async function refresh(all) {
    const mark = asking = { came: [], went: new Set() };      // lo que llegue o se vaya mientras contesta
    try {
      const next = await ctx.api.get(url, { signal: ctx.signal }), down = list.atEnd();
      if (dead || asking !== mark) return;
      ({ phrases, pinned } = next);
      if (all) {
        const has = new Set(next.messages.map((m) => m.id));
        messages = [...next.messages.filter((m) => !mark.went.has(m.id) || m.mine), ...mark.came.filter((m) => !has.has(m.id) && !mark.went.has(m.id)).map((m) => ({ ...m, mine: m.by?.id === me })), ...messages.filter((m) => m.kind === 'local')].sort((a, b) => a.at - b.at);
        more = next.more;
      }
      pie.update({ phrases }); paintTop(); paint(all && down ? 'end' : 'same');
    } catch { /* ya lo dirá el siguiente aviso */ } finally { if (asking === mark) asking = null; }
  }
  const onSee = () => { if (!document.hidden && list.atEnd()) markRead(); };
  document.addEventListener('visibilitychange', onSee);

  paintTop(); pie.update({ state, phrases, ...context() }); list.paint({ messages, more, phrases, canWrite: canWrite(), to: 'end' });
  watch();
  return {
    el, dots, onShow: () => { paint('end'); },
    destroy() { if (dead) return; dead = true; offs.forEach((off) => off()); document.removeEventListener('visibilitychange', onSee); clearTimeout(readTimer); clearTimeout(soon); ws.send('clan_leave', { groupId }, { queue: false }); list.destroy(); pie.destroy(); },
  };
}
