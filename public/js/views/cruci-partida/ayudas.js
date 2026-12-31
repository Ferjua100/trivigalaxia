// TriviGalaxia — «Cómo conseguir más»: las ayudas de los crucigramas, de dónde salen y su tiendecita (docs/CRUCIGRAMAS.md §6.12).
//
//   openHelps(ctx, { kind: 'letter', onBag: (bag) => {} })      kind: la que quería usar (se señala). onBag: tras cada compra

import { h, mount, fmtNumber } from '/js/core/dom.js';
import { Button, Modal, Price, Skeleton, iconNode } from '/js/ui/index.js';
import { helpBarArt } from '/js/art/crucigramas/tablero.js';
import { helpIconEl } from '/js/art/crucigramas/iconos.js';
import { mapInfo } from '/js/art/crucigramas/mapas.js';
import { cruSfx } from '/js/audio/crucigramas.js';
import { HELPS, HELP_IDS } from '/shared/crosswords.js';
import { HELP_TEXT, apuntarBolsa, helpName, lotChips } from './comun.js';

const newRequestId = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
const faltan = (n, uno, varios) => (n === 1 ? `falta 1 ${uno}` : `faltan ${n} ${varios}`);

/** Frase, icono y adónde lleva cada forma de ganar ayudas. */
const FORMAS = {
  welcome: () => ({ icon: 'regalo', text: 'Termina tu primer crucigrama' }),
  bar: (w) => ({ icon: 'mochila', text: w.left === 1 ? 'Termina 1 crucigrama más' : `Termina ${w.left} crucigramas más` }),
  daily: (w) => ({ icon: 'calendario', text: w.done ? 'Esta semana ya la has ganado con el del día' : 'Haz el crucigrama de hoy', href: '#/crucigramas/diario' }),
  streak: (w) => ({ icon: 'cofre-plata', text: `Haz ${w.left === 1 ? 'un crucigrama del día más' : `${w.left} crucigramas del día`} y te llevas también un cofre`, href: '#/crucigramas/diario' }),
  secret: (w) => ({ icon: 'estrella', text: w.done ? 'Esta semana ya la has ganado por adivinar' : 'Adivina la palabra secreta antes de destaparla' }),
  zone: (w) => ({ icon: 'bandera', text: `Completa «${mapInfo(w.map)?.zones[w.zone - 1] ?? 'una zona'}»: ${faltan(w.left, 'nivel', 'niveles')}`, href: `#/crucigramas/mapas/${w.map}` }),
  map: (w) => ({ icon: 'trofeo', text: `Completa el mapa «${mapInfo(w.map)?.name ?? ''}»: ${faltan(w.left, 'nivel', 'niveles')}`, href: `#/crucigramas/mapas/${w.map}` }),
  mission: (w) => ({ icon: 'misiones', text: w.done ? `Misión cobrada: ${w.name}` : `Misión de la semana: ${w.name}`, href: '#/misiones' }),
  online: (w) => ({ icon: 'online', text: w.done ? 'Esta semana ya la has ganado jugando online' : 'Juega una partida online', href: '#/crucigramas/online' }),
  sent: (w) => ({ icon: 'amigos', text: w.done ? 'Esta semana ya la has ganado con tus amigos' : 'Envía uno a un amigo. Cuando lo termine, ganáis los dos', href: '#/crucigramas/envios' }),
  achievement: () => ({ icon: 'logros', text: 'Llega al final de un logro de crucigramas', href: '#/logros' }),
  chest: (w) => ({ icon: 'cofre-plata', text: w.done ? 'Esta semana ya te ha salido en un cofre' : 'Abre un cofre de plata o de oro' }),
  wheel: (w) => ({ icon: 'ruleta', text: w.done ? 'Hoy ya has girado la ruleta' : 'Con suerte, en la ruleta de hoy', href: '#/ruleta' }),
  teacher: () => ({ icon: 'corazon', text: 'Tu profe también puede darte alguna' }),
};
const A_LA_VISTA = 5;

export function openHelps(ctx, { kind = null, onBag, navigate = true } = {}) {
  const cuerpo = h('div.cruc-ayudas', Skeleton({ width: '100%', height: '14rem', radius: '1rem' }));
  const modal = Modal({
    title: kind ? `Te has quedado sin ${helpName(kind, 2)}` : 'Tus ayudas', content: cuerpo, size: 'md', align: 'left', class: 'modal--cruci',
    hero: kind ? h('span.cruc-ayudas__hero', helpIconEl(kind, { size: null })) : null,
  });
  modal.open();
  let datos = null, todas = false;

  async function cargar() {
    try { datos = await ctx.api.get('/crosswords/helps', { signal: ctx.signal }); apuntarBolsa(datos.bag); pintar(); } catch (e) {
      if (e?.name === 'AbortError') return;
      mount(cuerpo, h('p', e?.isNetwork ? 'No hay conexión. Prueba otra vez en un momento.' : 'Ahora no se puede mirar. Prueba otra vez.'), Button({ label: 'Reintentar', icon: 'recargar', size: 'sm', onClick: cargar }));
    }
  }
  function forma(w) {
    const f = FORMAS[w.source]?.(w);
    if (!f) return null;
    const dentro = [h('span.cruc-forma__icono', iconNode(f.icon)), h('span.cruc-forma__texto', f.text), w.done ? h('span.cruc-forma__hecho', iconNode('check')) : w.lot ? lotChips(w.lot) : null];
    return h('li', { class: ['cruc-forma', { 'es-hecha': w.done }] }, f.href && !w.done && navigate
      ? h('button.cruc-forma__cuerpo', { type: 'button', 'on:click': () => { modal.close(); ctx.navigate(f.href.slice(1)); } }, dentro) : h('div.cruc-forma__cuerpo', dentro));
  }
  function pintar() {
    const { bag, bar, buyLeft, ways } = datos;
    // la barra ya dice cuántos crucigramas faltan: arriba y sin repetirse en la lista
    const lista = ways.filter((w) => w.source !== 'shop' && w.source !== 'bar');
    if (kind) lista.sort((a, b) => (b.lot?.[kind] && !b.done ? 1 : 0) - (a.lot?.[kind] && !a.done ? 1 : 0));
    const vistas = todas ? lista : lista.slice(0, A_LA_VISTA);
    mount(cuerpo,
      h('div.cruc-ayudas__barra', helpBarArt(bar)),
      h('h3.cruc-ayudas__titulo', 'Cómo conseguir más'),
      h('ul.cruc-formas', vistas.map(forma)),
      todas || lista.length <= A_LA_VISTA ? null : Button({ label: 'Ver todas', variant: 'ghost', size: 'sm', class: 'cruc-ayudas__mas', onClick: () => { todas = true; pintar(); } }),
      h('h3.cruc-ayudas__titulo', 'Tiendecita', h('small', buyLeft ? `Tienes ${fmtNumber(ctx.session.me?.coins ?? 0)} monedas. Hoy puedes comprar ${buyLeft === 1 ? '1 más' : buyLeft}` : 'Hoy ya no quedan. ¡Mañana habrá más!')),
      h('ul.cruc-tienda', HELP_IDS.map((k) => h('li', { class: ['cruc-tienda__una', { 'es-la-que-falta': k === kind }] },
        h('span.cruc-tienda__icono', helpIconEl(k, { size: null }), h('b', { aria: { label: `Tienes ${bag[k]}` } }, `×${bag[k]}`)),
        h('span.cruc-tienda__texto', h('b', HELP_TEXT[k].one), h('small', HELP_TEXT[k].does)),
        comprar(k)))));
  }
  function comprar(k) {
    const { price } = HELPS[k], tengo = ctx.session.me?.coins ?? 0;
    let requestId = newRequestId();
    const b = Button({ label: Price({ kind: 'coin', amount: price }), size: 'sm', variant: 'secondary', ariaLabel: `Comprar ${HELP_TEXT[k].gen} ${HELP_TEXT[k].one} por ${price} monedas`, disabled: !datos.buyLeft || tengo < price, sound: false,
      onClick: async () => {
        try {
          const r = await ctx.api.post('/crosswords/helps/buy', { kind: k, requestId });
          requestId = newRequestId();
          datos = { ...datos, bag: r.bag, buyLeft: r.buyLeft };
          ctx.session.patch({ coins: r.wallet.coins, gems: r.wallet.gems });
          apuntarBolsa(r.bag); cruSfx.play('ganada'); onBag?.(r.bag, k); pintar();
          cuerpo.querySelectorAll('.cruc-tienda__una')[HELP_IDS.indexOf(k)]?.querySelector('button')?.focus();
        } catch (e) {
          ctx.sfx.play('error');
          aviso.textContent = e?.isNetwork ? 'Sin conexión. Si pulsas otra vez, no se cobra dos veces.' : e?.message ?? 'Ahora no se puede comprar.';
          cuerpo.append(aviso);
        }
      } });
    return b;
  }
  const aviso = h('p.cruc-ayudas__aviso', { role: 'alert' });
  cargar();
  return modal;
}
