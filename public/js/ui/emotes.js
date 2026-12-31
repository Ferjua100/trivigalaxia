// TriviGalaxia · UI — LA RUEDA Y LA BURBUJA de los emotes, para todas las salas (docs/EMOTES.md §3 a §5; cómo se usan, docs/CLIENT.md §9.4 ter).
//
//   roomEmotes(sala, { variant, anchor, avoid, soft, quiet })   las dos juntas, enganchadas a una sala → { el, show(msg), tap(id), destroy() }
//       sala: { you, people(), emote({ viejo, id, to }), phrase(i), mute(id, sí), on(fn) → quitar }     lo que sabe cada familia, en su comun.js
//       tap(id)   el botón invisible que va encima de la ficha de una persona: «No ver los emotes de Leo»
//   EmoteWheel({ variant, wheel, moment, now, quiet, onEmote(emote), onPhrase(i) })   → nodo con .update({ wheel, moment }), .close() y .destroy()
//       variant   'bar' (los ocho en fila y «Frases»; en estrecho, la rueda en el desplegable) · 'compact' (un botón redondo que la abre) · 'panel' (solo la rueda, para la ventana que ponga la mesa)
//       wheel     los ocho ids · null: los ocho emojis de siempre · sin decirlo: los de quien juega · moment: `you.moment` · now(): la hora del servidor
//   emoteBubbles({ anchor(id), name(id), me(), muted(id), avoid, soft, quiet, moment(), clap(id), big, look, make, one })   → { show(msg), clear(id), destroy() }
//       Una por persona, y la nueva quita la anterior. Con dibujo, flota pegada a la cara de anchor(id), en el sitio libre más cercano: nunca encima de un botón ni de `avoid`
//       avoid: selectores de lo que hace falta para jugar, o una función que los da · soft: igual, pero solo si cabe en otro lado (marcadores, puntos) · clap(id): contestar a «¡Choca esos cinco!» · big: el choque, grande y en el centro (esperas y finales)
//       look · make(texto, tipo, id): cómo es la de un emoji o una frase, si va dentro de lo suyo · one: una sola para toda la mesa
//   tableSends(emote)      { onEmote, onPhrase } para las mesas de Clásicos, que mandan el emoji o la frase tal cual: emote(tipo, id, { em, to })
//   prepareEmotes()        va pidiendo los dibujos de la rueda, en un momento tranquilo: al entrar en la sala
//   emotesSwitch(fn)       fn(encendidos) ahora y cada vez que el profe los apaga o los enciende → quitar
//   CLAP                   «¡Choca esos cinco!»
//   emoteText(msg)         el emoji o la frase de un mensaje, o null si no existe
//
// Cuándo se puede mandar cada uno lo dicen valeAhora() y fraseVale() (shared/emotes.js) con lo que manda el servidor: aquí no hay ninguna regla.
import { animate, h, listText, reducedMotion, useCss } from '/js/core/dom.js';
import { ws } from '/js/core/ws.js';
import { tts } from '/js/core/tts.js';
import { listen } from '/js/core/listen.js';
import { session } from '/js/core/session.js';
import { control, onControl } from '/js/core/control.js';
import { sfx } from '/js/audio/sfx.js';
import { icon } from '/js/art/icons.js';
import { emoteEl, emoteMs, emoteStill, hasEmote, loadEmote } from '/js/art/emotes/index.js';
import { myWheel, onWheel } from '/js/online/emote-wheel.js';
import { EMOTES as EMOJIS, QUICK_PHRASES } from '/shared/constants.js';
import { DEFAULT_WHEEL, EMOTE_TIMES, findEmote, fraseVale, valeAhora } from '/shared/emotes.js';
import { Button, IconButton } from './button.js';
import { openModal } from './modal.js';
import { toast } from './toast.js';

/** Los emojis de siempre, con la forma de un emote. En la calma, el servidor solo para la risa. */
const EMOJI_WHEEL = EMOJIS.map((_, viejo) => ({ viejo, pica: viejo === findEmote('risa').viejo }));
/** «¡Choca esos cinco!»: el que se manda para levantar la mano y, con `to`, para chocar. */
export const CLAP = findEmote('choca');
/** Las burbujas de emoji o de frase que van dentro de la ficha de quien lo manda: [clase, si es emoji, si es frase]. */
const BUBBLE_LOOKS = { cartas: ['cme__gesto', 'is-emoji', 'is-frase'], ajedrez: ['aj-gesto', 'es-emoji', 'es-frase'] };
const BUBBLE_MS = 2600, TWICE_MS = 350, ECHO_MS = 1500, LATE_MS = 400, HEARD_MS = 2000, LOOK_MS = 400;
const small = () => matchMedia('(max-width: 599px), (max-height: 499px)').matches;
const css = () => useCss('/css/emotes-sala.css');           // las salas ya la han pedido, detrás de sala.css
const wait = (ms) => new Promise((ok) => { setTimeout(ok, ms); });

/* ───────── los ajustes ───────── */

export function emotesSwitch(fn) {
  const stop = new AbortController(), offs = [];
  onControl({ signal: stop.signal, onCleanup: (off) => offs.push(off) }, () => fn(control.emotesOn()), { delay: 0 });
  fn(control.emotesOn());
  return () => { stop.abort(); offs.forEach((off) => off()); };
}
/** «Emotes de los demás»: 'move', 'still' o 'off'. */
const viewOf = () => session.me?.settings?.emotes ?? 'move';

let lastHeard = -Infinity;
/** El propio, entero; el de los demás, a la mitad y uno cada 2 s. Nunca encima de una voz o de un sonido de la pregunta, ni donde lo diga `quiet`. */
function sound(em, { mine, quiet }) {
  if (session.me?.settings?.emoteSounds === false || quiet?.() || tts.speaking || listen.playing) return;
  if (!mine) { if (performance.now() - lastHeard < HEARD_MS) return; lastHeard = performance.now(); }
  sfx.play('emote', { em, volume: mine ? 1 : 0.5 });
}

let status = null, sayTimer = 0, saidAt = -Infinity, next = '';
/** Al lector, una frase cada 2 s como mucho: si llegan varias, la última. */
function say(text) {
  next = text;
  if (sayTimer) return;
  if (!status) document.body.append(status = h('div.sr-only', { role: 'status', aria: { live: 'polite' } }));
  sayTimer = setTimeout(() => { sayTimer = 0; saidAt = performance.now(); status.textContent = next; }, Math.max(60, saidAt + HEARD_MS - performance.now()));
}

/* ───────── los míos: cuáles, y cuándo otra vez ───────── */

let mine = null;                                            // los de la última vez: la rueda siguiente ya nace con ellos
const loadMine = async () => { mine = await myWheel(); return mine; };
onWheel((ids) => { mine = ids; for (const wheel of wheels) wheel.saved(ids); });
let warm = null;
export function prepareEmotes() {
  return warm ??= (async () => {
    await wait(700);
    await new Promise((ok) => { if (window.requestIdleCallback) requestIdleCallback(ok, { timeout: 2500 }); else ok(); });
    for (const id of await loadMine()) await emoteStill(id).ready;
    await loadEmote(CLAP.combo);
  })().finally(() => { warm = null; });
}

/** El aro: son de la cuenta, así que valen para todas las ruedas. Empieza cuando vuelve el mío, no con el clic. */
const rest = { asked: 0, all: 0, same: new Map() }, wheels = new Set();
function returned(id) {
  const at = performance.now();
  rest.asked = 0; rest.all = at + EMOTE_TIMES.everyMs; rest.same.set(id, at + EMOTE_TIMES.sameMs);
  for (const wheel of wheels) wheel.refresh();
}
const restUntil = ({ id }) => (id ? Math.max(rest.all, rest.same.get(id) ?? 0) : 0);

/* ───────── la rueda ───────── */

export function EmoteWheel({ variant = 'bar', wheel, moment = null, now = () => ws.serverNow(), quiet = null, onEmote, onPhrase, class: cls } = {}) {
  const panel = variant === 'panel', bar = variant === 'bar';
  let last = 0, timer = 0, list = [], close = () => {}, fit = () => {}, dead = false, own = wheel === undefined, shown = null;
  if (own) wheel = mine;
  void css();

  const send = (button, fn, what, em) => {
    const at = performance.now();
    if (button.getAttribute('aria-disabled') === 'true' || at - last < TWICE_MS || (em && at < rest.asked)) return;
    last = at;
    if (em) rest.asked = at + ECHO_MS;                      // hasta que vuelva: así el segundo clic no llega al servidor
    sound(em, { mine: true, quiet });
    if (!panel) animate(button, [{ transform: 'scale(1)' }, { transform: 'scale(1.25) rotate(-8deg)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'out', fill: 'none', composite: 'add' });
    fn?.(what);
    close();
  };

  /* ---------- cada uno: su dibujo quieto; al señalarlo se mueve y dice su nombre ---------- */
  const emojiEl = (emote) => h('span.emoji', { aria: { hidden: 'true' } }, EMOJIS[emote.viejo]);
  function picture(emote) {
    const box = h('span.emote-b__d');
    if (!emote.id) { box.append(emojiEl(emote)); return box; }
    const img = emoteStill(emote.id, { size: null });
    let late = 0;
    box.append(img);
    late = setTimeout(() => { if (!img.src) box.prepend(emojiEl(emote)); }, 1200);
    img.ready.then((ok) => { clearTimeout(late); box.replaceChildren(ok ? img : emojiEl(emote)); });
    return box;
  }
  function unlook() {
    if (!shown) return;
    const { b, el, name } = shown; shown = null;
    b.classList.remove('es-vivo'); el?.destroy(); name.textContent = ''; name.classList.remove('se-ve');
  }
  function lookAt(b, emote, name) {
    if (shown?.b === b) return;
    unlook();
    if (!emote.id) return;
    const one = shown = { b, name, el: emoteEl(emote.id, { size: null }) };
    b.querySelector('.emote-b__d').append(one.el);
    one.el.ready.then((ok) => { if (ok && shown === one) b.classList.add('es-vivo'); });
    name.textContent = emote.name; name.classList.add('se-ve');
    name.style.setProperty('--n', `${Math.max(name.offsetWidth / 2, b.offsetLeft + b.offsetWidth / 2)}px`);
  }
  function emoteButton(emote, i, name) {
    const emoji = EMOJIS[emote.viejo], b = h('button', { class: ['emote-b'], type: 'button', aria: { label: emote.name ?? `Enviar ${emoji}` }, dataset: { id: emoji, em: emote.id ?? '' }, tabindex: i ? '-1' : '0', style: { '--x': Math.sin(i * Math.PI / 4).toFixed(4), '--y': (-Math.cos(i * Math.PI / 4)).toFixed(4) } }, picture(emote),
      h('span.emote-b__aro', { aria: { hidden: 'true' } }));
    b.querySelector('.emote-b__aro').innerHTML = '<svg viewBox="0 0 62 62"><circle cx="31" cy="31" r="28.5" pathLength="100"/></svg>';
    b.addEventListener('click', () => send(b, onEmote, emote, emote.id));
    b.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') lookAt(b, emote, name); });
    b.addEventListener('pointerleave', () => { if (shown?.b === b && !b.matches(':focus-visible')) unlook(); });
    b.addEventListener('focus', () => { for (const [x] of list) if (x.parentElement === b.parentElement) x.tabIndex = x === b ? 0 : -1; if (b.matches(':focus-visible')) lookAt(b, emote, name); });
    b.addEventListener('blur', () => { if (shown?.b === b) unlook(); });
    list.push([b, emote]);
    return b;
  }
  /** Con las flechas se da la vuelta; con el tabulador se sale. */
  function turn(e) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], all = [...e.currentTarget.querySelectorAll('.emote-b')], at = all.indexOf(e.target);
    if (!step || at < 0) return;
    e.preventDefault(); e.stopPropagation();
    all[(at + step + all.length) % all.length].focus();
  }

  const group = (cls) => h('div', { class: cls, role: 'group', aria: { label: 'Emotes' }, 'on:keydown': turn });
  const row = bar ? group('sala-tray__emotes') : null, rowName = h('span.emote-nombre', { aria: { hidden: 'true' } });
  const round = group('emote-rueda'), roundName = h('span.emote-nombre', { aria: { hidden: 'true' } });
  const toPhrases = h('button.emote-rueda__c', { type: 'button', 'on:click': () => { face('frases'); phrases.querySelector('button').focus({ preventScroll: true }); } }, 'Frases');
  const toWheel = h('button.emote-volver', { type: 'button', 'on:click': () => { face('rueda'); list.find(([b]) => b.parentElement === round)?.[0].focus({ preventScroll: true }); } }, 'Emotes');
  const phrases = h('div.sala-tray__phrases', { role: 'group', aria: { label: 'Frases rápidas' } });
  const spin = h('div.emote-rueda__caja', round, roundName), talkBox = h('div.emote-frases', phrases, toWheel);
  const rowSeen = () => Boolean(row?.getClientRects().length);
  /** 'rueda' o 'frases': en el mismo sitio, una o las otras. */
  function face(which) { unlook(); spin.hidden = which !== 'rueda'; talkBox.hidden = which !== 'frases'; toWheel.hidden = rowSeen(); shape(); fit(); }
  /** Lo que lleva dentro, dicho con clases: «:has» no lo entiende un Safari de iOS 15. */
  const shape = () => { spin.parentElement?.classList.toggle('es-rueda', !spin.hidden); spin.parentElement?.classList.toggle('es-redonda', !spin.hidden && !round.classList.contains('es-fila')); };

  /** Los ocho. Donde solo valen ánimos (Dibuja y adivina), los suyos y los tres que tiene todo el mundo, en fila: los demás y las frases no van a volver mientras tanto. */
  function fill() {
    const eight = wheel?.map(findEmote).filter(Boolean) ?? EMOJI_WHEEL, vale = (emote) => valeAhora(emote, { solo: moment.solo });
    const some = !moment?.solo ? eight : [...new Set([...eight, ...(wheel ? DEFAULT_WHEEL.map(findEmote) : [])])].filter(vale);
    const talk = fraseVale(moment ?? {}), had = [row, round, phrases].some((el) => el?.contains(document.activeElement));
    unlook(); list = [];
    row?.replaceChildren(...some.map((emote, i) => emoteButton(emote, i, rowName)), rowName);
    toPhrases.hidden = !talk;
    round.classList.toggle('es-fila', some.length !== 8); round.replaceChildren(...some.map((emote, i) => emoteButton(emote, i, roundName)), ...(talk ? [toPhrases] : []));
    phrases.replaceChildren(...(talk ? QUICK_PHRASES.map((text, i) => { const b = h('button.sala-tray__phrase', { type: 'button', dataset: { id: text }, 'on:click': () => send(b, onPhrase, i) }, text); return b; }) : []));
    if (!talk) face('rueda'); else shape();
    talkBox.replaceChildren(...(talk ? [phrases, toWheel] : []));
    if (had) list.find(([b]) => b.getClientRects().length)?.[0].focus({ preventScroll: true });
  }
  /** Los que ahora no valen se ven apagados, sin decir por qué; los que esperan su turno, con el aro. Vuelven solos. */
  function refresh() {
    clearTimeout(timer);
    if (dead) return;
    const at = now(), here = performance.now(), waits = moment?.hasta > at ? [moment.hasta - at] : [];
    for (const [b, emote] of list) {
      const yes = valeAhora(emote, moment ?? {}, at), until = restUntil(emote), busy = until > here;
      if (busy) waits.push(until - here);
      if (yes && !busy) b.removeAttribute('aria-disabled'); else b.setAttribute('aria-disabled', 'true');      // `disabled` le quitaría el sitio a quien va con el teclado
      b.classList.toggle('es-espera', yes && busy);
      if (busy && b.aro !== until) { b.aro = until; const whole = rest.same.get(emote.id) === until ? EMOTE_TIMES.sameMs : EMOTE_TIMES.everyMs; b.style.setProperty('--aro', `${whole}ms`); b.style.setProperty('--ya', `${Math.round(until - here - whole)}ms`); }
    }
    if (waits.length) timer = setTimeout(refresh, Math.min(...waits) + 20);
  }

  let el;
  if (panel) el = h('div.emote-panel', { class: cls }, spin, talkBox);
  else {
    const body = h('div.sala-tray__body', spin, talkBox);
    const expand = { 'aria-expanded': 'false', 'aria-haspopup': 'true' }, flip = (e) => (body.hidden ? open(e) : close());
    const toggle = bar
      ? Button({ label: 'Frases', icon: h('span.emoji.sala-tray__toggle-emoji', { aria: { hidden: 'true' } }, EMOJIS[1]), iconRight: 'up', size: 'sm', variant: 'secondary', class: 'sala-tray__toggle', attrs: { ...expand, 'aria-label': 'Emotes y frases' }, onClick: flip })
      : IconButton({ icon: h('span.emoji', EMOJIS[1]), label: 'Emotes y frases', round: true, variant: 'secondary', class: 'sala-tray__toggle', attrs: expand, onClick: flip });
    if (bar) toggle.querySelector('.btn__label').replaceChildren(h('span.sala-tray__ancho', 'Frases'), h('span.sala-tray__estrecho', 'Emotes'));
    body.hidden = true;
    el = h('div', { class: ['sala-tray', `sala-tray--${variant}`, cls] }, row, toggle, body);
    const outside = (e) => { if (!el.contains(e.target)) close(); };
    const onKey = (e) => { if (e.key === 'Escape' && !body.hidden) { e.preventDefault(); e.stopPropagation(); close(); toggle.focus(); } };
    /** Entera a la vista, esté donde esté el botón. */
    fit = () => {
      if (body.hidden) return;
      body.style.translate = 'none';
      const r = body.getBoundingClientRect(), into = (from, to, max) => Math.max(8 - from, Math.min(0, max - 8 - to));
      body.style.translate = `${into(r.left, r.right, document.documentElement.clientWidth)}px ${into(r.top, r.bottom, innerHeight)}px`;
    };
    const open = (e) => {
      body.hidden = false; toggle.setAttribute('aria-expanded', 'true'); face(rowSeen() ? 'frases' : 'rueda');
      animate(body, [{ opacity: 0, transform: 'translateY(10px) scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'spring', fill: 'none' });
      document.addEventListener('pointerdown', outside, true); document.addEventListener('keydown', onKey, true);
      if (e && !e.detail) [...body.querySelectorAll('button')].find((b) => b.getClientRects().length)?.focus();      // con el teclado, dentro
    };
    close = () => {
      if (body.hidden) return;
      const had = body.contains(document.activeElement);
      unlook(); body.hidden = true; toggle.setAttribute('aria-expanded', 'false');
      if (had) toggle.focus({ preventScroll: true });
      document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', onKey, true);
    };
  }
  const api = Object.assign(el, {
    refresh,
    close: () => close(),
    /** La ha cambiado en «Mis emotes» o al ganar uno. */
    saved(ids) { if (own) api.update({ wheel: ids }); },
    /** Con cada instantánea. Lo que no se diga se queda como está. */
    update(next = {}) {
      const was = [wheel, moment?.solo].join();
      if ('wheel' in next) wheel = next.wheel;
      if ('moment' in next) moment = next.moment;
      if ([wheel, moment?.solo].join() !== was) fill();
      refresh();
    },
    destroy() { dead = true; clearTimeout(timer); unlook(); close(); wheels.delete(api); },
  });
  wheels.add(api);
  face('rueda'); fill(); refresh();
  if (own) loadMine().then((ids) => { if (!dead) api.update({ wheel: ids }); });
  return api;
}

export const tableSends = (emote) => ({ onEmote: ({ viejo, id, to }) => emote('emote', EMOJIS[viejo], ...(id ? [{ em: id, ...(to && { to }) }] : [])), onPhrase: (i) => emote('phrase', QUICK_PHRASES[i]) });

/* ───────── dónde cabe una burbuja ───────── */

/** Lo que nunca se tapa, además de lo que diga cada sala. */
const NEVER = 'button:not(.emote-quien), a[href], input, textarea, select, [role=slider]';
const boxOf = (el) => {
  if (!el?.isConnected || !el.getClientRects().length) return null;
  const { left: x, top: y, right, bottom } = el.getBoundingClientRect();
  return right > 4 && bottom > 4 && x < innerWidth - 4 && y < innerHeight - 4 && right - x > 2 ? { x, y, r: right, b: bottom } : null;
};
const over = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.y, b.y));
const EDGE = 6, GAP = 9, STEP = 12, CORNER = 26, NEAR = 160;
/**
 * La coloca lo más grande que quepa: pegada a la cara; si no, en un hueco libre cerca y con el nombre. Si no hay ninguno, pequeña y donde menos tape.
 * Primero, sin tapar tampoco lo que mejor no (`soft`); si así no cabe, como si no estuviera.
 * @param {HTMLElement} node @param {{ face: object|null, at: { x: number, y: number }, walls: object[], sizes: number[] }} o  walls: lo que no se tapa
 */
function settle(node, { face, at, walls: all, sizes }) {
  const W = document.documentElement.clientWidth, H = innerHeight;
  let walls = all;
  const put = (x, y, tail) => { node.dataset.cola = tail; Object.assign(node.style, { left: `${Math.round(x)}px`, top: `${Math.round(y)}px` }); };
  const measure = (size) => { node.style.setProperty('--em', `${size}px`); return [node.offsetWidth, node.offsetHeight]; };
  const free = (x, y, w, hh) => x >= EDGE && y >= EDGE && x + w <= W - EDGE && y + hh <= H - EDGE && !walls.some((wall) => over({ x, y, r: x + w, b: y + hh }, wall));
  node.classList.remove('es-tira');
  /** Pegada a la cara, con su pico. */
  const besideFace = (sizes) => {
    const cx = (face.x + face.r) / 2, cy = (face.y + face.b) / 2;
    for (const size of sizes) {
      const [w, hh] = measure(size), xs = [cx - w / 2, cx - CORNER, cx - w + CORNER], ys = [cy - hh / 2, cy - CORNER, cy - hh + CORNER];      // centrada, o corrida hacia un lado
      for (const [x, y, tail] of [...xs.map((x) => [x, face.y - GAP - hh, 'abajo']), ...xs.map((x) => [x, face.b + GAP, 'arriba']), ...ys.map((y) => [face.r + GAP, y, 'izquierda']), ...ys.map((y) => [face.x - GAP - w, y, 'derecha'])]) {
        if (!free(x, y, w, hh)) continue;
        node.style.setProperty('--punta', `${Math.round(['abajo', 'arriba'].includes(tail) ? cx - x : cy - y)}px`);
        put(x, y, tail);
        return true;
      }
    }
    return false;
  };
  let best = null, least = null;
  const steps = (end) => (end < EDGE ? [] : [...Array.from({ length: Math.ceil((end - EDGE) / STEP) }, (_, i) => EDGE + i * STEP), end]);      // y justo al borde, que a veces es lo único que cabe
  const search = (size, last) => {
    const [w, hh] = measure(size);
    for (const y of steps(H - EDGE - hh)) for (const x of steps(W - EDGE - w)) {
      const far = Math.max(0, Math.hypot(x + w / 2 - at.x, y + hh / 2 - at.y) - NEAR), cost = Math.min(70, far * 0.35) + far * 0.01 - size;      // mejor grande y lejos que diminuta y cerca
      if ((!best || cost < best.cost) && free(x, y, w, hh)) best = { x, y, size, cost };
      else if (!best && last) { const bad = walls.reduce((sum, wall) => sum + over({ x, y, r: x + w, b: y + hh }, wall) * (wall.press ? 9 : 1), 0) * 10 + cost; if (!least || bad < least.bad) least = { x, y, size, bad }; }
    }
  };
  const lying = (yes) => node.classList.toggle('es-tira', yes);      // tumbada: el dibujo a un lado y lo demás al otro
  if (face && besideFace(sizes.slice(0, -1))) return;
  sizes.forEach((size) => search(size));
  if (!best && all.some((wall) => wall.soft)) {
    lying(true); search(68); if (!best) search(50);
    if (!best) {
      lying(false); walls = all.filter((wall) => !wall.soft);
      const little = sizes.slice(-2);                       // si va a tapar algo, que sea poco
      if (face && besideFace(little)) return;
      little.forEach((size) => search(size));
    }
  }
  if (!best) { lying(true); search(68); search(50, true); }
  const { x, y, size } = best ?? least ?? { x: EDGE, y: EDGE, size: 50 };
  measure(size); put(x, y, 'no');
}

/* ───────── la burbuja ───────── */

/** `{ kind, i }`, o en Clásicos `{ kind, id }`, donde `id` es el propio emoji o la frase. */
export function emoteText({ kind, i, id = i }) {
  const list = { emote: EMOJIS, phrase: QUICK_PHRASES }[kind] ?? [];
  return (typeof id === 'number' ? list[id] : list.find((text) => text === id)) ?? null;
}

/** Un emoji o una frase: flota encima de `anchor`, sin interceptar toques. Si no se le ve, abajo a la izquierda y con el nombre. */
function floating(anchor, text, kind, name) {
  const seen = anchor?.isConnected && anchor.getClientRects().length > 0, r = seen ? anchor.getBoundingClientRect() : null, tail = seen ? 'down' : 'left';
  const x = seen ? Math.max(12, Math.min(innerWidth - 12, r.left + r.width / 2)) : 24, y = seen ? Math.max(54, r.top + 4) : innerHeight - 110;
  const el = h('div', { class: ['sala-emote', `sala-emote--${kind === 'phrase' ? 'phrase' : 'emoji'}`, `sala-emote--${tail}`], aria: { hidden: 'true' }, style: { left: `${Math.round(x)}px`, top: `${Math.round(y)}px` } },
    !seen && name ? h('b', `${name}: `) : null, h('span', { class: kind === 'phrase' ? null : 'emoji' }, text));
  (document.getElementById('fx-layer') ?? document.body).appendChild(el);
  if (reducedMotion()) return { el, ms: 2200 };
  const base = seen ? 'translate(-50%, -100%)' : 'translate(0, -100%)', ms = kind === 'phrase' ? 2600 : 2100;
  animate(el, [
    { opacity: 0, transform: `${base} scale(.3)` },
    { opacity: 1, transform: `${base} scale(1.15)`, offset: .14 },
    { opacity: 1, transform: `${base} scale(1)`, offset: .22 },
    { opacity: 1, transform: `${base} translateY(-10px) scale(1)`, offset: .8 },
    { opacity: 0, transform: `${base} translateY(-34px) scale(.9)` },
  ], { duration: ms, easing: 'linear' });
  return { el, ms };
}

const CLASH = '*choque';
export function emoteBubbles({ anchor = () => null, name = () => null, me = () => null, muted = () => false, avoid = '', soft = '', quiet = null, moment = () => null, clap = null, big = false, look = null, make = null, one = false, named = false, ms = BUBBLE_MS } = {}) {
  const live = new Map();                                   // de quién → { el, art, timer, since, least }. En orden de llegada
  let layer = null, tending = 0, more = 0, moreEl = null, clash = null, dead = false;
  void css();
  const called = (id) => (id === me() ? 'Tú' : name(id) ?? 'Alguien');

  function clear(id) {
    const now = live.get(id); if (!now) return;
    live.delete(id); clearTimeout(now.timer); now.art?.destroy(); now.el?.remove();
    if (moreEl && !moreEl.isConnected) { more = 0; moreEl = null; }
    if (id === CLASH) clash = null;
    if (!live.size) { clearInterval(tending); tending = 0; layer?.remove(); layer = null; }
  }
  const clearAll = () => { for (const id of [...live.keys()]) clear(id); };
  const offSwitch = emotesSwitch((yes) => { if (!yes) clearAll(); });
  void prepareEmotes();

  /* ---------- las que llevan dibujo ---------- */
  const said = (what) => (typeof what === 'function' ? what() : what);
  /** Una burbuja, donde va a quedarse: mientras sale o crece, getBoundingClientRect() la da más pequeña. */
  const placed = ({ offsetLeft: x, offsetTop: y, offsetWidth: w, offsetHeight: hh }) => ({ x, y, r: x + w, b: y + hh });
  const find = (what, but, more) => (what ? [...document.querySelectorAll(what)].filter((n) => !but.contains(n)).map((n) => { const box = boxOf(n); return box && Object.assign(box, more(n)); }).filter(Boolean) : []);
  const walls = (but) => [...find([NEVER, said(avoid)].filter(Boolean).join(), but, (n) => ({ press: n.matches(NEVER) })), ...find(said(soft), but, () => ({ soft: true })), ...[...live.values()].filter((x) => x.art && x.el !== but).map((x) => placed(x.el))];
  const middle = (r) => ({ x: (r.x + r.r) / 2, y: (r.y + r.b) / 2 });
  function lay(bubble) {
    const faces = bubble.who.map((id) => boxOf(anchor(id))), pair = faces.length > 1, all = walls(bubble.el);
    const holder = faces[0] && all.find((w) => w.b - w.y < 200 && w.r - w.x < 460 && w.x <= faces[0].x && w.y <= faces[0].y && w.r >= faces[0].r && w.b >= faces[0].b), face = holder ?? faces[0];      // la cara, o su ficha, si no se puede tapar (un marcador entero no es una ficha)
    const center = { x: innerWidth / 2, y: innerHeight * 0.45 }, low = innerHeight < 620 || innerWidth < 600;
    bubble.face = faces[0]; bubble.laid = performance.now();
    settle(bubble.el, {
      walls: pair || !face ? all : [...all, face], face: pair || named ? null : face,
      at: pair ? (big || faces.includes(null) ? center : middle({ x: middle(faces[0]).x, r: middle(faces[1]).x, y: middle(faces[0]).y, b: middle(faces[1]).y })) : face ? middle(faces[0]) : { x: 90, y: innerHeight - 120 },
      sizes: pair ? (big ? [200, 150, 110, 88] : low ? [110, 88, 68] : [140, 110, 88, 68]) : low ? [110, 96, 82, 68] : [130, 110, 96, 82, 68],
    });
    const at = placed(bubble.el);
    bubble.clean = !all.some((wall) => wall.soft && over(at, wall));      // si ya no había otro sitio, no se vuelve a buscar por eso
  }
  /** Si lo que hay debajo cambia (otra pregunta, un panel, se gira la tableta), se aparta. */
  function tend() {
    for (const bubble of live.values()) {
      if (!bubble.art || performance.now() - bubble.laid < LOOK_MS * 2) continue;
      const at = placed(bubble.el), face = bubble.who.length === 1 ? boxOf(anchor(bubble.who[0])) : null;
      const inner = { x: at.x + 3, y: at.y + 3, r: at.r - 3, b: at.b - 3 };
      if ((face && bubble.face && Math.hypot(face.x - bubble.face.x, face.y - bubble.face.y) > 20) || walls(bubble.el).some((wall) => (!wall.soft || bubble.clean) && over(inner, wall))) lay(bubble);
    }
  }
  function mountDrawn(bubble, art, tail) {
    if (!layer) document.body.append(layer = h('div.emote-capa'));
    bubble.art = art;
    bubble.el = h('div', { class: ['emote-globo', `es-${bubble.em}`, bubble.hand && 'con-mano'] }, h('div.em-burbuja.emote-globo__d', art), ...tail);
    layer.append(bubble.el); lay(bubble);
    tending ||= setInterval(tend, LOOK_MS);
    if (!reducedMotion()) animate(bubble.el, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1.06)', offset: .6 }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'out', fill: 'none' });
  }
  /** El dibujo, si llega a tiempo; si no, null. */
  async function drawing(em, moving) {
    const art = emoteEl(em, { size: null, moving });
    if (await Promise.race([art.ready, wait(LATE_MS)])) return art;
    art.destroy(); return null;
  }
  const canClap = (id) => clap && id !== me() && moment() && valeAhora(CLAP, moment(), ws.serverNow());
  function fiveButton(from) {
    return h('button.emote-chocala', { type: 'button', aria: { label: `¡Chócala con ${called(from)}!` }, 'on:click': () => { clear(from); clap(from); } }, '¡Chócala!');
  }
  function plain(from, key, bubble, text, kind) {
    const next = look || make ? inside(anchor(from), text, kind, from) : floating(anchor(from), text, kind, name(from));
    if (!next) { clear(key); return false; }
    bubble.el = next.el; bubble.timer = setTimeout(() => clear(key), next.ms);
    return true;
  }
  function inside(box, text, kind, from) {
    if (!box) return null;
    const [cls, emoji, phrase] = BUBBLE_LOOKS[look] ?? [], el = make?.(text, kind, from) ?? h('span', { class: [cls, kind === 'phrase' ? phrase : emoji], aria: { hidden: 'true' } }, text);
    box.append(el);
    return { el, ms };
  }

  /* ---------- el choque: uno solo en pantalla, y los demás se suman debajo ---------- */
  function clashText() {
    const [a, b] = clash.pair, { rest: others } = clash;
    clash.text.replaceChildren(h('b', listText([a, b].sort((x) => (x === me() ? -1 : 0)).map(called))), others.length ? h('small', `También ${called(others[0])}${others.length > 1 ? ` y ${others.length - 1} más` : ''}`) : '');
  }
  async function five(msg, from, text) {
    const other = msg.with, ours = from === me() || other === me();
    if (from === me()) clear(other);                        // ya le he contestado
    if (other === me()) clear(me());
    say(`${listText([from, other].map(called))} chocan esos cinco`);
    if (clash) {
      if (ours && !clash.pair.includes(me())) { clash.rest.unshift(clash.pair[0]); clash.pair = [from, other]; } else clash.rest.push(from);
      if (!clash.text) return;
      clashText(); lay(live.get(CLASH));
      clearTimeout(clash.timer); clash.timer = setTimeout(() => clear(CLASH), Math.max(BUBBLE_MS, clash.until - performance.now()));
      return;
    }
    const mineNow = clash = { pair: [from, other], rest: [] }, bubble = { who: [from, other], em: 'chocados', since: performance.now() };
    live.set(CLASH, bubble);
    const moving = ours || viewOf() === 'move', art = await drawing('chocados', moving);
    if (dead || clash !== mineNow) { art?.destroy(); return; }
    if (!art) { clear(CLASH); const small = { who: [from], em: null, since: performance.now() }; clear(from); live.set(from, small); plain(from, from, small, text, 'emote'); return; }
    clash.text = h('p.emote-globo__pareja', { aria: { hidden: 'true' } }); clashText();
    mountDrawn(bubble, art, [clash.text]);
    clash.until = performance.now() + emoteMs('chocados', { moving }); clash.timer = setTimeout(() => clear(CLASH), clash.until - performance.now());
  }

  /** ¿Cabe otra? Una mano levantada deja su sitio cuando ya se ha visto; la mía, siempre. */
  function room(own) {
    const all = [...live].filter(([id]) => id !== CLASH);
    if (all.length < (small() ? 3 : 4)) return true;
    const [old] = all.find(([, x]) => performance.now() - x.since > 5000) ?? (own ? all[0] : []);
    if (old === undefined) return false;
    clear(old); return true;
  }
  /** Las que no caben se cuentan en la última que ha salido: «y 12 más». */
  function count() {
    more++;
    const host = [...live.values()].reverse().find((x) => x.el?.isConnected);
    if (!host) return;
    moreEl ??= h('span.emote-mas'); moreEl.textContent = `y ${more} más`;
    if (!moreEl.isConnected) host.el.append(moreEl);
  }

  async function drawn(msg, from, key, bubble, text) {
    const own = from === me(), moving = own || viewOf() === 'move', art = await drawing(msg.em, moving);
    if (dead || live.get(key) !== bubble) { art?.destroy(); return; }
    if (!art) { plain(from, key, bubble, text, msg.kind); return; }
    const hand = msg.em === CLAP.id && canClap(from), who = name(from);
    if (hand) bubble.hand = true;
    mountDrawn(bubble, art, [who ? h('b.emote-globo__quien', { aria: { hidden: 'true' } }, called(from)) : null, hand ? fiveButton(from) : null].filter(Boolean));
    if (more) { more--; count(); }
    bubble.timer = setTimeout(() => clear(key), hand ? EMOTE_TIMES.highFiveMs - LATE_MS - 300 : emoteMs(msg.em, { moving }));
  }

  return {
    /** Lo que llega del servidor, tal cual. Devuelve si se va a enseñar. */
    show(msg) {
      const from = msg.playerId ?? msg.from, text = emoteText(msg), key = one ? '' : from, own = from === me(), pair = msg.em === CLAP.combo && msg.with !== undefined;
      if (own && msg.em && !pair) returned(msg.em);
      if (!text || dead || !control.emotesOn() || muted(from) || (pair && muted(msg.with))) return false;
      if (viewOf() === 'off' && msg.kind === 'emote' && !own && !(pair && msg.with === me())) return false;
      const art = msg.kind === 'emote' && hasEmote(msg.em ?? '');
      if (!own) sound(msg.em ?? null, { mine: false, quiet });
      if (pair) { void five(msg, from, text); return true; }
      if (!own) say(`${called(from)} manda: ${(art && findEmote(msg.em)?.name) || text}`);
      clear(key);
      if (!one && !room(own)) { count(); return true; }
      const bubble = { who: [from], em: msg.em ?? null, since: performance.now() };
      live.set(key, bubble);
      if (art) { void drawn(msg, from, key, bubble, text); return true; }
      return plain(from, key, bubble, text, msg.kind);
    },
    clear, clearAll,
    destroy() { dead = true; clearAll(); offSwitch(); },
  };
}

/* ───────── las dos, en una sala ───────── */

let cannotMute = false;                                     // un servidor anterior no sabe

export function roomEmotes(sala, { variant = 'bar', anchor, avoid, soft, quiet, faceOf = null } = {}) {
  const el = EmoteWheel({ variant, moment: sala.you?.moment, quiet, onEmote: (emote) => sala.emote(emote), onPhrase: (i) => sala.phrase(i) });
  const person = (id) => sala.people().find((p) => p.id === id), hides = (id) => sala.you?.muted?.includes(id) ?? false;
  const bubbles = emoteBubbles({ anchor, avoid, soft, quiet, big: variant === 'bar', me: () => sala.you?.id, moment: () => sala.you?.moment, muted: hides, name: (id) => person(id)?.name, clap: (to) => sala.emote({ viejo: CLAP.viejo, id: CLAP.id, to }) });
  const taps = new Map();
  let on = true;
  function paintTaps() {
    const can = on && !cannotMute && Boolean(sala.mute && sala.you?.moment) && !el.hidden;
    let first = true;                                       // una parada del tabulador para todas; de una a otra, con las flechas
    for (const [id, b] of taps) {
      const p = person(id), off = hides(id);
      b.hidden = !can || !p || id === sala.you.id;
      if (!b.hidden) { b.tabIndex = first ? 0 : -1; first = false; }
      b.classList.toggle('es-mudo', off); b.setAttribute('aria-label', `${p?.name ?? ''}: ${off ? 'no ves sus emotes' : 'sus emotes'}`);
    }
  }
  function walk(e) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], all = [...taps.values()].filter((b) => b.getClientRects().length);
    if (!step || all.length < 2) return;
    e.preventDefault(); e.stopPropagation();
    all[(all.indexOf(e.currentTarget) + step + all.length) % all.length].focus();
  }
  const offs = [sala.on(() => { el.update({ moment: sala.you?.moment }); paintTaps(); }), emotesSwitch((yes) => { on = yes; el.classList.toggle('es-apagado', !yes); if (!yes) el.close(); paintTaps(); })];
  /** El botón de no ver a alguien, para la ventana que tenga cada sala. */
  function muteButton(id, done = () => {}) {
    const p = person(id), off = hides(id);
    return Button({
      label: off ? `Volver a ver los emotes de ${p.name}` : `No ver los emotes de ${p.name}`, icon: off ? 'sonido-on' : 'sonido-off', variant: 'secondary', block: true, dataset: { act: 'silenciar' },
      onClick: async () => {
        done(); if (!off) bubbles.clear(id);
        try { await sala.mute(id, !off); toast(off ? `Volverás a ver los emotes de ${p.name}.` : `No verás los emotes de ${p.name}.`, { type: 'info', id: 'emotes-ver', icon: off ? 'ojo' : 'ojo-off' }); } catch (e) { if (e?.code === 'unknown_type') { cannotMute = true; paintTaps(); } else if (e?.message) toast(e.message, { type: 'info', id: 'emotes-ver' }); }
      },
    });
  }
  function openPerson(id) {
    const p = person(id); if (!p) return;
    const m = openModal({ title: p.name, size: 'sm', hero: h('span.emote-cara', faceOf?.(p)), actions: [muteButton(id, () => m.close()), Button({ label: 'Cerrar', variant: 'ghost', block: true, onClick: () => m.close() })] });
  }
  return {
    el, muteButton: (id, done) => (taps.get(id)?.hidden === false ? muteButton(id, done) : null),
    show: (msg) => bubbles.show(msg),
    /** Va dentro de la ficha, que tiene que ser `position: relative`. */
    tap(id) {
      if (!taps.has(id)) taps.set(id, h('button.emote-quien', { type: 'button', hidden: true, aria: { haspopup: 'dialog' }, 'on:click': (e) => { e.stopPropagation(); openPerson(id); }, 'on:keydown': walk }, h('i', { aria: { hidden: 'true' } }, icon('sonido-off', { size: 16 }))));
      paintTaps();
      return taps.get(id);
    },
    destroy() { offs.forEach((off) => off()); el.destroy(); bubbles.destroy(); },
  };
}
