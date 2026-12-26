// TriviGalaxia — LOS DEBERES · el globo de la clase (docs/DEBERES.md §11): solo en la agenda y en «Mis clases», uno por clase, y sin ningún número de
// cuánto falta. El aspecto (0 a 4) lo manda el servidor.

import { h } from '/js/core/dom.js';
import { globoEl } from '/js/art/deberes.js';
import { GLOBE_NIGHT, flownText, globeName, globeText } from './textos.js';

export const Globo = (globe, { flown = false } = {}) => h('article.dbr-globito', { class: { 'es-volando': globe.stage === 4 }, aria: { label: globeName(globe) } },
  h('span.dbr-globito__dibujo', { aria: { hidden: 'true' } }, globoEl({ etapa: globe.stage })),
  h('div', h('b', globeName(globe)), h('p', globeText(globe)), h('small', GLOBE_NIGHT), flown && globe.flown > 0 ? h('small', `${flownText(globe.flown)}.`) : null));
