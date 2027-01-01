import { alAcercarse } from '../../casa/adelanta.js';   // [web] cada dibujo se pide al acercarse a él
// Mini-helper para construir DOM sin frameworks.
// h('div.card.big#x', { onclick, style: {...}, dataset: {...} }, ...children)
export function h(tag, props = {}, ...children) {
  if (props == null || typeof props !== 'object' || props instanceof Node || Array.isArray(props)) { children.unshift(props); props = {}; }
  const [base, ...rest] = tag.split(/(?=[.#])/);
  const el = document.createElement(base || 'div');
  for (const r of rest) { if (r[0] === '.') el.classList.add(r.slice(1)); else el.id = r.slice(1); }
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) { if (sv == null) continue; if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; } }
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'class' || k === 'className') el.className += ' ' + v;
    else if (k === 'html') el.innerHTML = String(v).replaceAll('💰', MONEDA_HTML);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  append(el, children);
  return el;
}
// [web] La moneda de MultiGalaxia, del tamaño de la letra, en el sitio de cada bolsa de monedas del original. Si no llega el dibujo, queda la bolsa (royale/casa/arranque.js).
export const MONEDA_HTML = '<span class="gem-ico"><img src="assets/icons/moneda.webp" alt="monedas" draggable="false" decoding="async"></span>';
export function conMoneda(texto) {
  if (!texto.includes('💰')) return [texto];
  const caja = document.createElement('template');
  return texto.split('💰').flatMap((t, i) => { if (!i) return t ? [t] : []; caja.innerHTML = MONEDA_HTML; return [caja.content.firstChild, ...(t ? [t] : [])]; });
}
function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    if (c instanceof Node) el.appendChild(c); else el.append(...conMoneda(String(c)));
  }
}
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
// Imagen con respaldo procedural (degradado + emoji) si el recurso no existe.
export function imgWithFallback(src, { emoji = '❓', color = '#5b6ee1', className = '', alt = '' } = {}) {
  const wrap = h('div.img-fallback-wrap', { class: className, style: { '--fb-color': color } });
  const fb = h('div.img-fallback', {}, h('span', {}, emoji));
  wrap.appendChild(fb);
  if (src) {
    const img = new Image(); img.alt = alt; img.decoding = 'async';
    img.onload = () => { wrap.classList.add('loaded'); };
    img.onerror = () => { img.remove(); };
    alAcercarse(wrap, () => { img.src = src; wrap.appendChild(img); });
  }
  return wrap;
}
