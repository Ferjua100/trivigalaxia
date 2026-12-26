// TriviGalaxia — piezas de composición de pantalla: cabecera con «atrás», barra superior del juego,
// navegación principal, marcadores de posición y bocadillo de la mascota.
//
//   import { ScreenHeader, TopBar, MainNav, Placeholder, SpeechBubble } from '/js/ui/index.js';
//   ScreenHeader({ title: 'Tienda', icon: '🛒', subtitle: 'Oferta del día', back: '/inicio', actions: [CoinCounter(...)] })
//   const bar = TopBar({ name: 'AstroLuna', level: 7, xpRatio: .4, avatar: avatarEl('lumi'), coins: 320, gems: 12,
//                        onProfile, onCoins, onGems });      bar.coins.setValue(400);  bar.setPlayer({ level: 8 });
//   const nav = MainNav({ items: [{ id: 'inicio', label: 'Inicio', icon: icon('casa'), href: '#/inicio' }, ...], active: 'inicio' });
//   nav.setActive('tienda');  nav.setBadge('misiones', 2);  nav.setHidden('aventura', true);

import { h, toNode } from '../core/dom.js';
import { sfx } from '../audio/sfx.js';
import { router } from '../core/router.js';
import { iconNode } from './glyphs.js';
import { BackButton, Button } from './button.js';
import { Currency } from './currency.js';
import { ProgressBar } from './progress.js';
import { Badge } from './status.js';

/**
 * Cabecera de pantalla.
 * o: { title, subtitle, icon (emoji|nodo), back: true | '/ruta' | función | false, backLabel, backText, actions: [nodos], center=false, level=1 (h1) }
 *    back: true → router.back('/inicio'); cadena → router.back(esa ruta como respaldo); función → se llama.
 *    backText: si se pasa (p. ej. 'Volver'), la flecha lleva ese texto visible al lado (pantallas sin menú lateral).
 * Métodos: setTitle(t), setSubtitle(t)
 */
export function ScreenHeader(o = {}) {
  const titleText = h('span', o.title ?? '');
  const title = h(`h${o.level ?? 1}.screen-head__title`, o.icon ? h('span.screen-head__icon', iconNode(o.icon)) : null, titleText);
  const sub = h('div.screen-head__sub', o.subtitle ?? ''); sub.hidden = !o.subtitle;
  let backBtn = null;
  if (o.back !== false && o.back != null) {
    const go = typeof o.back === 'function' ? o.back : () => router.back(typeof o.back === 'string' ? o.back : '/inicio');
    backBtn = o.backText
      ? Button({ label: o.backText, icon: 'back', variant: 'secondary', size: 'sm', sound: 'back', class: 'screen-head__back', ariaLabel: o.backLabel ?? o.backText, onClick: go })
      : BackButton({ label: o.backLabel ?? 'Volver', onClick: go });
  }
  const el = h('header', { class: ['screen-head', { 'screen-head--center': o.center }, o.class] },
    backBtn ?? h('span'), h('div.screen-head__titles', title, sub), h('div.screen-head__actions', o.actions ?? null));
  el.setTitle = (t) => { titleText.textContent = t; return el; };
  el.setSubtitle = (t) => { sub.textContent = t ?? ''; sub.hidden = !t; return el; };
  el.backButton = backBtn;
  return el;
}

/**
 * Barra superior del juego: avatar + nivel + nombre + XP · monedas · gemas.
 * o: { name, level, xpRatio (0..1), avatar: nodo (avatarEl del arte), coins, gems, onProfile, onCoins, onGems, extra: [nodos] (días que ha venido, avisos...) }
 * Propiedades: coins, gems (contadores Currency: .setValue/.collect/.target) · Métodos: setPlayer({ name, level, xpRatio, avatar })
 */
export function TopBar(o = {}) {
  const avatarSlot = h('span.topbar__avatar');
  const lvl = h('span.topbar__level', { aria: { hidden: 'true' } }, String(o.level ?? 1));
  const name = h('span.topbar__name', o.name ?? '');
  const xp = ProgressBar({ value: o.xpRatio ?? 0, color: 'xp', size: 'sm', shine: false, ariaLabel: 'Experiencia del nivel' });
  const player = h(o.onProfile ? 'button' : 'div', { class: 'topbar__player', type: o.onProfile ? 'button' : undefined, aria: { label: `${o.name ?? 'Jugador'}, nivel ${o.level ?? 1}. Ver perfil` } },
    avatarSlot, h('span.topbar__info', name, h('span.topbar__xp', xp)));
  if (o.onProfile) player.addEventListener('click', () => { sfx.play('click'); o.onProfile(); });
  const coins = Currency({ kind: 'coin', value: o.coins ?? 0, onClick: o.onCoins, compact: true });
  const gems = Currency({ kind: 'gem', value: o.gems ?? 0, onClick: o.onGems, compact: true });
  const el = h('div.topbar', { class: o.class, role: 'banner' },
    player, h('span.topbar__spacer'), o.extra ? h('div.topbar__extra', o.extra) : null, h('div.topbar__wallet', coins, gems));
  el.setPlayer = (p = {}) => {
    if (p.name != null) name.textContent = p.name;
    if (p.level != null) lvl.textContent = String(p.level);
    if (p.xpRatio != null) xp.setValue(p.xpRatio);
    if (p.avatar !== undefined) avatarSlot.replaceChildren(p.avatar ?? h('span.ph.ph--avatar', (name.textContent || '?').slice(0, 1).toUpperCase()), lvl);
    player.setAttribute('aria-label', `${name.textContent || 'Jugador'}, nivel ${lvl.textContent}. Ver perfil`);
    return el;
  };
  el.setPlayer({ avatar: o.avatar ?? null });
  el.coins = coins; el.gems = gems; el.playerEl = player;
  return el;
}

/**
 * Navegación principal: barra inferior en móvil/tablet, raíl lateral en escritorio (≥1024px). El CSS decide.
 * o: { items: [{ id, label, icon (nodo|emoji), href ('#/ruta'), badge (número) }], active (id), brand: nodo (logo, solo escritorio),
 *      foot: [nodos] (solo escritorio, abajo), onSelect(id), label='Navegación principal' }
 * Métodos: setActive(id), setBadge(id, n)
 */
export function MainNav(o = {}) {
  const links = new Map(), badges = new Map();
  const items = (o.items ?? []).map((it) => {
    const badge = Badge({ count: it.badge ?? 0 });
    const a = h('a.mainnav__item', { href: it.href ?? '#/', dataset: { id: it.id }, 'on:click': () => { sfx.play('nav'); o.onSelect?.(it.id); } },
      h('span.mainnav__icon', iconNode(it.icon)), h('span.mainnav__label', it.label), h('span.mainnav__badge', badge));
    links.set(it.id, a); badges.set(it.id, badge);
    return a;
  });
  const el = h('nav.mainnav', { class: o.class, aria: { label: o.label ?? 'Navegación principal' } },
    o.brand ? h('div.mainnav__brand', o.brand) : null, items, o.foot ? h('div.mainnav__foot', o.foot) : null);
  el.setActive = (id) => { for (const [k, a] of links) { const on = k === id; a.classList.toggle('is-active', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); } return el; };
  el.setBadge = (id, n) => { badges.get(id)?.set(n ?? 0); return el; };
  el.setHidden = (id, on) => { const a = links.get(id); if (a) a.hidden = !!on; return el; };
  el.setActive(o.active ?? null);
  return el;
}

/**
 * Marcador de posición para arte que aún no existe (o respaldo si falla su carga).
 * o: { shape: 'box'|'circle'|'avatar'|'planet', size ('4rem'), label, colors: [c1, c2] (planeta) }
 */
export function Placeholder(o = {}) {
  const shape = o.shape ?? 'box';
  return h('span', {
    class: ['ph', shape !== 'box' ? `ph--${shape}` : null, o.class], aria: { hidden: 'true' },
    style: { width: o.size ?? '4rem', height: o.height ?? o.size ?? '4rem', ...(o.colors ? { '--c1': o.colors[0], '--c2': o.colors[1] } : {}) },
  }, o.label ?? '');
}

/** Bocadillo de diálogo para la mascota. o: { text | nodo, tail: 'left'|'right'|'bottom'|'top' } · Método: setText(t) */
export function SpeechBubble(o = {}) {
  if (typeof o === 'string') o = { text: o };
  const el = h('div', { class: ['bubble', `bubble--${o.tail ?? 'left'}`, o.class], role: 'status' }, toNode(o.text ?? ''));
  el.setText = (t) => { if (typeof t === 'string' && t === el.textContent) return el; /* misma frase: no la repite */ el.replaceChildren(toNode(t)); el.classList.remove('anim-pop-in'); void el.offsetWidth; el.classList.add('anim-pop-in'); return el; };
  return el;
}
