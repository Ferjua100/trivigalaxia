// TriviGalaxia — MANDAR DEBERES · el crucigrama (docs/DEBERES.md §4.4 y §14.4): con palabra secreta, de un mapa o con las palabras y las pistas del
// docente (./palabras.js). Se ve montado antes de mandar.
//
//   openCrossword(M, i|null)      null = uno nuevo; si no, cambia el de la parada `i`
//
// Lo que se escribe en «Tus palabras» va a la receta según se escribe, aunque esté a medias: así lo guarda el borrador y no se pierde al salir. Mientras
// le falte algo, la parada lo dice y no se puede mandar (estado.js, `unfinished`).

import { h, mount, useCss } from '/js/core/dom.js';
import { Button, Segmented, Skeleton, TextField } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { onlyLetters } from '/shared/crosswords.js';
import { Field, SubScreen, keepFocus } from './comun.js';
import { boardOf, minutesFor, minutesText, removeTask, replaceTask } from './estado.js';
import { BoardView, MapPicker, WordsEditor, newSeed } from './palabras.js';

const LEVELS = 20, IDEAS = ['PLANETAS', 'BUEN TRABAJO', 'VACACIONES', 'INVIERNO', 'PRIMAVERA', 'CARNAVAL'];
/** ¿Se puede hacer un crucigrama con eso? Devuelve lo que se le dice, o null. */
export function secretProblem(text) {
  const n = onlyLetters(text).length, words = text.trim().split(/\s+/).filter(Boolean).length;
  return n < 2 ? 'Escribe al menos 2 letras.' : n > 24 ? `Son ${n} letras y caben 24.` : words > 6 ? 'Caben 6 palabras como mucho.' : null;
}

export function openCrossword(M, i = null) {
  const { S, ctx } = M, before = i === null ? null : S.recipe.tasks[i], old = before?.puzzle?.split('-') ?? null;
  const C = { tab: before?.words ? 'words' : old ? 'map' : 'secret', secret: before?.secret ?? '', map: before?.map ?? old?.[0] ?? 'campamento', n: Number(old?.[1] ?? 1), clues: before?.clues ?? 'auto', seed: before?.seed ?? newSeed() };
  let at = i, closing = false, timer = 0, ctl = null, shown = null;                                       // shown: lo que se ve montado, { rows, map }
  const task = () => (C.tab === 'secret' ? { kind: 'crossword', secret: C.secret.trim().replace(/\s+/g, ' ').toUpperCase(), map: C.map, clues: C.clues, seed: C.seed } : { kind: 'crossword', puzzle: `${C.map}-${String(C.n).padStart(2, '0')}`, clues: C.clues });
  const left = h('div.mnd-cruci__izq'), right = h('div.mnd-cruci__caja'), der = h('div.mnd-cruci__der', right), cols = h('div.mnd-cruci__cols', left, der);
  const word = TextField({ ariaLabel: 'Palabra secreta', value: C.secret, maxLength: 40, placeholder: 'VACACIONES', onInput: (v) => { C.secret = v; C.seed = newSeed(); soon(500); }, onEnter: () => soon(0) });
  word.input.setAttribute('autocapitalize', 'characters'); word.input.setAttribute('data-autofocus', '');
  const done = Button({ label: 'Listo', sub: ' ', icon: 'check', size: 'lg', block: true, disabled: true, dataset: { act: 'listo' }, onClick: () => {
    const last = C.tab === 'words' ? own.task() : task();
    if (C.tab === 'words') own.keep().catch(() => {});                              // a «Tus crucigramas»; si no se puede, los deberes salen igual
    closing = true; M.back(); put(last);
  } });
  /** Deja la parada puesta: la que se cambia o una nueva. */
  function put(next, o = {}) { if (at !== null) M.set(replaceTask(S.recipe, at, next), o); else if (M.add(next, { touch: true, ...o })) at = S.recipe.tasks.length - 1; }

  /* ───────── con tus palabras ───────── */
  const own = WordsEditor(ctx, { value: before?.words ? before : null, onState: () => { if (C.tab === 'words') paintDone(); }, onEdit: () => { if (C.tab === 'words' && !closing) keepOwn({ preview: false }); } });
  function keepOwn(o) {
    if (!own.blank) put(own.task(), o);
    else if (at !== null && i === null) { const gone = at; at = null; M.set(removeTask(S.recipe, gone), o); }      // lo han vaciado: no queda una parada sin nada
  }
  function paintDone() {
    done.setDisabled(!own.ready);
    done.querySelector('.btn__sub').textContent = own.says ?? (own.ready ? `${own.task().words.length} palabras · ${minutesText(minutesFor({ tasks: [own.task()] }, S.start))}` : 'Montándolo…');
  }

  function soon(ms) {
    clearTimeout(timer); ctl?.abort();
    if (C.tab === 'words') { own.start(); return; }
    const problem = C.tab === 'secret' ? secretProblem(C.secret) : null;
    if (problem) { shown = null; paintRight(onlyLetters(C.secret).length > 24 ? problem : null); return; }
    done.setDisabled(true); right.classList.add('es-pensando');
    timer = setTimeout(look, ms);
  }
  async function look() {
    ctl = new AbortController(); const { signal } = ctl;
    try {
      const data = await ctx.api.post('/assignments/preview', { recipe: { ...S.recipe, audience: { kind: 'class' }, tailored: false, people: {}, due: S.start.recipe.due, title: '', note: '', tasks: [task()] } }, { signal });
      if (signal.aborted) return;
      shown = { ...data.tasks[0], minutes: data.minutes }; paintRight();
    } catch (e) {
      if (e?.name === 'AbortError' || signal.aborted) return;
      shown = null;
      paintRight(e.details?.reason === 'secret_not_possible' ? `Con la ${e.details.letter} no hay bastantes palabras. Prueba con otra.` : ctx.api.messageOf(e));
    }
  }
  function paintRight(problem = null) {
    right.classList.remove('es-pensando');
    done.setDisabled(!shown); done.querySelector('.btn__sub').textContent = shown ? `${shown.rows.length} palabras · ${minutesText(shown.minutes)}` : C.tab === 'secret' ? 'Escribe la palabra secreta' : 'Elige un nivel';
    const again = C.tab === 'secret' ? Button({ label: 'Cambiar palabras', icon: 'recargar', variant: 'secondary', size: 'sm', disabled: !shown, dataset: { k: 'otras', act: 'otras-palabras' }, onClick: () => { C.seed = newSeed(); soon(0); } }) : null;
    keepFocus(right, () => mount(right, h('div.mnd-cruci__cab', h('h2', 'Así queda'), again),
      problem ? h('p.mnd-ambar', { role: 'alert' }, problem) : !shown ? h('p.mnd-cruci__nada', icon('crucigrama', { size: 72 }), h('span', 'Escribe una palabra y lo verás montado aquí, con sus pistas.')) : h('div.mnd-cruci__cuerpo', board(), h('ol.mnd-pistas', shown.rows.map((r) => h('li', h('b', r.word), h('span', r.clue)))))));
  }
  const board = () => BoardView(boardOf(shown.rows, C.tab === 'secret' ? C.secret : ''), shown.map ?? C.map);
  const maps = MapPicker(ctx, { value: C.map, onPick: (id) => { C.map = id; paintLeft(); soon(0); } });
  function paintLeft() {
    const secret = C.tab === 'secret', words = C.tab === 'words';
    cols.classList.toggle('es-palabras', words); mount(der, words ? own.right : right);
    if (words) { keepFocus(left, () => mount(left, tabs, own.left)); paintDone(); return; }
    keepFocus(left, () => mount(left,
      tabs,
      secret ? Field('sala', 'Palabra secreta', word, h('p.mnd-pista', 'De 2 a 24 letras. Sale al terminarlo.'), h('div.mnd-ideas', h('span', 'Ideas:'), IDEAS.slice(0, 3).map((t) => h('button', { type: 'button', dataset: { k: `idea-${t}` }, 'on:click': () => { word.input.value = t; C.secret = t; C.seed = newSeed(); soon(0); } }, t)))) : null,
      secret ? null : Field('mapa', 'Qué mapa', maps.el),
      clues,                                                   // en medio y no al final: en un portátil, lo último queda detrás de «Listo» y nadie sabría que está; un dibujo o un nivel a medias sí se ven
      secret ? Field('mapa', 'El fondo', maps.el) : Field('trofeo', 'Qué nivel', h('div.mnd-niveles', { role: 'group', aria: { label: 'Niveles' } }, Array.from({ length: LEVELS }, (_, k) => h('button', { type: 'button', aria: { pressed: String(C.n === k + 1), label: `Nivel ${k + 1}` }, dataset: { k: `nivel-${k + 1}` }, 'on:click': () => { C.n = k + 1; ctx.sfx.play('select'); paintLeft(); soon(0); } }, String(k + 1)))), h('p.mnd-pista', 'Valen todos, aunque no los tengan abiertos. No cuentan en su mapa.'))));
  }
  const tabs = Segmented({ fill: true, label: 'Qué crucigrama', value: C.tab, options: [{ value: 'secret', label: 'Palabra secreta' }, { value: 'map', label: 'De un mapa' }, { value: 'words', label: 'Tus palabras' }], onChange: (v) => { C.tab = v; paintLeft(); soon(0); if (v === 'words' && matchMedia('(pointer: fine)').matches) own.focus(); } });
  const clues = Field('ayuda', 'Pistas', Segmented({ size: 'sm', fill: true, label: 'Pistas', value: C.clues, options: [{ value: 'auto', label: 'Las de cada cual' }, { value: 'easy', label: 'Fáciles' }, { value: 'hard', label: 'De reto' }], onChange: (v) => { C.clues = v; } }));
  cols.append(h('div.mnd-cruci__fin', done));
  mount(right, Skeleton({ height: '20rem' }));
  Promise.all([useCss('/js/art/crucigramas/mapas.css'), useCss('/js/art/crucigramas/tablero.css')]).then(() => { paintLeft(); if (C.tab === 'secret' && !C.secret) paintRight(); else soon(0); });
  paintLeft();
  M.open(SubScreen({ title: 'Crucigrama', back: () => M.back(), class: 'mnd-cruci' }, cols), { onClose: () => { clearTimeout(timer); ctl?.abort(); if (C.tab === 'words' && !closing && own.dirty) keepOwn(); closing = true; own.destroy(); } });
}
