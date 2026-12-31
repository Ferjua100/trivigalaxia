// TriviGalaxia — CAMINO DE NIVELES · #/niveles   (docs/NIVELES.md §2.2)
//
// El viaje del nivel 1 al 100 por la galaxia, en diez tramos (uno por rango), con el premio de cada nivel a la vista.
// Es la pantalla que tiene que dar ganas de jugar otra partida: arriba, el siguiente premio en grande con lo que falta;
// debajo, los diez rangos con su premio gordo; y el camino entero, colocado en el nivel del jugador.
//
//   #/niveles                         se coloca en el nivel del jugador
//   #/niveles?nivel=15                se coloca en ese nivel y abre su premio
//   #/niveles?volver=/tienda          ruta a la que vuelve el botón de atrás
//
// Composición (css/views/niveles.css):
//   .niv
//     ScreenHeader
//     .niv-top       .niv-me (insignia, rango, barra de experiencia) · .niv-goal (siguiente premio y «¡A jugar!»)
//     .niv-ranks     los diez rangos: saltan a su tramo
//     .niv-road      el camino: en horizontal (se desliza de lado) desde 720 px de ancho; en vertical en el móvil
//       .niv-track     .niv-zone × 10 (franja de cada rango) · svg.niv-path (la senda) · ol.niv-nodes (100 niveles)
//
// Datos: `store.me` (nivel y experiencia), /shared/levels.js (rangos y premios: la única tabla), GET /api/packs (el planeta
// de nivel) y, al abrir un premio, GET /api/inventory (qué tiene ya, para ponérselo con POST /api/inventory/equip).
// Rendimiento: los 100 niveles se colocan con dos variables CSS cada uno; el dibujo de cada premio se crea solo cuando
// su nivel se acerca a la pantalla (IntersectionObserver) y ninguno está animado. Solo se mueve el premio de arriba.

import { emoteQuieto } from '/js/views/coleccion/dibujo.js';
import { levelEmote } from '/shared/emotes.js';
import { h, s, fx, fmtNumber, plural, clamp } from '/js/core/dom.js';
import {
  ScreenHeader, Button, IconButton, ProgressBar, RankMedal, PrizeArt, RarityTag, Chip, openModal, toast, tooltip, useLevelsCss, anyModalOpen,
} from '/js/ui/index.js';
import { glyph, artIcon } from '/js/ui/glyphs.js';
import { avatarEl, rocketEl } from '/js/art/index.js';
import { RANKS, rankFor, rankUpAt, nextRankUp, levelPrizes, isCosmeticPrize, PRIZE_TYPES } from '/shared/levels.js';
import { MAX_LEVEL, POWERUPS } from '/shared/constants.js';
import { levelPacks, nextPrizeInfo, prizeLabel, leftText, showLevelNews, POWERUP_ICON } from './niveles/comun.js';

/* ---------- geometría del camino, en unidades `u` (la medida la pone el CSS con --u) ---------- */
const H_GEO = { step: 6.4, gate: 2.6, start: 5.2, end: 6.4, mid: 11.1, amp: 1.1, size: 21.9 };   // horizontal: avanza en x; size = alto
const V_GEO = { step: 6.3, gate: 5.4, start: 5.4, end: 5.2, mid: 10.5, amp: 1.7, size: 21 };     // vertical: avanza en y; size = ancho
const WIDE = '(min-width: 45rem)';
const NEAR_LEVELS = 5;            // hasta aquí se dice cuántos niveles faltan; más lejos, solo dónde espera el premio

/** Lado de la tarjeta del premio: 'a' (arriba / derecha) o 'b' (abajo / izquierda). Los niveles de rango caen siempre en 'b'. */
const sideOf = (level) => ((level - (level < 10 ? 1 : rankFor(level).from)) % 2 === 0 ? 'b' : 'a');
const cap = (text) => text.charAt(0).toUpperCase() + text.slice(1);
/** replaceChildren sin sustos: Element.replaceChildren convierte null en el texto «null». */
const fill = (el, ...kids) => el.replaceChildren(...kids.filter((k) => k != null && k !== false));
/** Deja decorativa una insignia cuyo rango ya está escrito al lado (el lector de pantalla no lo dice dos veces). */
const mute = (svg) => { svg?.setAttribute('aria-hidden', 'true'); return svg; };
const safeBack = (v) => (typeof v === 'string' && /^\/[A-Za-z0-9_\-/]*$/.test(v) && !v.startsWith('//') ? v : null);

const WHAT = {
  avatar: 'Un avatar nuevo para tu jugador.',
  frame: 'Un marco para rodear tu avatar.',
  theme: 'Un tema: cambia los colores de todo el juego.',
  title: 'Un título para lucir junto a tu nombre.',
  chest: 'Un cofre lleno de sorpresas. Se abre en «Cofres».',
  coins: 'Monedas para gastar en la tienda.',
  gems: 'Gemas: sirven para las cosas más especiales de la tienda.',
  planet: 'Un planeta nuevo, con sus preguntas y sus niveles de Campaña.',
  powerups: 'Comodines para usar en tus partidas.',
};

export default async function niveles(ctx) {
  await useLevelsCss();
  const { session, sfx } = ctx;
  const me = () => session.me ?? {};
  const backTo = safeBack(ctx.query.volver) ?? '/inicio';
  const asked = Number.parseInt(ctx.query.nivel, 10);
  const askedLevel = Number.isFinite(asked) ? clamp(asked, 1, MAX_LEVEL) : null;
  let packs;                      // planetas activos (undefined hasta que llegan: el premio del planeta sale genérico)
  let inventory = null;           // Map «kind:id» → { owned, equipped } (se pide al abrir el primer premio)
  let inventoryReq = null;

  const prizesOf = (level) => (level >= 2 ? levelPrizes(level, { packs }) : null);
  const stateOf = (level) => { const mine = me().level ?? 1; return level <= mine ? (level === mine ? 'now' : 'done') : level === mine + 1 ? 'next' : 'todo'; };

  /* ================================================================ */
  /* Arriba: tu rango y el siguiente premio                             */
  /* ================================================================ */
  const meBox = h('div.niv-me');
  const goalBox = h('div.niv-goal');
  const top = h('div.niv-top', meBox, goalBox);

  function paintTop() {
    const u = me(), level = u.level ?? 1, rank = rankFor(level), up = nextRankUp(level);
    const ratio = u.xpToNext > 0 ? Math.min(1, (u.xpInLevel ?? 0) / u.xpToNext) : 1;
    meBox.style.setProperty('--rk', rank.colors[0]);
    meBox.replaceChildren(
      h('span.niv-me__badge', { aria: { hidden: 'true' } }, RankMedal(level, { size: null, number: true, animated: true })),      // el rango y el nivel ya van escritos al lado
      h('div.niv-me__body',
        h('span.niv-me__kicker', 'Tu rango'),
        h('strong.niv-me__rank', rank.name),
        h('div.niv-me__xp',
          h('span.niv-me__nums', h('b', `Nivel ${level}`), u.xpToNext > 0 ? `${fmtNumber(u.xpInLevel ?? 0)} / ${fmtNumber(u.xpToNext)} XP` : 'Nivel máximo'),
          ProgressBar({ value: ratio, color: 'xp', size: 'md', ariaLabel: 'Experiencia del nivel' })),
        up ? h('span.niv-me__up', mute(RankMedal(up.level, { size: null })), `Rango ${up.rank.name} en el nivel ${up.level}`)
          : h('span.niv-me__up', '¡Has llegado al rango más alto!')));

    const info = nextPrizeInfo(u, packs);
    if (!info) {
      goalBox.classList.add('niv-goal--end');
      goalBox.replaceChildren(
        h('span.niv-goal__art', { aria: { hidden: 'true' } }, PrizeArt(levelPrizes(MAX_LEVEL).main, { size: null, animated: true })),
        h('div.niv-goal__body',
          h('span.niv-goal__kicker', 'Fin del Camino'),
          h('strong.niv-goal__name', '¡Lo has conseguido todo!'),
          h('span.niv-goal__left', 'Has llegado al nivel 100. ¡Eres una Leyenda de la galaxia!')),
        Button({ label: 'Jugar', icon: 'jugar', size: 'lg', class: 'niv-goal__play', sound: 'nav', onClick: () => ctx.navigate('/jugar') }));
      return;
    }
    const extras = levelPrizes(info.level, { packs })?.extras ?? [], emote = levelEmote(info.level);
    const art = h('button.niv-goal__art', { type: 'button', class: { 'niv-goal__art--rank': !!info.rank }, aria: { label: `Ver el premio del nivel ${info.level}: ${info.prize.text}` }, 'on:click': () => { sfx.play('click'); openPrize(info.level); } },
      PrizeArt(info.prize, { size: null, animated: true }));
    goalBox.replaceChildren(
      art,
      h('div.niv-goal__body',
        h('span.niv-goal__kicker', 'Siguiente premio', h('span.niv-goal__lvl', `Nivel ${info.level}`)),
        h('strong.niv-goal__name', { class: { 'is-long': info.prize.text.length > 22 } }, info.prize.text),
        info.rank ? h('span.niv-goal__rank', mute(RankMedal(info.level, { size: null })), `¡Y estrenas el rango ${info.rank.name}!`)
          : extras.length ? h('span.niv-goal__extras', `Y además: ${extras.map((x) => prizeLabel(x)).join(', ')}`) : null,
        emote ? h('span.niv-goal__extras', `Y el emote «${emote.name}»`) : null,
        h('div.niv-goal__progress',
          ProgressBar({ value: info.ratio, color: 'xp', size: 'md', ariaLabel: 'Experiencia para el siguiente premio', animateIn: true }),
          h('span.niv-goal__left', `${cap(leftText(info.left))}`))),
      Button({ label: '¡A jugar!', icon: rocketEl({ size: null, animated: true }), size: 'lg', shine: true, class: 'niv-goal__play', sound: 'clickBig', attrs: { 'data-focus-key': 'niv-jugar' }, onClick: () => ctx.navigate('/jugar') }));
  }

  /* ================================================================ */
  /* Los diez rangos                                                    */
  /* ================================================================ */
  const rankBtns = new Map();
  const rankPrizes = [];          // [hueco, premio]: los dibujos de los premios de rango se hacen un fotograma después de montar
  const ranksNav = h('nav.niv-ranks', { aria: { label: 'Rangos: salta a su tramo del Camino' } }, RANKS.map((rank) => {
    const prize = rank.from > 1 ? levelPrizes(rank.from)?.main : null;
    const btn = h('button.niv-rank', { type: 'button', style: { '--rk': rank.colors[0], '--rk-lo': rank.colors[1] }, 'on:click': () => { sfx.play('click'); goTo(rank.from === 1 ? 1 : rank.from, { focus: true }); } },
      h('span.niv-rank__art', { aria: { hidden: 'true' } },
        RankMedal(rank.from, { size: null }),
        prize ? h('span.niv-rank__prize', { ref: (slot) => rankPrizes.push([slot, prize]) }) : null),
      h('span.niv-rank__name', rank.name),
      h('span.niv-rank__range', `${rank.from}-${rank.to}`));
    rankBtns.set(rank.id, btn);
    return btn;
  }));
  function paintRanks() {
    const mine = rankFor(me().level ?? 1);
    for (const rank of RANKS) {
      const btn = rankBtns.get(rank.id);
      const st = rank.index < mine.index ? 'done' : rank.index === mine.index ? 'now' : 'todo';
      btn.dataset.state = st;
      if (st === 'now') btn.setAttribute('aria-current', 'true'); else btn.removeAttribute('aria-current');
      const prize = rank.from > 1 ? levelPrizes(rank.from)?.main : null;
      btn.setAttribute('aria-label', `Rango ${rank.name}, niveles ${rank.from} a ${rank.to}${prize ? `. Premio: ${prize.text}` : ''}. ${st === 'done' ? 'Superado' : st === 'now' ? 'Tu rango' : `Se estrena en el nivel ${rank.from}`}`);
    }
  }

  /* ================================================================ */
  /* El camino                                                          */
  /* ================================================================ */
  const zonesBox = h('div.niv-zones', { aria: { hidden: 'true' } });
  const pathSvg = s('svg', { class: 'niv-path', 'aria-hidden': 'true', focusable: 'false' });
  const nodesList = h('ol.niv-nodes', { aria: { label: 'Camino de niveles, del 1 al 100' } });
  const track = h('div.niv-track', zonesBox, pathSvg, nodesList);
  const road = h('div.niv-road', { tabindex: '-1' }, track);
  const prevBtn = IconButton({ icon: 'back', label: 'Niveles anteriores', round: true, variant: 'secondary', size: 'sm', class: 'niv-roadwrap__arrow niv-roadwrap__arrow--prev', onClick: () => page(-1) });
  const nextBtn = IconButton({ icon: 'next', label: 'Niveles siguientes', round: true, variant: 'secondary', size: 'sm', class: 'niv-roadwrap__arrow niv-roadwrap__arrow--next', onClick: () => page(1) });
  const roadWrap = h('div.niv-roadwrap', road, prevBtn, nextBtn);
  // En el móvil el camino va hacia abajo y, al abrirlo en un nivel alto, lo de arriba (volver, tu rango, lo que falta para el
  // siguiente premio) queda a miles de píxeles: un botón fijo lleva allí de un toque.
  const topBtn = IconButton({ icon: 'up', label: 'Ir arriba: tu rango y tu siguiente premio', round: true, variant: 'secondary', class: 'niv-totop', onClick: () => { scrollTo({ top: 0, behavior: document.documentElement.classList.contains('reduce-motion') ? 'auto' : 'smooth' }); } });
  topBtn.hidden = true;
  const paintTopBtn = () => { topBtn.hidden = dir !== 'v' || scrollY < innerHeight * 0.8; };
  ctx.on(window, 'scroll', paintTopBtn, { passive: true });

  /** @type {Map<number, { li: HTMLElement, btn: HTMLButtonElement, art: HTMLElement, label: HTMLElement, disc: HTMLElement, drawn: string }>} */
  const nodes = new Map();
  let pos = [];                   // posición de cada nivel en unidades: pos[level] = { x, y }
  let dir = 'h';
  let focusLevel = 1;             // el nivel que tiene el foco del teclado dentro del camino (tabindex «itinerante»)

  function buildNodes() {
    for (let level = 1; level <= MAX_LEVEL; level++) {
      const art = h('span.niv-node__art');
      const label = h('span.niv-node__label');
      const disc = h('span.niv-node__disc');
      const rank = rankFor(level);
      const btn = h('button.niv-node__btn', { type: 'button', tabindex: '-1', dataset: { level }, 'on:click': () => { if (dragged) return; sfx.play('click'); openPrize(level); } },
        h('span.niv-node__card', art, label), h('span.niv-node__stem'), disc);
      const li = h('li.niv-node', { dataset: { side: sideOf(level) }, class: { 'niv-node--rank': !!rankUpAt(level) || level === MAX_LEVEL, 'niv-node--start': level === 1 }, style: { '--rk': rank.colors[0], '--rk-lo': rank.colors[1], '--rk-hi': rank.colors[2] } }, btn);
      nodes.set(level, { li, btn, art, label, disc, drawn: '' });
      nodesList.append(li);
    }
  }

  /** Coloca niveles, franjas y senda según la orientación. Solo números: nada depende del tamaño real en píxeles. */
  function layout() {
    dir = matchMedia(WIDE).matches ? 'h' : 'v';
    const G = dir === 'h' ? H_GEO : V_GEO;
    road.dataset.dir = dir;
    pos = [];
    let along = G.start;
    for (let level = 1; level <= MAX_LEVEL; level++) {
      if (level > 1) along += G.step + (rankUpAt(level) ? G.gate : 0);
      const side = sideOf(level);
      // zigzag: el nivel se aparta del lado donde va su tarjeta, y así cada tarjeta tiene más sitio
      const across = G.mid + (side === 'a' ? (dir === 'h' ? G.amp : -G.amp) : (dir === 'h' ? -G.amp : G.amp));
      pos[level] = dir === 'h' ? { x: along, y: across } : { x: across, y: along };
      const n = nodes.get(level);
      n.li.style.setProperty('--x', pos[level].x.toFixed(2));
      n.li.style.setProperty('--y', pos[level].y.toFixed(2));
    }
    const total = along + G.end;
    const W = dir === 'h' ? total : G.size, Hh = dir === 'h' ? G.size : total;
    track.style.setProperty('--w', W.toFixed(2));
    track.style.setProperty('--h', Hh.toFixed(2));
    pathSvg.setAttribute('viewBox', `0 0 ${W.toFixed(2)} ${Hh.toFixed(2)}`);
    // franjas de rango: desde medio paso antes de su primer nivel hasta medio paso antes del siguiente rango
    zonesBox.replaceChildren(...RANKS.map((rank) => {
      const a = (dir === 'h' ? pos[rank.from].x : pos[rank.from].y) - (rank.from === 1 ? G.start : (G.step + G.gate) / 2);
      const next = RANKS[rank.index];
      const b = next ? (dir === 'h' ? pos[next.from].x : pos[next.from].y) - (G.step + G.gate) / 2 : total;
      return h('div.niv-zone', { style: { '--a': a.toFixed(2), '--len': (b - a).toFixed(2), '--rk': rank.colors[0], '--rk-lo': rank.colors[1] }, dataset: { rank: rank.id } },
        h('span.niv-zone__label', h('span.niv-zone__badge', { aria: { hidden: 'true' } }, RankMedal(rank.from, { size: null })), h('span', h('b', rank.name), h('small', `Niveles ${rank.from}-${rank.to}`))));
    }));
    paintPath();
  }

  /** Tramo de senda entre dos niveles, suavizado (Catmull-Rom → Bézier cúbica). */
  function segment(i) {
    const p0 = pos[Math.max(1, i - 1)], p1 = pos[i], p2 = pos[i + 1], p3 = pos[Math.min(MAX_LEVEL, i + 2)];
    const k = 1 / 6, f = (n) => n.toFixed(2);
    return `M${f(p1.x)} ${f(p1.y)}C${f(p1.x + (p2.x - p0.x) * k)} ${f(p1.y + (p2.y - p0.y) * k)} ${f(p2.x - (p3.x - p1.x) * k)} ${f(p2.y - (p3.y - p1.y) * k)} ${f(p2.x)} ${f(p2.y)}`;
  }
  function paintPath() {
    const u = me(), mine = u.level ?? 1;
    const ratio = u.xpToNext > 0 ? Math.min(1, (u.xpInLevel ?? 0) / u.xpToNext) : 0;
    const parts = [];
    let bed = '';
    for (let i = 1; i < MAX_LEVEL; i++) {
      const d = segment(i);
      bed += d;
      const color = rankFor(i + 1).colors[0];
      if (i < mine) parts.push(s('path', { d, class: 'niv-path__seg is-done', stroke: color }));
      else {
        parts.push(s('path', { d, class: 'niv-path__seg is-todo' }));
        // del nivel actual al siguiente, la senda se va llenando con la experiencia
        if (i === mine && ratio > 0) parts.push(s('path', { d, class: 'niv-path__seg is-fill', stroke: color, pathLength: 100, 'stroke-dasharray': `${(ratio * 100).toFixed(1)} 100` }));
      }
    }
    pathSvg.replaceChildren(s('path', { d: bed, class: 'niv-path__bed' }), ...parts);
  }

  /** Texto y estado de cada nivel. El dibujo del premio se crea aparte, cuando el nivel se acerca a la pantalla. */
  function paintNodes() {
    const u = me(), mine = u.level ?? 1;
    for (let level = 1; level <= MAX_LEVEL; level++) {
      const n = nodes.get(level), st = stateOf(level), prize = prizesOf(level)?.main ?? null;
      n.li.dataset.state = st;
      const text = level === 1 ? 'Salida' : prizeLabel(prize);
      if (n.label.textContent !== text) n.label.textContent = text;
      n.disc.replaceChildren(...[
        h('span.niv-node__num', String(level)),
        st === 'done' || st === 'now' ? h('span.niv-node__check', { aria: { hidden: 'true' } }, glyph('check')) : null,
        st === 'next' ? h('span.niv-node__tag', '¡Siguiente!') : null].filter(Boolean));
      const left = level - mine;
      // lo que queda lejos no se cuenta en niveles («te faltan 99») : se dice dónde espera
      const status = st === 'now' ? 'Estás aquí' : st === 'done' ? 'Conseguido' : st === 'next' ? cap(leftText(Math.max(0, (u.xpToNext ?? 0) - (u.xpInLevel ?? 0)))) : farText(level, left);
      n.btn.setAttribute('aria-label', level === 1 ? `Nivel 1: la salida. ${status}` : `Nivel ${level}: ${prize.text}${rankUpAt(level) ? ` y rango ${rankUpAt(level).name}` : ''}${levelEmote(level) ? ` y el emote «${levelEmote(level).name}»` : ''}. ${status}`);
      // el dibujo ya creado solo se rehace si cambia el premio (el planeta, al llegar /api/packs)
      const key = level === 1 ? 'start' : `${prize.type}:${prize.id ?? prize.packId ?? prize.chest ?? prize.amount ?? prize.count ?? ''}`;
      if (n.drawn && n.drawn !== key) { n.drawn = ''; n.art.replaceChildren(); watch?.observe(n.li); }
      n.key = key;
    }
    // la ficha del jugador, sobre su nivel
    pawn.remove();
    const here = nodes.get(mine);
    if (here) here.btn.append(pawn);
  }
  function draw(level) {
    const n = nodes.get(level);
    if (!n || n.drawn) return;
    n.drawn = n.key ?? 'x';
    n.art.replaceChildren(level === 1 ? rocketEl({ size: null, animated: false }) : PrizeArt(prizesOf(level).main, { size: null }));
    if (levelEmote(level)) n.art.append(h('span.niv-node__emote', emoteQuieto(levelEmote(level).id, { size: null })));      // además de su premio (docs/EMOTES.md §6)
  }

  const pawn = h('span.niv-pawn', { aria: { hidden: 'true' } }, h('span.niv-pawn__face'), h('span.niv-pawn__you', 'Tú'));
  let pawnKey = '';
  function paintPawn() {
    const eq = me().equipped ?? {};
    const key = `${eq.avatar}`;
    if (key === pawnKey) return;
    pawnKey = key;
    pawn.firstChild.replaceChildren(avatarEl(eq.avatar ?? 'lumi', { size: null, animated: false }));
  }

  /* ---------- dibujar solo lo que está cerca de la pantalla ---------- */
  // Los dibujos pendientes se hacen por tandas cortas (unos 6 ms por fotograma): ni al abrir ni al deslizar deprisa se
  // queda la pantalla parada, tampoco en un ordenador lento.
  let watch = null, pumping = false;
  const queue = [];
  function pump() {
    pumping = false;
    if (ctx.signal.aborted) return;
    const t0 = performance.now();
    while (queue.length && performance.now() - t0 < 6) draw(queue.shift());
    if (queue.length) { pumping = true; requestAnimationFrame(pump); }
  }
  function observe() {
    watch?.disconnect();
    if (typeof IntersectionObserver !== 'function') { for (const level of nodes.keys()) draw(level); return; }
    watch = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { queue.push(Number(e.target.firstChild.dataset.level)); watch.unobserve(e.target); }
      // primero los que están más cerca del nivel en el que se está mirando
      queue.sort((a, b) => Math.abs(a - focusLevel) - Math.abs(b - focusLevel));
      if (queue.length && !pumping) { pumping = true; requestAnimationFrame(pump); }
    }, { root: dir === 'h' ? road : null, rootMargin: dir === 'h' ? '0px 500px' : '500px 0px' });
    for (const n of nodes.values()) if (!n.drawn) watch.observe(n.li);
  }
  ctx.onCleanup(() => watch?.disconnect());

  /* ---------- que el camino llene justo lo que queda de pantalla (solo en horizontal) ---------- */
  function fit() {
    if (!road.isConnected) return;
    if (dir !== 'h') { road.style.removeProperty('--niv-rest'); return; }
    const above = roadWrap.getBoundingClientRect().top + scrollY;
    const below = Number.parseFloat(getComputedStyle(el).paddingBottom) || 0;
    const bar = road.offsetHeight - road.clientHeight;        // la barra de desplazamiento y el borde también ocupan
    road.style.setProperty('--niv-rest', `${Math.ceil(above + below + bar + 6)}px`);
  }

  /* ---------- moverse por el camino ---------- */
  const unit = () => { const r = track.getBoundingClientRect(); return dir === 'h' ? r.height / H_GEO.size : r.width / V_GEO.size; };
  /** Lleva el camino a un nivel. opts: { smooth, focus (pone ahí el foco del teclado), bias (niveles de más hacia delante) } */
  function goTo(level, { smooth = true, focus = false, bias = 0 } = {}) {
    const target = clamp(level, 1, MAX_LEVEL);
    const n = nodes.get(target);
    if (!n || !road.isConnected) return;
    const behavior = smooth && !document.documentElement.classList.contains('reduce-motion') ? 'smooth' : 'auto';
    const u = unit();
    if (dir === 'h') {
      const x = (pos[target].x + bias * H_GEO.step) * u;
      road.scrollTo({ left: Math.max(0, x - road.clientWidth / 2), behavior });
      // el camino entero a la vista (en pantallas bajas puede quedar por debajo del pliegue)
      if (focus) roadWrap.scrollIntoView({ block: 'nearest', behavior });
    } else {
      const y = track.getBoundingClientRect().top + scrollY + (pos[target].y + bias * V_GEO.step) * u;
      scrollTo({ top: Math.max(0, y - innerHeight / 2), behavior });
    }
    if (focus) { setFocusLevel(target); n.btn.focus({ preventScroll: true }); }
    draw(target);
  }
  function page(sign) {
    if (dir === 'h') road.scrollBy({ left: sign * road.clientWidth * 0.8, behavior: document.documentElement.classList.contains('reduce-motion') ? 'auto' : 'smooth' });
  }
  function paintArrows() {
    const max = road.scrollWidth - road.clientWidth;
    prevBtn.hidden = dir !== 'h' || road.scrollLeft < 8;
    nextBtn.hidden = dir !== 'h' || road.scrollLeft > max - 8;
  }
  function setFocusLevel(level) {
    nodes.get(focusLevel)?.btn.setAttribute('tabindex', '-1');
    focusLevel = clamp(level, 1, MAX_LEVEL);
    nodes.get(focusLevel)?.btn.setAttribute('tabindex', '0');
  }
  ctx.on(nodesList, 'keydown', (ev) => {
    const cur = Number(ev.target.closest?.('.niv-node__btn')?.dataset.level);
    if (!cur) return;
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, PageDown: 10, PageUp: -10 }[ev.key];
    const to = ev.key === 'Home' ? 1 : ev.key === 'End' ? MAX_LEVEL : step ? cur + step : null;
    if (to == null) return;
    ev.preventDefault();
    goTo(to, { focus: true, smooth: false });
  });
  ctx.on(nodesList, 'focusin', (ev) => { const level = Number(ev.target.closest?.('.niv-node__btn')?.dataset.level); if (level) setFocusLevel(level); });
  ctx.on(road, 'scroll', paintArrows, { passive: true });
  // con ratón: la rueda mueve el camino de lado y se puede arrastrar. Si la página no cabe entera (una ventana muy baja), la
  // rueda primero la baja o la sube hasta su tope, para que el camino se vea completo, y desde ahí mueve el camino
  ctx.on(road, 'wheel', (ev) => {
    if (dir !== 'h' || ev.ctrlKey || Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) return;
    const room = document.documentElement.scrollHeight - innerHeight;
    const pageCanMove = room > 4 && (ev.deltaY > 0 ? scrollY < room - 2 : scrollY > 2);
    if (pageCanMove && !ev.shiftKey) return;
    const max = road.scrollWidth - road.clientWidth;
    if ((ev.deltaY < 0 && road.scrollLeft <= 0) || (ev.deltaY > 0 && road.scrollLeft >= max)) return;
    ev.preventDefault();
    road.scrollLeft += ev.deltaY * (ev.deltaMode === 1 ? 32 : 1);
  }, { passive: false });
  let drag = null, dragged = false;
  ctx.on(road, 'pointerdown', (ev) => { if (dir === 'h' && ev.pointerType === 'mouse' && ev.button === 0) { drag = { x: ev.clientX, left: road.scrollLeft }; dragged = false; } });
  ctx.on(window, 'pointermove', (ev) => {
    if (!drag) return;
    const dx = ev.clientX - drag.x;
    if (!dragged && Math.abs(dx) < 18) return;      // en un panel táctil el puntero se va unos píxeles al apretar: eso es un clic
    dragged = true; road.classList.add('is-dragging');
    road.scrollLeft = drag.left - dx;
  });
  ctx.on(window, 'pointerup', () => { if (!drag) return; drag = null; road.classList.remove('is-dragging'); if (dragged) setTimeout(() => { dragged = false; }, 0); });

  /* ================================================================ */
  /* Un premio en grande                                                */
  /* ================================================================ */
  function loadInventory() {
    inventoryReq ??= ctx.api.get('/inventory', { signal: ctx.signal }).then((inv) => {
      inventory = new Map();
      for (const list of Object.values(inv?.items ?? {})) for (const it of list ?? []) inventory.set(`${it.kind}:${it.id}`, { owned: !!it.owned, equipped: !!it.equipped });
      return inventory;
    }, (e) => { inventoryReq = null; if (e?.name !== 'AbortError') console.info('[niveles] colección', e?.code ?? e?.message ?? e); return null; });
    return inventoryReq;
  }

  /** Botón para ponerse un cosmético del Camino que ya se tiene (o un texto si ya lo lleva). null si no es suyo. */
  function equipControl(prize, { size = 'md', onDone } = {}) {
    if (!isCosmeticPrize(prize)) return null;
    const wearing = me().equipped?.[prize.kind] === prize.id;
    if (wearing) return h('span.niv-detail__wearing', glyph('check'), 'Lo llevas puesto');
    if (!inventory?.get(`${prize.kind}:${prize.id}`)?.owned) return null;
    return Button({
      label: size === 'sm' ? 'Ponérmelo' : `Ponerme ${{ avatar: 'este avatar', frame: 'este marco', theme: 'este tema', title: 'este título' }[prize.kind]}`,
      size, variant: size === 'sm' ? 'secondary' : 'primary', icon: size === 'sm' ? null : 'mochila', sound: 'clickBig', attrs: size === 'sm' ? {} : { 'data-autofocus': '' },
      onClick: async () => {
        try {
          const res = await ctx.api.post('/inventory/equip', { kind: prize.kind, id: prize.id });
          session.patch({ equipped: res.equipped });
          for (const [key, it] of inventory ?? []) if (key.startsWith(`${prize.kind}:`)) it.equipped = key === `${prize.kind}:${prize.id}`;
          toast.success(`¡Hecho! Ya llevas ${prize.kind === 'title' ? `el título «${prize.name}»` : `el ${prize.text.toLowerCase().replace(prize.name.toLowerCase(), prize.name)}`}.`, { id: 'niv-equip' });
          onDone?.();
        } catch (e) { toast.error(ctx.api.messageOf(e), { id: 'niv-equip' }); }
      },
    });
  }

  /** Lo que falta para un nivel que aún no toca. De cerca se cuenta («Te faltan 3 niveles»); de lejos, no: a quien empieza no
   *  se le dice «te faltan 99 niveles», sino en qué rango le espera. */
  const farText = (level, left) => (left <= NEAR_LEVELS ? `Te ${left === 1 ? 'falta' : 'faltan'} ${plural(left, 'nivel', 'niveles')}` : `Te espera en el rango ${rankFor(level).name}`);

  let detail = null;              // el diálogo abierto: { modal, level }
  function openPrize(level) {
    let cur = clamp(level, 1, MAX_LEVEL);
    // el dibujo y las flechas no se rehacen al pasar de nivel (si se rehicieran, la flecha perdería el foco del teclado)
    const artBox = h('div.niv-detail__art', { aria: { hidden: 'true' } });
    const info = h('div.niv-detail__info');
    const prev = IconButton({ icon: 'back', label: 'Nivel anterior', round: true, size: 'sm', variant: 'secondary', class: 'niv-detail__prev', onClick: () => show(cur - 1) });
    const next = IconButton({ icon: 'next', label: 'Nivel siguiente', round: true, size: 'sm', variant: 'secondary', class: 'niv-detail__next', onClick: () => show(cur + 1) });
    const body = h('div.niv-detail', h('div.niv-detail__stage', prev, artBox, next), info);
    const stage = (art, locked = false) => { artBox.classList.toggle('niv-detail__art--locked', locked); fill(artBox, art); };
    if (detail) detail.modal.close();
    const modal = openModal({ title: `Nivel ${cur}`, content: body, size: 'md', class: 'niv-detail-modal', actions: [] });
    detail = { modal, get level() { return cur; } };
    const onKey = (ev) => {
      if (ev.key === 'ArrowLeft' && cur > 1) { ev.preventDefault(); show(cur - 1); } else if (ev.key === 'ArrowRight' && cur < MAX_LEVEL) { ev.preventDefault(); show(cur + 1); }
    };
    modal.el.addEventListener('keydown', onKey);
    modal.closed.then(() => {
      if (detail?.modal === modal) detail = null;
      // al cerrar, el camino queda en el último nivel mirado y el foco vuelve a él
      if (!ctx.signal.aborted) goTo(cur, { focus: true, smooth: false });
    });

    /** El foco, al botón principal del pie (si el que lo tenía se ha rehecho, se quedaría en ninguna parte). */
    const focusMain = () => { try { (modal.el.querySelector('.modal__actions [data-autofocus]') ?? modal.el.querySelector('.modal__actions .btn'))?.focus({ preventScroll: true }); } catch { /* */ } };
    function show(to) {
      const had = document.activeElement;
      // las flechas de «nivel anterior / siguiente» no se rehacen: si el foco está en una, ahí se queda
      const refocus = !(had === prev || had === next) || had.disabled;
      cur = clamp(to, 1, MAX_LEVEL);
      const st = stateOf(cur), u = me(), rank = rankFor(cur), newRank = rankUpAt(cur);
      const P = prizesOf(cur), emote = levelEmote(cur);
      modal.setTitle(`Nivel ${cur}`);
      prev.setDisabled(cur <= 1); next.setDisabled(cur >= MAX_LEVEL);
      body.style.setProperty('--rk', rank.colors[0]);
      body.dataset.state = st;
      const status = st === 'now' || st === 'done'
        ? Chip({ icon: 'check', label: cur === 1 ? 'Aquí empezó tu viaje' : '¡Conseguido!', variant: 'ok' })
        : st === 'next'
          ? h('div.niv-detail__progress',
            ProgressBar({ value: u.xpToNext > 0 ? (u.xpInLevel ?? 0) / u.xpToNext : 0, color: 'xp', size: 'md', ariaLabel: 'Experiencia para este nivel' }),
            h('span', `¡Es tu siguiente premio! ${cap(leftText(Math.max(0, (u.xpToNext ?? 0) - (u.xpInLevel ?? 0))))}.`))
          : h('p.niv-detail__far', `${farText(cur, cur - (u.level ?? 1))}. ¡Cada partida te acerca!`);
      if (!P) {
        stage(RankMedal(1, { size: null, animated: true }));
        fill(info,
          h('p.niv-detail__name', 'La salida'),
          h('p.niv-detail__what', 'Todos empezamos aquí, con el rango Cadete. ¡A partir del nivel 2 hay un premio en cada nivel!'),
          status);
        modal.setActions([Button({ label: 'Cerrar', variant: 'secondary', attrs: { 'data-autofocus': '' }, onClick: () => modal.close() })]);
        if (refocus || prev.disabled) focusMain();
        return;
      }
      const main = P.main;
      const powerLines = main.type === 'powerups'
        ? h('ul.niv-detail__powerups', Object.entries(main.powerups).map(([id, n]) => h('li', artIcon(POWERUP_ICON[id] ?? 'regalo'), h('span', h('b', `${n} × ${POWERUPS[id]?.name ?? id}`), POWERUPS[id]?.desc ? h('small', POWERUPS[id].desc) : null))))
        : null;
      const extraEquip = (x) => (st === 'done' || st === 'now' ? equipControl(x, { size: 'sm', onDone: () => show(cur) }) : null);
      stage(PrizeArt(main, { size: null, animated: st !== 'todo' }), st === 'todo');
      fill(info,
        h('p.niv-detail__kind', PRIZE_TYPES[main.type] ?? 'Premio', isCosmeticPrize(main) && main.rarity ? RarityTag(main.rarity) : null),
        h('p.niv-detail__name', main.type === 'planet' && !main.packId ? 'Un planeta nuevo' : main.text),
        h('p.niv-detail__what', WHAT[main.type] ?? ''),
        powerLines,
        newRank ? h('div.niv-detail__rank', { style: { '--rk': newRank.colors[0] } }, h('span.niv-detail__rank-badge', { aria: { hidden: 'true' } }, RankMedal(cur, { size: null, animated: true })),
          h('span', h('small', st === 'todo' || st === 'next' ? 'Al llegar estrenas el rango' : 'Con este nivel estrenaste el rango'), h('b', newRank.name))) : null,
        P.extras.length || emote ? h('div.niv-detail__extras', h('span.niv-detail__and', 'Y además'),
          h('ul', emote ? h('li', h('span.niv-detail__extra-art', { aria: { hidden: 'true' } }, emoteQuieto(emote.id, { size: null })), h('span.niv-detail__extra-text', `Emote «${emote.name}»`),
            Button({ label: 'Verlo', size: 'sm', variant: 'secondary', ariaLabel: `Ver el emote «${emote.name}»`, onClick: () => { modal.close(); ctx.navigate('/coleccion', { query: { tipo: 'emotes', articulo: emote.id } }); } })) : null, P.extras.map((x) => h('li', h('span.niv-detail__extra-art', { aria: { hidden: 'true' } }, PrizeArt(x, { size: null })), h('span.niv-detail__extra-text', x.type === 'coins' ? prizeLabel(x) : x.text), extraEquip(x))))) : null,
        status);
      const done = st === 'done' || st === 'now';
      const wear = done ? equipControl(main, { onDone: () => show(cur) }) : null;
      const actions = [];
      if (wear) actions.push(wear);
      else if (st === 'next') actions.push(Button({ label: '¡A jugar!', icon: 'jugar', size: 'lg', shine: true, sound: 'clickBig', attrs: { 'data-autofocus': '' }, onClick: () => { modal.close(); ctx.navigate('/jugar'); } }));
      const primary = st === 'next' || wear instanceof HTMLButtonElement;      // «Lo llevas puesto» es un texto, no un botón
      actions.unshift(Button({ label: 'Cerrar', variant: primary ? 'ghost' : 'secondary', attrs: primary ? {} : { 'data-autofocus': '' }, onClick: () => modal.close() }));
      modal.setActions(actions);
      if (refocus || (had === next && next.disabled)) focusMain();
      // la colección llega un momento después: entonces aparecen los botones de «ponérmelo»
      if (done && !inventory && [main, ...P.extras].some(isCosmeticPrize)) { const seen = cur; loadInventory().then((inv) => { if (inv && detail?.modal === modal && cur === seen) show(cur); }); }
    }
    show(cur);
  }

  /* ================================================================ */
  /* Montaje                                                            */
  /* ================================================================ */
  const toMine = Button({ label: 'Mi nivel', icon: 'perfil', variant: 'secondary', size: 'sm', class: 'niv-mine', ariaLabel: 'Ir a mi nivel en el Camino', onClick: () => goTo(me().level ?? 1, { focus: true, bias: dir === 'h' ? 1 : 0 }) });
  tooltip(toMine, 'Volver a tu nivel en el Camino');
  const head = ScreenHeader({ title: 'Camino de niveles', icon: 'bandera', back: backTo, actions: [toMine] });
  const el = h('section.view--wide.niv', { aria: { label: 'Camino de niveles' } }, head, top, ranksNav, roadWrap, topBtn);

  buildNodes();
  layout();
  paintTop(); paintRanks(); paintPawn(); paintNodes();
  setFocusLevel(askedLevel ?? me().level ?? 1);

  let sig = '';
  const signature = () => { const u = me(); return JSON.stringify([u.level, u.xpInLevel, u.xpToNext, u.equipped?.avatar]); };
  sig = signature();
  ctx.onCleanup(ctx.store.subscribe('me', (u) => {
    if (!u) return;
    const now = signature();
    if (now === sig) return;
    sig = now;
    paintTop(); paintRanks(); paintPawn(); paintNodes(); paintPath();
  }));
  // al cambiar de orientación (girar la tableta, estrechar la ventana) se recoloca todo y se vuelve al mismo nivel
  const mq = matchMedia(WIDE);
  const onMq = () => { layout(); fit(); observe(); paintArrows(); paintTopBtn(); requestAnimationFrame(() => goTo(focusLevel, { smooth: false })); };
  mq.addEventListener?.('change', onMq);
  ctx.onCleanup(() => mq.removeEventListener?.('change', onMq));

  levelPacks(ctx).then((list) => { if (ctx.signal.aborted) return; packs = list; paintTop(); paintNodes(); });
  ctx.session.refresh().catch(() => null);

  fx.stagger([top, ranksNav, roadWrap], { step: 70 });
  ctx.keys({ Escape: () => { if (!anyModalOpen()) ctx.back(backTo); }, j: () => { if (!anyModalOpen()) ctx.navigate('/jugar'); } });

  /** Coloca el camino en su sitio en cuanto está en pantalla (y otra vez al terminar la transición de entrada). */
  let placed = false;
  function place() {
    if (!road.isConnected) return false;
    fit();
    observe();
    const start = askedLevel ?? me().level ?? 1;
    // de vuelta con «atrás», el navegador ya deja la página donde estaba: solo se recoloca el camino horizontal
    if (dir === 'h' || ctx.direction !== 'back' || askedLevel) goTo(start, { smooth: false, bias: askedLevel || dir !== 'h' ? 0 : 1 });
    paintArrows();
    placed = true;
    requestAnimationFrame(() => { for (const [slot, prize] of rankPrizes.splice(0)) fill(slot, PrizeArt(prize, { size: null })); });
    return true;
  }
  // si cambia el alto de lo de arriba (ventana más estrecha, texto grande…), el camino se vuelve a medir
  if (typeof ResizeObserver === 'function') {
    const ro = new ResizeObserver(() => { if (placed) { fit(); paintArrows(); } });
    ro.observe(top); ro.observe(ranksNav);
    ctx.onCleanup(() => ro.disconnect());
  }
  ctx.on(window, 'resize', () => { if (placed) { fit(); paintArrows(); } });
  const tryPlace = () => { if (!placed && !ctx.signal.aborted && !place()) requestAnimationFrame(tryPlace); };
  requestAnimationFrame(tryPlace);

  return {
    el,
    async onShow() {
      place();
      if (askedLevel) { openPrize(askedLevel); return; }
      // quien ya jugaba y llega aquí sin haber visto la novedad, la ve aquí mismo
      const news = session.levelNews;
      if (news && !anyModalOpen()) await showLevelNews(ctx, news, { toCamino: false, packs });
    },
  };
}
