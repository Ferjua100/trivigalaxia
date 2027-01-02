// TriviGalaxia — LA PUERTA DEL CLAN DE LA CLASE (docs/CLAN.md §18): el escudo, en tres sitios. Solo sale si hay clan; si no, ni se pide el dibujo.
//
//   ClanLink('barra')     el escudo de la barra de arriba (móvil y tableta): ui/chrome.js
//   ClanLink('lateral')   «Mi clan», al pie del menú del ordenador, encima de «Cambiar de juego»: ui/chrome.js
//   ClanLink('mapa')      «Mi clan», en la barra de abajo del mapa de juegos: views/juegos.js
//
// Se pinta solo con store.meta. El punto no lleva número, y no hay ventana ni sonido: solo se ve al volver a una pantalla con menú, nunca en mitad de una partida.
import { h } from '../core/dom.js';
import { store } from '../core/store.js';
import { currentClan, myClans } from '../core/clan.js';
import { sfx } from '../audio/sfx.js';

const KINDS = {
  barra: { root: 'a.clan-puerta.clan-puerta--barra', key: 'mi-clan' },
  lateral: { root: 'a.clan-puerta.clan-puerta--lateral.mainnav__games', key: 'mi-clan-menu' },
  mapa: { root: 'a.clan-puerta.clan-puerta--mapa.mj-comun__uno', key: 'comun-clan' },
};

export function ClanLink(kind, { onCleanup = null } = {}) {
  const art = h('span.clan-puerta__escudo', { aria: { hidden: 'true' } }), dot = h('i.clan-puerta__punto', { hidden: true, aria: { hidden: 'true' } });
  const text = kind === 'barra' ? null : kind === 'mapa' ? h('span.mj-comun__texto', h('b', 'Mi clan')) : h('span', 'Mi clan');
  const el = h(KINDS[kind].root, { href: '#/clan', hidden: true, 'data-focus-key': KINDS[kind].key, 'on:click': () => sfx.play('nav') }, h('span.clan-puerta__dibujo', { class: { 'mj-comun__dibujo': kind === 'mapa' } }, art, dot), text);
  let drawn = '';
  function paint() {
    const clan = currentClan();
    el.hidden = !clan;
    if (!clan) return;
    const news = myClans().some((c) => c.dot), key = `${clan.shield}|${clan.border}`;
    dot.hidden = !news;
    el.setAttribute('aria-label', `Mi clan: ${clan.name}, de ${clan.className}${news ? '. Hay algo nuevo' : ''}`);
    if (drawn === key) return;
    drawn = key;
    import('../art/clan/escudo.js').then(({ escudoEl }) => { if (drawn === key) art.replaceChildren(escudoEl(clan.shield, { level: clan.level })); }, () => { drawn = ''; });
  }
  const off = store.subscribe('meta', paint, { immediate: true });
  onCleanup?.(off);
  return el;
}
