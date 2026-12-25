// TriviGalaxia · «El Gran Viaje» · AJUSTES de la partida: los mismos al crear la sala y en la espera (docs/TABLERO-ONLINE.md §10.2).
//
//   Settings({ ctx, maps, options, config, people, onChange }) → { el, value, set(config, people), destroy() }      people: cuántos sois (para lo que dura)
//     maps: loadMaps() · options: GET /api/board/options · onChange(parche, configuración entera)   ya validada con mergeConfig()
//   proposal(options)            una configuración lista para jugar: los planetas, sacados al azar
//   Summary()                    lo elegido y lo que dura, a la vista de todos → { el, set({ config, packs, players, clockAuto }, isHost) }
import { h, mount } from '/js/core/dom.js';
import { Button, Segmented, Switch } from '/js/ui/index.js';
import { icon, planetEl } from '/js/art/index.js';
import { mapChoiceEl } from '/js/art/tablero/eleccion.js';
import { MAPS } from '/shared/tablero/mapas/datos.js';
import { BOARD_CONFIG, defaultConfig, extrasOf, mergeConfig, minutesOf } from '/shared/tablero/online.js';

const EXTRAS = { todo: ['Con todo', 'Con la sorpresa de cada mapa, minijuegos y objetos.'], tablero: ['Solo el tablero', 'Dado, preguntas y emblemas, sin nada más.'] };
const mixed = ({ surprise }) => (surprise ? 'Con la sorpresa de cada mapa, sin minijuegos ni objetos.' : 'Con minijuegos y objetos, sin la sorpresa del mapa.');

/** Tantos planetas como hagan falta: se quedan los que ya había y el resto sale al azar. */
export function fillPacks(all, keep, n) {
  const ids = keep.filter((id) => all.some((p) => p.id === id)).slice(0, n), rest = all.filter((p) => !ids.includes(p.id));
  while (ids.length < n && rest.length) ids.push(rest.splice(Math.floor(Math.random() * rest.length), 1)[0].id);
  return ids;
}
/** Emblemas que se pueden jugar con los planetas que hay encendidos. */
const sizes = (options) => BOARD_CONFIG.emblems.filter((n) => n <= options.packs.length);
export function proposal(options) {
  const base = defaultConfig(options.difficulty), can = sizes(options);
  const emblems = can.includes(options.emblems) ? options.emblems : (can.at(-1) ?? base.emblems);
  return { ...base, emblems, packs: fillPacks(options.packs, [], emblems) };
}

/** «unos 35 min»: medido por el ordenador, así que se dice por encima. */
const lasts = (cfg, emblems, people) => `${minutesOf(cfg, emblems, people)} min`;
/** Por qué no se pueden elegir tantos emblemas (null: se puede). */
export function whyNot(options) {
  const n = BOARD_CONFIG.emblems.find((x) => x > options.packs.length);
  return n ? `Para ${n} emblemas hacen falta ${n} planetas. Ahora tienes ${options.packs.length}.` : null;
}

export function Settings({ ctx, maps, options, config, people = 4, onChange }) {
  let cfg = config, changing = null;          // changing: el planeta que se está cambiando
  const packOf = (id) => options.packs.find((p) => p.id === id);
  function change(patch) {
    const { config: next } = mergeConfig(cfg, patch);
    cfg = next; paint();
    onChange?.(patch, cfg);
  }

  const mapEl = mapChoiceEl({ maps, modo: cfg.map.modo, mapa: cfg.map.mapa, onChange: ({ modo, mapa }) => { if (modo !== 'fijo' || mapa) change({ map: { modo, mapa: modo === 'fijo' ? mapa : null } }); } });
  const emblems = Segmented({ options: BOARD_CONFIG.emblems.map((n) => ({ value: n, label: String(n), sub: lasts(cfg, n, people), disabled: !sizes(options).includes(n) })), value: cfg.emblems, label: 'Cuántos emblemas', fill: true, onChange: (n) => { changing = null; change({ emblems: n, packs: fillPacks(options.packs, cfg.packs, n) }); } });
  const extras = Segmented({ options: Object.entries(EXTRAS).map(([value, [label]]) => ({ value, label })), value: extrasOf(cfg), label: 'Qué hay en la partida', fill: true, onChange: (v) => change({ surprise: v === 'todo', minis: v === 'todo' }) });
  const extrasText = h('p.via-nota'), time = h('p.via-nota');
  const clock = Segmented({ options: BOARD_CONFIG.clocks.map((n) => ({ value: n, label: n ? `${n} min` : 'Sin reloj' })), value: cfg.clock, label: 'Reloj de la partida', fill: true, onChange: (n) => change({ clock: n }) });
  const surprise = Switch({ checked: cfg.surprise, label: 'La sorpresa del mapa', sub: 'Un tren, un cielo que gira o una ballena', onChange: (on) => change({ surprise: on }) });
  const minis = Switch({ checked: cfg.minis, label: 'Minijuegos y objetos', sub: 'Juegos rápidos para todos entre ronda y ronda', onChange: (on) => change({ minis: on }) });
  const quick = Switch({ checked: cfg.quick, label: 'Partida rápida: pararse en las estaciones', sub: 'Sin clavar el número: puedes parar al pasar', onChange: (on) => change({ quick: on }) });

  const chosen = h('ul.via-planetas', { aria: { label: 'Planetas de la partida' } }), others = h('div.via-otros', { hidden: true });
  function toggle(id) { changing = changing === id ? null : id; ctx.sfx.play('select'); paintPacks(); (changing ? others.querySelector('button') : chosen.querySelector(`[data-pack="${id}"]`))?.focus(); }
  function swap(from, to) {
    changing = null; ctx.sfx.play('pop');
    change({ packs: cfg.packs.map((id) => (id === from ? to : id)) });
    chosen.querySelector(`[data-pack="${to}"]`)?.focus();
  }
  function paintPacks() {
    mount(chosen, cfg.packs.map((id) => packOf(id)).filter(Boolean).map((p) => h('li', h('button.via-planeta', { type: 'button', class: { 'es-abierto': changing === p.id }, dataset: { pack: p.id }, aria: { label: `${p.name}. Cambiar este planeta`, expanded: String(changing === p.id) }, 'on:click': () => toggle(p.id) },
      planetEl(p, { size: null, face: false, animated: false }), h('b', p.name), h('small', p.subject), h('span.via-planeta__cambiar', icon('recargar', { size: 14 }), 'Cambiar')))));
    const rest = options.packs.filter((p) => !cfg.packs.includes(p.id)), now = changing && packOf(changing);
    others.hidden = !now;
    if (!now) { mount(others); return; }
    mount(others, h('p', rest.length ? `¿Qué planeta pones en lugar de ${now.name}?` : 'No hay más planetas encendidos.'),
      h('div.via-otros__lista', rest.map((p) => h('button.via-otro', { type: 'button', dataset: { cambio: p.id }, 'on:click': () => swap(now.id, p.id) }, planetEl(p, { size: 40, face: false }), h('span', p.name)))));
  }
  const random = Button({ label: 'Al azar', icon: 'ruleta', size: 'sm', variant: 'info', dataset: { act: 'al-azar' }, onClick: () => { changing = null; change({ packs: fillPacks(options.packs, [], cfg.emblems) }); } });

  function paint() {
    if (mapEl.value.modo !== cfg.map.modo || (cfg.map.modo === 'fijo' && mapEl.value.mapa !== cfg.map.mapa)) mapEl.set(cfg.map);
    if (emblems.value !== cfg.emblems) emblems.setValue(cfg.emblems);
    if (clock.value !== cfg.clock) clock.setValue(cfg.clock);
    const x = extrasOf(cfg);
    if (extras.value !== x) extras.setValue(x);
    // lo que dura depende de lo que hay en la partida (REGLAS §1 ter): se vuelve a escribir en cada botón
    emblems.querySelectorAll('.segmented__opt').forEach((b, i) => { const n = BOARD_CONFIG.emblems[i], text = lasts(cfg, n, people); b.querySelector('.segmented__sub').textContent = text; b.setAttribute('aria-label', `${n} emblemas, unos ${text}`); });
    time.textContent = `Tantos emblemas, tantos planetas. El tiempo es más o menos, con ${people} jugando.`;
    extrasText.textContent = `${x ? EXTRAS[x][1] : mixed(cfg)}${x === 'tablero' && !cfg.quick ? ' ¿Hay poco tiempo? Prueba la partida rápida, en «Más opciones».' : ''}`;
    if (surprise.checked !== cfg.surprise) surprise.setChecked(cfg.surprise);
    if (minis.checked !== cfg.minis) minis.setChecked(cfg.minis);
    if (quick.checked !== cfg.quick) quick.setChecked(cfg.quick);
    paintPacks();
  }
  const no = whyNot(options);
  const block = (title, kids, cls = '') => h(`section.via-ajuste${cls}`, h('h2', title), kids);
  const el = h('div.via-ajustes', h('div.via-ajuste.via-ajuste--mapa', mapEl),
    block('¿Cuántos emblemas?', [emblems, no ? h('p.via-nota.via-porque', icon('candado', { size: 18 }), h('span', no)) : null, time]),
    h('section.via-ajuste.via-ajuste--planetas', h('div.via-ajuste__cabeza', h('h2', 'Planetas del viaje'), random), chosen, others),
    block('¿Qué hay en la partida?', [extras, extrasText]),
    h('details.via-ajuste.via-mas', h('summary', 'Más opciones'), h('div.via-mas__in', h('h3', 'Reloj de la partida'), clock, h('p.via-nota', 'Cuando se acaba, se termina la ronda y gana quien más emblemas tenga.'), quick, surprise, minis)));
  paint();
  return {
    el,
    get value() { return cfg; },
    set(next, many = people) { if (many === people && JSON.stringify(next) === JSON.stringify(cfg)) return; people = many; if (!next.packs.includes(changing)) changing = null; cfg = next; paint(); },
  };
}

const chip = (iconName, text) => h('li', icon(iconName, { size: 20 }), h('span', text));
/** Lo elegido, sin poder tocarlo. */
export function Summary() {
  const planets = h('ul.via-lista-planetas', { aria: { label: 'Planetas elegidos' } }), chips = h('ul.via-datos'), note = h('p.via-nota', { hidden: true }), el = h('div.via-resumen', planets, chips, note);
  let key = '';
  return {
    el,
    set({ config: cfg, packs, players, clockAuto }, isHost) {
      const people = Math.max(2, players.length), k = JSON.stringify([cfg, packs.map((p) => p.id), people, clockAuto, isHost]);
      if (k === key) return;
      key = k;
      mount(planets, packs.map((p) => h('li', planetEl(p, { size: null, face: false, animated: false }), h('b', p.name))));
      const { modo, mapa } = cfg.map, x = extrasOf(cfg);
      mount(chips,
        chip('aventura', modo === 'sorteo' ? 'Mapa: por sorteo' : modo === 'voto' ? 'Mapa: lo votáis' : MAPS.find((m) => m.id === mapa)?.name ?? ''),
        chip('medalla', `${cfg.emblems} emblemas para ganar`),
        chip('estrella', x ? EXTRAS[x][0] : mixed(cfg).replace(/\.$/, '')),
        cfg.quick ? chip('rayo', 'Partida rápida: puedes parar al pasar') : null,
        chip('reloj', `Dura unos ${lasts(cfg, cfg.emblems, people)}${cfg.clock ? `, con reloj de ${cfg.clock}` : ''}`));
      note.hidden = !clockAuto;
      note.textContent = clockAuto ? `Sois ${players.length}: hay un reloj de ${cfg.clock} min para que no se haga largo.${isHost ? ' Lo puedes quitar en «Cambiar».' : ''}` : '';
    },
  };
}
