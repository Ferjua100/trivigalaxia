// Clásicos · DIBUJA Y ADIVINA: dibujar. La hoja y los útiles, para el dedo, el lápiz, el ratón y el teclado (docs/DIBUJA.md).
//
//   mountLienzo(host, { log, send, fill, shapes, colors, more, sound }) → {
//     el, drawing                el elemento · el dibujo (tinta.js)
//     set({ locked })            quieto: sin útiles y sin poder dibujar (en pausa, se acabó el tiempo, le han quitado el lápiz)
//     load(log)                  lo que dice el servidor, cuando no cuadra con lo de aquí
//     undo() · clear() · flush() deshacer · hoja nueva · manda ya lo que quede
//     destroy()
//   }
//     host      un hueco con alto y ancho: la hoja se hace lo más grande que quepa y los útiles se ponen debajo o a los lados, según la forma del hueco
//     send(d, at)   letras nuevas del registro, desde la letra `at`, por lotes: uno cada 125 ms como mucho. Las manda red.js
//     fill · shapes   con cubo (sí) · qué formas: ['recta', 'redondel'], una sola o ninguna · colors  los números de los colores que se dan (todos). Con uno solo no hay paleta
//     more     otros colores, con «Más»: salen en el sitio de los primeros, y así la hoja no cambia de tamaño. Para quien empieza, menos botones a la vez
//     sound(name)  'util' · 'color' · 'grosor' · 'cubo' · 'deshacer' · 'hoja'
//   hasMouse() · setHasMouse(sí o no)   lo de «Tengo ratón», por si también se pregunta en otra pantalla
//
// LA MANO. Se pinta al momento lo mismo que verán los demás: cada punto se escribe en el registro y se pinta desde ahí (pintor.js); de lo último escrito a la
// punta del dedo va un trocito por encima. Dibuja UN dedo. Si se apoya la mano, o caen dos dedos a la vez, manda el que se mueve: un toque que aún no se ha
// movido no se le enseña a nadie, y se quita solo en cuanto otro empieza a dibujar. Con un lápiz de tableta, los dedos no pintan.
// La línea recta y el círculo se ven mientras se colocan, y se escriben de una vez al soltar (formas.js).
//
// EL PANEL TÁCTIL de un portátil, que es lo que hay en clase, y el ratón. Un clic apoya el lápiz, se mueve el dedo sin mantener nada pulsado y otro clic lo levanta.
// Arrastrar con el botón pulsado vale a la vez: si se mueve pulsado, es un trazo de los de siempre. Dos clics en el mismo sitio, un punto. Al salir de la hoja, el lápiz
// se levanta solo. Lo que decide es si ha habido movimiento, no lo que tarda: hay botones duros, y un «toque y arrastre» del sistema llega como un segundo clic que
// arrastra, así que ese no levanta nada. Vale cualquiera de los dos botones, que un toque con dos dedos es el derecho. Con «Tengo ratón», un botón que se recuerda en
// ese ordenador, un clic es solo un punto; la línea y el círculo se pueden hacer siempre de las dos maneras.
// Lo que más pasa es irse a por otro color sin haber levantado el lápiz, y que quede una raya de más. Por eso, en un trazo hecho así, Deshacer no lo quita entero a la
// primera: vuelve a donde se paró el dedo por última vez (`stops`).
//
// EL TECLADO. Con la hoja elegida (Tab): las flechas mueven, y Espacio o Intro apoyan y levantan. Atajos: L, R, C, B y G, los útiles; 1, 2 y 3, los grosores; Z, deshacer.
// Son de tocar y soltar: nada pide tener una tecla pulsada mientras se mueve el dedo, que muchos portátiles apagan el panel mientras se escribe.
// Mientras se dibuja con la mano, el Espacio y el Intro se dejan pasar, para que la pantalla los use en otra cosa.
import { h, on, useCss } from '/js/core/dom.js';
import { toolEl } from '/js/art/clasicos/dibuja-utiles.js';
import { leaked } from '/shared/clasicos/dibuja/relleno.js';
import { COLORS, ERASER, LIMITS, RUBBERS, SHEET, SIZES, createWriter, isBlank } from '/shared/clasicos/dibuja/tinta.js';
import { shapePoints } from './formas.js';
import { createPaper } from './pintor.js';
import { createPulse } from './pulso.js';

const BATCH_MS = 125;
/** Lo que hay que mover el dedo, en puntos de pantalla, para que sea un trazo y no una mano apoyada. */
const SURE_PX = 6;
/** Un toque así de ancho no es un dedo. */
const PALM_PX = 64;
/** Con un lápiz de tableta, lo que se espera sin hacer caso a los dedos después de levantarlo. */
const PEN_MS = 900;
/** Lo que puede moverse la mano entre tocar y soltar para que siga siendo un toque; con el ratón, además, si ha sido así de rápido. Sin llegar a SURE_PX, siempre lo es. */
const TAP_PX = 14, CLICK_MS = 260;
/** Un clic y, antes de esto y en el mismo sitio, otro que arrastra: es el «toque y arrastre» del panel táctil. */
const AGAIN_MS = 500;
/** Si la hoja se mueve en la pantalla con la mano puesta, hasta aquí se sigue dibujando desde donde está la mano; más es que se ha girado el móvil. */
const SLID_PX = 60;
const NOTE_MS = 1500;
/** El color elegido sale un poco más grande y con un aro: que no se corte en el borde. */
const RING = 14;
const SIZE_NAMES = ['Fino', 'Mediano', 'Gordo'], TOOL_NAMES = { lapiz: 'Lápiz', recta: 'Línea recta', redondel: 'Círculo', cubo: 'Cubo para rellenar', goma: 'Goma de borrar' };
const TOOL_NOTES = { ...TOOL_NAMES, recta: 'Línea recta: de punta a punta', redondel: 'Círculo: del centro hacia fuera', cubo: 'Toca un hueco y se rellena' };
const TOOL_KEYS = { l: 'lapiz', r: 'recta', c: 'redondel', b: 'cubo', g: 'goma' }, keyOf = (id) => Object.keys(TOOL_KEYS).find((key) => TOOL_KEYS[key] === id).toUpperCase();
/** Con el lápiz apoyado sin pulsar nada, lo que tiene que estarse quieto el dedo para que Deshacer pueda volver ahí, lo que tiene que haber dibujado entre medias y cuántas veces se puede. */
const STOP_MS = 180, STOP_FAR = 40, STOPS = 2;
/** Con el lápiz apoyado sin pulsar nada: cómo se levanta. Se dice las primeras veces y, siempre, si el dedo se queda quieto (STILL_MS); no se quita hasta que se levanta. */
const LOOSE_NOTES = { lapiz: 'Pintando. Otro clic para parar', goma: 'Borrando. Otro clic para parar', recta: 'Otro clic donde acabe la línea', redondel: 'Otro clic para dejarlo así' }, TEACH = 2, STILL_MS = 1200;
const LEFT_NOTE = '¿Se ha colado una raya? Pulsa Deshacer', HOLE_NOTE = 'Se ha salido el color: hay un hueco abierto. Pulsa Deshacer', CLICKS_NOTE = 'Un clic para pintar, y otro para parar', MOUSE_NOTE = 'Mantén pulsado el botón para pintar';

/** «Tengo ratón» es del ordenador, no de quien juega. Si no se dice nada, se cuenta con el panel táctil de un portátil. */
const MOUSE_KEY = 'tg:clasicos:dibuja:raton';
export const hasMouse = () => { try { return localStorage.getItem(MOUSE_KEY) === '1'; } catch { return false; } };
export function setHasMouse(yes) { try { localStorage.setItem(MOUSE_KEY, yes ? '1' : '0'); } catch { /* modo privado: vale para esta partida */ } }

export function mountLienzo(host, { log = '', send = () => {}, fill = true, shapes = ['recta', 'redondel'], colors = COLORS.map((_, i) => i), more = [], sound = () => {} } = {}) {
  void useCss('/css/views/dibuja-lienzo.css');
  const paper = createPaper({ log }), writer = createWriter(), offs = [];
  let tool = 'lapiz', color = colors[0], size = 1, locked = false, dead = false, others = false;      // others: a la vista, los de «Más»
  /** ¿Hay un puntero, sea de ratón o de panel táctil? Se nota al verlo moverse, aunque el aparato no lo diga. Y si un clic deja el lápiz apoyado. */
  let mouse = window.matchMedia?.('(any-hover: hover) and (any-pointer: fine)').matches ?? false, clicks = !hasMouse();

  /* ═════════ mandar ═════════ */

  const DRY = 'Se ha acabado la tinta de este dibujo';
  let out = '', timer = 0, sentAt = -1e9;
  /** Queda poco sitio: no se empieza nada más, y lo que queda es para poder deshacer. */
  const dry = () => { const { length, orders, fills } = paper.drawing.pen; return length > LIMITS.log - 1000 || orders > LIMITS.orders - 100 || (tool === 'cubo' && fills >= LIMITS.fills); };
  /** Añade letras al registro, las pinta y las deja listas para mandar. */
  function put(d) {
    if (!d) return true;
    const got = paper.add(d);
    if (got.error) { hand = null; paper.tail([]); note(DRY); return false; }
    paper.reveal(Infinity);
    out += d;
    plan();
    return true;
  }
  function plan() { if (!timer) timer = setTimeout(flush, Math.max(0, sentAt + BATCH_MS - performance.now())); }
  function flush() {
    clearTimeout(timer); timer = 0;
    const { pulse, sure } = hand ?? {};
    if (pulse && !sure) return;                              // puede ser la palma: se espera a que se mueva o se levante
    if (pulse) for (const [x, y] of pulse.now()) out += writeQuiet(x, y);
    if (out) { send(out, paper.drawing.log.length - out.length); out = ''; sentAt = performance.now(); }
    if (pulse) timer = setTimeout(flush, BATCH_MS);
  }
  function writeQuiet(x, y) {
    const d = writer.point(x, y);
    if (!d || paper.add(d).error) return '';
    paper.reveal(Infinity); paper.tail(hand.pulse.tail);
    return d;
  }

  /* ═════════ la mano ═════════ */

  /**
   * Quien dibuja ahora: { id, kind, x0, y0, ms, perPixel, sure, loose } y, además, `pulse` si es a mano o `shape` si es una forma: dónde está ahora la otra punta.
   * `sure`: ya se sabe que es un trazo · `loose`: el lápiz se ha quedado apoyado con un clic, el último en `click`; y si se está haciendo otro, va en `press`. Con el lápiz
   * así, además: por dónde va y a qué hora (`at`), cuánto lleva recorrido (`far`) y dónde se ha parado (`stops`: cuántos números de `pts` había, y el sitio).
   */
  let hand = null, penAt = -1e9, greeted = false;
  const taught = {};
  const resting = new Set();                                 // dedos apoyados a los que no se hace caso hasta que se levanten

  /** ¿Está (x, y) a más de `px` puntos de pantalla de `from`? */
  const gone = (from, x, y, px, k) => Math.abs(x - from.x) + Math.abs(y - from.y) > px * k;
  const place = () => paper.el.getBoundingClientRect();
  const spot = (e, box = place()) => { const k = SHEET.w / box.width; return [(e.clientX - box.left) * k, (e.clientY - box.top) * k, k]; };
  function start(id, kind, x, y, ms, perPixel) {
    closeAsk();
    if (dry()) { note(DRY); return; }
    hand = { id, kind, x0: x, y0: y, ms, perPixel, sure: false, loose: false, box: place() };
    if (tool === 'recta' || tool === 'redondel') { hand.shape = [x, y]; return; }
    hand.pulse = createPulse({ perPixel, mouse: kind === 'mouse' });
    hand.pulse.down(x, y, ms);
    if (!put(writer.begin(tool === 'goma' ? ERASER : color, size, x, y))) hand = null;
  }
  const shapeNow = () => shapePoints(tool, hand.x0, hand.y0, ...hand.shape);
  function draw(x, y, ms) {
    const { pulse } = hand;
    if (!hand.sure && Math.abs(x - hand.x0) + Math.abs(y - hand.y0) > SURE_PX * hand.perPixel) { hand.sure = true; if (pulse) plan(); }
    if (!pulse) { hand.shape = [x, y]; if (hand.sure) paper.sketch({ k: 'stroke', c: color, g: size, pts: shapeNow() }); return; }
    let d = '';
    for (const point of pulse.move(x, y, ms)) d += writer.point(...point);
    if (!put(d)) return;
    if (dry()) { lift(); note(DRY); } else paper.tail(pulse.tail);
  }
  /** Levanta el lápiz: el trazo se queda. */
  function lift() {
    if (!hand) return;
    const { pulse, sure } = hand, pts = pulse ? null : shapeNow();
    let d = '';
    const stops = hand.stops?.filter((stop) => hand.far - stop.far >= STOP_FAR).slice(-STOPS);
    if (pulse) for (const point of pulse.up()) d += writer.point(...point);
    else if (sure) { d = writer.begin(color, size, pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) d += writer.point(pts[i], pts[i + 1]); }
    hand = null;
    paper.tail([]);
    if (stays) hush();
    if ((pulse || sure) && put(d + writer.lift()) && stops?.length) lastOp().stops = stops;      // una forma sin tamaño no es nada
    refresh();
  }
  const lastOp = () => paper.drawing.ops[paper.drawing.ops.length - 1];
  /** Con el lápiz apoyado sin pulsar nada: si el dedo estaba quieto y ahora sigue, se apunta dónde se paró. */
  function track(x, y, ms) {
    const { at, stops } = hand, before = stops[stops.length - 1]?.far ?? 0;
    if (ms - at[2] > STOP_MS && hand.far - before >= STOP_FAR) stops.push({ n: lastOp().pts.length, x: at[0], y: at[1], far: hand.far });
    hand.far += Math.abs(x - at[0]) + Math.abs(y - at[1]); hand.at = [x, y, ms];
  }
  /** El último trazo, otra vez, pero solo hasta donde se paró el dedo. */
  function shorten({ c, g, pts, stops }) {
    const { n, x, y } = stops[stops.length - 1];
    let d = writer.undo() + writer.begin(c, g, pts[0], pts[1]);
    for (let i = 2; i < n; i += 2) d += writer.point(pts[i], pts[i + 1]);
    if (put(d + writer.point(x, y) + writer.lift())) lastOp().stops = stops.slice(0, -1);
  }
  /** No era un trazo: como si no hubiera pasado. */
  function cancel() { if (!hand) return; const { pulse } = hand; hand = null; paper.tail([]); if (stays) hush(); if (pulse) put(writer.undo()); refresh(); }

  /** El cubo pinta al soltar: así una mano apoyada no tiñe nada. */
  let tap = null;
  function pour(x, y) {
    if (x < 0 || y < 0 || x >= SHEET.w || y >= SHEET.h) return;
    closeAsk();
    if (dry()) { note(DRY); return; }
    const { ops } = paper.drawing, last = ops[ops.length - 1], blank = isBlank(ops);
    if (last?.c === color && (blank ? last.k === 'paper' : last.k === 'fill' && covers(last.runs, Math.floor(x), Math.floor(y)))) return;      // dos toques seguidos: ya está pintado
    sound('cubo');
    // En la hoja vacía el cubo cambia el papel: así, la goma no deja rastros blancos en un fondo de color.
    if (put(blank ? writer.paper(color) : writer.fill(color, Math.floor(x), Math.floor(y))) && !blank && leaked(lastOp())) note(HOLE_NOTE, 6000);
    refresh();
  }
  function covers(runs, x, y) { for (let i = 0; i < (runs?.length ?? 0); i += 3) if (runs[i] === y && x >= runs[i + 1] && x <= runs[i + 2]) return true; return false; }

  function down(e) {
    if (locked || (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) || e.target.closest?.('.li-pregunta')) return;
    const touch = e.pointerType === 'touch', [x, y, k] = spot(e);
    if (hand?.loose && e.pointerType === 'mouse') {          // otro clic: qué quería decir, se sabe al soltar
      hand.press = { x, y, ms: e.timeStamp, moved: false, again: e.timeStamp - hand.click.ms < AGAIN_MS && !gone(hand.click, x, y, TAP_PX, k) };
      grab(e);
      return;
    }
    if (hand?.loose || hand?.id === 'keys') lift();
    if (e.pointerType === 'pen') penAt = e.timeStamp;
    if (e.isPrimary) { resting.clear(); if (hand && hand.kind === e.pointerType) lift(); }      // empieza de nuevo: si quedaba uno a medias, es que se perdió su final
    if (touch && (Math.max(e.width || 0, e.height || 0) > PALM_PX || e.timeStamp - penAt < PEN_MS)) { resting.add(e.pointerId); return; }
    if (hand) {
      if (hand.sure && !(e.pointerType === 'pen' && hand.kind === 'touch')) { resting.add(e.pointerId); return; }      // ya hay uno dibujando
      resting.add(hand.id);
      if (hand.sure) lift(); else cancel();
    }
    grab(e);
    sheet.focus({ preventScroll: true });
    keyboard(false);
    if (tool === 'cubo') tap = { id: e.pointerId, x, y, k }; else start(e.pointerId, e.pointerType, x, y, e.timeStamp, k);
    ring(x, y, e.pointerType);
  }
  const grab = (e) => { try { sheet.setPointerCapture(e.pointerId); } catch { /* ya se ha levantado */ } };
  function move(e) {
    if (e.pointerType === 'pen') penAt = e.timeStamp;
    const box = place();
    if (hand?.id === e.pointerId) slide(e, box);
    if (hand?.id === e.pointerId) {
      const all = e.getCoalescedEvents?.() ?? [];
      for (const one of all.length ? all : [e]) {
        if (!hand) break;
        const [x, y, k] = spot(one, box), { press } = hand;
        if (press && !press.moved && !(press.moved = gone(press, x, y, SURE_PX, k))) continue;      // al hacer clic, el dedo se mueve un poco: eso no es dibujar
        if (hand.loose && hand.pulse) track(x, y, one.timeStamp);
        draw(x, y, one.timeStamp);
      }
      remind();
    }
    if (e.pointerType === 'mouse' && clicks && !greeted && !locked) { greeted = true; if (!hand && tool !== 'cubo') note(CLICKS_NOTE, 5000); }
    if (!resting.has(e.pointerId)) { const [x, y] = spot(e, box); ring(x, y, e.pointerType); }
  }
  /** ¿Se ha movido la hoja (algo de la pantalla la empuja, se gira el móvil)? El trazo se corta ahí: si no, saldría una raya que nadie ha hecho. */
  function slide(e, box) {
    const { id, kind, loose, click, pulse, box: was } = hand, slid = Math.max(...['left', 'top', 'width'].map((side) => Math.abs(box[side] - was[side])));
    if (slid <= 2) return;
    if (slid <= SLID_PX && !pulse) { hand.box = box; return; }
    lift();
    if (slid > SLID_PX) { if (kind !== 'mouse') resting.add(id); return; }
    const [x, y, k] = spot(e, box);
    start(id, kind, x, y, e.timeStamp, k);
    if (hand && loose) Object.assign(hand, { loose, click, at: [x, y, e.timeStamp], far: 0, stops: [] });
  }
  function up(e) {
    resting.delete(e.pointerId);
    if (e.pointerType === 'pen') penAt = e.timeStamp;
    if (tap?.id === e.pointerId) {
      const [x, y] = spot(e), { k } = tap;
      if (e.type === 'pointerup' && Math.abs(x - tap.x) + Math.abs(y - tap.y) < TAP_PX * k) pour(tap.x, tap.y);
      tap = null;
    }
    if (hand?.id === e.pointerId) {
      // El sistema se ha quedado con el dedo (un aviso, un gesto): si apenas había empezado, no era un trazo.
      if (e.type === 'pointercancel' && !hand.sure) cancel(); else if (e.pointerType === 'mouse' && staysDown(e)) rest(e); else lift();
    }
    if (e.pointerType === 'mouse') { const [x, y] = spot(e); ring(x, y, 'mouse'); } else ring(null);
  }
  /**
   * Al soltar el botón, ¿se queda el lápiz apoyado? El primer clic lo apoya: con el panel táctil, y siempre en la línea y el círculo, que sin tamaño no son nada.
   * El segundo lo levanta, salvo que sea un «toque y arrastre».
   */
  function staysDown(e) {
    const { press, pulse } = hand, from = press ?? { x: hand.x0, y: hand.y0, ms: hand.ms, moved: hand.sure }, [x, y, k] = spot(e);
    const click = !from.moved || (!gone(from, x, y, TAP_PX, k) && e.timeStamp - from.ms < CLICK_MS);
    return e.type === 'pointerup' && (press ? !click && press.again : click && (clicks || !pulse));
  }
  function rest(e) {
    const [x, y] = spot(e);
    Object.assign(hand, { loose: true, press: null, click: { x, y, ms: e.timeStamp } });
    if (!hand.stops) Object.assign(hand, { at: [x, y, e.timeStamp], far: 0, stops: [] });
    taught[tool] = (taught[tool] ?? 0) + 1;
    if (taught[tool] <= TEACH) note(LOOSE_NOTES[tool], Infinity); else { if (!chip.hidden) hush(); remind(); }
  }
  /** El lápiz sigue apoyado y el dedo se ha parado: puede que se le haya olvidado levantarlo. */
  let still = 0;
  function remind() { clearTimeout(still); if (hand?.loose && !stays) still = setTimeout(() => { if (hand?.loose && !stays) note(LOOSE_NOTES[tool], Infinity); }, STILL_MS); }
  /** Con el lápiz apoyado y sin pulsar, al salir de la hoja se levanta: si iba deprisa, que la raya llegue hasta el borde. */
  function leave(e) {
    if (e.pointerType !== 'mouse') return;
    if (hand?.loose) {
      if (hand.pulse && hand.sure) { const [x, y] = spot(e); track(x, y, e.timeStamp); draw(x, y, e.timeStamp); }
      lift();
      if (lastOp()?.stops?.length && (taught.leave = (taught.leave ?? 0) + 1) <= TEACH) note(LEFT_NOTE, 4000);
    }
    if (!hand) ring(null);
  }

  /* ── la punta: con el ratón, el panel táctil y el teclado, el útil y un redondel del grosor; con el dedo, solo el de la goma ── */
  const round = h('i.li-aro'), util = h('span.li-util'), cursor = h('span.li-cursor', { hidden: true, aria: { hidden: 'true' } }, round, util);
  let holds = '';
  function ring(x, y, kind) {
    if (x === null || x === undefined || locked || (kind === 'touch' && tool !== 'goma')) { cursor.hidden = true; return; }
    const k = paper.el.clientWidth / SHEET.w, icon = tool === 'cubo' || tool === 'goma' ? tool : 'lapiz';
    cursor.hidden = x < 0 || y < 0 || x > SHEET.w || y > SHEET.h;
    if (holds !== icon) { holds = icon; util.replaceChildren(toolEl(icon)); }
    util.hidden = kind !== 'mouse' && kind !== 'keys';
    round.style.width = round.style.height = `${(tool === 'cubo' ? 9 : Math.max(8, (tool === 'goma' ? RUBBERS : SIZES)[size] * k)).toFixed(1)}px`;
    cursor.classList.toggle('es-puesto', !!hand); cursor.classList.toggle('es-suelto', !!hand?.loose);
    if (stays) chip.classList.toggle('es-abajo', y < SHEET.h * 0.3);      // que el aviso no tape lo que se está dibujando
    cursor.style.transform = `translate(${(x * k).toFixed(1)}px, ${(y * k).toFixed(1)}px)`;
  }

  /* ═════════ el teclado ═════════ */

  const STEP = 4, ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }, held = new Set();
  let kx = SHEET.w / 2, ky = SHEET.h / 2, walking = 0, walkAt = 0, since = 0, byKeys = false, byHand = false;
  /** Con el teclado se ve el aro del foco; con la mano, no (`es-mano`). */
  function keyboard(yes) { byKeys = yes; byHand = !yes; el.classList.toggle('es-teclas', yes); el.classList.toggle('es-mano', !yes); if (yes) ring(kx, ky, 'keys'); }
  function walk(now) {
    walking = 0;
    if (!held.size) return;
    const dt = Math.min(50, now - walkAt) / 1000, fast = Math.min(1, (now - since) / 700);
    walkAt = now;
    let dx = 0, dy = 0;
    for (const key of held) { dx += ARROWS[key][0]; dy += ARROWS[key][1]; }
    go(dx, dy, ((110 + 330 * fast * fast) * dt) / (dx && dy ? 1.4142 : 1), now);
    walking = requestAnimationFrame(walk);
  }
  function go(dx, dy, far, now) {
    kx = Math.max(0, Math.min(SHEET.w - 1, kx + dx * far)); ky = Math.max(0, Math.min(SHEET.h - 1, ky + dy * far));
    if (hand?.id === 'keys') draw(kx, ky, now);
    ring(kx, ky, 'keys');
  }
  function keydown(e) {
    if (locked || e.altKey) return;
    const key = e.key.toLowerCase();
    if (key === 'z' && !e.shiftKey) { e.preventDefault(); if (!e.repeat || e.ctrlKey || e.metaKey) undo(); return; }
    if (e.ctrlKey || e.metaKey) return;
    if (tools.has(TOOL_KEYS[key])) { pick({ tool: TOOL_KEYS[key] }); return; }
    if (SIZES[key - 1]) { pick({ size: key - 1 }); return; }
    if (key === 'escape' && hand?.loose) { e.preventDefault(); e.stopPropagation(); lift(); return; }
    if (e.target !== sheet) return;
    if (ARROWS[e.key]) {
      e.preventDefault();
      if (hand?.loose) lift();
      if (!held.size) since = performance.now();
      if (!byKeys) keyboard(true);
      if (!e.repeat) go(...ARROWS[e.key], STEP, performance.now());      // un toque, un pasito
      held.add(e.key);
      if (!walking) { walkAt = performance.now(); walking = requestAnimationFrame(walk); }
    } else if ((e.key === ' ' || e.key === 'Enter') && !byHand) {
      e.preventDefault();
      if (e.repeat) return;
      if (!byKeys) keyboard(true);
      if (tool === 'cubo') { pour(kx, ky); return; }
      if (hand?.id === 'keys') { lift(); say('Lápiz levantado'); } else if (!hand) { start('keys', 'keys', kx, ky, performance.now(), 1); say('Pintando'); }
    } else if (e.key === 'Escape' && hand?.id === 'keys') { e.preventDefault(); e.stopPropagation(); lift(); }
  }
  function keyup(e) { held.delete(e.key); }
  function blur() { held.clear(); if (hand?.id === 'keys') lift(); if (byKeys) ring(null); byKeys = byHand = false; el.classList.remove('es-teclas', 'es-mano'); }

  /* ═════════ los útiles ═════════ */

  const chip = h('p.li-nota', { hidden: true }), voice = h('p.sr-only', { aria: { live: 'polite' } });
  let noteTimer = 0, stays = false;
  /** Con `ms` infinito se queda hasta hush(). */
  function note(text, ms = NOTE_MS) { hush(); chip.textContent = text; chip.hidden = false; stays = ms === Infinity; if (!stays) noteTimer = setTimeout(hush, ms); }
  function hush() { clearTimeout(noteTimer); stays = false; chip.hidden = true; chip.classList.remove('es-abajo'); }
  const say = (text) => { voice.textContent = text; };

  /** Un grupo de botones en el que hay uno elegido: con el tabulador se entra al elegido, y con las flechas se cambia. */
  function group(cls, label, items, choose) {
    const buttons = items.map(({ id, name, key, body, ...rest }) => h('button.li-boton', { type: 'button', role: 'radio', aria: { label: name, checked: 'false' }, title: key ? `${name} (${key})` : name, dataset: { v: id }, 'on:click': () => choose(id), ...rest }, body, h('span.li-elegido', { aria: { hidden: 'true' } })));
    const box = h('div.li-grupo', { class: cls, role: 'radiogroup', aria: { label } }, buttons);
    offs.push(on(box, 'keydown', (e) => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], at = buttons.indexOf(e.target);
      if (!step || at < 0) return;
      e.preventDefault();
      const seen = buttons.filter((b) => !b.hidden), next = seen[(seen.indexOf(e.target) + step + seen.length) % seen.length];
      next.focus(); choose(items[buttons.indexOf(next)].id);
    }));
    return { box, has: (id) => items.some((one) => one.id === id), mark(id) { buttons.forEach((b, i) => { const yes = items[i].id === id; b.setAttribute('aria-checked', String(yes)); b.tabIndex = yes ? 0 : -1; }); if (!buttons.some((b) => !b.hidden && b.tabIndex === 0)) buttons.find((b) => !b.hidden).tabIndex = 0; } };
  }
  const tools = group('es-utiles', 'Útiles', ['lapiz', ...['recta', 'redondel'].filter((id) => shapes && shapes.includes(id)), ...(fill ? ['cubo'] : []), 'goma'].map((id) => ({ id, name: TOOL_NAMES[id], key: keyOf(id), body: toolEl(id) })), (id) => pick({ tool: id }));
  const sizes = group('es-grosores', 'Grosor', SIZES.map((_, id) => ({ id, name: SIZE_NAMES[id], key: id + 1, body: h('span.li-punto', { class: `es-${id}` }) })), (id) => pick({ size: id }));
  const paints = group('es-colores', 'Color', [...colors, ...more].map((id) => ({ id, name: COLORS[id].name, class: `es-${COLORS[id].id}`, style: { '--color': COLORS[id].hex } })), (id) => pick({ color: id }));
  const moreButton = h('button.li-boton.li-mas', { type: 'button', aria: { pressed: 'false' }, dataset: { act: 'mas' }, 'on:click': () => { lift(); others = !others; sound('util'); refresh(); } }, h('span', 'Más colores'));
  if (more.length) paints.box.append(moreButton);
  const undoButton = h('button.li-boton', { type: 'button', aria: { label: 'Deshacer' }, title: 'Deshacer (Z)', dataset: { act: 'deshacer' }, 'on:click': () => undo() }, toolEl('deshacer'));
  const clearButton = h('button.li-boton', { type: 'button', aria: { label: 'Hoja nueva', haspopup: 'true' }, title: 'Hoja nueva', dataset: { act: 'hoja' }, 'on:click': () => openAsk() }, toolEl('hoja'));

  const mouseButton = h('button.li-boton.li-raton', { type: 'button', title: 'Tengo ratón: se pinta con el botón pulsado', dataset: { act: 'raton' }, 'on:click': swap }, toolEl('raton'), h('span', 'Tengo ratón')), modes = h('div.li-grupo.es-modo', mouseButton);
  function swap() { lift(); clicks = !clicks; greeted = true; setHasMouse(!clicks); sound('util'); note(clicks ? CLICKS_NOTE : MOUSE_NOTE, 4000); refresh(); }

  function pick(next) {
    if (locked) return;
    lift();
    if ('tool' in next) { tool = next.tool; sound('util'); note(TOOL_NOTES[tool]); }
    if ('color' in next) { color = next.color; if (tool === 'goma') tool = 'lapiz'; sound('color'); if (chip.hidden || chip.textContent !== LEFT_NOTE) note(COLORS[color].name); }
    if ('size' in next) { size = next.size; if (tool === 'cubo') tool = 'lapiz'; sound('grosor'); note(SIZE_NAMES[size]); }
    refresh();
  }
  function undo() {
    if (locked) return;
    closeAsk(); if (!stays) hush();      // lo que pedía el aviso ya está hecho: que no lo pulse otra vez
    const last = lastOp(), { depth, length } = paper.drawing.pen;
    if (hand) cancel(); else if (!depth) return; else if (last.stops?.length && last.pts.length < LIMITS.batch / 3 && length < LIMITS.log / 2) shorten(last); else put(writer.undo());
    sound('deshacer');
    refresh();
  }

  /* ── hoja nueva: se pregunta, y la respuesta cae lejos del botón. Y además se puede deshacer ── */
  const yes = h('button.li-si', { type: 'button', dataset: { act: 'hoja-si' }, 'on:click': () => clear() }, 'Sí, borrar todo'), no = h('button.li-no', { type: 'button', dataset: { act: 'hoja-no' }, 'on:click': () => closeAsk(true) }, 'No');
  const ask = h('div.li-pregunta', { role: 'dialog', aria: { label: '¿Empezar en una hoja nueva?' }, hidden: true }, h('b', '¿Empezar en una hoja nueva?'), h('div', no, yes));
  function openAsk() {
    if (locked || isBlank(paper.drawing.ops)) return;
    lift();
    if (!ask.hidden) { closeAsk(true); return; }
    hush(); ask.hidden = false; no.focus({ preventScroll: true });
  }
  function closeAsk(back) { if (ask.hidden) return; ask.hidden = true; if (back) clearButton.focus({ preventScroll: true }); }
  function clear() {
    if (locked) return;
    lift(); closeAsk(true);
    if (put(writer.clear())) { sound('hoja'); note('Hoja nueva. ¿Sin querer? Pulsa Deshacer', 3500); say('Hoja nueva'); }
    refresh();
  }

  function refresh() {
    const { drawing } = paper;
    el.style.setProperty('--tinta', COLORS[color].hex);
    el.classList.toggle('es-goma', tool === 'goma'); el.classList.toggle('es-clic', clicks && tool !== 'cubo');
    mouseButton.setAttribute('aria-pressed', String(!clicks)); mouseButton.disabled = locked;
    if (more.length) { paints.box.querySelectorAll('[data-v]').forEach((b, i) => { b.hidden = i < colors.length === others; }); moreButton.setAttribute('aria-pressed', String(others)); moreButton.disabled = locked; }
    tools.mark(tool); sizes.mark(tool === 'cubo' ? null : size); paints.mark(tool === 'goma' ? null : color);
    undoButton.disabled = locked || !drawing.pen.depth; clearButton.disabled = locked || isBlank(drawing.ops);
    for (const b of el.querySelectorAll('[role=radio]')) b.disabled = locked;
  }

  /* ═════════ montar ═════════ */

  const sheet = h('div.li-campo', { tabindex: 0, role: 'application', aria: { label: 'Hoja para dibujar. Con las flechas mueves el lápiz; con la barra espaciadora lo apoyas y lo levantas.' } }, paper.el, cursor, chip, ask);
  const actions = h('div.li-grupo.es-acciones', undoButton, clearButton);
  const board = h('div.li-mesa', sheet, h('div.li-caja', tools.box, sizes.box, actions, modes), colors.length > 1 ? paints.box : null), el = h('section.li-lienzo', { aria: { label: 'Dibujar' } }, board, voice);
  host.append(el);

  /** Reparte el hueco: prueba varias maneras, con botones de varios tamaños. Manda la hoja grande; cuando ya lo es, los botones grandes (de 56 puntos para arriba, ya da menos). */
  function layout() {
    const W = el.clientWidth, H = el.clientHeight;
    if (!W || !H) return;
    const T = tools.box.children.length, C = colors.length > 1 ? colors.length : 0, extra = mouse ? 1 : 0, plus = more.length ? 1 : 0;
    modes.hidden = !mouse; board.classList.toggle('con-modo', mouse);
    let best = null;
    const offer = (o) => { const w = Math.floor(Math.min(o.w, (o.tall * SHEET.w) / SHEET.h)), score = Math.log(w) * 100 + Math.min(o.t, 56) * 0.55 + Math.max(0, o.t - 56) * 0.2 + (o.plus ?? 0); if (w > 120 && (!best || score > best.score)) best = { ...o, w, score }; };
    for (const [t, gap] of [[76, 10], [70, 10], [64, 10], [60, 10], [56, 6], [52, 6], [48, 6], [44, 6], [44, 4]]) {
      const side = 2 * gap, run = (n) => n * t + Math.max(0, n - 1) * gap;
      // debajo: en seis columnas, o en dos filas largas
      if (run(6) + RING <= W) offer({ kind: 'abajo', t, gap, across: 6, w: W, tall: H - run(2 + Math.ceil(C / 6) + plus) - side - 8 });
      if (!plus && run(Math.max(T + 5 + extra, C)) + 3 * gap + RING <= W) offer({ kind: 'tira', t, gap, across: C, w: W, tall: H - run(C ? 2 : 1) - side });
      // todo junto a un lado, en tres columnas: con ratón o panel se prefiere, que es lo que menos hay que recorrer para cambiar de color
      const rows = [Math.ceil(T / 3), 1, Math.ceil(C / 3) + plus, 1, extra].filter(Boolean);
      if (rows.reduce((sum, n) => sum + run(n), side * (rows.length - 1)) + RING <= H) offer({ kind: 'lado', t, gap, across: 3, w: W - run(3) - side - RING, tall: H, plus: mouse ? 10 : 0 });
      // a los dos lados: los móviles tumbados
      for (const right of C ? [2, 3] : [0]) if (run(Math.max(Math.max(T, 5) + extra, right && Math.ceil(C / right) + plus)) + RING <= H) offer({ kind: 'lados', t, gap, across: right, w: W - run(2) - side - (right ? run(right) + side : 0) - RING, tall: H });
    }
    best ??= { kind: 'abajo', t: 44, gap: 6, across: 6, w: Math.min(W, 240) };
    for (const kind of ['abajo', 'tira', 'lado', 'lados']) board.classList.toggle(`es-${kind}`, kind === best.kind);
    for (const [name, value] of [['--b', `${best.t}px`], ['--hueco', `${best.gap}px`], ['--ancho', `${best.w}px`], ['--alto', `${Math.round((best.w * SHEET.h) / SHEET.w)}px`], ['--columnas', best.across], ['--fila', `${Math.max(best.gap, Math.min(18, (H - best.w * 0.75 - best.t * 4) / 6)).toFixed(1)}px`]]) el.style.setProperty(name, value);
    paper.fit(best.w);
    if (hand?.pulse) paper.tail(hand.pulse.tail); else if (hand) draw(...hand.shape);
    refresh();
  }
  const sizesOf = new ResizeObserver(layout);

  offs.push(
    on(sheet, 'pointerdown', down), on(sheet, 'pointermove', move), on(sheet, 'pointerup', up), on(sheet, 'pointercancel', up), on(sheet, 'pointerleave', leave),
    on(el, 'pointerover', (e) => { if (!mouse && e.pointerType === 'mouse') { mouse = true; layout(); } }),
    on(sheet, 'keydown', keydown), on(sheet, 'keyup', keyup), on(sheet, 'blur', blur),
    // En iOS: sin esto, el lápiz de la tableta pierde trazos (escritura a mano), una pulsación larga saca la lupa y desde el borde se vuelve atrás.
    on(sheet, 'touchstart', (e) => { if (e.target.closest('button')) return; if (e.cancelable) e.preventDefault(); }, { passive: false }),
    // En un panel táctil, dos dedos agrandan la página, la mueven o vuelven a la anterior
    on(el, 'wheel', (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false }),
    on(el, 'contextmenu', (e) => e.preventDefault()), on(el, 'keydown', (e) => { if (e.key === 'Escape' && !ask.hidden) { e.preventDefault(); e.stopPropagation(); closeAsk(true); } else if (e.target !== sheet) keydown(e); }),
    on(window, 'blur', () => lift()), on(document, 'visibilitychange', () => { if (document.hidden) { lift(); flush(); } }),
  );
  paper.reveal(Infinity);
  if (paper.drawing.pen.open) put(writer.lift());           // se cortó a mitad de un trazo: ese se queda como estaba
  layout(); sizesOf.observe(el);
  refresh();

  return {
    el,
    get drawing() { return paper.drawing; },
    set({ locked: next = locked } = {}) { if (next !== locked) { lift(); flush(); locked = next; closeAsk(); ring(null); el.classList.toggle('es-quieta', locked); } refresh(); },
    load(log) {
      hand = null; paper.tail([]); clearTimeout(timer); timer = 0; out = '';
      paper.load(log); paper.reveal(Infinity);
      if (paper.drawing.pen.open) put(writer.lift());
      refresh();
    },
    undo, clear, flush,
    destroy() { if (dead) return; lift(); flush(); dead = true; clearTimeout(timer); clearTimeout(noteTimer); clearTimeout(still); cancelAnimationFrame(walking); sizesOf.disconnect(); for (const off of offs) off(); paper.release(); el.remove(); },
  };
}
