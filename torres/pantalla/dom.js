// Torres · lo mínimo para hacer nodos y los dibujos pequeños de la pantalla (SVG propios, sin emojis).
//
//   h('button.tp-carta', { onclick, aria: { label }, dataset }, hijos…)     icono('rayo')

export function h(etiqueta, props, ...hijos) {
  const [tag, ...clases] = etiqueta.split('.'), el = document.createElement(tag || 'div');
  if (clases.length) el.className = clases.join(' ');
  if (props instanceof Node || typeof props !== 'object' || Array.isArray(props)) { hijos.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'aria') for (const [a, x] of Object.entries(v)) el.setAttribute(`aria-${a}`, x);
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...hijos.flat().filter((x) => x != null && x !== false));
  return el;
}

/** Vuelve a lanzar una animación de CSS que va con una clase. */
export function anima(el, clase) { el.classList.remove(clase); void el.offsetWidth; el.classList.add(clase); }

const TRAZOS = {
  rayo: ['M13.6 1.8 4.6 13.4h5.6L8.9 22.2l9.4-12.4h-6z'],
  estrella: ['M12 2.2l2.95 6.25 6.85.85-5.05 4.7 1.35 6.8L12 17.4l-6.1 3.4 1.35-6.8L2.2 9.3l6.85-.85z'],
  salir: ['M11 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5', 'M14.5 7.5 19 12l-4.5 4.5M19 12H9.5'],
  sonido: ['M4 9.5v5h3.5L12 18.5v-13L7.500 9.5z', 'M15.500 9a4.200 4.200 0 0 1 0 6M18.300 6.500a7.800 7.800 0 0 1 0 11'],
  callado: ['M4 9.5v5h3.5L12 18.5v-13L7.500 9.5z', 'M16 9.500l5 5M21 9.500l-5 5'],
  operacion: ['M4 7.5h6M7 4.5v6', 'M14.6 5l4.8 5M19.4 5l-4.8 5', 'M4 17h6', 'M14 17h6M17 14.1v.01M17 19.9v.01'],
  bien: ['M4.5 12.8l4.8 4.8L19.8 6.8'],
  mal: ['M6 6l12 12M18 6 6 18'],
};
const RELLENOS = new Set(['rayo', 'estrella']), SVG = 'http://www.w3.org/2000/svg';
export function icono(nombre) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', `tp-ico tp-ico--${nombre} ${RELLENOS.has(nombre) ? 'es-lleno' : 'es-linea'}`);
  for (const d of TRAZOS[nombre]) { const p = document.createElementNS(SVG, 'path'); p.setAttribute('d', d); svg.append(p); }
  return svg;
}
