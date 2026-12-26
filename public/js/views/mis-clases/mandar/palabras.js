// TriviGalaxia — CRUCIGRAMAS CON TUS PALABRAS (docs/DEBERES.md §4.4): se escriben filas «palabra · pista» o se pega una lista, y se ve montado.
// Lo usan la parada «Crucigrama» de mandar deberes (./crucigrama.js) y el crucigrama para la pizarra (../crucigrama-clase.js).
//
//   const e = WordsEditor(ctx, { value, minutes, onState, onEdit });
//   e.left · e.right        las dos mitades: escribir y «Así queda»
//   e.task()                la parada de la receta, tal como está (puede estar a medias)
//   e.blank · e.ready       ¿no hay nada escrito? · ¿está montado y se puede mandar?
//   e.keep()                lo guarda en «Tus crucigramas» → su número
//   MapPicker(ctx, { value, onPick })     los mapas de los crucigramas, para elegir el fondo
//
// Qué fila vale y por qué no lo dice shared/ownWords.js, aquí y en el servidor. El tablero lo monta el servidor (POST /assignments/words/preview): lo
// que se ve es lo que sale. Nada se corrige solo y nada se riñe: el aviso sale junto a su fila, y lo que aún se está escribiendo no se señala.

import { h, mount } from '/js/core/dom.js';
import { Button, IconButton, Segmented, TextField, confirmDialog, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { boardArt } from '/js/art/crucigramas/tablero.js';
import { applyMapPalette, mapSceneEl, mapStampEl } from '/js/art/crucigramas/mapas.js';
import { CROSSWORD_MAPS } from '/shared/crosswords.js';
import { OWN_WORDS, isBlank, readWords, rowProblems, shownWord, wordsProblem, wordsText } from '/shared/ownWords.js';
import { solvedBoard } from '../../pizarra-crucigrama/juntos.js';
import { Field, Sheet, TextButton, keepFocus } from './comun.js';

const { min: MIN, max: MAX, clueMax: CLUE } = OWN_WORDS, ASK_MS = 500, EDIT_MS = 700;
export const newSeed = () => 1 + Math.floor(Math.random() * 99_999);
/** De lo que aún se está escribiendo no se dice nada: esto solo se avisa al dejar la fila. */
const LATER = new Set(['no_word', 'no_clue', 'short']);

/** Los mapas, para elegir uno. @returns {{ el: HTMLElement, set(id): void }} */
export function MapPicker(ctx, { value, onPick }) {
  const buttons = CROSSWORD_MAPS.slice(0, 12).map((map) => {
    const art = h('i'), button = h('button', { type: 'button', aria: { pressed: String(map.id === value) }, dataset: { k: `mapa-${map.id}` }, 'on:click': () => { ctx.sfx.play('select'); set(map.id); onPick(map.id); } }, art, h('span', map.name));
    mapStampEl(map.id).then((node) => art.append(node)).catch(() => {});
    return [map.id, button];
  });
  const set = (id) => buttons.forEach(([own, button]) => button.setAttribute('aria-pressed', String(own === id)));
  return { el: h('div.mnd-sellos', { role: 'group', aria: { label: 'Mapas' } }, buttons.map(([, button]) => button)), set };
}

/** El tablero montado sobre su mapa, solo para mirarlo. */
export function BoardView(view, map) {
  const scene = h('div.mnd-cruci__fondo', { aria: { hidden: 'true' } }), art = boardArt(view, {}), el = h('div.mnd-cruci__tab', scene, art.el);
  art.el.querySelectorAll('.cru-celda').forEach((cell) => { cell.tabIndex = -1; });
  mapSceneEl(map, { animated: false }).then((node) => scene.append(node)).catch(() => {});
  applyMapPalette(el, map);
  return el;
}

/** Lo que falta, en corto: para el botón. */
export function shortProblem(rows) {
  const problem = wordsProblem(rows), n = rows.filter((row) => !isBlank(row)).length;
  if (!problem) return null;
  if (problem.code === 'row') return `Mira la fila ${problem.row + 1}`;
  return problem.code === 'many' ? problem.text : n ? `${MIN - n === 1 ? 'Falta 1 palabra' : `Faltan ${MIN - n} palabras`}` : `De ${MIN} a ${MAX} palabras`;
}

/**
 * @param {object} ctx
 * @param {{ value?: object|null, minutes?: (task) => string, onState?: () => void, onEdit?: () => void }} o
 *   value: { words, secret, auto, map, seed, id? } · onState: ha cambiado si está listo o lo que se ve · onEdit: han escrito algo (para guardarlo)
 */
export function WordsEditor(ctx, { value = null, onState, onEdit } = {}) {
  const W = { id: value?.id ?? null, how: !value || value.auto ? 'auto' : value.secret ? 'mine' : 'none', auto: value?.auto ? value.secret : '', mine: value && !value.auto ? value.secret : '', map: value?.map ?? 'campamento', seed: value?.seed ?? newSeed() };
  let rows = [], shown = null, wrong = null, failed = null, askTimer = 0, editTimer = 0, ctl = null, kept = [], gone = false;      // wrong: lo que le pasa a la palabra secreta

  /* ───────── las filas ───────── */
  const list = h('ol.mnd-palabras'), left = h('div.mnd-palabras__izq'), right = h('div.mnd-cruci__caja');
  const values = () => rows.map((row) => ({ word: row.word.value, clue: row.clue.value.replace(/\s+/g, ' ') }));
  const written = () => values().filter((row) => !isBlank(row));

  function Row({ word = '', clue = '' } = {}, seen = false) {
    const row = { seen, word: h('input.mnd-palabra__p', { type: 'text', value: word, maxlength: 40, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'true', lang: 'es', placeholder: 'Palabra' }), clue: h('textarea.mnd-palabra__t', { rows: 1, maxlength: 300, autocomplete: 'off', spellcheck: 'true', lang: 'es', placeholder: 'Pista' }), says: h('p.mnd-palabra__mal', { aria: { live: 'polite' } }), n: h('span.mnd-palabra__n', { aria: { hidden: 'true' } }) };
    row.word.value = word; row.clue.value = clue;
    row.quit = IconButton({ icon: 'close', label: 'Quitar', size: 'sm', round: true, variant: 'ghost', onClick: () => remove(row) });
    row.el = h('li.mnd-palabra', row.n, row.word, row.clue, row.quit, row.says);
    row.word.addEventListener('input', () => changed(row)); row.clue.addEventListener('input', () => { grow(row.clue); changed(row); });
    row.word.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); row.clue.focus(); } });
    row.clue.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); (rows[rows.indexOf(row) + 1]?.word ?? row.clue).focus(); } });
    row.el.addEventListener('focusout', (e) => { if (!row.el.contains(e.relatedTarget)) { row.seen = !isBlank(values()[rows.indexOf(row)] ?? {}); paintProblems(); } });
    row.el.addEventListener('paste', (e) => paste(e, row));
    return row;
  }
  /** La pista crece con lo que lleva. Donde el navegador no sabe hacerlo solo, se mide. */
  const grow = (box) => { if (CSS.supports('field-sizing', 'content')) return; box.style.height = 'auto'; box.style.height = `${Math.min(box.scrollHeight, 160)}px`; };
  /** Siempre hay una fila libre al final, hasta 12, y nunca menos de 4. */
  function spare() {
    while (rows.length < MAX && (rows.length < MIN || !isBlank(values().at(-1)))) { const row = Row(); rows.push(row); list.append(row.el); }
    rows.forEach((row, i) => {
      row.n.textContent = String(i + 1); row.el.dataset.fila = i;
      row.word.setAttribute('aria-label', `Palabra ${i + 1}`); row.clue.setAttribute('aria-label', `Pista de la palabra ${i + 1}`);
      row.word.dataset.k = `palabra-${i}`; row.clue.dataset.k = `pista-${i}`;
      row.quit.setLabel(`Quitar la fila ${i + 1}`);
    });
  }
  function fill(next, { seen = true } = {}) { rows = next.map((one) => Row(one, seen)); list.replaceChildren(...rows.map((row) => row.el)); spare(); rows.forEach((row) => grow(row.clue)); }
  function remove(row) {
    const i = rows.indexOf(row);
    rows = rows.filter((one) => one !== row); row.el.remove(); ctx.sfx.play('back');
    spare(); changed(); rows[Math.min(i, rows.length - 1)].word.focus({ preventScroll: true });
  }
  function paintProblems() {
    const all = values(), problems = rowProblems(all);
    rows.forEach((row, i) => {
      const one = problems[i], say = one && (row.seen || !LATER.has(one.code)) ? one : null;
      if (row.says.textContent !== (say?.text ?? '')) row.says.textContent = say?.text ?? '';
      row.el.classList.toggle('es-mal', !!say);
      for (const part of ['word', 'clue']) { const bad = say?.part === part; row[part].classList.toggle('es-mal', bad); if (bad) row[part].setAttribute('aria-invalid', 'true'); else row[part].removeAttribute('aria-invalid'); }
      const blank = isBlank(all[i]); row.quit.classList.toggle('es-oculto', blank); row.quit.disabled = blank;
    });
    const n = written().length;
    count.textContent = n ? `${n} de ${MAX}` : `De ${MIN} a ${MAX}`;
  }

  /* ───────── pegar una lista ───────── */
  /** Pone filas desde una que esté libre. Devuelve las que no han cabido. */
  function put(list0, at = null) {
    const before = values(), from = at === null ? before.length : at, head = before.slice(0, from).filter((row) => !isBlank(row)), tail = before.slice(from).filter((row) => !isBlank(row));
    const all = [...head, ...list0, ...tail].map((row) => ({ word: shownWord(row.word), clue: row.clue }));
    fill(all.slice(0, MAX)); changed();
    return Math.max(0, all.length - MAX);
  }
  const saidOut = (n) => { if (n) toast.info(`Caben ${MAX} palabras. ${n === 1 ? 'Una se ha quedado' : `${n} se han quedado`} fuera.`, { id: 'mnd-palabras' }); };
  /** Se pega en cualquier casilla: si es una lista, o «palabra: pista» en una fila libre, se reparte sola. Lo demás se pega como siempre. */
  function paste(e, row) {
    const text = e.clipboardData?.getData('text/plain') ?? '', i = rows.indexOf(row), { rows: got, left: over } = readWords(text), whole = got.filter((one) => one.word && one.clue).length;
    const here = values()[i], many = got.length > 1 && (e.target === row.word || whole > 1), one = got.length === 1 && whole === 1 && e.target === row.word && isBlank(here);
    if (!many && !one) return;
    e.preventDefault();
    const out = over + put(got, i);
    ctx.sfx.play('select'); saidOut(out);
    (rows.find((r) => r.word.value && !r.clue.value)?.clue ?? rows[Math.min(MAX, written().length) - 1]?.word ?? rows[0].word).focus({ preventScroll: true });
  }
  function openPaste() {
    const box = h('textarea.mnd-pegar', { rows: 8, spellcheck: 'false', aria: { label: 'La lista' }, attrs: { 'data-autofocus': '' }, placeholder: 'meseta: llanura elevada\nvalle: llanura entre montañas\nafluente: río que da a otro río' });
    const says = h('p.mnd-pista', { aria: { live: 'polite' } }), done = Button({ label: 'Poner', icon: 'check', block: true, disabled: true, dataset: { act: 'poner-lista' }, onClick: () => { const { rows: got, left: over } = readWords(box.value); m.close(); saidOut(over + put(got)); } });
    box.addEventListener('input', () => { const { rows: got } = readWords(box.value), n = got.length; done.setDisabled(!n); says.textContent = n ? `${n === 1 ? 'Una palabra' : `${n} palabras`}${got.some((one) => !one.clue) ? '. Las que no traen pista, la escribes luego' : ''}.` : ''; });
    const m = Sheet({ title: 'Pegar una lista', doneButton: done, content: [h('p.mnd-pista', 'Una por línea: la palabra, dos puntos y la pista. También vale lo copiado de una hoja de cálculo.'), box, says] });
  }

  /* ───────── los que ya tiene ───────── */
  const mineButton = TextButton('', openKept, { icon: 'crucigrama', dataset: { act: 'tus-crucigramas', k: 'tus-crucigramas' } });
  function paintKept() { mineButton.hidden = !kept.length; mineButton.querySelector('span').textContent = `Tus crucigramas (${kept.length})`; }
  async function loadKept() { try { ({ list: kept } = await ctx.api.get('/assignments/words', { signal: ctx.signal })); paintKept(); } catch { /* sin lista se escribe igual */ } }
  function openKept() {
    const body = h('ul.mnd-tuyos');
    const paint = () => keepFocus(body, () => mount(body, kept.map((one) => h('li', { dataset: { crucigrama: one.id } }, h('button', { type: 'button', dataset: { act: 'usar', k: `usar-${one.id}` }, 'on:click': () => use(one) }, h('b', wordsText(one.words, 4)), h('small', `${one.words.length} palabras`, one.secret ? [' · ', h('i', one.secret)] : null)),
      IconButton({ icon: 'close', label: `Borrar el de ${wordsText(one.words, 2)}`, size: 'sm', round: true, variant: 'ghost', dataset: { k: `borrar-${one.id}` }, onClick: () => drop(one) })))), 'button');
    async function use(one) {
      if (written().length && written().some((row) => !one.words.some((w) => w.word === shownWord(row.word))) && !(await confirmDialog({ title: '¿Cambiar lo que hay escrito?', message: 'Se quita lo de ahora y se pone el que has elegido.', confirmLabel: 'Cambiar', cancelLabel: 'Dejarlo' }))) return;
      m.close(); load(one);
    }
    async function drop(one) {
      if (!(await confirmDialog({ title: '¿Borrar este crucigrama?', message: 'Si ya lo has mandado, en esos deberes sigue igual.', confirmLabel: 'Borrar', cancelLabel: 'Dejarlo', danger: true }))) return;
      try { await ctx.api.del(`/assignments/words/${one.id}`); kept = kept.filter((other) => other !== one); if (W.id === one.id) W.id = null; paintKept(); if (kept.length) paint(); else m.close(); } catch (e) { toast.error(ctx.api.messageOf(e), { id: 'mnd-palabras' }); }
    }
    paint();
    const m = Sheet({ title: 'Tus crucigramas', done: null, content: [h('p.mnd-pista', 'Toca uno para usarlo. Puedes cambiarlo y el que mandaste sigue igual.'), body] });
  }
  function load(one) {
    Object.assign(W, { id: one.id ?? null, how: one.auto ? 'auto' : one.secret ? 'mine' : 'none', auto: one.auto ? one.secret : '', mine: one.auto ? '' : one.secret, map: one.map, seed: one.seed });
    fill(one.words); maps.set(W.map); how.setValue?.(W.how); own.value = W.mine; paintSecret(); changed(); ask(0);
  }

  /* ───────── la palabra secreta ───────── */
  const own = TextField({ ariaLabel: 'Tu palabra secreta', value: W.mine, maxLength: 30, placeholder: 'Escríbela aquí', onInput: (v) => { W.mine = v; wrong = null; paintSecret(); edited(); ask(ASK_MS); }, onEnter: () => ask(0) });
  own.input.setAttribute('autocapitalize', 'characters'); own.input.dataset.k = 'secreta'; own.classList.add('mnd-secreta__suya');
  const how = Segmented({ size: 'sm', fill: true, label: 'Palabra secreta', value: W.how, options: [{ value: 'auto', label: 'La pone el juego' }, { value: 'mine', label: 'La mía' }, { value: 'none', label: 'Sin ella' }], onChange: (v) => { W.how = v; wrong = null; paintSecret(); edited(); ask(0); if (v === 'mine') own.focus(); } });
  const secretBox = h('div.mnd-secreta'), secretSays = h('p.mnd-secreta__mal', { role: 'status', hidden: true });
  const other = TextButton('Otra', () => { W.auto = ''; W.seed = newSeed(); edited(); ask(0); }, { icon: 'recargar', dataset: { act: 'otra-secreta', k: 'otra-secreta' }, aria: { label: 'Otra palabra secreta' } });
  function paintSecret() {
    const n = written().length, letters = `${n} letras`;
    keepFocus(secretBox, () => mount(secretBox,
      W.how === 'mine' ? [own, h('p.mnd-pista', n >= MIN ? `Una letra de cada palabra: con ${n} palabras, ${letters}.` : 'Una letra de cada palabra.')]
        : W.how === 'none' ? h('p.mnd-pista', 'Solo las palabras y sus pistas.')
          : shown && !W.auto ? h('p.mnd-pista', 'Con estas palabras no sale ninguna buena. Va sin ella.')
            : W.auto ? h('div.mnd-secreta__va', h('b', W.auto), other) : h('p.mnd-pista', 'Sale en la columna dorada al terminarlo.')));
    secretSays.hidden = !wrong; secretSays.textContent = wrong ?? '';
  }

  /* ───────── montarlo ───────── */
  const task = () => ({ kind: 'crossword', words: written().map((row) => ({ word: shownWord(row.word), clue: row.clue.trim() })), secret: W.how === 'auto' ? W.auto : W.how === 'mine' ? shownWord(W.mine) : '', auto: W.how === 'auto', map: W.map, clues: 'auto', seed: W.seed });
  const state = () => { paintRight(); onState?.(); };
  let dirty = false;
  function edited() { dirty = true; clearTimeout(editTimer); if (onEdit) editTimer = setTimeout(onEdit, EDIT_MS); }
  function changed(row = null) {
    if (row && row === rows.at(-1)) spare();
    failed = null; wrong = null;
    paintProblems(); paintSecret(); edited(); ask(ASK_MS);
  }
  function ask(ms) {
    clearTimeout(askTimer); ctl?.abort();
    if (wordsProblem(values()) || (W.how === 'mine' && !W.mine.trim())) { shown = null; state(); return; }
    waiting = true; right.classList.add('es-pensando'); onState?.();
    askTimer = setTimeout(look, ms);
  }
  let waiting = false;
  async function look() {
    ctl = new AbortController(); const { signal } = ctl;
    try {
      const { task: made, board } = await ctx.api.post('/assignments/words/preview', task(), { signal });
      if (signal.aborted || gone) return;
      shown = board; wrong = null; failed = null; if (made.auto) W.auto = made.secret;
    } catch (e) {
      if (e?.name === 'AbortError' || signal.aborted || gone) return;
      shown = null;
      if (e.details?.reason === 'secret_not_possible') wrong = ctx.api.messageOf(e); else failed = ctx.api.messageOf(e);
    }
    waiting = false; right.classList.remove('es-pensando'); paintSecret(); state();
  }
  function paintRight() {
    if (!shown) { waiting = false; right.classList.remove('es-pensando'); }
    const n = written().length, problem = wordsProblem(values());
    keepFocus(right, () => mount(right, h('div.mnd-cruci__cab', h('h2', 'Así queda')),
      failed ? h('p.mnd-ambar', { role: 'alert' }, h('span', failed), h('button', { type: 'button', 'on:click': () => ask(0) }, 'Probar otra vez'))
        : shown ? BoardView(solvedBoard(shown), shown.map)
          : h('p.mnd-cruci__nada', icon('crucigrama', { size: 72 }), h('span', !n ? 'Escribe las palabras con sus pistas y lo verás montado aquí.' : wrong ?? (W.how === 'mine' && !problem ? 'Escribe tu palabra secreta.' : `${problem?.text ?? ''}`)))));
  }

  /* ───────── todo junto ───────── */
  const count = h('small.mnd-palabras__van', { aria: { live: 'polite' } });
  const maps = MapPicker(ctx, { value: W.map, onPick: (id) => { W.map = id; edited(); ask(0); } });
  const words = Field('editar', 'Palabras y pistas', h('div.mnd-palabras__cab', TextButton('Pegar una lista', openPaste, { icon: 'copiar', dataset: { act: 'pegar', k: 'pegar' } }), mineButton), list);
  words.querySelector('.mnd-h3').append(count);
  mount(left, words, Field('sala', 'Palabra secreta', how, secretBox, secretSays), Field('mapa', 'El fondo', maps.el));
  fill(value?.words ?? []); paintProblems(); paintSecret(); paintKept(); paintRight();
  loadKept();

  return {
    left, right, task,
    /** ¿Han tocado algo desde que se abrió? */
    get dirty() { return dirty; },
    get blank() { return !written().length; },
    get ready() { return !!shown && !waiting; },
    get rows() { return values(); },
    get says() { return shortProblem(values()) ?? (W.how === 'mine' && (wrong || !W.mine.trim()) ? 'Mira la palabra secreta' : null); },
    /** Se ve montado (hace falta que los estilos ya estén). */
    start() { ask(0); },
    focus() { rows[0].word.focus({ preventScroll: true }); },
    async keep() { const { crossword } = await ctx.api.post('/assignments/words', { ...task(), ...(W.id && { id: W.id }) }); W.id = crossword.id; return crossword.id; },
    destroy() { gone = true; clearTimeout(askTimer); clearTimeout(editTimer); ctl?.abort(); },
  };
}
