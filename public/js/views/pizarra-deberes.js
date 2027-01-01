// TriviGalaxia — «REPASAMOS JUNTOS» · #/pizarra/deberes/:aid (?say=calc:resta-llevando): lo que más se ha resistido, en el proyector y para toda la
// clase (docs/DEBERES.md §13.5). Sin sala y sin nadie conectado. Se proyecta: ni nombres, ni cuántos lo fallaron, ni porcentajes, ni el título de los
// deberes. NO GUARDA NADA. Escape y Salir llevan a la clase, nunca a los resultados.
//
// La pregunta en grande → Ver la respuesta → la explicación, o los pasos con sus bloques → Otra parecida → La siguiente. Flechas y Espacio avanzan.
// También se puede tocar la respuesta que diga la clase: se ve cuál era. Todo se mide en --p (css/views/pizarra-deberes.css) para leerse a 8 metros.

import { h, mount, fx, useCss } from '/js/core/dom.js';
import { AnswerGrid, Button, EmptyState, IconButton, Picture, TrueFalse, toast } from '/js/ui/index.js';
import { showCredits } from '/js/ui/credit.js';
import { MapThumb } from '/js/ui/map.js';
import { HandsThumb } from '/js/ui/hands-thumb.js';
import { ListenButton } from '/js/ui/listen.js';
import { ReportButton } from '/js/ui/question-report.js';      // de su archivo y no de ui/index.js (docs/CLIENT.md §4.10 quater)
import { bloquesEl, escenaEl } from '/js/art/deberes.js';
import { questionLines } from '/js/views/clase/lineas.js';
import { zonesOf } from '/js/views/clase/dibujo.js';
import { isHands } from '/shared/hands.js';

const SIZES = [1, 1.18, 1.36];
/** Siempre en el mismo orden para la misma pregunta, y nunca en el bueno: unir y ordenar no pueden enseñar la solución antes de tiempo. */
export function mixed(list, seed) {
  let n = [...String(seed)].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) >>> 0, 7);
  const out = list.map((_, i) => i);
  for (let i = out.length - 1; i > 0; i -= 1) { n = (n * 1103515245 + 12345) >>> 0; const j = (n >>> 8) % (i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  if (out.length > 1 && out.every((at, i) => at === i)) out.push(out.shift());
  return out.map((i) => list[i]);
}
/** El último trozo de un paso, en negrita: «Ahora sí: **12 − 7 = 5**», «… **Abre una decena.**» */
export function stepParts(line) {
  // « : » (entre dos espacios) es dividir, no el final de una frase: «7 × 10 = 70 y 70 : 2 = 35» no se parte
  const at = Math.max(([...line.matchAll(/\S:\s/g)].at(-1)?.index ?? -2) + 2, line.replace(/\.$/, '').lastIndexOf('. ') + 1);
  return at > 0 ? [`${line.slice(0, at)} `, line.slice(at).trim()] : [line, ''];
}
/** Cuánto ocupa el texto: decide el tamaño de la letra. */
const sizeOf = (text) => (text.length <= 34 ? 'xl' : text.length <= 80 ? 'l' : text.length <= 160 ? 'm' : 's');

export default async function boardView(ctx) {
  await Promise.all(['/css/views/pizarra-deberes.css', '/css/views/clase.css', '/css/nota.css', '/css/hands.css', '/css/maps.css'].map((href) => useCss(href)));
  const aid = Number(ctx.params.aid), say = ctx.query.say ? `?say=${encodeURIComponent(ctx.query.say)}` : '';
  let items = [], groupId = null, at = 0, open = false, grid = null, size = 0, busy = false, last = null;

  const sky = h('div.dbz__cielo', { aria: { hidden: 'true' } }), dots = h('ol.dbz__pasos', { hidden: true }), stage = h('main.dbz__centro', { aria: { live: 'polite' } }), foot = h('footer');
  const report = h('span.dbz__aviso');                              // «Avisar», al ver la respuesta de una pregunta de un planeta. Sin nombres ni cuántos: se proyecta
  const zoom = IconButton({ icon: 'zoom', label: 'Letra más grande', round: true, variant: 'secondary', dataset: { act: 'lupa' }, onClick: bigger });
  const el = h('section.dbz', sky, h('header', h('h1', 'Repasamos juntos'), dots, h('span.dbz__ctl', report, zoom, IconButton({ icon: 'close', label: 'Salir', round: true, variant: 'secondary', dataset: { act: 'salir' }, onClick: leave }))), stage, foot);

  function leave() { ctx.navigate(groupId ? `/mis-clases/${groupId}` : '/mis-clases', { replace: true }); }
  /** Lo de en medio se ve entero de una vez: si no cabe, encoge un poco. Con la lupa puesta manda la letra, y se baja con el dedo. */
  function fit() {
    let e = 1;
    do { stage.style.setProperty('--e', e.toFixed(2)); e -= 0.06; } while (e >= 0.7 && stage.scrollHeight > stage.clientHeight + 1);
    if (size && stage.scrollHeight > stage.clientHeight + 1) stage.style.setProperty('--e', '1');
    // Una cuenta va en un renglón: si no cabe a lo ancho (la lupa, un móvil), encoge solo ella
    for (const line of stage.querySelectorAll('.es-cuenta p, .dbz__op')) {
      line.style.removeProperty('--w');
      const paper = getComputedStyle(line.parentElement), room = line.parentElement.clientWidth - parseFloat(paper.paddingLeft) - parseFloat(paper.paddingRight), need = line.scrollWidth;
      if (need > room) line.style.setProperty('--w', (Math.floor((room / need) * 100) / 100).toFixed(2));
    }
  }
  function bigger() {
    size = (size + 1) % SIZES.length;
    el.style.setProperty('--t', SIZES[size]); fit();
    zoom.setLabel(size === SIZES.length - 1 ? 'Letra normal' : 'Letra más grande'); zoom.title = zoom.getAttribute('aria-label');
  }

  /* ───────── cada clase de cosa ───────── */
  const card = (one) => h('span.dbz__carta', one.image ? Picture(one.image, { decorative: true }) : null, h('span', one.text));
  /** Antes de la respuesta: lo que hace falta para pensarla, y nada que la enseñe. */
  function before(q) {
    const texts = q.o ?? [];
    if (q.t === 'truefalse') { grid = TrueFalse({ keyHint: false, onSelect: (chosen) => reveal(chosen) }); return grid; }
    if (texts.length) { grid = AnswerGrid({ options: texts, animateIn: false, keyHint: false, onSelect: (chosen) => reveal(chosen) }); if (q.optionImages) grid.setOptions(texts, { images: q.optionImages, animate: false }); return grid; }
    if (q.t === 'match') return h('div.dbz__cartas.son-dos', h('ul', q.left.map((one) => h('li', card(one)))), h('ul', mixed(q.right, q.id).map((one) => h('li', card(one)))));
    if (q.t === 'order') return h('div.dbz__cartas', h('ul', mixed(q.items, q.id).map((one) => h('li', card(one)))));
    if (q.t === 'write') return h('p.dbz__hueco', { aria: { label: 'La respuesta se escribe' } }, h('i'));
    return null;
  }
  function Question({ question: q, trick }) {
    const map = q.t === 'tap' ? MapThumb(q, { size: 'lg', names: q.names, ...(open && { correct: zonesOf(q) }) }) : null, picture = q.image ? Picture(q.image) : map;
    const sound = q.sound?.src ? ListenButton({ src: q.sound.src, name: open ? q.say : undefined }) : null;
    const paper = h('div.dbz__papel', { class: [`es-${sizeOf(q.q)}`, picture && 'con-dibujo'] }, picture ? h('div.dbz__dibujo', picture) : null, h('div.dbz__texto', h('p', q.q), sound));
    if (open) showCredits(paper);
    const simple = q.t === 'truefalse' || (q.o ?? []).length > 0;
    let answer = simple && open ? grid : before(q);
    if (open && !simple) {
      const { lines } = questionLines(q, { size: 'lg' });
      answer = h('div.dbz__buena', isHands(q) ? HandsThumb(q, { answer: q.t === 'clock' ? [q.a].flat()[0] : q.solution?.way ?? q.a, kind: 'ok', size: 'lg' }) : null, h('ul', { class: { 'son-varias': lines.length > 2 } }, lines.filter((line) => (line.good && line.tag !== 'También vale') || q.t === 'match' || q.t === 'order').map((line) => h('li', line.mark, line.body))));
    }
    return [paper, answer, open && trick ? h('p.dbz__porque', { class: `es-${sizeOf(trick)}` }, trick) : null];
  }
  function Sum({ op, steps, trick }) {
    const spoken = /\p{L}/u.test(op.text) && 'con-letras';            // «La mitad de 62» se parte en dos renglones; «245 + 387», no
    if (!open) return h('div.dbz__papel.es-cuenta', { class: spoken }, h('p', op.text));
    const lines = steps?.lines ?? (trick ? [trick] : []);
    return h('div.dbz__truco', { class: { 'sin-pasos': !lines.length } },
      h('div.dbz__papel.es-pasos', { class: spoken }, h('p.dbz__op', op.text, ' = ', h('b', String(op.result))), steps ? bloquesEl(steps) : null),
      lines.length ? h('ol.dbz__lineas', lines.map((line, i) => { const [lead, strong] = stepParts(line); return h('li', lines.length > 1 ? h('i', { aria: { hidden: 'true' } }, String(i + 1)) : null, h('span', lead, strong ? h('b', { class: { 'es-junta': strong.includes('=') } }, strong) : null)); })) : null);
  }
  function Word({ word }) {
    const letters = [...word.answer];
    return [h('div.dbz__papel', { class: `es-${sizeOf(word.clue)}` }, h('div.dbz__texto', h('p', word.clue))),
      h('ol.dbz__letras', { style: { '--n': letters.length }, aria: { label: open ? word.answer : `Una palabra de ${letters.length} letras` } }, letters.map((letter) => h('li', { class: { 'es-hueco': !open && letter !== ' ', 'es-espacio': letter === ' ' }, aria: { hidden: 'true' } }, open ? letter : '')))];
  }

  /* ───────── pasar de una a otra ───────── */
  const isLast = () => at === items.length - 1;
  function paint({ focus = true } = {}) {
    const item = items[at];
    dots.hidden = items.length < 2;
    dots.setAttribute('aria-label', `${at + 1} de ${items.length}`);
    mount(dots, items.map((_, i) => h('li', { class: { 'es-ya': i === at }, aria: { current: i === at ? 'step' : null } }, h('button', { type: 'button', aria: { label: `Ir a la ${i + 1}` }, 'on:click': () => go(i) }, String(i + 1)))));
    stage.className = `dbz__centro es-${item.type}${open ? ' es-abierta' : ''}`;
    mount(stage, item.type === 'question' ? Question(item) : item.type === 'calc' ? Sum(item) : Word(item));
    const main = open ? (isLast() ? Button({ label: 'Volver a la clase', icon: 'check', dataset: { act: 'acabar' }, onClick: leave }) : Button({ label: 'La siguiente', iconRight: 'siguiente', dataset: { act: 'siguiente' }, onClick: next })) : Button({ label: 'Ver la respuesta', icon: 'ojo', dataset: { act: 'respuesta' }, onClick: () => reveal() });
    mount(foot, open && item.hasSimilar ? Button({ label: 'Otra parecida', icon: 'recargar', variant: 'secondary', dataset: { act: 'parecida' }, onClick: similar }) : null, main);
    mount(report, open && item.question ? ReportButton({ ctx, questionId: item.question.id, packId: item.question.packId, compact: true, onlyTeacher: true }) : null);
    fit();
    if (focus) main.focus({ preventScroll: true });
  }
  function reveal(chosen = null) {
    if (open || !items.length) return;
    open = true;
    paint();
    const { question } = items[at];
    grid?.reveal({ correct: question?.a, chosen, sound: false });
    fit();                                                         // al enseñar la buena salen también los nombres de los dibujos
    fx.stagger([...stage.children].slice(1), { step: 80 });
  }
  function go(i) { at = i; open = false; grid = null; paint(); fx.stagger([...stage.children], { step: 60 }); }
  function next() { if (!isLast()) go(at + 1); }
  async function similar() {
    if (busy) return;
    busy = true;
    const { question, op } = items[at], id = question?.id;
    try {
      const { item } = await ctx.api.post('/assignments/board/similar', { groupId, ...(op ? { op } : { id }) });
      if (!item || item.question?.id === last) { items[at] = { ...items[at], hasSimilar: false }; toast.info('No hay más parecidas. Vamos con la siguiente.', { id: 'dbz-parecida' }); paint(); return; }
      last = id ?? null;                                            // que no vuelva a la que se acaba de ver
      items[at] = item; go(at);
    } catch (e) { if (e.name !== 'AbortError') toast.error(ctx.api.messageOf(e), { id: 'dbz-parecida' }); } finally { busy = false; }
  }
  const forward = () => { if (!items.length) return false; if (!open) reveal(); else next(); return true; };
  function back() { if (!items.length) return false; if (open) { open = false; grid = null; paint(); } else if (at) go(at - 1); return true; }

  /* ───────── carga ───────── */
  function paintSky() {
    const { width: w, height: hh } = el.getBoundingClientRect();
    if (w && hh) sky.replaceChildren(escenaEl({ w, h: hh, paradas: [], ahora: 9, arriba: 0, abajo: 0, fijo: { x: -900, y: 0, s: 1 } }).el);
  }
  const Empty = (title, text, action = null) => { stage.className = 'dbz__centro es-vacia'; mount(stage, EmptyState({ guide: 'lumi', kind: 'resultados', size: 190, title, text, action: action ?? Button({ label: 'Volver a la clase', icon: 'clase', dataset: { act: 'volver' }, onClick: leave }) })); mount(foot); stage.querySelector('button')?.focus({ preventScroll: true }); };
  async function load() {
    try {
      const got = await ctx.api.get(`/assignments/${aid}/board${say}`, { signal: ctx.signal });
      ({ items } = got); groupId = got.groupId;
      if (items.length) paint(); else Empty('Todavía no hay preguntas que repasar juntos.', 'Salen cuando las han contestado 5 personas o más y a 3 se les han resistido.');
    } catch (e) {
      if (e.name === 'AbortError') return;
      if (e.status === 404) Empty('Estos deberes ya no están', 'Puede que se hayan borrado.'); else Empty('No hemos podido cargar esto', ctx.api.messageOf(e), Button({ label: 'Reintentar', icon: 'recargar', onClick: load }));
    }
  }
  ctx.keys({ Escape: leave, ArrowRight: forward, ArrowDown: forward, PageDown: forward, ArrowLeft: back, ArrowUp: back, PageUp: back, ' ': (ev) => (ev.target?.closest?.('button, a') ? false : forward()) });
  const watch = new ResizeObserver(() => { paintSky(); fit(); }); watch.observe(el); ctx.onCleanup(() => watch.disconnect());
  load();
  return { el };
}
