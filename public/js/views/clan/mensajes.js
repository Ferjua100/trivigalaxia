// Lo que se lee en el chat del clan (docs/CLAN.md §8 a §12): burbujas, emotes, tarjetas de partida, avisos y los saludos iguales juntos.
//
//   Lista({ ctx, clan, small, onMenu(mensaje), onOlder(), onSolo(juego) })  → { el, paint({ messages, more, phrases, canWrite, to }), destroy() }
//       messages  de viejo a nuevo, como los da el servidor, más { fresh } si acaba de llegar y { alone } en una tarjeta a la que no ha ido nadie
//       to        'end': al final, pase lo que pase · 'same': sin moverse de donde se está leyendo · sin decirlo: al final solo si ya estaba ahí
//       atEnd()   ¿se está viendo lo último?
// Solo se toca lo que cambia: lo demás se queda donde está, sin perder el foco ni repetirse en un lector de pantalla.
import { h } from '/js/core/dom.js';
import { Button } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { ws } from '/js/core/ws.js';
import { emoteEl, emoteMs, emoteStill } from '/js/art/emotes/index.js';
import { escudoEl } from '/js/art/clan/escudo.js';
import { findEmote } from '/shared/emotes.js';
import { CLAN } from '/shared/clan.js';
import { phraseText } from '/shared/clan-frases.js';
import { MISSIONS, bocadillo, cara } from './comun.js';
import { GAMES } from './salas.js';

const ZONE = 'Europe/Madrid', RUN_MS = 300_000, MERGE = ['saludos', 'animo'];
const hour = new Intl.DateTimeFormat('es', { hour: 'numeric', minute: '2-digit', timeZone: ZONE }), dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }), dayName = new Intl.DateTimeFormat('es', { weekday: 'long', day: 'numeric', month: 'long', timeZone: ZONE });
const TONES = ['#FFB86B', '#8FD8FF', '#8BE28F', '#C3B4FF', '#FF9ECD', '#FFE08A', '#7FE8D2', '#FFA9A0'];
const ROOM = { full: 'Está llena', started: 'Ya ha empezado', gone: 'Ya no está' };
const emoteView = (ctx) => ctx.session.me?.settings?.emotes ?? 'move';
const topicOf = (id) => id.split('.')[0];
export const hourOf = (at) => hour.format(at);

/** Lo que dice un mensaje, para leerlo en voz alta. */
export function textOf(m, phrases) {
  if (m.kind === 'phrase') return phraseText(phrases, m.body);
  if (m.kind === 'emote') return findEmote(m.body)?.name ?? '';
  if (m.kind === 'game') return `${m.by.username} busca gente para ${m.body.name}`;
  return typeof m.body === 'string' ? m.body : '';
}

/** Un emote: quieto, salvo al llegar (una vez) y al tocarlo. */
function Emote(ctx, id, fresh) {
  const emote = findEmote(id), view = emoteView(ctx);
  if (!emote || view === 'off') return h('p', emote?.name ?? 'Un emote');
  const box = h('button.clan-emote', { type: 'button', aria: { label: `${emote.name}. Verlo moverse` }, 'on:click': play }, emoteStill(id, { size: 96 }), h('em', { aria: { hidden: 'true' } }, emote.name));
  let timer = 0, live = null;
  function rest() { clearTimeout(timer); if (!live) return; live.destroy(); live = null; box.classList.remove('es-vivo'); }
  function play() {
    rest();
    const one = live = emoteEl(id, { size: 96 });
    one.ready.then((ok) => { if (!ok || live !== one) return; box.classList.add('es-vivo'); timer = setTimeout(rest, Math.max(1200, emoteMs(id) || 0)); });
    box.prepend(one);
  }
  if (fresh && view === 'move') play();
  return box;
}

export function Lista({ ctx, clan, small, onMenu, onOlder, onSolo }) {
  const list = h('ol.clan-chat__lista', { role: 'log', tabindex: 0, aria: { label: 'Mensajes del clan', live: 'off' } }), down = h('button.clan-chat__nuevos', { type: 'button', hidden: true, 'on:click': () => { toEnd(); ctx.sfx.play('click'); } }, 'Mensajes nuevos', icon('flecha-abajo', { size: 20 }));
  const el = h('div.clan-chat__caja', list, down), nodes = new Map(), me = ctx.session.me?.id;
  const atEnd = () => list.scrollHeight - list.scrollTop - list.clientHeight < 40;
  const toEnd = () => { list.scrollTop = list.scrollHeight; down.hidden = true; };
  const older = h('li.clan-antes', Button({ label: 'Ver los de antes', icon: 'up', size: 'sm', variant: 'secondary', dataset: { act: 'antes' }, onClick: () => onOlder() }));
  list.addEventListener('scroll', () => { if (!down.hidden && atEnd()) down.hidden = true; }, { passive: true });
  // que crezca la caja de escribir, o que se acabe de dibujar un emote, no aparta de lo último
  let stuck = true;
  list.addEventListener('scroll', () => { stuck = atEnd(); }, { passive: true });
  const grow = new ResizeObserver(() => { if (stuck) toEnd(); });
  grow.observe(list);

  const more = (m) => h('button.clan-msj__mas', { type: 'button', aria: { label: m.mine ? 'Más, sobre tu mensaje' : `Más, sobre el mensaje de ${m.by.username}` }, dataset: { mas: m.id }, 'on:click': () => onMenu(m) }, h('i'), h('i'), h('i'));
  const who = (m) => h('b.clan-msj__quien', { style: { '--tono': TONES[m.by.id % TONES.length] } }, m.by.username, m.by.teacher ? h('i', 'Profe') : null);
  function bubble(m, { follow, time }, phrases) {
    const removed = m.removed, text = removed ? 'Tu profe ha quitado este mensaje. Si no sabes por qué, pregúntaselo.' : textOf(m, phrases), teacher = m.by.teacher;
    const li = h('li.clan-msj', { class: { 'es-mio': m.mine, 'es-profe': teacher, 'es-seguido': follow, 'es-emote': m.kind === 'emote' && !removed, 'es-quitado': removed }, dataset: { id: m.id } }, m.mine ? null : follow ? h('span.clan-cara') : cara(m.by, 40),
      h('div', m.mine || follow ? null : who(m), m.mine ? h('span.sr-only', 'Tú: ') : null, h('div.clan-msj__fila', m.kind === 'emote' && !removed ? Emote(ctx, m.body, m.fresh) : h('p', text),
        small && m.kind !== 'emote' && !removed ? h('button.clan-oir', { type: 'button', aria: { label: 'Escuchar' }, 'on:click': () => ctx.tts.speak(text, { force: true }) }, icon('altavoz-voz', { size: 24 })) : null, removed || clan.teaches ? null : more(m)), time ? h('time', hourOf(m.at)) : null));
    if (!removed && !clan.teaches) {      // mantener pulsado, además del botón; en un iPhone no llega `contextmenu`
      let timer = 0;
      const stop = () => clearTimeout(timer), box = li.querySelector('.clan-msj__fila');
      box.addEventListener('contextmenu', (e) => { e.preventDefault(); stop(); onMenu(m); });
      box.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') timer = setTimeout(() => onMenu(m), 550); });
      for (const type of ['pointerup', 'pointercancel', 'pointermove', 'pointerleave']) box.addEventListener(type, stop);
    }
    return li;
  }
  function card(m) {
    const { game, name, state, missing, href } = m.body, open = state === 'open' && href, { icon: pic } = GAMES[game] ?? GAMES.private;
    if (m.alone) return h('li.clan-partida.es-sola', { dataset: { id: m.id } }, icon(pic, { size: 40 }), h('div', h('b', 'Ahora están a otra cosa.'), h('small', '¿Jugamos ya?')), Button({ label: 'Jugar', size: 'sm', dataset: { act: 'jugar-ya' }, onClick: () => onSolo(game) }));
    return h('li.clan-partida', { class: { 'es-cerrada': !open }, dataset: { id: m.id } }, icon(pic, { size: 40 }), h('div', h('b', m.mine ? 'Buscas gente' : `${m.by.username} busca gente`), h('small', `${name} · ${open ? (missing === 1 ? 'falta 1' : `faltan ${missing}`) : ROOM[state] ?? ROOM.gone}`)),
      open ? Button({ label: m.mine ? 'Volver' : 'Unirme', size: 'sm', dataset: { act: 'unirme' }, onClick: () => ctx.navigate(href.slice(1)) }) : null);
  }
  function news(m) {
    const { id } = m.body;
    const [pic, title, text] = id === 'mission' ? [icon('trofeo', { size: 36 }), '¡Misión cumplida!', MISSIONS[m.body.mission] ?? ''] : id === 'named' ? [escudoEl(m.body.shield, { level: clan.level, size: 36 }), '¡Ya tenemos escudo!', `Somos ${m.body.name}.`] : id === 'level' ? [escudoEl(clan.shield, { level: m.body.level, size: 36 }), '¡El clan ha subido de nivel!', `Ya es el ${m.body.level}.`] : [];
    return title ? h('li.clan-aviso', pic, h('span', h('b', title), ' ', text)) : null;
  }
  const together = (group, phrases) => h('li.clan-saludo', h('span', group.slice(0, 3).map((m) => cara(m.by, 34))), h('p', textOf(group[0], phrases)), h('small', `de ${group.length} personas`));
  function dayOf(at) {
    const key = dayKey.format(at), now = ws.serverNow();
    if (key === dayKey.format(now)) return 'Hoy';
    return key === dayKey.format(now - 86_400_000) ? 'Ayer' : dayName.format(at);
  }

  /** Lo que tiene que haber, en orden: [llave, de qué depende, cómo se hace]. */
  function plan(messages, phrases) {
    const out = [];
    let day = null, prev = null;
    const say = (m, same) => (m.kind === 'phrase' && MERGE.includes(topicOf(m.body?.id ?? '')) && !m.removed && !m.by.teacher ? same === undefined || (m.body.id === same.body?.id && m.body.v === same.body?.v) : false);
    for (let i = 0; i < messages.length; i++) {
      const m = messages[i], key = dayKey.format(m.at);
      if (key !== day) { day = key; prev = null; const label = dayOf(m.at); out.push([`dia-${key}`, label, () => h('li.clan-dia', label)]); }
      if (m.kind === 'local') { out.push([m.id, '', () => h('li.clan-aviso.es-hora', icon('reloj', { size: 24 }), h('span', m.body))]); prev = null; continue; }
      if (m.kind === 'system' && m.body.id === 'level' && messages[i + 1]?.kind === 'system' && messages[i + 1].body.id === 'level') continue;      // varios niveles de golpe: solo el último
      if (m.kind === 'system') { out.push([`m${m.id}`, '', () => news(m)]); prev = null; continue; }
      if (m.kind === 'game' && !m.removed) { out.push([`m${m.id}`, `${m.body.state} ${m.body.missing} ${m.alone ?? ''}`, () => card(m)]); prev = null; continue; }
      if (say(m)) {
        const group = [m];
        while (messages[i + 1] && say(messages[i + 1], m) && messages[i + 1].at - messages[i].at < CLAN.chat.mergeMs && dayKey.format(messages[i + 1].at) === key) { i++; if (!group.some((one) => one.by.id === messages[i].by.id)) group.push(messages[i]); }
        if (group.length > 1) { out.push([`j${m.id}`, String(group.length), () => together(group, phrases)]); prev = null; continue; }
      }
      if (!m.removed && !textOf(m, phrases)) continue;      // una frase que esta versión no conoce
      const next = messages[i + 1], run = (a, b) => Boolean(a && b) && a.by?.id === b.by?.id && b.at - a.at < RUN_MS && !['game', 'system', 'local'].includes(a.kind) && !['game', 'system', 'local'].includes(b.kind) && dayKey.format(a.at) === dayKey.format(b.at);
      const shape = { follow: run(prev, m), time: !run(m, next) };
      out.push([`m${m.id}`, `${shape.follow} ${shape.time} ${m.removed ?? ''}`, () => bubble(m, shape, phrases)]);
      prev = m;
    }
    return out;
  }

  function paint({ messages, more: before, phrases, canWrite = true, to = null }) {
    const end = to === 'end' || (to !== 'same' && atEnd()), from = list.scrollHeight - list.scrollTop, had = nodes.size;
    const wanted = plan(messages, phrases), keep = new Set(wanted.map(([key]) => key));
    for (const [key, one] of nodes) if (!keep.has(key)) { one.el?.remove(); nodes.delete(key); }
    older.hidden = !before;
    if (older.parentElement !== list) list.prepend(older);
    let at = older;
    for (const [key, sig, make] of wanted) {
      let one = nodes.get(key);
      if (!one || one.sig !== sig) { const next = make(); if (one?.el) { if (next) one.el.replaceWith(next); else one.el.remove(); } one = { sig, el: next }; nodes.set(key, one); }
      if (!one.el) continue;
      if (at.nextSibling !== one.el) at.after(one.el);
      at = one.el;
    }
    list.querySelector('.clan-vacio')?.remove();
    if (!messages.length) at.after(h('li.clan-vacio', bocadillo(56), h('p', h('b', 'Aún no hay mensajes.'), canWrite ? ' Puedes empezar con un «¡Hola, clan!».' : null)));
    for (const m of messages) delete m.fresh;
    if (end) { stuck = true; toEnd(); } else if (to === 'same') list.scrollTop = list.scrollHeight - from; else if (had) down.hidden = false;
  }
  return { el, list, paint, atEnd, destroy: () => grow.disconnect() };
}
