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
 * La voz (§18), siempre a la vista dentro de los deberes. Son dos botones, para que quien quiera oírlo otra vez no la apague sin querer: el grande LEE
 * (y, si estaba callada, la pone); el pequeño, con el altavoz tachado, la calla, y solo sale si está puesta.
 * @param {{ read?: () => string|null, onlyMute?: boolean }} o  read: lo que se lee (null: ya lo ha leído quien llama) · onlyMute: la pantalla ya tiene su «Escuchar»
 */
export function VoiceButton(ctx, id, { read, onChange, onlyMute = false } = {}) {
  if (!ctx.tts.supported) return null;
  const set = (on) => { if (voice.on(ctx, id) === on) return; voice.set(ctx, on); paint(); onChange?.(on); };
  const say = IconButton({ icon: icon('altavoz-voz', { size: null }), label: 'Leer en voz alta', round: true, class: 'dbr-voz', sound: false, attrs: { 'data-focus-key': 'voz' }, onClick: () => {
    set(true);
    const text = read?.();
    if (text !== null) voice.say(ctx, id, text || 'Voz puesta.', { force: true });
  } });
  const mute = IconButton({ icon: icon('sonido-off', { size: null }), label: 'Callar la voz', round: true, size: 'sm', variant: 'secondary', class: 'dbr-voz-no', sound: false, attrs: { 'data-focus-key': 'voz-no' }, onClick: () => { set(false); say.focus({ preventScroll: true }); } });
  const el = h('span.dbr-voces', mute, say);
  function paint() {
    const on = voice.on(ctx, id);
    say.classList.toggle('es-puesta', on); mute.hidden = !on; say.hidden = onlyMute && on;
    say.setAttribute('aria-label', on ? 'Leer otra vez' : 'Leer en voz alta'); say.title = say.getAttribute('aria-label');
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
