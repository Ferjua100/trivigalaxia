// TriviGalaxia — RECOMPENSA DIARIA · #/recompensa-diaria
//
// El calendario de 7 días: qué da cada día, cuáles llevas, el de hoy destacado y el botón de recoger.
// Composición (css/views/recompensa-diaria.css):
//
//   .rd
//     ScreenHeader
//     .rd__grid
//       Stage.rd-hero                  Lumi + frase · racha actual (número grande) · mejor racha · protector de racha
//       Panel.rd-week                  «Tu semana de premios»: 7 casillas (.rd-day) + zona de acción (.rd-action: recoger / cuenta atrás)
//       .rd-info                       «¿Y si un día no entro?» (en escritorio, bajo el héroe)
//
// Datos: GET /api/daily (loginReward, nextDayInMs) · POST /api/daily/claim. El premio lo decide y lo entrega el servidor.

import { h, useCss, fx, wait, fmtNumber, plural, animate, countUp, reducedMotion } from '/js/core/dom.js';
import { Stage, Panel, Button, ScreenHeader, SpeechBubble, Chip, StatTile, Skeleton, showRewards } from '/js/ui/index.js';
import { glyph } from '/js/ui/glyphs.js';
import { createMascot, icon, chestEl } from '/js/art/index.js';
import { pl, fmtClock, Countdown, snapshot, applyWallet, dayRewardText, installNavBadges, loadError, actionError, powerupName, chestName } from './inicio/comun.js';

/** «Día 3 · hoy» de la casilla de hoy ya recogida; en móvil solo se ve «hoy» (css: .rd-day__dayn) para que la ✓ no lo tape. */
const todayDoneLabel = (n) => [h('span.rd-day__dayn', `Día ${n} ·`), ' hoy'];

export default async function recompensaDiaria(ctx) {
  await useCss('/css/views/recompensa-diaria.css');
  const { api, session, sfx } = ctx;
  installNavBadges();
  ctx.setTitle?.('Recompensa diaria');

  let D = null;            // respuesta de GET /api/daily
  let shown = false;
  let busy = false;        // hay una recogida en marcha
  const lumi = createMascot({ size: '100%', mood: 'wave' });
  ctx.onCleanup(() => lumi.destroy());

  const head = ScreenHeader({ title: 'Recompensa diaria', icon: 'calendario', back: '/inicio' });
  const body = h('div.rd__body', skeleton());
  const el = h('section.view--wide.rd', head, body);

  function skeleton() {
    return h('div.rd__grid', { aria: { busy: 'true', label: 'Cargando tu calendario' } },
      Skeleton({ variant: 'block', height: '16rem', class: 'rd-hero' }), Skeleton({ variant: 'block', height: '24rem', class: 'rd-week' }), Skeleton({ variant: 'block', height: '7rem', class: 'rd-info' }));
  }

  /* ================================================================ */
  /* Casilla de un día                                                  */
  /* ================================================================ */
  function dayCard(d, r) {
    const today = d.day === r.cycleDay;
    const done = d.state === 'past' || d.state === 'claimed';
    const big = d.day === 7 || !!d.chest;
    const art = d.chest ? chestEl(d.chest, { size: null, animated: today && !done }) : icon('moneda', { size: null });
    const extras = [];
    if (d.chest && d.coins > 0) extras.push(h('span.rd-day__extra', icon('moneda', { size: 18 }), `+${fmtNumber(d.coins)}`));
    if (d.gems > 0) extras.push(h('span.rd-day__extra', icon('gema', { size: 18 }), `+${fmtNumber(d.gems)}`));
    if (d.powerup) extras.push(h('span.rd-day__extra', icon(d.powerup, { size: 18 }), powerupName(d.powerup)));
    const li = h('li.rd-day', {
      class: { 'rd-day--today': today, 'rd-day--done': done, 'rd-day--big': big },
      dataset: { state: d.state, day: d.day },
      aria: { label: `Día ${d.day}: ${dayRewardText(d)}${done ? ' (recogido)' : today ? ' (hoy)' : ''}`, current: today ? 'date' : undefined },
    },
    h('span.rd-day__label', today ? (done ? todayDoneLabel(d.day) : '¡Hoy!') : `Día ${d.day}`),
    h('span.rd-day__art', { aria: { hidden: 'true' } }, art),
    h('span.rd-day__text',
      h('strong.rd-day__amount', d.chest ? chestName(d.chest) : `+${fmtNumber(d.coins)}`),
      extras.length ? h('span.rd-day__extras', extras) : null),
    done ? h('span.rd-day__check', { aria: { hidden: 'true' } }, glyph('check')) : null);
    return li;
  }

  /* ================================================================ */
  /* Pintar                                                             */
  /* ================================================================ */
  let todayCard = null, claimBtn = null, bubble = null, action = null;

  function paint() {
    const r = D.loginReward, cal = r.calendar ?? [];
    const today = cal[r.cycleDay - 1] ?? cal[0];
    const next = cal[r.cycleDay % cal.length];

    /* ---- héroe: Lumi, racha y protector ---- */
    bubble = SpeechBubble({ text: sayFor(r, today, next), tail: 'left' });
    const num = h('strong.rd-streak__num', fmtNumber(r.streak));
    const streak = h('div.rd-streak', { role: 'img', aria: { label: `Llevas ${plural(r.streak, 'día seguido', 'días seguidos')}` } },
      h('span.rd-streak__flame', icon('fuego', { size: null })),
      h('span.rd-streak__count', num, h('span.rd-streak__unit', pl(r.streak, 'día seguido', 'días seguidos'))));
    const hero = Stage({ class: 'rd-hero', aria: { label: 'Tu racha' } },
      h('div.rd-hero__lumi', lumi.el), h('div.rd-hero__bubble', bubble), streak,
      h('div.rd-hero__stats',
        StatTile({ icon: 'trofeo', value: r.bestStreak, label: 'Mejor racha', tone: 'accent' }),
        StatTile({ icon: 'escudo', value: r.shieldAvailable ? 'Listo' : 'Usado', label: 'Protector', tone: r.shieldAvailable ? 'ok' : 'info', class: r.shieldAvailable ? null : 'rd-stat--off' })));

    /* ---- calendario ---- */
    const cards = cal.map((d) => dayCard(d, r));
    todayCard = cards[r.cycleDay - 1] ?? null;
    const list = h('ol.rd-cal', { aria: { label: 'Calendario de premios de 7 días' } }, cards);
    action = h('div.rd-action', { aria: { live: 'polite' } });
    paintAction();
    const week = Panel({
      title: 'Tu semana de premios', icon: 'regalo', class: 'rd-week',
      actions: Chip({ icon: 'fuego', label: `Día ${r.cycleDay} de ${cal.length}`, variant: 'accent' }),
    }, list, action);

    /* ---- qué pasa si faltas ---- */
    const info = h('aside.rd-info', { aria: { label: 'Qué pasa si faltas un día' } },
      h('span.rd-info__icon', { aria: { hidden: 'true' } }, icon('escudo', { size: null })),
      h('div.rd-info__text',
        h('h2.rd-info__title', '¿Y si un día no entro?'),
        h('p', 'Tu racha y el calendario vuelven al día 1. Pero una vez al mes tu ',
          h('strong', 'protector de racha'), ' te la guarda si faltas un solo día.'),
        h('p.rd-info__state', { class: { 'is-ok': r.shieldAvailable } },
          r.shieldAvailable ? [glyph('check'), h('span', 'Protector de este mes: ¡listo!')] : 'Este mes ya lo has usado. ¡El mes que viene, otro!')));

    const grid = h('div.rd__grid', hero, week, info);
    body.replaceChildren(grid);
    if (shown) {
      fx.stagger([hero, week, info], { step: 70 });
      fx.stagger(cards, { step: 45, delay: 120 });
      if (!reducedMotion()) countUp(num, Math.max(0, r.streak - 5), r.streak, 700);
    }
    lumi.setMood(r.available ? 'point' : 'happy', 2600);
    if (r.available) claimBtn?.focus({ preventScroll: true });
  }

  function sayFor(r, today, next) {
    if (r.available) {
      if (today?.chest) return `¡Día ${today.day}! Hoy te llevas el premio gordo: ${dayRewardText(today)}.`;
      return `¡Hoy te toca premio! Recoge tus ${dayRewardText(today)}.`;
    }
    if (r.cycleDay >= (r.calendar?.length ?? 7)) return '¡Semana completa! Mañana el calendario vuelve a empezar con más premios.';
    return `¡Premio recogido! Vuelve mañana a por el siguiente: ${dayRewardText(next)}.`;
  }

  function paintAction() {
    const r = D.loginReward, cal = r.calendar ?? [];
    const today = cal[r.cycleDay - 1] ?? cal[0];
    const next = cal[r.cycleDay % cal.length];
    claimBtn = null;
    if (r.available) {
      claimBtn = Button({
        label: '¡Recoger premio!', sub: dayRewardText(today), icon: 'regalo', size: 'lg', shine: true, sound: 'clickBig', class: 'rd-action__btn',
        attrs: { 'data-autofocus': '', 'data-focus-key': 'rd-recoger' }, onClick: claim,
      });
      action.replaceChildren(claimBtn, h('p.rd-action__hint', icon('reloj', { size: 16, mono: true }), h('span', 'Solo hoy: te quedan ', Countdown(ctx, D.nextDayInMs, { onEnd: () => ctx.timeout(load, 1500) }))));
      return;
    }
    const clock = Countdown(ctx, D.nextDayInMs, { format: fmtClock, class: 'rd-next__clock', onEnd: () => ctx.timeout(load, 1500) });
    action.replaceChildren(h('div.rd-next',
      h('span.rd-next__check', { aria: { hidden: 'true' } }, glyph('check')),
      h('div.rd-next__text',
        h('strong', '¡Premio de hoy recogido!'),
        h('span', r.cycleDay >= cal.length ? 'Mañana empieza una semana nueva: ' : 'Mañana te espera: ', h('b', dayRewardText(next)))),
      h('div.rd-next__timer', { role: 'timer', aria: { label: 'Tiempo que falta para el siguiente premio' } }, h('span.rd-next__label', 'Siguiente premio en'), clock)));
  }

  /* ================================================================ */
  /* Recoger                                                            */
  /* ================================================================ */
  async function claim() {
    if (busy) return;
    busy = true;
    const before = snapshot(session.me);
    try {
      let res;
      try { res = await api.post('/daily/claim'); }
      catch (e) {
        actionError(ctx, e);
        if (e?.name !== 'AbortError') await load();      // «ya recogida» u otro fallo: se repinta con lo que diga el servidor
        return;
      }
      // el sello en la casilla de hoy
      sfx.play('achievement');
      lumi.setMood('celebrate', 2600);
      const r = D.loginReward;
      r.available = false; r.claimedToday = true;
      const cell = r.calendar?.[r.cycleDay - 1]; if (cell) cell.state = 'claimed';
      if (todayCard) {
        todayCard.classList.add('rd-day--done');
        const check = h('span.rd-day__check', { aria: { hidden: 'true' } }, glyph('check'));
        todayCard.append(check);
        animate(check, [{ transform: 'scale(2.4) rotate(-24deg)', opacity: 0 }, { transform: 'scale(1) rotate(0)', opacity: 1 }], { duration: 420, easing: 'spring' });
        animate(todayCard, [{ transform: 'scale(1)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1)' }], { duration: 480, easing: 'spring', fill: 'none' });
        ctx.particles.starBurst(todayCard, { count: 18 });
      }
      await wait(reducedMotion() ? 80 : 520, ctx.signal).catch(() => {});
      if (ctx.signal.aborted) return;
      await showRewards(res.rewards, { before, title: 'Recompensa diaria' });
      applyWallet(ctx, res.wallet);
      if (ctx.signal.aborted) return;
      paintAction();
      const cal = r.calendar ?? [];
      bubble?.setText(sayFor(r, cal[r.cycleDay - 1], cal[r.cycleDay % cal.length]));
      const lbl = todayCard?.querySelector('.rd-day__label'); if (lbl) lbl.replaceChildren(...todayDoneLabel(r.cycleDay));
      fx.popIn(action.firstElementChild, { duration: 380 });
      await session.refresh().catch(() => {});
    } finally { busy = false; }
  }

  /* ================================================================ */
  /* Carga                                                              */
  /* ================================================================ */
  async function load() {
    try {
      D = await api.get('/daily', { signal: ctx.signal });
      paint();
    } catch (e) {
      if (e?.name === 'AbortError') return;
      body.replaceChildren(loadError(ctx, e, async () => { body.replaceChildren(skeleton()); await load(); }));
    }
  }
  const loaded = load();
  ctx.keys?.({ r: () => claimBtn?.press?.() });

  return {
    el,
    async onShow() {
      shown = true;
      await loaded;
      if (ctx.signal.aborted || !D) return;
      const hero = body.querySelector('.rd-hero'), week = body.querySelector('.rd-week'), info = body.querySelector('.rd-info');
      fx.stagger([hero, week, info].filter(Boolean), { step: 70 });
      fx.stagger([...body.querySelectorAll('.rd-day')], { step: 45, delay: 120 });
      const num = body.querySelector('.rd-streak__num');
      if (num && !reducedMotion() && D.loginReward.streak > 1) countUp(num, Math.max(0, D.loginReward.streak - 5), D.loginReward.streak, 700);
      session.refresh().catch(() => {});
    },
  };
}
