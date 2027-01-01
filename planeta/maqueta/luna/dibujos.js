// Los dibujos de los botones: iconos del juego, los propios de decorar, los seis saludos y las muestras de magia. Todo por código o de dibujos que ya hay.
import { ICONOS } from './iconos.js';
import { ruta, lienzo } from '../planeta/arte.js';
import { clavePieza } from '../planeta/pincel.js';
import { ambiente } from '../planeta/vida.js';

export const h = (t, c, a = {}, ...hijos) => {
  const e = document.createElement(t); if (c) e.className = c;
  for (const [k, v] of Object.entries(a)) { if (v === undefined || v === null || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'html') e.innerHTML = v; else if (k === 'style') e.style.cssText = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...hijos.flat().filter((x) => x !== null && x !== undefined && x !== false)); return e;
};
const enTexto = (svg) => 'data:image/svg+xml,' + encodeURIComponent(svg), hechos = new Map();
const imagen = (src, c, letra) => h('img', c, { src, alt: '', draggable: 'false', onerror: (e) => e.currentTarget.replaceWith(h('span', c + ' sin-dibujo', { 'aria-hidden': 'true' }, letra ?? '✦')) });      // si un dibujo no llega, su inicial o una estrella: nunca el icono roto
/** Cambia lo de dentro sin perder el sitio de quien va con teclado: el foco vuelve al mismo botón o, si ya no está, al que ocupa su lugar. */
export function conFoco(caja, cambia) {
  const e = document.activeElement, dentro = e && e !== caja && caja.contains(e), nombre = (b) => b.getAttribute('aria-label') ?? b.textContent, todos = () => [...caja.querySelectorAll('button:not(:disabled)')], quien = dentro && nombre(e), i = dentro ? todos().indexOf(e) : -1;
  cambia(); if (!dentro) return; const l = todos(), b = l.find((x) => nombre(x) === quien) ?? l[Math.min(Math.max(i, 0), l.length - 1)]; (b ?? caja).focus({ preventScroll: true });
}
/** Un icono del juego. Como imagen y no como SVG suelto: así sus degradados no chocan con los de otro. */
export const ico = (n, c = 'ico') => { let s = hechos.get(n); if (!s) hechos.set(n, s = enTexto(ICONOS[n])); return imagen(s, c); };
/** El dibujo de una pieza del catálogo: 'd-dado:azul', 'm-gatito', 'casa-seta', 's-isla' o una clave del motor ('ed/playa-1'). */
export const foto = (id, c = 'foto') => imagen(ruta(id.includes('/') ? id : clavePieza(id)), c);
const CARA = (n) => globalThis.LUNA_IMG?.[n] ?? new URL(`./img/${n}.webp`, import.meta.url).href;
export const cara = (n, c = 'cara') => imagen(CARA('cara-' + n), c, n.replace('g-', '')[0].toUpperCase()), guia = (n, c = 'guia') => imagen(CARA('guia-' + n), c, 'L');

// ───────── iconos propios: de una línea gruesa, heredan el color del botón
const T = {
  deshacer: '<path d="M4 9.500h10a5.500 5.500 0 0 1 0 11H8"/><path d="M8 5L3.500 9.500L8 14"/>',
  mover: '<path d="M12 3v18M3 12h18"/><path d="M9 5.500L12 2.500l3 3M9 18.500l3 3 3-3M5.500 9l-3 3 3 3M18.500 9l3 3-3 3"/>',
  pintar: '<path d="M19.500 3.500L10.200 12.800"/><path d="M8.300 13.200c-2.300-.1-3.500 1.500-3.700 3.400-.1 1.300-.8 2-1.800 2.300 1.300 1.300 3 1.900 4.700 1.700 2.200-.3 3.500-1.800 3.400-3.900-.1-1.900-1.100-3.300-2.600-3.500z" fill="currentColor"/>',
  guardar: '<path d="M4 10v8.500A1.500 1.500 0 0 0 5.500 20h13a1.500 1.500 0 0 0 1.500-1.500V10"/><path d="M12 3v10M8 9.500l4 4 4-4"/>',
  sol: '<circle cx="12" cy="12" r="4.600" fill="currentColor"/><path d="M12 2v2.400M12 19.600V22M2 12h2.400M19.600 12H22M4.900 4.900l1.700 1.700M17.400 17.400l1.700 1.700M4.900 19.100l1.700-1.700M17.400 6.600l1.700-1.700"/>',
  noche: '<path d="M19.500 14.500A8.500 8.500 0 0 1 9.500 4.500a8.500 8.500 0 1 0 10 10z" fill="currentColor"/><path d="M17 3.500v3.400M15.300 5.200h3.400"/>',
  pata: '<g fill="currentColor" stroke="none"><ellipse cx="6.200" cy="10.600" rx="2.200" ry="2.900"/><ellipse cx="17.800" cy="10.600" rx="2.200" ry="2.900"/><ellipse cx="9.900" cy="6" rx="2.100" ry="2.900"/><ellipse cx="14.100" cy="6" rx="2.100" ry="2.900"/><path d="M12 11.800c-3.200 0-5.600 3-5.600 5.300 0 1.900 1.500 2.900 3.100 2.700 1-.1 1.700-.5 2.500-.5s1.500.4 2.500.5c1.600.2 3.100-.8 3.100-2.700 0-2.300-2.400-5.300-5.600-5.300z"/></g>',
  varita: '<path d="M4 20L14 10"/><path d="M17 3l1 2.800L20.800 7 18 8l-1 2.800L16 8l-2.800-1L16 5.800z" fill="currentColor"/><path d="M7 4v3M5.500 5.500h3M19.500 14v3M18 15.500h3"/>',
  flor: '<circle cx="12" cy="9" r="2.300" fill="currentColor"/><path d="M12 6.700c-2.600-4.600 2.600-4.600 0 0M14.300 9c4.600-2.600 4.600 2.600 0 0M9.700 9c-4.600 2.600-4.600-2.600 0 0M12 11.300V21M12 17c2.200-3 4.700-3 5.500-2.700-.4 2-2.500 3.700-5.500 3.700M12 19c-2.200-3-4.700-3-5.500-2.700"/>',
  casa: '<path d="M3.500 11.500L12 4l8.500 7.500"/><path d="M6 10.500V19.500h12V10.500" /><path d="M10.200 19.500v-5h3.600v5" fill="currentColor"/>',
  voz: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="currentColor"/><path d="M15.500 9a4.200 4.200 0 0 1 0 6M18.300 6.300a8 8 0 0 1 0 11.400"/>',
  entero: '<circle cx="12" cy="12" r="5.400" fill="currentColor" fill-opacity=".35"/><path d="M4.200 15.600c-2-1.500 1-4.700 6.300-7.200s9.800-3.500 10.300-1.600-2.700 4.600-7.700 7"/>',
  cerca: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500l5 5M10.500 7.700v5.600M7.700 10.500h5.600"/>',
  aprisa: '<path d="M4 6l7 6-7 6zM12.500 6l7 6-7 6z" fill="currentColor"/>', atras: '<path d="M14.500 5l-7 7 7 7"/>', alante: '<path d="M9.500 5l7 7-7 7"/>', equis: '<path d="M6 6l12 12M18 6L6 18"/>', vale: '<path d="M4.500 12.500l5 5L19.500 7"/>',
  sonido: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="currentColor"/><path d="M15.500 9a4.200 4.200 0 0 1 0 6"/>', mudo: '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z" fill="currentColor"/><path d="M16 9.500l5 5M21 9.500l-5 5"/>', chat: '<path d="M4 5.500h16v10.500H11l-4.500 4v-4H4z" fill="currentColor" fill-opacity=".25"/><path d="M8 9.500h8M8 12.500h5"/>', lupa: '<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500l5 5"/>', dia: '<path d="M5 6.500h14v13H5zM5 10.500h14M9 3.500v4M15 3.500v4"/><path d="M10 13.500l5 2.500-5 2.500z" fill="currentColor"/>',
  crece: '<path d="M12 21V10"/><path d="M12 13c0-4.500 3-7 8-7 0 5-3.200 7.500-8 7zM12 16c0-3.600-2.600-5.600-7-5.600 0 4 2.800 6 7 5.600z" fill="currentColor" fill-opacity=".9"/><path d="M6 21h12"/>',
  juega: '<path d="M7 4.500v15l12.500-7.500z" fill="currentColor"/>', abajo: '<path d="M5 9l7 7 7-7"/>',
  repetir: '<path d="M19 12a7 7 0 1 1-2.200-5.100"/><path d="M19.500 3.500v4.300h-4.300"/>', pausa: '<path d="M8.500 5.500v13M15.500 5.500v13"/>', otro: '<path d="M4 7h11l-3-3M20 17H9l3 3"/>',
};
export const trazo = (n, c = 'trazo') => h('span', c, { 'aria-hidden': 'true', html: `<svg viewBox="0 0 24 24">${T[n]}</svg>` });
/** El nombre de una tarjeta pequeña. Las palabras larguísimas van más apretadas y, si aun así no caben, se parten por donde se leen bien. */
export const letrero = (n) => h('b', /\S{12}/.test(n) ? 'es-larga' : '', {}, n.replace('espantapájaros', 'espanta\u00ADpájaros').replace('aerogenerador', 'aero\u00ADgenerador'));

// ───────── los seis saludos: pegatinas con borde blanco
const CARITA = (x, y, e = 1, c = '#5A2E3E') => `<g transform="translate(${x} ${y}) scale(${e})"><circle cx="-7" cy="0" r="2.500" fill="${c}"/><circle cx="7" cy="0" r="2.500" fill="${c}"/><path d="M-5 4.500q5 5.500 10 0" fill="none" stroke="${c}" stroke-width="2.400" stroke-linecap="round"/><ellipse cx="-12" cy="4" rx="3" ry="2" fill="#FF7E8E" opacity=".55"/><ellipse cx="12" cy="4" rx="3" ry="2" fill="#FF7E8E" opacity=".55"/></g>`;
const petalos = (c) => [0, 60, 120, 180, 240, 300].map((g) => `<ellipse cx="50" cy="26" rx="13.500" ry="17" transform="rotate(${g} 50 50)" ${c}/>`).join('');
const estrella = 'M50 12c3 0 5 2 6 5l7 15 17 2c6 1 8 7 4 11L71 57l4 17c1 6-5 10-10 7L50 72 35 81c-5 3-11-1-10-7l4-17-13-12c-4-4-2-10 4-11l17-2 7-15c1-3 3-5 6-5z', hoja = 'M22 80C10 50 28 18 78 16c4 48-22 72-50 60';
const rayos = (r0, r1, w, c) => Array.from({ length: 10 }, (_, k) => { const a = k * Math.PI / 5, x = Math.sin(a), y = -Math.cos(a), p = (r, d) => `${(50 + x * r - y * d).toFixed(1)} ${(50 + y * r + x * d).toFixed(1)}`; return `<path d="M${p(r0, -w)}L${p(r1, 0)}L${p(r0, w)}Z" ${c}/>`; }).join('');
const mano = 'M31 56V29c0-7 10-7 10 0v-8c0-7 10-7 10 0v3c0-7 10-7 10 0v7c0-6.500 9.500-6.500 9.500 0v28c0 16-9 27-22 27-11 0-16-5-21-14l-9-17c-3-6 5-11 9.500-6z';
const PEGA = {
  flor: [petalos('stroke-width="17"'), `<g stroke="#A8395F" stroke-width="3.200" fill="#FF9CC0">${petalos('')}</g><circle cx="50" cy="50" r="17" fill="#FFD25E" stroke="#B4722A" stroke-width="3"/>${CARITA(50, 48, .82)}`],
  estrella: [`<path d="${estrella}" stroke-width="16"/>`, `<path d="${estrella}" fill="#FFD24A" stroke="#B4722A" stroke-width="3.400" stroke-linejoin="round"/><path d="M34 40q6-13 15-16" fill="none" stroke="#FFF3B8" stroke-width="4" stroke-linecap="round"/>${CARITA(50, 48, .95)}`],
  sol: [rayos(28, 44, 9, 'stroke-width="15" stroke-linejoin="round"') + '<circle cx="50" cy="50" r="26" stroke-width="14"/>', `<g fill="#FF9F3D" stroke="#B5561E" stroke-width="3" stroke-linejoin="round">${rayos(27, 43, 8, '')}</g><circle cx="50" cy="50" r="25" fill="#FFCB45" stroke="#B5561E" stroke-width="3.200"/><path d="M34 42q5-10 14-12" fill="none" stroke="#FFF0B0" stroke-width="4" stroke-linecap="round"/>${CARITA(50, 50, 1.02)}`],
  choca: [`<path d="${mano}" stroke-width="16" stroke-linejoin="round"/>`, `<path d="${mano}" fill="#6FE0B8" stroke="#1F6B58" stroke-width="3.400" stroke-linejoin="round"/><path d="M41 30v22M51 25v26M61 32v20" stroke="#1F6B58" stroke-width="2.600" stroke-linecap="round" fill="none"/><path d="M36 33v18" stroke="#C5F8E6" stroke-width="3" stroke-linecap="round"/>${CARITA(50, 66, .86, '#1B4F45')}<g stroke="#FFC93C" stroke-width="4" stroke-linecap="round"><path d="M80 22l7-7M84 34l9-3M21 20l-6-7M16 32l-8-3"/></g>`],
  arcoiris: ['<path d="M14 70a36 36 0 0 1 72 0" stroke-width="34"/><ellipse cx="18" cy="72" rx="16" ry="11" stroke-width="12"/><ellipse cx="82" cy="72" rx="16" ry="11" stroke-width="12"/>', `<g fill="none" stroke-width="7.200">${[['#F25C6E', 38], ['#FFA13D', 31], ['#FFD84A', 24], ['#55C98A', 17], ['#5AA9F2', 10]].map(([c, r]) => `<path d="M${50 - r} 70a${r} ${r} 0 0 1 ${2 * r} 0" stroke="${c}"/>`).join('')}</g><g fill="#fff" stroke="#8FA3D8" stroke-width="2.800"><path d="M8 79c-6 0-7-9 0-10 0-8 11-10 14-3 8-2 12 6 7 11-2 2-4 2-6 2z"/><path d="M70 79c-6 0-7-9 0-10 0-8 11-10 14-3 8-2 12 6 7 11-2 2-4 2-6 2z"/></g>`],
  hoja: [`<path d="${hoja}" stroke-width="16" stroke-linejoin="round" stroke-linecap="round"/>`, `<path d="M22 80C10 50 28 18 78 16c4 48-22 72-50 60z" fill="#8ACB57" stroke="#3F7A34" stroke-width="3.400" stroke-linejoin="round"/><path d="M16 90C26 66 44 44 70 26" fill="none" stroke="#3F7A34" stroke-width="3.400" stroke-linecap="round"/><path d="M33 40q8-13 24-16" fill="none" stroke="#C9EFA0" stroke-width="4" stroke-linecap="round"/>${CARITA(51, 55, .86, '#2F5A2A')}`],
};
export const pegatina = (id, c = 'pegatina') => { const k = 'p|' + id; let s = hechos.get(k); if (!s) { const [b, d] = PEGA[id]; hechos.set(k, s = enTexto(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-6 -6 112 112"><g fill="#fff" stroke="#fff" stroke-linejoin="round">${b.replace(/fill="none"/g, '')}</g>${d}</svg>`)); } return imagen(s, c); };

/** Un bote de pintura del color que sea; sin color, el del arcoíris. */
export const bote = (color, c = 'bote') => { const k = 'b|' + color; let s = hechos.get(k); if (!s) hechos.set(k, s = enTexto(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><linearGradient id="a"><stop offset="0" stop-color="#F25C6E"/><stop offset=".25" stop-color="#FFB13D"/><stop offset=".5" stop-color="#6BCB6A"/><stop offset=".75" stop-color="#5AA9F2"/><stop offset="1" stop-color="#A26DD1"/></linearGradient></defs><path d="M22 36q28-46 56 0" fill="none" stroke="#6B6F92" stroke-width="4"/><path d="M18 36h64l-5 52q-27 9-54 0z" fill="#E9ECFA" stroke="#4A4470" stroke-width="3.4" stroke-linejoin="round"/><path d="M20.500 58h59l-2.200 22q-27 8-54.600 0z" fill="${color ?? 'url(#a)'}"/><ellipse cx="50" cy="36" rx="32" ry="10" fill="${color ?? 'url(#a)'}" stroke="#4A4470" stroke-width="3.4"/><path d="M26 39q-2 26 5 26 6 0 4-23" fill="${color ?? '#F25C6E'}" stroke="#4A4470" stroke-width="3"/><path d="M30 33q12-5 26-4" stroke="#fff" stroke-opacity=".7" stroke-width="3.400" stroke-linecap="round" fill="none"/></svg>`)); return imagen(s, c); };
/** Una mano que señala dónde tocar, para quien aún no lee. */
export const dedo = () => h('span', 'dedo', { 'aria-hidden': 'true', html: '<svg viewBox="0 0 64 72"><path d="M24 40V13c0-7 11-7 11 0v18l2-1c3-3 9-2 10 2 4-2 9 0 9 5v14c0 12-8 19-19 19-9 0-14-4-18-11L8 44c-4-7 5-13 10-7z" fill="#fff" stroke="#4A2C7A" stroke-width="3.600" stroke-linejoin="round"/><path d="M37 31v9M47 33v8" stroke="#4A2C7A" stroke-width="3" stroke-linecap="round"/></svg>' });
/** Una muestra de lo que flota en el aire: el mismo dibujo que hace el planeta, en pequeño. */
export function muestraDeMagia(id, w = 84, a = 62) {
  const d = 2, c = lienzo(w * d, a * d), x = c.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); const g = x.createLinearGradient(0, 0, 0, a); g.addColorStop(0, '#3D4BB0'); g.addColorStop(1, '#8FA0F0'); x.fillStyle = g; x.fillRect(0, 0, w, a);
  x.save(); x.scale(.5, .5); for (const t of [3, 17, 31, 47, 61, 83, 97, 119]) ambiente(x, id, t, { W: w * 2, suelo: a * 2, k: 1.15, corre: t * 37, alfa: 1, noche: 0, cuanto: 1, D: d }); x.restore(); c.className = 'magia'; return c;
}
