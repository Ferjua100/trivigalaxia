// TriviGalaxia — piezas de los GUÍAS para cualquier pantalla (docs/GUIAS.md §2 y §6).
//   GuideSays('win', { lumi })                bocadillo con lo que dice el guía elegido; con Lumi, `lumi` o, sin él, null (ahí no hablaba). Si se elige
//                                             otro con él a la vista, lo dice el nuevo (online/guide-news.js)
//   GuideBeside(id, { animated, class })      el guía de otra persona, junto a su avatar; null sin `id` (invitados, salas antiguas)
//   GuideSwitch({ class })                    enlace a la pantalla de guías, encima del dibujo del que acompaña
//   perchGuide(ctx, vivo, card, side)         en una partida: a su lado si la pantalla es ancha y, si no, asomado a la tarjeta de la pregunta
//   buyGuide(ctx, guía)                       compra con su confirmación → rewards, o null si no se ha hecho
//   la(id)                                    'la' o 'lo': cada personaje habla de sí con su género
import { h, plural, fmtNumber } from '../core/dom.js';
import { api } from '../core/api.js';
import { session } from '../core/session.js';
import { sfx } from '../audio/sfx.js';
import { findGuide } from '/shared/guides.js';
import { guideEl } from '../art/guias/index.js';
import { line } from '../art/guias/frases/index.js';
import { confirmDialog } from './modal.js';
import { toast } from './toast.js';
import { iconNode } from './glyphs.js';

export const la = (id) => (id === 'lumi' || id === 'brasa' ? 'la' : 'lo');

export function GuideSays(moment, o = {}) {
  const text = line(moment, o.lumi);
  return text ? h('p.bubble.gu-dice', { class: o.class, dataset: { dice: moment, lumi: o.lumi ?? '' } }, text) : null;
}

export function GuideBeside(id, o = {}) {
  const guide = findGuide(id);
  return guide ? h('span.gu-junto', { class: o.class }, guideEl({ guide: guide.id, size: null, mood: o.mood ?? 'happy', animated: !!o.animated, title: `Con ${guide.name}` })) : null;
}

export const GuideSwitch = (o = {}) => h('a.gu-cambiar', { href: '#/guias', class: o.class, dataset: { act: 'guias' }, aria: { label: 'Guías: elige quién te acompaña' }, 'on:click': () => sfx.play('nav') }, h('span', iconNode('amigos'), 'Guías'));

const WIDE = '(min-width: 78rem)';            // desde aquí, GameLayout enseña su hueco lateral (hub.css)
const PERCH_DELAY = 950, PERCH_MS = 2600;    // en la tarjeta habla cuando ya se ha leído «¡Genial! +120», que sale en el mismo sitio
/** `vivo`: lo que devuelve createGuide(). `side`: el hueco lateral. Quien llama sigue usando say() y hush() como siempre. */
export function perchGuide(ctx, vivo, card, side) {
  const wide = matchMedia(WIDE), { say, hush } = vivo;
  let timer = 0;
  const place = () => { vivo.el.classList.toggle('gu-posado', !wide.matches); (wide.matches ? side : card).append(vivo.el); };
  vivo.hush = () => { clearTimeout(timer); hush(); };
  vivo.say = (text, ms) => {
    clearTimeout(timer);
    if (wide.matches) return say(text, ms);
    timer = setTimeout(() => { if (vivo.el.isConnected) say(text, Math.max(ms ?? 0, PERCH_MS)); }, PERCH_DELAY);
    return Promise.resolve();
  };
  wide.addEventListener('change', place);
  ctx.onCleanup(() => { clearTimeout(timer); wide.removeEventListener('change', place); });
  place();
}

export async function buyGuide(ctx, guide) {
  const { amount } = guide.price, tengo = session.me?.coins ?? 0;
  const ok = await confirmDialog({
    title: `¿Comprar el guía ${guide.name}?`, message: `Cuesta ${plural(amount, 'moneda', 'monedas')}. Te quedarán ${fmtNumber(tengo - amount)}.`,
    confirmLabel: 'Comprar', cancelLabel: 'Ahora no', hero: guideEl({ guide: guide.id, size: 130, mood: 'happy', animated: true }),
  });
  if (!ok) return null;
  try {
    const { rewards, wallet } = await api.post('/shop/buy', { kind: 'guide', id: guide.id });
    sfx.play('buy');
    if (wallet) session.patch({ coins: wallet.coins, gems: wallet.gems });
    return rewards;
  } catch (e) {
    if (e?.name === 'AbortError' || e?.status === 401) return null;
    toast(e.isNetwork ? 'No hemos podido hacer la compra. No se ha cobrado nada: prueba otra vez.' : e.message, { type: e.status === 409 ? 'info' : 'error', id: 'guia-compra' });
    return null;
  }
}
