// TriviGalaxia — celebración de «día nuevo» en el inicio: la racha sube (o empieza de nuevo, sin dramas)
// y, si la recompensa diaria está por recoger, invita a recogerla.
//
//   const r = await showNewDay(ctx, newDay, { reward: loginReward | null });
//   r === 'claim'  → el jugador ha pulsado «Recoger mi premio»
//
// `newDay` es el de GET /api/me (docs/API.md §3): { streak, previousStreak, shieldUsed, streakLost, rewards }.
// `previousStreak` puede faltar (aviso reconstruido en el cliente): entonces no se cuenta desde el número anterior.

import { h, animate, countUp, plural, reducedMotion, wait } from '/js/core/dom.js';
import { openModal, Button, Chip } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { guideEl } from '/js/art/guias/index.js';
import { dayRewardText, pl, guardModal } from './comun.js';

function texts(nd) {
  const n = nd.streak ?? 1;
  if (nd.shieldUsed) return { title: '¡Tu protector ha salvado la racha!', text: `Ayer no pudiste venir, pero tu escudo de racha te ha cubierto. ¡Sigues con ${plural(n, 'día', 'días')}!`, mood: 'cheer' };
  if (nd.streakLost) return { title: '¡Qué bien que has vuelto!', text: 'Hoy empieza una racha nueva. Entra mañana y verás cómo crece.', mood: 'wave' };
  if (n <= 1) return { title: '¡Tu racha empieza hoy!', text: 'Entra cada día: la racha crece y los premios son cada vez mejores.', mood: 'wave' };
  if (n % 7 === 0) return { title: `¡${n} días seguidos!`, text: '¡Semana completa! Hoy toca el premio gordo del calendario.', mood: 'celebrate' };
  return { title: `¡${n} días seguidos!`, text: n >= 5 ? '¡Imparable! Tu racha ya echa chispas.' : '¡Así se hace! Mañana te espera un premio todavía mejor.', mood: 'celebrate' };
}

/**
 * @param {object} ctx
 * @param {{ streak: number, previousStreak?: number, shieldUsed?: boolean, streakLost?: boolean }} nd
 * @param {{ reward?: object|null, best?: number }} [o]  reward = `loginReward` de GET /api/daily (o null si no se pudo cargar)
 * @returns {Promise<'claim'|'play'|undefined>}
 */
export async function showNewDay(ctx, nd, o = {}) {
  const n = Math.max(1, nd.streak ?? 1);
  const T = texts(nd);
  const reward = o.reward ?? null;
  const today = reward?.calendar?.find((d) => d.day === reward.cycleDay) ?? null;
  const canClaim = !!(reward?.available && today);

  const num = h('span.inicio-nd__num.t-num', String(n));
  const flame = h('div.inicio-nd__flame', { aria: { hidden: 'true' } }, icon('fuego', { size: null }));
  const counter = h('div.inicio-nd__counter', { role: 'img', aria: { label: `Racha: ${plural(n, 'día seguido', 'días seguidos')}` } },
    flame, h('div.inicio-nd__count', num, h('span.inicio-nd__unit', pl(n, 'día seguido', 'días seguidos'))));

  // el camino de la semana: 7 pasos, los que llevas, el de hoy y el premio gordo al final
  const cycle = reward?.cycleDay ?? (((n - 1) % 7) + 1);
  const steps = Array.from({ length: 7 }, (_, i) => h('i', { class: { 'is-done': i + 1 < cycle, 'is-today': i + 1 === cycle, 'is-big': i === 6 } }, i === 6 ? icon('cofre-oro', { size: null }) : null));
  const trail = h('div.inicio-nd__trail', { aria: { hidden: 'true' } }, steps);

  const chips = [];
  if (nd.shieldUsed) chips.push(Chip({ icon: 'escudo', label: 'Protector de racha usado', variant: 'info' }));
  if (o.best && n >= o.best && n > 1) chips.push(Chip({ icon: 'trofeo', label: '¡Tu mejor racha!', variant: 'accent' }));

  const prize = canClaim
    ? h('p.inicio-nd__prize', h('span.t-label', `Premio de hoy · día ${reward.cycleDay} de 7`), h('strong', dayRewardText(today)))
    : null;

  let m;
  const actions = canClaim
    ? [Button({ label: '¡Recoger mi premio!', icon: 'regalo', size: 'lg', shine: true, sound: 'clickBig', onClick: () => m.close('claim'), attrs: { 'data-autofocus': '' } })]
    : [Button({ label: '¡A jugar!', icon: 'jugar', size: 'lg', onClick: () => m.close('play'), attrs: { 'data-autofocus': '' } })];

  m = openModal({
    title: T.title, class: 'inicio-nd', size: 'sm', sound: false,
    hero: guideEl({ size: 128, mood: T.mood, animated: true }),
    content: [counter, trail, chips.length ? h('div.row.row--wrap.row--center', chips) : null, h('p', T.text), prize],
    actions,
  });

  // celebración: el número cuenta desde la racha anterior y la llama da un salto
  ctx.sfx.play(nd.streakLost || n <= 1 ? 'notify' : 'levelUp');
  if (!reducedMotion()) {
    const from = Number.isFinite(nd.previousStreak) && !nd.streakLost && nd.previousStreak < n ? nd.previousStreak : null;
    animate(flame, [{ transform: 'scale(.2) rotate(-25deg)', opacity: 0 }, { transform: 'scale(1.25) rotate(6deg)', opacity: 1, offset: 0.6 }, { transform: 'none', opacity: 1 }], { duration: 700, easing: 'out' });
    if (from != null) { num.textContent = String(from); wait(520).then(() => { if (m.isOpen) { countUp(num, from, n, 500); animate(num, [{ transform: 'scale(1)' }, { transform: 'scale(1.5)' }, { transform: 'scale(1)' }], { duration: 520, easing: 'spring', fill: 'none' }); ctx.sfx.play('combo', { level: Math.min(8, n) }); } }); }
    steps.forEach((st, i) => animate(st, [{ transform: 'scale(0)' }, { transform: 'scale(1)' }], { duration: 360, delay: 350 + i * 70, easing: 'spring', fill: 'backwards' }));
    if (!nd.streakLost && n > 1) wait(420).then(() => { if (m.isOpen) { ctx.particles.confetti({ count: 70 }); ctx.particles.starBurst(flame, { count: 12, color: '#FFB703' }); } });
  }
  guardModal(m);
  return m.closed;
}
