// TriviGalaxia — LOS DEBERES · la agenda (docs/DEBERES.md §15.2). Está en #/deberes y, encima de la clase, en #/mis-clases.
//
//   const agenda = Agenda(ctx, { head: true });   agenda.el · agenda.load() · agenda.data
//
//   .dbr-ag
//     .dbr-ag__cab     el guía, «Tus deberes», su cara y su nombre, la voz
//     .dbr-ag__col     la que toca, en grande (.dbr-hoy) · el globo y los demás apartados, en una línea cada uno (.dbr-fila)
//     .dbr-ag__pie     qué ve el profe
//
// Una sola tarjeta grande con un solo botón grande. Lo de fecha pasada va siempre detrás. Los de antes salen con su tarjeta de siempre.

import { h, useCss } from '/js/core/dom.js';
import { Button, Skeleton, glyph } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { escenaEl, paradaEl, tipoDe } from '/js/art/deberes.js';
import { playPath } from '/js/core/games.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { DoneRow, HomeworkCard } from '../mis-clases/de-antes.js';
import { Aviso, Dice, Guia, Persona, VoiceButton, sobre } from './comun.js';
import { cached, go, load as fetchMine, openCard, pathOf, playFix, voice } from './datos.js';
import { Globo } from './globo.js';
import { EMPTY, FAILED, PAST_SHOWN, SEES, agendaOf, dueText, guideAgenda, leftText, minutesText, nextStop, pendingOf, realStops, titleIn, whenIs } from './textos.js';

/** Unos deberes de antes, en forma de tarjeta: por si /assignments/mine no contesta, que nunca dejen de verse. */
export const cardOfHomework = (hw) => ({ id: hw.id, kind: 'classic', title: hw.title, groupName: hw.groupName, dueDay: hw.dueDay, when: hw.overdue ? 'past' : undefined, minutes: 0, lastAt: null, closed: hw.closed, status: hw.status === 'done' ? 'done' : hw.status === 'started' ? 'half' : 'todo', stops: [], message: null, homework: hw });

/** El día de Madrid, por si el servidor no lo ha dicho. */
export const todayHere = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

export function Agenda(ctx, { head = true, colorOf = () => 'var(--accent)' } = {}) {
  let data = cached(ctx), painted = '', open = { done: false, past: false, old: false }, said = false;
  const el = h('div.dbr-ag', { class: { 'dbr-ag--clase': !head } });
  const css = Promise.all(['/css/views/deberes.css', '/css/views/mis-clases.css'].map(useCss));
  /** La voz de la agenda: la de cualquiera de sus tarjetas. */
  const voiceId = () => (data?.cards.find((card) => card.aloud) ?? data?.cards[0])?.id ?? null;
  const today = () => data.today, guideText = () => guideAgenda(data.cards, today());

  const openPath = (card, query) => go(ctx, pathOf(card.id), { query });
  async function play(card) {
    if (card.kind === 'path') return openPath(card);
    if (!(await openCard(ctx, card)) && !ctx.signal.aborted) load();       // los ha cerrado o borrado el profe: la lista se pone al día
    return undefined;
  }

  /* ───────── la que toca ───────── */
  function Big(card) {
    const title = titleIn(card, data.cards);
    if (card.kind === 'classic') return HomeworkCard({ ...card.homework, title }, { main: true, color: colorOf(card), onPlay: () => play(card) });
    const half = card.status === 'half', stops = realStops(card), cielo = h('div.dbr-hoy__cielo', { aria: { hidden: 'true' } });
    const art = h('article.dbr-hoy', { aria: { label: `Deberes: ${title}` } }, cielo, h('div.dbr-hoy__abajo',
      h('div', h('h2', title), h('p', half ? leftText(card) : [['today', 'tomorrow'].includes(whenIs(card, data.today)) ? `${stops.length} ${stops.length === 1 ? 'parada' : 'paradas'}` : dueText(card, data.today), minutesText(card.minutes)].filter(Boolean).join(' · ')), card.groupName && many() ? h('p.dbr-hoy__clase', card.groupName) : null),
      Button({ label: half ? 'Seguir' : 'Empezar', icon: 'jugar', size: 'lg', shine: true, ariaLabel: `${half ? 'Seguir con' : 'Empezar'} los deberes ${title}`, attrs: { 'data-autofocus': '', 'data-focus-key': `dbr-${card.id}` }, onClick: () => play(card) })));
    paintSky(cielo, card, stops);
    return art;
  }
  function paintSky(cielo, card, stops) {
    let w = 0;
    const paint = () => {
      const r = cielo.getBoundingClientRect();
      if (!r.width || Math.abs(r.width - w) < 2) return;
      w = r.width;
      const at = nextStop(card), ahora = at ? stops.indexOf(at) : stops.length;
      cielo.replaceChildren(escenaEl({ w: r.width * 1.7, h: r.height * 1.7, paradas: stops.map(tipoDe), ahora, arriba: r.height * 0.35, abajo: 34, mini: true }).el);
    };
    const eye = new ResizeObserver(paint); eye.observe(cielo); ctx.onCleanup(() => eye.disconnect());
  }

  /* ───────── las demás, en una línea ───────── */
  const many = () => new Set(data.cards.map((card) => card.groupName)).size > 1;       // en dos clases, cada una con su nombre
  function Row(card, section) {
    const title = titleIn(card, data.cards);
    if (card.kind === 'classic') return HomeworkCard({ ...card.homework, title }, { color: colorOf(card), onPlay: () => play(card) });
    const sub = [section === 'past' || section === 'old' ? leftText(card) : dueText(card, today()), section !== 'past' && section !== 'old' && card.status === 'half' ? leftText(card) : null, many() ? card.groupName : null].filter(Boolean).join(' · ');
    return h('button.dbr-fila', { type: 'button', 'data-focus-key': `dbr-${card.id}`, class: { 'es-pasada': section === 'past' || section === 'old' }, 'on:click': () => { ctx.sfx.play('click'); play(card); } },
      h('span.dbr-fila__art', { aria: { hidden: 'true' } }, realStops(card).slice(0, 3).map((stop) => paradaEl(tipoDe(stop)))),
      h('span.dbr-fila__txt', h('b', title), h('small', sub)), h('span.dbr-fila__ve', { aria: { hidden: 'true' } }, glyph('next')));
  }
  function Done(card) {
    if (card.kind === 'classic') return DoneRow(card.homework, { color: colorOf(card), onPlay: () => play(card) });
    const waits = card.chest === 'look', done = card.status === 'done';
    return h('li.dbr-hecho', { class: { 'es-cerrado': !done } },
      h('button.dbr-hecho__ir', { type: 'button', 'data-focus-key': `dbr-${card.id}`, 'on:click': () => { ctx.sfx.play('click'); play(card); } },
        h('span.dbr-hecho__sello', { aria: { hidden: 'true' } }, icon(done ? 'check' : 'mochila', { size: null })), h('span', h('b', card.title), h('small', done ? '¡Hechos!' : 'Lo que hiciste está guardado.'))),
      card.message ? Button({ label: 'Mensaje de tu profe', icon: sobre(), size: 'sm', variant: card.message.isNew ? 'primary' : 'secondary', class: ['dbr-hecho__sobre', { 'es-nuevo': card.message.isNew }], attrs: { 'data-focus-key': `mensaje-${card.id}` }, onClick: () => openPath(card, { ver: 'mensaje' }) }) : null,
      waits ? Button({ label: 'Abrir el cofre', icon: 'regalo', size: 'sm', onClick: () => openPath(card) })
        : done && card.canFix > 0 ? Button({ label: `Repasar ${card.canFix}`, icon: 'cerebro', size: 'sm', variant: 'secondary', ariaLabel: `Repasar ${card.canFix} de «${card.title}»`, onClick: () => playFix(ctx, card.id) }) : null);
  }

  /** Un apartado. Lo pasado enseña dos y «Ver más»; lo más antiguo y lo ya hecho, plegado. */
  function Section({ id, title, icon: name, cards }) {
    const fold = id === 'done' || id === 'old', news = cards.filter((card) => card.message?.isNew).length, waits = cards.some((card) => card.chest === 'look');
    const heading = h('h3', icon(name, { size: 24 }), title);
    if (fold) {
      const list = id === 'done' ? h('ul.dbr-hechos__lista', cards.map(Done)) : h('div.dbr-filas', cards.map((card) => Row(card, id)));
      const button = h('button.dbr-hechos', { type: 'button', 'data-focus-key': `plegar-${id}`, 'on:click': () => { ctx.sfx.play('click'); open[id] = !open[id]; fit(); } },
        h('span.dbr-hechos__sello', { aria: { hidden: 'true' } }, icon(name, { size: null })), h('span', h('b', title), news ? h('small', 'Mensaje de tu profe') : null), news ? h('i', { aria: { label: `${news} sin leer` } }, String(news)) : null, h('span.dbr-hechos__flecha', { aria: { hidden: 'true' } }, glyph('next')));
      const fit = () => { list.hidden = !open[id]; button.setAttribute('aria-expanded', String(!!open[id])); };
      if (news || waits) open[id] = true;
      fit();
      return h('section.dbr-apartado', { aria: { label: title } }, button, list);
    }
    const shown = id === 'past' && !open.past ? cards.slice(0, PAST_SHOWN) : cards;
    return h('section.dbr-apartado', { aria: { label: title } }, heading, h('div.dbr-filas', shown.map((card) => Row(card, id))),
      shown.length < cards.length ? Button({ label: 'Ver más', variant: 'ghost', size: 'sm', attrs: { 'data-focus-key': 'ver-mas' }, onClick: () => { open.past = true; painted = ''; paint(); } }) : null);
  }

  /* ───────── la pantalla ───────── */
  function paint() {
    const json = JSON.stringify([data.cards, data.globes, data.today]);
    if (json === painted) return;
    painted = json;
    const key = el.contains(document.activeElement) ? document.activeElement.dataset.focusKey : null;
    const sections = agendaOf(data.cards, today()), [first] = pendingOf(data.cards, today()), top = first && sections.find((section) => section.cards.includes(first));
    const rest = sections.map((section) => (section === top ? { ...section, title: 'Y además', cards: section.cards.filter((card) => card !== first) } : section)).filter((section) => section.cards.length);
    const done = rest.filter((section) => section.id === 'done'), others = rest.filter((section) => section.id !== 'done');
    const globes = data.globes.map((globe) => Globo(globe, { flown: !head }));
    const text = guideText();
    el.replaceChildren(...[
      head ? h('header.dbr-ag__cab', h('div', h('h1', 'Tus deberes'), Persona(ctx)), VoiceButton(ctx, voiceId(), { read: () => text })) : null,
      head && first ? Dice(text, { class: 'dbr-ag__dice', mood: 'point' }) : null,
      h('div.dbr-ag__col',
        h('div.dbr-ag__izq',
          first ? h('section.dbr-apartado', { aria: { label: top.title } }, h('h3', icon(top.icon, { size: 24 }), top.title), Big(first))
            : h('article.dbr-libre', Guia('celebrate', 'dbr-libre__guia'), h('h2', EMPTY.title), h('p', EMPTY.text), Button({ label: EMPTY.button, icon: 'jugar', size: 'lg', attrs: { 'data-autofocus': '', 'data-focus-key': 'a-jugar' }, onClick: () => ctx.navigate(playPath().slice(1)) }))),
        globes.length || others.length || done.length ? h('div.dbr-ag__der', globes, others.map(Section), done.map(Section)) : null),
      head ? h('p.dbr-ag__ve', icon('ojo', { size: 20 }), h('span', SEES)) : null,
    ].filter(Boolean));
    if (key) el.querySelector(`[data-focus-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
    if (!said && head) { said = true; if (data.cards.some((card) => card.aloud)) voice.say(ctx, voiceId(), text); }
  }
  const skeleton = () => el.replaceChildren(h('div.dbr-ag__col', { aria: { busy: 'true', label: 'Cargando tus deberes' } }, Skeleton({ variant: 'block', height: '14rem' }), Skeleton({ variant: 'block', height: '9rem' })));

  /** @param {{ fallback?: () => object[] }} o  fallback: los de antes, si esta petición no contesta y ya se tienen por otro lado */
  async function load({ fallback } = {}) {
    try {
      const fresh = await fetchMine(ctx);
      await css;
      data = fresh;
    } catch (e) {
      if (e?.name === 'AbortError' || ctx.signal.aborted) return null;
      if (data && painted) return data;                   // lo que ya se ve sigue valiendo
      const cards = fallback?.();
      if (!cards) {
        painted = '';
        el.replaceChildren(Aviso({ mood: 'think', title: FAILED.title, label: FAILED.button, icon: 'recargar', onClick: () => load({ fallback }) }));
        el.querySelector('[data-autofocus]')?.focus({ preventScroll: true });
        return null;
      }
      data = { today: todayHere(), cards, messages: 0, globes: [], notice: null };
    }
    if (!ctx.signal.aborted) paint();
    return data;
  }

  for (const type of ['homework_new', 'assignment_new', 'assignment_feedback']) ctx.onCleanup(rc.on(type, () => ctx.timeout(() => load(), type === 'homework_new' ? 0 : Math.random() * 5000)));     // les llega a todos a la vez: cada uno espera un poco
  ctx.on(document, 'visibilitychange', () => { if (!document.hidden) load(); });
  if (data) css.then(() => { if (!ctx.signal.aborted) paint(); }); else skeleton();
  return { el, load, get data() { return data; } };
}
