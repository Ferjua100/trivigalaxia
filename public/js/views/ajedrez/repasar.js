// Clásicos · AJEDREZ · REPASAR (docs/AJEDREZ.md §14.4): la partida, paso a paso, con palabras. Sin motor que juzgue: lo que se dice son hechos.
//
//   Replay({ moves, white, black, sub, end, at, flip, date, onBack, onEnd, back }) → { el, go(n), destroy() }
//     moves         la lista de jugadas del motor, 'e2e4e7e5…'      white · black   { name, avatar?, frame?, seat? }
//     sub           lo de debajo del título      end   lo último que se dice («Jaque mate con la torre»)      at   por qué media jugada se empieza (0: el principio)
//     result        '1-0' | '0-1' | '1/2-1/2', para «Copiar jugadas»      date  cuándo fue (ISO)
//     onBack()      el botón de volver      onEnd()  una vez, al llegar a la última
//   openReplay(opts) → { close() }      lo mismo, encima de lo que haya (el final). host: dónde · under: [lo que queda debajo] · onClose()
//   La vista por defecto: #/ajedrez/repasar/:id, una de «Partidas». Al llegar al final se manda `reviewed`, una vez.
import { h, mount, useCss } from '/js/core/dom.js';
import { api } from '/js/core/api.js';
import { keys } from '/js/core/keys.js';
import { tts } from '/js/core/tts.js';
import { Button, EmptyState, iconNode, toast } from '/js/ui/index.js';
import { anyModalOpen } from '/js/ui/modal.js';
import { avatarWithFrame, createGuide, icon } from '/js/art/index.js';
import { piezaEl } from '/js/art/clasicos/ajedrez.js';
import { applyMove, checkers, startPosition } from '/shared/clasicos/ajedrez/reglas.js';
import { toPgn } from '/shared/clasicos/ajedrez/notacion.js';
import { ENDS } from '/shared/clasicos/ajedrez/opciones.js';
import { GAME_NAME } from '/shared/constants.js';
import { boardPrefs, mountBoard } from './tablero.js';
import { chessSfx, soundOf } from './sonido.js';
import { SEAT_COLORS, moveList, round } from './piezas.js';
import { aloud, createVoice, endText, follow } from './voz.js';
import { volver } from '../clasicos/volver.js';

const STEP_MS = 1400;
const css = () => Promise.all([useCss('/css/views/ajedrez-mesa.css'), useCss('/css/views/ajedrez-tablero.css'), useCss('/js/art/clasicos/ajedrez.css'), useCss('/css/views/clasicos.css')]);

export function Replay({ moves, white, black, sub = '', end = '', at = 0, flip = false, result = null, date = null, onBack = null, onEnd = null }) {
  void css();
  const juego = follow(moves), { hist, game } = juego, total = hist.length, prefs = boardPrefs(), who = { w: white, b: black };
  const spots = [startPosition()]; for (const x of hist) spots.push(applyMove(spots.at(-1), x.move));
  let n = -1, timer = 0, dead = false, told = false;

  const face = (p, c) => {
    const el = h('span.aj-cara', { aria: { hidden: 'true' } }, p.avatar ? avatarWithFrame(p.avatar, p.frame ?? null, { size: null }) : h('span.re-pieza', piezaEl(`${c}K`, { title: false })), h('i.aj-cara__color', { class: `es-${c}` }, piezaEl(`${c}K`, { title: false })));
    el.style.setProperty('--pc', SEAT_COLORS[p.seat ?? (c === 'w' ? 0 : 1)]); return h('span.re-quien', el, h('b', p.name));
  };
  const title = h('h1', { tabindex: '-1' }, 'La partida, paso a paso'), site = h('div.aj-sitio');
  const board = mountBoard(site, { flip, readOnly: true, help: true, theme: prefs.theme, coords: prefs.letters ? undefined : false, sfx: false });
  const guide = createGuide({ size: '100%', mood: 'happy', title: null }), tTitle = h('b'), tText = h('p');
  const listen = h('button.aj-oir', { type: 'button', hidden: !tts.supported, aria: { label: 'Escuchar' }, title: 'Escuchar', dataset: { act: 'escuchar' }, 'on:click': () => tts.speak(aloud(`${tTitle.textContent}. ${tText.textContent}`), { force: true }) }, icon('altavoz-voz', { size: null }));
  const list = moveList({ onPick: (i) => { stop(); go(i + 1); } });
  const fill = h('i'), range = h('input', { type: 'range', min: '0', max: String(total), step: '1', value: '0', aria: { label: 'Por qué jugada vamos' }, 'on:input': () => { stop(); go(Number(range.value)); } });
  const marks = hist.map((x, i) => { const check = /[+#]$/.test(x.san); if (!check && !x.move.take) return null; const m = h('span', { class: check ? 'es-jaque' : '' }); m.style.left = `${((i + 1) / Math.max(1, total)) * 100}%`; return m; });
  const bar = h('div.re-barra', h('div.re-barra__c', { aria: { hidden: 'true' } }, fill, marks), range);
  const b = (label, art, fn, cls, act) => { const x = round(label, art, cls, fn); x.dataset.act = act; return x; };
  const first = b('Al principio', h('span.re-dos', iconNode('back'), iconNode('back')), () => { stop(); go(0); }, 'es-primera', 'principio'), prev = b('Atrás', iconNode('back'), () => { stop(); go(n - 1); }, 'es-gran', 'atras'), next = b('Adelante', h('span.re-gira', iconNode('back')), () => { stop(); go(n + 1); }, 'es-gran', 'adelante');
  const auto = b('Verla sola', icon('jugar', { size: null }), () => (timer ? stop() : run()), 'es-play', 'sola'), turn = b('Girar el tablero', h('span.re-girar', { aria: { hidden: 'true' } }, '⇅'), () => { flip = !flip; board.option({ flip }); }, '', 'girar');
  const copy = b('Copiar jugadas', icon('copiar', { size: 26 }), copyMoves, 'es-copiar', 'copiar');
  const el = h('section.aj-mesa.re', { aria: { label: 'La partida, paso a paso' } }, h('header.aj-cab', onBack ? round('Volver', iconNode('back'), 'es-salir', () => onBack()) : null, h('span.aj-cab__t', title, sub ? h('small', sub) : null), copy),
    h('div.aj-arriba.re-gente', face(white, 'w'), h('i', 'contra'), face(black, 'b')), site, h('div.aj-aviso', h('span.aj-aviso__guia', { aria: { hidden: 'true' } }, guide.el), h('div.aj-aviso__t', tTitle, tText, listen)), h('div.aj-lado', list.el, bar, h('div.re-mandos', first, prev, auto, next, turn)));
  const voice = createVoice(el);

  function go(to, { quiet = false } = {}) {
    const next2 = Math.max(0, Math.min(total, to)); if (next2 === n || dead) return;
    const one = Math.abs(next2 - n) === 1, forward = next2 > n; n = next2;
    const x = hist[n - 1], pos = spots[n], move = x?.move ?? null;
    board.set({ pos, last: move, attackers: checkers(pos), arrows: move ? [{ from: move.from, to: move.to }] : [] }, { animate: one && !quiet });
    if (one && forward && !quiet) chessSfx.play(soundOf(move, /[+#]$/.test(x.san)));
    tTitle.textContent = x ? x.words : 'Empieza la partida';
    const step = x ? `Jugada ${x.n}, de ${who[x.color].name}.` : total ? 'Toca la flecha para verla.' : 'No llegó a haber jugadas.';
    tText.textContent = n === total && end ? `${step} ${end}${/[.!?]$/.test(end) ? '' : '.'}` : step;
    fill.style.transform = `scaleX(${total ? n / total : 0})`; range.value = String(n); range.setAttribute('aria-valuetext', x ? x.words : 'El principio');
    first.disabled = prev.disabled = n === 0; next.disabled = n === total; auto.disabled = !total;
    if (document.activeElement === document.body && !quiet) (n === total ? prev : next).focus({ preventScroll: true });
    list.set(hist, { at: n - 1, letters: prefs.words });
    guide.setMood(n === total && total ? 'cheer' : 'happy');
    if (!quiet) { voice.say(`${tTitle.textContent}. ${tText.textContent}`); if (!timer) voice.read(tTitle.textContent); }
    if (n === total && total && !told) { told = true; onEnd?.(); }
  }
  function run() {
    if (n >= total) go(0, { quiet: true });
    auto.setAttribute('aria-label', 'Parar'); auto.title = 'Parar'; auto.replaceChildren(icon('pausa', { size: null }));
    const beat = () => { timer = setTimeout(() => { go(n + 1); if (n < total) beat(); else stop(); }, STEP_MS); }; beat();
  }
  function stop() { if (!timer) return; clearTimeout(timer); timer = 0; auto.setAttribute('aria-label', 'Verla sola'); auto.title = 'Verla sola'; auto.replaceChildren(icon('jugar', { size: null })); }
  async function copyMoves() {
    const day = date ? new Date(date) : null, text = toPgn(result ? { ...game, end: { winner: result === '1-0' ? 'w' : result === '0-1' ? 'b' : null, reason: game.end?.reason ?? '' } } : game, { event: GAME_NAME, white: white.name, black: black.name, ...(day && !Number.isNaN(day.getTime()) ? { date: `${day.getFullYear()}.${String(day.getMonth() + 1).padStart(2, '0')}.${String(day.getDate()).padStart(2, '0')}` } : {}) });
    try { await navigator.clipboard.writeText(text); toast.success('Jugadas copiadas. Ya las puedes pegar.', { id: 'copiar' }); }
    catch { toast.info('Este navegador no deja copiar desde aquí.', { id: 'copiar' }); }
  }
  const offKeys = keys.bind({ ArrowLeft: () => { if (anyModalOpen()) return false; stop(); go(n - 1); }, ArrowRight: () => { if (anyModalOpen()) return false; stop(); go(n + 1); }, Home: () => { stop(); go(0); }, End: () => { stop(); go(total); } }, { repeat: true });
  go(Math.min(at, total), { quiet: true });
  return { el, title, go: (to) => { stop(); go(to); }, get at() { return n; }, destroy() { dead = true; clearTimeout(timer); offKeys(); board.destroy(); list.destroy(); guide.destroy(); voice.stop(); el.remove(); } };
}

/** Encima de la pantalla del final. Al cerrar, el foco vuelve a donde estaba. */
export function openReplay(o = {}) {
  const back = document.activeElement, under = o.under ?? []; let open = true;
  const close = () => { if (!open) return; open = false; offEsc(); r.destroy(); box.remove(); under.forEach((x) => x.removeAttribute('inert')); if (back?.isConnected) back.focus({ preventScroll: true }); o.onClose?.(); };
  const r = Replay({ ...o, onBack: close }), box = h('div.re-encima', { role: 'dialog', aria: { modal: 'true', label: 'La partida, paso a paso' } }, r.el);
  const offEsc = keys.bind({ Escape: () => { if (anyModalOpen()) return false; close(); } });
  (o.host ?? document.body).append(box); under.forEach((x) => x.setAttribute('inert', ''));
  r.title.focus({ preventScroll: true });
  return { close };
}

/* ───── la vista ───── */
const HOME = '/clasicos/mias';
export default async function view(ctx) {
  await css();
  const root = h('section.view--full.re-vista'), out = () => { volver(ctx, HOME); };
  ctx.keys({ Escape: () => { if (anyModalOpen()) return false; ctx.sfx.play('back'); out(); return undefined; } });
  let game;
  try { game = await api.get(`/classics/chess/games/${encodeURIComponent(ctx.params.id)}`); } catch (e) {
    if (e?.name === 'AbortError') throw e;
    return h('section.view', EmptyState({ title: 'Esa partida ya no está', text: 'Se guardan las últimas.', action: Button({ label: 'Ver mis partidas', onClick: out }) }));
  }
  const { color, reason } = game, me = ctx.session.me ?? {}, mine = { name: me.username ?? 'Tú', seat: 0 }, rival = { name: game.rival?.name ?? 'Alguien que ya no está', seat: 1 };      // sin avatares: del rival solo se guarda quién era, y las dos salen con su rey
  const white = color === 'w' ? mine : rival, black = color === 'w' ? rival : mine, winner = game.result === 'won' ? color : game.result === 'lost' ? (color === 'w' ? 'b' : 'w') : null, moves = game.moves ?? '';
  let r;
  try {
    const juego = follow(moves), count = Math.ceil(juego.hist.length / 2), plays = `${count} ${count === 1 ? 'jugada' : 'jugadas'}`, name = (c) => (c === 'w' ? white : black).name;
    const sub = `${winner ? `Ganó ${name(winner)}` : game.result === 'draw' ? 'Tablas: un empate' : 'Guardada para otro día'} · ${plays}`;
    r = Replay({ moves, white, black, sub, flip: color === 'b', result: winner ? (winner === 'w' ? '1-0' : '0-1') : game.result === 'draw' ? '1/2-1/2' : null, date: game.endedAt, onBack: out,
      end: ENDS[reason]?.again ? 'Aquí la dejasteis.' : ENDS[reason] ? endText(reason, juego, { name, winner }) : '',
      onEnd: () => { if (!game.reviewed) { game.reviewed = true; api.post(`/classics/chess/games/${encodeURIComponent(ctx.params.id)}/reviewed`, {}).catch(() => { game.reviewed = false; }); } } });
  } catch (e) { console.error('[ajedrez] repasar', e); return h('section.view', EmptyState({ title: 'No hemos podido abrir la partida', text: 'Prueba con otra.', action: Button({ label: 'Ver mis partidas', onClick: out }) })); }
  mount(root, r.el);
  ctx.onCleanup?.(() => r.destroy());
  return root;
}
