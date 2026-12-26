// Clásicos · LAS OPCIONES de la sala, para «Crear partida» y para «Cambiar» en la espera (contrato: docs/CLASICOS.md §3.8 y §10.3).
//
//   Options({ config, people, onChange(patch) }) → { el, value, set(config, people) }
//     Lo que se puede elegir lo dice shared/clasicos/opciones.js. onChange recibe solo lo que ha cambiado. set(): lo que dice el servidor, sin avisar
//   peopleText(config)    «De 2 a 8. Lo mejor, de 3 a 5.»
import { h, listText, mount } from '/js/core/dom.js';
import { Segmented, Switch, iconNode } from '/js/ui/index.js';
import { sfx } from '/js/audio/sfx.js';
import { fanEl } from '/js/art/clasicos/portada.js';
import { CARD_KINDS, CARD_TABLES, HAND_OPTIONS, HOUSE_RULES, MATCH_OPTIONS, PACES, mergeConfig, minutesOf, usesTables } from '/shared/clasicos/opciones.js';

export const peopleText = (config) => (config.calc ? 'De 2 a 6. Lo mejor, de 2 a 4.' : 'De 2 a 8. Lo mejor, de 3 a 5.');
const USUAL = 4;
/** Lo que le sale a quien aún no ha dado algo de lo elegido (§4.3): lo demás de lo elegido o, si no hay nada, lo de antes. */
export function youngerNote(kinds) {
  const all = CARD_KINDS.filter((k) => kinds.includes(k.id)), rows = [];
  for (let level = 1; level <= 6; level++) {
    const now = all.filter((k) => k.from <= level);
    if (now.length === all.length) break;
    const known = (k) => (k.from <= level ? k.id : known(CARD_KINDS.find((x) => x.id === k.below)));
    const what = now.length ? `solo ${listText(now.map((k) => NAMES[k.id]))}` : listText([...new Set(all.map(known))].map((id) => NAMES[id])), last = rows.at(-1);
    if (last?.what === what) last.to = level; else rows.push({ from: level, to: level, what });
  }
  return rows.map(({ from, to, what }) => `A quien sea de ${from}.º${to === from ? '' : `${to === from + 1 ? ' o de' : ' a'} ${to}.º`} le saldrán ${what}.`).join(' ');
}
const NAMES = { suma: 'sumas', resta: 'restas', tablas: 'tablas', division: 'divisiones', dobles: 'dobles', retos: 'retos' };
const VERSIONS = [
  { calc: false, name: 'Normal', text: 'El juego de siempre', cards: [{ color: 'red', sign: '7' }, { color: 'blue', sign: '4' }, { color: 'yellow', sign: '+2' }] },
  { calc: true, name: 'Con cálculo', text: 'Cada número trae una operación. Si fallas, robas 2.', cards: [{ color: 'red', sign: '7', op: { text: '7 × 8', mark: 0 } }, { color: 'blue', sign: '4', op: { text: '20 − 4', mark: 5 } }, { color: 'green', sign: '9', op: { text: '9 + 8', mark: 0 } }] },
];

export function Options({ config: first, people = USUAL, onChange } = {}) {
  let config = first, now = people;
  function change(patch) {
    const next = mergeConfig(config, patch);
    if (next.problem) return;
    // solo lo que cambia: el servidor aplica el parche sobre lo suyo
    const diff = Object.fromEntries(Object.entries(next.config).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(config[k])));
    if (!Object.keys(diff).length) return;
    config = next.config; paint(); onChange?.(diff);
  }
  const press = (patch) => { sfx.play('select'); change(patch); };

  /* ---------- normal o con cálculo ---------- */
  const versions = VERSIONS.map((v) => h('button.cla-version', { type: 'button', role: 'radio', dataset: { version: v.calc ? 'calculo' : 'normal' }, 'on:click': () => press({ calc: v.calc }) }, h('span.cla-version__d', fanEl(v.cards, { turn: 13 })), h('span.cla-version__t', h('b', v.name), h('small', v.text)), h('i', { aria: { hidden: 'true' } }, iconNode('check'))));
  const versionBox = h('div.cla-versiones', { role: 'radiogroup', aria: { label: '¿Cómo jugáis?' }, 'on:keydown': (e) => {
    if (!/^Arrow/.test(e.key)) return;
    e.preventDefault(); const i = versions.indexOf(document.activeElement), to = versions[(i + 1) % 2]; to.focus(); to.click();
  } }, versions);

  /* ---------- las operaciones ---------- */
  const chip = (label, sub, act, onClick) => h('button.cla-op', { type: 'button', dataset: { op: act }, 'on:click': onClick }, h('b', label), h('small', sub));
  const mineOp = chip('Lo de mi curso', 'A cada cual, lo de su nivel', 'curso', () => press({ kinds: [], tables: [] }));
  const kinds = CARD_KINDS.map((k) => [k, chip(...(k.id === 'dobles' ? ['Mitades', 'y dobles'] : [k.name, k.example]), k.id, () => {
    const on = config.kinds.includes(k.id), list = on ? config.kinds.filter((x) => x !== k.id) : [...config.kinds, k.id];
    press({ kinds: list, ...(!list.some((x) => x === 'tablas' || x === 'division') && { tables: [] }) });
  })]);
  const tableBtns = CARD_TABLES.map((n) => [n, h('button', { type: 'button', aria: { label: `Tabla del ${n}` }, dataset: { tabla: n }, 'on:click': () => press({ tables: config.tables.includes(n) ? config.tables.filter((x) => x !== n) : [...config.tables, n] }) }, String(n))]);
  const tablesNote = h('small.cla-fino'), tablesBox = h('div.cla-tablas__f', h('h3', '¿Qué tablas? ', tablesNote), h('div.cla-tablas', { role: 'group', aria: { label: '¿Qué tablas?' } }, tableBtns.map(([, b]) => b)));
  const kindsNote = h('p.cla-fino', { role: 'status' });
  const calcBox = h('section.cla-panel.cla-calculo', h('h2', '¿Qué operaciones?'), h('div.cla-ops', { role: 'group', aria: { label: '¿Qué operaciones?' } }, mineOp, kinds.map(([, b]) => b)), kindsNote, tablesBox);

  /* ---------- la partida ---------- */
  const matchBox = h('div'), minutes = h('p.cla-fino');
  let match = null, matchKey = '';
  const hand = Segmented({ options: HAND_OPTIONS.map((n) => ({ value: n, label: String(n) })), value: config.hand, label: 'Cartas para cada persona', fill: true, onChange: (n) => change({ hand: n }) });
  const pace = Segmented({ options: PACES.map((p) => ({ value: p.id, label: p.name })), value: config.pace, label: 'Ritmo', fill: true, onChange: (id) => change({ pace: id }) });
  const watch = Switch({ checked: config.watch, label: 'Se puede mirar', sub: 'Quien tenga el código puede ver la partida', onChange: (on) => change({ watch: on }) });
  const rules = HOUSE_RULES.map((r) => [r, Switch({ checked: config[r.id], label: r.name, sub: r.help, onChange: (on) => change({ [r.id]: on }) })]);
  const houseNote = h('small'), house = h('details.cla-casa', { open: rules.some(([r]) => config[r.id]) }, h('summary', h('span', h('b', 'Como en mi casa'), houseNote), iconNode('down')), h('div.cla-casa__in', rules.map(([, s]) => s)));
  const gameBox = h('section.cla-panel.cla-partida', h('h2', 'La partida'), h('div', h('h3', 'Cuánto dura'), matchBox),
    h('div.cla-dos', h('div', h('h3', 'Cartas'), hand), h('div', h('h3', 'Ritmo'), pace)), minutes, watch, house);

  const el = h('div.cla-opciones', versionBox, calcBox, gameBox);
  const press2 = (btn, on) => { btn.classList.toggle('es-on', on); btn.setAttribute('aria-pressed', String(on)); };
  function paint() {
    const { calc } = config;
    el.classList.toggle('con-calculo', calc);
    VERSIONS.forEach((v, i) => { const on = v.calc === calc; versions[i].classList.toggle('es-on', on); versions[i].setAttribute('aria-checked', String(on)); versions[i].tabIndex = on ? 0 : -1; });
    calcBox.hidden = !calc;
    press2(mineOp, !config.kinds.length);
    for (const [k, b] of kinds) press2(b, config.kinds.includes(k.id));
    for (const [n, b] of tableBtns) press2(b, config.tables.includes(n));
    tablesBox.hidden = !usesTables(config);
    tablesNote.textContent = config.tables.length ? '' : 'Si no eliges, todas';
    // lo que pasa con quien aún no ha dado eso: se dice antes de empezar
    kindsNote.textContent = youngerNote(config.kinds);
    kindsNote.hidden = !kindsNote.textContent;
    const key = `${calc}·${config.hand}·${now}`;
    if (key !== matchKey) {
      const focused = matchBox.contains(document.activeElement);
      matchKey = key;
      match = Segmented({ options: MATCH_OPTIONS.filter((m) => !calc || m.calc).map((m) => { const [label, sub] = m.name.split(', '); return { value: m.id, label: m.id === 'three' ? 'Tres rondas' : label, sub: m.id === 'one' ? `unos ${minutesOf({ ...config, match: 'one' }, now)} min` : sub }; }), value: config.match, label: 'Cuánto dura', fill: true, onChange: (id) => change({ match: id }) });
      mount(matchBox, match);
      if (focused) match.querySelector('[aria-checked="true"]')?.focus({ preventScroll: true });
    } else if (match.value !== config.match) match.setValue(config.match);
    if (hand.value !== config.hand) hand.setValue(config.hand);
    if (pace.value !== config.pace) pace.setValue(config.pace);
    const total = minutesOf(config, now), short = minutesOf({ ...config, hand: 5 }, now);
    minutes.textContent = [config.hand === 7 ? `Con 5 cartas, unos ${short} min.` : `Con 5 cartas va más rápido: unos ${total} min.`, config.pace === 'calm' ? 'Con calma, más tiempo para todo.' : ''].filter(Boolean).join(' ');
    watch.setChecked(config.watch);
    for (const [r, s] of rules) s.setChecked(config[r.id]);
    const on = rules.filter(([r]) => config[r.id]).length;
    houseNote.textContent = on ? (on === 1 ? 'Una regla encendida' : `${on} reglas encendidas`) : 'Cuatro reglas, todas apagadas';
  }
  paint();
  return { el, get value() { return config; }, set(next, count = now) { if (JSON.stringify(next) === JSON.stringify(config) && count === now) return; config = next; now = count; paint(); } };
}
