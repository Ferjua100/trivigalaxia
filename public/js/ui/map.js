// TriviGalaxia — TOCAR EL MAPA: se elige un sitio de un mapa o de un plano (docs/MAPAS.md §8).
//
//   import { MapBoard, MapThumb } from '/js/ui/index.js';
//   const board = MapBoard({ question: q, onSelect: (zona) => enviar(zona) });   // q.map = { src, w, h, pin }
//   board.reveal({ correct: [8], chosen: 5, texts: { 8: 'Aragón', 5: 'Navarra' } });
//   MapBoard({ readOnly: true })                  // pizarra: sin tocar; al corregir, reveal({ correct, chosen: null, texts, votes: { 8: 14 } })
//   MapBoard({ many: true, onChange: (zonas) => … })  // para quien escribe la pregunta: cada toque marca o desmarca una zona, con su nombre (q.names)
//   MapThumb(q, { correct: [8], chosen: 5, names })  // el mapa en pequeño, para listas e informes; `zoom` lo abre en grande
//
// Tocar elige y se puede cambiar; «Comprobar» manda. Las zonas pequeñas se tocan acercando el mapa: lo hace solo cuando el dedo cae
// entre dos, y también están el pellizco y los botones. Teclas: flechas a la zona de al lado, Intro elige y, otra vez, comprueba.
// Qué se ha tocado lo dice shared/maps.js; las cuentas de la vista, map-view.js. Métodos comunes a las demás piezas, en formats.js.

import { h, s, animate, fx, reducedMotion, useCss } from '../core/dom.js';
import { loadMap, mapNow } from '../core/maps.js';
import { sfx } from '../audio/sfx.js';
import { particles } from '../fx/particles.js';
import * as formats from '/shared/formats.js';
import { DIRECTIONS, placeOf, sayZone, verdictText } from '/shared/maps.js';
import { boardShell, nudge } from './formats-base.js';
import { glyph } from './glyphs.js';
import { openViewer } from './viewer.js';
import { listenKeys } from './trivia.js';
import { between, closerLook, hasSmall, isInView, middleZone, placeTags, readTouch, viewAt, wholeView, zoomAround } from './map-view.js';

const capital = (text) => (text ? text[0].toUpperCase() + text.slice(1) : '');
const TURN = { n: 0, ne: 45, e: 90, se: 135, s: 180, so: 225, o: 270, no: 315 };
const SLOP = { mouse: 14, touch: 13, pen: 10 };           // lo que se puede mover sin que deje de ser un toque; el «ratón» suele ser un panel táctil, que al apretar se corre

/* ------------------------------------------------------------------ */
/* Dibujo                                                              */
/* ------------------------------------------------------------------ */
let maps = 0;
/** Los adornos con sus id propios: en una lista puede estar el mismo mapa varias veces, y alguna oculta. */
const ownIds = (markup, k) => markup.replace(/(\bid="|url\(#|href="#)([^")]+)/g, `$1m${k}$2`);

/** El SVG de un mapa ya bajado: { svg, lift (grupo donde se levantan las zonas), top (por encima de todo) }. */
function drawMap(map) {
  useCss('/css/maps.css');                                 // ya está en la página; en una pestaña de antes que recibe esta pieza nueva, no
  const k = maps += 1;
  const under = s('g'), over = s('g', { class: 'tmap__over' }), lift = s('g'), top = s('g');
  under.innerHTML = ownIds(map.under, k);                  // son nuestros y solo llevan formas: los comprueba quien construye los mapas (layerErrors)
  over.innerHTML = ownIds(map.over, k);
  const zones = s('g', map.zones.map((zone) => (zone.line
    ? s('path', { class: 'tmap__z tmap__z--line', d: zone.d, stroke: zone.fill ?? '#1565D8' })
    : s('path', { class: ['tmap__z', zone.fill ? null : 'is-clear'], d: zone.d, fill: zone.fill ?? 'none', 'fill-rule': 'evenodd' }))),
  map.zones.filter((zone) => zone.ring).map((zone) => s('circle', { class: 'tmap__ring', cx: zone.x, cy: zone.y, r: zone.ring })));
  const stripes = s('pattern', { id: `m${k}rayas`, width: 10, height: 10, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, s('rect', { width: 10, height: 10, fill: '#FF5B77' }), s('rect', { width: 4, height: 10, fill: '#B81E3F' }));
  const svg = s('svg', { class: ['tmap__svg', map.over ? 'has-over' : null], viewBox: `0 0 ${map.w} ${map.h}`, 'aria-hidden': 'true', focusable: 'false' }, s('defs', stripes), under, zones, lift, over, top);
  svg.style.setProperty('--rayas', `url(#m${k}rayas)`);
  return { svg, lift, top, stripes };
}

/** Una zona destacada: sombra, borde blanco y la zona con su color. `kind`: 'pick' | 'ok' | 'bad' | 'hot' | 'cursor'. */
function zoneShape(zone, kind) {
  const base = { d: zone.d, 'fill-rule': 'evenodd' };
  const ring = (cls) => (zone.ring ? s('circle', { class: cls, cx: zone.x, cy: zone.y, r: zone.ring }) : null);
  const layer = (name) => [s('path', { ...base, class: `tz__${name}` }), ring(`tz__${name}`)];
  const g = s('g', { class: ['tz', `tz--${kind}`, { 'tz--line': zone.line, 'tz--clear': !zone.line && !zone.fill, 'tz--ring': zone.ring }] },
    ...(['hot', 'cursor'].includes(kind) ? [] : [layer('shadow')]), s('g', { class: 'tz__up' }, layer('edge'), layer('face'), kind === 'cursor' ? layer('dash') : null));
  g.style.setProperty('--at', `${zone.x}px ${zone.y}px`);
  return g;
}

/* ---------- marcas que van encima, siempre del mismo tamaño ---------- */
const art = (cls, w, hh, ...nodes) => s('svg', { class: cls, viewBox: `0 0 ${w} ${hh}`, 'aria-hidden': 'true' }, ...nodes);
const PickPin = () => art('tmark__pin', 40, 52,
  s('path', { d: 'M20 50C14 39 4 31 4 19.500a16 16 0 0 1 32 0C36 31 26 39 20 50z', fill: '#1453D6', stroke: '#fff', 'stroke-width': 3.5, 'stroke-linejoin': 'round' }),
  s('path', { d: 'M8 19a12 12 0 0 1 9-11', fill: 'none', stroke: '#8DB8FF', 'stroke-width': 3, 'stroke-linecap': 'round' }), s('circle', { cx: 20, cy: 19.5, r: 6, fill: '#fff' }));
const Flag = () => art('tmark__flag', 58, 60,
  s('ellipse', { cx: 14, cy: 57, rx: 9, ry: 2.6, fill: '#031', opacity: .35 }),
  s('g', { class: 'tmark__cloth' }, s('path', { d: 'M15 6c9-5 15 4 24 0 5-2 9-2.500 14-1.500-2.500 5-3 8-1 13.500 1 4 2 6 3.500 8.500-7-1.500-10 0-15 1.500-9 2.500-15-4-25.500 0z', fill: '#FFD23F', stroke: '#fff', 'stroke-width': 3, 'stroke-linejoin': 'round' }),
    s('path', { d: 'M25 16.500l5.500 5.500L42 10.500', fill: 'none', stroke: '#075C36', 'stroke-width': 4.6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' })),
  s('path', { d: 'M14 4v52', stroke: '#fff', 'stroke-width': 7.5, 'stroke-linecap': 'round' }), s('path', { d: 'M14 4v52', stroke: '#7A4A1E', 'stroke-width': 3.8, 'stroke-linecap': 'round' }), s('circle', { cx: 14, cy: 4.500, r: 3.5, fill: '#FF5B77' }));
const Compass = () => art('tmark__compass', 52, 60,
  s('path', { d: 'M26 58l-9-13h18z', fill: '#0C7A4C', stroke: '#fff', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }),
  s('circle', { cx: 26, cy: 25, r: 22, fill: '#0C7A4C', stroke: '#fff', 'stroke-width': 3 }), s('circle', { cx: 26, cy: 25, r: 17, fill: '#F7FFF9' }),
  ...[0, 90, 180, 270].map((a) => s('path', { d: 'M26 10.500v3', stroke: '#0C7A4C', 'stroke-width': 2.2, 'stroke-linecap': 'round', transform: `rotate(${a} 26 25)` })),
  s('g', { class: 'tmark__needle' }, s('path', { d: 'M26 11l5 14H21z', fill: '#FF5B77' }), s('path', { d: 'M26 39l5-14H21z', fill: '#4F4A7D' })), s('circle', { cx: 26, cy: 25, r: 2.6, fill: '#fff', stroke: '#1D1747', 'stroke-width': 1.5 }));
const Dot = (kind) => h('span', { class: `tmark__dot is-${kind}` }, glyph(kind === 'ok' ? 'check' : 'cross'));
const Here = (look) => h('span.tmark__here', Object.hasOwn(TURN, look ?? '') ? art('tmark__look', 80, 80, s('g', { transform: `rotate(${TURN[look]} 40 40)` },
  s('path', { d: 'M40 40L22 7a37 37 0 0 1 36 0z', fill: '#7B3FF2', opacity: .32 }), s('path', { d: 'M40 6l9 13H31z', fill: '#7B3FF2', stroke: '#fff', 'stroke-width': 2.5, 'stroke-linejoin': 'round' }))) : null,
h('i'));
const magnifier = (plus) => art('tmap__glass', 32, 32, s('circle', { cx: 13.5, cy: 13.5, r: 9, fill: 'none', stroke: 'currentColor', 'stroke-width': 3.6 }),
  s('path', { d: `M20.500 20.500l7.500 7.500M9.500 13.500h8${plus ? 'M13.500 9.500v8' : ''}`, fill: 'none', stroke: 'currentColor', 'stroke-width': 3.6, 'stroke-linecap': 'round' }));

/** «Estás aquí: al oeste, mirando al este»: lo que se ve en la chincheta, para quien no la ve. */
const pinText = (map, pin) => (pin ? `Estás aquí: ${placeOf(map, pin.x, pin.y)}${pin.look ? `, mirando hacia ${formats.LOOKS?.[pin.look] ?? ''}` : ''}.` : '');

/* ------------------------------------------------------------------ */
/* La pieza                                                            */
/* ------------------------------------------------------------------ */
export function MapBoard(o = {}) {
  let q = null, map = null, art2d = null;                  // la pregunta, su mapa y el dibujo
  let picked = null, cursor = null, hot = null;            // zona elegida, la del teclado y la que hay bajo el ratón
  let locked = false, revealed = null, turn = 0, tries = 0;   // tries: veces que no ha bajado el mapa de esta pregunta
  let view = null, scale = 1, moving = 0, animateIn = true;
  let marks = [], tags = [];
  const picks = new Map();                                 // con `many`: las zonas marcadas y su dibujo

  /* ---------- armazón ---------- */
  const layer = h('div.tmap__marks', { aria: { hidden: 'true' } });
  const bubble = h('p.tmap__bubble', { aria: { hidden: 'true' } }); bubble.hidden = true;
  const state = h('div.tmap__state');
  const about = h('span.sr-only', { id: `mapa-${maps += 1}-ayuda` });
  const frame = h('div.tmap', layer, bubble, state);
  const zoomBtn = (cls, label, icon, onClick) => h('button', { type: 'button', class: ['btn', 'btn--info', 'btn--sm', cls], aria: { label }, title: label, 'on:click': () => { sfx.play('click'); onClick(); } }, h('span.btn__face', icon));
  const inBtn = zoomBtn('btn--icon', 'Acercar', magnifier(true), () => zoomBy(1.8)), outBtn = zoomBtn('btn--icon', 'Alejar', magnifier(false), () => zoomBy(1 / 1.8));
  const allBtn = zoomBtn('tmap__all', 'Ver todo el mapa', h('span.btn__label', 'Ver todo'), () => { if (!map) return; hideBubble(); go(wholeView(map)); });
  const tools = h('div.tmap__tools', { role: 'group', aria: { label: 'Acercar el mapa' } }, inBtn, outBtn, allBtn);
  const verdict = h('p.tmap__verdict'); verdict.hidden = true;
  const line = h('div.tmap__line', verdict);
  // con el móvil y un lector de pantalla no hay flechas: tres botones que solo encuentra él
  const steps = o.readOnly ? null : h('div.sr-only', { role: 'group', aria: { label: 'Moverse por el mapa' } }, [['Zona anterior', () => step(-1)], ['Zona siguiente', () => step(1)], [o.many ? 'Marcar o quitar esta zona' : 'Elegir esta zona', () => pick(cursor)]]
    .map(([text, onClick]) => h('button', { type: 'button', tabindex: '-1', 'on:click': () => { if (active()) onClick(); } }, text)));
  const body = h('div.tmap-box', h('div.tmap__room', frame), o.readOnly ? null : tools, line, about, steps);
  const shell = boardShell(o, { t: 'tap', checkKey: 'C', label: o.label ?? 'Toca el mapa', body, hint: 'Toca un sitio del mapa y pulsa Comprobar.', reset: null, check: () => el.check() });
  const { el } = shell;
  line.prepend(shell.hint);
  const active = () => !o.readOnly && !locked && !revealed && !!map;
  const zoneOf = (n) => map?.byNumber.get(n) ?? null;
  /** Sin mapa no se puede contestar: si ya no existe, o si no baja ni al segundo intento, se deja pasar. En unos deberes no hay reloj que lo haga. */
  const canSkip = () => !map && (!q?.map?.src || tries >= 2);
  const nameCheck = () => shell.checkText(q.map.src && !canSkip() ? 'Comprobar' : 'Pasar');

  /* ---------- vista ---------- */
  function measure() { scale = frame.clientWidth / (view?.w ?? 1) || 1; frame.style.setProperty('--mk', Math.min(1.25, Math.max(0.74, frame.clientWidth / 640)).toFixed(3)); }
  function show(next) {
    view = next; measure();
    const { svg, stripes } = art2d;
    svg.setAttribute('viewBox', `${view.x.toFixed(2)} ${view.y.toFixed(2)} ${view.w.toFixed(2)} ${view.h.toFixed(2)}`);
    svg.style.setProperty('--u', (1 / scale).toFixed(4));
    stripes.setAttribute('patternTransform', `scale(${(1 / scale).toFixed(4)}) rotate(45)`);
    placeMarks();
  }
  const toFrame = (x, y) => [(x - view.x) * scale, (y - view.y) * scale];
  /** Lleva el mapa a otra vista; sin animar si se pide menos movimiento. */
  function go(next, ms = 480) {
    cancelAnimationFrame(moving);
    const from = view, start = performance.now();
    if (reducedMotion() || !frame.isConnected || !ms) { show(next); settle(); return; }
    const tick = (now) => {
      const t = Math.min(1, Math.max(0, (now - start) / ms)), eased = t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
      show(between(from, next, eased));
      if (t < 1) moving = requestAnimationFrame(tick); else settle();
    };
    moving = requestAnimationFrame(tick);
  }
  function settle() {
    if (!map) return;
    const zoomed = view.zoom > 1.01, needed = zoomed || hasSmall(map, frame.clientWidth / map.w);
    frame.classList.toggle('is-zoomed', zoomed);
    tools.classList.toggle('is-off', !needed);
    allBtn.classList.toggle('is-off', !zoomed);
    allBtn.disabled = !zoomed; outBtn.disabled = !zoomed; inBtn.disabled = view.zoom >= 9.9;
    placeTexts();
  }
  function zoomBy(times) {
    if (!map) return;
    const zone = zoneOf(picked) ?? zoneOf(cursor), near = zone && isInView(view, zone.x, zone.y, 0) ? zone : { x: view.x + view.w / 2, y: view.y + view.h / 2 };
    go(times < 1 && view.zoom * times < 1.15 ? wholeView(map) : viewAt(map, view.zoom * times, near.x, near.y), 300);
  }
  let bubbleTimer = 0;
  function say(text, kind = 'zoom') {
    bubble.replaceChildren(kind === 'zoom' ? magnifier(true) : glyph('info'), h('span', text)); bubble.hidden = false;
    fx.popIn(bubble, { duration: 320 });
    clearTimeout(bubbleTimer); bubbleTimer = setTimeout(hideBubble, 3200);
  }
  function hideBubble() { clearTimeout(bubbleTimer); bubble.hidden = true; }

  /* ---------- marcas y nombres ---------- */
  function addMark(x, y, node, { up = 0, side = 0, right = side, down = 2, cls = null, tag = null, must = false } = {}) {
    const mark = { x, y, up, side, right, down, el: h('div', { class: ['tmark', cls] }, node) };
    layer.append(mark.el); marks.push(mark);
    if (tag) { const text = h('span', { class: ['tmark__tag', tag.kind ? `is-${tag.kind}` : null] }, tag.nodes); layer.append(text); tags.push({ mark, el: text, must }); }
    return mark;
  }
  function clearMarks(keep = () => false) {
    marks = marks.filter((mark) => keep(mark) || mark.el.remove());
    tags = tags.filter((tag) => marks.includes(tag.mark) || tag.el.remove());
  }
  function placeMarks() {
    for (const mark of marks) {
      const [x, y] = toFrame(mark.x, mark.y);
      mark.at = [x, y]; mark.seen = isInView(view, mark.x, mark.y, -0.001);
      mark.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      mark.el.classList.toggle('is-out', !mark.seen);
    }
    for (const tag of tags) if (tag.off) { tag.el.style.transform = `translate(${(tag.mark.at[0] + tag.off[0]).toFixed(1)}px, ${(tag.mark.at[1] + tag.off[1]).toFixed(1)}px)`; tag.el.classList.toggle('is-out', !tag.mark.seen); }
  }
  /** Lo que un nombre no debería tapar: al fallar, las dos zonas; y siempre, el rótulo o el dibujo de los otros sitios. */
  const soft = () => {
    const box = (zone, r, up = r) => { const [x, y] = toFrame(zone.x, zone.y); return { x: x - r * scale, y: y - up * scale, w: r * 2 * scale, h: (r + up) * scale }; };
    const labels = map.zones.filter((zone) => !zone.line && (!revealed?.votes || revealed.correct.includes(zone.n))).map((zone) => (revealed ? box(zone, Math.min(44, zone.r)) : box(zone, Math.min(24, zone.r), 0)));
    if (!revealed || revealed.votes || revealed.correct.includes(revealed.chosen)) return labels;
    return [...labels, ...[...revealed.correct, revealed.chosen].map(zoneOf).filter((zone) => zone && !zone.line).map((zone) => box(zone, zone.r))];
  };
  /** Un nombre de dos líneas ocupa lo que ocupa su texto, y no todo el ancho que podría: así tapa menos mapa. */
  function fitTag(text) {
    const name = text.querySelector('b'), words = document.createRange(), size = parseFloat(getComputedStyle(text).fontSize);
    if (!name || name.offsetHeight < size * 1.8) return;
    words.selectNodeContents(name);
    const zoomed = name.getBoundingClientRect().width / name.offsetWidth || 1;      // una ventana que se está abriendo mide menos de lo suyo
    text.style.width = `${((text.offsetWidth - name.offsetWidth + words.getBoundingClientRect().width / zoomed + 2) / size).toFixed(2)}em`;
  }
  /** Los nombres buscan sitio con el mapa ya quieto; mientras se mueve, van pegados a su marca. */
  function placeTexts() {
    const shown = tags.filter((tag) => tag.mark.seen);
    for (const { el: text } of shown) if (text.offsetWidth && !text.style.width) fitTag(text);
    const spots = placeTags(shown.map(({ mark, el: text, must }) => ({ x: mark.at[0], y: mark.at[1], w: text.offsetWidth, h: text.offsetHeight, up: mark.up, side: mark.side, right: mark.right, down: mark.down, must })), { w: frame.clientWidth, h: frame.clientHeight }, soft());
    shown.forEach((tag, i) => { const at = spots[i]; tag.el.classList.toggle('is-none', !at); tag.off = at && [at.x - tag.mark.at[0], at.y - tag.mark.at[1]]; tag.mark.el.classList.toggle('has-name', !!at); });
    placeMarks();
  }

  /* ---------- pintar ---------- */
  const single = {};                                       // 'pick', 'hot' y 'cursor': como mucho una de cada
  function setShape(kind, n, host) {
    if (single[kind]?.n === n) return;
    single[kind]?.g.remove(); single[kind] = null;
    const zone = zoneOf(n);
    if (!zone) return;
    single[kind] = { n, g: zoneShape(zone, kind) };
    host.append(single[kind].g);
  }
  const lift = (g, from = 0) => { if (!reducedMotion()) animate(g.querySelector('.tz__up'), [{ transform: `scale(${from ? .9 : .97})` }, { transform: 'scale(1.05)', offset: .45 }, { transform: 'none' }], { duration: 420, easing: 'ease-out', fill: 'none' }); };
  const nameOf = (n) => capital(q.names?.[n] ?? '');
  /** Con `many`, las marcadas van en verde, como al corregir, y las acompaña su nombre. También se dice el de la que hay bajo el ratón. */
  function paintMany() {
    for (const [n, node] of picks) if (!node) { const shape = zoneShape(zoneOf(n), 'ok'); picks.set(n, shape); art2d.lift.append(shape); }
    setShape('hot', active() && !picks.has(hot) ? hot : null, art2d.lift);
    setShape('cursor', active() && frame.classList.contains('has-cursor') ? cursor : null, art2d.top);
    const named = new Map([...picks.keys()].map((n) => [n, 'ok'])), near = frame.classList.contains('has-cursor') ? cursor : hot;
    if (near !== null && !picks.has(near) && nameOf(near)) named.set(near, 'near');
    const same = (mark) => mark.pin || named.get(mark.n) === mark.kind;
    if (marks.every(same) && marks.filter((mark) => !mark.pin).length === named.size) return;
    clearMarks(same);
    for (const [n, kind] of named) if (!marks.some((mark) => mark.n === n)) {
      const zone = zoneOf(n), room = Math.min(34, (zone.line ? 8 : Math.max(zone.r, zone.ring ?? 0)) * scale);
      Object.assign(addMark(zone.x, zone.y, kind === 'ok' ? Dot('ok') : h('i'), { cls: 'tmark--dot', up: room, side: room, down: kind === 'ok' && picks.size > 1 ? 0 : room, tag: { kind, nodes: [kind === 'ok' ? glyph('check') : null, h('b', nameOf(n))] }, must: kind === 'near' || picks.size < 7 }), { n, kind });
    }
    if (view) { placeMarks(); placeTexts(); }
  }
  function paint() {
    if (map && o.many) paintMany();
    else if (map) {
      setShape('pick', revealed ? null : picked, art2d.lift);
      setShape('hot', active() && hot !== picked ? hot : null, art2d.lift);
      setShape('cursor', active() && frame.classList.contains('has-cursor') ? cursor : null, art2d.top);
      const pin = marks.find((mark) => mark.el.classList.contains('tmark--pick'));
      if (pin && (revealed || pin.n !== picked)) clearMarks((mark) => mark !== pin);
      const zone = zoneOf(picked);
      if (!revealed && zone && !(pin && pin.n === picked)) {
        const mark = addMark(zone.x, zone.y, PickPin(), { cls: 'tmark--pick', up: 44, side: 16 });
        mark.n = picked; placeMarks();
        if (!reducedMotion()) animate(mark.el.firstChild, [{ opacity: 0, transform: 'translateY(-38px) scale(1.1)' }, { opacity: 1, transform: 'translateY(0) scale(1.12, .84)', offset: .6 }, { opacity: 1, transform: 'none' }], { duration: 360, easing: 'ease-in', fill: 'none' });
      }
    }
    if (map) frame.setAttribute('aria-disabled', String(!active())); else frame.removeAttribute('aria-disabled');
    shell.paintActions({ complete: el.complete, started: false });
  }

  /* ---------- elegir ---------- */
  function toggle(n) {
    const on = !picks.has(n);
    if (on) picks.set(n, null); else { picks.get(n)?.remove(); picks.delete(n); }
    cursor = n; hot = null; sfx.play(on ? 'pop' : 'key'); paint();
    if (on) lift(picks.get(n), 1);
    shell.say(`${nameOf(n)}: ${on ? 'marcada' : 'quitada'}.`); o.onChange?.(el.value());
  }
  function pick(n, { quiet = false } = {}) {
    if (!active() || !zoneOf(n)) return;
    if (o.many) { toggle(n); return; }
    const same = n === picked;
    picked = n; cursor = n; hot = null;
    if (!quiet && o.sound !== false) sfx.play(same ? 'key' : 'pop');
    paint();
    if (!quiet) { if (single.pick) lift(single.pick.g, 1); shell.say(`Elegida: zona ${map.zones.indexOf(zoneOf(n)) + 1}. Pulsa Comprobar.`); }
    if (!same) o.onChange?.(picked);
  }
  function tap(x, y, type) {
    if (!active()) return;
    frame.classList.remove('has-cursor');
    const { zone, zoom } = readTouch(map, x, y, scale, { precise: type === 'mouse', canZoom: view.zoom < 9.9 });
    hideBubble();
    if (zone !== null) pick(zone); else paint();
    if (zoom <= 1) { if (zone === null) ripple(x, y); return; }
    sfx.play('whoosh');
    go(zoomAround(map, view.zoom * zoom, x, y, (x - view.x) / view.w, (y - view.y) / view.h));   // lo tocado no se va de debajo del dedo
    say(zone === null ? 'Toca otra vez' : o.many ? '¿Es esta? Si no, tócala otra vez' : '¿Es esta? Si no, toca otra');
    if (zone === null) shell.say('El mapa se ha acercado. Toca otra vez.');
  }
  /** En el mar no pasa nada: una onda pequeña dice que el toque ha llegado. */
  function ripple(x, y) {
    if (reducedMotion()) return;
    const [left, top] = toFrame(x, y), wave = h('i.tmap__wave', { style: { left: `${left}px`, top: `${top}px` } });
    layer.append(wave);
    animate(wave, [{ opacity: .7, transform: 'scale(.2)' }, { opacity: 0, transform: 'scale(1)' }], { duration: 480, easing: 'out' }).finished.then(() => wave.remove());
  }

  /* ---------- dedo y ratón ---------- */
  const fingers = new Map();
  let gesture = null;                                      // { x, y, view, moved, gap }
  const spot = (ev) => { const r = frame.getBoundingClientRect(); return { x: ev.clientX - r.left - frame.clientLeft, y: ev.clientY - r.top - frame.clientTop }; };
  const onMap = ({ x, y }) => [view.x + x / scale, view.y + y / scale];
  function startGesture() {
    const [a, b] = [...fingers.values()];
    const mid = b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : a;
    gesture = { ...mid, view, at: onMap(mid), gap: b ? Math.hypot(a.x - b.x, a.y - b.y) : 0, moved: gesture?.moved || !!b };
  }
  function movePointer(ev) {
    if (!map) return;
    if (!fingers.has(ev.pointerId)) {
      if (ev.pointerType !== 'mouse' || !active() || ev.buttons) return;
      const [x, y] = onMap(spot(ev)), { zone } = readTouch(map, x, y, scale, { precise: true, canZoom: false });
      if (zone === hot) return;
      hot = zone; frame.classList.toggle('is-over', zone !== null);
      if (zone !== null && zone !== picked) sfx.play('hover');
      paint();
      return;
    }
    fingers.set(ev.pointerId, spot(ev));
    const [a, b] = [...fingers.values()], mid = b ? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : a;
    if (!gesture.moved && Math.hypot(mid.x - gesture.x, mid.y - gesture.y) > (SLOP[ev.pointerType] ?? 10)) gesture.moved = true;
    if (!gesture.moved || (view.zoom === 1 && !b)) return;
    cancelAnimationFrame(moving);
    const zoom = b && gesture.gap ? gesture.view.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / gesture.gap) : gesture.view.zoom;
    show(zoomAround(map, zoom, ...gesture.at, mid.x / frame.clientWidth, mid.y / frame.clientHeight));
    frame.classList.add('is-dragging');
  }
  function endPointer(ev, isTap) {
    if (!fingers.has(ev.pointerId)) return;
    const at = fingers.get(ev.pointerId), last = fingers.size === 1, moved = gesture?.moved;
    fingers.delete(ev.pointerId);
    if (!last) { startGesture(); gesture.moved = true; return; }
    gesture = null; frame.classList.remove('is-dragging');
    if (moved) { if (map) { if (view.zoom < 1.08) show(wholeView(map)); settle(); } return; }
    if (isTap && map) tap(...onMap(at), ev.pointerType);
  }
  if (!o.readOnly) {
    frame.addEventListener('pointerdown', (ev) => {
      if (!map || (ev.pointerType === 'mouse' && ev.button !== 0) || ev.target.closest?.('button')) return;
      fingers.set(ev.pointerId, spot(ev)); startGesture();
      try { frame.setPointerCapture(ev.pointerId); } catch { /* el dedo ya no está */ }
    });
    frame.addEventListener('pointermove', movePointer);
    frame.addEventListener('pointerup', (ev) => endPointer(ev, true));
    frame.addEventListener('pointercancel', (ev) => endPointer(ev, false));
    frame.addEventListener('pointerleave', () => { if (hot !== null && !fingers.size) { hot = null; frame.classList.remove('is-over'); paint(); } });
    frame.addEventListener('wheel', (ev) => {
      const page = el.closest('.via-q__cuerpo') ?? document.scrollingElement;      // lo que se desplaza: en el tablero, el panel de la pregunta
      if (!map || (view.zoom === 1 && (ev.deltaY > 0 || (!ev.ctrlKey && page.scrollHeight > page.clientHeight + 2)))) return;
      ev.preventDefault(); cancelAnimationFrame(moving);
      const at = spot(ev);
      show(zoomAround(map, view.zoom * Math.exp(-Math.max(-60, Math.min(60, ev.deltaY)) / 160), ...onMap(at), at.x / frame.clientWidth, at.y / frame.clientHeight));
      settle();
    }, { passive: false });
    // el toque doble de un lector de pantalla llega como un clic sin puntero
    frame.addEventListener('click', (ev) => { if (ev.detail === 0 && !ev.pointerType && !ev.target.closest('button')) pick(cursor ?? middleZone(map)); });
  }

  /* ---------- teclado ---------- */
  function moveTo(n) {
    const zone = zoneOf(n);
    if (!zone) return;
    cursor = n; frame.classList.add('has-cursor');
    if (!isInView(view, zone.x, zone.y, 0.12)) go(viewAt(map, view.zoom, zone.x, zone.y), 260);
    paint(); sfx.play('tick');
    shell.say(o.many ? `${nameOf(n)}${picks.has(n) ? ', marcada' : ''}. ${sayZone(map, n)}.` : `${sayZone(map, n)}${n === picked ? '. Es la que has elegido' : ''}.`);
  }
  const step = (by) => { const at = map.zones.findIndex((zone) => zone.n === cursor); moveTo(map.zones[at < 0 ? 0 : Math.min(map.zones.length - 1, Math.max(0, at + by))].n); };
  /** @returns {boolean} si la tecla era para el mapa */
  function press(key) {
    if (!map) return false;
    if (key === '+') { zoomBy(1.8); return true; }
    if (key === '-') { zoomBy(1 / 1.8); return true; }
    if (key === '0') { go(wholeView(map)); return true; }
    if (!active()) return false;
    const way = DIRECTIONS.indexOf(key);
    if (way >= 0) {
      if (cursor === null) { moveTo(middleZone(map, view)); return true; }
      if (!frame.classList.contains('has-cursor')) { moveTo(cursor); if (picked === null) return true; }
      const next = zoneOf(cursor).to[way];
      if (next) moveTo(next); else { sfx.play('error'); shell.say('Por ahí no hay nada más.'); if (single.cursor) fx.wiggle(single.cursor.g); }
      return true;
    }
    if (key === 'PageDown' || key === 'PageUp') { step(key === 'PageDown' ? 1 : -1); return true; }
    if (key === 'Home' || key === 'End') { moveTo(map.zones.at(key === 'Home' ? 0 : -1).n); return true; }
    if (key === 'Enter' || key === ' ') {
      if (!o.many && picked !== null && (cursor === picked || !frame.classList.contains('has-cursor'))) el.check();
      else pick(cursor ?? middleZone(map, view));
      return true;
    }
    return false;
  }
  if (!o.readOnly) {
    frame.addEventListener('keydown', (ev) => {
      if (ev.target !== frame || ev.ctrlKey || ev.metaKey || ev.altKey || (ev.repeat && ['Enter', ' '].includes(ev.key))) return;
      if (press(ev.key)) { ev.preventDefault(); ev.stopPropagation(); }
    });
    frame.addEventListener('focus', () => {
      if (!active() || !frame.matches(':focus-visible')) return;
      cursor ??= picked ?? middleZone(map, view); frame.classList.add('has-cursor'); paint();
      shell.say(`${pinText(map, q.map.pin)} ${sayZone(map, cursor)}.`.trim());
    });
    frame.addEventListener('blur', () => { frame.classList.remove('has-cursor'); if (map) paint(); });
    if (o.keys !== false) listenKeys(el, (key) => {
      const busy = document.activeElement?.closest?.('button, a, input, [role="radio"], .tmap');
      if (busy || !active()) return false;
      if (key === 'Enter') { if (!el.complete) return false; el.check(); return true; }
      if (!DIRECTIONS.includes(key)) return false;
      const shown = frame.classList.contains('has-cursor');
      frame.focus({ preventScroll: true });
      return (!shown && frame.classList.contains('has-cursor')) || press(key);      // la primera flecha solo enseña dónde se empieza
    });
  }

  /* ---------- cargar ---------- */
  function build(loaded) {
    map = loaded; nameCheck(); view = wholeView(map); cursor = null; hot = null;
    for (const kind of Object.keys(single)) single[kind] = null;
    art2d = drawMap(map);
    frame.querySelector('.tmap__svg')?.remove(); frame.prepend(art2d.svg);
    state.replaceChildren(); frame.classList.remove('is-loading', 'is-broken');
    clearMarks();
    const { pin } = q.map;
    frame.setAttribute('role', o.readOnly ? 'img' : 'application');
    frame.setAttribute('aria-label', o.readOnly ? `${map.alt} ${pinText(map, pin)}`.trim() : map.alt);
    if (!o.readOnly) { frame.setAttribute('aria-roledescription', 'mapa'); frame.setAttribute('aria-describedby', about.id); frame.tabIndex = 0; }
    about.textContent = `${pinText(map, pin)} Muévete con las flechas. ${o.many ? 'Con Intro marcas la zona o la quitas.' : 'Con Intro eliges la zona y, si lo pulsas otra vez, compruebas.'}`.trim();
    if (pin) addMark(pin.x, pin.y, Here(pin.look), { cls: 'tmark--here', up: 17, side: 17, tag: { kind: 'here', nodes: 'Estás aquí' }, must: true }).pin = true;
    show(view); settle();
    if (picked !== null && !zoneOf(picked)) picked = null;
    for (const n of picks.keys()) if (zoneOf(n)) picks.set(n, null); else picks.delete(n);      // el dibujo es nuevo
    paint();
    if (animateIn && frame.isConnected && !reducedMotion()) animate(art2d.svg, [{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'spring', fill: 'backwards' });
    if (revealed) paintReveal(revealed);
  }
  function broken(text, retry) {
    tools.classList.add('is-off'); nameCheck(); paint();
    frame.classList.remove('is-loading'); frame.classList.add('is-broken');
    for (const name of ['role', 'aria-roledescription', 'aria-label', 'aria-describedby', 'tabindex']) frame.removeAttribute(name);
    state.replaceChildren(h('p', { role: 'status' }, text), retry ? h('button', { type: 'button', class: 'btn btn--info btn--md', 'on:click': () => { sfx.play('click'); load(); } }, h('span.btn__face', h('span.btn__label', 'Probar otra vez'))) : '');
  }
  function load() {
    const mine = turn += 1, { src } = q.map ?? {};
    const now = mapNow(src);
    if (now) { build(now); return; }
    map = null; art2d = null; frame.querySelector('.tmap__svg')?.remove(); clearMarks();
    tools.classList.add('is-off');
    if (!src) { broken('Este mapa ya no está. Puedes pasar a la siguiente.', false); return; }
    frame.classList.add('is-loading'); frame.classList.remove('is-broken');
    state.replaceChildren(h('i.tmap__spin', { aria: { hidden: 'true' } }), h('p', { role: 'status' }, 'Desplegando el mapa…'));
    loadMap(src).then((loaded) => { if (mine === turn) build(loaded); }, () => { if (mine === turn) { tries += 1; broken(tries < 2 || o.readOnly ? 'No se ha podido cargar el mapa' : 'El mapa no llega. Prueba otra vez o pasa a la siguiente.', true); } });
  }

  /* ---------- corregir ---------- */
  function paintReveal({ correct, chosen, texts, votes, animate: anim }) {
    const good = correct.map(zoneOf).filter(Boolean), bad = chosen !== null && !correct.includes(chosen) ? zoneOf(chosen) : null, hit = correct.includes(chosen);
    const moves = anim && frame.isConnected && !reducedMotion();
    hot = null; cursor = null; frame.classList.remove('has-cursor', 'is-over'); hideBubble();
    clearMarks((mark) => mark.pin); paint();
    for (const zone of good) art2d.lift.append(zoneShape(zone, 'ok'));
    if (bad) art2d.lift.append(zoneShape(bad, 'bad'));
    const count = (n) => (votes ? h('span.tmark__count', String(votes[n] ?? 0)) : null);
    const named = (n, kind) => (texts[n] ? { kind, nodes: [kind === 'votes' ? null : glyph(kind === 'ok' ? 'check' : 'cross'), count(n), h('b', capital(texts[n]))] } : null);
    // la brújula va a la buena más cercana a lo que se ha tocado
    const from = bad ?? (chosen === null && q.map.pin ? q.map.pin : null);
    const main = hit ? zoneOf(chosen) : votes ? null : [...good].sort((a, b) => (from ? Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y) : 0))[0];
    const all = [...good, bad].filter(Boolean), away = view.zoom > 1 && !all.every((zone) => isInView(view, zone.x, zone.y, 0.1));
    const closer = bad && main && !votes && (away || view.zoom === 1) && frame.clientWidth < 640 ? closerLook(map, bad, main, frame.clientWidth / map.w) : null;
    const grown = frame.clientWidth / map.w * (closer?.zoom ?? (away ? 1 : view.zoom));      // píxeles por unidad cuando el mapa se pare
    if (bad) {                                             // su nombre, al lado: lleva su ✗ y no tapa las rayas
      const room = Math.min(46, Math.max(12, (bad.line ? 8 : bad.r) * grown));
      addMark(bad.x, bad.y, Dot('bad'), { cls: 'tmark--dot', up: room, side: room, down: room, tag: named(chosen, 'bad'), must: true });
    }
    // en la pizarra, el nombre y los votos de la buena van a su lado si es pequeña, no encima: Islandia o el volcán tienen que verse
    const beside = (zone) => { const room = (zone.line ? 8 : Math.max(zone.r, zone.ring ?? 0)) * grown; return room < 90 ? { up: room, side: room, down: room } : { down: 0 }; };
    let star = null;
    const size = Number(frame.style.getPropertyValue('--mk')) || 1;
    for (const zone of [...good].sort((a, b) => (b === main) - (a === main))) {
      const first = zone === main, few = good.length <= 6;
      const mark = addMark(zone.x, zone.y, first ? (hit ? Flag() : Compass()) : votes ? Votes(votes[zone.n] ?? 0, true) : Dot('ok'),
        { cls: first ? (hit ? 'tmark--flag' : 'tmark--compass') : 'tmark--dot', up: first ? 62 * size : 0, side: first ? (hit ? 10 : 24) * size : 0, right: first ? (hit ? 46 : 24) * size : 0, down: first ? 2 : 0, ...(votes && beside(zone)), tag: few || first ? named(zone.n, 'ok') : null, must: first || good.length === 1 });
      if (first) star = mark;
    }
    if (votes) for (const [n, many] of Object.entries(votes).sort((a, b) => b[1] - a[1])) { const zone = zoneOf(Number(n)); if (zone && many && !correct.includes(zone.n)) addMark(zone.x, zone.y, Votes(many, false), { cls: 'tmark--dot', down: 0, tag: named(n, 'votes') }); }
    if (closer) go(closer, moves ? 520 : 0); else if (away) go(wholeView(map), moves ? 420 : 0); else { placeMarks(); settle(); }
    verdict.textContent = votes ? '' : inWords(revealed);
    verdict.className = `tmap__verdict ${hit ? 'is-ok' : bad ? 'is-bad' : ''}`; verdict.hidden = !verdict.textContent;
    if (star && !votes) setTimeout(() => bringIn(star), moves ? 700 : 60);
    if (!moves || !star) { if (moves) layer.querySelectorAll('.tmark--dot > *').forEach((node, i) => animate(node, [{ transform: 'scale(0)' }, { transform: 'none' }], { duration: 380, delay: 60 * i, easing: 'spring', fill: 'backwards' })); return; }
    const node = star.el.firstChild, tag = tags.find((item) => item.mark === star)?.el.firstElementChild?.parentElement;
    if (hit) {
      animate(node, [{ opacity: 0, transform: 'translateY(-70px) rotate(-14deg)' }, { opacity: 1, transform: 'translateY(0) scale(1.1, .82)', offset: .5 }, { transform: 'translateY(0) scale(.95, 1.08)', offset: .7 }, { opacity: 1, transform: 'none' }], { duration: 620, easing: 'ease-in', fill: 'backwards' });
      setTimeout(() => { if (star.el.isConnected && star.seen) { particles.ring(star.el, { color: '#6FE9A6', radius: 90, width: 6 }); particles.sparks(star.el, { color: '#6FE9A6', count: 18, power: 1.1 }); } }, 310);
    } else if (from) {
      const dx = (from.x - main.x) * grown, dy = (from.y - main.y) * grown, high = Math.min(90, 26 + Math.hypot(dx, dy) * .3);
      const path = Array.from({ length: 13 }, (_, i) => { const t = i / 12; return { transform: `translate(${(dx * (1 - t)).toFixed(1)}px, ${(dy * (1 - t) - Math.sin(t * Math.PI) * high).toFixed(1)}px)` }; });
      animate(node, path, { duration: 760, delay: 260, easing: 'ease-in-out', fill: 'backwards' });
      animate(node.querySelector('.tmark__needle'), [{ transform: 'rotate(-540deg)' }, { transform: 'rotate(24deg)', offset: .8 }, { transform: 'rotate(-10deg)', offset: .9 }, { transform: 'none' }], { duration: 1300, delay: 260, easing: 'ease-out', fill: 'backwards' });
      setTimeout(() => { if (star.el.isConnected && star.seen) particles.ring(star.el, { color: '#6FE9A6', radius: 80, width: 5 }); }, 1010);
    } else fx.popIn(node);
    if (tag) animate(tag, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: hit ? 380 : 900, fill: 'backwards' });
    if (from && !hit) {
      const bend = Math.hypot(from.x - main.x, from.y - main.y) * .28, d = `M${from.x},${from.y}Q${(from.x + main.x) / 2},${(from.y + main.y) / 2 - bend} ${main.x},${main.y}`;
      const trail = s('g', { class: 'tmap__trail' }, s('path', { d }), s('path', { d }));
      art2d.top.append(trail);
      animate(trail, [{ opacity: 0 }, { opacity: 1 }], { duration: 300, delay: 700, fill: 'backwards' });
    }
    if (single.pick) lift(single.pick.g);
  }
  /** Con letra grande en un móvil bajo la explicación empuja el mapa: si la buena queda detrás de «Siguiente», se baja lo justo para verla. */
  function bringIn(mark) {
    if (!mark.el.isConnected || o.readOnly) return;
    const foot = el.closest('.gplay')?.querySelector('.gplay__bottom'), edge = foot && getComputedStyle(foot).position === 'sticky' ? foot.getBoundingClientRect().top : window.innerHeight;
    const panel = el.closest('.via-q__cuerpo'), over = mark.el.getBoundingClientRect().top + 34 - (panel ? panel.getBoundingClientRect().bottom - 30 : edge);
    if (over > 0) (panel ?? window).scrollBy({ top: Math.ceil(over), behavior: reducedMotion() ? 'auto' : 'smooth' });
  }
  /** La frase con los nombres. Si no han llegado (la ficha de un alumno solo trae la respuesta), la nota de quien lo pinta. */
  const inWords = ({ correct, chosen, texts, note, who }) => (correct.some((n) => texts[n]) ? verdictText(texts, correct, chosen).replace(/^Has /, who ? `${who} ha ` : '$&') : note ?? '');
  const Votes = (n, right) => h('span', { class: ['tmark__votes', { 'is-ok': right }] }, right ? glyph('check') : null, h('b', String(n)));

  /* ---------- métodos ---------- */
  el.setQuestion = (next, { animate: anim = o.animateIn !== false, value = null } = {}) => {
    q = next.map ? next : { ...next, map: { src: null, w: 4, h: 3, pin: null } };
    cancelAnimationFrame(moving); fingers.clear(); gesture = null; hideBubble();
    picks.clear(); if (o.many) for (const n of value ?? []) picks.set(n, null);
    picked = !o.many && Number.isInteger(value) ? value : null; cursor = null; hot = null; locked = false; revealed = null; animateIn = anim;
    el.classList.remove('is-revealed', 'is-locked');
    frame.classList.remove('has-cursor', 'is-zoomed', 'is-over');
    tries = 0;
    body.style.setProperty('--map-ar', (q.map.w / q.map.h || 4 / 3).toFixed(4));
    verdict.hidden = true; verdict.textContent = '';
    shell.actions.hidden = !!o.readOnly || !!o.many; shell.sent(false); shell.paintHint();
    load(); nameCheck(); paint();
    return el;
  };
  el.value = () => (o.many ? [...picks.keys()] : picked);
  el.setValue = (v) => {
    if (o.many) {
      const next = new Set(v);
      for (const [n, node] of picks) if (!next.has(n)) { node?.remove(); picks.delete(n); }
      for (const n of next) if (!picks.has(n) && (!map || zoneOf(n))) picks.set(n, null);
      paint(); return el;
    } picked = Number.isInteger(v) && (!map || zoneOf(v)) ? v : null; paint(); return el; };
  el.reset = () => { if (revealed) return el; locked = false; el.classList.remove('is-locked'); shell.sent(false); el.setValue(null); if (map) go(wholeView(map)); o.onChange?.(null); return el; };
  el.check = () => {
    if (o.readOnly || locked || revealed) return el;
    if (!el.complete) { nudge([frame], shell, map ? 'Toca un sitio del mapa.' : 'Espera un momento: falta el mapa.'); if (map) say('Toca un sitio del mapa', 'hand'); return el; }
    el.lock(); shell.sent(true); shell.learned();
    if (o.sound !== false) sfx.play('click');
    o.onSelect?.(el.value());
    return el;
  };
  el.lock = () => { locked = true; hot = null; el.classList.add('is-locked'); frame.classList.remove('has-cursor', 'is-over'); paint(); return el; };
  el.unlock = () => { if (revealed) return el; locked = false; el.classList.remove('is-locked'); shell.sent(false); paint(); return el; };
  /** Lleva la vista a una zona elegida fuera del mapa (de la lista de nombres), acercándose si es pequeña. */
  el.lookAt = (n) => {
    const zone = zoneOf(n);
    if (!zone) return el;
    const size = Math.max(zone.r, zone.ring ?? 0) * (frame.clientWidth / map.w), zoom = Math.max(view.zoom, size < 9 ? 3 : 1);
    if (zoom > view.zoom || !isInView(view, zone.x, zone.y, 0.08)) go(viewAt(map, zoom, zone.x, zone.y), 380);
    return el;
  };
  /** Corrección: `correct` = zonas que valían, `texts` = sus nombres y el de la tocada, `votes` = cuántos han tocado cada una (pizarra). */
  el.reveal = ({ correct, chosen, texts = null, votes = null, note = null, who = null, animate: anim = true, sound = false } = {}) => {
    const given = chosen === undefined ? el.value() : chosen;
    locked = true; el.classList.add('is-locked', 'is-revealed');
    shell.sent(false); shell.actions.hidden = true; shell.hint.hidden = true;
    revealed = { correct: [correct ?? []].flat(), chosen: given, texts: texts ?? q.names ?? {}, votes, note, who, animate: anim };
    if (map) paintReveal(revealed);
    if (sound) sfx.play(revealed.correct.includes(given) ? 'correct' : given === null ? 'timeUp' : 'wrong');
    shell.say(votes ? '' : inWords(revealed));
    return el;
  };
  Object.defineProperties(el, {
    complete: { get: () => canSkip() || (picked !== null && !!map) },
    checkBtn: { value: shell.checkBtn }, actions: { value: shell.actions }, frame: { value: frame }, map: { get: () => map }, view: { get: () => view },
  });
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => { if (map && frame.clientWidth) { show(view); settle(); } }).observe(frame);
  if (o.question) el.setQuestion(o.question);
  return el;
}

/* ------------------------------------------------------------------ */
/* En pequeño                                                          */
/* ------------------------------------------------------------------ */
/** El mapa a pantalla grande con su corrección, sin tocar. */
function openMap(q, o) {
  const board = MapBoard({ readOnly: true, animateIn: false, question: q });
  board.reveal({ correct: o.correct ?? [], chosen: o.chosen ?? null, texts: o.names ?? {}, note: o.note, animate: false });
  return openViewer({ ariaLabel: q.q ?? 'Mapa', class: 'modal--map', content: [q.q ? h('p.modal-map__q', q.q) : null, board] });
}

/**
 * Miniatura del mapa con la zona buena en verde y, si se da, la que se tocó en rojo.
 * @param {object} q la pregunta, con `map: { src, w, h, pin }`
 * @param {{ correct?: number[], chosen?: number|null, names?: object, size?: 'xs'|'sm'|'md'|'lg', zoom?: boolean, note?: string, class? }} o `zoom`: es un botón que lo abre en grande
 *        `note`: qué se lee debajo, en grande, si no se saben los nombres
 */
export function MapThumb(q, o = {}) {
  const ref = q.map ?? {}, correct = [o.correct ?? []].flat(), chosen = o.chosen ?? null;
  const zoom = !!o.zoom && !!ref.src;
  const el = h(zoom ? 'button' : 'span', { type: zoom ? 'button' : null, title: zoom ? 'Ampliar' : null, class: ['mapthumb', `mapthumb--${o.size ?? 'sm'}`, { 'mapthumb--zoom': zoom }, o.class], style: { '--map-ar': (ref.w / ref.h || 4 / 3).toFixed(4) },
    aria: zoom ? { label: 'Ver el mapa en grande' } : { hidden: 'true' }, 'on:click': zoom ? (ev) => { ev.stopPropagation(); ev.preventDefault(); openMap(q, o); } : null });
  if (!ref.src) { el.append(h('span.mapthumb__none', glyph('info'))); return el; }
  const draw = (map) => {
    const { svg, lift, top } = drawMap(map);
    for (const [n, kind] of [...correct.map((zone) => [zone, 'ok']), ...(chosen !== null && !correct.includes(chosen) ? [[chosen, 'bad']] : [])]) {
      const zone = map.byNumber.get(n);
      if (!zone) continue;
      lift.append(zoneShape(zone, kind));
      if (!zone.line && zone.r < map.w * .045) top.append(s('circle', { class: `mapthumb__find is-${kind}`, cx: zone.x, cy: zone.y, r: map.w * .06 }));
    }
    if (ref.pin) top.append(s('circle', { class: 'mapthumb__pin', cx: ref.pin.x, cy: ref.pin.y, r: map.w * .022 }));
    svg.style.setProperty('--u', (map.w / 160).toFixed(2));
    el.replaceChildren(svg);
  };
  const now = mapNow(ref.src);
  if (now) { draw(now); return el; }
  const load = () => loadMap(ref.src).then(draw, () => el.replaceChildren(h('span.mapthumb__none', glyph('info'))));
  if (typeof IntersectionObserver !== 'function') { load(); return el; }
  const seen = new IntersectionObserver((entries) => { if (entries.some((entry) => entry.isIntersecting)) { seen.disconnect(); load(); } }, { rootMargin: '300px' });
  seen.observe(el);
  return el;
}

/** El enunciado con la miniatura de su mapa al lado, si la pregunta es de tocar (como withThumb con las imágenes). */
export const withMap = (node, q, o = {}) => (q?.t === 'tap' && q.map ? h('div.picrow', MapThumb(q, { zoom: true, ...o }), node) : node);
