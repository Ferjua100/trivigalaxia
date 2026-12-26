// TriviGalaxia — piezas del centro del juego (inicio, menús, misiones, recompensa diaria).
//
//   import { Stage, Section, ModeCard, MissionRow, DailyStrip, StatTile } from '/js/ui/index.js';
//
//   ModeCard({ title: 'Campaña', sub: 'Planeta 3 de 23', tone: 'violet', art: planetEl(pack, { size: null }), progress: .14, href: '#/aventura' })
//   MissionRow({ icon: 'fuego', title: 'Acierta 5 seguidas', value: 3, goal: 5, reward: { coins: 60 }, onClaim: async (row) => { ... } })
//   DailyStrip({ days: DAILY_REWARDS, today: 2, onClaim: async (i, cell) => { ... } })
//
// Maqueta de referencia: #/dev/maqueta-inicio (public/js/views/dev-maqueta-inicio.js).

import { h, animate, fmtNumber, toNode, fx } from '../core/dom.js';
import { sfx } from '../audio/sfx.js';
import { glyph, iconNode } from './glyphs.js';
import { ProgressBar } from './progress.js';
import { Button } from './button.js';
import { RewardChips } from './rewards.js';

/* ------------------------------------------------------------------ */
/* Escenario y secciones                                               */
/* ------------------------------------------------------------------ */

/**
 * Escenario: una «ventana al espacio» con profundidad para la zona principal de una pantalla (héroe del inicio,
 * cabecera de un planeta, sala de espera...). El decorado va detrás, recortado por el marco; el contenido, delante.
 * o: { backdrop: [nodos decorativos], tone: 'night'|'dawn'|'aurora', pad: 'md'|'lg'|'none', class, tag = 'section', aria }
 * Propiedades: .back (capa de decorado), .body (contenido)
 */
export function Stage(o = {}, ...children) {
  const back = h('div.stage__back', { aria: { hidden: 'true' } }, h('span.stage__stars'), h('span.stage__haze'), o.backdrop ?? null);
  const body = h('div.stage__body', children);
  const el = h(o.tag ?? 'section', { class: ['stage', `stage--${o.tone ?? 'night'}`, o.pad && o.pad !== 'md' ? `stage--pad-${o.pad}` : null, o.class], aria: o.aria }, back, body);
  el.back = back; el.body = body;
  return el;
}

/**
 * Bloque con título dentro de una pantalla.
 * o: { title, icon, action (nodo a la derecha: enlace «Ver todas», contador...), level = 2, class }
 */
export function Section(o = {}, ...children) {
  const head = o.title || o.action
    ? h('div.section__head', h(`h${o.level ?? 2}.section__title`, o.icon ? h('span.section__icon', iconNode(o.icon)) : null, o.title ?? ''), o.action ?? null)
    : null;
  return h('section', { class: ['section', o.class] }, head, children);
}

/* ------------------------------------------------------------------ */
/* Tarjeta de modo de juego                                            */
/* ------------------------------------------------------------------ */

export const MODE_TONES = ['violet', 'pink', 'blue', 'cyan', 'teal', 'green', 'gold', 'orange'];

/**
 * Tarjeta grande y colorida para elegir modo / destino. Toda ella es un botón (o enlace).
 * o: { title, sub, art (nodo SVG | nombre de icono), tone (MODE_TONES), size: 'md'|'lg'|'row', progress: 0..1, progressLabel,
 *      badge (texto: 'NUEVO', '2×'...), locked, lockText ('Nivel 5'), onLocked(), href, onClick, sound = 'click', ariaLabel, class }
 * Métodos: setSub(t), setBadge(t|null), setProgress(v)
 */
export function ModeCard(o = {}) {
  const tone = MODE_TONES.includes(o.tone) ? o.tone : 'violet';
  const sub = h('span.modecard__sub', o.sub ?? ''); sub.hidden = !o.sub;
  const badge = h('span.modecard__badge', { aria: { hidden: 'true' } }, o.badge ?? ''); badge.hidden = !o.badge;
  const bar = o.progress != null ? ProgressBar({ value: o.progress, size: 'sm', shine: false, color: '#fff', label: o.progressLabel, ariaLabel: `Progreso de ${o.title ?? ''}` }) : null;
  const interactive = !o.locked || o.onLocked;
  const el = h(o.href && !o.locked ? 'a' : 'button', {
    class: ['modecard', `modecard--${tone}`, o.size && o.size !== 'md' ? `modecard--${o.size}` : null, { 'is-locked': o.locked }, o.class],
    href: o.href && !o.locked ? o.href : undefined, type: o.href && !o.locked ? undefined : 'button',
    aria: { label: o.ariaLabel ?? [o.title, o.sub, o.badge, o.locked ? `Bloqueado. ${o.lockText ?? ''}` : null].filter(Boolean).join('. '), disabled: o.locked && !interactive ? 'true' : undefined },
  },
  h('span.modecard__shine', { aria: { hidden: 'true' } }),
  o.art ? h('span.modecard__art', { aria: { hidden: 'true' } }, iconNode(o.art)) : null,
  h('span.modecard__body', h('span.modecard__title', o.title ?? ''), o.locked ? null : sub, bar && !o.locked ? h('span.modecard__bar', bar) : null,
    o.locked ? h('span.modecard__lock', { aria: { hidden: 'true' } }, glyph('lock'), h('span', o.lockText ?? 'Bloqueado')) : null),
  badge);
  el.addEventListener('click', (ev) => {
    if (o.locked) { ev.preventDefault(); sfx.play('error'); fx.wiggle(el); o.onLocked?.(ev); return; }
    sfx.play(o.sound ?? 'click'); o.onClick?.(ev);
  });
  el.setSub = (t) => { sub.textContent = t ?? ''; sub.hidden = !t; return el; };
  el.setBadge = (t) => { badge.textContent = t ?? ''; badge.hidden = !t; return el; };
  el.setProgress = (v) => { bar?.setValue(v); return el; };
  return el;
}

/* ------------------------------------------------------------------ */
/* Misión                                                              */
/* ------------------------------------------------------------------ */

/**
 * Fila de misión: icono, título, barra de progreso y premio. Al completarse ofrece «Recoger».
 * o: { icon (nombre de icono | nodo), title, value = 0, goal = 1, reward (objeto rewards → RewardChips) | rewardNode,
 *      claimed, onClaim(row, boton) (puede ser async; al terminar la fila queda «recogida»), claimLabel = 'Recoger', class }
 * Métodos: setProgress(value), setClaimed(bool = true), state ('progress' | 'ready' | 'claimed')
 */
export function MissionRow(o = {}) {
  const goal = Math.max(1, o.goal ?? 1);
  let value = Math.min(goal, o.value ?? 0);
  let claimed = !!o.claimed;
  const bar = ProgressBar({ value: value / goal, size: 'sm', color: 'ok', shine: false, ariaLabel: `Progreso: ${value} de ${goal}` });
  const count = h('span.mission__count');
  const reward = h('div.mission__reward', o.rewardNode ?? (o.reward ? RewardChips(o.reward, { size: 'sm' }) : null));
  const btn = Button({ label: o.claimLabel ?? 'Recoger', size: 'sm', variant: 'success', shine: true, sound: false, onClick: async () => { await o.onClaim?.(el, btn); el.setClaimed(true); } });
  const done = h('span.mission__done', { aria: { label: 'Recogida' } }, glyph('check'));
  const side = h('div.mission__side');
  const el = h('div', { class: ['mission', o.class], role: 'group', aria: { label: o.title } },
    h('span.mission__icon', { aria: { hidden: 'true' } }, iconNode(o.icon ?? 'misiones')),
    h('div.mission__main', h('div.mission__title', o.title ?? ''), h('div.mission__progress', bar, count)),
    side);
  function sync(pop = false) {
    const state = claimed ? 'claimed' : value >= goal ? 'ready' : 'progress';
    el.dataset.state = state;
    count.textContent = `${fmtNumber(value)} / ${fmtNumber(goal)}`;
    const next = state === 'claimed' ? done : state === 'ready' ? btn : reward;
    if (side.firstChild !== next) { side.replaceChildren(next); if (pop) animate(next, [{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 420, easing: 'spring' }); }
  }
  el.setProgress = (v) => { const was = value; value = Math.max(0, Math.min(goal, v)); bar.setValue(value / goal); sync(was < goal && value >= goal); return el; };
  el.setClaimed = (v = true) => { claimed = !!v; sync(true); return el; };
  Object.defineProperty(el, 'state', { get: () => el.dataset.state });
  el.button = btn;
  sync();
  return el;
}

/* ------------------------------------------------------------------ */
/* Recompensa diaria (tira de 7 días)                                  */
/* ------------------------------------------------------------------ */

/**
 * Tira de la recompensa diaria: una casilla por premio; las recogidas salen marcadas, la de hoy late y se puede pulsar.
 * o: { days: [{ coins, gems, chest ('wood'|'silver'|'gold'), art (nodo propio), label }], today (índice 0..n-1),
 *      claimed (hoy ya recogida), onClaim(indice, casilla) (puede ser async), class }
 * Métodos: setClaimed(), todayEl. La última casilla sale destacada (premio gordo).
 */
export function DailyStrip(o = {}) {
  const days = o.days ?? [];
  const today = Math.max(0, Math.min(days.length - 1, o.today ?? 0));
  let claimed = !!o.claimed;
  const cells = days.map((d, i) => {
    const art = d.art ?? (d.chest ? iconNode(`cofre-${{ wood: 'madera', silver: 'plata', gold: 'oro' }[d.chest] ?? 'madera'}`) : d.gems ? glyph('gem') : glyph('coin'));
    const amount = d.label ?? (d.chest ? 'Cofre' : `+${fmtNumber(d.gems ?? d.coins ?? 0)}`);
    const isToday = i === today;
    const cell = h(isToday ? 'button' : 'div', {
      class: ['daily__day', { 'is-big': i === days.length - 1 }], type: isToday ? 'button' : undefined, role: isToday ? undefined : 'listitem',
      aria: { label: `Premio ${i + 1}: ${d.chest ? 'cofre' : d.gems ? `${d.gems} gemas` : `${d.coins ?? 0} monedas`}` },
    },
    h('span.daily__label', isToday ? 'Hoy' : String(i + 1)), h('span.daily__art', { aria: { hidden: 'true' } }, art), h('span.daily__amount', amount),
    h('span.daily__check', { aria: { hidden: 'true' } }, glyph('check')));
    return cell;
  });
  const el = h('div', { class: ['daily', o.class], role: 'list', aria: { label: 'Recompensa diaria' } }, cells.map((c, i) => (i === today ? h('div', { role: 'listitem', class: 'daily__slot' }, c) : c)));
  function sync() {
    cells.forEach((c, i) => {
      const state = i < today || (i === today && claimed) ? 'claimed' : i === today ? 'today' : 'locked';
      c.dataset.state = state;
      if (i === today) { c.disabled = claimed; c.setAttribute('aria-label', `${claimed ? 'Recogida' : 'Recoger la recompensa de hoy'}: ${c.querySelector('.daily__amount').textContent}`); }
    });
  }
  let busy = false;
  cells[today]?.addEventListener('click', async () => {
    if (claimed || busy) return;
    busy = true;
    try { await o.onClaim?.(today, cells[today]); el.setClaimed(); } finally { busy = false; }
  });
  el.setClaimed = () => {
    if (claimed) return el;
    claimed = true; sync();
    const check = cells[today]?.querySelector('.daily__check');
    if (check) animate(check, [{ transform: 'scale(0) rotate(-40deg)' }, { transform: 'scale(1) rotate(0)' }], { duration: 460, easing: 'spring' });
    return el;
  };
  el.todayEl = cells[today] ?? null;
  Object.defineProperty(el, 'claimed', { get: () => claimed });
  sync();
  return el;
}

/* ------------------------------------------------------------------ */
/* Dato destacado                                                      */
/* ------------------------------------------------------------------ */

/**
 * Casilla de dato (perfil, resultados, estadísticas): icono, cifra grande y etiqueta.
 * o: { icon, value, label, tone: 'accent'|'ok'|'info'|'xp'|'bad', class } · Métodos: setValue(v)
 */
export function StatTile(o = {}) {
  const val = h('span.stat__value', toNode(typeof o.value === 'number' ? fmtNumber(o.value) : o.value ?? ''));
  const el = h('div', { class: ['stat', o.tone ? `stat--${o.tone}` : null, o.class] },
    o.icon ? h('span.stat__icon', { aria: { hidden: 'true' } }, iconNode(o.icon)) : null, h('span.stat__text', val, h('span.stat__label', o.label ?? '')));
  el.setValue = (v) => { val.textContent = typeof v === 'number' ? fmtNumber(v) : String(v ?? ''); animate(val, [{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 320, easing: 'spring', fill: 'none' }); return el; };
  return el;
}
