// TriviGalaxia — MIS CLASES del ALUMNO · #/mis-clases (docs/CLASES.md §5)
//
// Lo primero, los deberes por hacer (con el más urgente arriba); después los ya hechos con su nota, y las clases en
// las que está, con la opción de salirse. Sin clase: qué es esto y «Tengo un código».
//
//   .mis-clases
//     ScreenHeader
//     .mis-clases__grid
//       .mis-clases__main   «Por hacer» (HomeworkCard) · «Hechos» (DoneRow)
//       .mis-clases__side   Lumi con una frase · «Mis clases» (GroupRow) · unirse a otra
//
// Datos: GET /api/groups/mine. Se vuelve a pedir sola al llegar deberes nuevos (WebSocket) y al volver a la pestaña;
// si nada ha cambiado, no se repinta.

import { h, fx, plural } from '/js/core/dom.js';
import { Button, Chip, DifficultyChip, EmptyState, ProgressBar, ScreenHeader, Section, Skeleton, SkeletonRows, SpeechBubble, Stage, confirmDialog, toast } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { createGuide, guideEl } from '/js/art/guias/index.js';
import { control } from '/js/core/control.js';
import { roomClient as rc } from '/js/online/room-client.js';
import { GROUPS } from '/shared/constants.js';
import { installNavBadges, loadError } from '/js/views/inicio/comun.js';
import { PlanetStack, cachedMine, dueInfo, forgetMine, halfDone, leftText, loadMine, planetNames, playHomework } from './alumno-comun.js';

const JOIN = '/mis-clases/unirse';

/** Nota de unos deberes hechos, siempre en positivo. */
function gradeInfo(pct) {
  if (pct >= 100) return { text: '¡Perfectos!', tone: 'top' };
  if (pct >= 80) return { text: '¡Genial!', tone: 'top' };
  if (pct >= 60) return { text: '¡Muy bien!', tone: 'good' };
  return { text: '¡Hechos!', tone: 'good' };
}

export function StudentView(ctx) {
  installNavBadges();
  let data = cachedMine(ctx);
  let painted = '';             // última respuesta pintada: si llega igual, no se toca la pantalla

  const lumi = createGuide({ size: '100%', mood: 'wave' });
  ctx.onCleanup(() => lumi.destroy());
  const bubble = SpeechBubble({ text: '¡Hola! Aquí están los deberes de tu clase.', tail: 'left' });
  const body = h('div.mis-clases__body', data ? null : skeleton());
  const el = h('section.view--wide.mis-clases', ScreenHeader({ title: 'Mis clases', icon: 'clase', back: '/inicio' }), body);

  function skeleton() {
    return h('div.mis-clases__grid', { aria: { busy: 'true', label: 'Cargando tus deberes' } },
      h('div.mis-clases__main', Skeleton({ variant: 'block', height: '10rem' }), SkeletonRows({ rows: 2 })),
      h('div.mis-clases__side', Skeleton({ variant: 'block', height: '9rem' }), Skeleton({ variant: 'block', height: '7rem' })));
  }

  /* ---------- deberes por hacer ---------- */
  function HomeworkCard(hw, main) {
    const due = dueInfo(hw), started = halfDone(hw);
    return h('article.mis-clases-card', { class: { 'is-main': main, 'is-late': due.tone === 'late' }, style: { '--clase': colorOf(hw) }, aria: { label: `Deberes: ${hw.title}` }, dataset: { id: hw.id } },
      PlanetStack(hw.packs),
      h('div.mis-clases-card__text',
        h('p.mis-clases-card__due', { class: `is-${due.tone}` }, icon('calendario', { size: 20 }), h('span', due.text)),
        h('h3.mis-clases-card__title', hw.title),
        h('p.mis-clases-card__sub', h('span.mis-clases-dot', { aria: { hidden: 'true' } }), h('span', `${hw.groupName} · ${planetNames(hw.packs)}`)),
        h('div.mis-clases-card__chips',
          Chip({ icon: 'misiones', label: plural(hw.questionCount, 'pregunta', 'preguntas') }), DifficultyChip(hw.difficulty),
          hw.withSounds ? Chip({ icon: 'sonido-on', label: 'Con sonido' }) : null,
          hw.firstRewardPending ? Chip({ icon: 'coin', label: 'Con premio', variant: 'accent' }) : null),
        started ? h('div.mis-clases-card__progress',
          ProgressBar({ value: hw.answered / hw.total, color: 'ok', ariaLabel: `Llevas ${hw.answered} de ${hw.total}` }),
          h('span', h('b', leftText(hw)), ` · llevas ${hw.answered} de ${hw.total}`)) : null),
      h('div.mis-clases-card__go', Button({
        label: started ? 'Seguir' : 'Empezar', icon: 'jugar', size: 'lg', variant: started ? 'success' : 'primary', shine: main, block: true,
        ariaLabel: `${started ? 'Seguir con' : 'Empezar'} los deberes ${hw.title}`, attrs: { 'data-focus-key': `hw-${hw.id}` }, onClick: () => play(hw),
      })));
  }

  /* ---------- deberes hechos ---------- */
  function DoneRow(hw) {
    const g = gradeInfo(hw.bestPct ?? 0), open = halfDone(hw);
    return h('li.mis-clases-done', { style: { '--clase': colorOf(hw) }, dataset: { id: hw.id } },
      h('span', { class: ['mis-clases-done__mark', `is-${g.tone}`], aria: { hidden: 'true' } }, icon(g.tone === 'top' ? 'estrella' : 'check', { size: null })),
      h('div.mis-clases-done__text',
        h('h3', hw.title),
        h('p', h('b', g.text), ` ${plural(hw.bestCorrect ?? 0, 'acierto', 'aciertos')} de ${hw.questionCount}`, hw.attempts > 1 && !open ? ' en tu mejor intento' : ''),
        open ? h('p.mis-clases-done__open', `Los estás repitiendo. ${leftText(hw)}.`) : null),
      hw.canPlay ? Button({
        label: open ? 'Seguir' : 'Repetir', icon: open ? 'jugar' : 'recargar', size: 'sm', variant: open ? 'success' : 'secondary',
        ariaLabel: `${open ? 'Seguir con' : 'Repetir'} los deberes ${hw.title}`, attrs: { 'data-focus-key': `hw-${hw.id}` }, onClick: () => play(hw),
      }) : null);
  }

  /* ---------- clases ---------- */
  /** Lo que falta para escribir con sus palabras. Si ya puede por otra clase, se dice con quién le falta: si no, parecería que no puede con nadie. */
  const espera = (g, otra) => (otra ? `Con la gente de esta clase podrás escribir con tus palabras cuando ${g.teacher} te dé el visto bueno.` : 'Cuando tu profe te dé el visto bueno podrás escribir con tus palabras.');
  function GroupRow(g, _, all) {
    return h('li.mis-clases-group', { style: { '--clase': g.color } },
      h('span.mis-clases-group__mark', { aria: { hidden: 'true' } }, icon('clase', { size: null })),
      h('span.mis-clases-group__text', h('b', g.name), h('span', `Con ${g.teacher}`), g.waiting ? h('span.mis-clases-group__espera', espera(g, all.some((x) => !x.waiting))) : null),
      Button({ label: 'Salir', size: 'sm', variant: 'ghost', ariaLabel: `Salir de la clase ${g.name}`, attrs: { 'data-focus-key': `salir-${g.id}` }, onClick: () => leave(g) }));
  }

  async function leave(g) {
    const ok = await confirmDialog({
      title: `¿Salir de ${g.name}?`, icon: 'salir',
      message: `Dejarás de ver sus deberes y ${g.teacher} ya no verá cómo vas. Si cambias de idea, necesitarás otra vez el código${control.messagesOn() ? ' y, para escribir con tus palabras, el visto bueno de tu profe' : ''}.`,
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
  const colorOf = (hw) => data.groups.find((g) => g.id === hw.groupId)?.color ?? 'var(--accent)';
  const joinButton = (o) => Button({ label: 'Tengo otro código', icon: 'mas', variant: 'secondary', size: 'sm', block: true, attrs: { 'data-focus-key': 'unirme' }, onClick: () => ctx.navigate(JOIN), ...o });

  function lumiSays(todo) {
    const late = todo.filter((hw) => dueInfo(hw).tone === 'late').length, half = todo.find(halfDone);
    if (half) return `¡Ya casi! ${leftText(half)} para terminar «${half.title}».`;
    if (late) return 'No pasa nada si se pasó la fecha: ¡todavía cuentan!';
    if (todo.length) return todo.length === 1 ? 'Tienes unos deberes esperándote. Aquí no hay reloj: ¡piensa con calma!' : `Tienes ${todo.length} deberes por hacer. ¡Empieza por el primero!`;
    return data.homework.length ? '¡Todo hecho! Da gusto trabajar así.' : 'Cuando tu profe mande deberes, saldrán aquí.';
  }

  function noClass() {
    return h('div.mis-clases-none',
      EmptyState({
        art: guideEl({ size: 150, mood: 'point' }), title: '¿Tu clase usa TriviGalaxia?',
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
    const todo = data.homework.filter((hw) => hw.status !== 'done'), done = data.homework.filter((hw) => hw.status === 'done');
    bubble.replaceChildren(lumiSays(todo));
    lumi.setMood(todo.length ? 'point' : 'happy', 2600);
    return h('div.mis-clases__grid',
      h('div.mis-clases__main',
        Section({ title: 'Por hacer', icon: 'mochila' }, todo.length
          ? h('div.mis-clases__cards', todo.map((hw, i) => HomeworkCard(hw, i === 0)))
          : h('div.mis-clases-free', h('span.mis-clases-free__art', { aria: { hidden: 'true' } }, icon('check', { size: null })),
            h('div', h('strong', done.length ? '¡No te queda nada por hacer!' : 'Todavía no hay deberes'),
              h('span', 'Te avisaremos cuando tu profe mande unos nuevos.')),
            Button({ label: '¡A jugar!', icon: 'jugar', variant: 'secondary', href: '#/jugar' }))),
        done.length ? Section({ title: 'Hechos', icon: 'trofeo' }, h('ul.mis-clases__done', done.map(DoneRow))) : null),
      h('aside.mis-clases__side',
        Stage({ class: 'mis-clases-lumi', tag: 'div' }, h('div.mis-clases-lumi__art', lumi.el), bubble),
        Section({ title: data.groups.length === 1 ? 'Mi clase' : 'Mis clases', icon: 'clase' },
          h('ul.mis-clases__groups', data.groups.map(GroupRow)),
          data.groups.length < GROUPS.maxPerStudent ? joinButton() : null,
          h('p.mis-clases-see', icon('ojo', { size: 20 }), h('span', 'Tu profe ve tus deberes, qué temas se te dan mejor o peor y qué día jugaste por última vez.')))));
  }

  async function play(hw) {
    if (await playHomework(ctx, hw.id)) return;
    if (!ctx.signal.aborted) load();      // los ha cerrado o borrado el profe: la lista se pone al día
  }

  async function load() {
    try {
      data = await loadMine(ctx);
      paint();
    } catch (e) {
      if (e?.name === 'AbortError' || ctx.signal.aborted) return;
      if (data && painted) return;        // lo que ya se ve sigue valiendo
      painted = '';
      body.replaceChildren(loadError(ctx, e, load));
    }
  }

  for (const t of ['homework_new', 'class_approved']) ctx.onCleanup(rc.on(t, () => load()));
  ctx.on(document, 'visibilitychange', () => { if (!document.hidden) load(); });
  if (data) paint();
  fx.enter(body, 'fadeIn', { duration: 260 });
  load();
  return el;
}
