// TriviGalaxia — RECOMPENSA DIARIA · #/recompensa-diaria
//
// El calendario de 7 premios: qué da cada uno, cuáles lleva, el de hoy destacado y el botón de recoger. Avanza una casilla cada
// vez que se recoge, venga el día que venga: aquí no hay prisa ni cuenta atrás.
// Composición (css/views/recompensa-diaria.css):
//
//   .rd-premio
//     ScreenHeader
//     .rd__grid
//       Stage.rd-top                  Lumi + frase · los días que ha venido (número grande) · cuánto falta para el premio gordo
//       Panel.rd-week                  «Tus 7 premios»: 7 casillas (.rd-day) + zona de acción (.rd-action: recoger / recogido), con el que viene después
//       .rd-info                       «¿Y si un día no entro?» (en escritorio, bajo el héroe)
//
// Datos: GET /api/daily (loginReward, nextDayInMs) · POST /api/daily/claim. El premio lo decide y lo entrega el servidor.

import { h, useCss, fx, wait, fmtNumber, plural, animate, countUp, reducedMotion } from '/js/core/dom.js';
import { Stage, Panel, Button, ScreenHeader, SpeechBubble, Chip, Skeleton, showRewards } from '/js/ui/index.js';
import { glyph } from '/js/ui/glyphs.js';
import { createGuide, icon, chestEl } from '/js/art/index.js';
import { line } from '/js/art/guias/frases/index.js';
import { pl, snapshot, applyWallet, dayRewardText, installNavBadges, loadError, actionError, powerupName, chestName } from './inicio/comun.js';

export default async function recompensaDiaria(ctx) {
  await useCss('/css/views/recompensa-diaria.css');
  const { api, session, sfx } = ctx;
  installNavBadges();
  ctx.setTitle?.('Recompensa diaria');

  let D = null;            // respuesta de GET /api/daily
  let busy = false;        // hay una recogida en marcha
  let midnight = 0;        // al cambiar el día se vuelve a pedir
  const lumi = createGuide({ size: '100%', mood: 'wave' });
  ctx.onCleanup(() => lumi.destroy());

  const head = ScreenHeader({ title: 'Recompensa diaria', icon: 'calendario', back: '/inicio' });
  const body = h('div.rd__body', skeleton());
  const el = h('section.view--wide.rd-premio', head, body);

  function skeleton() {
    return h('div.rd__grid', { aria: { busy: 'true', label: 'Cargando tu calendario' } },
      Skeleton({ variant: 'block', height: '16rem', class: 'rd-top' }), Skeleton({ variant: 'block', height: '24rem', class: 'rd-week' }), Skeleton({ variant: 'block', height: '7rem', class: 'rd-info' }));
  }

  /* ================================================================ */
  /* Casilla de un premio                                               */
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
      aria: { label: `Premio ${d.day}: ${dayRewardText(d)}${done ? ' (recogido)' : today ? ' (hoy)' : ''}`, current: today ? 'date' : undefined },
    },
    h('span.rd-day__label', today ? (done ? 'Hoy' : '¡Hoy!') : d.day === 7 ? '7 · Premio gordo' : String(d.day)),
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
  let todayCard = null, claimBtn = null, bubble = null, bigText = null, action = null;

  function paint() {
    const r = D.loginReward, cal = r.calendar ?? [];

    /* ---- héroe: Lumi, los días que ha venido y el premio gordo ---- */
    bubble = SpeechBubble({ text: sayFor(), tail: 'left' });
    bigText = h('span', bigFor());
    const num = h('strong.rd-days__num', fmtNumber(r.streak));
    const days = h('div.rd-days', { role: 'img', aria: { label: `Has venido ${plural(r.streak, 'día', 'días')}` } },
      h('span.rd-days__icon', icon('calendario', { size: null })),
      h('span.rd-days__text', 'Has venido', h('span.rd-days__count', num, ` ${pl(r.streak, 'día', 'días')}`)));
    const hero = Stage({ class: 'rd-top', aria: { label: 'Los días que has venido' } },
      h('div.rd-top__lumi', lumi.el), h('div.rd-top__bubble', bubble), days,
      h('p.rd-big', h('span.rd-big__art', { aria: { hidden: 'true' } }, chestEl(cal.at(-1)?.chest ?? 'gold', { size: null })), h('span.rd-big__text', h('strong', 'El premio gordo'), bigText)));

    /* ---- calendario ---- */
    const cards = cal.map((d) => dayCard(d, r));
    todayCard = cards[r.cycleDay - 1] ?? null;
    const list = h('ol.rd-cal', { aria: { label: 'Calendario de 7 premios' } }, cards);
    action = h('div.rd-action', { aria: { live: 'polite' } });
    paintAction();
    const week = Panel({
      title: 'Tus 7 premios', icon: 'regalo', class: 'rd-week',
      actions: Chip({ label: `Premio ${r.cycleDay} de ${cal.length}`, variant: 'accent' }),
    }, list, action);

    /* ---- qué pasa si faltas ---- */
    const info = h('aside.rd-info', { aria: { label: 'Qué pasa si un día no entras' } },
      h('h2.rd-info__title', '¿Y si un día no entro?'),
      h('p', 'No pasa nada: tu premio te espera, y los días que has venido no se borran nunca.'));

    const grid = h('div.rd__grid', hero, week, info);
    body.replaceChildren(grid);
    fx.stagger([hero, week, info], { step: 70 });
    fx.stagger(cards, { step: 45, delay: 120 });
    if (!reducedMotion() && r.streak > 1) countUp(num, Math.max(0, r.streak - 5), r.streak, 700);
    lumi.setMood(r.available ? 'point' : 'happy', 2600);
    if (r.available) claimBtn?.focus({ preventScroll: true });
  }

  /** El premio de hoy y el que viene después, que tras el último vuelve a ser el primero. */
  const todayAndNext = () => { const { calendar: cal, cycleDay } = D.loginReward; return [cal[cycleDay - 1], cal[cycleDay % cal.length]]; };

  function sayFor() {
    const { available, cycleDay, calendar } = D.loginReward, [today] = todayAndNext();
    if (available) return today.chest ? `¡Hoy te llevas el premio gordo! ${dayRewardText(today)}.` : `${line('reward', '¡Hoy te toca premio!')} Recoge tus ${dayRewardText(today)}.`;
    return cycleDay === calendar.length ? '¡Ya tienes los 7 premios! El próximo día que entres empezamos otra vez.' : `¡Bien! Ya has recogido ${cycleDay} de los ${calendar.length} premios.`;
  }

  /** Cuántas veces más tiene que entrar para el último premio. */
  function bigFor() {
    const { available, cycleDay, calendar } = D.loginReward, chest = chestName(calendar.at(-1).chest).toLowerCase();
    if (cycleDay < calendar.length) return `Entra ${plural(calendar.length - cycleDay, 'día', 'días')} más y te llevas el ${chest}.`;
    return available ? `¡Hoy te llevas el ${chest}!` : `¡Conseguido! Entra ${plural(calendar.length, 'día', 'días')} más y te llevas otro.`;
  }

  function paintAction() {
    const [today, next] = todayAndNext();
    claimBtn = null;
    if (D.loginReward.available) {
      claimBtn = Button({
        label: '¡Recoger premio!', sub: dayRewardText(today), icon: 'regalo', size: 'lg', shine: true, sound: 'clickBig', class: 'rd-action__btn',
        attrs: { 'data-autofocus': '', 'data-focus-key': 'rd-recoger' }, onClick: claim,
      });
      action.replaceChildren(claimBtn, h('p.rd-action__hint', 'Y el próximo día que entres: ', h('b', dayRewardText(next))));
      return;
    }
    action.replaceChildren(h('div.rd-next',
      h('span.rd-next__check', { aria: { hidden: 'true' } }, glyph('check')),
      h('div.rd-next__text', h('strong', '¡Premio de hoy recogido!'), h('span', 'El próximo día que entres te espera: ', h('b', dayRewardText(next))))));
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
      bubble?.setText(sayFor());
      bigText?.replaceChildren(bigFor());
      const lbl = todayCard?.querySelector('.rd-day__label'); if (lbl) lbl.textContent = 'Hoy';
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
      clearTimeout(midnight);
      midnight = ctx.timeout(load, D.nextDayInMs + 1500);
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
      await loaded;
      if (ctx.signal.aborted || !D) return;
      session.refresh().catch(() => {});
    },
  };
}
