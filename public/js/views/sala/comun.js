// TriviGalaxia — piezas comunes de la SALA online (#/sala/:code): fichas de jugador, lista de puestos que se
// reordena con animación, bandeja de emotes y frases, burbujas de emote, barra de fase y memoria de la partida.

import { h, animate, reducedMotion, fmtNumber, fmtSigned, countUp } from '/js/core/dom.js';
import { EMOTES, QUICK_PHRASES, LEAGUES, ROOM } from '/shared/constants.js';
import { findItem } from '/shared/catalog.js';
import { Button, IconButton, glyph, ANSWER_SHAPES, showRewards } from '/js/ui/index.js';
import { RankBadge } from '/js/ui/rank.js';
import { avatarEl, icon } from '/js/art/index.js';
import { sfx } from '/js/audio/sfx.js';

export const PLAYING = ['countdown', 'question', 'reveal', 'scoreboard'];
export const MODE_NAME = { quick: 'Batalla rápida', private: 'Sala privada', class: 'Modo clase' };
export const MODE_ICON = { quick: 'online', private: 'sala', class: 'clase' };
export const cleanCode = (s) => [...String(s ?? '').toUpperCase()].filter((c) => ROOM.codeAlphabet.includes(c)).join('').slice(0, ROOM.codeLength);
export const leagueName = (id) => { const l = LEAGUES.find((x) => x.id === id); return l ? `Liga ${l.name}` : ''; };
export const titleName = (id) => findItem('title', id)?.name ?? '';

/** El juego se está actualizando (rc.updating): lo que se dice mientras tanto. `slow`, si tarda más de `slowMs`. */
export const UPDATING = {
  title: 'Estamos actualizando el juego', text: 'En un momento seguimos donde estabais.',
  slow: 'Está tardando un poco más de lo normal. Vuestro sitio está guardado y seguiremos solos.', slowMs: 60000,
};
/** «Han vuelto 2 de 3 alumnos» (room.restart, API §20.2.18). */
export const backText = ({ back, expected }, what = '') => `${back === 1 ? 'Ha vuelto' : 'Han vuelto'} ${back} de ${expected}${what && ` ${what}`}`;

/** Avatar (con marco) de una ficha de sala. `size` px o null (lo dimensiona el CSS). */
export function seatAvatar(p, size = 48, opts = {}) {
  return avatarEl(p?.equipped?.avatar ?? 'lumi', { size, frame: p?.equipped?.frame && p.equipped.frame !== 'basico' ? p.equipped.frame : null, ...opts });
}

/** Línea secundaria de un jugador: «Nivel 4 · Liga Plata» o «Invitado». */
export function seatSub(p) {
  if (p.isGuest) return 'Invitado';
  return [p.level ? `Nivel ${p.level}` : null, p.league ? leagueName(p.league) : null].filter(Boolean).join(' · ');
}

/* ------------------------------------------------------------------ */
/* Burbujas de emote                                                   */
/* ------------------------------------------------------------------ */

/** Texto de un mensaje `emote` del servidor ({ kind, i }) o null si el índice no existe. */
export const emoteText = (m) => (m.kind === 'phrase' ? QUICK_PHRASES[m.i] : EMOTES[m.i]) ?? null;

/**
 * Burbuja que flota sobre `anchor` (la ficha del jugador). Sin ancla visible sale abajo a la izquierda con el nombre.
 * Vive en #fx-layer (no intercepta clics) y se quita sola.
 */
export function floatEmote(anchor, msg, name) {
  const text = emoteText(msg);
  if (!text) return;
  const layer = document.getElementById('fx-layer') ?? document.body;
  const phrase = msg.kind === 'phrase';
  const visible = anchor?.isConnected && anchor.getClientRects().length > 0;
  let x = 24, y = innerHeight - 110, tail = 'left';
  if (visible) {
    const r = anchor.getBoundingClientRect();
    x = Math.max(12, Math.min(innerWidth - 12, r.left + r.width / 2)); y = Math.max(54, r.top + 4); tail = 'down';
  }
  const el = h('div', { class: ['sala-emote', phrase ? 'sala-emote--phrase' : 'sala-emote--emoji', `sala-emote--${tail}`], aria: { hidden: 'true' }, style: { left: `${Math.round(x)}px`, top: `${Math.round(y)}px` } },
    !visible && name ? h('b', `${name}: `) : null, h('span', { class: phrase ? null : 'emoji' }, text));
  layer.appendChild(el);
  if (reducedMotion()) { setTimeout(() => el.remove(), 2200); return; }
  const base = tail === 'down' ? 'translate(-50%, -100%)' : 'translate(0, -100%)';
  animate(el, [
    { opacity: 0, transform: `${base} scale(.3)` },
    { opacity: 1, transform: `${base} scale(1.15)`, offset: .14 },
    { opacity: 1, transform: `${base} scale(1)`, offset: .22 },
    { opacity: 1, transform: `${base} translateY(-10px) scale(1)`, offset: .8 },
    { opacity: 0, transform: `${base} translateY(-34px) scale(.9)` },
  ], { duration: phrase ? 2600 : 2100, easing: 'linear' }).finished.then(() => el.remove());
}

/**
 * Bandeja de emotes y frases rápidas (no hay chat libre).
 * o: { onEmote(i), onPhrase(i), variant: 'full' (todo a la vista) | 'bar' (emotes a la vista + botón «Frases» con
 *      desplegable; en móvil todo va al desplegable) | 'compact' (un botón redondo que abre el desplegable), class }
 * Método: close()
 */
export function EmoteTray(o = {}) {
  const variant = o.variant ?? (o.compact ? 'compact' : 'full');
  let cool = 0;
  let close = () => {};
  const fire = (fn, i, btn) => {
    const now = Date.now();
    if (now - cool < 350) return;
    cool = now;
    sfx.play('emote');
    animate(btn, [{ transform: 'scale(1)' }, { transform: 'scale(1.3) rotate(-8deg)' }, { transform: 'scale(1)' }], { duration: 300, easing: 'out', fill: 'none' });
    fn?.(i);
    close();
  };
  const emoteRow = () => h('div.sala-tray__emotes', { role: 'group', aria: { label: 'Emoticonos' } },
    EMOTES.map((e, i) => h('button.sala-tray__emote', { type: 'button', aria: { label: `Enviar ${e}` }, 'on:click': (ev) => fire(o.onEmote, i, ev.currentTarget) }, h('span.emoji', { aria: { hidden: 'true' } }, e))));
  const phrases = h('div.sala-tray__phrases', { role: 'group', aria: { label: 'Frases rápidas' } },
    QUICK_PHRASES.map((p, i) => h('button.sala-tray__phrase', { type: 'button', 'on:click': (ev) => fire(o.onPhrase, i, ev.currentTarget) }, p)));
  const body = h('div.sala-tray__body', emoteRow(), phrases);
  if (variant === 'full') return h('div.sala-tray.sala-tray--full', { class: o.class }, body);

  const expand = { 'aria-expanded': 'false', 'aria-haspopup': 'true' };
  const toggle = variant === 'bar'
    ? Button({ label: 'Frases', icon: h('span.emoji.sala-tray__toggle-emoji', { aria: { hidden: 'true' } }, EMOTES[1]), iconRight: 'up', size: 'sm', variant: 'secondary', class: 'sala-tray__toggle', attrs: { ...expand, 'aria-label': 'Emoticonos y frases' }, onClick: () => (body.hidden ? open() : close()) })
    : IconButton({ icon: h('span.emoji', EMOTES[1]), label: 'Emoticonos y frases', round: true, variant: 'secondary', class: 'sala-tray__toggle', attrs: expand, onClick: () => (body.hidden ? open() : close()) });
  body.hidden = true;
  const el = h('div', { class: ['sala-tray', `sala-tray--${variant}`, o.class] }, variant === 'bar' ? emoteRow() : null, toggle, body);
  const outside = (ev) => { if (!el.contains(ev.target)) close(); };
  const onKey = (ev) => { if (ev.key === 'Escape' && !body.hidden) { ev.stopPropagation(); close(); toggle.focus(); } };
  function open() {
    body.hidden = false; toggle.setAttribute('aria-expanded', 'true');
    animate(body, [{ opacity: 0, transform: 'translateY(10px) scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'spring', fill: 'none' });
    document.addEventListener('pointerdown', outside, true); el.addEventListener('keydown', onKey);
  }
  close = () => {
    if (body.hidden) return;
    body.hidden = true; toggle.setAttribute('aria-expanded', 'false');
    document.removeEventListener('pointerdown', outside, true); el.removeEventListener('keydown', onKey);
  };
  el.close = close;
  return el;
}

/* ------------------------------------------------------------------ */
/* Lista de puestos que se reordena con animación                      */
/* ------------------------------------------------------------------ */

/**
 * Forma + color de la respuesta que dio un jugador (para la corrección). `answer`: 0-3 | true | false | null.
 * Al unir, ordenar y escribir no hay marca (null): basta con el ✓ o el ✗, y lo escrito no se enseña a los demás.
 */
export function answerBadge(answer) {
  if (Array.isArray(answer) || typeof answer === 'string') return null;
  if (answer === null || answer === undefined) return h('span.sala-ans.sala-ans--none', { title: 'Sin respuesta', aria: { label: 'sin respuesta' } }, '–');
  // V / F con letra y color neutro: un ✓ o un ✗ de colores se leería como «acierto» o «fallo»
  if (typeof answer === 'boolean') return h('span', { class: ['sala-ans', answer ? 'sala-ans--true' : 'sala-ans--false'], title: answer ? 'Verdadero' : 'Falso', aria: { label: answer ? 'contestó verdadero' : 'contestó falso' } }, answer ? 'V' : 'F');
  return h('span', { class: ['sala-ans', `sala-ans--${'abcd'[answer] ?? 'a'}`], aria: { label: `contestó la ${'ABCD'[answer] ?? ''}` } }, glyph(ANSWER_SHAPES[answer] ?? 'circle'));
}

/**
 * Clasificación viva de la sala. Una fila por jugador (clave = id de asiento); al cambiar el orden las filas se
 * deslizan a su sitio (FLIP, solo transform) y los puntos cuentan hacia arriba.
 * o: { meId, variant: 'side' (columna estrecha / tira en móvil) | 'board' (clasificación grande), label }
 * Métodos: set(players, { phase, reveal (round.reveal | null), animate = true }), anchorOf(playerId) → nodo del avatar
 */
export function RankList(o = {}) {
  const rows = new Map();     // id → { el, score, scoreEl, placeEl, markEl, subEl, value }
  const list = h('ol', { class: ['sala-rank', `sala-rank--${o.variant ?? 'side'}`, o.class], aria: { label: o.label ?? 'Clasificación' } });

  function make(p) {
    const placeEl = h('span.sala-rank__place');
    const scoreEl = h('span.sala-rank__score.t-num', fmtNumber(p.score ?? 0));
    const markEl = h('span.sala-rank__mark');
    const gainEl = h('span.sala-rank__gain');
    const size = o.variant === 'board' ? 44 : 38;
    const el = h('li.sala-rank__row', { dataset: { id: p.id } },
      placeEl,
      // insignia de rango: prendida en la esquina del avatar (no le quita sitio al nombre); los invitados no tienen
      h('span.sala-rank__avatar', seatAvatar(p, p.equipped?.frame && p.equipped.frame !== 'basico' ? Math.round(size * 1.3) : size), RankBadge(p.level, { pin: true })),
      h('span.sala-rank__who', h('span.sala-rank__name', p.name ?? ''), p.id === o.meId ? h('span.chip.sala-rank__me', 'Tú') : null),
      markEl, gainEl, scoreEl);
    return { el, scoreEl, placeEl, markEl, gainEl, value: p.score ?? 0 };
  }

  list.set = (players = [], { phase = null, reveal = null, animate: anim = true } = {}) => {
    const sorted = [...players].sort((a, b) => (a.place ?? 99) - (b.place ?? 99));
    const first = new Map();
    for (const [id, r] of rows) if (r.el.isConnected) first.set(id, r.el.getBoundingClientRect());
    const ids = new Set(sorted.map((p) => p.id));
    for (const [id, r] of rows) if (!ids.has(id)) { r.el.remove(); rows.delete(id); }
    const results = new Map((reveal?.results ?? []).map((x) => [x.playerId, x]));
    sorted.forEach((p, i) => {
      let r = rows.get(p.id);
      if (!r) { r = make(p); rows.set(p.id, r); }
      if (list.children[i] !== r.el) list.insertBefore(r.el, list.children[i] ?? null);
      r.el.classList.toggle('is-me', p.id === o.meId);
      r.el.classList.toggle('is-off', p.connected === false && !p.left);
      r.el.classList.toggle('is-left', !!p.left);
      r.el.classList.toggle('is-answered', phase === 'question' && !!p.answered);
      r.el.title = p.left ? `${p.name} ha salido` : p.connected === false ? `${p.name} se ha desconectado` : '';
      r.placeEl.textContent = String(p.place ?? i + 1);
      r.placeEl.setAttribute('aria-label', `Puesto ${p.place ?? i + 1}`);
      // marca: ✓ «ya ha contestado» durante la pregunta; en la corrección, qué contestó y si acertó
      const res = results.get(p.id);
      if (res) {
        r.markEl.replaceChildren(...[res.answered && res.answer == null ? null : answerBadge(res.answer)].filter(Boolean), h('span', { class: ['sala-rank__ok', res.correct ? 'is-ok' : 'is-bad'], aria: { label: res.correct ? 'acertó' : 'no acertó' } }, glyph(res.correct ? 'check' : 'cross')));
        r.gainEl.textContent = res.points ? fmtSigned(res.points) : '';
      } else {
        r.markEl.replaceChildren(...(phase === 'question' && p.answered ? [h('span.sala-rank__done', { title: 'Ya ha contestado', aria: { label: 'ya ha contestado' } }, glyph('check'))] : []));
        r.gainEl.textContent = '';
      }
      const to = p.score ?? 0;
      if (to !== r.value) {
        if (anim && to > r.value && !reducedMotion()) countUp(r.scoreEl, r.value, to, 700);
        else r.scoreEl.textContent = fmtNumber(to);
        r.value = to;
      }
    });
    if (anim && !reducedMotion()) {
      for (const [id, r] of rows) {
        const a = first.get(id); if (!a) { animate(r.el, [{ opacity: 0, transform: 'scale(.85)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'spring', fill: 'none' }); continue; }
        const b = r.el.getBoundingClientRect();
        const dx = a.left - b.left, dy = a.top - b.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;
        r.el.classList.add('is-moving');
        animate(r.el, [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 620, easing: 'spring', fill: 'none' }).finished.then(() => r.el.classList.remove('is-moving'));
      }
    }
    return list;
  };
  list.anchorOf = (id) => rows.get(id)?.el.querySelector('.sala-rank__avatar') ?? null;
  return list;
}

/* ------------------------------------------------------------------ */
/* Barra de fase (cuenta atrás visual de corrección / clasificación)   */
/* ------------------------------------------------------------------ */

/** Barrita que se vacía hasta una hora local. Métodos: run(endsAtLocal, durationMs), stop(), setLabel(t) */
export function PhaseBar(o = {}) {
  const fill = h('i');
  const label = h('span.sala-phase__label', o.label ?? '');
  const el = h('div.sala-phase', { class: o.class, role: 'status' }, label, h('span.sala-phase__track', { aria: { hidden: 'true' } }, fill));
  let anim = null;
  el.run = (endsAtLocal, durationMs) => {
    anim?.cancel?.();
    const left = Math.max(0, endsAtLocal - Date.now());
    const from = durationMs > 0 ? Math.max(0, Math.min(1, left / durationMs)) : 0;
    el.hidden = false;
    if (reducedMotion() || !fill.animate) { fill.style.transform = `scaleX(${from})`; return el; }
    anim = fill.animate([{ transform: `scaleX(${from})` }, { transform: 'scaleX(0)' }], { duration: Math.max(1, left), easing: 'linear', fill: 'forwards' });
    return el;
  };
  el.stop = () => { anim?.pause?.(); return el; };
  el.setLabel = (t) => { label.textContent = t ?? ''; return el; };
  return el;
}

/* ------------------------------------------------------------------ */
/* Memoria de la partida (para el repaso final y la tira de progreso)  */
/* ------------------------------------------------------------------ */
// El servidor no reenvía las preguntas ya corregidas: se guardan aquí (sessionStorage) a medida que llegan las
// correcciones, para pintar la tira de progreso y el repaso del final aunque se recargue la página. Solo es
// memoria de lo que el servidor ya ha dicho; no se calcula nada.
const MEMO = (code) => `tg:sala:memo:${code}`;
export function loadMemo(code) {
  try { const m = JSON.parse(sessionStorage.getItem(MEMO(code)) ?? 'null'); if (m && typeof m === 'object' && m.items) return m; } catch { /* */ }
  return { first: null, items: {}, rewarded: null };
}
export function saveMemo(code, memo) { try { sessionStorage.setItem(MEMO(code), JSON.stringify(memo)); } catch { /* modo privado */ } }
export function clearMemo(code) { try { sessionStorage.removeItem(MEMO(code)); } catch { /* */ } }

/* ------------------------------------------------------------------ */
/* Premios que se pueden cerrar                                        */
/* ------------------------------------------------------------------ */
/**
 * showRewards con mando para cerrarla: en una sala la partida siguiente puede empezar (revancha, «Otra ronda» del
 * profe) mientras el jugador aún mira sus premios, y la secuencia no puede tapar la pregunta nueva.
 * → { done: Promise<boolean>, close() }. close() aborta el `signal` que recibe showRewards (ui/rewards), que la cierra al momento.
 */
export function openRewards(rewards, opts = {}) {
  const ac = new AbortController();
  // showRewards admite opts.signal: al abortar, la secuencia se cierra al momento y sin sonidos de clic
  const done = showRewards(rewards, { ...opts, signal: ac.signal });
  return { done, close: () => ac.abort() };
}

/** Botón de copiar con respuesta visual. o: { label, text | () => text, done, icon, variant, size } */
export function CopyButton(o = {}) {
  const btn = Button({
    label: o.label ?? 'Copiar', icon: o.icon ?? 'copiar', size: o.size ?? 'sm', variant: o.variant ?? 'secondary', ariaLabel: o.ariaLabel, dataset: o.dataset, class: o.class,
    onClick: async () => {
      const text = typeof o.text === 'function' ? o.text() : o.text;
      let ok = false;
      try { await navigator.clipboard.writeText(text); ok = true; } catch {
        try { const ta = h('textarea', { style: { position: 'fixed', opacity: '0' } }); ta.value = text; document.body.appendChild(ta); ta.select(); ok = document.execCommand('copy'); ta.remove(); } catch { /* */ }
      }
      o.onCopy?.(ok, text);
      if (ok) { btn.setLabel(o.done ?? '¡Copiado!'); btn.setIcon('check'); setTimeout(() => { btn.setLabel(o.label ?? 'Copiar'); btn.setIcon(o.icon ?? 'copiar'); }, 1800); }
    },
  });
  return btn;
}

export { icon };
