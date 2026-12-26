// TriviGalaxia — MANDAR DEBERES · «Una a una» (docs/DEBERES.md §14.3): buscar en todas las preguntas del juego y en las propias, y juntar las que se quieran.
//
//   openChoose(M, i|null)      null = una parada nueva; si no, cambia las elegidas de la parada `i`
//
// A la derecha, «Tus elegidas», en su orden; en tableta de pie y móvil son una barra abajo, siempre a la vista, que se despliega.
// «Completar hasta 10» deja las elegidas y pide el resto del mismo tema: esas las pone el servidor.

import { h, mount } from '/js/core/dom.js';
import { Button, DifficultyIcon, Skeleton, TextField, glyph } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { DIFFICULTIES, gradeToDifficulty } from '/shared/constants.js';
import { ASSIGNMENTS, minutesOf, questionSeconds } from '/shared/assignments.js';
import { withPicture } from '/js/views/clase/dibujo.js';
import * as play from '/js/views/paquetes/jugable.js';      // con «* as»: una pestaña de la versión publicada tiene este módulo sin lo nuevo (docs/CLIENT.md §4.10 quater)
import { Pill, Planet, Sheet, SubScreen, keepFocus } from './comun.js';
import { countWords, itemsOf, levelsOn, minutesText, packOf, pickedTask, questionsTask, replaceTask } from './estado.js';
import { openOwn } from './propia.js';
import { QuestionText, openTry } from './ver.js';

const MAX = Math.max(...ASSIGNMENTS.counts);
const TYPES = [['img', 'Con dibujo', 'imagen'], ['snd', 'Con sonido', 'altavoz-voz'], ['write', 'De escribir', 'editar'], ['match', 'De unir', 'compartir'], ['order', 'De ordenar', 'ranking'], ['tap', 'Mapa', 'mapa'], ['clock', 'Reloj', 'reloj'], ['pay', 'Dinero', 'moneda']];
/** Las dificultades que salen encendidas: la de la clase y sus vecinas. */
export const nearby = (grade) => { const d = gradeToDifficulty(grade); return [1, 2, 3].filter((one) => Math.abs(one - d) <= 1); };

export function openChoose(M, i = null) {
  const { S, ctx } = M, { start } = S, before = i === null ? null : S.recipe.tasks[i];
  const F = { q: '', packs: [], levels: nearby(M.grade), types: [], fresh: true };
  let chosen = [], fill = false, found = null, total = 0, next = null, failed = null, timer = 0, ctl = null, changed = false;
  const room = Math.min(MAX, ASSIGNMENTS.items - itemsOf(S.recipe) + (before?.count ?? 0));

  /* ───────── buscar ───────── */
  const search = TextField({ ariaLabel: 'Buscar preguntas', placeholder: 'Escribe una palabra: volcán, adjetivo, 7 × 8…', icon: 'buscar', maxLength: 60, class: 'mnd-busca', onInput: (v) => { F.q = v; clearTimeout(timer); timer = setTimeout(() => ask(), 300); }, onEnter: () => { clearTimeout(timer); ask(); } });
  search.input.setAttribute('data-autofocus', '');
  const narrow = matchMedia('(max-width: 47.9rem)').matches;          // en el móvil, los de «con dibujo», «de unir»… se abren con un toque
  let allFilters = false;
  const filters = h('div.mnd-chapas.mnd-filtros'), count = h('p.mnd-pista', { aria: { live: 'polite' } }), list = h('div');
  async function ask(more = false) {
    ctl?.abort(); ctl = new AbortController(); const { signal } = ctl;
    if (!more) { found = null; failed = null; paintList(); }
    const query = new URLSearchParams({ groupId: String(start.group.id), ...(F.q.trim() && { q: F.q.trim() }), ...(F.packs.length && { packIds: F.packs.join() }), ...(F.levels.length && { difficulty: F.levels.join() }), ...(F.types.length && { types: F.types.join() }), ...(F.fresh && { fresh: '1' }), ...(more && next && { after: String(next) }) });
    try {
      const data = await ctx.api.get(`/assignments/questions?${query}`, { signal });
      if (signal.aborted) return;
      const from = more ? found.length : 0;
      found = more ? [...found, ...data.questions] : data.questions; total = data.total; next = data.next; paintList();
      if (more) list.querySelectorAll('.mnd-preg')[from]?.querySelector('button')?.focus({ preventScroll: true });
    } catch (e) { if (e?.name === 'AbortError' || signal.aborted) return; failed = e; if (!more) found = []; paintList(); }
  }
  const flip = (key, value) => { F[key] = F[key].includes(value) ? F[key].filter((one) => one !== value) : [...F[key], value]; ctx.sfx.play('select'); keepFocus(filters, paintFilters); ask(); };
  function topics() {
    const host = h('div'), paint = () => keepFocus(host, () => mount(host, h('div.mnd-chapas.son-temas', [...start.packs, ...start.ownPacks].map((p) => Pill({ label: p.name, art: h('i', Planet(p)), on: F.packs.includes(p.id), k: `f-${p.id}`, onClick: () => { F.packs = F.packs.includes(p.id) ? F.packs.filter((one) => one !== p.id) : [...F.packs, p.id]; paint(); } })))));
    const was = F.packs.join(); paint();
    Sheet({ title: 'Buscar en…', content: host, onClose: () => { if (was !== F.packs.join()) { paintFilters(); ask(); } } });
  }
  function paintFilters() {
    mount(filters,
      Pill({ label: F.packs.length ? 'Más temas' : 'Todos los temas', art: icon('planeta', { size: 22 }), on: false, k: 'temas', dataset: { act: 'filtro-temas' }, onClick: topics }),
      F.packs.map((id) => packOf(start, id)).filter(Boolean).map((p) => h('button.mnd-chapa', { type: 'button', aria: { pressed: 'true', label: `Quitar ${p.name}` }, dataset: { k: `p-${p.id}` }, 'on:click': () => flip('packs', p.id) }, h('i', Planet(p)), h('span', p.name), glyph('close'))),
      [1, 2, 3, 4].filter((d) => levelsOn(start).includes(d)).map((d) => Pill({ label: DIFFICULTIES[d].name, art: DifficultyIcon(d), on: F.levels.includes(d), k: `d-${d}`, onClick: () => flip('levels', d) })),
      narrow && !allFilters && !F.types.length ? Pill({ label: 'Más filtros', art: icon('buscar', { size: 20 }), on: false, k: 'mas-filtros', onClick: () => { allFilters = true; paintFilters(); filters.querySelector('[data-k^="t-"]')?.focus({ preventScroll: true }); } }) : TYPES.filter(([id]) => id !== 'snd' || start.can.sounds).map(([id, label, art]) => Pill({ label, art: icon(art, { size: 20 }), on: F.types.includes(id), k: `t-${id}`, onClick: () => flip('types', id) })),
      Pill({ label: 'No ha salido en esta clase', art: icon('recargar', { size: 20 }), on: F.fresh, k: 'nuevas', onClick: () => { F.fresh = !F.fresh; ctx.sfx.play('select'); keepFocus(filters, paintFilters); ask(); } }));
  }

  /* ───────── las encontradas ───────── */
  const isIn = (q) => chosen.some((one) => one.id === q.id);
  function put(q) {
    if (isIn(q)) chosen = chosen.filter((one) => one.id !== q.id);
    else if (chosen.length >= room) { ctx.sfx.play('error'); paintBasket(room < MAX ? `Entre todas las paradas caben ${ASSIGNMENTS.items} preguntas.` : `Caben ${MAX} en una parada.`); return; } else chosen = [...chosen, q];
    if (chosen.length >= 10) fill = false;
    changed = true; ctx.sfx.play('select'); keepFocus(list, paintList); paintBasket();
  }
  const options = (q) => (q.t === 'multiple' ? q.o.map((text, n) => h('li', { class: { 'es-bien': n === q.a } }, n === q.a ? glyph('check') : null, text)) : q.t === 'truefalse' ? ['Verdadero', 'Falso'].map((text, n) => h('li', { class: { 'es-bien': (n === 0) === (q.a === true) } }, (n === 0) === (q.a === true) ? glyph('check') : null, text)) : null);
  function Row(q) {
    const on = isIn(q), items = options(q), info = h('span.mnd-preg__d', DifficultyIcon(q.d), DIFFICULTIES[q.d].name, h('small', q.packName), h('button', { type: 'button', aria: { label: 'Verla como la verán' }, dataset: { k: `mira-${q.id}` }, 'on:click': () => openTry(ctx, q) }, icon('ojo', { size: 22 })));
    const body = items ? withPicture(h('div', h('p', q.q), h('ul', items)), (play.shown?.({ ...q, mapView: q.map }) ?? q), { size: 'sm' }) : QuestionText(q);
    return h('li.mnd-preg', { class: { 'es-dentro': on }, dataset: { id: q.id } }, h('div', body, info), h('button.mnd-mete', { type: 'button', class: { 'es-on': on }, aria: { pressed: String(on), label: `${on ? 'Quitar' : 'Añadir'}: ${q.q}` }, dataset: { k: `mete-${q.id}`, act: 'mete' }, 'on:click': () => put(q) }, glyph(on ? 'check' : 'plus')));
  }
  function paintList() {
    count.textContent = found ? (failed ? '' : total === 1 ? '1 pregunta' : `${total.toLocaleString('es-ES')} preguntas`) : 'Buscando…';
    if (!found) { mount(list, h('ul.mnd-pregs', Array.from({ length: 4 }, () => h('li.mnd-preg.es-pronto', Skeleton({ height: '4.4rem' }))))); return; }
    if (failed) { mount(list, h('div.mnd-vacio', h('p', ctx.api.messageOf(failed)), Button({ label: 'Probar otra vez', variant: 'secondary', size: 'sm', onClick: () => ask() }))); return; }
    if (!found.length) { mount(list, h('div.mnd-vacio', h('p', 'No hay ninguna así. Prueba con otra palabra o quita algún filtro.'), F.fresh ? Button({ label: 'Buscar también en las que ya han salido', variant: 'secondary', size: 'sm', onClick: () => { F.fresh = false; paintFilters(); ask(); } }) : null)); return; }
    mount(list, h('ul.mnd-pregs', found.map(Row)), next ? Button({ label: 'Ver más', variant: 'secondary', dataset: { k: 'mas' }, onClick: () => ask(true) }) : null);
  }

  /* ───────── las elegidas ───────── */
  const basket = h('div.mnd-cesta');
  let open = false;
  const target = () => (fill ? Math.min(10, room) : chosen.length);
  function paintBasket(refused = '') {
    const n = chosen.length, mix = [1, 2, 3, 4].map((d) => chosen.filter((q) => q.d === d).length), mins = minutesOf([{ kind: 'questions', total: target() || 1, seconds: n ? chosen.reduce((sum, q) => sum + questionSeconds(q, M.grade), 0) / n : undefined }], M.grade);
    keepFocus(basket, () => mount(basket,
      h('h2', h('button.mnd-cesta__abre', { type: 'button', aria: { expanded: String(open) }, dataset: { k: 'abre' }, 'on:click': () => { open = !open; paintBasket(); } }, h('span', 'Tus elegidas'), h('b', String(n)), glyph(open ? 'down' : 'up')), h('span.mnd-cesta__fijo', 'Tus elegidas', ' ', h('b', String(n)))),
      h('ol', { class: { 'es-abierta': open } }, n ? chosen.map((q, at) => h('li', h('i', String(at + 1)), h('span', q.q), DifficultyIcon(q.d), h('button', { type: 'button', aria: { label: `Quitar: ${q.q}` }, dataset: { k: `quita-${q.id}` }, 'on:click': () => put(q) }, glyph('close')))) : h('li.es-nada', 'Toca + en las que quieras.')),
      n ? h('div.mnd-mezcla', { role: 'img', aria: { label: countWords(mix) } }, mix.map((k, d) => (k ? h('span', { class: `d${d + 1}`, style: { flex: k } }, countWords(mix.map((_, x) => (x === d ? k : 0)))) : null))) : null,
      refused ? h('p.mnd-falta', { role: 'alert' }, refused) : null,
      h('div.mnd-cesta__acc', n && n < 10 && room >= 10 ? Button({ label: fill ? 'Solo las mías' : 'Completar hasta 10', sub: fill ? `Ahora: ${n} y ${10 - n} más` : 'Del mismo tema', icon: fill ? 'volver' : 'anadir', variant: 'secondary', block: true, dataset: { k: 'completar', act: 'completar' }, onClick: () => { fill = !fill; changed = true; paintBasket(); } }) : null,
        Button({ label: 'Escribir una mía', icon: 'editar', variant: 'ghost', block: true, dataset: { k: 'mia', act: 'mia' }, onClick: () => openOwn(M, { onDone: (q) => { chosen = [...chosen, q].slice(0, room); changed = true; paintBasket(); keepFocus(list, paintList); basket.querySelector('[data-act="listo"]')?.focus({ preventScroll: true }); } }) })),
      Button({ label: 'Listo', sub: n ? `${target()} ${target() === 1 ? 'pregunta' : 'preguntas'} · ${minutesText(mins)}` : 'Elige alguna', icon: 'check', size: 'lg', block: true, disabled: !n, dataset: { k: 'listo', act: 'listo' }, onClick: finish })));
  }
  function finish() {
    const packIds = [...new Set(chosen.map((q) => q.packId))], n = target();
    const task = n > chosen.length ? questionsTask(packIds, n, { fixed: chosen.map((q) => q.id), sounds: before?.sounds ?? false }) : pickedTask(chosen);
    M.back();
    if (i === null) M.add(task, { touch: true }); else if (changed) M.set(replaceTask(S.recipe, i, task));
    document.querySelector('.mnd [data-act="mandar"]')?.focus({ preventScroll: true });
  }

  paintFilters(); paintBasket(); paintList();
  M.open(SubScreen({ title: 'Elegir una a una', back: () => M.back(), class: 'mnd-elegir' }, h('div.mnd-elegir__cols', h('div.mnd-elegir__izq', search, filters, count, list), basket)), { onClose: () => { ctl?.abort(); clearTimeout(timer); } });
  ask();
  if (before) {
    const load = () => { const all = new Map((M.seenOf(S.recipe.tasks[i])?.questions ?? []).map((q) => [q.id, q])); chosen = before.fixed.map((id) => all.get(id)).filter(Boolean); fill = before.count > before.fixed.length; paintBasket(); keepFocus(list, paintList); };
    if (M.seenOf(before)) load(); else M.preview().then(load, M.failed);
  }
}
