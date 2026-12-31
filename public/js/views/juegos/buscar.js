// TriviGalaxia — EL MAPA DE JUEGOS · la lupa. Solo con diez juegos o más (menuSearchOn). Busca también dentro: «ajedrez» → Clásicos.
//
//   const id = await searchGame([{ id, name, line }])        el juego elegido, o undefined

import { h } from '/js/core/dom.js';
import { Modal } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { draw } from '/js/art/mapa/mundos.js';
import { menuMatches } from '../../../../shared/games-menu.js';

export function searchGame(games) {
  const input = h('input.mj-busca__campo', { type: 'search', autocomplete: 'off', spellcheck: false, maxlength: 40, placeholder: 'Escribe el nombre…', aria: { label: 'Busca un juego' }, 'data-autofocus': true });
  const none = h('p.mj-busca__nada', { role: 'status' }), list = h('ul.mj-busca__lista');
  const modal = Modal({ title: '¿Qué juego buscas?', size: 'md', content: h('div.mj-busca', h('label', icon('buscar', { size: null }), input), none, list) });
  const items = games.map((g) => {
    const pic = h('span', { aria: { hidden: 'true' } }); draw(pic, g.id);
    return { ...g, li: h('li', h('button.mj-fila', { type: 'button', 'on:click': () => modal.close(g.id) }, pic, h('span.mj-fila__texto', h('b', g.name), h('span', g.line)))) };
  });
  const found = () => items.filter(({ li }) => !li.hidden);
  function paint() {
    for (const { id, name, li } of items) li.hidden = !menuMatches(id, name, input.value);
    none.textContent = found().length ? '' : 'No hay ningún juego con ese nombre.';
  }
  list.append(...items.map(({ li }) => li));
  input.addEventListener('input', paint);
  input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.isComposing && input.value.trim() && found()[0]) { ev.preventDefault(); modal.close(found()[0].id); } });
  list.parentNode.addEventListener('keydown', (ev) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[ev.key];
    if (!step) return;
    ev.preventDefault();
    const stops = [input, ...found().map(({ li }) => li.firstChild)], next = stops[stops.indexOf(document.activeElement) + step];
    next?.focus();
  });
  return modal.open().closed;
}
