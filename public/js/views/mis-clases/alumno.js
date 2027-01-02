// TriviGalaxia — MIS CLASES del ALUMNO · #/mis-clases (docs/CLASES.md §5)
//
// Lo primero, la agenda de sus deberes (la misma de #/deberes, docs/DEBERES.md §15.2): los nuevos y los de antes, juntos. Al lado, las clases en
// las que está, con la opción de salirse. Sin clase: qué es esto y «Tengo un código».
//
//   .mis-clases
//     ScreenHeader
//     .mis-clases__grid
//       .mis-clases__main   la tarjeta del torneo de ajedrez de su clase, si hay uno en marcha (docs/TORNEO-AJEDREZ.md §13) · la agenda (deberes/agenda.js)
//       .mis-clases__side   Lumi con una frase · «Mis clases» (GroupRow) · unirse a otra
//
// Datos: GET /api/groups/mine, GET /api/assignments/mine y, aparte y sin esperar por él, GET /api/chess-tournaments/mine. Se vuelven a pedir solos al llegar deberes nuevos (WebSocket) y al volver a la
// pestaña; si nada ha cambiado, no se repinta.

import { h, fx } from '/js/core/dom.js';
import { Button, EmptyState, ScreenHeader, Section, Skeleton, SkeletonRows, SpeechBubble, Stage, confirmDialog, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { createGuide, guideEl } from '/js/art/guias/index.js';
import { control } from '/js/core/control.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { GAME_NAME, GROUPS } from '/shared/constants.js';
import { installNavBadges, loadError } from '/js/views/inicio/comun.js';
import { Agenda, cardOfHomework } from '../deberes/agenda.js';
import { guideAgenda, pendingOf } from '../deberes/textos.js';
import { cachedMine, forgetMine, loadMine } from './alumno-comun.js';

const JOIN = '/mis-clases/unirse';

export function StudentView(ctx) {
  installNavBadges();
  let data = cachedMine(ctx);
  let painted = '';             // última respuesta pintada: si llega igual, no se toca la pantalla

  const lumi = createGuide({ size: '100%', mood: 'wave' });
  ctx.onCleanup(() => lumi.destroy());
  const bubble = SpeechBubble({ text: '¡Hola! Aquí están los deberes de tu clase.', tail: 'left' });
  const body = h('div.mis-clases__body', data ? null : skeleton());
  const agenda = Agenda(ctx, { head: false, colorOf: (card) => data?.groups.find((g) => g.id === card.homework?.groupId)?.color ?? 'var(--accent)' });
  const el = h('section.view--wide.mis-clases', ScreenHeader({ title: 'Mis clases', icon: 'clase', back: '/inicio' }), body);
  /** El torneo de ajedrez de la clase: «Ronda 3 y semifinales: el martes · Llevas 1 punto». Es un extra: sus piezas solo se cargan si hay alguno. */
  const tours = h('div.ta-tarjetas', { hidden: true });
  let tourList = '';
  async function loadTours() {
    try {
      const { tournaments = [] } = await ctx.api.get('/chess-tournaments/mine', { signal: ctx.signal, retries: 0 }), mine = tournaments.filter((t) => t.kind === 'class'), json = JSON.stringify(mine);
      if (json === tourList) return;
      tourList = json;
      if (!mine.length) { tours.hidden = true; tours.replaceChildren(); return; }
      const { pintaTarjetas } = await import('../torneo-ajedrez/tarjeta.js');
      await pintaTarjetas(ctx, tours, mine);
    } catch { /* sin torneos, o sin conexión: Mis clases sigue igual */ }
  }

  function skeleton() {
    return h('div.mis-clases__grid', { aria: { busy: 'true', label: 'Cargando tus deberes' } },
      h('div.mis-clases__main', Skeleton({ variant: 'block', height: '10rem' }), SkeletonRows({ rows: 2 })),
      h('div.mis-clases__side', Skeleton({ variant: 'block', height: '9rem' }), Skeleton({ variant: 'block', height: '7rem' })));
  }

  /* ---------- clases ---------- */
  /** Lo que falta para escribir con sus palabras. Si ya puede por otra clase, se dice con quién le falta: si no, parecería que no puede con nadie. */
  const espera = (g, otra) => (g.clan ? `Estarás del todo en el clan de la clase cuando ${g.teacher} diga que eres de aquí.` : otra ? `Con la gente de esta clase podrás escribir con tus palabras cuando ${g.teacher} te dé el visto bueno.` : 'Cuando tu profe te dé el visto bueno podrás escribir con tus palabras.');
  function GroupRow(g, _, all) {
    return h('li.mis-clases-group', { style: { '--clase': g.color } },
      h('span.mis-clases-group__mark', { aria: { hidden: 'true' } }, icon('clase', { size: null })),
      h('span.mis-clases-group__text', h('b', g.name), h('span', `Con ${g.teacher}`), g.waiting ? h('span.mis-clases-group__espera', espera(g, all.some((x) => !x.waiting))) : null),
      Button({ label: 'Salir', size: 'sm', variant: 'ghost', ariaLabel: `Salir de la clase ${g.name}`, attrs: { 'data-focus-key': `salir-${g.id}` }, onClick: () => leave(g) }));
  }

  async function leave(g) {
    const need = [control.messagesOn() && 'escribir con tus palabras', g.clan && 'estar en su clan'].filter(Boolean);
    const ok = await confirmDialog({
      title: `¿Salir de ${g.name}?`, icon: 'salir',
      message: `Dejarás de ver sus deberes y ${g.teacher} ya no verá cómo vas. Si cambias de idea, necesitarás otra vez el código${need.length ? ` y, para ${need.join(' y ')}, el visto bueno de tu profe` : ''}.${g.clan ? ' También dejarás de estar en el clan de la clase.' : ''}`,
      confirmLabel: 'Salir de la clase', cancelLabel: 'Quedarme', danger: true,
    });
    if (!ok) return;
    try { await ctx.api.del(`/groups/mine/${encodeURIComponent(g.id)}`); } catch (e) {
      if (e?.name === 'AbortError') return;
      if (e?.status !== 404) { toast.error(e?.isNetwork ? 'No hay conexión. Inténtalo otra vez en un momento.' : ctx.api.messageOf(e), { id: 'mis-clases' }); return; }
    }
    forgetMine();
    toast(`Ya no estás en ${g.name}.`, { type: 'success', id: 'mis-clases' });
    ctx.session.refresh();
    await load();
    (body.querySelector('[data-focus-key="unirme"]') ?? el.querySelector('button'))?.focus({ preventScroll: true });
  }

  /* ---------- pantalla ---------- */
  const joinButton = (o) => Button({ label: 'Tengo otro código', icon: 'mas', variant: 'secondary', size: 'sm', block: true, attrs: { 'data-focus-key': 'unirme' }, onClick: () => ctx.navigate(JOIN), ...o });

  function lumiSays() {
    const mine = agenda.data;
    bubble.replaceChildren(!mine ? '¡Hola! Aquí están los deberes de tu clase.' : mine.cards.length && !pendingOf(mine.cards, mine.today).length ? '¡Todo hecho! Da gusto trabajar así.' : guideAgenda(mine.cards, mine.today));
  }

  function noClass() {
    return h('div.mis-clases-none',
      EmptyState({
        art: guideEl({ size: 150, mood: 'point' }), title: `¿Tu clase usa ${GAME_NAME}?`,
        text: `Tu profe te dará un código de ${GROUPS.codeLength} letras y números. Al escribirlo entras en su clase y aquí verás tus deberes.`,
        action: Button({ label: 'Tengo un código', icon: 'clase', size: 'lg', shine: true, attrs: { 'data-focus-key': 'unirme' }, onClick: () => ctx.navigate(JOIN) }),
      }));
  }

  function paint() {
    const json = JSON.stringify(data);
    if (json === painted) return;
    painted = json;
    const key = el.contains(document.activeElement) ? document.activeElement.dataset.focusKey : null;
    body.replaceChildren(data.groups.length ? grid() : noClass());
    if (key) body.querySelector(`[data-focus-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  }
  function grid() {
    lumiSays();
    lumi.setMood('point', 2600);
    return h('div.mis-clases__grid',
      h('div.mis-clases__main', tours, agenda.el),
      h('aside.mis-clases__side',
        Stage({ class: 'mis-clases-lumi', tag: 'div' }, h('div.mis-clases-lumi__art', lumi.el), bubble),
        Section({ title: data.groups.length === 1 ? 'Mi clase' : 'Mis clases', icon: 'clase' },
          h('ul.mis-clases__groups', data.groups.map(GroupRow)),
          data.groups.length < GROUPS.maxPerStudent ? joinButton() : null,
          h('p.mis-clases-see', icon('ojo', { size: 20 }), h('span', 'Tu profe ve tus deberes, qué temas se te dan mejor o peor, qué día jugaste por última vez y tus partidas de los torneos de clase.')))));
  }

  async function load() {
    try {
      data = await loadMine(ctx);
      paint();
      if (data.groups.length) await agenda.load({ fallback: () => data.homework.map(cardOfHomework) });
      if (!ctx.signal.aborted) lumiSays();
    } catch (e) {
      if (e?.name === 'AbortError' || ctx.signal.aborted) return;
      if (data && painted) return;        // lo que ya se ve sigue valiendo
      painted = '';
      body.replaceChildren(loadError(ctx, e, load));
    }
  }

  for (const t of ['homework_new', 'class_approved']) ctx.onCleanup(rc.on(t, () => load()));
  ctx.on(document, 'visibilitychange', () => { if (!document.hidden) { load(); loadTours(); } });
  if (data) paint();
  fx.enter(body, 'fadeIn', { duration: 260 });
  load(); loadTours();
  return el;
}
