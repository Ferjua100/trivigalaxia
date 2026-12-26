// TriviGalaxia — LOS DEBERES (docs/DEBERES.md §15): #/deberes, la agenda, y #/deberes/:id, el camino de islas con el fin de cada parada, el mensaje
// y el cofre. Sirven a los tres juegos. Se contestan en la partida (views/partida.js) y en el crucigrama (views/cruci-partida.js), que vuelven aquí
// con ?fin=1. Los datos y las órdenes, en deberes/datos.js; las frases, en deberes/textos.js.
//
//   ?fin=1        acaba de terminar una parada o un repaso (el final viaja en sessionStorage, y aguanta una recarga)
//   ?ver=mensaje  el mensaje de su profe · ?ver=cofre  el cofre y el final

import { h, useCss } from '/js/core/dom.js';
import { Skeleton } from '/js/ui/index.js';
import { control } from '/js/core/control.js';
import { Agenda } from './deberes/agenda.js';
import { Camino } from './deberes/camino.js';
import { Cofre } from './deberes/cofre.js';
import { Aviso } from './deberes/comun.js';
import { cached, dropFinish, keepChest, loadCard, now, playFix, playStop, readFinish } from './deberes/datos.js';
import { Fin, FinRepaso } from './deberes/fin.js';
import { Mensaje } from './deberes/mensaje.js';
import { Premios, rest } from './deberes/premios.js';
import { FAILED, GONE } from './deberes/textos.js';

export default async function (ctx) {
  await Promise.all([useCss('/css/views/deberes.css'), useCss('/css/nota.css')]);
  return ctx.params.id === undefined ? agendaView(ctx) : pathView(ctx, Number(ctx.params.id));
}

function agendaView(ctx) {
  const agenda = Agenda(ctx, { head: true });
  agenda.load();
  return { el: h('div.view--wide.dbr-vista', agenda.el) };
}

function pathView(ctx, id) {
  const root = h('div.dbr-todo'), said = h('p.sr-only', { role: 'status' });
  let screen = null, data = null, offKeys = null, shown = false, final = ctx.query.fin ? readFinish(ctx, id) : null;
  let entered = null;                                  // la última pantalla que ya ha saludado
  if (final?.finish.chest === 'wood') keepChest(ctx, id);           // si cierra ahora, le espera en el camino
  const toAgenda = () => ctx.navigate('/deberes');
  const premios = final ? Premios(ctx, final) : null;
  /** Lo que se haga desde un final: primero, los premios que falten por ver y, si toca, el descanso. */
  const after = (fn) => async () => { await premios?.show(); await rest(ctx); if (ctx.signal.aborted) return undefined; dropFinish(); return fn(); };

  function show(next) {
    ctx.tts.cancel(); offKeys?.();
    const first = !screen;
    screen = next;
    root.replaceChildren(next.el, said);
    offKeys = next.keys ? ctx.keys(next.keys) : null;
    said.textContent = '';
    if (!shown) return;
    if (!first) root.querySelector('[data-autofocus]')?.focus({ preventScroll: true });
    enter();
  }
  function enter() {
    if (!screen || entered === screen) return;
    entered = screen;
    screen.enter?.();
    // un solo anuncio al acabar (§18)
    if (screen?.announce) ctx.timeout(() => { said.textContent = screen?.announce ?? ''; }, 200);
    if (premios) ctx.timeout(() => { premios.show(); }, 1800);
  }

  /* ───────── las pantallas ───────── */
  const stop = (x) => playStop(ctx, x, { id });
  const fix = () => playFix(ctx, id);
  function path({ practice = false } = {}) {
    dropFinish();
    show(Camino(ctx, data.card, { today: data.today, now: now(), cards: cached(ctx)?.cards, practice, onStop: stop, onChest: () => chest(), onFix: fix, onMessage: message, onBack: toAgenda }));
  }
  const message = () => show(Mensaje(ctx, data.card, { onDone: () => path() }));
  function chest({ finish = null, looked = false } = {}) {
    show(Cofre(ctx, data.card, { today: data.today, finish, looked, onFix: fix, onBack: after(toAgenda), onPath: () => path({ practice: true }) }));
  }
  function end() {
    const { finish, review } = final;
    if (review && !(finish.chest && finish.chest !== 'look')) return show(FinRepaso(ctx, { fixed: finish.right, total: finish.total, id }, { review: control.modeOn('review'), onBack: after(toAgenda) }));
    if (review) return chest({ finish, looked: true });
    return show(Fin(ctx, final, {
      stop: data?.card.stops.find((x) => x.status === 'done' && x.kind === final.kind && x.label === final.label),
      onNext: after(() => playStop(ctx, { id: finish.next.taskId, kind: finish.next.kind, status: 'todo' }, { id, replace: true })),
      onLater: after(toAgenda),
      onChest: async () => { await premios?.show(); return ctx.signal.aborted ? undefined : (data ? chest({ finish }) : ctx.navigate(`/deberes/${id}`, { query: { ver: 'cofre' }, force: true })); },
    }));
  }

  async function load() {
    try { data = await loadCard(ctx, id); }
    catch (e) {
      if (e?.name === 'AbortError' || ctx.signal.aborted) return;
      if (final) { data = null; return end(); }                    // sin conexión, el final se ve igual
      const gone = e?.status === 404;
      show({ el: h('section.dbr-camino.es-aviso', Aviso(gone ? { title: null, text: e.message || GONE, label: 'Ver mis deberes', icon: 'mochila', onClick: () => ctx.navigate('/deberes', { replace: true }) } : { mood: 'think', title: FAILED.title, label: FAILED.button, icon: 'recargar', onClick: load })), keys: { Escape: toAgenda } });
      root.querySelector('[data-autofocus]')?.focus({ preventScroll: true });
      return undefined;
    }
    if (ctx.signal.aborted) return undefined;
    ctx.setTitle(data.card.title);
    if (final) return end();
    if (ctx.query.ver === 'mensaje' && data.card.messageText) return message();
    if (ctx.query.ver === 'cofre' && data.card.status === 'done') return chest();
    return path();
  }

  root.append(h('section.dbr-camino.es-cargando', { aria: { busy: 'true', label: 'Cargando tus deberes' } }, Skeleton({ variant: 'block', height: '4rem' }), Skeleton({ variant: 'block', height: '12rem' })));
  const ready = load();
  ctx.onCleanup(() => offKeys?.());
  return { el: root, onShow() { shown = true; ready.then(() => { if (ctx.signal.aborted || !screen) return; offKeys?.(); offKeys = screen.keys ? ctx.keys(screen.keys) : null; if (!root.contains(document.activeElement)) root.querySelector('[data-autofocus]')?.focus({ preventScroll: true }); enter(); }); } };
}
