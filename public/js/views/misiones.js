// TriviGalaxia — MISIONES · #/misiones
//
// Las tres misiones del día y las tres de la semana, con su progreso, su premio y el botón de recoger.
// Composición (css/views/misiones.css):
//
//   .mis
//     ScreenHeader                     (acción: «Recoger todo» cuando hay algo listo)
//     .mis__grid
//       .mis__main
//         Tabs  Diarias | Semanales    cada pestaña: cuenta atrás + 3 MissionRow (+ el cofre extra en las diarias)
//       aside.mis__side
//         Stage.mis-lumi               Lumi con una frase útil
//         .mis-how                     cómo funcionan (lo no recogido se pierde al cambiar)
//
// Datos: GET /api/missions · POST /api/missions/:id/claim · POST /api/missions/claim-all.
// El progreso lo lleva el servidor (jugando); aquí solo se enseña y se recogen los premios.

import { h, useCss, fx, fmtNumber, plural, animate, reducedMotion } from '/js/core/dom.js';
import { Stage, Button, LinkButton, ScreenHeader, SpeechBubble, Tabs, Badge, MissionRow, SkeletonRows, Skeleton, EmptyState, showRewards } from '/js/ui/index.js';
import { glyph } from '/js/ui/glyphs.js';
import { createGuide, chestEl, icon, currentGuide, guideInfo } from '/js/art/index.js';
import { line } from '/js/art/guias/frases/index.js';
import { onControl } from '/js/core/control.js';
import { playPath } from '/js/core/games.js';
import { missionIcon, pl, fmtLeft, Countdown, snapshot, applyWallet, isBigReward, installNavBadges, loadError, actionError, chestName } from './inicio/comun.js';

const TAB_KEY = 'tg:misiones:pestana';

export default async function misiones(ctx) {
  await useCss('/css/views/misiones.css');
  const { api, session, sfx } = ctx;
  installNavBadges();

  let M = null;             // GET /api/missions
  let shown = false;
  let busyAll = false;
  let tabs = null;
  const lumi = createGuide({ size: '100%', mood: 'wave' });
  ctx.onCleanup(() => lumi.destroy());
  const bubble = SpeechBubble({ text: '¡Vamos a por las misiones de hoy!', tail: 'left' });

  const claimAllBtn = Button({ label: 'Recoger todo', icon: 'regalo', variant: 'success', size: 'md', shine: true, sound: 'clickBig', class: 'mis-all', onClick: claimAll, attrs: { 'data-focus-key': 'mis-todo' } });
  claimAllBtn.hidden = true;
  const head = ScreenHeader({ title: 'Misiones', icon: 'misiones', back: '/inicio', actions: [claimAllBtn] });
  const body = h('div.mis__body', skeleton());
  const el = h('section.view--wide.mis', head, body);

  function skeleton() {
    return h('div.mis__grid', { aria: { busy: 'true', label: 'Cargando tus misiones' } },
      h('div.mis__main', Skeleton({ variant: 'block', height: '3rem' }), SkeletonRows({ rows: 3 }), Skeleton({ variant: 'block', height: '5.5rem' })),
      h('div.mis__side', Skeleton({ variant: 'block', height: '9rem' }), Skeleton({ variant: 'block', height: '8rem' })));
  }

  /* ================================================================ */
  /* Una pestaña (periodo)                                              */
  /* ================================================================ */
  const hosts = { daily: h('div.mis-period'), weekly: h('div.mis-period') };
  const badges = { daily: Badge({ count: 0 }), weekly: Badge({ count: 0 }) };
  const claimableIn = (period) => (M?.[period]?.missions ?? []).filter((m) => m.claimable).length;
  const totalClaimable = () => claimableIn('daily') + claimableIn('weekly');

  function paintPeriod(period) {
    const P = M[period], list = P?.missions ?? [];
    const host = hosts[period];
    if (!list.length) {
      host.replaceChildren(EmptyState({ kind: 'misiones', size: 150, title: 'Aquí no hay misiones ahora mismo', text: 'Vuelve en un ratito: seguro que llegan nuevas.' }));
      return;
    }
    const rows = list.map((m) => {
      const row = MissionRow({
        icon: missionIcon(m), title: m.name, value: m.progress, goal: m.target, reward: m.reward, claimed: m.claimed, class: 'mis-row',
        onClaim: (r, btn) => claimOne(period, m, r, btn),
      });
      row.button?.setAttribute('aria-label', `Recoger el premio de «${m.name}»`);
      row.dataset.id = m.id;
      return row;
    });
    const done = list.filter((m) => m.claimed).length;
    const timer = h('p.mis-period__timer',
      h('span.mis-period__left', icon('reloj', { size: 18, mono: true }), h('span', period === 'daily' ? 'Cambian en ' : 'Cambian en ', h('b', Countdown(ctx, P.resetsInMs, { onEnd: () => ctx.timeout(load, 1500) })))),
      h('span.mis-period__count', `${done} de ${list.length} recogidas`));
    const kids = [timer, h('div.mis-list', { role: 'list', aria: { label: period === 'daily' ? 'Misiones de hoy' : 'Misiones de la semana' } }, rows)];
    if (period === 'daily' && P.bonus) kids.push(bonusCard(P.bonus));
    if (period === 'weekly') kids.push(h('p.mis-period__note', icon('gema', { size: 18 }), h('span', 'Las misiones semanales son más largas… ¡y dan gemas! Tienes hasta el domingo por la noche.')));
    host.replaceChildren(...kids);
  }

  /** Tarjeta del cofre extra por recoger las tres diarias. */
  function bonusCard(b) {
    const total = b.total ?? 3, got = Math.min(total, b.claimed ?? 0);
    const pips = h('span.mis-bonus__pips', { role: 'img', aria: { label: `${got} de ${total} misiones recogidas` } },
      Array.from({ length: total }, (_, i) => h('i', { class: { 'is-on': i < got } }, i < got ? glyph('check') : null)));
    return h('div.mis-bonus', { class: { 'is-done': b.granted }, role: 'group', aria: { label: 'Cofre extra' } },
      h('span.mis-bonus__art', { aria: { hidden: 'true' } }, chestEl(b.chest ?? 'wood', { size: null, open: !!b.granted, animated: !b.granted && got === total - 1 })),
      h('div.mis-bonus__text',
        h('strong', b.granted ? '¡Cofre extra conseguido!' : 'Cofre extra'),
        h('span', b.granted ? `Tienes un ${chestName(b.chest ?? 'wood').toLowerCase()} esperándote.` : `Recoge las ${total} misiones de hoy y te llevas un ${chestName(b.chest ?? 'wood').toLowerCase()}.`)),
      b.granted ? LinkButton({ label: 'Ver mis cofres', href: '#/cofres', class: 'mis-bonus__go' }) : pips);
  }

  /* ================================================================ */
  /* Lo que cambia al recoger                                           */
  /* ================================================================ */
  function paintMeta() {
    const d = claimableIn('daily'), w = claimableIn('weekly'), all = d + w;
    badges.daily.set(d); badges.weekly.set(w);
    claimAllBtn.hidden = all < 1;
    claimAllBtn.setLabel(all > 1 ? `Recoger todo (${all})` : 'Recoger todo');
    bubble.setText(sayNow());
    if (!shown) bubble.classList.remove('anim-pop-in');
  }
  function sayNow() {
    const all = totalClaimable();
    if (all > 0) { lumi.setMood('cheer', 2600); return all === 1 ? '¡Tienes un premio listo! Recógelo antes de que cambien las misiones.' : `¡Tienes ${all} premios listos! Recógelos antes de que cambien las misiones.`; }
    const daily = M?.daily?.missions ?? [];
    if (daily.length && daily.every((m) => m.claimed)) { lumi.setMood('celebrate', 2600); return `${line('win')} ¡Has hecho todas las misiones de hoy! Mañana te traigo otras nuevas.`.trim(); }
    const near = [...daily, ...(M?.weekly?.missions ?? [])].filter((m) => !m.completed && m.progress > 0).sort((a, b) => b.progress / b.target - a.progress / a.target)[0];
    if (near) { const left = near.target - near.progress; lumi.setMood('point', 2600); return `¡Ya casi! Te ${left === 1 ? 'falta 1' : `faltan ${fmtNumber(left)}`} para «${near.name}».`; }
    lumi.setMood('happy', 2600);
    return 'Las misiones se completan jugando. ¡Elige una y a por ella!';
  }

  function paint() {
    paintPeriod('daily'); paintPeriod('weekly');
    if (!tabs) {
      let start = 'daily';
      try { start = sessionStorage.getItem(TAB_KEY) === 'weekly' ? 'weekly' : 'daily'; } catch { /* */ }
      if (claimableIn('daily') === 0 && claimableIn('weekly') > 0) start = 'weekly';
      tabs = Tabs({
        label: 'Tipo de misión', fill: true, value: start, class: 'mis-tabs',
        tabs: [
          { id: 'daily', label: 'Diarias', icon: 'calendario', badge: badges.daily, content: hosts.daily },
          { id: 'weekly', label: 'Semanales', icon: 'trofeo', badge: badges.weekly, content: hosts.weekly },
        ],
        onChange: (id) => { try { sessionStorage.setItem(TAB_KEY, id); } catch { /* */ } },
      });
      const how = h('aside.mis-how', { aria: { label: 'Cómo funcionan las misiones' } },
        h('h2.mis-how__title', '¿Cómo funcionan?'),
        h('ul.mis-how__list',
          h('li', icon('jugar', { size: 20 }), h('span', 'Se completan solas mientras juegas.')),
          h('li', icon('regalo', { size: 20 }), h('span', 'Cuando una esté lista, pulsa ', h('b', 'Recoger'), ' para llevarte el premio.')),
          h('li.mis-how__warn', icon('reloj', { size: 20 }), h('span', 'Los premios que no recojas ', h('b', 'se pierden'), ' cuando cambian las misiones: las diarias, cada noche; las semanales, cada lunes.'))));
      const play = Button({ label: '¡A jugar!', sub: 'Las misiones avanzan jugando', icon: 'jugar', size: 'lg', block: true, href: playPath(), class: 'mis-play', attrs: { 'data-focus-key': 'mis-jugar' } });
      const side = h('div.mis__side', Stage({ class: 'mis-lumi', aria: { label: guideInfo(currentGuide()).name } }, h('div.mis-lumi__art', lumi.el), bubble), how, play);
      body.replaceChildren(h('div.mis__grid', h('div.mis__main', tabs), side));
    }
    paintMeta();
  }

  /* ================================================================ */
  /* Recoger                                                            */
  /* ================================================================ */
  async function claimOne(period, m, row, btn) {
    const before = snapshot(session.me);
    let res;
    try { res = await api.post(`/missions/${encodeURIComponent(m.id)}/claim`); }
    catch (e) { actionError(ctx, e); if (e?.name !== 'AbortError') ctx.timeout(load, 0); return; }
    sfx.play('achievement');
    ctx.particles.starBurst(btn, { count: 14 });
    Object.assign(m, res.mission ?? { claimed: true, claimable: false });
    const b = M.daily?.bonus;
    if (period === 'daily' && b) { b.claimed = Math.min(b.total ?? 3, (b.claimed ?? 0) + 1); if (res.bonus) b.granted = true; }
    const r = res.rewards ?? {};
    if (isBigReward(r)) await showRewards(r, { before, title: res.bonus ? '¡Misiones del día completadas!' : 'Misión completada' });
    else {
      if (r.xp > 0) ctx.fx.floatText(`+${fmtNumber(r.xp)} XP`, btn, { color: 'var(--xp-hi)', size: 'md' });
      await ctx.chrome.topbar.coins.collect(btn, r.coins ?? 0);
    }
    applyWallet(ctx, res.wallet);
    if (ctx.signal.aborted) return;
    // el resto de la pestaña (contador, cofre extra) se repinta cuando la fila ya está marcada
    ctx.timeout(() => { repaintExtras(period); paintMeta(); }, 30);
    session.refresh().catch(() => {});
  }
  function repaintExtras(period) {
    const host = hosts[period], P = M[period];
    const count = host.querySelector('.mis-period__count');
    const list = P?.missions ?? [];
    if (count) count.textContent = `${list.filter((x) => x.claimed).length} de ${list.length} recogidas`;
    const old = host.querySelector('.mis-bonus');
    if (old && P.bonus) { const card = bonusCard(P.bonus); old.replaceWith(card); if (!reducedMotion()) animate(card, [{ transform: 'scale(.96)' }, { transform: 'scale(1.03)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'spring', fill: 'none' }); }
  }

  async function claimAll() {
    if (busyAll || !M) return;
    busyAll = true;
    const before = snapshot(session.me);
    try {
      let res;
      try { res = await api.post('/missions/claim-all'); }
      catch (e) { actionError(ctx, e); if (e?.name !== 'AbortError') await load(); return; }
      const n = res.claimed?.length ?? 0;
      if (!n) { await load(); return; }
      sfx.play('achievement');
      lumi.setMood('celebrate', 2600);
      for (const btn of body.querySelectorAll('.mission[data-state="ready"] .btn')) ctx.particles.starBurst(btn, { count: 10 });
      // se marcan las filas al momento y luego se celebra
      const byId = new Map(res.claimed.map((c) => [c.id, c]));
      for (const period of ['daily', 'weekly']) {
        for (const m of M[period]?.missions ?? []) if (byId.has(m.id)) Object.assign(m, byId.get(m.id));
        if (period === 'daily' && M.daily?.bonus) { const b = M.daily.bonus; b.claimed = (M.daily.missions ?? []).filter((x) => x.claimed).length; if (res.bonus) b.granted = true; }
        paintPeriod(period);
      }
      paintMeta();
      await showRewards(res.rewards, { before, title: n === 1 ? 'Misión completada' : `¡${plural(n, 'misión completada', 'misiones completadas')}!` });
      applyWallet(ctx, res.wallet);
      await session.refresh().catch(() => {});
      if (!ctx.signal.aborted) await load();
    } finally { busyAll = false; }
  }

  /* ================================================================ */
  /* Carga                                                              */
  /* ================================================================ */
  async function load() {
    try {
      M = await api.get('/missions', { signal: ctx.signal });
      const first = !tabs;
      paint();
      if (first) {
        fx.stagger([body.querySelector('.mis-tabs .tabs__list'), ...hosts[tabs.value].children, ...body.querySelectorAll('.mis-lumi, .mis-how')], { step: 55 });
        fx.enter(bubble, 'popIn', { duration: 420, delay: 380 });
      }
    } catch (e) {
      if (e?.name === 'AbortError') return;
      tabs = null;
      claimAllBtn.hidden = true;
      body.replaceChildren(loadError(ctx, e, async () => { body.replaceChildren(skeleton()); await load(); }));
    }
  }
  const loaded = load();
  // si el profe apaga un modo, el servidor cambia las misiones que ya no se pueden hacer
  onControl(ctx, () => load());
  ctx.keys?.({ r: () => { if (!claimAllBtn.hidden) claimAllBtn.press?.(); } });

  return {
    el,
    async onShow() {
      shown = true;
      await loaded;
      if (ctx.signal.aborted || !M || !tabs) return;
      session.refresh().catch(() => {});
    },
  };
}
