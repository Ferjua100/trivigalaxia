// TriviGalaxia · «El Gran Viaje» · LO QUE COMPARTEN LAS PANTALLAS DE LOS MINIJUEGOS (docs/TABLERO-ONLINE.md §8.3). Encargo D.
//   Prompt({ kind })     la tarjeta blanca de la pregunta, con su dibujo y el altavoz: set(q), speak()
//   Content(card)        lo que va dentro de una tarjeta pequeña: un texto o un dibujo
//   Pill()               el aviso corto de abajo («¡Estrella encendida!»): say(texto, tipo)
//   demoBox(…)           el teatrillo de la explicación     flyTo(nodo, desde, hasta)   un vuelo corto de un sitio a otro
//   mapaOf(env)          en qué mapa se está jugando        crewOf(env, ids?)   { id, name, avatar } de quien juega
import { h, animate, reducedMotion, centerOf } from '/js/core/dom.js';
import { tts } from '/js/core/tts.js';
import { sfx } from '/js/audio/sfx.js';
import { glyph } from '/js/ui/glyphs.js';
import { Picture, openPicture } from '/js/ui/picture.js';
import { handEl } from '/js/art/viaje/minis.js';

export const mapaOf = (env) => env.br?.game?.mapa ?? env.mapa ?? 'estelar';
/** Quien juega de verdad ahora: ni quien se ha ido ni quien descansa. */
export function crewOf(env, ids = null) {
  const seats = env.br?.room?.players ?? [], inGame = env.br?.game?.players ?? env.players ?? [];
  return (ids ?? inGame.filter((p) => !p.gone && !p.away).map((p) => p.id)).map((id) => { const s = seats.find((x) => x.id === id); return { id, name: s?.name ?? '', avatar: s?.avatar ?? 'lumi', connected: s?.connected !== false }; });
}
/** Botón redondo de leer en voz alta. Suena solo si se pulsa: veinte tabletas a la vez no se entienden. */
export function speaker(read, label = 'Leer en voz alta') {
  const b = h('button.vm-speak', { type: 'button', title: label, aria: { label }, 'on:click': (e) => { e.stopPropagation(); if (tts.speaking) tts.cancel(); else read(); } }, glyph('sound'));
  b.hidden = !tts.supported;
  return b;
}

const longest = (text) => Math.max(1, ...String(text).split(/[\s-]+/).map((w) => w.length));
/** Texto o dibujo de una tarjeta. En un dibujo, `text` solo es su nombre para el lector de pantalla del botón. */
export function Content({ text = '', image = null }, cls = '') {
  const n = h('span', { class: ['vm-cont', image ? 'vm-cont--pic' : null, text.length > 26 ? 'is-long' : text.length > 14 ? 'is-mid' : null, cls] }, image ? Picture(image, { alt: text, decorative: true }) : h('span', text));
  if (!image) n.style.setProperty('--long', longest(text));
  return n;
}

export function Prompt({ kick = null, zoom = true } = {}) {
  const text = h('h2.vm-q__text', { tabindex: '-1' }), pic = h('div.vm-q__pic'), kicker = h('p.vm-q__kick');
  let q = null, viewer = null;
  const read = () => { if (!q) return; if (q.t === 'match' || q.t === 'order' || q.t === 'write') tts.speakFormat(q, { force: true }); else tts.speakQuestion(q.q, q.t === 'truefalse' ? ['Verdadero', 'Falso'] : q.options ?? [], { force: true, pictures: !!q.optionImages }); };
  const el = h('article.vm-q', { aria: { label: 'Pregunta' } }, kicker, h('div.vm-q__body', pic, text), speaker(read, 'Leer la pregunta en voz alta'));
  kicker.hidden = true;
  el.set = (next, { animate: anim = true } = {}) => {
    // en «Todos en fila» la pregunta viene sin id mientras se juega: entonces manda el texto. La misma no se vuelve a pintar ni a animar
    const now = typeof next === 'string' ? { q: next } : next, same = !!q && (q.id || now.id ? q.id === now.id : q.q === now.q && q.image?.src === now.image?.src);
    q = now;
    if (same) return el;
    viewer?.close(); viewer = null;
    text.textContent = q.q ?? '';
    el.classList.toggle('is-long', text.textContent.length > 74);
    el.classList.toggle('is-xlong', text.textContent.length > 120);
    pic.hidden = !q.image; el.classList.toggle('has-pic', !!q.image);
    if (q.image) {
      const p = Picture(q.image);
      pic.style.setProperty('--ar', ((Number(q.image.w) || 4) / (Number(q.image.h) || 3)).toFixed(3));
      pic.replaceChildren(zoom && q.image.src ? h('button.vm-q__zoom', { type: 'button', title: 'Ampliar', 'on:click': () => { viewer = openPicture(q.image, { onClose: () => { viewer = null; } }); } }, p, h('span.sr-only', ' (ampliar)')) : p);
    } else pic.replaceChildren();
    if (kick) el.kick(kick);
    if (anim) animate(el, [{ opacity: 0, transform: 'translateY(18px) scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'spring', fill: 'backwards' });
    return el;
  };
  el.kick = (t) => { kicker.textContent = t; kicker.hidden = !t; el.classList.toggle('has-kick', !!t); };
  el.speak = read; el.focusText = () => text.focus({ preventScroll: true });
  el.close = () => { viewer?.close(); viewer = null; };
  return el;
}

/** Aviso corto: lo dice también el lector de pantalla. tipo: 'bien' | 'casi' | 'info' */
export function Pill() {
  const el = h('p.vm-pill', { role: 'status', aria: { live: 'polite' } });
  let t = 0;
  el.say = (text, kind = 'info', ms = 0) => {
    clearTimeout(t);
    el.className = `vm-pill is-${kind}`; el.replaceChildren(...(text ? [kind === 'info' ? '' : glyph(kind === 'bien' ? 'check' : 'info'), h('span', text)].filter(Boolean) : []));
    if (text) animate(el, [{ transform: 'scale(.86)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 300, easing: 'spring', fill: 'none' });
    if (ms) t = setTimeout(() => el.say(''), ms);
    return el;
  };
  el.stop = () => clearTimeout(t);
  return el;
}

/** El teatrillo de la explicación: `kids` y un guante que hace el gesto (`hand`: clase con su recorrido). */
export const demoBox = (id, kids, { hand = true } = {}) => h('div', { class: ['vm-demo', `vm-demo--${id}`], aria: { hidden: 'true' } }, kids, hand ? h('span.vm-demo__hand', handEl()) : null);

/** Un adorno que vuela de un sitio a otro por encima de todo. Con menos movimiento no vuela nada. */
export async function flyTo(layer, node, from, to, { ms = 620, spin = 300, scale = 0.7, lift = 70 } = {}) {
  if (reducedMotion() || !layer.isConnected) return;
  const box = layer.getBoundingClientRect(), a = centerOf(from), b = centerOf(to), dx = b.x - a.x, dy = b.y - a.y;
  const fly = h('span.vm-fly', { aria: { hidden: 'true' } }, node);
  fly.style.left = `${a.x - box.left}px`; fly.style.top = `${a.y - box.top}px`;
  layer.append(fly);
  await animate(fly, [{ transform: 'translate(-50%, -50%) scale(.4)' }, { transform: `translate(-50%, -50%) translate(${dx * 0.45}px, ${dy * 0.5 - lift}px) scale(1.35) rotate(${spin / 2}deg)`, offset: 0.45 }, { transform: `translate(-50%, -50%) translate(${dx}px, ${dy}px) scale(${scale}) rotate(${spin}deg)` }], { duration: ms, easing: 'inOut' }).finished;
  fly.remove();
}

/** «dos tarjetas», «una estrella»: los números pequeños, con letra. */
export const count = (n, one, many, fem = true) => `${n === 1 ? (fem ? 'una' : 'un') : ['cero', '', 'dos', 'tres', 'cuatro', 'cinco'][n] ?? n} ${n === 1 ? one : many}`;
export const play = (name, o) => sfx.play(name, o);
