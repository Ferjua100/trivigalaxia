// TriviGalaxia — celebración de «día nuevo»: los días que ha venido y, si la recompensa diaria está por recoger, la invitación a
// recogerla. Con lo que viene después, sea mañana o la semana que viene.
//
//   const r = await showNewDay(ctx, newDay, { reward: loginReward | null });
//   r === 'claim'  → el jugador ha pulsado «Recoger mi premio»
//
// `newDay` es el de GET /api/me (docs/API.md §3): { streak: los días que ha venido, previousStreak, rewards }.
// `previousStreak` puede faltar (aviso reconstruido en el cliente): entonces no se cuenta desde el número anterior.

import { h, animate, countUp, plural, reducedMotion, wait } from '/js/core/dom.js';
import { openModal, Button } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { guideEl } from '/js/art/guias/index.js';
import { dayRewardText, pl, guardModal } from './comun.js';

/**
 * @param {object} ctx
 * @param {{ streak: number, previousStreak?: number }} nd
 * @param {{ reward?: object|null }} [o]  reward = `loginReward` de GET /api/daily (o null si no se pudo cargar)
 * @returns {Promise<'claim'|'play'|undefined>}
 */
export async function showNewDay(ctx, nd, o = {}) {
  const n = Math.max(1, nd.streak ?? 1), first = n === 1;
  const { calendar = [], cycleDay, available } = o.reward ?? {};
  const today = available ? calendar[cycleDay - 1] : null, next = calendar[cycleDay % calendar.length];

  const num = h('span.inicio-nd__num.t-num', String(n));
  const cal = h('div.inicio-nd__cal', { aria: { hidden: 'true' } }, icon('calendario', { size: 78 }));
  const counter = h('div.inicio-nd__counter', { role: 'img', aria: { label: `Has venido ${plural(n, 'día', 'días')}` } },
    cal, h('div.inicio-nd__count', h('span.inicio-nd__unit', 'Has venido'), h('span.inicio-nd__unit', num, ` ${pl(n, 'día', 'días')}`)));

  // el camino de los siete premios: los que lleva, el de hoy y el gordo al final
  const steps = calendar.map((d) => h('i', { class: { 'is-done': d.day < cycleDay || (d.day === cycleDay && !today), 'is-today': d.day === cycleDay && !!today, 'is-big': d.day === 7 } }, d.day === 7 ? icon('cofre-oro', { size: null }) : null));
  const trail = steps.length ? h('div.inicio-nd__trail', { aria: { hidden: 'true' } }, steps) : null;

  const prize = today ? h('p.inicio-nd__prize', h('span.t-label', today.chest ? '¡Hoy toca el premio gordo!' : 'Tu premio de hoy'), h('strong', dayRewardText(today))) : null;
  const after = h('p.inicio-nd__next', next ? ['El próximo día que entres: ', h('b', dayRewardText(next))] : 'Cada día que entras, un premio más.');

  let m;
  const actions = today
    ? [Button({ label: '¡Recoger mi premio!', icon: 'regalo', size: 'lg', shine: true, sound: 'clickBig', onClick: () => m.close('claim'), attrs: { 'data-autofocus': '' } })]
    : [Button({ label: '¡A jugar!', icon: 'jugar', size: 'lg', onClick: () => m.close('play'), attrs: { 'data-autofocus': '' } })];

  m = openModal({
    title: first ? '¡Hoy es tu primer día!' : '¡Qué bien que has venido!', class: 'inicio-nd', size: 'sm', sound: false,
    hero: guideEl({ size: 128, mood: first ? 'wave' : 'celebrate', animated: true }),
    content: [counter, trail, prize, after],
    actions,
  });

  // celebración: el número cuenta desde los días que llevaba y el calendario da un salto
  ctx.sfx.play(first ? 'notify' : 'levelUp');
  if (!reducedMotion()) {
    const from = Number.isFinite(nd.previousStreak) && nd.previousStreak < n ? nd.previousStreak : null;
    animate(cal, [{ transform: 'scale(.2) rotate(-25deg)', opacity: 0 }, { transform: 'scale(1.25) rotate(6deg)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], { duration: 700, easing: 'out' });
    if (from != null) { num.textContent = String(from); wait(520).then(() => { if (m.isOpen) { countUp(num, from, n, 500); animate(num, [{ transform: 'scale(1)' }, { transform: 'scale(1.5)' }, { transform: 'scale(1)' }], { duration: 520, easing: 'spring', fill: 'none' }); ctx.sfx.play('combo', { level: Math.min(8, n) }); } }); }
    steps.forEach((st, i) => animate(st, [{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: 360, delay: 350 + i * 70, easing: 'spring', fill: 'backwards' }));
    if (!first) wait(420).then(() => { if (m.isOpen) { ctx.particles.confetti({ count: 70 }); ctx.particles.starBurst(cal, { count: 12, color: '#FFB703' }); } });
  }
  guardModal(m);
  return m.closed;
}
