// TriviGalaxia — LOS DEBERES · el mensaje de su profe (docs/DEBERES.md §15.8). No caduca y se puede volver a leer desde «Ya hechos».

import { h } from '/js/core/dom.js';
import { Button } from '/js/ui/index.js';
import { avatarEl, icon } from '/js/art/index.js';
import { Guia } from './comun.js';
import { voice } from './datos.js';

/** @param {object} card el camino, con messageText @param {{ onDone: () => void }} o */
export function Mensaje(ctx, card, { onDone }) {
  const text = card.messageText, isNew = card.message?.isNew;
  const el = h('section.dbr-msj', { aria: { labelledby: 'dbr-msj-t' } },
    h('div.dbr-msj__guia', Guia('celebrate')),
    h('article', h('span.dbr-msj__cara', { aria: { hidden: 'true' } }, avatarEl('buho', { size: null })), h('h1', { id: 'dbr-msj-t' }, 'Tu profe te dice:'), h('p', text), h('span.dbr-msj__sello', { aria: { hidden: 'true' } }, icon('estrella', { size: null })), h('small', `Sobre «${card.title}»`)),
    h('footer', ctx.tts.supported ? Button({ label: 'Escuchar', icon: icon('altavoz-voz', { size: null }), variant: 'secondary', size: 'lg', sound: false, onClick: () => { ctx.tts.speak(text, { force: true }); } }) : null,
      Button({ label: 'Vale', icon: 'check', size: 'lg', shine: true, attrs: { 'data-autofocus': '' }, onClick: () => { ctx.tts.cancel(); onDone(); } })));
  if (isNew) {
    ctx.api.post(`/assignments/mine/${card.id}/message`).catch(() => { /* seguirá saliendo como nuevo */ });
    card.message = { isNew: false };
    voice.say(ctx, card.id, `Tu profe te dice: ${text}`);
  }
  return { el };
}
