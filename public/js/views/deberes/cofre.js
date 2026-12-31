// TriviGalaxia — LOS DEBERES · el cofre y el final (docs/DEBERES.md §9 y §15.6). «Abrir el cofre» y «Repasar 3», igual de grandes. El servidor ya lo ha
// guardado en «Cofres»: si se va la luz, está. Si hay que mirar tres con calma, primero eso.

import { h, reducedMotion } from '/js/core/dom.js';
import { Button, RewardChips, showRewards, toast } from '/js/ui/index.js';
import { chestEl } from '/js/art/index.js';
import { paradaEl } from '/js/art/deberes.js';
import { playPath } from '/js/core/games.js';
import { applyWallet } from '../inicio/comun.js';
import { Guia, VoiceButton, changePerson } from './comun.js';
import { chestWaits, keepChest, openChest, voice } from './datos.js';
import { holdExtra, inChest, showExtra } from './premios.js';
import { paintSky } from './fin.js';
import { LOOK_BUTTON, LOOK_DONE, OTHER_PERSON, PRACTICE, chestOf, fixedText, resistText } from './textos.js';

/**
 * @param {object} card el camino, al día
 * @param {{ today: string, finish?: object|null, looked?: boolean, onFix: () => any, onBack: () => any, onPath: () => any }} o
 *   finish: si se acaba de terminar · looked: viene de mirar las tres
 */
export function Cofre(ctx, card, { today, finish = null, looked = false, onFix, onBack, onPath }) {
  const kind = card.chest === 'look' ? 'look' : finish?.chest ?? (card.chestSaved === true || chestWaits(ctx, card.id) ? 'wood' : null);
  if (kind === 'wood' && finish) keepChest(ctx, card.id);
  const text = chestOf(kind, card, { today, bonus: finish?.bonus || undefined });
  let state = kind === 'look' ? 'look' : kind === 'wood' ? 'closed' : 'open', gains = null;
  const says = () => (state === 'closed' && looked ? LOOK_DONE : text.guide);
  const sky = h('div.dbr-fin__cielo', { aria: { hidden: 'true' } }), sheet = h('div.dbr-fin__hoja'), live = h('p.sr-only', { role: 'status' });
  const read = () => [text.title, text.first, says()].filter(Boolean).join('. ').replace(/([!.?])\./g, '$1');
  const el = h('section.dbr-fin.dbr-cofre', sky, h('header', VoiceButton(ctx, card.id, { read }), h('h1', text.title), h('p', card.title)), sheet, live);
  const scene = paintSky(ctx, el, sky, sheet, { open: () => state === 'open' });

  const fix = (o = {}) => (card.canFix > 0 ? Button({ label: resistText(card.canFix), icon: paradaEl({ tipo: 'faro' }), variant: 'secondary', size: 'lg', onClick: onFix, ...o }) : null);
  async function open() {
    if (state !== 'closed') return;
    try {
      const before = { ...(ctx.store.get('me') ?? {}) }, res = await openChest(ctx, card.id);
      if (ctx.signal.aborted) return;
      state = 'open';
      ctx.sfx.play('chestOpen');
      if (!reducedMotion()) ctx.particles.confetti({ count: 90 });
      if (!res) toast('Tu cofre ya estaba abierto.', { icon: 'regalo' });
      gains = res?.rewards ?? null;
      if (res?.wallet) applyWallet(ctx, res.wallet);
      paint();
      // Lo de dentro del cofre, y después, juntas y una sola vez, las demás cosas ganadas en estos deberes
      if (gains) holdExtra(ctx, { levelUps: gains.levelUps, achievements: gains.achievements, missions: gains.missions, guides: gains.guides, emotes: gains.emotes });
      if (gains) await showRewards(inChest(gains), { signal: ctx.signal, title: '¡Tu cofre!', before: { coins: before.coins ?? 0, gems: before.gems ?? 0 } });
      await showExtra(ctx, card.id);
      focus();
    } catch (e) { if (e?.name !== 'AbortError') toast(e?.message || 'No se ha podido abrir. Prueba otra vez.', { type: 'error' }); }
  }
  const focus = () => { if (!ctx.signal.aborted) sheet.querySelector('[data-autofocus]')?.focus({ preventScroll: true }); };
  const small = (o) => Button({ size: 'sm', variant: 'secondary', ...o });
  function paint() {
    const prime = h('article.dbr-prime', text.first ? h('b', text.first) : null, card.fixed > 0 ? h('p.dbr-prime__arregladas', fixedText(card.fixed)) : null, h('p.dbr-prime__dice', Guia(state === 'look' ? 'think' : 'celebrate'), h('span', says())));
    const auto = { attrs: { 'data-autofocus': '' } };
    const bot = state === 'look' ? [Button({ label: LOOK_BUTTON, icon: 'ojo', size: 'lg', shine: true, onClick: onFix, ...auto })]
      : state === 'closed' ? [Button({ label: 'Abrir el cofre', icon: chestEl('wood', { size: null }), size: 'lg', shine: true, sound: false, onClick: open, ...auto }), fix()]
        : [Button({ label: 'Volver a mis deberes', icon: 'back', size: 'lg', shine: true, onClick: onBack, ...auto }), fix()];
    const more = state === 'closed' ? [small({ label: 'Guardarlo para luego', icon: 'mochila', onClick: onBack })]
      : state === 'open' ? [small({ label: '¡A jugar!', icon: 'jugar', onClick: () => ctx.navigate(playPath().slice(1)) }), card.canRepeat ? small({ label: PRACTICE.button, icon: 'recargar', onClick: onPath }) : null, small({ label: OTHER_PERSON, icon: 'salir', onClick: () => changePerson(ctx) })] : [];
    const buttons = bot.filter(Boolean);
    sheet.replaceChildren(...[gains || (state === 'open' && finish?.bonus) ? RewardChips(gains ?? { coins: finish.bonus }) : null, prime, h('div.dbr-fin__bot', { class: { 'es-uno': buttons.length < 2 } }, buttons), h('div.dbr-fin__mas', more.filter(Boolean))].filter(Boolean));
    sky.classList.toggle('es-abierto', state === 'open');
    scene();
  }
  paint();
  return { el, keys: { Escape: onBack }, announce: read(), enter() { scene(); if (finish || looked) voice.say(ctx, card.id, read()); } };
}
