// TriviGalaxia — selector del aspecto del planeta de un paquete propio (colores + textura).
//
//   const look = LookPicker({ colors, style, styles (los que admite el servidor), seed: pack.packId, onChange });
//   look.value → { colors: ['#RRGGBB' × 3], style }      look.planet (nodo del planeta grande, por si quieres colocarlo fuera)
//
// Paletas listas (PALETTES) + «Mis colores» (tres selectores de color). Todo son grupos de radio con teclado.

import { h, uid, fx } from '/js/core/dom.js';
import { sfx } from '/js/audio/sfx.js';
import { planetEl } from '/js/art/index.js';
import { glyph } from '/js/ui/glyphs.js';
import { PALETTES, STYLE_NAMES, sameColors } from './comun.js';

const COLOR_NAMES = ['Color del planeta', 'Color de la sombra', 'Color de los detalles'];

/** Grupo de radio hecho con botones: flechas para moverse, un solo punto de tabulación. */
function radioGroup(label, cls, items, { onPick }) {
  let current = -1;
  const btns = items.map((it, i) => h('button', {
    type: 'button', role: 'radio', class: it.class, tabindex: '-1', title: it.label, aria: { checked: 'false', label: it.label },
    'on:click': () => { if (i !== current) sfx.play('select'); set(i, true); },
  }, it.content));
  const el = h('div', { class: cls, role: 'radiogroup', aria: { label } }, btns);
  function set(i, user) {
    current = i;
    btns.forEach((b, k) => { b.setAttribute('aria-checked', String(k === i)); b.tabIndex = k === i || (i < 0 && k === 0) ? 0 : -1; });
    if (user && i >= 0) { fx.bump(btns[i]); onPick(i); }
  }
  el.addEventListener('keydown', (e) => {
    const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!dir) return;
    e.preventDefault();
    const n = ((current < 0 ? 0 : current + dir) + btns.length) % btns.length;
    sfx.play('select'); set(n, true); btns[n].focus();
  });
  el.set = (i) => set(i, false);
  return el;
}

export function LookPicker(o = {}) {
  const styles = (o.styles?.length ? o.styles : Object.keys(STYLE_NAMES)).filter((s) => STYLE_NAMES[s]);
  const seed = o.seed ?? `custom:nuevo-${uid('s')}`;
  let colors = [...(o.colors ?? PALETTES[0].colors)].map((c) => String(c).toUpperCase());
  let style = styles.includes(o.style) ? o.style : styles[0];

  const planetHost = h('div.pq-look__planet', { aria: { hidden: 'true' } });
  const draw = (bump) => {
    planetHost.replaceChildren(planetEl({ id: seed, colors, style }, { size: null, animated: true }));
    if (bump) fx.bump(planetHost);
  };

  /* --- paletas --- */
  const swatch = (cols) => h('span.pq-look__swatch', { style: { '--c1': cols[0], '--c2': cols[1], '--c3': cols[2] } }, h('i'), h('span.pq-look__tick', glyph('check')));
  const palettes = radioGroup('Colores del planeta', 'pq-look__palettes', PALETTES.map((p) => ({ label: p.name, class: 'pq-look__pal', content: swatch(p.colors) })), {
    onPick: (i) => { colors = [...PALETTES[i].colors]; syncInputs(); draw(true); drawMinis(); changed(); },
  });

  /* --- mis colores --- */
  const inputs = COLOR_NAMES.map((name, i) => {
    const input = h('input.pq-look__color', { type: 'color', value: colors[i], aria: { label: name }, title: name });
    input.addEventListener('input', () => { colors[i] = input.value.toUpperCase(); palettes.set(PALETTES.findIndex((p) => sameColors(p.colors, colors))); draw(false); changed(); });
    input.addEventListener('change', () => drawMinis());                // las miniaturas, al soltar el selector (no en cada paso)
    return input;
  });
  const syncInputs = () => inputs.forEach((inp, i) => { inp.value = colors[i].toLowerCase(); });
  const custom = h('div.pq-look__custom', h('span.pq-look__custom-label', 'O elige tus colores:'), inputs);

  /* --- texturas (las miniaturas llevan los colores elegidos) --- */
  const minis = styles.map(() => h('span.pq-look__mini'));
  function drawMinis() { styles.forEach((s, i) => minis[i].replaceChildren(planetEl({ id: seed, colors, style: s }, { size: null, animated: false }))); }
  drawMinis();
  const textures = radioGroup('Textura del planeta', 'pq-look__styles', styles.map((s, i) => ({
    label: STYLE_NAMES[s], class: 'pq-look__style',
    content: [minis[i], h('span.pq-look__style-name', STYLE_NAMES[s])],
  })), { onPick: (i) => { style = styles[i]; draw(true); changed(); } });

  function changed() { o.onChange?.({ colors: [...colors], style }); }

  const el = h('div.pq-look', { class: o.class },
    h('div.pq-look__stage', planetHost),
    h('div.pq-look__controls',
      h('div.pq-look__group', h('span.pq-look__label', 'Colores'), palettes, custom),
      h('div.pq-look__group', h('span.pq-look__label', 'Textura'), textures)));

  palettes.set(PALETTES.findIndex((p) => sameColors(p.colors, colors)));
  textures.set(styles.indexOf(style));
  draw(false);
  Object.defineProperty(el, 'value', { get: () => ({ colors: [...colors], style }) });
  el.planet = planetHost;
  return el;
}
