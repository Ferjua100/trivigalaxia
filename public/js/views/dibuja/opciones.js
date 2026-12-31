// Clásicos · DIBUJA Y ADIVINA · LAS OPCIONES, para «Crear partida» y para «Cambiar» en la espera (docs/DIBUJA.md).
//
//   Options({ config, subjects, lists, own, voice, onChange(patch) }) → { el, value, set(config) }
//     Lo que se puede elegir, y cómo se llama, lo dice shared/clasicos/dibuja/opciones.js. onChange recibe solo lo que ha cambiado. set(): lo que dice el servidor, sin avisar
//     subjects  [{ id, name, words }]  las materias de la versión de clase: las manda el servidor (content/ no se sirve). words: cuántas palabras tiene en cada curso; con pocas, no sale
//     lists     [{ id, name }]  las listas del profe de esa clase; sin ellas, no sale
//     own       el curso de su clase: es el que sale marcado mientras no se elija otro
//     voice     false: sin «En voz alta»
//   peopleText(config)          «De 4 a 12»
import { h, mount } from '/js/core/dom.js';
import { Segmented, Switch, iconNode } from '/js/ui/index.js';
import { sfx } from '/js/audio/sfx.js';
import { borronEl, equipoEl } from '/js/art/clasicos/dibuja.js';
import { ENGLISH, HELPS, LENGTHS, MODES, PACES, TOGETHER, TOPICS_MAX, WORDS, mergeConfig, minutesOf, seatsOf } from '/shared/clasicos/dibuja/opciones.js';
import { DECK } from '/shared/clasicos/dibuja/mazos.js';

const VERSIONS = [
  { id: 'fun', text: 'Bichos, comida, sitios… y alguna locura', art: ['vivos', 'cuento', 'rico'] },
  { id: 'class', text: 'De lo que dais en clase. Elige de qué', art: ['naturales', 'musica', 'geografia'] },
];
/** Quiénes juegan a cada manera, con las fichas del juego. */
const CAST = { teams: ['ceras', 'rotus'], all: ['ceras', 'rotus', 'tizas'], duo: ['pinceles', 'ceras'] };
/** Cómo se contesta. «En voz alta» no sirve para jugar todos contra todos: no se sabría quién lo ha dicho antes. */
export const ANSWERS = [{ value: 'write', label: 'Escribiendo', sub: 'El juego dice si es' }, { value: 'voice', label: 'En voz alta', sub: 'Solo si estáis juntos' }];
export const peopleText = (config) => { const { min, max } = seatsOf(config); return min === max ? `${min} personas` : `De ${min} a ${max} personas`; };
const short = { some: 'A veces', always: 'Siempre', auto: '1.º y 2.º', on: 'Todos', off: 'Nadie', normal: '1 minuto', calm: '1 y medio' };
const segmented = (table, value, label, onChange, names = short) => Segmented({ options: Object.keys(table).map((id) => ({ value: id, label: names[id] ?? table[id] })), value, label, fill: true, onChange });
const row = (title, node, note = null) => h('div.dib-fila', h('h3', title), node, note ? h('p.cla-fino', note) : null);

export function Options({ config: first, subjects = [], lists = [], own = null, voice = true, onChange } = {}) {
  let config = { answer: 'write', ...first };
  /** ¿Da esa materia para jugar en ese curso? Sin saber el curso, si da en alguno. */
  const enough = (id, grade = config.grade ?? own) => { const { words } = subjects.find((s) => s.id === id) ?? {}; return !words || (grade ? words[grade - 1] >= DECK.least : words.some((n) => n >= DECK.least)); };
  function change(patch) {
    const next = mergeConfig(config, patch), after = { ...next.config, answer: patch.answer ?? config.answer };
    if (next.problem) return;
    if (after.mode === 'all') after.answer = 'write';
    if (patch.grade !== undefined) after.topics = after.topics.filter((id) => enough(id, after.grade ?? own));
    const diff = Object.fromEntries(Object.entries(after).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(config[k])));
    if (!Object.keys(diff).length) return;
    config = after; paint(); onChange?.(diff);
  }
  const press = (patch) => { sfx.play('select'); change(patch); };
  /** Un grupo del que se elige uno, con las flechas del teclado. */
  function radios(cls, label, list, make) {
    const buttons = list.map(make), box = h(`div.${cls}`, { role: 'radiogroup', aria: { label }, 'on:keydown': (e) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], i = buttons.indexOf(document.activeElement);
      if (!step || i < 0) return;
      e.preventDefault(); const to = buttons[(i + step + buttons.length) % buttons.length]; to.focus(); to.click();
    } }, buttons);
    return { box, pick: (on) => buttons.forEach((b, i) => { const yes = on(list[i]); b.classList.toggle('es-on', yes); b.setAttribute('aria-checked', String(yes)); b.tabIndex = yes ? 0 : -1; }) };
  }

  /* ---------- las palabras ---------- */
  const words = radios('cla-versiones', '¿Con qué palabras?', VERSIONS, (v) => h('button.cla-version.dib-version', { type: 'button', role: 'radio', dataset: { words: v.id }, 'on:click': () => press({ words: v.id }) },
    h('span.cla-version__d', { aria: { hidden: 'true' } }, v.art.map((id, i) => borronEl(id, { seed: i }))), h('span.cla-version__t', h('b', WORDS[v.id]), h('small', v.text)), h('i', { aria: { hidden: 'true' } }, iconNode('check'))));

  /* ---------- de qué, en la de clase ---------- */
  const topic = (id, name, on, act) => [id, h('button.dib-tema', { type: 'button', dataset: { tema: id }, 'on:click': act }, borronEl(typeof on === 'number' ? 'lista' : id), h('b', name)), on];
  const toggle = (id) => () => press({ topics: config.topics.includes(id) ? config.topics.filter((x) => x !== id) : [...config.topics, id], list: null });
  const topics = [...subjects.map((s) => topic(s.id, s.name, null, toggle(s.id))), ...lists.map((l) => topic(`lista-${l.id}`, l.name, l.id, () => press({ list: config.list === l.id ? null : l.id, topics: [] })))];
  const topicsNote = h('p.cla-fino', { role: 'status' }), grade = Segmented({ options: [1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: `${n}.º` })), value: config.grade ?? own, label: '¿De qué curso?', fill: true, onChange: (n) => change({ grade: n === own ? null : n }) });
  const topicsBox = h('section.cla-panel.dib-temas', h('h2', '¿De qué?'), h('div.dib-temas__l', { role: 'group', aria: { label: '¿De qué?' } }, topics.map(([, b]) => b)), topicsNote, row('¿De qué curso?', grade));

  /* ---------- la partida ---------- */
  const modes = radios('dib-modos', '¿Cómo jugáis?', Object.keys(MODES), (id) => h('button.cla-op.dib-modo', { type: 'button', role: 'radio', dataset: { mode: id }, 'on:click': () => press({ mode: id }) },
    h('span.dib-modo__d', { aria: { hidden: 'true' } }, CAST[id].map((t) => equipoEl(t, { solo: true }))), h('b', MODES[id].name), h('small', MODES[id].min === MODES[id].max ? `${MODES[id].min} personas` : `De ${MODES[id].min} a ${MODES[id].max}`)));
  const modeNote = h('p.cla-fino', { role: 'status' }), lengthBox = h('div');
  const answer = Segmented({ options: ANSWERS, value: config.answer, label: '¿Cómo se contesta?', fill: true, onChange: (id) => change({ answer: id }) }), answerBox = h('div.dib-fila', h('h3', '¿Cómo se contesta?'), answer);
  const together = segmented(TOGETHER, config.together, '¡Todos a la vez!', (id) => change({ together: id })), togetherBox = row('¡Todos a la vez!', together);
  const help = segmented(HELPS, config.help, 'Fichas de letras y pistas', (id) => change({ help: id })), pace = segmented(PACES, config.pace, 'Tiempo para dibujar', (id) => change({ pace: id }));
  const english = segmented(ENGLISH, config.english, 'Idioma', (id) => change({ english: id }), { off: 'Español', both: 'Los dos', only: 'Inglés' }), watch = Switch({ checked: config.watch, label: 'Se puede mirar', sub: 'Quien sea de tu clase puede ver la partida', onChange: (on) => change({ watch: on }) });
  const more = h('details.cla-casa', h('summary', h('span', h('b', 'Más opciones'), h('small', 'Ayudas, tiempo e idioma')), iconNode('down')), h('div.cla-casa__in', togetherBox, row('Fichas y pistas, para', help), row('Cada dibujo', pace), row('Las palabras, en', english), watch));
  const modeBox = h('section.cla-panel.dib-como', h('h2', '¿Cómo jugáis?'), modes.box, modeNote), gameBox = h('section.cla-panel.dib-partida', voice ? answerBox : null, h('div.dib-fila', h('h3', '¿Cuánto dura?'), lengthBox), more);
  const el = h('div.cla-opciones.dib-opciones', words.box, topicsBox, h('div.dib-opciones__d', modeBox, gameBox));

  let length = null, lengthKey = '';
  function paint() {
    const { mode, words: kind } = config, school = kind === 'class', people = Math.max(MODES[mode].min, mode === 'teams' ? 6 : 4);
    el.classList.toggle('es-clase', school); topicsBox.hidden = !school;
    words.pick((v) => v.id === kind); modes.pick((id) => id === mode); modeNote.textContent = MODES[mode].text.replace(/[^.?!]$/, '$&.');
    for (const [id, b, list] of topics) { b.hidden = typeof list !== 'number' && !enough(id); const on = typeof list === 'number' ? config.list === list : config.topics.includes(id); b.classList.toggle('es-on', on); b.setAttribute('aria-pressed', String(on)); }
    topicsNote.textContent = config.list ? '' : config.topics.length ? (config.topics.length >= TOPICS_MAX ? `Ya hay ${TOPICS_MAX}: no caben más.` : '') : 'Si no eliges, un poco de todo.'; topicsNote.hidden = !topicsNote.textContent;
    answerBox.hidden = mode === 'all'; togetherBox.hidden = mode !== 'teams';
    const key = `${mode}·${kind}`;
    if (key !== lengthKey) { lengthKey = key; length = Segmented({ options: Object.keys(LENGTHS).map((id) => ({ value: id, label: LENGTHS[id].name, sub: `${minutesOf({ ...config, length: id }, people)} min` })), value: config.length, label: '¿Cuánto dura?', fill: true, onChange: (id) => change({ length: id }) }); mount(lengthBox, length); }
    lengthBox.parentElement.hidden = mode === 'duo';
    for (const [seg, v] of [[length, config.length], [answer, config.answer], [together, config.together], [help, config.help], [pace, config.pace], [english, config.english], [grade, config.grade ?? own]]) seg.setValue?.(v);
    watch.setChecked?.(config.watch);
  }
  paint();
  return { el, get value() { return config; }, set(next) { config = { ...config, ...next }; paint(); } };
}
