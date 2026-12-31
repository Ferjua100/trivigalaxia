// TriviGalaxia · UI — LA RUEDA Y LA BURBUJA de los emotes, para todas las salas (docs/EMOTES.md §3 y §4; cómo se usan, docs/CLIENT.md §9.4 ter).
//
//   roomEmotes(sala, { variant, anchor, sound })   las dos juntas, enganchadas a una sala → { el, show(msg), destroy() }
//       sala: { you, people(), emote(emote), phrase(i), on(fn) → quitar }     lo que sabe cada familia, en su comun.js
//   EmoteWheel({ variant, look, wheel, moment, now, onEmote(emote), onPhrase(i) })   → nodo con .update({ wheel, moment }), .close() y .destroy()
//       variant   'full' (todo a la vista) · 'bar' (los emotes a la vista y «Frases»; en estrecho, todo en el desplegable) · 'compact' (un botón redondo) ·
//                 'panel' (solo los botones, para la ventana que ponga la mesa)
//       wheel     los ocho ids, o null: los ocho emojis de siempre · moment: `you.moment` · now(): la hora del servidor
//   emoteBubbles({ anchor(id), name(id), muted(id), look, make(texto, tipo, id), one })   → { show(msg), clear(id), destroy() }: una por persona, y la nueva quita la anterior
//       Con `look`, dentro de lo que diga anchor(id); sin él, flotando encima. make: el nodo, si no es el de siempre · one: una sola para toda la mesa
//   tableSends(emote)                     { onEmote, onPhrase } para las mesas de Clásicos, que mandan el emoji o la frase tal cual: emote(tipo, id, { em })
//   emoteText(msg)                        el emoji o la frase de un mensaje, o null si no existe
//
// Cuándo se puede mandar cada uno lo dicen valeAhora() y fraseVale() (shared/emotes.js) con lo que manda el servidor: aquí no hay ninguna regla.
import { animate, h, reducedMotion, useCss } from '/js/core/dom.js';
import { ws } from '/js/core/ws.js';
import { sfx } from '/js/audio/sfx.js';
import { EMOTES as EMOJIS, QUICK_PHRASES } from '/shared/constants.js';
import { findEmote, fraseVale, valeAhora } from '/shared/emotes.js';
import { Button, IconButton } from './button.js';

/** Los emojis de siempre, con la forma de un emote. En la calma, el servidor solo para la risa. */
const EMOJI_WHEEL = EMOJIS.map((_, viejo) => ({ viejo, pica: viejo === findEmote('risa').viejo }));
/** Cómo se llaman las piezas en cada sitio: [fila de emotes, cada uno, fila de frases, cada una]. */
const WHEEL_LOOKS = {
  sala: ['sala-tray__emotes', 'sala-tray__emote', 'sala-tray__phrases', 'sala-tray__phrase'],
  cartas: ['cmp-gestos__emojis', 'cmp-gestos__e', 'cmp-gestos__frases', 'cmp-gestos__f'],
  ajedrez: ['aj-gestos__e', '', 'aj-gestos__f', ''],
  dibuja: ['dib-gestos__e', '', 'dib-gestos__f', ''],
  animos: ['dib-animos__e', '', 'dib-gestos__f', ''],
};
/** Las burbujas que van dentro de la ficha de quien lo manda: [clase, si es emoji, si es frase]. */
const BUBBLE_LOOKS = { cartas: ['cme__gesto', 'is-emoji', 'is-frase'], ajedrez: ['aj-gesto', 'es-emoji', 'es-frase'] };
const BUBBLE_MS = 2600, TWICE_MS = 350;

/* ───────── la rueda ───────── */

export function EmoteWheel({ variant = 'full', look = 'sala', wheel = null, moment = null, now = () => ws.serverNow(), onEmote, onPhrase, class: cls } = {}) {
  const [emotesCls, emoteCls, phrasesCls, phraseCls] = WHEEL_LOOKS[look], panel = variant === 'panel';
  let last = 0, timer = 0, list = [], close = () => {};
  void useCss('/css/emotes-sala.css');                      // las salas ya la han pedido, detrás de sala.css

  const send = (button, fn, what) => {
    if (button.getAttribute('aria-disabled') === 'true' || performance.now() - last < TWICE_MS) return;
    last = performance.now();
    if (!panel) {
      sfx.play('emote');
      animate(button, [{ transform: 'scale(1)' }, { transform: 'scale(1.3) rotate(-8deg)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'out', fill: 'none' });
    }
    fn?.(what);
    close();
  };
  const emoteButton = (emote) => {
    const emoji = EMOJIS[emote.viejo], b = h('button', { class: ['emote-b', emoteCls], type: 'button', aria: { label: `Enviar ${emoji}` }, dataset: { id: emoji }, 'on:click': () => send(b, onEmote, emote) }, h('span.emoji', { aria: { hidden: 'true' } }, emoji));
    list.push([b, emote]);
    return b;
  };
  const phraseButton = (text, i) => { const b = h('button', { class: phraseCls, type: 'button', dataset: { id: text }, 'on:click': () => send(b, onPhrase, i) }, text); return b; };
  const rows = Array.from({ length: variant === 'bar' ? 2 : 1 }, () => h('div', { class: emotesCls, role: 'group', aria: { label: 'Emoticonos' } }));
  const phrases = h('div', { class: phrasesCls, role: 'group', aria: { label: 'Frases rápidas' } });

  /** Los ocho. Donde solo valen ánimos (Dibuja y adivina), ni los demás ni las frases salen: no van a volver mientras tanto. */
  function fill() {
    const eight = wheel?.map(findEmote).filter(Boolean) ?? EMOJI_WHEEL, some = moment?.solo ? eight.filter((emote) => valeAhora(emote, { solo: moment.solo })) : eight;
    const talk = fraseVale(moment ?? {}), had = [...rows, phrases].some((row) => row.contains(document.activeElement));
    list = [];
    for (const row of rows) row.replaceChildren(...some.map(emoteButton));
    phrases.hidden = !talk; phrases.replaceChildren(...(talk ? QUICK_PHRASES.map(phraseButton) : []));
    if (had) list[0]?.[0].focus({ preventScroll: true });
  }
  /** Los que ahora no valen se ven apagados, y vuelven solos. */
  function refresh() {
    clearTimeout(timer);
    const at = now();
    for (const [b, emote] of list) {
      const yes = valeAhora(emote, moment ?? {}, at);
      if (yes) b.removeAttribute('aria-disabled'); else b.setAttribute('aria-disabled', 'true');      // `disabled` le quitaría el sitio a quien va con el teclado
    }
    if (moment?.hasta > at) timer = setTimeout(refresh, moment.hasta - at + 20);
  }

  let el;
  if (panel) el = h('div.emote-panel', { class: cls }, rows, phrases);
  else {
    const body = h('div.sala-tray__body', rows.at(-1), phrases);
    if (variant === 'full') el = h('div.sala-tray.sala-tray--full', { class: cls }, body);
    else {
      const expand = { 'aria-expanded': 'false', 'aria-haspopup': 'true' }, flip = () => (body.hidden ? open() : close());
      const toggle = variant === 'bar'
        ? Button({ label: 'Frases', icon: h('span.emoji.sala-tray__toggle-emoji', { aria: { hidden: 'true' } }, EMOJIS[1]), iconRight: 'up', size: 'sm', variant: 'secondary', class: 'sala-tray__toggle', attrs: { ...expand, 'aria-label': 'Emoticonos y frases' }, onClick: flip })
        : IconButton({ icon: h('span.emoji', EMOJIS[1]), label: 'Emoticonos y frases', round: true, variant: 'secondary', class: 'sala-tray__toggle', attrs: expand, onClick: flip });
      body.hidden = true;
      el = h('div', { class: ['sala-tray', `sala-tray--${variant}`, cls] }, variant === 'bar' ? rows[0] : null, toggle, body);
      const outside = (e) => { if (!el.contains(e.target)) close(); };
      const onKey = (e) => { if (e.key === 'Escape' && !body.hidden) { e.stopPropagation(); close(); toggle.focus(); } };
      const open = () => {
        body.hidden = false; toggle.setAttribute('aria-expanded', 'true');
        animate(body, [{ opacity: 0, transform: 'translateY(10px) scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'spring', fill: 'none' });
        document.addEventListener('pointerdown', outside, true); el.addEventListener('keydown', onKey);
      };
      close = () => {
        if (body.hidden) return;
        body.hidden = true; toggle.setAttribute('aria-expanded', 'false');
        document.removeEventListener('pointerdown', outside, true); el.removeEventListener('keydown', onKey);
      };
    }
  }
  fill(); refresh();
  return Object.assign(el, {
    close: () => close(),
    /** Con cada instantánea. Lo que no se diga se queda como está. */
    update(next = {}) {
      const was = [wheel, moment?.solo].join();
      if ('wheel' in next) wheel = next.wheel;
      if ('moment' in next) moment = next.moment;
      if ([wheel, moment?.solo].join() !== was) fill();
      refresh();
    },
    destroy() { clearTimeout(timer); close(); },
  });
}

export const tableSends = (emote) => ({ onEmote: ({ viejo, id }) => emote('emote', EMOJIS[viejo], ...(id ? [{ em: id }] : [])), onPhrase: (i) => emote('phrase', QUICK_PHRASES[i]) });

/* ───────── la burbuja ───────── */

/** `{ kind, i }`, o en Clásicos `{ kind, id }`, donde `id` es el propio emoji o la frase. */
export function emoteText({ kind, i, id = i }) {
  const list = { emote: EMOJIS, phrase: QUICK_PHRASES }[kind] ?? [];
  return (typeof id === 'number' ? list[id] : list.find((text) => text === id)) ?? null;
}

/** Flota encima de `anchor`, sin interceptar toques. Si no se le ve, abajo a la izquierda y con el nombre. */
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

export function emoteBubbles({ anchor = () => null, name = () => null, muted = () => false, look = null, make = null, one = false, ms = BUBBLE_MS } = {}) {
  const live = new Map();                                   // de quién → { el, timer }
  function clear(id) {
    const now = live.get(id); if (!now) return;
    live.delete(id); clearTimeout(now.timer); now.el.remove();
  }
  function inside(box, text, kind, from) {
    if (!box) return null;
    const [cls, emoji, phrase] = BUBBLE_LOOKS[look] ?? [], el = make?.(text, kind, from) ?? h('span', { class: [cls, kind === 'phrase' ? phrase : emoji], aria: { hidden: 'true' } }, text);
    box.append(el);
    return { el, ms };
  }
  return {
    /** Lo que llega del servidor, tal cual. Devuelve si se ha enseñado. */
    show(msg) {
      const from = msg.playerId ?? msg.from, text = emoteText(msg), key = one ? '' : from;
      if (!text || muted(from)) return false;
      clear(key);
      const next = look || make ? inside(anchor(from), text, msg.kind, from) : floating(anchor(from), text, msg.kind, name(from));
      if (next) live.set(key, { el: next.el, timer: setTimeout(() => clear(key), next.ms) });
      return Boolean(next);
    },
    clear,
    destroy() { for (const id of [...live.keys()]) clear(id); },
  };
}

/* ───────── las dos, en una sala ───────── */

export function roomEmotes(room, { variant = 'bar', anchor, sound = true } = {}) {
  const el = EmoteWheel({ variant, moment: room.you?.moment, onEmote: (emote) => room.emote(emote), onPhrase: (i) => room.phrase(i) });
  const bubbles = emoteBubbles({ anchor, name: (id) => room.people().find((p) => p.id === id)?.name });
  const off = room.on(() => el.update({ moment: room.you?.moment }));
  return {
    el,
    show(msg) { if (bubbles.show(msg) && sound && (msg.playerId ?? msg.from) !== room.you?.id) sfx.play('emote'); },
    destroy() { off(); el.destroy(); bubbles.destroy(); },
  };
}
