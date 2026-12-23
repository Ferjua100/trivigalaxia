// TriviGalaxia — #/aventura · CAMPAÑA: MAPA GALÁCTICO
//
// Los 23 planetas unidos por una ruta: cada uno con su arte, sus estrellas (x/30), su jefe (vencido o no) y, si no
// es tuyo, el candado con el motivo. Se destaca el siguiente destino recomendado. El mapa se recorre arrastrando
// (ratón), con el dedo (scroll nativo), con la rueda, con las flechas del teclado o con los botones de los lados.
// Datos: GET /api/adventure (+ GET /api/packs para saber cómo se consigue cada planeta).
//
//   .av (view--full)
//     .av__head              ScreenHeader + totales
//     .av__mapwrap
//       .av-map              zona con scroll (horizontal ≥ 40rem; en móvil el mapa es vertical y se desplaza la página)
//         .av-space          lienzo: fondo con parallax, ruta SVG, adornos y un enlace por planeta
//       botones ◀ ▶ · tarjeta «Siguiente destino»

import '/js/core/stale.js?e=2';   // siempre la primera: recarga las pestañas que se quedaron con una versión anterior
import { h, s, useCss, fx, fmtNumber, clamp, reducedMotion, nextFrame } from '/js/core/dom.js';
import { ScreenHeader, Button, IconButton, LoadingScreen, RestingState, RESTING_PACK, artIcon, tooltip } from '/js/ui/index.js';
import { planetEl, bossEl, rocketEl, ufoEl, icon } from '/js/art/index.js';
import { control, onControl } from '/js/core/control.js';
import { unlockInfo, shortName, errorState, softGet, pl } from '/js/views/modos/comun.js';

/** Elige el siguiente destino (nunca uno apagado por el profe): el planeta donde jugó por última vez y le quedan niveles; si no, el primero con niveles. */
export function recommend(planets) {
  const owned = planets.filter((p) => p.owned);
  const pend = owned.filter((p) => !p.off && p.nextLevel != null);
  if (pend.length) {
    const last = (p) => Math.max(0, ...p.levels.map((l) => (l.firstClearedAt ? Date.parse(l.firstClearedAt) : 0)));
    const started = pend.filter((p) => p.levelsCleared > 0).sort((a, b) => last(b) - last(a));
    const p = started[0] ?? pend[0];
    return { planet: p, level: p.nextLevel, kind: 'next' };
  }
  const mejorar = owned.filter((p) => !p.off && p.stars < p.maxStars).sort((a, b) => a.stars - b.stars)[0];
  if (mejorar) return { planet: mejorar, level: null, kind: 'improve' };
  return owned.length ? { planet: null, level: null, kind: 'all-done' } : null;
}

export default async function view(ctx) {
  await Promise.all([useCss('/css/views/modos-comun.css'), useCss('/css/views/aventura.css')]);

  const totals = h('div.av__totals', { role: 'group', aria: { label: 'Tu progreso en la Campaña' } });
  const header = ScreenHeader({ title: 'Campaña', icon: 'aventura', subtitle: 'Elige un planeta y conquista sus 10 niveles', back: false, actions: [totals] });
  const head = h('div.av__head', header);

  const space = h('div.av-space');
  const map = h('div.av-map', { tabindex: '-1', aria: { label: 'Mapa de planetas' }, role: 'group' }, space);
  const prev = IconButton({ icon: 'back', label: 'Ver planetas anteriores', round: true, class: 'av__arrow av__arrow--prev', sound: 'whoosh', onClick: () => page(-1) });
  const next = IconButton({ icon: 'next', label: 'Ver más planetas', round: true, class: 'av__arrow av__arrow--next', sound: 'whoosh', onClick: () => page(1) });
  const dest = h('div.av-dest'); dest.hidden = true;
  const hint = h('p.av__hint', { aria: { hidden: 'true' } }, h('span.kbd', '←'), h('span.kbd', '→'), ' para viajar · ', h('span.kbd', 'Intro'), ' para aterrizar');
  const mapwrap = h('div.av__mapwrap', map, prev, next, dest, hint);
  const el = h('section.view--full.av', head, mapwrap);

  let data = null, packs = null, achievements = null, rec = null;
  let nodes = [];            // [{ p, el, x, y }]
  let horizontal = true;
  let focusIdx = 0;

  /* ---------------------------------------------------------------- */
  /* geometría                                                          */
  /* ---------------------------------------------------------------- */
  function measure() {
    const W = mapwrap.clientWidth;
    // alto disponible: lo que queda de ventana bajo la cabecera (el mapa vertical crece y se desplaza la página)
    const avail = Math.max(360, window.innerHeight - mapwrap.getBoundingClientRect().top - window.scrollY - navH());
    horizontal = W >= 640 && avail / W < 0.95;
    el.classList.toggle('av--vertical', !horizontal);
    const n = data.planets.length;
    if (horizontal) {
      const H = mapwrap.clientHeight;
      const reserve = 104;                                  // hueco para la tarjeta «siguiente destino»
      const labelRoom = 62;
      const usable = H - reserve;
      const size = clamp(usable * 0.34, 120, 184);
      const step = size * 1.28;
      const padL = Math.max(size * 0.9, 130), padR = Math.max(size * 0.9, 150);
      const cy = (usable - labelRoom) / 2 + 8;
      const amp = clamp((usable - labelRoom - size) / 2 - 4, 0, 190);
      const pts = Array.from({ length: n }, (_, i) => ({ x: padL + i * step, y: cy + amp * Math.sin(i * 1.18 + 0.5) * (0.82 + 0.18 * Math.cos(i * 0.7)) }));
      return { W: padL + padR + (n - 1) * step, H, size, pts };
    }
    // vertical: zigzag en 2-4 columnas (0,1,2,3,2,1,0...), una fila por planeta
    const size = clamp(W * 0.33, 108, 156);
    const cols = clamp(Math.floor((W - size * 0.5) / (size * 1.32)), 2, 4);
    const margin = size * 0.62 + 6;
    const colStep = (W - margin * 2) / (cols - 1);
    const stepY = Math.max(size * 0.76, Math.sqrt(Math.max(0, (size * 1.3) ** 2 - colStep ** 2)));
    const padT = size * 0.72, padB = size * 1.75;
    const period = (cols - 1) * 2;
    const pts = Array.from({ length: n }, (_, i) => { const k = i % period; const col = k < cols ? k : period - k; return { x: margin + col * colStep, y: padT + i * stepY }; });
    return { W, H: padT + padB + (n - 1) * stepY, size, pts };
  }
  function navH() { return window.innerWidth >= 1024 ? 0 : (parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--nav-h')) || 4.5) * parseFloat(getComputedStyle(document.documentElement).fontSize); }

  /** Curva suave (Catmull-Rom → Bézier) entre pts[i] y pts[i+1]. */
  function segPath(pts, i) {
    const p0 = pts[i - 1] ?? pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] ?? p2;
    const k = 1 / 6, f = (v) => v.toFixed(1);
    return `M${f(p1.x)} ${f(p1.y)}C${f(p1.x + (p2.x - p0.x) * k)} ${f(p1.y + (p2.y - p0.y) * k)} ${f(p2.x - (p3.x - p1.x) * k)} ${f(p2.y - (p3.y - p1.y) * k)} ${f(p2.x)} ${f(p2.y)}`;
  }

  /* ---------------------------------------------------------------- */
  /* pintado                                                            */
  /* ---------------------------------------------------------------- */
  function lockShort(p) {
    const info = unlockInfo(packs?.find((x) => x.id === p.packId), achievements);
    const corto = info.type === 'achievement' ? 'Un logro' : info.type === 'coins' || info.type === 'gems' || info.type === 'stars' ? info.short.split(' ')[0] : info.type === 'streak' ? info.short.replace(' seguidos', '') : info.short;
    return { info, corto };
  }

  function nodeEl(p, i) {
    const isNext = rec?.planet?.packId === p.packId;
    const meta = { id: p.packId, colors: p.colors, style: p.style };
    const art = planetEl(meta, { size: null, animated: p.owned && !p.off, locked: !p.owned && !p.off });
    if (p.owned && !isNext) art.classList.add('tga-paused');
    let metaEl, label;
    if (p.off) {
      metaEl = h('span.av-node__meta.av-node__meta--off', artIcon('pausa'), h('span', 'Descansando'));
      label = `${p.name}, ${p.subject}. ${RESTING_PACK}.${p.owned ? ` Guardas ${p.stars} de ${p.maxStars} estrellas.` : ''}`;
    } else if (p.owned) {
      const full = p.stars >= p.maxStars;
      metaEl = h('span', { class: ['av-node__meta', { 'is-full': full }] }, artIcon('estrella'), h('span.t-num', `${p.stars}/${p.maxStars}`));
      label = `${p.name}, ${p.subject}. ${p.stars} de ${p.maxStars} estrellas. ${p.levelsCleared} de ${p.levelCount} niveles. ${p.bossBeaten ? 'Jefe vencido.' : 'Jefe por vencer.'}${isNext ? ' Es tu siguiente destino.' : ''}`;
    } else {
      const { info, corto } = lockShort(p);
      metaEl = h('span.av-node__meta.av-node__meta--lock', artIcon(info.icon), h('span.t-num', corto));
      label = `${p.name}, ${p.subject}. Aún no es tuyo: ${info.short}.`;
    }
    const boss = p.owned && !p.off
      ? h('span', { class: ['av-node__boss', { 'is-beaten': p.bossBeaten }], title: p.bossBeaten ? 'Jefe vencido' : 'Jefe por vencer' },
        p.bossBeaten ? bossEl(meta, { size: null, mood: 'vencido' }) : icon('corona', { size: null, mono: true }))
      : null;
    const a = h('a.av-node', {
      href: `#/planeta/${encodeURIComponent(p.packId)}`, tabindex: '-1', draggable: false,
      class: { 'is-owned': p.owned, 'is-locked': !p.owned && !p.off, 'is-off': p.off, 'is-next': isNext, 'is-done': p.completed },
      aria: { label }, dataset: { id: p.packId, focusKey: `av-${p.packId}`, i: String(i) },
    },
    isNext ? h('span.av-node__halo', { aria: { hidden: 'true' } }) : null,
    h('span.av-node__art', art),
    boss,
    isNext ? h('span.av-node__rocket', { aria: { hidden: 'true' } }, rocketEl({ size: null, animated: true })) : null,
    isNext ? h('span.av-node__flag', { aria: { hidden: 'true' } }, rec.kind === 'improve' ? '¡A por más estrellas!' : 'Siguiente destino') : null,
    h('span.av-node__label', { aria: { hidden: 'true' } }, h('span.av-node__name', shortName(p.name)), metaEl));
    a.addEventListener('click', (ev) => { if (suppressClick) { ev.preventDefault(); return; } ctx.sfx.play('click'); });
    a.addEventListener('focus', () => { focusIdx = i; setRoving(i); if (p.owned && !p.off) art.classList.remove('tga-paused'); });
    a.addEventListener('blur', () => { if (p.owned && !isNext) art.classList.add('tga-paused'); });
    a.addEventListener('pointerenter', (ev) => { if (ev.pointerType === 'mouse') { ctx.sfx.play('hover'); if (p.owned && !p.off) art.classList.remove('tga-paused'); } });
    a.addEventListener('pointerleave', () => { if (p.owned && !isNext && document.activeElement !== a) art.classList.add('tga-paused'); });
    tooltip(a, () => (p.off ? `${p.subject} · descansando por ahora` : p.owned ? `${p.subject} · nivel ${Math.min(p.levelsCleared + 1, p.levelCount)} de ${p.levelCount}` : `${p.subject} · toca para ver cómo conseguirlo`));
    return a;
  }

  function setRoving(i) { nodes.forEach((n, k) => { n.el.tabIndex = k === i ? 0 : -1; }); }

  function layout() {
    if (!data) return;
    const g = measure();
    space.style.width = `${Math.round(g.W)}px`;
    space.style.height = horizontal ? '100%' : `${Math.round(g.H)}px`;
    space.style.setProperty('--node', `${Math.round(g.size)}px`);
    nodes.forEach((n, i) => { n.x = g.pts[i].x; n.y = g.pts[i].y; n.el.style.left = `${g.pts[i].x.toFixed(1)}px`; n.el.style.top = `${g.pts[i].y.toFixed(1)}px`; });
    // ruta
    const svg = s('svg', { class: 'av-route', width: Math.round(g.W), height: Math.round(g.H), viewBox: `0 0 ${Math.round(g.W)} ${Math.round(g.H)}`, 'aria-hidden': 'true' });
    for (let i = 0; i < g.pts.length - 1; i++) {
      const lit = data.planets[i].owned && data.planets[i + 1].owned;
      svg.append(s('path', { d: segPath(g.pts, i), class: `av-route__seg${lit ? ' is-lit' : ''}` }));
    }
    space.querySelector('.av-route')?.remove();
    space.insertBefore(svg, space.querySelector('.av-node'));
    // adornos
    space.querySelectorAll('.av-deco').forEach((d) => d.remove());
    const decos = [];
    const put = (node, x, y, w, cls) => { const d = h('span', { class: ['av-deco', cls], aria: { hidden: 'true' }, style: { left: `${x}px`, top: `${y}px`, width: `${w}px` } }, node); decos.push(d); };
    if (horizontal) {
      put(ufoEl({ size: null, animated: true, beam: false }), g.W * 0.31, g.H * 0.13, g.size * 0.62, 'av-deco--float');
      put(rocketEl({ size: null, animated: true, colors: ['#FFFFFF', '#8B5CF6', '#7CF5C4'] }), g.W * 0.66, g.H * 0.8, g.size * 0.34, 'av-deco--tilt');
      put(icon('estrella', { size: null }), g.W * 0.12, g.H * 0.82, 26, 'av-deco--twinkle');
      put(icon('estrella', { size: null }), g.W * 0.48, g.H * 0.1, 20, 'av-deco--twinkle');
      put(icon('estrella', { size: null }), g.W * 0.88, g.H * 0.16, 24, 'av-deco--twinkle');
    } else {
      put(ufoEl({ size: null, animated: true, beam: false }), g.W * 0.72, g.H * 0.2, 70, 'av-deco--float');
      put(rocketEl({ size: null, animated: true, colors: ['#FFFFFF', '#8B5CF6', '#7CF5C4'] }), g.W * 0.12, g.H * 0.55, 44, 'av-deco--tilt');
    }
    space.prepend(...decos);
    syncArrows();
  }

  function paintTotals() {
    const t = data.totals;
    const item = (ic, value, total, label) => h('span.av-total', { title: label, role: 'img', aria: { label: `${label}: ${value} de ${total}` } },
      h('span.av-total__icon', icon(ic, { size: null })), h('span.av-total__num.t-num', fmtNumber(value)), h('span.av-total__of.t-num', `/ ${fmtNumber(total)}`));
    totals.replaceChildren(
      item('estrella', t.stars, t.maxStars, 'Estrellas'),
      item('planeta', t.ownedPlanets, t.planets, 'Planetas'),
      item('corona', t.bossesBeaten, t.planets, 'Jefes vencidos'));
  }

  function paintDest() {
    if (!rec) { dest.hidden = true; return; }
    const p = rec.planet;
    let body;
    if (p) {
      const meta = { id: p.packId, colors: p.colors, style: p.style };
      const sub = rec.kind === 'next'
        ? `Nivel ${rec.level} de ${p.levelCount}${rec.level === p.levelCount ? ' · ¡el jefe!' : ''}`
        : `${p.stars} de ${p.maxStars} estrellas. ¡Mejora tus marcas!`;
      body = [
        h('button.av-dest__planet', { type: 'button', title: 'Verlo en el mapa', aria: { label: `Ver ${p.name} en el mapa` }, 'on:click': () => { ctx.sfx.play('whoosh'); goTo(nodes.findIndex((n) => n.p.packId === p.packId), { focus: true }); } }, planetEl(meta, { size: null, animated: true, face: true })),
        h('div.av-dest__text', h('span.av-dest__label', rec.kind === 'next' ? 'Siguiente destino' : 'Vuelve a por más'), h('span.av-dest__name', p.name), h('span.av-dest__sub', sub)),
        Button({ label: '¡Vamos!', iconRight: 'next', size: 'lg', shine: true, sound: 'clickBig', class: 'av-dest__go', attrs: { 'data-autofocus': '' }, onClick: () => ctx.navigate('/planeta/:id', { params: { id: p.packId } }) }),
      ];
    } else {
      body = [
        h('span.av-dest__planet', icon('trofeo', { size: null })),
        data.planets.some((x) => x.owned && x.off)
          ? h('div.av-dest__text', h('span.av-dest__label', '¡Muy bien!'), h('span.av-dest__name', 'Ruta al día'), h('span.av-dest__sub', 'Tus otros planetas están descansando. ¡Volverán!'))
          : h('div.av-dest__text', h('span.av-dest__label', '¡Increíble!'), h('span.av-dest__name', 'Todo conquistado'), h('span.av-dest__sub', 'Consigue más planetas para seguir la ruta.')),
        Button({ label: 'Tienda', icon: 'tienda', size: 'lg', class: 'av-dest__go', href: '#/tienda', attrs: { 'data-autofocus': '' } }),
      ];
    }
    dest.replaceChildren(...body);
    dest.hidden = false;
  }

  /* ---------------------------------------------------------------- */
  /* desplazamiento                                                     */
  /* ---------------------------------------------------------------- */
  const smooth = () => (reducedMotion() ? 'auto' : 'smooth');
  function goTo(i, { focus = false, instant = false } = {}) {
    const n = nodes[i]; if (!n) return;
    if (horizontal) map.scrollTo({ left: n.x - map.clientWidth * 0.46, behavior: instant ? 'auto' : smooth() });
    else n.el.scrollIntoView({ block: 'center', behavior: instant ? 'auto' : smooth() });
    if (focus) n.el.focus({ preventScroll: true });
  }
  function page(dir) { map.scrollBy({ left: dir * map.clientWidth * 0.7, behavior: smooth() }); }
  function syncArrows() {
    const max = map.scrollWidth - map.clientWidth;
    prev.hidden = next.hidden = !horizontal || max < 8;
    prev.disabled = map.scrollLeft < 8;
    next.disabled = map.scrollLeft > max - 8;
    if (horizontal && !reducedMotion()) space.style.setProperty('--par', `${(map.scrollLeft * 0.22).toFixed(1)}px`);
  }
  let raf = 0;
  ctx.on(map, 'scroll', () => { if (raf) return; raf = requestAnimationFrame(() => { raf = 0; syncArrows(); }); }, { passive: true });
  ctx.onCleanup(() => cancelAnimationFrame(raf));

  // rueda del ratón: vertical → horizontal (solo mientras el mapa puede moverse en esa dirección)
  ctx.on(map, 'wheel', (ev) => {
    if (!horizontal || ev.ctrlKey || Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) return;
    const max = map.scrollWidth - map.clientWidth;
    if ((ev.deltaY < 0 && map.scrollLeft <= 0) || (ev.deltaY > 0 && map.scrollLeft >= max - 1)) return;
    ev.preventDefault();
    map.scrollLeft += ev.deltaY * (ev.deltaMode === 1 ? 32 : 1);
  }, { passive: false });

  // arrastrar con el ratón
  let drag = null, suppressClick = false;
  ctx.on(map, 'pointerdown', (ev) => { if (ev.pointerType !== 'mouse' || ev.button !== 0 || !horizontal) return; drag = { x: ev.clientX, left: map.scrollLeft, moved: false }; });
  ctx.on(window, 'pointermove', (ev) => {
    if (!drag) return;
    const dx = ev.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) > 6) { drag.moved = true; map.classList.add('is-dragging'); }
    if (drag.moved) map.scrollLeft = drag.left - dx;
  });
  const endDrag = () => {
    if (!drag) return;
    if (drag.moved) { suppressClick = true; setTimeout(() => { suppressClick = false; }, 60); }
    map.classList.remove('is-dragging'); drag = null;
  };
  ctx.on(window, 'pointerup', endDrag);
  ctx.on(window, 'pointercancel', endDrag);
  ctx.on(map, 'dragstart', (ev) => ev.preventDefault());

  // teclado: flechas entre planetas. ← y → valen también al entrar, con el foco aún en la página entera o en «¡Vamos!»
  ctx.on(document, 'keydown', (ev) => {
    if (!nodes.length || ev.defaultPrevented || ev.ctrlKey || ev.altKey || ev.metaKey) return;
    const at = document.activeElement;
    const onNode = map.contains(at) && at.classList.contains('av-node');
    const idle = !at || at.contains(map) || at.classList.contains('av-dest__go');
    if (!onNode && !(idle && horizontal && /^Arrow(Left|Right)$/.test(ev.key) && !document.querySelector('[aria-modal="true"]'))) return;
    let i = null;
    if (ev.key === 'ArrowRight' || ev.key === 'ArrowDown') i = Math.min(nodes.length - 1, focusIdx + 1);
    else if (ev.key === 'ArrowLeft' || ev.key === 'ArrowUp') i = Math.max(0, focusIdx - 1);
    else if (ev.key === 'Home') i = 0;
    else if (ev.key === 'End') i = nodes.length - 1;
    if (i == null) return;
    ev.preventDefault();
    if (i !== focusIdx) ctx.sfx.play('select');
    goTo(i, { focus: true });
  });

  /* ---------------------------------------------------------------- */
  /* carga                                                              */
  /* ---------------------------------------------------------------- */
  let ro = null;
  function paint() {
    rec = recommend(data.planets);
    paintTotals();
    nodes = data.planets.map((p, i) => ({ p, el: nodeEl(p, i), x: 0, y: 0 }));
    space.replaceChildren(h('span.av-far', { aria: { hidden: 'true' } }), ...nodes.map((n) => n.el));
    map.hidden = false;
    paintDest();
    layout();
    const start = Math.max(0, nodes.findIndex((n) => n.p.packId === rec?.planet?.packId));
    focusIdx = start; setRoving(start);
    if (horizontal) goTo(start, { instant: true });
    else if (start > 1) ctx.timeout(() => goTo(start), 450);
    fx.stagger(nodes.slice(Math.max(0, start - 3), start + 6).map((n) => n.el.querySelector('.av-node__art')), { step: 70 });
    if (!dest.hidden) fx.slideUp(dest, { duration: 380, delay: 250 });
    if (!ro) {
      let w = mapwrap.clientWidth, hh = mapwrap.clientHeight;
      ro = new ResizeObserver(() => {
        if (Math.abs(mapwrap.clientWidth - w) < 2 && Math.abs(mapwrap.clientHeight - hh) < 2) return;
        w = mapwrap.clientWidth; hh = mapwrap.clientHeight;
        const wasH = horizontal; layout();
        if (horizontal || wasH !== horizontal) goTo(focusIdx, { instant: true });
      });
      ro.observe(mapwrap);
      ctx.onCleanup(() => ro.disconnect());
    }
  }

  let loader = null, loadN = 0;
  async function load() {
    const n = ++loadN;
    map.hidden = true; dest.hidden = true; prev.hidden = true; next.hidden = true;
    mapwrap.querySelector('.jgc-error')?.remove();
    mapwrap.querySelector('.resting')?.remove();
    loader?.remove(); loader = null;
    const on = control.modeOn('adventure');
    el.classList.toggle('av--off', !on);
    totals.hidden = hint.hidden = !on;
    header.setSubtitle(on ? 'Elige un planeta y conquista sus 10 niveles' : null);
    if (!on) {            // apagada por el profe
      mapwrap.append(RestingState(ctx, { title: 'La Campaña está descansando', text: 'Tu profe la ha apagado por ahora. Tus estrellas y tus niveles están a salvo.' }));
      return;
    }
    loader = LoadingScreen({ inline: true, title: 'Trazando la ruta...', tips: ['Cada planeta tiene 10 niveles y un jefe al final.', 'Con 5 aciertos ya ganas una estrella.'] });
    mapwrap.append(loader);
    try {
      const [a, p, ach] = await Promise.all([
        ctx.api.get('/adventure', { signal: ctx.signal }),
        softGet(ctx, '/packs'),
        softGet(ctx, '/achievements'),
      ]);
      if (ctx.signal.aborted || n !== loadN) return;
      data = a; packs = p?.packs ?? null; achievements = ach?.achievements ?? null;
      // el mapa necesita medir su hueco: espera a que la vista esté en el documento
      for (let k = 0; k < 120 && !(el.isConnected && mapwrap.clientWidth); k++) await nextFrame();
      if (ctx.signal.aborted || n !== loadN) return;
      loader.remove(); loader = null;      // (con fundido; no bloquea)
      paint();
    } catch (e) {
      if (e.name === 'AbortError' || ctx.signal.aborted || n !== loadN) return;
      loader?.remove(); loader = null;
      mapwrap.append(errorState(ctx, e, () => load(), { title: e.isNetwork ? 'No hay conexión con la galaxia' : 'No hemos podido abrir el mapa' }));
    }
  }

  ctx.keys({ Escape: () => ctx.back('/inicio') });

  load();
  onControl(ctx, () => load());
  return { el };
}
