// Clásicos · AJEDREZ · UNA LECCIÓN · #/ajedrez/leccion/:id (docs/AJEDREZ.md §13). Los pasos, uno detrás de otro; cada uno es un tablero en el que hacer algo.
//
// Al recargar se sigue por el mismo paso. El premio lo dice el servidor cuando contesta: hasta entonces no se enseñan monedas; y si no hay red, se dice que
// no se ha guardado y se puede seguir. Repetir una lección hecha no da más.
import { h, mount } from '/js/core/dom.js';
import { Button, RewardChips, showRewards } from '/js/ui/index.js';
import { onControl } from '/js/core/control.js';
import { Exercise, keepSending, saveLearned } from './escuela.js';
import { chessContent, chessCss, chessMe, chessOn, resting } from './portal.js';
import { volver } from '../clasicos/volver.js';

const HOME = '/ajedrez/aprender';
const lower = (t) => t[0].toLowerCase() + t.slice(1);

/** Lo que pone el servidor: las monedas aquí mismo; un nivel o un logro, en grande. */
export function showPrize(ctx, { saved, refused, first, rewards }, box, { quiet = false, again = null } = {}) {
  if (refused) { mount(box, h('p.le-sinred.es-no', h('b', 'No se ha podido guardar.'), ' Prueba a hacerlo otra vez.')); return; }
  if (!saved) { mount(box, h('p.le-sinred', h('b', 'No se ha guardado.'), ' Lo volvemos a intentar solos cuando haya conexión.'), again ? Button({ label: 'Guardar ahora', icon: 'recargar', size: 'sm', variant: 'info', dataset: { act: 'guardar' }, onClick: again }) : null); return; }
  if (!first) { mount(box); return; }
  const big = !quiet && ['levelUps', 'achievements', 'missions', 'items', 'chests', 'packs'].some((k) => rewards?.[k]?.length);
  mount(box, h('div.le-premio', h('span', 'Te llevas'), RewardChips(rewards)));
  ctx.sfx.play('coin');
  if (big) showRewards(rewards, { signal: ctx.signal });
}
/** Lo que se dice si no se pueden cargar las lecciones. */
export const failed = (home, retry, title = 'No se ha podido cargar') => h('div.cla-aviso', h('h1', title), h('p', 'Comprueba la conexión y prueba otra vez.'), h('div.cla-aviso__b', Button({ label: 'Volver', variant: 'ghost', size: 'lg', sound: 'back', onClick: home }), Button({ label: 'Reintentar', icon: 'recargar', size: 'lg', dataset: { act: 'reintentar' }, onClick: retry })));

export default async function view(ctx) {
  await chessCss();
  const root = h('section.view--full.le-sitio'), back = () => { volver(ctx, HOME); };
  if (!chessOn()) return resting(ctx);
  let ex = null, book, mine;
  const KEY = `tg:ajedrez:leccion:${ctx.session.me?.id}:${ctx.params.id}`;
  const kept = (steps) => { try { const x = JSON.parse(sessionStorage.getItem(KEY)); return Array.isArray(x) && x.length < steps ? x : []; } catch { return []; } };
  const keep = (answers) => { try { if (answers) sessionStorage.setItem(KEY, JSON.stringify(answers)); else sessionStorage.removeItem(KEY); } catch { /* modo privado */ } };

  async function load() {
    mount(root, h('p.cla-cargando', { role: 'status' }, 'Un momento…'));
    try { [book, mine] = await Promise.all([chessContent(ctx), chessMe(ctx).catch((e) => { if (e?.name === 'AbortError') throw e; return { learned: [] }; })]); } catch (e) { if (e?.name !== 'AbortError') mount(root, failed(back, load, 'No se ha podido cargar la lección')); return; }
    const i = book.lessons.findIndex((x) => x.id === ctx.params.id);
    if (i < 0) { ctx.navigate(HOME, { replace: true }); return; }
    play(i);
  }
  function play(i) {
    const lesson = book.lessons[i], total = lesson.steps.length, answers = kept(total);
    ctx.setTitle(`Lección ${i + 1}: ${lesson.title}`);
    const bar = h('div.le-pasos', { role: 'img' });
    const paintBar = (n) => { bar.setAttribute('aria-label', n >= total ? 'Lección terminada' : `Paso ${n + 1} de ${total}`); mount(bar, lesson.steps.map((_, k) => h('i', { class: { 'es-hecho': k < n, 'es-este': k === n } }))); };
    ex?.destroy();
    ex = Exercise(ctx, { title: lesson.title, sub: `Lección ${i + 1}`, back, backLabel: 'Volver a las lecciones', quiet: true, onSolved: (given) => {
      answers.push(given); paintBar(answers.length);
      if (answers.length < total) { keep(answers); return [Button({ label: 'Seguir', icon: 'jugar', size: 'lg', shine: true, dataset: { act: 'seguir' }, onClick: () => { ctx.sfx.play('click'); step(true); } })]; }
      keep(null);
      return finish();
    } });
    ex.top.append(bar); mount(root, ex.el);
    const step = (focus = false) => { const n = answers.length; paintBar(n); ex.open(lesson.steps[n]); if (focus) ex.toBoard(); };
    /** La última: se manda, y lo que conteste el servidor sale al momento de llegar. */
    function finish() {
      ex.free();
      const save = () => saveLearned(ctx, lesson.id, [...answers]).then((r) => { if (r.refused) mine.learned = mine.learned.filter((x) => x !== lesson.id); if (ctx.signal.aborted) return; showPrize(ctx, r, ex.extra, { again: save }); ex.inSight(); });
      const known = new Set([...mine.learned, lesson.id]), next = [...book.lessons.slice(i + 1), ...book.lessons.slice(0, i)].find((x) => !known.has(x.id));
      mine.learned = [...known]; save();
      ctx.timeout(() => ex.say(`¡Lección terminada!`, `${lesson.steps.at(-1).done ?? ''} ${known.size && !next ? '¡Ya tienes las 12!' : ''}`.trim(), { mood: 'celebrate', kind: 'es-bien', speak: false }), 0);
      return [next ? Button({ label: `Seguir: ${lower(next.title)}`, icon: 'jugar', size: 'lg', shine: true, dataset: { act: 'siguiente' }, onClick: () => ctx.navigate('/ajedrez/leccion/:id', { params: { id: next.id } }) })
        : Button({ label: 'Ver mi diploma', icon: 'trofeo', size: 'lg', shine: true, dataset: { act: 'diploma' }, onClick: () => ctx.navigate('/ajedrez/diploma') }),
      Button({ label: 'Repetirla', icon: 'recargar', variant: 'secondary', dataset: { act: 'repetir' }, onClick: () => { answers.length = 0; step(true); } })];
    }
    step();
  }
  load();
  keepSending(ctx, () => { if (ex && ex.extra.querySelector('.le-sinred:not(.es-no)')) mount(ex.extra, h('p.le-guardado', '¡Ya está guardado!')); });
  onControl(ctx, () => { if (!chessOn()) { ex?.destroy(); ex = null; mount(root, resting(ctx)); } });
  ctx.keys({ Escape: () => { if (ex?.onBoard()) return false; ctx.sfx.play('back'); back(); return undefined; } });
  return { el: root, destroy() { ex?.destroy(); } };
}
