// TriviGalaxia — LOS DEBERES · repasar las que se resistieron (docs/DEBERES.md §10 y §15.7). La partida la lleva views/partida.js; aquí está lo que se
// enseña ANTES de probar con otra (qué puso, cuál es y el truco) y las líneas de después. De la que se repite tal cual no se enseña nada antes.
//
//   lookAt(ctx, { playing, root, onLeave })   → promesa: se resuelve al pulsar «Probar con otra»
//   Truco(steps)                              → bloques y pasos de una cuenta llevando, también tras fallarla en la parada

import { h } from '/js/core/dom.js';
import { Button, IconButton, glyph } from '/js/ui/index.js';
import { bloquesEl } from '/js/art/deberes.js';
import { Escuchar } from '/js/ui/nota.js';
import { Guia, VoiceButton } from './comun.js';
import { voice } from './datos.js';
import { fixIntro } from './textos.js';

const BLOCKS_MAX = 99;
/** Los pasos, y los bloques si es de dos cifras. */
export function Truco(steps) {
  if (!steps?.lines?.length) return null;
  const drawn = steps.tens && steps.ones && steps.tens[0] * 10 + steps.ones[0] <= BLOCKS_MAX;
  return [
    drawn ? h('div.dbr-pap__dib', { aria: { hidden: 'true' } }, bloquesEl(steps)) : null,
    steps.lines.length > 1 ? h('ol.dbr-pap__pasos', steps.lines.map((line, i) => h('li', h('i', { aria: { hidden: 'true' } }, String(i + 1)), h('span', line)))) : h('p.dbr-pap__x', steps.lines[0]),
  ];
}
/** Las cuentas, dichas como se dicen: «42 menos 17». */
export const spoken = (text) => String(text ?? '').replace(/−/g, ' menos ').replace(/×/g, ' por ').replace(/\s:\s/g, ' entre ').replace(/\+/g, ' más ').replace(/=/g, ' igual a ').replace(/\s+/g, ' ').trim();

/** La suya, para mirarla con calma. */
export function lookAt(ctx, { playing, root, onLeave }) {
  const { about, index, total } = playing.review, long = about.q.length > 14;
  const why = about.steps?.lines?.length ? about.steps.lines.join('. ') : about.x;
  const read = () => [index === 1 ? fixIntro(total) : '', spoken(about.q), about.yours ? `Pusiste ${spoken(about.yours)}.` : '', `Es ${spoken(about.right)}.`, spoken(why)].filter(Boolean).join(' ');
  return new Promise((resolve) => {
    const go = Button({ label: 'Probar con otra', iconRight: 'next', size: 'lg', shine: true, block: true, attrs: { 'data-autofocus': '' }, onClick: () => close(true) });
    const el = h('section.dbr-rep', { aria: { labelledby: 'dbr-rep-t' } },
      h('header.dbr-rep__cab', IconButton({ icon: 'back', label: 'Dejarlo para luego', round: true, variant: 'secondary', onClick: () => onLeave() }), h('div', h('h1', { id: 'dbr-rep-t' }, 'Repaso'), h('p', `${index} de ${total}`)), VoiceButton(ctx, playing.id, { read })),
      index === 1 ? h('p.dbr-dice__globo.dbr-rep__hola', fixIntro(total)) : null,
      h('article.dbr-pap', { class: { 'es-frase': long } },
        h('div.dbr-pap__q', { class: { 'es-larga': long } }, h('p', about.q), Escuchar(read)),
        h('div.dbr-pap__res', about.yours ? [h('span', h('small', 'Pusiste'), ' ', h('b', about.yours)), h('span.dbr-pap__va', { aria: { hidden: 'true' } }, glyph('next'))] : null, h('span.es-bien', h('small', 'Es'), ' ', h('b', about.right))),
        about.steps?.lines?.length ? Truco(about.steps) : about.x ? h('p.dbr-pap__x', about.x) : null),
      h('footer.dbr-rep__pie', Guia('point'), go));
    const under = [...root.children], off = ctx.keys({ Escape: () => onLeave() });
    root.append(el);
    for (const n of under) n.inert = true;
    let open = true;
    function close(next) { if (!open) return; open = false; off?.(); ctx.tts.cancel(); for (const n of under) n.inert = false; el.remove(); if (next) resolve(); }
    ctx.onCleanup(() => close(false));
    go.focus({ preventScroll: true });
    voice.say(ctx, playing.id, read());
  });
}
