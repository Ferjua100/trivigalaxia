// TriviGalaxia — barras de progreso, barra de nivel/XP, esqueletos, spinner y pantalla de carga.
//
//   import { ProgressBar, XpBar, Skeleton, Spinner, LoadingScreen } from '/js/ui/index.js';
//   const bar = ProgressBar({ value: 0.3, color: 'ok', label: '3 / 10' });
//   bar.setValue(0.8);  bar.setLabel('8 / 10');
//   const xp = XpBar({ totalXp: 1240 });            // calcula nivel con levelFromXp (shared/constants.js)
//   await xp.animateTo(1600, { onLevelUp: (lvl) => ... });
//   const ls = LoadingScreen({ title: 'Viajando al planeta...', art: mascota });  ls.setProgress(0.4);  ls.remove();
//   RankMedal(me.level, { size: null, number: true })   // insignia de rango EN GRANDE (cabecera, perfil, Camino); junto a un nombre: RankBadge (rank.js)

import { h, s, animate, countUp, fmtNumber, reducedMotion, wait, toNode, useCss } from '../core/dom.js';
import { levelFromXp, xpToNext, MAX_LEVEL } from '/shared/constants.js';
import { rankFor } from '/shared/levels.js';
import { sfx } from '../audio/sfx.js';
import { iconNode } from './glyphs.js';
import { safeArt } from '../core/art.js';
import { RankBadge } from './rank.js';

const COLORS = ['accent', 'ok', 'xp', 'info', 'bad', 'warn', 'coin'];

/**
 * Barra de progreso con brillo animado y llenado suave.
 * o: { value: 0..1, color: 'accent'|'ok'|'xp'|'info'|'bad'|'warn'|'coin'|<color CSS>, size: 'sm'|'md'|'lg',
 *      label: texto a la derecha, striped, shine=true, ariaLabel, animateIn=false (llenar desde 0 al montarse) }
 * Métodos: setValue(v, { animate=true }), setLabel(t), value
 */
export function ProgressBar(o = {}) {
  let value = Math.max(0, Math.min(1, o.value ?? 0));
  const fill = h('div.pbar__fill');
  const track = h('div.pbar__track', fill);
  const label = h('span.pbar__label', o.label ?? '');
  if (o.label == null) label.hidden = true;
  const named = COLORS.includes(o.color ?? 'accent');
  const el = h('div', {
    class: ['pbar', named ? `pbar--${o.color ?? 'accent'}` : null, o.size && o.size !== 'md' ? `pbar--${o.size}` : null, { 'pbar--striped': o.striped, 'pbar--no-shine': o.shine === false }, o.class],
    role: 'progressbar', aria: { valuemin: 0, valuemax: 100, valuenow: Math.round(value * 100), label: o.ariaLabel ?? 'Progreso' },
    style: named ? null : { '--pbar-c': o.color, '--pbar-hi': o.color },
  }, track, label);
  const paint = () => { fill.style.setProperty('--p', String(value)); el.setAttribute('aria-valuenow', String(Math.round(value * 100))); el.classList.toggle('is-full', value >= 1); };
  el.setValue = (v, { animate: anim = true } = {}) => {
    value = Math.max(0, Math.min(1, Number(v) || 0));
    if (!anim) { el.classList.add('pbar--instant'); paint(); void fill.offsetWidth; el.classList.remove('pbar--instant'); }
    else paint();
    return el;
  };
  el.setLabel = (t) => { label.hidden = t == null; label.textContent = t ?? ''; return el; };
  Object.defineProperty(el, 'value', { get: () => value });
  if (o.animateIn && !reducedMotion()) {
    fill.style.setProperty('--p', '0');
    requestAnimationFrame(() => requestAnimationFrame(paint));
  } else { el.classList.add('pbar--instant'); paint(); requestAnimationFrame(() => el.classList.remove('pbar--instant')); }
  return el;
}

function rosette(cx, cy, R, r, n) {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const rad = i % 2 ? r : R; const a = -Math.PI / 2 + (i * Math.PI) / n;
    d += `${i ? 'L' : 'M'}${(cx + Math.cos(a) * rad).toFixed(2)} ${(cy + Math.sin(a) * rad).toFixed(2)}`;
  }
  return d + 'Z';
}
/** Insignia de nivel: roseta lila de 12 puntas (el número se pone encima con HTML). */
export function levelBadgeSvg() {
  return s('svg', { viewBox: '0 0 64 64', 'aria-hidden': 'true' },
    s('path', { d: rosette(32, 34.5, 30, 26, 12), fill: '#5A2FC9', stroke: '#5A2FC9', 'stroke-width': 3, 'stroke-linejoin': 'round' }),
    s('path', { d: rosette(32, 31, 30, 26, 12), fill: '#B58CFF', stroke: '#B58CFF', 'stroke-width': 3, 'stroke-linejoin': 'round' }),
    s('circle', { cx: 32, cy: 31, r: 21.5, fill: '#D9C6FF' }),
    s('circle', { cx: 32, cy: 31, r: 21.5, fill: 'none', stroke: '#8E5CF5', 'stroke-width': 2 }),
    s('path', { d: 'M15.5 24a18 18 0 0 1 9.5-9.5', fill: 'none', stroke: '#fff', 'stroke-width': 3.2, 'stroke-linecap': 'round', opacity: .95 }));
}

/** Estilos de las piezas del Camino de niveles que salen fuera de su pantalla (insignia de la barra superior, tarjeta
 *  «Siguiente premio», rango nuevo en las recompensas). Llamadas repetidas no hacen nada. */
export const useLevelsCss = () => useCss('/css/views/niveles.css');

/**
 * Insignia de rango EN GRANDE (barra superior, perfil, Camino de niveles, subida de rango): la misma de `RankBadge`
 * (rank.js, la que va junto a los nombres), que dibuja `rankEl` (art/ranks.js), sin tamaño fijo por defecto.
 * level: nivel del jugador (1-100) · o: { size = null (lo dimensiona tu CSS) | px | medida CSS, number = false (true: con el
 *   número del nivel), animated = false, class }
 * Devuelve un <svg>, o null si no hay nivel (los invitados no tienen rango) o si el dibujo fallara.
 */
export function RankMedal(level, o = {}) {
  if (!rankFor(level)) return null;
  try {
    const el = RankBadge(level, { ...o, size: o.size === undefined ? null : o.size });
    return el instanceof Element ? el : null;
  } catch (e) { console.warn('[arte] rankEl', e); return null; }
}

/**
 * Barra de nivel/XP: insignia con el nivel + barra + «120 / 300 XP».
 * o: { totalXp }  o bien  { level, xpInLevel, xpToNext }  ·  size: 'compact' | 'md' | 'lg' · showNumbers=true
 * Métodos:
 *   set({ totalXp } | { level, xpInLevel, xpToNext }, { animate=false })
 *   animateTo(totalXp, { onLevelUp(level), sound=true, msPerLevel=900 }) → Promise  (llena, sube de nivel, sigue)
 *   level, totalXp
 */
export function XpBar(o = {}) {
  let st = o.totalXp != null ? { ...levelFromXp(o.totalXp), totalXp: o.totalXp } : { level: o.level ?? 1, xpInLevel: o.xpInLevel ?? 0, xpToNext: o.xpToNext ?? 100, totalXp: null };
  const num = h('span', String(st.level));
  const badge = h('div.xpbar__level', { aria: { hidden: 'true' } }, levelBadgeSvg(), num);
  const bar = ProgressBar({ color: 'xp', value: ratio(st), ariaLabel: 'Experiencia', size: o.size === 'compact' ? 'sm' : 'md' });
  const lvlText = h('b', `Nivel ${st.level}`);
  const nums = h('span.xpbar__nums');
  const el = h('div', { class: ['xpbar', o.size === 'compact' ? 'xpbar--compact' : o.size === 'lg' ? 'xpbar--lg' : null, o.class], role: 'group', aria: { label: `Nivel ${st.level}` } },
    badge, h('div.xpbar__main', o.showNumbers === false ? null : h('div.xpbar__meta', lvlText, nums), bar));
  function ratio(x) { return x.xpToNext > 0 ? Math.min(1, x.xpInLevel / x.xpToNext) : 1; }
  function paintText(x, shownXp) {
    num.textContent = String(x.level); lvlText.textContent = `Nivel ${x.level}`;
    nums.textContent = x.xpToNext > 0 ? `${fmtNumber(shownXp ?? x.xpInLevel)} / ${fmtNumber(x.xpToNext)} XP` : 'Nivel máximo';
    el.setAttribute('aria-label', `Nivel ${x.level}`);
  }
  paintText(st);
  el.set = (v, { animate: anim = false } = {}) => {
    st = v.totalXp != null ? { ...levelFromXp(v.totalXp), totalXp: v.totalXp } : { ...st, ...v };
    paintText(st); bar.setValue(ratio(st), { animate: anim });
    return el;
  };
  el.animateTo = async (totalXp, { onLevelUp, sound = true, msPerLevel = 900 } = {}) => {
    const from = st.totalXp ?? 0;
    const target = { ...levelFromXp(totalXp), totalXp };
    if (reducedMotion() || totalXp <= from) { const up = target.level > st.level; st = target; paintText(st); bar.setValue(ratio(st), { animate: false }); if (up) await onLevelUp?.(target.level); return; }
    let cur = { ...st };
    while (cur.level < target.level) {
      // llenar hasta el tope del nivel actual
      bar.setValue(1);
      if (sound) sfx.play('xp');
      const top = cur.xpToNext;
      countUp(nums, cur.xpInLevel, top, msPerLevel * 0.8, { format: (v) => `${fmtNumber(Math.max(0, Math.min(top, v)))} / ${fmtNumber(top)} XP` });
      await wait(msPerLevel);
      // nuevo nivel: reinicia la barra y anima la insignia
      const lvl = cur.level + 1;
      cur = { level: lvl, xpInLevel: 0, xpToNext: lvl >= MAX_LEVEL ? 0 : xpToNext(lvl) };
      if (nums._countRaf) { cancelAnimationFrame(nums._countRaf); nums._countRaf = 0; }   // el contador del nivel anterior no sigue escribiendo
      bar.setValue(0, { animate: false });
      paintText(cur, 0);
      el.classList.remove('is-levelup'); void el.offsetWidth; el.classList.add('is-levelup');
      await onLevelUp?.(cur.level);
    }
    bar.setValue(ratio(target));
    if (sound && target.xpInLevel > cur.xpInLevel) sfx.play('xp');
    const top = target.xpToNext;
    await Promise.all([wait(msPerLevel * 0.9), top > 0 ? countUp(nums, cur.xpInLevel, target.xpInLevel, msPerLevel * 0.8, { format: (v) => `${fmtNumber(Math.max(0, Math.min(top, v)))} / ${fmtNumber(top)} XP` }) : null]);
    st = target; paintText(st);
  };
  Object.defineProperty(el, 'level', { get: () => st.level });
  Object.defineProperty(el, 'totalXp', { get: () => st.totalXp });
  el.badgeEl = badge;
  return el;
}
/**
 * Esqueleto de carga. o: { variant: 'text'|'circle'|'card'|'block', width, height, lines (para text) }
 * SkeletonRows({ rows: 4 }) → filas tipo lista (círculo + dos líneas).
 */
export function Skeleton(o = {}) {
  const v = o.variant ?? 'text';
  if (v === 'text' && (o.lines ?? 1) > 1) {
    return h('div.skeleton-rows', { aria: { hidden: 'true' } }, Array.from({ length: o.lines }, (_, i) => h('div.skeleton.skeleton--text', { style: { width: i === o.lines - 1 ? '60%' : '100%' } })));
  }
  return h('div', { class: ['skeleton', `skeleton--${v}`, o.class], aria: { hidden: 'true' }, style: { width: o.width, height: o.height } });
}
export function SkeletonRows(o = {}) {
  return h('div.skeleton-rows', { role: 'status', aria: { label: 'Cargando', busy: 'true' } }, Array.from({ length: o.rows ?? 4 }, () => h('div.skeleton-row',
    h('div.skeleton.skeleton--circle', { style: { width: '2.8rem' } }),
    h('div', { style: { flex: '1', display: 'flex', flexDirection: 'column', gap: '.45rem' } }, h('div.skeleton.skeleton--text', { style: { width: '55%' } }), h('div.skeleton.skeleton--text', { style: { width: '32%', height: '.7em' } })))));
}

/** Indicador de carga pequeño (planeta con órbita). size: 'sm' | 'md' | 'lg' */
export function Spinner(o = {}) {
  return h('div', { class: ['spinner', 'keep-motion', o.size && o.size !== 'md' ? `spinner--${o.size}` : null], role: 'status', aria: { label: o.label ?? 'Cargando' } });
}

/**
 * Pantalla de carga a pantalla completa (o `inline: true` dentro de la vista) con barra y consejos.
 * o: { title='Cargando...', art: nodo|emoji (hueco para la mascota), tips: [cadenas] (rotan cada 3,5 s), progress: 0..1|null, inline }
 * Métodos: setProgress(v), setTitle(t), remove() (con fundido), el.done → Promise al quitarse
 */
export function LoadingScreen(o = {}) {
  const bar = ProgressBar({ value: o.progress ?? 0, color: 'accent', size: 'lg', ariaLabel: 'Cargando' });
  const title = h('div.loading-screen__title', o.title ?? 'Cargando...');
  const tip = h('p.loading-screen__tip', { aria: { live: 'polite' } }, o.tips?.[0] ?? '');
  const el = h('div', { class: ['loading-screen', { 'loading-screen--inline': o.inline }], role: 'status' },
    h('div.loading-screen__art', o.art ? iconNode(o.art) : (safeArt('guideEl', { guide: o.guide, size: 150, mood: 'think', animated: true }) ?? Spinner({ size: 'lg' }))), title, h('div.loading-screen__bar', bar), tip);
  let i = 0, timer = 0, indet = 0, removed = false, seen = false, born = Date.now();
  // autolimpieza: si la pantalla sale del DOM sin pasar por remove() (p. ej. la vista hace replaceChildren),
  // los temporizadores se paran solos en lugar de animar nodos sueltos para siempre
  const gone = () => {
    if (el.isConnected) { seen = true; return false; }
    if (seen || Date.now() - born > 15000) { clearInterval(timer); clearInterval(indet); return true; }
    return false;
  };
  if (o.tips?.length > 1) timer = setInterval(() => {
    if (gone()) return;
    i = (i + 1) % o.tips.length;
    animate(tip, [{ opacity: 1 }, { opacity: 0 }], { duration: 180 }).finished.then(() => { tip.textContent = o.tips[i]; animate(tip, [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 260 }); });
  }, 3500);
  if (o.progress == null) { // sin progreso real: avanza sola hasta el 90 % frenando
    let p = 0.06; bar.setValue(p);
    indet = setInterval(() => { if (gone()) return; p += (0.92 - p) * 0.12; bar.setValue(p); }, 400);
  }
  el.setProgress = (v) => { clearInterval(indet); bar.setValue(v); return el; };
  /** Para los temporizadores sin animación de salida (para quien sustituye la pantalla él mismo). */
  el.destroy = () => { removed = true; clearInterval(timer); clearInterval(indet); resolveDone?.(); };
  el.setTitle = (t) => { title.textContent = t; return el; };
  let resolveDone; el.done = new Promise((r) => { resolveDone = r; });
  const baseRemove = el.remove.bind(el);
  el.remove = async () => {
    if (removed) return; removed = true;
    clearInterval(timer); clearInterval(indet);
    bar.setValue(1);
    await wait(reducedMotion() ? 0 : 260);
    await animate(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 240 }).finished;
    baseRemove(); resolveDone();
  };
  return el;
}

/**
 * Estado vacío. o: { kind: 'amigos'|'misiones'|'conexion'|'resultados'|'coleccion'|'ranking'|'error'|'generico' (escena del arte, con el guía
 *                   elegido; de 'conexion' y 'error', Lumi), guide: 'lumi' (Lumi siempre: pantallas de personas adultas y avisos serios),
 *                   art: nodo|icono (sustituye a la escena), title, text, action: nodo, size (px de la escena, 200) }
 */
export function EmptyState(o = {}) {
  return h('div', { class: ['empty', o.class] },
    h('div.empty__art', o.art ? iconNode(o.art) : (safeArt('emptyStateEl', o.kind ?? 'generico', { size: o.size ?? 200, animated: true, guide: o.guide }) ?? iconNode('planeta'))),
    o.title ? h('h3.empty__title', o.title) : null,
    o.text ? h('p.empty__text', o.text) : null,
    o.action ? h('div.empty__action', toNode(o.action)) : null);
}
