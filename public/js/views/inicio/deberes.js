// TriviGalaxia — INICIO · el recuadro de los deberes (docs/DEBERES.md §15.1 y docs/CLASES.md §5): en el portal, el inicio del Trivial, el de
// Crucigramas y el de Clásicos.
//
//   const deberes = HomeworkStrip(ctx, { onChange: (visible) => … });
//   main.append(deberes.el);  deberes.load();  deberes.paint();      // load: GET /assignments/mine · paint: con los avisos de /api/me
//   deberes.tells(notices.soloGame)                                  // ¿habla de esos deberes a medias? (entonces sobra «a medias» en otro sitio)
//
// Solo sale si el jugador está en alguna clase. Se recuerda en el dispositivo (por jugador) para pintarlo desde el primer momento y que la
// pantalla no dé un salto cuando llega la respuesta. Lleva siempre su cara y su nombre: en casa la tableta es de varios.
// Lo que dice y adónde lleva lo decide stripOf() (deberes/textos.js).

import { h, useCss } from '/js/core/dom.js';
import { avatarEl, chestEl } from '/js/art/index.js';
import { paradaEl, tipoDe } from '/js/art/deberes.js';
import { sfx } from '/js/audio/sfx.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { cachedMine, loadMine } from '../mis-clases/alumno-comun.js';
import { cardOfHomework, todayHere } from '../deberes/agenda.js';
import { cached, go, load as loadDeberes, now, openCard, pathOf } from '../deberes/datos.js';
import { nextStop, stripOf } from '../deberes/textos.js';

/** El recuadro nace en la hoja de Inicio y se viste en la de los deberes: en Clásicos o en Crucigramas puede no estar ninguna. La vista espera a esto. */
export const homeworkCss = () => Promise.all([useCss('/css/views/inicio.css'), useCss('/css/views/deberes.css')]);

const KEY = 'tg:inicio:clase';      // ids de jugadores de este dispositivo que están en una clase
const members = () => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; } };
function remember(uid, inClass) {
  try { localStorage.setItem(KEY, JSON.stringify([...members().filter((id) => id !== uid), ...(inClass ? [uid] : [])].slice(-20))); } catch { /* modo privado */ }
}

export function HomeworkStrip(ctx, { onChange } = {}) {
  const me0 = ctx.session.me, uid = me0?.id;
  let data = cached(ctx), inClass = data?.cards.length ? true : cachedMine(ctx) ? cachedMine(ctx).groups.length > 0 : null, strip = null, busy = false;
  homeworkCss();
  const title = h('strong'), sub = h('span'), button = h('span.dbr-recuadro__ir', { aria: { hidden: 'true' } }), face = h('span.dbr-recuadro__cara', { aria: { hidden: 'true' } }), art = h('span.dbr-recuadro__isla', { aria: { hidden: 'true' }, hidden: true });
  const el = h('a.inicio-hw.dbr-recuadro', { href: '#/deberes', hidden: true, 'data-focus-key': 'inicio-deberes', 'on:click': open },
    art, h('span.dbr-recuadro__yo', face, h('small', me0?.username ?? '')), h('span.inicio-hw__text', title, sub), button);

  /** «Seguir», justo donde se quedó; lo demás, al camino, al mensaje o a la agenda. */
  async function open(ev) {
    if (ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
    ev.preventDefault();
    if (busy) return;
    busy = true; sfx.play('click');
    try {
      if (strip?.to === 'play') { if (!(await openCard(ctx, strip.card))) load().catch(() => {}); }
      else if (strip?.to === 'path' || strip?.to === 'message') await go(ctx, pathOf(strip.card.id), strip.to === 'message' ? { query: { ver: 'mensaje' } } : undefined);
      else await go(ctx, '/deberes');
    } finally { busy = false; }
  }

  function paint() {
    const me = ctx.session.me, notices = ctx.store.get('meta')?.notices ?? {}, pending = Number(notices.homeworkPending) || 0;
    const visible = !!me && !me.isTeacher && (inClass ?? (pending > 0 || members().includes(uid)));
    if (visible === el.hidden) { el.hidden = !visible; onChange?.(visible); }
    if (!visible) return;
    strip = data ? stripOf(data.cards, { name: me.username, today: data.today, now: now() }) : null;
    // mientras llegan, solo se sabe cuántos hay
    title.textContent = strip?.title ?? (pending > 1 ? `Tienes ${pending} deberes` : pending ? 'Tienes deberes' : 'Tus deberes');
    sub.textContent = strip?.sub ?? '';
    button.textContent = strip ? strip.button ?? '' : 'Ver'; button.hidden = !button.textContent;
    el.classList.toggle('has-work', strip ? strip.kind !== 'none' : pending > 0);
    el.setAttribute('aria-label', [me.username, title.textContent, sub.textContent, strip?.button].filter(Boolean).join('. '));
    el.href = strip?.to === 'path' || strip?.to === 'play' ? `#${pathOf(strip.card.kind === 'path' ? strip.card.id : '')}`.replace(/\/$/, '') : '#/deberes';
    // En 1.º y 2.º aún se lee poco: la tarjeta es grande, con la isla que toca y el cofre que espera
    const big = Number(me.grade) >= 1 && me.grade <= 2 && strip?.card?.kind === 'path' && strip.to !== 'message', stop = big ? nextStop(strip.card) : null, key = stop ? `${stop.id}` : '';
    el.classList.toggle('es-grande', !!stop); art.hidden = !stop;
    if (stop && art.dataset.parada !== key) { art.dataset.parada = key; art.replaceChildren(paradaEl(tipoDe(stop)), h('i'), chestEl('gold', { size: null, open: false, animated: false })); }
    if (!face.firstChild) face.append(avatarEl(me.equipped?.avatar, { size: null }));
  }

  async function load() {
    if (ctx.session.me?.isTeacher) return;
    let fresh = null;
    try { fresh = await loadDeberes(ctx); } catch (e) { if (e?.name === 'AbortError') throw e; }
    if (fresh?.cards.length) { data = fresh; inClass = true; }
    else {
      // sin deberes no se sabe si está en una clase; y si lo nuevo no contesta, los de antes no pueden dejar de verse
      const mine = await loadMine(ctx);
      inClass = mine.groups.length > 0;
      data = fresh ?? { today: todayHere(), cards: mine.homework.map(cardOfHomework), globes: [], notice: null };
    }
    remember(uid, inClass);
    paint();
  }
  for (const type of ['homework_new', 'assignment_new', 'assignment_feedback']) ctx.onCleanup(rc.on(type, () => ctx.timeout(() => load().catch(() => {}), type === 'homework_new' ? 0 : Math.random() * 5000)));     // les llega a la vez a toda la clase
  const about = (solo, card) => !!card && (card.kind === 'path' ? card.id === solo?.assignmentId : card.id === solo?.homeworkId);
  return { el, paint, load, tells: (solo) => !el.hidden && about(solo, strip?.card) };
}
