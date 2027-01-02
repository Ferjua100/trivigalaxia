// TriviGalaxia — «cromo» del centro del juego: barra superior (avatar, nivel, monedas, gemas) y
// navegación principal, montados FUERA de la vista y atados a store.me. app.js lo enciende en las
// rutas con `chrome: 'hub'` (ver core/routes.js); las vistas no tienen que hacer nada.
//
//   import { chrome } from '/js/ui/chrome.js';
//   chrome.topbar.coins            // contador de monedas (Currency): destino de las «monedas voladoras»
//   await chrome.topbar.coins.collect(botonEl, 120);     // vuelan desde el botón y el número sube
//   chrome.topbar.gems.setValue(12);
//   chrome.nav.setBadge('tienda', 2);                     // globo de avisos en la navegación
//   chrome.setExtra([nodo, ...]);                         // hueco de la barra superior (días que ha venido, avisos, misiones...)
//   chrome.visible                                        // ¿está el cromo en pantalla?
// Junto al jugador va la insignia de su rango con el nivel: es la entrada al Camino de niveles (#/niveles, docs/NIVELES.md).
// En el móvil no cabe: allí el número de nivel del avatar toma el color del rango.
// En las vistas también llega como ctx.chrome.
// El menú es el del juego en el que se está (core/games.js): se monta uno por juego y se cambia al pasar de uno a otro. Con más
// de un juego, «Cambiar de juego» está siempre a la vista: al pie del menú en el ordenador y arriba en el móvil y la tableta.
// Quien tiene clan de la clase (docs/CLAN.md §18) ve su escudo justo antes, en los dos sitios: ui/clan-entrada.js.
// A quien viene del mapa sin haber elegido le sale el del mapa (MAP): lo de todos y volver; el botón sobra.

import { h } from '../core/dom.js';
import { store } from '../core/store.js';
import { art, loadArt, safeArt } from '../core/art.js';
import { GAMES, MAP, availableGames, currentGame } from '../core/games.js';
import { control } from '../core/control.js';
import { TopBar, MainNav } from './layout.js';
import { IconButton } from './button.js';
import { tooltip } from './tabs.js';
import { ClanLink } from './clan-entrada.js';
import { RankMedal, useLevelsCss } from './progress.js';
import { sfx } from '../audio/sfx.js';
import { rankFor } from '/shared/levels.js';

let built = false;
let topbar = null, nav = null, extraSlot = null, side = null;
let switcher = null;                  // «Cambiar de juego» de la barra de arriba (móvil y tableta)
const navs = new Map();               // id de juego → su menú
let lastAvatarKey = '';
let rankLink = null, lastRankLevel = null;
let navigateFn = (to) => { location.hash = to; };

function navIcon(it) {
  return safeArt('icon', it.icon, { size: null }) ?? it.icon;
}

function paint(me) {
  if (!topbar || !me) return;
  const key = `${me.equipped?.avatar}|${me.equipped?.frame}`;
  const ratio = me.xpToNext ? Math.min(1, (me.xpInLevel ?? 0) / me.xpToNext) : 1;
  const p = { name: me.username, level: me.level ?? 1, xpRatio: ratio };
  if (key !== lastAvatarKey) {
    lastAvatarKey = key;
    p.avatar = safeArt('avatarEl', me.equipped?.avatar ?? 'lumi', { size: null, frame: me.equipped?.frame }) ?? null;
    if (p.avatar) { p.avatar.style.width = '100%'; p.avatar.style.height = '100%'; }
  }
  topbar.setPlayer(p);
  paintRank(p.level);
  topbar.coins.setValue(me.coins ?? 0);
  topbar.gems.setValue(me.gems ?? 0);
}

/** Insignia de rango con el nivel, junto al jugador: lleva al Camino de niveles. */
function paintRank(level) {
  if (!rankLink || level === lastRankLevel) return;
  const rank = rankFor(level);
  if (!rank) return;
  lastRankLevel = level;
  rankLink.replaceChildren(...[RankMedal(level, { size: null, number: true })].filter(Boolean));
  rankLink.setAttribute('aria-label', `Nivel ${level}, rango ${rank.name}. Ver el Camino de niveles`);
  const chip = topbar.querySelector('.topbar__level');
  if (chip) { chip.dataset.rank = rank.id; chip.style.setProperty('--rk', rank.colors[0]); chip.style.setProperty('--rk-lo', rank.colors[1]); }
}

function build() {
  if (built) return;
  built = true;
  const top = document.getElementById('chrome-top');
  side = document.getElementById('chrome-nav');
  extraSlot = h('span.row', { style: { gap: 'var(--sp-2)' } });
  topbar = TopBar({
    name: '', level: 1, xpRatio: 0, coins: 0, gems: 0,
    onProfile: () => navigateFn('/perfil'),
    onCoins: () => navigateFn('/tienda'),
    onGems: () => navigateFn('/tienda'),
    extra: [extraSlot],
  });
  switcher = IconButton({ icon: safeArt('icon', 'juegos', { size: null }) ?? 'menu', label: 'Cambiar de juego', size: 'sm', round: true, class: 'topbar__games', sound: 'nav', attrs: { 'data-focus-key': 'cambiar-de-juego' }, onClick: () => navigateFn('/juegos') });
  useLevelsCss();
  rankLink = h('a.topbar__rank', { href: '#/niveles', 'on:click': () => sfx.play('click') });
  tooltip(rankLink, 'Tu rango: mira el Camino de niveles');
  topbar.playerEl.after(rankLink, ClanLink('barra'), switcher);
  topbar.classList.add('topbar--rank');
  top?.replaceChildren(topbar);
  showNav();
  store.subscribe('me', paint, { immediate: true });
  // el profe puede apagar la Campaña (docs/CONTROL.md): su sitio del menú se quita mientras tanto
  store.subscribe('meta', () => { navFor('trivia').setHidden('aventura', !control.modeOn('adventure')); showNav(); }, { immediate: true });
}

/** El menú de un juego (se monta la primera vez que hace falta). */
function navFor(id) {
  if (navs.has(id)) return navs.get(id);
  const game = [...GAMES, MAP].find((g) => g.id === id);
  const settingsBtn = IconButton({ icon: safeArt('icon', 'ajustes', { size: null }) ?? 'gear', label: 'Ajustes', size: 'sm', round: true, onClick: () => navigateFn('/ajustes') });
  tooltip(settingsBtn, 'Ajustes');
  const change = h('a.mainnav__games', { href: '#/juegos', 'data-focus-key': 'cambiar-de-juego-menu', 'on:click': () => sfx.play('nav') },
    h('span.mainnav__games-icon', { aria: { hidden: 'true' } }, safeArt('icon', 'juegos', { size: null })), h('span', 'Cambiar de juego'));
  const logo = safeArt('logoEl', { size: null, variant: 'stacked', brand: game.id === 'trivia' ? 'trivi' : 'multi' });
  if (logo) { logo.style.width = '100%'; logo.style.height = 'auto'; }
  const el = MainNav({
    items: game.nav.map((it) => ({ id: it.id, label: it.label, href: it.href, icon: navIcon(it) })),
    brand: logo ? h('a', { href: `#${game.home}`, aria: { label: `${game.name}: inicio` } }, logo) : null,
    foot: [ClanLink('lateral'), change, settingsBtn], label: `Menú de ${game.name}`,
  });
  el.changeGame = change;
  navs.set(id, el);
  return el;
}

let activeId = null, activeName = null;
/** Pone el menú del juego de ahora y enseña «Cambiar de juego» solo si hay entre qué elegir. */
function showNav() {
  const next = navFor(currentGame().id);
  if (next !== nav) { nav = next; side?.replaceChildren(nav); }
  nav.setActive(nav === navs.get(MAP.id) && MAP.nav.some((it) => it.id === activeName) ? activeName : activeId);      // «Colección» tiene su sitio solo en el del mapa
  const several = availableGames().length > 1 && currentGame() !== MAP;
  nav.changeGame.hidden = !several;
  switcher.hidden = !several;
  topbar.classList.toggle('topbar--games', several);
}

export const chrome = {
  /** Prepara el cromo (carga el arte si está). app.js lo llama una vez. */
  async init({ navigate } = {}) {
    if (navigate) navigateFn = navigate;
    await loadArt();
    void art;
    return this;
  },
  /** Muestra u oculta el cromo y marca la sección activa. Lo llama app.js en cada cambio de ruta. */
  apply(route = {}) {
    const hub = route.chrome === 'hub' && !!store.get('me');
    if (hub) build();
    document.documentElement.dataset.chrome = hub ? 'hub' : 'none';
    if (hub) { activeId = route.nav ?? null; activeName = route.name ?? null; showNav(); }
  },
  get visible() { return document.documentElement.dataset.chrome === 'hub'; },
  get topbar() { build(); return topbar; },
  get nav() { build(); return nav; },
  /** Sustituye el contenido del hueco de la barra superior (a la izquierda de los contadores). */
  setExtra(nodes) { build(); extraSlot.replaceChildren(...[].concat(nodes ?? []).filter(Boolean)); },
};
