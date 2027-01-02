// Con lo que se escribe en el chat del clan (docs/CLAN.md §8, §9 y §10): frases por temas, emotes, su texto si el profe lo ha encendido, y siempre la mano para hablar con su profe.
//
//   Pie({ ctx, clan, small, onSay(tipo, cuerpo, { sure }), onRoom(frase), onHelp() })  → { el, update({ state, phrases, hints, extra }), rest(ms), note(texto, botones), focus(), destroy() }
//       state    el `clan_state` · hints: ids de las frases que vienen a cuento, las primeras · extra: un botón más, delante (o null)
//       onSay    devuelve true si ha salido: entonces se vacía lo escrito. Si no, se queda como estaba
//       rest(ms) lo que hay que esperar para mandar otro: una rayita que se llena. Nunca es un error
// Lo que se estaba escribiendo no se pierde: ni al cerrar el chat, ni con un descanso, ni al pasar a los emotes.
import { h, mount } from '/js/core/dom.js';
import { Button, IconButton } from '/js/ui/index.js';
import { EmoteWheel } from '/js/ui/emotes.js';
import { icon } from '/js/art/index.js';
import { control, onControl } from '/js/core/control.js';
import { myWheel, onWheel } from '/js/online/emote-wheel.js';
import { emoteStill } from '/js/art/emotes/index.js';
import { ws } from '/js/core/ws.js';
import { CLAN } from '/shared/clan.js';
import { DEFAULT_WHEEL, findEmote } from '/shared/emotes.js';
import { findPhrase, phraseText } from '/shared/clan-frases.js';
import { bocadillo, mano } from './comun.js';
import { hourOf } from './mensajes.js';

const TOPIC_ICONS = { ti: 'rayo', jugar: 'juegos', responder: 'check', saludos: 'amigos', animo: 'estrella', cuidar: 'corazon', partidas: 'corona', cole: 'clase', clan: 'escudo', hoy: 'perfil', profe: 'adultos' };
const START = ['saludos.hola-clan', 'responder.yo-me-apunto', 'cuidar.gracias', 'animo.mucho-animo', 'responder.vale', 'animo.enhorabuena'];
const ZONE = 'Europe/Madrid', dayKey = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }), weekday = new Intl.DateTimeFormat('es', { weekday: 'long', timeZone: ZONE }), date = new Intl.DateTimeFormat('es', { day: 'numeric', month: 'long', timeZone: ZONE });
/** «a las 17:00», «a la 1:00». */
const atHour = (at) => `${/^1:/.test(hourOf(at)) ? 'a la' : 'a las'} ${hourOf(at)}`;
/** «hoy a las 17:00», «mañana a las…», «el lunes a las…», «el 8 de enero a las…». */
export function when(at, now = ws.serverNow()) {
  const day = dayKey.format(at), days = Math.round((Date.parse(day) - Date.parse(dayKey.format(now))) / 86_400_000);
  return `${days <= 0 ? 'hoy' : days === 1 ? 'mañana' : days < 7 ? `el ${weekday.format(at)}` : `el ${date.format(at)}`} ${atHour(at)}`;
}
/** Lo de arriba del chat. Cerca de la hora, solo la hora: «Abierto hasta la 1:00». */
export function opening(state, now = ws.serverNow()) {
  if (!state.open) return 'Cerrado';
  if (state.until === null) return state.by === 'hand' ? 'Abierto. Lo cierra tu profe' : 'Abierto';
  return `Abierto hasta ${state.until - now < 20 * 3_600_000 ? atHour(state.until).slice(2) : when(state.until, now)}`;
}

export function Pie({ ctx, clan, small, onSay, onRoom, onHelp }) {
  let state = null, phrases = null, hints = [], extra = null, face = 'frases', topic = 'ti', step = null, wheel = null, emotes = [], busy = false, timer = 0, dead = false;
  const el = h('footer.clan-pie'), notes = h('div.clan-pie__nota', { role: 'status', hidden: true }), wait = h('i.clan-pie__espera', { aria: { hidden: 'true' } });
  const help = clan.teaches ? null : h('button.clan-ayuda', { type: 'button', aria: { label: 'Quiero hablar con mi profe' }, dataset: { act: 'ayuda' }, 'on:click': () => onHelp() }, mano(28), h('span', 'Mi profe'));
  const bigHelp = clan.teaches ? null : Button({ label: 'Quiero hablar con mi profe', size: 'sm', variant: 'secondary', icon: mano(24), dataset: { act: 'ayuda' }, onClick: () => onHelp() });

  /* ---------- mandar ---------- */
  function lock(on) { busy = on; el.classList.toggle('es-espera', on); for (const b of el.querySelectorAll('[data-manda]')) b.setAttribute('aria-disabled', String(on)); }
  function rest(ms) {
    clearTimeout(timer);
    if (ms <= 0) { lock(false); return; }
    el.style.setProperty('--espera', `${ms}ms`); el.classList.remove('es-cuenta'); void el.offsetWidth; el.classList.add('es-cuenta');
    lock(true);
    timer = setTimeout(() => { el.classList.remove('es-cuenta'); lock(false); }, ms);
  }
  async function send(kind, body, opts) {
    if (busy || dead) return false;
    note(); lock(true); ctx.sfx.play('pop');
    const ok = await onSay(kind, body, opts);
    if (!el.classList.contains('es-cuenta')) lock(false);
    return ok;
  }
  function note(text = '', buttons = []) { notes.hidden = !text; mount(notes, text ? [h('p', text), buttons.length ? h('div', buttons) : null] : []); }

  /* ---------- su texto ---------- */
  const input = h('input', { type: 'text', maxlength: CLAN.chat.chars, placeholder: 'Escribe a tu clan…', autocomplete: 'off', enterkeyhint: 'send', aria: { label: 'Escribe a tu clan' } });
  const go = IconButton({ icon: 'next', label: 'Enviar', variant: 'primary', round: true, size: 'sm', sound: false, dataset: { manda: '1', act: 'enviar' }, attrs: { type: 'submit' } });
  const left = h('small', { aria: { hidden: 'true' } });
  const write = h('form.clan-escribir', { 'on:submit': (e) => { e.preventDefault(); own(); } }, input, left, go);
  input.addEventListener('input', () => { const n = CLAN.chat.chars - input.value.length; left.textContent = n <= 20 ? String(n) : ''; note(); });
  async function own(sure = false) {
    const text = input.value.trim();
    if (!text || busy) return;
    if (await send('own', text, { sure })) { if (input.value.trim() === text) { input.value = ''; left.textContent = ''; } input.focus({ preventScroll: true }); }
  }

  /* ---------- las frases ---------- */
  const words = h('div.clan-frases', { role: 'group', aria: { label: 'Frases' } }), topics = h('div.clan-temas', { role: 'group', aria: { label: 'Temas' }, 'on:keydown': arrows });
  const hear = (text) => h('button.clan-oir', { type: 'button', aria: { label: `Escuchar: ${text}` }, 'on:click': () => ctx.tts.speak(text, { force: true }) }, icon('altavoz-voz', { size: 24 }));
  const artOf = (p) => (!p.art ? null : p.art.startsWith('e:') ? emoteStill(p.art.slice(2), { size: 36 }) : icon(p.art, { size: 32 }));
  function phraseButton(p) {
    const text = p.text.replace(/\{\w+\}/, '…'), b = h('button.clan-frase', { type: 'button', dataset: { frase: p.id, manda: '1' }, 'on:click': () => pick(p) }, small ? artOf(p) : null, h('span', text));
    return small ? h('span.clan-dibujada', b, hear(text)) : b;
  }
  function pick(p) {
    if (busy) return;
    if (p.slot || p.game) { ctx.sfx.play('click'); step = p; paintWords(true); } else send('phrase', { id: p.id });
  }
  function chosen() {
    if (topic !== 'ti') return phrases.topics.find((t) => t.id === topic)?.phrases ?? [];
    const can = (id) => phrases.topics.flatMap((t) => t.phrases).find((p) => p.id === id);
    return [...new Set([...hints, ...phrases.often, ...START])].map(can).filter((p) => p && (!small || p.small)).slice(0, 9);
  }
  /** Las del tema; o, si la elegida tiene un hueco o abre una sala, lo que hay que decir antes. */
  function paintWords(focus = false) {
    if (!phrases) return;
    words.scrollTop = 0;
    const back = () => h('button.clan-frase.es-volver', { type: 'button', aria: { label: 'Volver a las frases' }, 'on:click': () => { ctx.sfx.play('back'); step = null; paintWords(true); } }, icon('flecha-atras', { size: 22 }));
    if (step?.game) {
      const p = step;
      mount(words, h('p.clan-frases__tema', h('b', p.text), ' ¿Creo la sala?'), back(),
        h('button.clan-frase.es-si', { type: 'button', dataset: { act: 'crear-sala', manda: '1' }, 'on:click': async () => { if (busy) return; lock(true); note('Creando la sala…'); await onRoom(p); note(); lock(false); } }, icon('jugar', { size: 26 }), 'Sí, y aviso'),
        h('button.clan-frase', { type: 'button', dataset: { act: 'solo-preguntar', manda: '1' }, 'on:click': async () => { if (await send('phrase', { id: p.id })) { step = null; paintWords(); } } }, 'Solo preguntar'));
    } else if (step) {
      const p = step;
      mount(words, h('p.clan-frases__tema', h('b', p.text.replace(/\{\w+\}/, '…'))), back(), (phrases.slots[p.slot] ?? []).map((o) => h('button.clan-frase', { type: 'button', dataset: { hueco: o.id, manda: '1' }, aria: { label: phraseText(phrases, { id: p.id, v: o.id }) }, 'on:click': async () => { if (await send('phrase', { id: p.id, v: o.id })) { step = null; paintWords(); } } }, o.text)));
    } else mount(words, topic === 'ti' && extra ? extra : null, chosen().filter((p) => !small || p.small).map(phraseButton));
    if (busy) lock(true);
    if (focus) words.querySelector(step ? '.clan-frase:not(.es-volver)' : '.clan-frase')?.focus({ preventScroll: true });
  }
  function paintTopics() {
    const all = [{ id: 'ti', name: 'Para ahora' }, ...phrases.topics].filter((t) => t.id === 'ti' || t.phrases.some((p) => !small || p.small));
    if (!all.some((t) => t.id === topic)) topic = 'ti';
    mount(topics, all.map((t) => h('button', { type: 'button', class: { 'es-esta': t.id === topic }, title: t.name, tabindex: t.id === topic ? 0 : -1, aria: { label: t.name, pressed: String(t.id === topic) }, dataset: { tema: t.id }, 'on:click': (e) => { ctx.sfx.play('click'); topic = t.id; step = null; paintTopics(); paintWords(); const on = topics.querySelector('.es-esta'); if (!e.detail) on.focus(); on.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } }, icon(TOPIC_ICONS[t.id] ?? 'sala', { size: 24 }), h('span', t.name))));
  }
  function arrows(e) {
    const dir = { ArrowRight: 1, ArrowLeft: -1 }[e.key], all = [...topics.children], at = all.indexOf(e.target.closest('button'));
    if (!dir || at < 0) return;
    e.preventDefault(); all[(at + dir + all.length) % all.length].focus();
  }

  /* ---------- los emotes: la rueda de siempre, sin los que pican (aquí podrían sentarle mal a alguien) ---------- */
  const spin = h('div.clan-emotes');
  async function loadWheel() {
    const own = await myWheel().catch(() => null);
    if (dead) return;
    emotes = [...new Set([...(own ?? []), ...DEFAULT_WHEEL])].filter((id) => findEmote(id) && !findEmote(id).pica).slice(0, 8);
    if (wheel) wheel.update({ wheel: emotes }); else { wheel = EmoteWheel({ variant: 'panel', wheel: emotes, onEmote: (emote) => send('emote', emote.id) }); mount(spin, wheel); }
  }
  const offWheel = onWheel(() => loadWheel());

  /* ---------- todo junto ---------- */
  const tab = (id, pic, text) => h('button', { type: 'button', class: { 'es-esta': face === id }, aria: { pressed: String(face === id) }, dataset: { cara: id }, 'on:click': (e) => { ctx.sfx.play('click'); face = id; paint(); if (!e.detail) el.querySelector(`[data-cara="${id}"]`).focus(); } }, pic, h('span', text));
  const aviso = (pic, title, text) => mount(el, h('div.clan-pie__aviso', icon(pic, { size: 36 }), h('p', h('b', title), ' ', text, input.value.trim() ? h('small', 'Lo que estabas escribiendo está guardado.') : null)), bigHelp);
  function paint() {
    const { me } = state, can = state.open && !me.muted, paused = me.pausedUntil !== null && me.pausedUntil > ws.serverNow(), on = control.emotesOn();
    el.classList.toggle('es-aviso', !can && !clan.teaches);
    if (!clan.teaches && me.muted) { aviso('pausa', 'Tu profe te ha puesto en pausa.', 'Puedes leer, jugar y ayudar al clan como siempre.'); return; }
    if (!clan.teaches && !state.open) { aviso('reloj', state.next === null ? 'Cerrado. Lo abrirá tu profe.' : `Cerrado. Abre ${when(state.next)}.`, 'Puedes leer.'); return; }
    if (!on && face === 'emotes') face = 'frases';
    if (!wheel && on && !clan.teaches) loadWheel();
    const tools = h('div.clan-pie__tipos', small && on ? spin : clan.teaches ? null : [tab('frases', bocadillo(22), 'Frases'), on ? tab('emotes', h('span.clan-mini', emoteStill('choca', { size: 30 })), 'Emotes') : null], help);
    const pause = me.own && paused ? h('p.clan-pie__pausa', icon('reloj', { size: 22 }), 'Un descanso de 15 minutos para escribir. Las frases las tienes ahí.') : null;
    const typing = document.activeElement === input;
    mount(el, wait, notes, tools, me.own && !paused ? write : null, pause, ...(face === 'emotes' && !small ? [spin] : [topics, words]));
    if (typing && input.isConnected) input.focus({ preventScroll: true });
    if (busy) lock(true);
  }
  function update(next) {
    const was = phrases, hinted = hints.join() + (extra ? 1 : 0);
    if (next.state) state = next.state;
    if (next.phrases) phrases = next.phrases;
    if (next.hints) hints = next.hints;
    if ('extra' in next) extra = next.extra;
    if (phrases !== was) paintTopics();
    if (phrases !== was || (hinted !== hints.join() + (extra ? 1 : 0) && topic === 'ti' && !step && !words.contains(document.activeElement))) paintWords();      // con el teclado encima no se cambian de sitio
    if (next.state) { paint(); if (state.me.wait > 0) rest(state.me.wait); }
  }
  onControl(ctx, () => { if (state) paint(); });
  return { el, update, rest, note, own, focus: () => input.focus(), phraseOf: (id) => findPhrase(phrases, id), destroy() { dead = true; clearTimeout(timer); offWheel(); wheel?.destroy(); } };
}
