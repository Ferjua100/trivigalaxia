// TriviGalaxia — «En la tienda»: poner a la venta un paquete propio (docs/CONTROL.md §1.3). Solo para su autor, que es profe.
//
//   StoreStrip(ctx, pack, { onChange })     interruptor «En la tienda» con el precio y cuántos alumnos lo tienen (tarjeta de #/paquetes)
//   openStoreDialog(ctx, pack, { onChange })  precio y ponerlo o quitarlo (tarjeta y editor)
//   storeText(store)                         «500 monedas · Lo tienen 3 alumnos»
//
// `pack.store` = { on, price, owners, since, canPublish, missing } · se guarda con PUT /api/custom-packs/:id/store → { pack }.

import { h, fmtNumber, plural, uid } from '/js/core/dom.js';
import { Button, Switch, Segmented, TextField, Price, openModal, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { sfx } from '/js/audio/sfx.js';
import { CONTROL, ECONOMY } from '/shared/constants.js';
import { packArt, isAbort, errorText } from './comun.js';

const PRICES = [0, 100, 250, 500, 1000];
const priceText = (n) => (n ? plural(n, 'moneda', 'monedas') : 'Gratis');
const ownersText = (n) => (n ? `Lo ${n === 1 ? 'tiene' : 'tienen'} ${plural(n, 'alumno', 'alumnos')}` : 'Aún no lo tiene nadie');
export const storeText = (store) => `${priceText(store.price)} · ${ownersText(store.owners)}`;
export const missingText = (store) => `Para venderlo ${store.missing === 1 ? 'le falta 1 pregunta' : `le faltan ${store.missing} preguntas`} (mínimo ${CONTROL.storeMinQuestions}).`;

/** Guarda y devuelve el paquete nuevo, o null si no se ha podido (ya avisado). */
async function saveStore(ctx, pack, body) {
  try {
    return (await ctx.api.put(`/custom-packs/${pack.id}/store`, body)).pack;
  } catch (e) {
    if (!isAbort(e)) toast.error(e.isNetwork ? 'No hay conexión: el cambio no se ha guardado.' : errorText(ctx, e), { id: 'pq-tienda', duration: 7000 });
    return null;
  }
}

export function StoreStrip(ctx, pack, { onChange } = {}) {
  const { store } = pack;
  const id = uid('pqs');
  let busy = false;
  const flip = async (on) => {
    if (busy) { sw.setChecked(!on); return; }
    if (on && !store.since) { sw.setChecked(false); openStoreDialog(ctx, pack, { onChange }); return; }     // la primera vez se elige el precio
    busy = true;
    const next = await saveStore(ctx, pack, { on, price: store.price });
    busy = false;
    if (!next) { sw.setChecked(!on); return; }
    toast.success(on ? `«${pack.name}» vuelve a estar en la tienda.` : `«${pack.name}» ya no se vende ni se juega. ${next.store.owners ? 'Quien lo tiene lo recuperará cuando lo enciendas.' : ''}`.trim(), { id: 'pq-tienda', icon: 'tienda' });
    onChange?.(next);
  };
  const sw = Switch({ checked: store.on, disabled: !store.on && !store.canPublish, ariaLabel: `«${pack.name}» en la tienda`, onChange: flip });
  sw.dataset.focusKey = `pq-tienda-${pack.id}`;
  sw.setAttribute('aria-describedby', id);
  const text = store.on || store.since ? storeText(store) : store.canPublish ? 'Elige su precio y tus alumnos podrán comprarlo.' : missingText(store);
  return h('div.pq-store', { class: { 'is-on': store.on, 'is-off': !store.on } },
    h('span.pq-store__icon', { aria: { hidden: 'true' } }, icon('tienda', { size: null })),
    h('span.pq-store__text', h('b', 'En la tienda'), h('span', { id }, text)),
    sw,
    store.canPublish || store.on ? Button({ label: store.since ? 'Cambiar precio' : 'Poner precio', icon: 'moneda', variant: 'ghost', size: 'sm', class: 'pq-store__price', ariaLabel: `${store.since ? 'Cambiar' : 'Poner'} el precio de «${pack.name}»`, attrs: { 'data-focus-key': `pq-precio-${pack.id}` }, onClick: () => openStoreDialog(ctx, pack, { onChange }) }) : null);
}

export function openStoreDialog(ctx, pack, { onChange } = {}) {
  const { store } = pack;
  let m, busy = false, price = store.since ? store.price : (store.price ?? CONTROL.packPriceDefault);
  const field = TextField({
    label: 'Precio en monedas', value: String(price), inputmode: 'numeric', maxLength: 4, icon: 'moneda', class: 'pq-price__field',
    transform: (t) => t.replace(/\D+/g, ''), onInput: (v) => { price = v === '' ? NaN : Number(v); sync(); }, onEnter: () => okBtn.press(),
  });
  const presets = Segmented({ label: 'Precios habituales', size: 'sm', fill: true, value: price, options: PRICES.map((n) => ({ value: n, label: n ? fmtNumber(n) : 'Gratis' })), onChange: (v) => { price = v; field.value = String(v); sync(); } });
  const valid = () => Number.isInteger(price) && price >= 0 && price <= CONTROL.packPriceMax;
  const seen = h('div.pq-price__seen', { role: 'status' });
  function sync() {
    if (presets.value !== price) presets.setValue(price);
    field.setHint(valid() ? '0 es gratis.' : `Escribe un número de 0 a ${fmtNumber(CONTROL.packPriceMax)}.`);
    seen.replaceChildren(h('span', 'Así lo verán:'), h('b', pack.name), valid() ? (price ? Price({ kind: 'coin', amount: price }) : h('span.pq-price__free', 'Gratis')) : h('span', '—'));
    okBtn.setDisabled(!valid());
  }
  const send = async (on) => {
    if (busy || (on && !valid())) return;
    busy = true;
    const next = await saveStore(ctx, pack, { on, price: valid() ? price : store.price });
    busy = false;
    if (!next) return;
    m.close();
    if (on && !store.on) { sfx.play('unlock'); ctx.particles?.confetti({ count: 60 }); }
    toast.success(!on ? `«${pack.name}» ya no se vende ni se juega.` : store.on ? 'Precio guardado. Vale para las compras nuevas.' : `¡«${pack.name}» ya está en la tienda! Tus alumnos lo ven en «De tu profe».`, { id: 'pq-tienda', icon: 'tienda', duration: 6000 });
    onChange?.(next);
  };
  const okBtn = Button({ label: store.on ? 'Guardar precio' : 'Poner en la tienda', icon: store.on ? 'check' : 'tienda', size: 'lg', attrs: { 'data-pq': 'tienda-ok' }, onClick: () => send(true) });
  sync();
  m = openModal({
    title: store.on ? 'En la tienda' : 'Poner en la tienda', size: 'md', align: 'left', class: 'pq-price-modal', hero: packArt(pack, { size: 96 }),
    content: h('div.pq-price',
      store.on ? h('p', h('b', ownersText(store.owners)), '. Si cambias el precio, solo cuenta para quien lo compre desde ahora.')
        : h('p', 'Lo verán ', h('b', 'todos los alumnos del juego'), ' y lo comprarán con las monedas que ganan jugando.'),
      presets, field,
      h('p.pq-price__ref', icon('info', { size: 18 }), h('span', `Como referencia: jugando partidas se ganan como mucho ${fmtNumber(ECONOMY.dailyGameCoinCap)} monedas al día.`)),
      seen),
    actions: [
      store.on ? Button({ label: 'Quitar de la tienda', icon: 'pausa', variant: 'ghost', attrs: { 'data-pq': 'tienda-quitar' }, onClick: () => send(false) }) : Button({ label: 'Ahora no', variant: 'ghost', onClick: () => m.close() }),
      okBtn,
    ],
  });
  return m;
}
