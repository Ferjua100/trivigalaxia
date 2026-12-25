// TriviGalaxia — RULETA DIARIA · #/ruleta
//
// Una tirada gratis al día. La ruleta se dibuja con los 8 sectores que manda el servidor (GET /api/daily) y el giro
// SIEMPRE acaba en el sector que devuelve POST /api/daily/wheel/spin: aquí solo se anima.
//
//   .rul
//     ScreenHeader
//     .rul__grid
//       Stage.rul-stage      la ruleta (wheelEl) con su resplandor y el cartel del premio
//       .rul-talk            Lumi + frase
//       .rul-action          botón «¡Girar!» · o «hoy te ha tocado…» + cuenta atrás hasta la siguiente tirada
//       Panel.rul-prizes     qué puede tocar (los 8 sectores)
//
// El giro (física a mano, con requestAnimationFrame): tirón hacia atrás → aceleración → crucero mientras responde el
// servidor → frenada cúbica hasta el sector premiado (con un pelín de pasada) → rebote amortiguado. Suena un tic cada vez
// que un sector pasa bajo el puntero. Con «reducir movimiento» la ruleta salta al resultado.

import { h, useCss, fx, wait, animate, reducedMotion } from '/js/core/dom.js';
import { Stage, Panel, Button, ScreenHeader, SpeechBubble, Chip, Skeleton, RestingState, showRewards } from '/js/ui/index.js';
import { createGuide, wheelEl, icon } from '/js/art/index.js';
import { line } from '/js/art/guias/frases/index.js';
import { onControl } from '/js/core/control.js';
import { HelpArt, helpName } from '/js/ui/help-prize.js';
import { POWERUPS } from '/shared/constants.js';
import { fmtClock, Countdown, snapshot, applyWallet, installNavBadges, loadError, actionError, CHEST_ICON } from './inicio/comun.js';

const SPEED = 1000;        // º/s de crucero
const ACCEL = 1900;        // º/s² al arrancar
const BRAKE_POW = 3;       // frenada cúbica: larga cola lenta (suspense)
const MIN_TURNS = 3;       // vueltas mínimas de frenada
const OVERSHOOT = 4.5;     // º que se pasa antes de rebotar
const JITTER = 12;         // º de desvío dentro del sector (para que no caiga siempre en el centro)

// el dorado es solo del premio estrella
const STAR_COLOR = '#FFB703', COLORS = ['#FF5D73', '#4CC9F0', '#3DDC97', '#5E8BFF', '#8B5CF6', '#FF8FB1', '#7ED957', '#2BB3C0'];
const sectorIcon = (s) => (s.kind === 'coins' ? 'moneda' : s.kind === 'gems' ? 'gema' : s.kind === 'powerup' ? (s.powerup ?? 'regalo') : s.kind === 'chest' ? (CHEST_ICON[s.chest] ?? 'cofre-madera') : 'regalo');
function sectorShort(s) {
  if (s.kind === 'coins' || s.kind === 'gems') return String(s.amount);
  if (s.kind === 'chest') return 'Cofre';
  if (s.kind === 'help') return helpName(s.help).split(' ')[0];
  const name = POWERUPS[s.powerup]?.name ?? '';
  return s.amount > 1 ? `×${s.amount}` : name && name.length <= 6 ? name : `+${s.amount ?? 1}`;
}
const prizeTag = (s) => [s.star && 'Premio estrella', s.kind === 'help' && (s.star ? 'crucigramas' : 'Para crucigramas')].filter(Boolean).join(' · ');
/** El dibujo de un premio, al tamaño de su hueco. */
const sectorArt = (s) => (s.kind === 'help' ? HelpArt(s.help, { size: '100%' }) : icon(sectorIcon(s), { size: null }));
const sectorText = (s) => String(s?.label ?? '').replace(/^[¡!]+|[!]+$/g, '');

export default async function ruleta(ctx) {
  await useCss('/css/views/ruleta.css');
  const { api, session, sfx } = ctx;
  installNavBadges();

  let D = null;              // GET /api/daily
  let wheel = null;          // svg de la ruleta
  let angle = 0;             // grados acumulados del rotor
  let spinning = false;
  let raf = 0;
  let pending = null;        // respuesta del giro aún sin aplicar (por si se sale a mitad)
  let spinBtn = null;

  const lumi = createGuide({ size: '100%', mood: 'idle' });
  ctx.onCleanup(() => { lumi.destroy(); cancelAnimationFrame(raf); if (pending) applyWallet(ctx, pending.wallet); });

  const head = ScreenHeader({ title: 'Ruleta diaria', icon: 'ruleta', back: '/inicio' });
  const body = h('div.rul__body', skeleton());
  const el = h('section.view--wide.rul', head, body);

  function skeleton() {
    return h('div.rul__grid', { aria: { busy: 'true', label: 'Cargando la ruleta' } },
      Skeleton({ variant: 'block', height: 'min(28rem, 60vh)', class: 'rul-stage' }),
      Skeleton({ variant: 'block', height: '5rem', class: 'rul-talk' }),
      Skeleton({ variant: 'block', height: '6rem', class: 'rul-action' }),
      Skeleton({ variant: 'block', height: '12rem', class: 'rul-prizes' }));
  }

  /* ================================================================ */
  /* Rotor: ángulo, tics                                                 */
  /* ================================================================ */
  let lastSlot = 0, lastTick = 0, step = 45;
  const wheelBox = h('div.rul-wheel');
  const banner = h('div.rul-banner', { hidden: true, role: 'status' });
  function setAngle(a, silent = false) {
    angle = a;
    if (wheel) wheel.rotor.style.transform = `rotate(${a.toFixed(2)}deg)`;
    const slot = Math.floor((a + step / 2) / step);
    if (slot !== lastSlot) {
      lastSlot = slot;
      const now = performance.now();
      if (!silent && now - lastTick > 42) {
        lastTick = now;
        sfx.play('wheelTick');
        wheelBox.classList.remove('is-tick'); void wheelBox.offsetWidth; wheelBox.classList.add('is-tick');
      }
    }
  }

  /** Bucle de animación: `stepFn(dt, t)` devuelve false cuando ha terminado. */
  function run(stepFn) {
    return new Promise((resolve) => {
      let t0 = performance.now(), prev = t0;
      const frame = (now) => {
        if (ctx.signal.aborted) return resolve(false);
        const dt = Math.min(0.05, (now - prev) / 1000); prev = now;
        if (stepFn(dt, (now - t0) / 1000) === false) return resolve(true);
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    });
  }

  /**
   * Gira hasta que `result` (promesa con { index } o null si falló) se resuelve, y frena en ese sector.
   * Devuelve cuando la ruleta está parada.
   */
  async function spinUntil(result) {
    let outcome; let known = false;
    result.then((r) => { outcome = r; known = true; }, () => { outcome = null; known = true; });

    if (reducedMotion()) {
      await result.catch(() => {});
      if (outcome) setAngle(Math.ceil(angle / 360) * 360 + wheel.angleFor(outcome.index), true);
      await wait(250, ctx.signal).catch(() => {});
      return;
    }

    // 1) tirón hacia atrás
    const a0 = angle;
    await run((dt, t) => { const p = Math.min(1, t / 0.24); setAngle(a0 - 16 * (1 - (1 - p) ** 2), true); return p < 1; });
    // 2) aceleración y crucero (mínimo un momento, y hasta que conteste el servidor)
    let w = 0, cruise = 0;
    await run((dt) => {
      w = Math.min(SPEED, w + ACCEL * dt);
      setAngle(angle + w * dt);
      if (w >= SPEED) cruise += dt;
      return !(known && cruise >= 0.45);
    });
    if (ctx.signal.aborted) return;
    // 3) frenada hasta el sector (o, si falló la petición, hasta pararse donde caiga)
    const start = angle;
    let dist;
    if (outcome) {
      const rest = wheel.angleFor(outcome.index) + (Math.random() * 2 - 1) * JITTER;
      const base = (((rest - start) % 360) + 360) % 360;
      dist = base + 360 * MIN_TURNS + OVERSHOOT;
    } else dist = 360 * 1.6;
    const T = (BRAKE_POW * dist) / w;                       // misma velocidad al empezar a frenar: sin tirones
    await run((dt, t) => { const p = Math.min(1, t / T); setAngle(start + dist * (1 - (1 - p) ** BRAKE_POW)); return p < 1; });
    if (ctx.signal.aborted || !outcome) return;
    // 4) rebote amortiguado: vuelve desde la pasada hasta su sitio
    const rest = start + dist - OVERSHOOT;
    await run((dt, t) => { const p = Math.min(1, t / 0.7); setAngle(rest + OVERSHOOT * Math.exp(-5.5 * p) * Math.cos(9.5 * p), true); return p < 1; });
    setAngle(rest, true);
  }

  /* ================================================================ */
  /* Pintar                                                             */
  /* ================================================================ */
  /** Las ayudas de los crucigramas tienen su propio dibujo, que se descarga aparte: se ponen en su sector al llegar. */
  async function drawHelps(target, sectors) {
    const helps = sectors.filter((s) => s.kind === 'help');
    if (!helps.length) return;
    const { helpIconEl } = await import('/js/art/crucigramas/iconos.js').catch(() => ({}));
    const marks = [...target.rotor.children].slice(-sectors.length);
    for (const s of helps) {
      const art = helpIconEl?.(s.help, { size: null });
      if (!art) continue;
      for (const [name, value] of Object.entries({ x: -21, y: -90, width: 42, height: 42 })) art.setAttribute(name, value);
      marks[s.index].append(art);
    }
  }

  const bubble = SpeechBubble({ text: '¡Gira la ruleta!', tail: 'left' });
  const action = h('div.rul-action', { aria: { live: 'polite' } });
  let prizeItems = [];

  function paint() {
    const W = D.wheel, sectors = W.sectors ?? [];
    step = 360 / Math.max(1, sectors.length);
    wheel = wheelEl(sectors.map((s, i) => ({ label: sectorShort(s), icon: s.kind === 'help' ? null : sectorIcon(s), color: s.star ? STAR_COLOR : COLORS[i % COLORS.length] })), { size: null, animated: true, title: 'Ruleta de premios' });
    drawHelps(wheel, sectors);
    wheelBox.replaceChildren(wheel);
    // si hoy ya se giró, la ruleta se queda enseñando lo que tocó
    const last = W.lastResult;
    angle = 0; lastSlot = 0;
    if (!W.available && last && Number.isInteger(last.index)) setAngle(wheel.angleFor(last.index), true);
    lastSlot = Math.floor((angle + step / 2) / step);

    const stage = Stage({ class: 'rul-stage', aria: { label: 'Ruleta' } }, h('div.rul-glow', { aria: { hidden: 'true' } }), wheelBox, banner);

    prizeItems = sectors.map((s) => h('li.rul-prize', { dataset: { kind: s.kind, index: s.index, star: s.star ? '1' : null } },
      h('span.rul-prize__icon', { aria: { hidden: 'true' } }, sectorArt(s)), h('span.rul-prize__text', prizeTag(s) && h('small', prizeTag(s)), s.kind === 'help' ? helpName(s.help) : sectorText(s))));
    const prizes = Panel({ title: '¿Qué puede tocar hoy?', icon: 'regalo', pad: 'sm', class: 'rul-prizes' }, h('ul.rul-prizes__list', prizeItems));

    const talk = h('div.rul-talk', h('div.rul-talk__lumi', lumi.el), bubble);
    paintAction();
    body.replaceChildren(h('div.rul__grid', stage, talk, action, prizes));
    fx.stagger([stage, talk, action, prizes], { step: 70 });
  }

  function markPrize(index, on = true) {
    prizeItems.forEach((li) => li.classList.toggle('is-won', on && Number(li.dataset.index) === index));
  }

  function paintAction() {
    const W = D.wheel;
    spinBtn = null;
    if (W.available) {
      spinBtn = Button({
        label: '¡Girar!', sub: W.spinsPerDay > 1 ? `Te quedan ${W.spinsLeft} tiradas` : 'Tu tirada gratis de hoy', icon: 'ruleta', size: 'xl', shine: true, sound: 'clickBig', class: 'rul-action__btn',
        attrs: { 'data-autofocus': '', 'data-focus-key': 'rul-girar' }, onClick: () => { spin(); },
      });
      action.replaceChildren(spinBtn, h('p.rul-action__hint', 'Una tirada gratis al día. ¡Mañana habrá otros premios!'));
      bubble.setText('¡Hoy tienes una tirada gratis! ¿Qué te tocará?');
      lumi.setMood('point', 2600);
      markPrize(-1, false);
      return;
    }
    const last = W.lastResult;
    const sec = last ? (W.sectors ?? []).find((s) => s.index === last.index) ?? last : null;
    const clock = Countdown(ctx, D.nextDayInMs, { format: fmtClock, class: 'rul-used__clock', onEnd: () => ctx.timeout(load, 1500) });
    action.replaceChildren(h('div.rul-used',
      sec ? h('div.rul-used__won',
        h('span.rul-used__icon', { aria: { hidden: 'true' } }, sectorArt(sec)),
        h('span.rul-used__text', h('small', 'Hoy te ha tocado'), h('strong', sectorText(sec)))) : h('div.rul-used__won', h('span.rul-used__text', h('strong', 'Hoy ya has girado la ruleta'))),
      h('div.rul-used__next', { role: 'timer', aria: { label: 'Tiempo que falta para la siguiente tirada gratis' } }, h('span.rul-used__label', 'Siguiente tirada gratis en'), clock)));
    bubble.setText('¡Mañana la ruleta tendrá premios nuevos! Te espero aquí.');
    if (sec) markPrize(sec.index);
  }

  /* ================================================================ */
  /* Girar                                                              */
  /* ================================================================ */
  async function spin() {
    if (spinning || !D?.wheel?.available || !wheel) return;
    spinning = true;
    el.classList.add('rul--spinning');
    action.replaceChildren(h('p.rul-action__spin', { role: 'status' }, h('span.rul-action__spinicon', { aria: { hidden: 'true' } }, icon('ruleta', { size: null })), '¡Girando…!'));
    spinBtn = null;
    banner.hidden = true;
    const before = snapshot(session.me);
    lumi.setMood('surprised', 6000);
    bubble.setText('¡Allá va! Que haya suerte…');
    sfx.play('whoosh');

    let error = null;
    const request = api.post('/daily/wheel/spin').then((res) => { pending = res; return res; }, (e) => { error = e; return null; });
    try {
      await spinUntil(request);
      const res = await request;
      if (ctx.signal.aborted) return;
      if (!res) {
        // no se pudo girar (sin conexión, o ya se había girado en otra pestaña): se dice y se vuelve a preguntar al servidor
        lumi.setMood('think', 2400);
        const already = actionError(ctx, error);
        bubble.setText(already ? 'Hoy ya habías girado la ruleta. ¡Mañana, otra!' : '¡Ups! La ruleta se ha atascado. Prueba otra vez.');
        await load();
        return;
      }
      // ¡premio!
      D.wheel.available = false; D.wheel.spinsLeft = 0; D.wheel.lastResult = { index: res.index, kind: res.sector?.kind, label: res.sector?.label };
      sfx.play('wheelStop');
      markPrize(res.index);
      lumi.setMood('celebrate', 3000);
      banner.replaceChildren(h('span.rul-banner__icon', sectorArt(res.sector ?? {})), h('strong', `¡${sectorText(res.sector)}!`));
      banner.hidden = false;
      if (!reducedMotion()) animate(banner, [{ transform: 'translate(-50%, -50%) scale(.3)', opacity: 0 }, { transform: 'translate(-50%, -50%) scale(1)', opacity: 1 }], { duration: 460, easing: 'spring' });
      ctx.particles.starBurst(wheelBox, { count: 20 });
      ctx.particles.confetti({ at: wheelBox, count: 70 });
      bubble.setText(`${line('win', '¡Toma ya!')} Te ha tocado: ${sectorText(res.sector).replace(/^./, (c) => c.toLowerCase())}.`);
      await wait(reducedMotion() ? 500 : 1300, ctx.signal).catch(() => {});
      if (ctx.signal.aborted) return;
      await showRewards(res.rewards, { before, title: 'Premio de la ruleta', gemsKicker: '¡Qué suerte!' });   // aquí las gemas sí son de la suerte
      applyWallet(ctx, res.wallet); pending = null;
      if (ctx.signal.aborted) return;
      banner.hidden = true;
      paintAction();
      fx.popIn(action.firstElementChild, { duration: 380 });
      await session.refresh().catch(() => {});
    } finally {
      spinning = false;
      el.classList.remove('rul--spinning');
      if (!ctx.signal.aborted && action.querySelector('.rul-action__spin')) paintAction();
    }
  }

  /* ================================================================ */
  /* Carga                                                              */
  /* ================================================================ */
  async function load() {
    try {
      D = await api.get('/daily', { signal: ctx.signal });
      if (D.wheel.off) {       // apagada por el profe: la tirada de otro día no se pierde, simplemente hoy no hay
        spinBtn = null;
        body.replaceChildren(RestingState(ctx, { title: 'La ruleta está descansando', text: 'Tu profe la ha apagado por ahora. ¡Las misiones y la recompensa diaria siguen dando premios!',
          actions: Button({ label: 'Ver misiones', icon: 'misiones', href: '#/misiones', attrs: { 'data-autofocus': '' } }) }));
        return;
      }
      paint();
    } catch (e) {
      if (e?.name === 'AbortError') return;
      body.replaceChildren(loadError(ctx, e, async () => { body.replaceChildren(skeleton()); await load(); }));
    }
  }
  const loaded = load();
  onControl(ctx, () => { if (!spinning) load(); });
  ctx.keys?.({ g: () => { if (!spinning) spinBtn?.press?.(); } });

  return {
    el,
    async onShow() {
      await loaded;
      if (ctx.signal.aborted || !D) return;
      spinBtn?.focus({ preventScroll: true });
      session.refresh().catch(() => {});
    },
  };
}
