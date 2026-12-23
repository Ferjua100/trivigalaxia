// TriviGalaxia — #/reto-diario · EL RETO DE HOY
//
// Estado del reto (disponible, a medias, jugado con tu puntuación y puesto, perdido o sin reto), cuenta atrás hasta
// el siguiente, el premio, la clasificación de hoy (todos / amigos, con tu puesto) y botón para jugar. Deja claro
// que solo se juega una vez al día y que cuenta desde que empiezas.
// Datos: GET /api/daily-challenge + GET /api/leaderboards/daily. Lanza con startGame({ mode: 'daily' }).
//
//   .rd
//     ScreenHeader (con la cuenta atrás)
//     .rd__layout
//       .rd__main   Stage (estado del reto) · .rd-rules
//       .rd__side   Panel «Clasificación de hoy»

import '/js/core/stale.js?e=2';   // siempre la primera: recarga las pestañas que se quedaron con una versión anterior
import { h, mount, useCss, fx, countUp, fmtNumber, fmtDuration, fmtOrdinal } from '/js/core/dom.js';
import { ScreenHeader, Stage, Panel, Button, PlayButton, LinkButton, Chip, Segmented, Skeleton, SkeletonRows, EmptyState, Leaderboard, StatTile, RestingState, confirmDialog, artIcon } from '/js/ui/index.js';
import { avatarEl, createMascot, icon, trophyEl, medalEl, coinEl } from '/js/art/index.js';
import { startGame, resumeGame } from '/js/core/launch.js';
import { control, onControl } from '/js/core/control.js';
import { errorState, fmtClock, pl } from '/js/views/modos/comun.js';

const TOP = 10;   // filas de la clasificación que se enseñan aquí (la completa está en #/clasificaciones)

export default async function view(ctx) {
  await Promise.all([useCss('/css/views/modos-comun.css'), useCss('/css/views/reto-diario.css')]);
  ctx.setTitle('Reto diario');
  const from = '/reto-diario';

  /* cuenta atrás hasta el reto siguiente (reloj del servidor: resetsInMs al cargar + tiempo transcurrido) */
  const clockNum = h('b.rd-clock__num', '--:--:--');
  const clock = h('div.rd-clock', { role: 'timer', aria: { label: 'Tiempo hasta el siguiente reto' } }, h('span.rd-clock__icon', { aria: { hidden: 'true' } }, icon('reloj', { size: null })),
    h('span.rd-clock__text', h('span.rd-clock__label', 'Siguiente reto en'), clockNum));
  clock.hidden = true;
  let resetAt = null;   // performance.now() en el que cambia el día
  function tick() {
    if (resetAt == null) return;
    const left = resetAt - performance.now();
    clockNum.textContent = fmtClock(Math.max(0, left));
    if (left <= -1500) { resetAt = null; load(); }   // día nuevo: vuelve a pedirlo todo
  }
  ctx.interval(tick, 1000);

  const layout = h('div.rd__layout');
  const el = h('section.view--wide.rd',
    ScreenHeader({ title: 'Reto diario', icon: 'calendario', subtitle: 'Un reto nuevo cada día', back: '/jugar', actions: [clock] }),
    layout);

  let lumi = null;
  ctx.onCleanup(() => lumi?.destroy());
  let scope = 'global';
  let boardSlot = null, boardN = 0;

  /* ---------------------------------------------------------------- */
  /* estado del reto                                                    */
  /* ---------------------------------------------------------------- */
  const premio = (d) => h('div.rd-prize', { aria: { label: `Premio por completarlo: ${d.reward?.coins ?? 0} monedas` } },
    h('span.rd-prize__coin', { aria: { hidden: 'true' } }, coinEl({ size: null, animated: true })),
    h('span.rd-prize__text', h('span.rd-prize__label', 'Premio por completarlo'), h('b.rd-prize__amount', `+${fmtNumber(d.reward?.coins ?? 0)} monedas`)));

  const jugadores = (d) => (d.players > 0
    ? Chip({ icon: 'amigos', label: `${fmtNumber(d.players)} ${pl(d.players, 'jugador ya lo ha', 'jugadores ya lo han')} completado` })
    : Chip({ icon: 'estrella', label: '¡Sé el primero en completarlo!' }));

  async function jugar(d) {
    const si = await confirmDialog({
      title: '¿Empezamos el reto de hoy?',
      message: `Son ${d.questions} preguntas y solo se puede jugar una vez al día. En cuanto empieces ya cuenta, así que busca un ratito tranquilo.`,
      confirmLabel: '¡Empezar!', cancelLabel: 'Ahora no', icon: 'calendario',
    });
    if (!si || ctx.signal.aborted) return;
    const ok = await startGame(ctx, { mode: 'daily' }, { from });
    if (!ok && !ctx.signal.aborted) load({ silent: true });
  }

  function heroAvailable(d) {
    const btn = PlayButton({ label: '¡Jugar el reto!', sub: `${d.questions} preguntas · una sola oportunidad`, block: true, icon: 'calendario', attrs: { 'data-autofocus': '' }, onClick: () => jugar(d) });
    return Stage({ class: 'rd-hero rd-hero--available', tone: 'dawn', aria: { label: 'El reto de hoy' }, backdrop: [h('span.rd-hero__art', trophyEl('oro', { size: null, animated: true }))] },
      h('p.rd-hero__kicker', Chip({ label: 'Disponible', variant: 'ok' }), jugadores(d)),
      h('h2.rd-hero__title', '¡El reto de hoy te espera!'),
      h('p.rd-hero__text', `${d.questions} preguntas de todo un poco, de fáciles a difíciles. ¿Hasta dónde llegarás hoy?`),
      premio(d),
      h('div.rd-hero__go', btn));
  }

  function heroPlaying(d) {
    const btn = PlayButton({ label: '¡Continuar!', sub: 'Tu reto de hoy está a medias', block: true, icon: 'jugar', attrs: { 'data-autofocus': '' }, onClick: () => resumeGame(ctx, { from }) });
    return Stage({ class: 'rd-hero rd-hero--playing', tone: 'dawn', aria: { label: 'El reto de hoy' }, backdrop: [h('span.rd-hero__art', trophyEl('oro', { size: null, animated: true }))] },
      h('p.rd-hero__kicker', Chip({ label: 'A medias', variant: 'accent' })),
      h('h2.rd-hero__title', '¡Tu reto está en marcha!'),
      h('p.rd-hero__text', 'Lo empezaste y te está esperando. Termínalo para entrar en la clasificación de hoy.'),
      premio(d),
      h('div.rd-hero__go', btn));
  }

  function heroDone(d) {
    const s = d.myScore ?? {};
    const tier = s.rank === 1 ? 'oro' : s.rank === 2 ? 'plata' : s.rank === 3 ? 'bronce' : null;
    const pts = StatTile({ icon: 'estrella', value: '0', label: 'Puntos', tone: 'accent' });
    ctx.timeout(() => countUp(pts.querySelector('.stat__value'), 0, s.score ?? 0, 900), 300);
    const frase = s.rank === 1 ? '¡Vas en cabeza! Nadie lo ha hecho mejor hoy.' : s.rank && s.rank <= 3 ? '¡Estás en el podio de hoy!' : s.correct === s.total ? '¡Todas bien! Menudo cerebro.' : '¡Buen trabajo!';
    return Stage({ class: 'rd-hero rd-hero--done', tone: 'aurora', aria: { label: 'Tu reto de hoy' }, backdrop: [h('span.rd-hero__art', tier ? medalEl(tier, { size: null, animated: true }) : trophyEl('oro', { size: null, animated: true }))] },
      h('p.rd-hero__kicker', Chip({ icon: 'check', label: 'Hecho hoy', variant: 'ok' })),
      h('h2.rd-hero__title', '¡Reto completado!'),
      h('p.rd-hero__text', frase),
      h('div.rd-hero__stats',
        pts,
        StatTile({ icon: 'check', value: `${s.correct ?? 0} / ${s.total ?? d.questions}`, label: 'Aciertos', tone: 'ok' }),
        StatTile({ icon: 'ranking', value: s.rank ? fmtOrdinal(s.rank) : '–', label: s.players ? `de ${fmtNumber(s.players)} ${pl(s.players, 'jugador', 'jugadores')}` : 'Tu puesto', tone: 'info' }),
        StatTile({ icon: 'cronometro', value: fmtDuration(s.durationMs ?? 0), label: 'Tiempo', tone: 'xp' })),
      h('p.rd-hero__note', artIcon('calendario'), h('span', control.modeOn('daily') ? 'Ya has jugado el reto de hoy. ¡Mañana tienes uno nuevo!' : 'Tu profe ha puesto a descansar los retos por ahora.')),
      h('div.rd-hero__go', Button({ label: 'Seguir jugando', icon: 'jugar', size: 'lg', href: '#/jugar', attrs: { 'data-autofocus': '' } })));
  }

  function heroLumi(kind, d) {
    lumi?.destroy();
    lumi = createMascot({ size: 150, mood: kind === 'missed' ? 'sad-soft' : 'sleep' });
    if (kind === 'missed') ctx.timeout(() => lumi?.setMood('wave'), 2400);
    const t = kind === 'missed'
      ? ['Hoy no', 'El reto de hoy se quedó a medias', control.modeOn('daily') ? 'No pasa nada: a todos nos pasa. Mañana tienes un reto nuevo esperándote.' : 'No pasa nada: a todos nos pasa.']
      : ['Descanso', 'Hoy no hay reto', 'La galaxia está preparando el siguiente. ¡Vuelve mañana!'];
    return Stage({ class: `rd-hero rd-hero--${kind}`, tone: 'night', aria: { label: 'El reto de hoy' } },
      h('div.rd-hero__row', h('div.rd-hero__lumi', lumi.el),
        h('div.rd-hero__col', h('p.rd-hero__kicker', Chip({ label: t[0] })), h('h2.rd-hero__title', t[1]), h('p.rd-hero__text', t[2]))),
      h('div.rd-hero__go.rd-hero__go--row',
        Button({ label: 'Jugar a otra cosa', icon: 'jugar', href: '#/jugar', attrs: { 'data-autofocus': '' } }),
        control.modeOn('review') ? Button({ label: 'Repasar', icon: 'cerebro', variant: 'secondary', href: '#/repaso' }) : null));
  }

  function rules(d) {
    const regla = (ic, title, text) => h('li.rd-rule', h('span.rd-rule__icon', { aria: { hidden: 'true' } }, icon(ic, { size: null })), h('b.rd-rule__title', title), h('span.rd-rule__text', text));
    return h('ul.rd-rules', { aria: { label: 'Reglas del reto diario' } },
      regla('calendario', 'Una vez al día', 'Cada día hay un reto nuevo, igual para todos.'),
      regla('bandera', 'Al empezar ya cuenta', 'Si lo dejas a medias, hoy no se puede repetir.'),
      regla('escudo', 'Sin comodines', `Todos jugamos igual: ${d.questions} preguntas y tu ingenio.`));
  }

  /* ---------------------------------------------------------------- */
  /* clasificación de hoy                                               */
  /* ---------------------------------------------------------------- */
  const toEntry = (e) => ({
    id: e.id, rank: e.rank, name: e.username, score: e.value, isMe: e.isMe, level: e.level,       // con `level`, Leaderboard pone la insignia de rango
    avatar: avatarEl(e.equipped?.avatar, { size: null, frame: e.equipped?.frame }),
    sub: e.total != null ? `${e.correct} de ${e.total} · ${fmtDuration(e.durationMs ?? 0)}` : `Nivel ${e.level}`,
  });

  async function loadBoard() {
    const n = ++boardN;
    mount(boardSlot, SkeletonRows({ rows: 5 }));
    try {
      const b = await ctx.api.get(`/leaderboards/daily?scope=${scope}`, { signal: ctx.signal });
      if (ctx.signal.aborted || n !== boardN) return;
      const entries = (b.entries ?? []).slice(0, TOP).map(toEntry);
      if (!entries.length) {
        mount(boardSlot, EmptyState({ kind: scope === 'friends' ? 'amigos' : 'ranking', size: 150,
          title: scope === 'friends' ? 'Tus amigos aún no han jugado hoy' : 'Aún no lo ha completado nadie',
          text: scope === 'friends' ? '¡Juega tú y rétales a superarte!' : '¡Juega el reto y estrena la clasificación!' }));
        return;
      }
      const me = b.me?.rank != null ? toEntry(b.me) : null;
      const lb = Leaderboard({ entries, me, podium: entries.length >= 3 && window.matchMedia('(min-height: 56rem)').matches, scoreIcon: 'estrella', label: 'Clasificación de hoy' });
      const pie = h('p.rd-board__foot',
        b.total > entries.length ? h('span', `Los ${entries.length} mejores de ${fmtNumber(b.total)}.`) : null,
        b.me?.rank == null ? h('span', 'Tú aún no estás: ¡juega el reto para entrar!') : null,
        LinkButton({ label: 'Ver todas las clasificaciones', href: '#/clasificaciones' }));
      mount(boardSlot, lb, pie);
      fx.stagger([...lb.querySelectorAll('.lboard__row')].slice(0, 8), { step: 45 });
    } catch (e) {
      if (e.name === 'AbortError' || ctx.signal.aborted || n !== boardN) return;
      mount(boardSlot, errorState(ctx, e, loadBoard, { title: 'No se ha podido cargar la clasificación', size: 130 }));
    }
  }

  function board() {
    boardSlot = h('div.rd-board__body', { aria: { live: 'polite' } });
    const seg = Segmented({ options: [{ value: 'global', label: 'Todos', icon: 'online' }, { value: 'friends', label: 'Amigos', icon: 'amigos' }], value: scope, size: 'sm', label: 'Qué clasificación ver', onChange: (v) => { scope = v; loadBoard(); } });
    const p = Panel({ title: 'Clasificación de hoy', icon: 'ranking', pad: 'sm', class: 'rd-board', actions: seg }, boardSlot);
    loadBoard();
    return p;
  }

  /* ---------------------------------------------------------------- */
  /* carga                                                              */
  /* ---------------------------------------------------------------- */
  function skeleton() {
    mount(layout,
      h('div.rd__main', Skeleton({ variant: 'card', height: '19rem' }), Skeleton({ variant: 'card', height: '6rem' })),
      h('aside.rd__side', Skeleton({ variant: 'card', height: '24rem' })));
  }

  function paint(d, { silent }) {
    // apagado por el profe: lo jugado hoy o a medias se sigue viendo; si no, descansa
    if (d.off && !['done', 'playing', 'missed'].includes(d.status)) {
      resetAt = null; clock.hidden = true;
      el.dataset.status = 'off';
      mount(layout, h('div.rd__full', RestingState(ctx, { title: 'El Reto diario está descansando', text: 'Tu profe lo ha apagado por ahora. ¡Hay más cosas a las que jugar!' })));
      return;
    }
    resetAt = performance.now() + (d.resetsInMs ?? 0);
    clock.hidden = !!d.off; tick();
    const hero = d.status === 'available' ? heroAvailable(d) : d.status === 'playing' ? heroPlaying(d) : d.status === 'done' ? heroDone(d) : heroLumi(d.status === 'missed' ? 'missed' : 'unavailable', d);
    const r = rules(d), b = board();
    el.dataset.status = d.status;
    mount(layout, h('div.rd__main', hero, r), h('aside.rd__side', b));
    if (!silent) {
      fx.stagger([hero, r, b], { step: 80 });
      el.querySelector('[data-autofocus]')?.focus({ preventScroll: true });
      if (d.status === 'done' && d.myScore?.rank && d.myScore.rank <= 3) ctx.timeout(() => { if (el.isConnected) ctx.particles?.confetti({ count: 50 }); }, 500);
    }
  }

  let loadN = 0;
  async function load({ silent = false } = {}) {
    const n = ++loadN;
    if (!silent) skeleton();
    try {
      const d = await ctx.api.get('/daily-challenge', { signal: ctx.signal });
      if (ctx.signal.aborted || n !== loadN) return;
      paint(d, { silent });
    } catch (e) {
      if (e.name === 'AbortError' || ctx.signal.aborted || n !== loadN || silent) return;
      clock.hidden = true; resetAt = null;
      mount(layout, h('div.rd__full', errorState(ctx, e, () => load(), { title: e.isNetwork ? 'No hay conexión con la galaxia' : 'No hemos podido abrir el reto de hoy' })));
    }
  }
  load();
  onControl(ctx, () => load({ silent: true }));

  ctx.keys({ Escape: () => ctx.back('/jugar') });
  return { el };
}
