// TriviGalaxia — #/repaso · REPASO DE LAS PREGUNTAS QUE SE TE RESISTIERON
//
// Cuántas preguntas tienes para repasar (total y por planeta), cómo funciona (salen de la lista al acertarlas dos
// veces seguidas) y botón para empezar: todas o las de un planeta. Estado vacío alegre.
// Datos: GET /api/review (+ GET /api/packs para el arte de los planetas). Lanza con startGame({ mode: 'review' }).
//
//   .rp
//     ScreenHeader
//     .rp__layout
//       .rp__main   Stage (Lumi + número + «¡Repasar todo!») · .rp-steps (cómo funciona)
//       .rp__side   Panel «Por planetas» (o «Por temas», si hay fallos de algún paquete de profe)

import '/js/core/stale.js?e=2';   // siempre la primera: recarga las pestañas que se quedaron con una versión anterior
import { h, mount, useCss, fx, countUp, fmtNumber } from '/js/core/dom.js';
import { ScreenHeader, Stage, Panel, Button, PlayButton, Chip, Skeleton, RestingState, artIcon } from '/js/ui/index.js';
import { createMascot, icon } from '/js/art/index.js';
import { startGame } from '/js/core/launch.js';
import { control, onControl } from '/js/core/control.js';
import { planetArt, packById, shortName, errorState, softGet, pl, topicWord } from '/js/views/modos/comun.js';

export default async function view(ctx) {
  await Promise.all([useCss('/css/views/modos-comun.css'), useCss('/css/views/repaso.css')]);
  ctx.setTitle('Repaso');
  const from = '/repaso';

  const layout = h('div.rp__layout');
  const el = h('section.view--wide.rp',
    ScreenHeader({ title: 'Repaso', icon: 'cerebro', subtitle: 'Las preguntas que se te resistieron', back: '/jugar' }),
    layout);

  let lumi = null;
  ctx.onCleanup(() => lumi?.destroy());
  let busy = false;

  /** Lanza una partida de repaso (todas o un planeta). Un solo lanzamiento a la vez. */
  async function lanzar(packId = null) {
    if (busy) return;
    busy = true; el.classList.add('is-busy');
    try {
      const ok = await startGame(ctx, packId ? { mode: 'review', packIds: [packId] } : { mode: 'review' }, { from });
      if (!ok && !ctx.signal.aborted) load({ silent: true });
    } finally { busy = false; el.classList.remove('is-busy'); }
  }

  function steps(n) {
    const paso = (num, ic, title, text) => h('li.rp-step', h('span.rp-step__num', { aria: { hidden: 'true' } }, String(num)), h('span.rp-step__icon', { aria: { hidden: 'true' } }, icon(ic, { size: null })),
      h('span.rp-step__text', h('b', title), h('span', text)));
    return h('section.rp-how', { aria: { label: 'Cómo funciona el repaso' } },
      h('h2.rp-how__title', artIcon('info'), '¿Cómo funciona?'),
      h('ol.rp-steps',
        paso(1, 'cerebro', 'Lumi las guarda', 'Si una pregunta se te resiste en cualquier partida, se apunta aquí.'),
        paso(2, 'recargar', 'Las vuelves a intentar', 'En el repaso te salen otra vez, con su explicación.'),
        paso(3, 'check', `Acierta ${n} veces seguidas`, '¡Y la pregunta sale de la lista para siempre!')));
  }

  function hero(r) {
    lumi?.destroy();
    lumi = createMascot({ size: 150, mood: 'think', bubble: 'top' });
    const num = h('span.rp-hero__num', '0');
    const planetas = r.byPack.length;
    const temas = topicWord(r.byPack.map((b) => b.packId));
    const sub = r.pending > r.questionsPerGame
      ? `${r.questionsPerGame} preguntas al azar de tu lista`
      : `${r.questionsPerGame} ${pl(r.questionsPerGame, 'pregunta', 'preguntas')} · ${planetas} ${temas}`;
    const jugar = PlayButton({ label: planetas > 1 ? '¡Repasar todo!' : '¡A repasar!', sub, block: true, icon: 'cerebro', attrs: { 'data-autofocus': '' }, onClick: () => lanzar() });
    const st = Stage({ class: 'rp-hero', tone: 'aurora', aria: { label: 'Tu repaso' } },
      h('div.rp-hero__lumi', lumi.el),
      h('div.rp-hero__text',
        h('p.rp-hero__count', { aria: { label: `Tienes ${r.pending} ${pl(r.pending, 'pregunta', 'preguntas')} para repasar` } }, num, h('span.rp-hero__unit', { aria: { hidden: 'true' } }, pl(r.pending, 'pregunta', 'preguntas'), h('br'), 'para repasar')),
        h('p.rp-hero__msg', 'Fallar es parte de aprender. ¡Esta vez seguro que puedes con ellas!'),
        h('div.rp-hero__chips', Chip({ icon: 'estrella', label: 'Ganas experiencia' }), Chip({ icon: '50-50', label: 'Puedes usar comodines' }))),
      h('div.rp-hero__go', jugar));
    ctx.timeout(() => { countUp(num, 0, r.pending, 700); }, 250);
    ctx.timeout(() => lumi?.setMood('point', 2600), 1600);
    return st;
  }

  function packList(r, packs) {
    const rows = r.byPack.map((b) => {
      const pack = b.custom ? b : packById(packs, b.packId);       // los de un profe traen su propio aspecto
      const row = h('button.rp-pack', { type: 'button', dataset: { pack: b.packId }, aria: { label: `Repasar ${b.name}: ${b.count} ${pl(b.count, 'pregunta', 'preguntas')}` },
        'on:click': () => { ctx.sfx.play('click'); lanzar(b.packId); } },
      h('span.rp-pack__art', planetArt(pack)),
      h('span.rp-pack__text', h('span.rp-pack__name', shortName(b.name)), pack?.subject || b.custom ? h('span.rp-pack__sub', b.custom ? 'De tu profe' : pack.subject) : null),
      h('span.rp-pack__count', h('b', fmtNumber(b.count)), pl(b.count, 'pregunta', 'preguntas')),
      h('span.rp-pack__go', { aria: { hidden: 'true' } }, icon('jugar', { size: null })));
      return h('li', row);
    });
    const mezcla = r.byPack.some((b) => b.custom);
    return Panel({ title: mezcla ? 'Por temas' : 'Por planetas', icon: 'planeta', pad: 'sm', class: 'rp-packs', actions: Chip({ label: `${r.byPack.length} ${topicWord(r.byPack.map((b) => b.packId))}` }) },
      h('p.rp-packs__hint', `Toca un ${mezcla ? 'tema' : 'planeta'} para repasar solo sus preguntas.`),
      h('ul.rp-packs__list', rows));
  }

  function empty(r) {
    lumi?.destroy();
    lumi = createMascot({ size: 190, mood: 'celebrate' });
    ctx.timeout(() => lumi?.setMood('happy'), 2600);
    const st = Stage({ class: 'rp-empty', tone: 'aurora', pad: 'lg' },
      h('div.rp-empty__lumi', lumi.el),
      h('h2.rp-empty__title', '¡No tienes nada que repasar!'),
      h('p.rp-empty__text', 'Tu lista está limpia. Cuando una pregunta se te resista, Lumi la guardará aquí para que la practiques con calma.'),
      h('div.rp-empty__actions',
        Button({ label: '¡A jugar!', icon: 'jugar', size: 'lg', href: '#/jugar', attrs: { 'data-autofocus': '' } }),
        control.modeOn('adventure') ? Button({ label: 'Ir a la Campaña', icon: 'aventura', size: 'lg', variant: 'secondary', href: '#/aventura' }) : null));
    mount(layout, h('div.rp__full', st, steps(r.clearStreak ?? 2)));
    fx.stagger([st, ...layout.querySelectorAll('.rp-step')], { step: 80 });
    if (ctx.particles && !silentPaint) ctx.timeout(() => { if (el.isConnected) ctx.particles.confetti({ count: 60 }); ctx.sfx.play('pop'); }, 350);
  }

  function skeleton() {
    mount(layout,
      h('div.rp__main', Skeleton({ variant: 'card', height: '15rem' }), Skeleton({ variant: 'card', height: '8rem' })),
      h('aside.rp__side', Skeleton({ variant: 'card', height: '20rem' })));
  }

  let silentPaint = false;
  function paint(r, packs) {
    el.classList.toggle('rp--empty', !r.pending);
    if (!r.pending) { empty(r); return; }
    const a = hero(r), b = steps(r.clearStreak ?? 2), c = packList(r, packs);
    mount(layout, h('div.rp__main', a, b), h('aside.rp__side', c));
    if (!silentPaint) {
      fx.stagger([a, b, c], { step: 80 });
      fx.stagger([...c.querySelectorAll('.rp-pack')], { step: 50, delay: 200 });
      el.querySelector('[data-autofocus]')?.focus({ preventScroll: true });
    }
  }

  let loadN = 0;
  async function load({ silent = false } = {}) {
    const n = ++loadN;
    if (!control.modeOn('review')) {        // apagado por el profe: las preguntas siguen guardadas
      mount(layout, h('div.rp__full', RestingState(ctx, { title: 'El Repaso está descansando', text: 'Tu profe lo ha apagado por ahora. Lumi sigue guardando tus preguntas para cuando vuelva.' })));
      return;
    }
    if (!silent) skeleton();
    try {
      const [r, p] = await Promise.all([ctx.api.get('/review', { signal: ctx.signal }), softGet(ctx, '/packs')]);
      if (ctx.signal.aborted || n !== loadN) return;
      silentPaint = silent;
      paint(r, p?.packs ?? []);
    } catch (e) {
      if (e.name === 'AbortError' || ctx.signal.aborted || n !== loadN || silent) return;
      mount(layout, h('div.rp__full', errorState(ctx, e, () => load(), { title: e.isNetwork ? 'No hay conexión con la galaxia' : 'No hemos podido abrir tu repaso' })));
    }
  }
  load();
  onControl(ctx, () => load());

  ctx.keys({ Escape: () => ctx.back('/jugar') });
  return { el };
}
