// Una tierra en pequeño y viva, con lo que tiene puesto de verdad: para los botones, los avisos y lo del profe. Son dibujos sueltos en su sitio, no un lienzo: no cuesta nada tenerla a la vista.
import * as geo from '../planeta/geometria.js';
import { mide } from '../planeta/arte.js';
import { zona as datosDe } from '../planeta/zonas.js';
import { h, foto } from './dibujos.js';

const alto = (f) => (geo.alturaDeFondo ? geo.alturaDeFondo(f) : 8 + (100 - f) * .4) * .4, pc = (n) => n.toFixed(2) + '%';
const medida = (p) => { try { return geo.medida(p); } catch { return { w: 40, h: 46 }; } };
/** z: { id, etapa, cosas, casa, mascota } · cuantas: cuántas cosas como mucho, las más grandes · noche: con las ventanas encendidas. */
export function miniTierra(z, { cuantas = 12, noche = false, clase = '' } = {}) {
  const Z = datosDe(z.id), W = 400, ed = z.casa ? z.casa : `ed/${z.id}-${z.etapa ?? 1}`, [ew, eh] = z.casa ? mide('casa/' + z.casa.replace(/^casa-/, '').replace(/:.*/, '')) : mide(ed), e = z.casa ? .26 : .30, c = Z.col;
  const cosas = [...z.cosas ?? []].map((p) => ({ p, ...medida(p) })).sort((a, b) => b.w * b.h - a.w * a.h).slice(0, cuantas).sort((a, b) => a.p.f - b.p.f);
  const caja = h('span', `lu-mini ${clase}${noche ? ' es-noche' : ''}`, { 'aria-hidden': 'true', style: `--hierba:${c.hierba};--tierra:${c.tierra};--lomas:${c.fondo};--brillo:${c.brillo}` }, h('i', 'lu-mini-sol'), h('i', 'lu-mini-nube'), h('i', 'lu-mini-nube es-dos'), h('i', 'lu-mini-lomas'), h('i', 'lu-mini-suelo'));
  const pon = (d, x, f, w, orden, k = '') => { d.style.cssText += `;left:${pc(50 + x / W * 100)};width:${pc(w / W * 100)};--alto:${(alto(f) + 6 - x * x * .0011).toFixed(1)};z-index:${orden}`; d.className = 'lu-mini-cosa ' + k; caja.append(d); };
  pon(foto(ed), 0, geo.FONDO_EDIFICIO ?? 26, ew * e, 26, 'es-edificio');
  for (const { p, w } of cosas) { const i = foto(p.c ? `${p.id}:${p.c}` : p.id); pon(i, p.x, p.f, w, Math.round(p.f), p.v ? 'es-vuelta' : ''); if (p.reciente) i.classList.add('es-nueva-hoy'); }
  if (z.mascota) pon(foto(z.mascota), -34, 92, 30, 92, 'es-mascota'); for (let k = 0; k < 5; k++) caja.append(h('i', 'lu-mini-brillo', { style: `--k:${k}` }));
  return caja;
}
