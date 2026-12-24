// TriviGalaxia — ESCALERA ESTELAR · el comodín «El público» (docs/ESCALERA.md §4.5).
//
// Votan «los habitantes de la galaxia», personajes del juego: es un público de ficción y así se presenta (nunca como lo que
// contestaron otros jugadores). Los porcentajes los decide el servidor; aquí solo se pintan cuatro barras, cada una con el número
// y la forma de su botón de respuesta, y el mismo dato escrito para quien no las ve («La 2, rombo: 61 de cada 100»).
//
//   const crowd = CrowdPanel();                     crowd.hidden = true hasta que se usa
//   await crowd.show([8, 61, 0, 31], { eliminated: [2], animate: true, sfx })
//   crowd.clear()

import { h, animate, reducedMotion, wait } from '/js/core/dom.js';
import { glyph, ANSWER_SHAPES } from '/js/ui/glyphs.js';
import { citizenEl, CITIZENS, LADDER_SFX } from '/js/art/escalera.js';
import { crowdText } from './textos.js';

export function CrowdPanel(o = {}) {
  const people = h('div.esc-crowd__people', { aria: { hidden: 'true' } });
  const bars = h('div.esc-crowd__bars', { aria: { hidden: 'true' } });
  const sr = h('p.sr-only');
  // «de cada 100»: así los números se entienden sin saber qué es un tanto por ciento (1.º y 2.º)
  const cap = h('p.esc-crowd__cap', 'De cada 100 habitantes de la galaxia, han votado así');
  const el = h('div', { class: ['esc-crowd', o.class], role: 'group', aria: { label: 'El público: así han votado los habitantes de la galaxia', live: 'polite' } },
    people, h('div.esc-crowd__main', cap, bars), sr);
  el.hidden = true;

  /** Enseña los votos. Con `animate`, los habitantes piensan, votan y las barras suben; sin él (recarga), sale ya puesto. */
  el.show = async (votes = [], { eliminated = [], animate: anim = false, sfx = null, signal } = {}) => {
    const calm = !anim || reducedMotion();
    const top = Math.max(...votes);
    const cols = votes.map((v, i) => {
      const fill = h('span.esc-vote__fill');
      fill.style.setProperty('--v', String(Math.max(0, Math.min(100, v)) / 100));
      const pct = h('b.esc-vote__pct.t-num', calm ? `${v} %` : '');
      const col = h('div.esc-vote', { class: { 'is-out': eliminated.includes(i), 'is-top': v === top && v > 0 }, dataset: { i: String(i) } },
        pct, h('span.esc-vote__track', fill), h('span.esc-vote__who', h('span.esc-vote__shape', glyph(ANSWER_SHAPES[i] ?? 'circle')), h('span.t-num', String(i + 1))));
      return { col, fill, pct, v };
    });
    bars.replaceChildren(...cols.map((c) => c.col));
    people.replaceChildren(...Array.from({ length: CITIZENS }, (_, i) => h('span.esc-crowd__one', citizenEl(i, { size: null, mood: calm ? 'vote' : 'think', animated: !calm }))));
    sr.textContent = '';
    el.hidden = false;
    if (calm) { sr.textContent = crowdText(votes, eliminated); return el; }
    animate(el, [{ opacity: 0, transform: 'translateY(10px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'spring', fill: 'none' });
    try {
      await wait(650, signal);
      people.replaceChildren(...Array.from({ length: CITIZENS }, (_, i) => h('span.esc-crowd__one', citizenEl(i, { size: null, mood: 'vote', animated: true }))));
      cols.forEach((c, n) => {
        // de pie o tumbadas (en dos filas, cuando hay poco alto): lo dice el CSS con --axis
        const axis = getComputedStyle(c.fill).getPropertyValue('--axis').trim() === 'x' ? 'X' : 'Y';
        animate(c.fill, [{ transform: `scale${axis}(0)` }, { transform: `scale${axis}(${c.v / 100})` }], { duration: 700, delay: n * 90, easing: 'out', fill: 'backwards' });
        sfx?.play(LADDER_SFX.crowd, { ratio: c.v / 100 });
      });
      await wait(760, signal);
    } catch { /* se salió de la pantalla */ }
    cols.forEach((c) => { c.pct.textContent = `${c.v} %`; });
    sr.textContent = crowdText(votes, eliminated);
    return el;
  };
  el.clear = () => { el.hidden = true; bars.replaceChildren(); people.replaceChildren(); sr.textContent = ''; return el; };
  return el;
}
