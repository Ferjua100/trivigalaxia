// TriviGalaxia · Arte — GUÍAS: los personajes que pueden salir en lugar de Lumi (docs/GUIAS.md).
//   guideEl({ guide, size, mood, animated, title })                 → <svg>, como lumiEl()
//   createGuide({ guide, size, mood, title, bubble, flip })         → { el, svg, mood, setMood, say, hush, … }, como createMascot()
//   loadGuide(id)                                                   → promesa: true si ya se puede dibujar. Nunca falla
//   setGuide(id) / currentGuide()                                   el elegido por quien juega: el que sale si no se dice `guide`.
//                                                                   Lo pone core/session.js; al cambiar, los que ya se ven cambian con él
// Con el gorro de un mapa: guideMapEl(), en ./gorros.js.
//
// Cada guía son dos archivos, <id>.js (dibujo) y <id>.css (poses propias), que solo se piden cuando hace falta. El <svg> se
// devuelve al momento y es siempre el mismo nodo: si el dibujo aún no ha llegado se rellena al llegar. Si falla, o tarda
// demasiado, ahí sale Lumi. Una pantalla no tiene que esperar a nada ni que mirar si ha ido bien.
import { root, defs, add } from '../core.js';
import { createMascot, lumiEl, LUMI_MOODS } from '../mascot.js';
import { GUIDES } from '/shared/guides.js';

export { GUIDES };                  // los siete, en el orden en que se enseñan (shared/guides.js)
export const GUIDE_MOODS = LUMI_MOODS;
export const guideInfo = (id) => GUIDES.find((x) => x.id === id) ?? GUIDES[0];

const WAIT_MS = 1500;               // lo que se espera a un dibujo antes de poner a Lumi en su sitio
const ready = new Map(), asked = new Map();
const mios = new WeakMap();         // <svg> del elegido → con qué se dibujó, para cambiarlo sin recargar
let mine = 'lumi';

/** Pide el dibujo de un guía. true cuando se puede usar; false si no existe o no ha llegado bien (la próxima vez se vuelve a pedir). */
export function loadGuide(id) {
  if (id === 'lumi' || ready.has(id)) return Promise.resolve(true);
  if (guideInfo(id).id !== id) return Promise.resolve(false);
  if (!asked.has(id)) {
    asked.set(id, (async () => {
      try {
        const { useCss } = await import('../../core/dom.js');      // aquí y no arriba: los textos que dicen su nombre también se prueban sin navegador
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
export function setGuide(id) {
  const nuevo = guideInfo(id).id, cambia = nuevo !== mine;
  mine = nuevo;
  return loadGuide(nuevo).then((ok) => { if (cambia && mine === nuevo) for (const svg of document.querySelectorAll('svg.tg-lumi')) if (mios.has(svg)) { if (ok) cambiaDe(svg); else comoLumi(svg, mios.get(svg).dress); } return ok; });
}
export const currentGuide = () => mine;
/** Su nombre, para los textos que dicen quién acompaña («Olmo te dice una palabra»). */
export const guideName = () => guideInfo(mine).name;

/** Quita lo que lo hacía ser un guía. Lo que haya puesto quien lo usa ('gu-silueta') se queda. */
const desviste = (svg) => svg.classList.remove(...[...svg.classList].filter((c) => /^(tg-guia|gu-(espera|con-gorro|gorro-))/.test(c)));
const lienzo = (svg, nodes) => { svg.replaceChildren(...svg.querySelectorAll(':scope > title')); add(svg, nodes); };
/** Pone a Lumi dentro de un <svg> que era de otro guía. En una silueta, no: mejor el hueco que la sombra de quien no es. */
function comoLumi(svg, dress) {
  if (svg.classList.contains('gu-silueta')) return;
  desviste(svg);
  if (svg.hasAttribute('aria-label') && GUIDES.some((x) => x.name === svg.getAttribute('aria-label'))) { svg.setAttribute('aria-label', 'Lumi'); svg.querySelector(':scope > title').textContent = 'Lumi'; }
  lienzo(svg, [...lumiEl().children]);
  dress?.(svg, null);
}
/** El elegido es otro: el mismo <svg>, en el estado en que esté, pasa a ser él. */
function cambiaDe(svg) {
  const { dress, animated, nombre } = mios.get(svg), otro = guideEl({ animated, dress });
  desviste(svg);
  svg.classList.add(...otro.classList);
  if (nombre) { svg.setAttribute('aria-label', guideInfo(mine).name); svg.querySelector(':scope > title').textContent = guideInfo(mine).name; }
  lienzo(svg, [...otro.children]);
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
 * `guide`: solo para dibujar a uno en concreto; sin él sale el elegido, y si se elige otro, cambia. `title: true` = su nombre.
 * @param {{guide?:string, size?:number|string|null, mood?:string, animated?:boolean, title?:string|true, dress?:Function}} o
 */
export function guideEl({ guide, title, ...o } = {}) {
  const info = guideInfo(guide ?? mine), nombre = title === true;
  const svg = dibuja(info.id, { ...o, title: nombre ? info.name : title });
  if (guide == null) mios.set(svg, { dress: o.dress, animated: o.animated, nombre });
  return svg;
}
function dibuja(id, { size = 120, mood = 'idle', animated = false, title, dress }) {
  if (id === 'lumi') { const svg = lumiEl({ size, mood, animated, title }); dress?.(svg, null); return svg; }
  const svg = root('0 0 240 260', { size, title, cls: `tg-lumi tg-guia tg-guia--${id}${animated ? '' : ' tg-lumi--still'}` });
  svg.setAttribute('data-mood', GUIDE_MOODS.includes(mood) ? mood : 'idle');
  if (ready.has(id)) { pinta(svg, ready.get(id), dress); return svg; }
  svg.classList.add('gu-espera');
  let done = false;
  const fin = (ok) => { if (done) return; done = true; clearTimeout(t); if (!svg.classList.contains(`tg-guia--${id}`)) return; if (ok) pinta(svg, ready.get(id), dress); else comoLumi(svg, dress); };
  const nombre = svg.getAttribute('aria-label');
  const t = setTimeout(fin, WAIT_MS, false);
  loadGuide(id).then((ok) => {
    if (!done || !ok) return fin(ok);
    if (mios.has(svg) && mine !== id) return;                      // mientras tanto ha elegido a otro
    svg.classList.add('tg-guia', `tg-guia--${id}`);                // ha llegado tarde y estaba Lumi: ahora sí, su sitio
    if (nombre) { svg.setAttribute('aria-label', nombre); svg.querySelector(':scope > title').textContent = nombre; }
    pinta(svg, ready.get(id), dress);
  });
  return svg;
}
/** El guía vivo, con bocadillo. Las mismas opciones y el mismo resultado que createMascot(). */
export function createGuide({ guide, title = true, ...o } = {}) {
  return createMascot({ ...o, title, draw: (x) => guideEl({ ...x, guide }) });
}
