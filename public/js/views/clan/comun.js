// Lo que comparten las pantallas de «Mi clan» (docs/CLAN.md §18).
import { h } from '/js/core/dom.js';
import { EmptyState, ScreenHeader } from '/js/ui/index.js';
import { escudoEl } from '/js/art/clan/escudo.js';

/** El escudo con su nombre, su clase y su nivel. */
export const Cabecera = (clan) => h('div.clan-cabecera',
  h('span.clan-cabecera__escudo', escudoEl(clan.shield, { level: clan.level, title: `Escudo de ${clan.name}` })),
  h('div', h('h1', clan.name), h('p', `${clan.named ? `El clan de la clase ${clan.className}` : `Con ${clan.teacher}`} · nivel ${clan.level}`)));

/** Sitio guardado para una pantalla que aún no está hecha. La parte que la hace lo quita. */
export const PorHacer = (title) => ({ el: h('div', ScreenHeader({ title, back: '/clan' }), EmptyState({ kind: 'amigos', title: 'Todavía no está lista', text: 'Vuelve otro día.' })) });
