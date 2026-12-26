// TriviGalaxia — LOS DEBERES · piezas que comparten sus pantallas: el guía que habla, el botón de la voz, las luces y «cambiar de persona».

import { h, s } from '/js/core/dom.js';
import { Button, IconButton, confirmDialog, glyph } from '/js/ui/index.js';
import { avatarEl, guideEl, icon } from '/js/art/index.js';
import { voice } from './datos.js';
import { notYou } from './textos.js';

/** Un sobre: el mensaje de su profe. */
export const sobre = () => s('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('rect', { x: 2, y: 4.5, width: 20, height: 15, rx: 3, fill: '#FFF6DC', stroke: '#7A4A22', 'stroke-width': 1.8 }), s('path', { d: 'M3 6.5l9 7 9-7', fill: 'none', stroke: '#7A4A22', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }), s('circle', { cx: 12, cy: 13.6, r: 2.3, fill: '#FF6B8A' }));

/** El guía de cada cual, de adorno. */
export const Guia = (mood = 'happy', cls) => h('span.dbr-guia', { class: cls, aria: { hidden: 'true' } }, guideEl({ size: null, mood, animated: true }));
/** El guía y lo que dice. Si la voz está puesta lo lee quien pinta la pantalla. */
export const Dice = (text, { mood = 'happy', sub = null, class: cls } = {}) => h('div.dbr-dice', { class: cls }, Guia(mood), h('p.dbr-dice__globo', h('span', text), sub ? h('small', sub) : null));

/**
 * El botón grande de la voz (§18): siempre a la vista dentro de los deberes; si está puesta, la calla, y si no, la pone.
 * @param {{ read?: () => string|null }} o  read: lo que se lee al ponerla (null: ya lo ha leído quien llama)
 */
export function VoiceButton(ctx, id, { read, onChange } = {}) {
  if (!ctx.tts.supported) return null;
  const el = IconButton({ icon: icon('altavoz-voz', { size: null }), label: 'Leer en voz alta', round: true, class: 'dbr-voz', sound: false, attrs: { 'data-focus-key': 'voz' }, onClick: () => {
    const on = !voice.on(ctx, id);
    voice.set(ctx, on); paint();
    if (on) { const text = read?.(); if (text !== null) voice.say(ctx, id, text || 'Voz puesta.', { force: true }); }
    onChange?.(on);
  } });
  function paint() {
    const on = voice.on(ctx, id), label = on ? 'Callar la voz' : 'Leer en voz alta';
    el.classList.toggle('es-puesta', on); el.setAttribute('aria-label', label); el.title = label;
  }
  paint();
  return Object.assign(el, { paint });
}

/** Las respuestas, en luces: llena con marca si salió a la primera; hueca si se resistió. Con forma, además de color. */
export const Luces = (list) => h('div.dbr-luces', { aria: { hidden: 'true' }, class: { 'son-muchas': list.length > 15 } }, list.map((ok) => h('i', { class: ok ? 'es-si' : 'es-no' }, ok ? glyph('check') : null)));

/** En casa la tableta es de varios: cerrar la sesión y a la portada. */
export async function changePerson(ctx) {
  const name = ctx.session.me?.username ?? '';
  const ok = await confirmDialog({ title: 'Cambiar de persona', icon: 'salir', message: 'Tus deberes se quedan guardados. Para volver tendrás que escribir tu apodo y tu contraseña.', confirmLabel: 'Cambiar de persona', cancelLabel: `Soy ${name}` });
  if (!ok || ctx.signal.aborted) return;
  await ctx.session.logout();
  await ctx.navigate('/', { replace: true, force: true });
}
/** Cara, nombre y «¿No eres Nora? Cambiar de persona». */
export function Persona(ctx, { ask = true, class: cls } = {}) {
  const me = ctx.session.me ?? {};
  return h('div.dbr-yo', { class: cls }, h('span.dbr-yo__cara', { aria: { hidden: 'true' } }, avatarEl(me.equipped?.avatar, { size: null })), h('b', me.username),
    ask ? h('button.dbr-yo__cambiar', { type: 'button', 'data-focus-key': 'cambiar-persona', 'on:click': () => { ctx.sfx.play('click'); changePerson(ctx); } }, h('span', notYou(me.username)), ' ', h('u', 'Cambiar de persona')) : null);
}

/** Pantalla de «no se ha podido» con un solo botón. */
export const Aviso = ({ mood = 'happy', title, text, label, icon: name, onClick }) => h('div.dbr-libre', { role: 'alert' }, Guia(mood, 'dbr-libre__guia'), title ? h('h2', title) : null, text ? h('p', text) : null, Button({ label, icon: name, size: 'lg', attrs: { 'data-autofocus': '' }, onClick }));
