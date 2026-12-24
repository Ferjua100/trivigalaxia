// TriviGalaxia · Arte — GUÍAS: los personajes que pueden salir en lugar de Lumi (docs/GUIAS.md).
//   guideEl({ guide, size, mood, animated, title })                 → <svg>, como lumiEl()
//   createGuide({ guide, size, mood, title, bubble, flip })         → { el, svg, mood, setMood, say, hush, … }, como createMascot()
//   loadGuide(id)                                                   → promesa: true si ya se puede dibujar. Nunca falla
//   setGuide(id) / currentGuide()                                   el elegido por quien juega: el que sale si no se dice `guide`
// Con el gorro de un mapa: guideMapEl(), en ./gorros.js.
//
// Cada guía son dos archivos, <id>.js (dibujo) y <id>.css (poses propias), que solo se piden cuando hace falta. El <svg> se
// devuelve al momento y es siempre el mismo nodo: si el dibujo aún no ha llegado se rellena al llegar. Si falla, o tarda
// demasiado, ahí sale Lumi. Una pantalla no tiene que esperar a nada ni que mirar si ha ido bien.
import { root, defs, add } from '../core.js';
import { createMascot, lumiEl, LUMI_MOODS } from '../mascot.js';
import { useCss } from '../../core/dom.js';

/** Los siete, en el orden en que se enseñan. Lo demás (cómo se consiguen, la pista) es cosa de shared/, no del dibujo. */
export const GUIDES = Object.freeze([
  { id: 'lumi', name: 'Lumi' }, { id: 'olmo', name: 'Olmo' }, { id: 'tuerca', name: 'Tuerca' }, { id: 'brasa', name: 'Brasa' },
  { id: 'tinta', name: 'Tinta' }, { id: 'cometa', name: 'Cometa' }, { id: 'bu', name: 'Bu' },
].map(Object.freeze));
export const GUIDE_MOODS = LUMI_MOODS;
export const guideInfo = (id) => GUIDES.find((x) => x.id === id) ?? GUIDES[0];

const WAIT_MS = 1500;               // lo que se espera a un dibujo antes de poner a Lumi en su sitio
const ready = new Map(), asked = new Map();
let mine = 'lumi';

/** Pide el dibujo de un guía. true cuando se puede usar; false si no existe o no ha llegado bien (la próxima vez se vuelve a pedir). */
export function loadGuide(id) {
  if (id === 'lumi' || ready.has(id)) return Promise.resolve(true);
  if (guideInfo(id).id !== id) return Promise.resolve(false);
  if (!asked.has(id)) {
    asked.set(id, (async () => {
      try {
        const css = [useCss('/js/art/guias/comun.css'), useCss(`/js/art/guias/${id}.css`)];
        const [mod, ...links] = await Promise.all([import(`./${id}.js`), ...css]);
        if (links.some((l) => !l.sheet?.cssRules.length)) throw new Error('falta la hoja de estilos');
        ready.set(id, mod.default);
        return true;
      } catch (e) { console.warn('[guías]', id, e); asked.delete(id); return false; }
    })());
  }
  return asked.get(id);
}
/** Elige el guía de quien juega y va pidiendo su dibujo. Un id desconocido (de una versión posterior) es Lumi. */
export function setGuide(id) { mine = guideInfo(id).id; return loadGuide(mine); }
export const currentGuide = () => mine;

const lienzo = (svg, nodes) => { svg.replaceChildren(...svg.querySelectorAll(':scope > title')); add(svg, nodes); };
/** Pone a Lumi dentro de un <svg> que era de otro guía. */
function comoLumi(svg, dress) {
  svg.classList.remove(...[...svg.classList].filter((c) => c.startsWith('tg-guia') || c.startsWith('gu-')));
  if (svg.hasAttribute('aria-label') && GUIDES.some((x) => x.name === svg.getAttribute('aria-label'))) { svg.setAttribute('aria-label', 'Lumi'); svg.querySelector(':scope > title').textContent = 'Lumi'; }
  lienzo(svg, [...lumiEl().children]);
  dress?.(svg, null);
}
function pinta(svg, guide, dress) {
  try {
    const d = defs(), nodes = guide.build(d);
    lienzo(svg, [d.el, nodes]);
    svg.classList.remove('gu-espera');
    dress?.(svg, guide);
  } catch (e) { console.warn('[guías]', e); comoLumi(svg, dress); }
}

/**
 * El guía como <svg> suelto, con los mismos estados que Lumi. `dress(svg, guía)` se llama con el dibujo puesto (guía = null si es
 * Lumi): es por donde entra el gorro.
 * @param {{guide?:string, size?:number|string|null, mood?:string, animated?:boolean, title?:string, dress?:Function}} o
 */
export function guideEl({ guide = mine, size = 120, mood = 'idle', animated = false, title, dress } = {}) {
  const { id } = guideInfo(guide);
  if (id === 'lumi') { const svg = lumiEl({ size, mood, animated, title }); dress?.(svg, null); return svg; }
  const svg = root('0 0 240 260', { size, title, cls: `tg-lumi tg-guia tg-guia--${id}${animated ? '' : ' tg-lumi--still'}` });
  svg.setAttribute('data-mood', GUIDE_MOODS.includes(mood) ? mood : 'idle');
  if (ready.has(id)) { pinta(svg, ready.get(id), dress); return svg; }
  svg.classList.add('gu-espera');
  let done = false;
  const fin = (ok) => { if (done) return; done = true; clearTimeout(t); if (ok) pinta(svg, ready.get(id), dress); else comoLumi(svg, dress); };
  const t = setTimeout(fin, WAIT_MS, false);
  loadGuide(id).then(fin);
  return svg;
}
/** El guía vivo, con bocadillo. Las mismas opciones y el mismo resultado que createMascot(). */
export function createGuide({ guide = mine, title, ...o } = {}) {
  const { id, name } = guideInfo(guide);
  return createMascot({ ...o, title: title ?? name, draw: (x) => guideEl({ ...x, guide: id }) });
}
