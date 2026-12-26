// TriviGalaxia — los mapas que se pueden poner en una pregunta de «Tocar el mapa» y la galería para elegir uno (docs/MAPAS.md §9).
//
//   const { maps, byId } = await loadMaps()        lo de GET /api/custom-maps (solo profes), una vez por visita. Los dibujos se bajan al verse
//   openMapPicker(ctx, { value, onPick(map) })     galería con familias y buscador: encuentra también por lo que hay dentro («Aragón», «el Ebro»)
//   mapRef(map, punto?, look?)                     { src, w, h, pin } como lo entiende js/ui/map.js

import { h } from '/js/core/dom.js';
import { openModal } from '/js/ui/index.js';
import { MapThumb } from '/js/ui/map.js';
import * as selector from './selector.js';       // con *: ver docs/CLIENT.md §4.10 quater

let asked = null;
export function loadMaps() {
  // Con fetch y no con core/api.js, que nunca usa la caché: así el navegador pregunta si ha cambiado y se ahorra la descarga.
  asked ??= fetch('/api/custom-maps', { credentials: 'same-origin', headers: { Accept: 'application/json' } })
    .then((r) => { if (!r.ok) throw new Error(`mapas ${r.status}`); return r.json(); })
    .then(({ families, maps }) => ({ families, maps, byId: new Map(maps.map((map) => [map.id, map])) }))
    .catch((e) => { asked = null; throw e; });
  return asked;
}

export const mapRef = (map, pin = null, look = null) => ({ src: map.src, w: map.w, h: map.h, pin: pin && { x: pin.x, y: pin.y, look: look || null } });

const MAPS = {
  one: 'mapa', many: 'mapas', title: 'Mapas', placeholder: 'Busca: ríos, Aragón, zoo…', other: { label: 'Ver todos los mapas', icon: 'mapa' },
  load: async () => {
    const { families, maps } = await loadMaps(), names = new Map(families.map((family) => [family.id, family.name]));
    return maps.map((map) => ({ ref: map.id, name: map.name, tags: [map.what, ...map.zones.map((zone) => zone.name)], cat: names.get(map.family), map }));
  },
};

export function openMapPicker(ctx, { value = '', onPick }) {
  const pane = selector.LibraryPane(ctx, {
    kind: MAPS, used: () => [value], toOther: () => pane.querySelector('.pqe-search__clear').click(),
    item: ({ ref, name, map }) => h('button.pqi__item.pqm-item', { type: 'button', tabindex: '-1', dataset: { ref }, 'on:click': () => { ctx.sfx.play('pop'); onPick(map); modal.close('hecho'); } },
      h('span.pqm-item__art', MapThumb({ map: mapRef(map) }, { size: 'md' })), h('span.pqi__item-name', name)),
  });
  const modal = openModal({ title: 'Elige un mapa', size: 'xl', align: 'left', class: 'pqi-modal pqm-modal', content: h('div.pqi', pane), onClose: () => pane.destroy() });
  pane.focusFirst();
  return modal;
}
