// Clásicos · AJEDREZ · LOS RETOS · #/ajedrez/retos/:kind (docs/AJEDREZ.md §13): «Mate en una» (mate) y «Cómetela sin peligro» (cometela), 30 de cada, en tandas de 10.
//
// Todos abiertos. Se empieza por el primero sin hacer; al recargar, por donde se iba. Acertar guarda el reto; el premio lo dice el servidor.
//   PUZZLES                    qué es cada clase
//   puzzleStep(kind, puzzle)   el reto, como un paso de aprender.js, con su frase
import { h, mount } from '/js/core/dom.js';
import { Button, iconNode, openModal } from '/js/ui/index.js';
import { onControl } from '/js/core/control.js';
import { openStep } from '/shared/clasicos/ajedrez/aprender.js';
import { Exercise, keepSending, saveLearned } from './escuela.js';
import { failed, showPrize } from './leccion.js';
import { chessContent, chessCss, chessMe, chessOn, resting } from './portal.js';
import { volver } from '../clasicos/volver.js';

const HOME = '/ajedrez/aprender', BATCH = ['Primera tanda', 'Segunda tanda', 'Tercera tanda'];
export const PUZZLES = Object.freeze({ mate: { name: 'Mate en una', step: 'mate', say: (w) => `Juegan ${w ? 'blancas' : 'negras'}. Mate en una.` }, cometela: { name: 'Cómetela sin peligro', step: 'take', say: () => 'Come algo sin que te coman.' } });
export function puzzleStep(kind, puzzle) {
  const step = { ...puzzle, kind: PUZZLES[kind].step };
  return { step, head: PUZZLES[kind].say(openStep(step).pos.turn === 'w') };
}

export default async function view(ctx) {
  const kind = ctx.params.kind, what = PUZZLES[kind], root = h('section.view--full.le-sitio'), back = () => { volver(ctx, HOME); };
  if (!what) { ctx.navigate(HOME, { replace: true }); return root; }
  await chessCss();
  if (!chessOn()) return resting(ctx);
  ctx.setTitle(what.name);
  const KEY = `tg:ajedrez:reto:${ctx.session.me?.id}:${kind}`;
  let ex = null, list = [], size = 10, done = new Set(), at = 0;
  const kept = () => { try { return list.findIndex((x) => x.id === sessionStorage.getItem(KEY)); } catch { return -1; } };
  const bar = h('div.le-pasos', { role: 'img' });

  async function load() {
    mount(root, h('p.cla-cargando', { role: 'status' }, 'Un momento…'));
    try {
      const [book, mine] = await Promise.all([chessContent(ctx), chessMe(ctx).catch((e) => { if (e?.name === 'AbortError') throw e; return { learned: [] }; })]);
      list = book[kind]; size = book.batch; done = new Set(mine.learned);
    } catch (e) { if (e?.name !== 'AbortError') mount(root, failed(back, load, 'No se han podido cargar los retos')); return; }
    ex = Exercise(ctx, { title: what.name, sub: '', back, backLabel: 'Volver a aprender', quiet: true, onSolved: solved });
    ex.top.append(bar, Button({ label: 'Elegir', size: 'sm', variant: 'ghost', class: 'le-elegir', ariaLabel: 'Elegir otro reto', dataset: { act: 'elegir' }, onClick: choose }));
    mount(root, ex.el);
    const first = list.findIndex((x) => !done.has(x.id)), was = kept();
    go(was >= 0 ? was : Math.max(0, first));
  }
  const paintBar = () => {
    const from = Math.floor(at / size) * size, tanda = list.slice(from, from + size);
    bar.setAttribute('aria-label', `Reto ${at - from + 1} de ${tanda.length}. Hechos en esta tanda: ${tanda.filter((x) => done.has(x.id)).length}`);
    mount(bar, tanda.map((x, i) => h('i', { class: { 'es-hecho': done.has(x.id), 'es-este': from + i === at } })));
  };
  function go(i, focus = false) {
    at = i;
    try { sessionStorage.setItem(KEY, list[i].id); } catch { /* modo privado */ }
    const { step, head } = puzzleStep(kind, list[i]);
    ex.setTitle(what.name, `${BATCH[Math.floor(i / size)] ?? `Tanda ${Math.floor(i / size) + 1}`} · ${(i % size) + 1} de ${size}`);
    paintBar(); ex.open(step, { head, text: '' });
    if (focus) ex.toBoard();
  }
  function solved(answers) {
    const one = list[at];
    done.add(one.id); paintBar(); ex.free();
    const save = () => saveLearned(ctx, one.id, [answers]).then((r) => { if (!ctx.signal.aborted && list[at] === one && ex?.status === 'done') showPrize(ctx, r, ex.extra, { again: save }); });
    save();
    const next = [...list.keys()].map((k) => (at + 1 + k) % list.length).find((k) => !done.has(list[k].id)), all = next === undefined, batch = all || Math.floor(next / size) !== Math.floor(at / size);
    if (all || (batch && next > at)) ctx.timeout(() => { if (list[at] === one && ex?.status === 'done') ex.say(all ? '¡Los tienes todos!' : '¡Tanda completa!', one.done, { mood: 'celebrate', kind: 'es-bien', speak: false }); }, 1600);
    return [all ? Button({ label: 'Volver a aprender', icon: 'jugar', size: 'lg', shine: true, dataset: { act: 'fin' }, onClick: back }) : Button({ label: 'El siguiente', icon: 'jugar', size: 'lg', shine: true, dataset: { act: 'siguiente' }, onClick: () => { ctx.sfx.play('click'); go(next, true); } })];
  }
  /** Todos a la vista, para ir al que se quiera. */
  function choose() {
    const m = openModal({ title: what.name, size: 'md', content: h('div.le-lista', Array.from({ length: Math.ceil(list.length / size) }, (_, t) => h('section', h('h3', BATCH[t] ?? `Tanda ${t + 1}`), h('ul', list.slice(t * size, (t + 1) * size).map((x, i) => {
      const k = t * size + i, ok = done.has(x.id);
      return h('li', h('button', { type: 'button', class: { 'es-hecho': ok, 'es-este': k === at }, aria: { label: `Reto ${k + 1}${ok ? ', hecho' : ''}`, current: k === at ? 'true' : undefined }, dataset: { reto: x.id }, 'on:click': () => { ctx.sfx.play('click'); m.closed.then(() => go(k, true)); m.close(); } }, h('b', String(k + 1)), ok ? iconNode('check') : null));
    }))))) });
    const drop = () => m.close();
    ctx.signal.addEventListener('abort', drop, { once: true }); m.closed.then(() => ctx.signal.removeEventListener('abort', drop));
  }
  load();
  keepSending(ctx, () => { if (ex?.extra.querySelector('.le-sinred')) mount(ex.extra, h('p.le-guardado', '¡Ya está guardado!')); });
  onControl(ctx, () => { if (!chessOn()) { ex?.destroy(); ex = null; mount(root, resting(ctx)); } });
  ctx.keys({ Escape: () => { if (ex?.onBoard()) return false; ctx.sfx.play('back'); back(); return undefined; } });
  return { el: root, destroy() { ex?.destroy(); } };
}
