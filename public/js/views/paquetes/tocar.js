// TriviGalaxia — la respuesta de «Tocar el mapa» en el formulario del editor (paquetes/formulario.js): se elige un mapa y se tocan en él las zonas que valen.
//
//   const box = TapBox(ctx, { draft: () => borrador, onChange(), onNext(), onKnown() });      // métodos, como los de paquetes/escribir.js
//
// `fixed: [{ key, n, name }]` (editar una pregunta del juego): todas las zonas del mapa, que ya se saben. El mapa y su marca no se cambian: solo lo que vale.
// `onKnown`: ha llegado la lista de mapas y del borrador ya se sabe todo (nombres, dónde está cada zona); no es un cambio de quien escribe.

import { h, uid } from '/js/core/dom.js';
import { Button, Switch } from '/js/ui/index.js';
import { glyph } from '/js/ui/glyphs.js';
import { MapBoard, MapThumb } from '/js/ui/map.js';
import { LOOKS } from '/shared/formats.js';
import { fold } from './biblioteca.js';
import { loadMaps, mapRef, openMapPicker } from './mapas.js';
import { Note } from './tarjetas.js';

/** Los que se enseñan sin abrir la galería: uno de cada clase, los que más se usan. */
const FIRST = ['espana-comunidades', 'espana-provincias', 'espana-rios', 'europa', 'mundo-continentes', 'cole'];
const capital = (text) => text[0].toUpperCase() + text.slice(1);

export function TapBox(ctx, o) {
  const d = o.draft;
  let known = null, info = o.fixed ? { zones: o.fixed, points: [] } : null, board = null, shown = '', asking = false;       // info: la ficha del mapa elegido; shown: qué mapa y chincheta tiene puestos el tablero

  /* ---------- sin mapa: elegir uno ---------- */
  const quick = h('div.pqm-quick', { role: 'group', aria: { label: 'Mapas más usados' } });
  const allBtn = Button({ label: 'Ver todos los mapas', icon: 'mapa', variant: 'info', class: 'pqm-all', attrs: { 'data-pqe': 'mapa' }, onClick: () => openMapPicker(ctx, { value: d().map, onPick: choose }).closed.then(refocus) });
  const chooser = h('div.pqm-choose', quick, allBtn);

  /* ---------- con mapa: tocar ---------- */
  const name = h('b.pqm-head__name');
  const changeBtn = Button({ label: 'Cambiar', icon: 'mapa', variant: 'ghost', size: 'sm', ariaLabel: 'Cambiar de mapa', onClick: () => openMapPicker(ctx, { value: d().map, onPick: choose }).closed.then(refocus) });
  const ask = h('p.pqm-ask'), host = h('div.pqm-board'), chips = h('ul.pqm-chips', { aria: { label: 'Lo que vale' } });

  const search = h('input.pqe-search__input', { type: 'search', placeholder: 'Buscar por su nombre', autocomplete: 'off', aria: { label: 'Buscar en el mapa por su nombre' } });
  const list = h('div.pqm-list__grid', { role: 'group', aria: { label: 'Todo lo que se puede tocar' } });
  const nothing = h('p.pqm-list__none', { role: 'status' }, 'En este mapa no hay nada con ese nombre.');
  const listBox = h('details.pqm-list', h('summary', glyph('down'), h('span', 'Elegir por su nombre')), h('div.pqe-search', search), list, nothing);
  listBox.addEventListener('toggle', () => { if (listBox.open) paintList(); });
  search.addEventListener('input', () => paintList());
  search.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); list.querySelector('button')?.click(); } else if (e.key === 'Escape' && search.value) { e.stopPropagation(); search.value = ''; paintList(); } });

  /* ---------- «Estás aquí» ---------- */
  const pinId = uid('pqm'), lookId = uid('pqm');
  const pinSel = h('select.pqm-select', { id: pinId, 'on:change': () => { put('pin', pinSel.value); } });
  const lookSel = h('select.pqm-select', { id: lookId, 'on:change': () => { put('look', lookSel.value); } }, h('option', { value: '' }, 'A ningún lado'), Object.entries(LOOKS).map(([key, text]) => h('option', { value: key }, `Hacia ${text}`)));
  const pinSwitch = Switch({ label: 'Poner una marca de «Estás aquí»', class: 'pqe-form__switch', onChange: (on) => { put('pin', on ? firstPlace() : ''); if (on) pinSel.focus(); } });
  const pinRow = h('div.pqm-pin', h('label', { for: pinId }, h('span', '¿Dónde?'), pinSel), h('label', { for: lookId }, h('span', '¿Hacia dónde mira?'), lookSel));
  const places = () => (info ? [...info.points, ...info.zones.filter((zone) => !info.points.some((point) => point.key === zone.key))] : []);
  const firstPlace = () => places().find((place) => !d().za.some((zone) => zone.key === place.key))?.key ?? '';
  function put(field, value) {
    d()[field] = value;
    if (field === 'pin') { const at = places().find((place) => place.key === value); d().pinAt = at ? { x: at.x, y: at.y } : null; if (!at) d().look = ''; }
    paintBoard(); paintPin(); changed();
  }
  function paintPin() {
    pinSwitch.hidden = !info || !!o.fixed; pinSwitch.setChecked(!!d().pin); pinRow.hidden = pinSwitch.hidden || !d().pin;
    if (pinRow.hidden) return;
    pinSel.replaceChildren(...places().map((place) => h('option', { value: place.key, selected: place.key === d().pin }, capital(place.name))));
    pinSel.value = d().pin; lookSel.value = d().look;
  }

  /* ---------- las zonas que valen ---------- */
  /** Las que valen, por su número en el dibujo y en el orden en que se marcaron. */
  function setZones(numbers) {
    const before = new Map(d().za.map((zone) => [zone.n, zone]));
    d().za = numbers.map((n) => before.get(n) ?? zoneInfo(n)).filter(Boolean);
    paintZones(); changed();
  }
  const zoneInfo = (n) => { const zone = info?.zones.find((one) => one.n === n); return zone && { key: zone.key, n, name: zone.name, x: zone.x, y: zone.y }; };
  const toggle = (n, { show = false } = {}) => {
    const now = d().za.map((zone) => zone.n), on = !now.includes(n), next = on ? [...now, n] : now.filter((one) => one !== n);
    ctx.sfx.play(on ? 'pop' : 'key'); board.setValue(next); if (on && show) board.lookAt(n);
    setZones(next);
  };
  function paintZones() {
    const { za } = d();
    ask.textContent = !za.length ? 'Toca en el mapa lo que haya que tocar.' : za.length === 1 ? 'Esta es la buena. Si vale más de una, tócalas todas.' : 'Con que toquen una de estas, aciertan.';
    chips.replaceChildren(...za.map((zone, i) => h('li', h('button.pqm-chip', { type: 'button', title: 'Quitar', aria: { label: `Quitar ${zone.name}` }, 'on:click': () => { toggle(zone.n); (chips.querySelectorAll('button')[Math.min(i, d().za.length - 1)] ?? board.frame).focus(); } }, glyph('check'), h('span', capital(zone.name)), glyph('close')))));
    chips.hidden = !za.length;
    if (listBox.open) paintList();
    note.say(info && za.length === info.zones.length ? 'Valen todas: así no hay nada que pensar. Quita alguna.' : za.some((zone) => zone.key === d().pin) ? 'La marca de «Estás aquí» está encima de la respuesta.' : '');
  }
  function paintList() {
    const text = fold(search.value.trim()), on = new Set(d().za.map((zone) => zone.n)), had = document.activeElement?.dataset?.n;
    const found = (info?.zones ?? []).filter((zone) => !text || fold(zone.name).includes(text)).sort((a, b) => plain(a.name).localeCompare(plain(b.name), 'es', { numeric: true }));
    list.replaceChildren(...found.map((zone) => h('button.pqm-zone', { type: 'button', dataset: { n: zone.n }, aria: { pressed: String(on.has(zone.n)) }, 'on:click': () => toggle(zone.n, { show: true }) }, glyph('check'), h('span', capital(zone.name)))));
    nothing.hidden = found.length > 0;
    if (had && list.contains(document.activeElement) === false) list.querySelector(`[data-n="${had}"]`)?.focus({ preventScroll: true });
  }
  const plain = (text) => text.replace(/^(el|la|los|las) /, '');

  /* ---------- el mapa ---------- */
  function paintBoard() {
    const { map, view, pinAt, look, za } = d(), key = `${map}|${view?.src}|${pinAt?.x},${pinAt?.y}|${look}|${!!info}`, zones = za.map((zone) => zone.n);
    if (!view) return;
    if (!board) { board = MapBoard({ many: true, keys: false, autofocus: false, hint: false, animateIn: false, label: 'Marca en el mapa lo que haya que tocar', onChange: setZones }); host.replaceChildren(board); }
    if (key !== shown) { shown = key; board.setQuestion({ t: 'tap', names: Object.fromEntries((info?.zones ?? za).map((zone) => [zone.n, zone.name])), map: mapRef(view, pinAt, look) }, { value: zones }); }
    else board.setValue(zones);
  }
  function choose(map) {
    if (map.id !== d().map) Object.assign(d(), { map: map.id, za: [], pin: '', pinAt: null, look: '' });
    info = map; search.value = ''; listBox.open = false; learn(); box.paint(); changed();
    setTimeout(() => { if (box.isConnected) box.scrollIntoView({ block: 'start' }); }, 60);      // el mapa, entero a la vista (la ventana de la galería ya se ha ido)
  }
  const refocus = () => { if (document.activeElement === document.body || !document.activeElement?.isConnected) (board && !work.hidden ? board.frame : allBtn).focus({ preventScroll: true }); };
  /** Completa el borrador con lo que dice la ficha: de una pregunta guardada solo llega lo que hace falta para jugarla. */
  function learn() {
    Object.assign(d(), { mapName: info.name, mapWhat: info.what, mapFamily: info.family, view: { src: info.src, w: info.w, h: info.h, compass: info.compass } });
    for (const zone of d().za) Object.assign(zone, info.zones.find((one) => one.key === zone.key));
  }

  async function ensure() {
    if (known || asking) return;
    asking = true;
    if (!quick.childElementCount || quick.querySelector('.pqm-problem')) quick.replaceChildren(...FIRST.map(() => h('span.pqm-pick.is-loading', { aria: { hidden: 'true' } })));
    try { known = await loadMaps(); } catch {
      asking = false;
      quick.replaceChildren(h('div.pqm-problem', { role: 'alert' }, h('p', 'No hemos podido cargar los mapas.'), Button({ label: 'Reintentar', icon: 'recargar', variant: 'secondary', size: 'sm', onClick: ensure })));
      return;
    }
    asking = false;
    quick.replaceChildren(...FIRST.map((id) => known.byId.get(id) ?? null).concat(known.maps.filter((map) => !FIRST.includes(map.id))).filter(Boolean).slice(0, FIRST.length)
      .map((map) => h('button.pqm-pick', { type: 'button', 'on:click': () => { ctx.sfx.play('pop'); choose(map); refocus(); } }, MapThumb({ map: mapRef(map) }, { size: 'md' }), h('span', map.name))));
    if (d().t === 'tap') { box.paint(); o.onKnown?.(); }
  }

  const err = h('p.pqe-form__err', { role: 'alert', hidden: true }), note = Note();
  const changed = () => { err.hidden = true; box.classList.remove('is-error'); o.onChange(); };
  const legend = h('legend.pqe-form__legend');
  const work = h('div.pqm-work', o.fixed ? null : h('div.pqm-head', name, changeBtn), ask, host, chips, listBox, pinSwitch, pinRow);
  const box = h('fieldset.pqe-form__opts.pqm', legend, chooser, work, note, err);

  box.paint = () => {
    const { map } = d();
    if (!o.fixed) {
      ensure();
      info = known?.byId.get(map) ?? null;
      if (info) learn();
    }
    chooser.hidden = !!map; work.hidden = !map;
    legend.textContent = map ? 'Hay que tocar…' : '¿En qué mapa?';
    if (!map) { note.say(''); return; }
    name.textContent = d().mapName || 'Mapa'; listBox.hidden = !info;
    paintBoard(); paintZones(); paintPin();
  };
  box.clear = () => { err.hidden = true; box.classList.remove('is-error'); };
  box.place = (field, i, message) => {
    if (!['map', 'a', 'pin', 'look'].includes(field)) return null;
    (d().map ? ask : legend).after(err);                 // encima del mapa: debajo, en el móvil no se vería
    err.textContent = message; err.hidden = false; box.classList.add('is-error');
    return !d().map ? quick.querySelector('button') ?? allBtn : field === 'map' ? changeBtn : field === 'pin' && !pinRow.hidden ? pinSel : field === 'look' && !pinRow.hidden ? lookSel : board.frame;
  };
  box.focusFirst = () => (d().map ? board?.frame : quick.querySelector('button') ?? allBtn)?.focus();
  return box;
}
