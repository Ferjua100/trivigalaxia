// Clásicos · DIBUJA Y ADIVINA: mirar cómo dibuja otra persona (docs/DIBUJA.md). También la repetición a cámara rápida y las miniaturas de la galería.
//
//   mountLamina(host, { log, label, pencil }) → {
//     el, have                    la hoja · cuántas letras del registro tiene ya (red.js pide desde ahí lo que falte)
//     feed(at, d)                 lo que llega: `d` es el registro desde la letra `at`. Devuelve false si antes falta un trozo: hay que pedirlo
//     load(log)                   otro dibujo, ya hecho hasta donde esté
//     replay({ ms }) → Promise    se borra y se vuelve a dibujar deprisa. true si ha llegado al final
//     finish()                    de golpe hasta el final
//     still()                     lo mismo, y sin el lápiz: ya no se dibuja más
//     drawing · destroy()
//   }
//   thumbEl(log, { width, label }) → <canvas>      una miniatura quieta, a ese ancho en puntos de pantalla
//
// El hueco lo pone quien la monta: la hoja (4 × 3) se hace lo más grande que quepa en `host`. Si no tiene alto, se queda con todo el ancho y se lo da ella.
//
// La tinta llega a golpes, un lote cada 125 ms o a saltos si la red va mal. No se pinta al llegar: se reparte en lo que se espera que tarde el siguiente, y
// así el lápiz no se para ni da tirones. Si se queda muy atrás (un corte, volver a la pestaña), se pone al día en medio segundo.
import { h, reducedMotion, useCss } from '/js/core/dom.js';
import { TIP, toolEl } from '/js/art/clasicos/dibuja-utiles.js';
import { COLORS, ERASER, SHEET, drawingFrom } from '/shared/clasicos/dibuja/tinta.js';
import { createPaper, paintDrawing } from './pintor.js';

/** Lo que se espera entre lote y lote antes de haberlo medido, y entre qué valores puede andar. */
const BEAT_MS = 125, MIN_MS = 80, MAX_MS = 260;
/** De dibujo atrasado, lo que ya no se enseña a su ritmo: se tarda CATCH_MS en ponerse al día. */
const FAR_BEHIND = 2600, CATCH_MS = 450;
/** Deshacer algo que ya se veía obliga a pintarlo todo otra vez. Como mucho, una vez cada tanto: si no, quien se dedique a rellenar y deshacer atascaría a quien mira. */
const REDO_MS = 400;
/** Sin moverse, el lápiz se aparta para dejar ver el dibujo. */
const REST_MS = 900;

export function mountLamina(host, { log = '', label = 'Dibujo', pencil = true } = {}) {
  void useCss('/css/views/dibuja-lienzo.css');
  const paper = createPaper({ log }), hand = h('span.li-mano', { aria: { hidden: 'true' }, hidden: true }), el = h('div.li-marco', { role: 'img', aria: { label } }, paper.el);
  paper.el.append(hand);
  host.append(el);
  let frame = 0, before = 0, speed = 0, beat = BEAT_MS, lastAt = 0, rest = 0, holds = '', replaying = null, dead = false, loose = false, late = '', later = 0, redoneAt = -1e9;

  /** La hoja, lo más grande que quepa. */
  function fit() {
    const w = el.clientWidth, tall = el.clientHeight;
    if (!w) return;
    if (tall < 20) loose = true;
    if (loose) el.style.height = `${Math.round((w * SHEET.h) / SHEET.w)}px`;
    const width = Math.floor(loose ? w : Math.min(w, (tall * SHEET.w) / SHEET.h));
    paper.el.style.width = `${width}px`; paper.el.style.height = `${Math.round((width * SHEET.h) / SHEET.w)}px`;
    paper.fit(width);
    follow();
  }
  const sizes = new ResizeObserver(fit);

  /** El lápiz (o la goma) que va por donde se dibuja. */
  function follow() {
    const { head } = paper, size = hand.offsetWidth || 1;
    if (!pencil || !head) { hand.hidden = true; return; }
    const kind = head.op.k === 'fill' ? 'cubo' : head.op.c === ERASER ? 'goma' : 'lapiz', k = paper.el.clientWidth / SHEET.w;
    if (kind !== holds) { holds = kind; hand.replaceChildren(toolEl(kind)); }
    if (head.op.c !== ERASER) hand.style.color = COLORS[head.op.c].hex;
    hand.hidden = false;
    hand.style.transform = `translate(${(head.x * k - TIP[0] * size).toFixed(1)}px, ${(head.y * k - TIP[1] * size).toFixed(1)}px)`;
  }
  function moving(yes) {
    clearTimeout(rest);
    if (yes) hand.classList.remove('es-quieta'); else rest = setTimeout(() => hand.classList.add('es-quieta'), REST_MS);
  }

  function run(now) {
    const dt = Math.max(0, Math.min(250, now - before));
    before = now;
    paper.reveal(speed * dt);
    follow();
    if (paper.left() > 0.01) { frame = requestAnimationFrame(run); return; }
    frame = 0; moving(false);
    replaying?.(true); replaying = null;
  }
  function go() { if (frame || dead) return; before = performance.now(); moving(true); frame = requestAnimationFrame(run); }
  function stop() { cancelAnimationFrame(frame); frame = 0; replaying?.(false); replaying = null; }
  /** Lo que se había guardado para pintarlo junto. Si no valiera, se olvida, y como entonces falta un trozo, se vuelve a pedir. */
  function catchUp() { clearTimeout(later); later = 0; if (!late) return; const d = late; late = ''; redoneAt = performance.now(); if (!paper.add(d).error) show(); }
  function drop() { clearTimeout(later); later = 0; late = ''; }
  function finish() { catchUp(); stop(); paper.reveal(Infinity); follow(); moving(false); }

  /** Lo que acaba de entrar, a su ritmo. */
  function show() {
    if (replaying) return;                                    // al final de la repetición ya estará
    if (document.hidden) { finish(); return; }
    const left = paper.left();
    speed = left / (left > FAR_BEHIND ? CATCH_MS : beat * 1.15);
    go();
  }

  paper.reveal(Infinity);
  fit(); sizes.observe(el);
  moving(false);

  return {
    el,
    get have() { return paper.drawing.log.length + late.length; },
    get drawing() { return paper.drawing; },
    feed(at, d) {
      const have = paper.drawing.log.length + late.length, fresh = d.slice(have - at), now = performance.now(), gap = now - lastAt;
      if (at > have) return false;
      if (!fresh) return true;                                // repetido
      if (gap < 1000) beat += (Math.max(MIN_MS, Math.min(MAX_MS, gap)) - beat) * 0.2;
      lastAt = now;
      if (late || (fresh.includes('<') && now - redoneAt < REDO_MS)) { late += fresh; later ||= setTimeout(catchUp, REDO_MS - (now - redoneAt)); return true; }
      if (fresh.includes('<')) redoneAt = now;
      if (paper.add(fresh).error) return false;
      show();
      return true;
    },
    load(log) { drop(); stop(); paper.load(log); paper.reveal(Infinity); follow(); moving(false); },
    replay({ ms = 6000 } = {}) {
      catchUp(); stop();
      paper.rewind();
      speed = paper.left() / Math.max(1, reducedMotion() ? Math.min(ms, 2500) : ms);
      return new Promise((done) => { if (!speed) { done(true); return; } replaying = done; go(); });
    },
    finish, still() { pencil = false; finish(); },
    destroy() { dead = true; drop(); stop(); clearTimeout(rest); sizes.disconnect(); paper.release(); el.remove(); },
  };
}

/** Una miniatura quieta. No guarda nada: con el registro se puede volver a hacer cuando se quiera. */
export function thumbEl(log, { width = 160, label = 'Dibujo' } = {}) {
  const w = Math.round(width * Math.min(2, window.devicePixelRatio || 1));
  return paintDrawing(h('canvas.li-mini', { width: w, height: Math.round((w * SHEET.h) / SHEET.w), role: 'img', aria: { label } }), drawingFrom(log).ops);
}
