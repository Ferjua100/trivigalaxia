// Clásicos · AJEDREZ · LA ESCUELA: un paso de lección o un reto, jugable, y cómo se guarda (docs/AJEDREZ.md §13). La usan leccion.js, retos.js y cola.js.
//
//   Exercise(ctx, { title, sub, back, quiet, onSolved(answers) })  → { el, top, extra, open(step, o), toBoard(), inSight(), say(…), free(), destroy() }
//        el        la pantalla entera: arriba lo que se está haciendo, el tablero, quien te guía y los botones
//        open      pone un paso. o: { head, text, chip }: qué se dice y lo que va sobre los botones
//        onSolved  se llama al resolverlo, con sus respuestas → los botones que salen, o { buttons, text }
//        inSight   ya resuelto, los botones a la vista (al poner algo encima)
//        quiet     mientras se hace, las invitaciones y los avisos esperan, como en una partida · free: ha terminado y ya pueden salir
//        top · extra   dos huecos: la barra de arriba y lo que se quiera poner sobre los botones
//   saveLearned(ctx, id, answers) → { saved, first, rewards }    el premio lo dice el servidor. Sin red se guarda aquí y se manda luego; `refused`: el servidor
//                                                                ha dicho que no vale, y mandarlo otra vez no serviría de nada
//   sendPending(ctx) → cuántas se han guardado ahora
//
// Se falla sin que pase nada: se ve, se dice por qué y se prueba otra vez. A los dos fallos, la pista sale sola. Qué vale y por qué no, en aprender.js.
import { h, mount, reducedMotion, wait } from '/js/core/dom.js';
import { Button } from '/js/ui/index.js';
import { createGuide, icon } from '/js/art/index.js';
import { tts } from '/js/core/tts.js';
import * as avisos from '/js/online/global.js';      // una pestaña de la versión anterior no tiene `studying`
import { piezaEl } from '/js/art/clasicos/ajedrez.js';
import { legalFrom, legalMoves, parseFen } from '/shared/clasicos/ajedrez/reglas.js';
import { hintsOf, openStep, tryStep } from '/shared/clasicos/ajedrez/aprender.js';
import { Back } from '../clasicos/comun.js';
import { boardPrefs, mountBoard } from './tablero.js';

const NOT_YET = { mate: 'Todavía no es mate', check: 'Todavía no es jaque', take: 'Mira otra vez', safe: 'Ahí no está a salvo', stars: '¡Casi!', move: '¡Casi!', quiz: 'Míralo otra vez' };
const BRAVO = { mate: '¡Jaque mate!', check: '¡Jaque!', take: '¡Bien visto!', safe: '¡A salvo!', quiz: '¡Eso es!' }, CHEERS = ['¡Muy bien!', '¡Eso es!', '¡Lo tienes!', '¡Hecho!'];

export function Exercise(ctx, { title, sub, back, backLabel = 'Volver', quiet = false, onSolved }) {
  let step = null, st = null, answers = [], fails = 0, hint = 0, status = 'off', spoken = '', turn = 0, cheer = 0, last = null, dead = false;
  let board = null, flip = null;
  const guide = createGuide({ size: null, mood: 'happy' });
  const headEl = h('b'), textEl = h('p'), bubble = h('div.le-dice.es-muda', { role: 'status' }, headEl, textEl);
  const h1 = h('b.le-titulo'), small = h('small'), top = h('div.le-arriba'), tab = h('div.le-tab'), chips = h('div.le-chips'), choices = h('div.le-opciones', { role: 'group', aria: { label: 'Respuestas' } }), extra = h('div.le-extra', { role: 'status' }), foot = h('div.le-foot');
  const voice = h('button.cla-volver.le-voz', { type: 'button', aria: { label: 'Escuchar' }, dataset: { act: 'escuchar' }, 'on:click': () => { if (!tts.speak(spoken, { force: true })) ctx.sfx.play('click'); } }, icon('altavoz-voz', { size: null }));
  voice.hidden = !tts.supported;
  const el = h('div.le', h('header.le-cab', Back({ label: backLabel, onClick: () => { ctx.sfx.play('back'); back(); } }), h('h1', { tabindex: '-1', 'data-autofocus': '' }, h1, small), voice), top, tab,
    h('div.le-aviso', h('span.le-guia', { aria: { hidden: 'true' } }, guide.el), bubble), h('div.le-lado', chips, choices, extra, foot));

  /* ---------- lo que se dice ---------- */
  function say(head, text = '', { mood = 'happy', kind = '', speak = true, read = '' } = {}) {
    headEl.textContent = head; textEl.textContent = text; textEl.hidden = !text;
    bubble.className = `le-dice ${kind}`; guide.setMood(mood);
    spoken = [head, text, read].filter(Boolean).map((x) => (/[.!?…:]$/.test(x) ? x : `${x}.`)).join(' ');
    if (speak) tts.speak(spoken);
  }
  const button = (label, onClick, o = {}) => Button({ label, onClick, ...o });
  const hintBtn = () => button('Una pista', () => giveHint(), { icon: 'cerebro', variant: 'info', dataset: { act: 'pista' } });
  const retryBtn = () => button('Probar otra', () => again(), { icon: 'recargar', dataset: { act: 'otra' } });
  const startOver = () => button('Otra vez', () => { ctx.sfx.play('whoosh'); restart(); toBoard(); }, { icon: 'recargar', variant: 'secondary', dataset: { act: 'empezar' } });
  /** Al botón que toca, cuando el tablero ya ha dejado el foco donde quería (al coronar, en la casilla). Y ya resuelto, a la vista: en pantallas bajas queda debajo. */
  const toFoot = () => { const mine = turn; setTimeout(() => { if (dead || mine !== turn) return; foot.querySelector('.btn')?.focus({ preventScroll: true }); inSight(); }); };
  const inSight = () => { if (!dead && status === 'done') foot.scrollIntoView({ block: 'nearest', behavior: reducedMotion() ? 'auto' : 'smooth' }); };
  /** Lo que se puede pulsar mientras se piensa. */
  function paintFoot() {
    if (status !== 'play') return;
    mount(foot, step.kind === 'quiz' ? null : hint < 2 ? hintBtn() : null, step.kind === 'stars' && st.used ? startOver() : null);
  }

  /* ---------- el tablero ---------- */
  const newBoard = () => { board = mountBoard(tab, { flip, theme: boardPrefs().theme, help: true, confirm: false, sfx: ctx.sfx, legal, onMove, onRefuse }); };
  const legal = (square) => (status === 'play' && step.kind !== 'quiz' ? legalFrom(st.pos, square).filter((m) => !step.only || m.piece === step.only) : []);
  function show(o = {}, how) {
    if (o.pos) last = o.last ?? null;
    board.set({ marks: step.kind === 'quiz' ? step.marks ?? [] : [], attackers: [], stars: st.left, turn: status === 'play' && step.kind !== 'quiz' ? st.pos.turn : null, ...o }, how);
  }
  /** Con el teclado, a la pieza que se puede mover: así no hay que ir a buscarla. */
  function toBoard() {
    if (step.kind === 'quiz') { choices.querySelector('button')?.focus({ preventScroll: true }); return; }
    const one = legalMoves(st.pos).find((m) => !step.only || m.piece === step.only);
    if (one) board.focus(one.from);
  }
  const chipsNow = () => {
    if (step.kind === 'stars') mount(chips, h('div.le-estrellas', { role: 'img', aria: { label: `${step.stars.length - st.left.length} de ${step.stars.length} estrellas` } }, step.stars.map((_, i) => icon(i < step.stars.length - st.left.length ? 'estrella' : 'estrella-vacia', { size: null }))));
    else if (step.kind === 'quiz') mount(chips); else { const w = st.pos.turn === 'w'; mount(chips, h('span.le-turno', { class: { 'es-negras': !w } }, piezaEl(w ? 'wK' : 'bK', { title: false }), h('b', w ? 'Juegan blancas' : 'Juegan negras'))); }
  };

  /* ---------- un paso ---------- */
  let intro = {};
  function open(next, o = {}) {
    step = next; intro = o; fails = hint = 0; turn++;
    if (quiet && !ctx.signal.aborted) avisos.studying?.(el, true);      // si ya se ha ido, nadie lo quitaría
    const now = openStep(step), side = step.kind !== 'quiz' && now.pos.turn === 'b';
    st = now;
    if (!board) { flip = side; newBoard(); } else if (side !== flip) { flip = side; board.option({ flip }); }
    mount(extra); paintChoices();
    restart(true);
  }
  /** Desde el principio. Si el rival mueve antes, se ve su jugada. */
  async function restart(first = false) {
    const mine = ++turn;
    st = openStep(step); answers = []; status = 'play';
    say(intro.head ?? step.title, intro.text ?? step.text ?? '', { mood: 'cheer', read: step.kind === 'quiz' ? step.options.map((x, i) => `${i + 1}: ${x}.`).join(' ') : '' });
    chipsNow(); paintFoot(); foot.hidden = false;
    if (step.before && first && !reducedMotion()) {
      status = 'before';
      show({ pos: parseFen(step.fen, { kings: false }).pos, last: null });
      await wait(900);
      if (dead || mine !== turn) return;
      status = 'play';
      show({ pos: st.pos, last: { from: step.before.slice(0, 2), to: step.before.slice(2, 4) } }, { animate: true });
    } else show({ pos: st.pos, last: step.before ? { from: step.before.slice(0, 2), to: step.before.slice(2, 4) } : null }, { animate: false });
    paintFoot();
  }
  function onRefuse(from, to) {
    if (status !== 'play') return;
    const { status: s, why } = tryStep(step, st, { from, to });
    if (s !== 'no') return;
    show({ pos: st.pos, last, marks: why.squares }); say('Ahí no puede ir', why.text, { mood: 'think' });
  }
  function onMove({ from, to, promo = null }) {
    if (status !== 'play') return;
    answer({ from, to, ...(promo && { promo }) }, { from, to });
  }
  function answer(one, move = null) {
    const out = tryStep(step, st, one), before = st.left.length;
    if (out.status === 'no') { board.back(); show({ pos: st.pos, last, marks: out.why.squares }); say('Ahí no puede ir', out.why.text, { mood: 'think' }); return; }
    answers.push(one); st = out.state;
    if (out.status === 'go') {
      const got = st.left.length < before;
      ctx.sfx.play(got ? 'star' : 'pop'); hint = 0;
      show({ pos: st.pos, last: move }, { animate: true }); chipsNow(); paintFoot();
      const n = step.max - st.used, k = st.left.length, moves = n === 1 ? 'una jugada' : `${n} jugadas`;
      say(got ? '¡Una más!' : 'Sigue', got ? `${k === 1 ? 'Queda una estrella' : `Quedan ${k} estrellas`}, y tienes ${moves}.` : `${n === 1 ? 'Te queda' : 'Te quedan'} ${moves}.`, { mood: 'cheer' });
      return;
    }
    if (out.status === 'again') {
      status = 'again'; fails++;
      ctx.sfx.play('pop');
      show({ pos: out.end, last: move ?? last, ...(step.kind !== 'quiz' && { marks: out.why.squares }) }, { animate: true });
      say(NOT_YET[step.kind], out.why.text, { mood: 'think' });
      if (step.kind === 'quiz') { status = 'play'; answers = []; markChoice(one); return; }        // solo se manda la que acierta
      mount(foot, retryBtn(), fails < 2 ? hintBtn() : null);
      toFoot();
      return;
    }
    status = 'done';
    ctx.sfx.play('correct');
    show({ pos: out.end, last: move ?? last, stars: [] }, { animate: true }); chipsNow();
    if (step.kind === 'quiz') markChoice(one, true);
    say(BRAVO[step.kind] ?? CHEERS[cheer++ % CHEERS.length], step.done ?? '', { mood: 'celebrate', kind: 'es-bien' });
    mount(foot, onSolved([...answers]) ?? []);
    toFoot();
  }
  /** Después de verlo: las estrellas empiezan otra vez; lo demás, desde donde estaba. */
  function again() {
    ctx.sfx.play('whoosh');
    const late = fails >= 2;
    restart(); toBoard();
    if (late) giveHint(true);
  }
  /** Primero se enciende la pieza; luego, la casilla. */
  function giveHint(alone = false) {
    if (status === 'again') { restart(); }
    if (status !== 'play' || hint >= 2) return;
    let way = hintsOf(step, st);
    if (!way && step.kind === 'stars' && st.used) {                                  // con las jugadas que quedan ya no se llega: señalar algo sería engañar
      ctx.sfx.play('whoosh'); restart(); way = hintsOf(step, st); hint = 2;
      show({ pos: st.pos, last, marks: [way.from, way.to] }); say('Mejor empezamos otra vez', 'Desde ahí ya no llegabas. Empieza por aquí.', { mood: 'cheer' });
      paintFoot(); board.focus(way.to); return;
    }
    if (!way) return;
    hint++;
    show({ pos: st.pos, last, marks: hint === 1 ? [way.from] : [way.from, way.to] });
    say(alone ? 'Te doy una pista' : 'Una pista', hint === 1 ? 'Mueve esta pieza.' : 'Y va aquí.', { mood: 'cheer' });
    paintFoot(); board.focus(hint === 1 ? way.from : way.to);
  }

  /* ---------- las preguntas ---------- */
  function paintChoices() {
    choices.hidden = step.kind !== 'quiz';
    choices.classList.remove('es-hecha');
    mount(choices, step.kind === 'quiz' ? step.options.map((x, i) => h('button.le-op', { type: 'button', dataset: { opcion: String(i) }, 'on:click': () => { if (status === 'play') answer(i); } }, h('b', x))) : null);
  }
  function markChoice(i, right = false) {
    choices.children[i]?.classList.add(right ? 'es-bien' : 'es-probada');
    if (!right && fails >= 2) choices.children[step.right]?.classList.add('es-pista');
    if (right) { choices.classList.add('es-hecha'); for (const b of choices.children) b.setAttribute('aria-disabled', 'true'); }
  }

  const free = () => avisos.studying?.(el, false);
  const setTitle = (a, b) => { h1.textContent = a; small.textContent = b; };
  setTitle(title, sub);
  return {
    el, top, extra, open, say, setTitle, toBoard, inSight, free, get status() { return status; },
    /** ¿Está el foco en el tablero? Ahí, Escape suelta la pieza: no sale de la pantalla. */
    onBoard: () => tab.contains(document.activeElement),
    /** Se queda lo que hay a la vista, sin dejar mover: ha llegado un rival, o se ha acabado. */
    stop() { turn++; status = 'off'; },
    foot: (...kids) => { mount(foot, kids); toFoot(); },
    destroy() { free(); dead = true; turn++; board?.destroy(); guide.destroy(); tts.cancel(); },
  };
}

/* ---------- guardar ---------- */
const KEY = 'tg:ajedrez:por-guardar';
const all = () => { try { return JSON.parse(localStorage.getItem(KEY)) ?? {}; } catch { return {}; } };
function change(user, id, answers) {
  const now = all(), mine = { ...now[user] };
  if (answers) mine[id] = answers; else delete mine[id];
  if (Object.keys(mine).length) now[user] = mine; else delete now[user];
  try { localStorage.setItem(KEY, JSON.stringify(now)); } catch { /* modo privado */ }
}
async function post(ctx, id, answers) {
  const user = ctx.session.me?.id;
  try {
    const { first, rewards } = await ctx.api.post('/classics/chess/learned', { id, answers }, { silent429: true });
    change(user, id, null);
    if (first) ctx.session.refresh().catch(() => {});
    return { saved: true, first, rewards };
  } catch (e) {
    const refused = [400, 404].includes(e?.status);
    if (refused) change(user, id, null);        // eso no se va a poder guardar nunca
    return { saved: false, refused, code: e?.code, status: e?.status };
  }
}
export function saveLearned(ctx, id, answers) { change(ctx.session.me?.id, id, answers); return post(ctx, id, answers); }
/** Lo que se quedó sin guardar. A la primera que falle, se deja para otro rato. */
export async function sendPending(ctx, { except = null } = {}) {
  let n = 0;
  for (const [id, answers] of Object.entries(all()[ctx.session.me?.id] ?? {})) {
    if (id === except || ctx.signal.aborted) continue;
    const { saved, status } = await post(ctx, id, answers);
    if (saved) n++; else if (![400, 404].includes(status)) break;
  }
  return n;
}
export const pendingIds = (ctx) => Object.keys(all()[ctx.session.me?.id] ?? {});
/** Mientras se está en la pantalla, lo que falte se vuelve a mandar cada poco y al volver la red. */
export function keepSending(ctx, onSaved = () => {}) {
  let busy = false;
  const go = async () => { if (busy || !pendingIds(ctx).length) return; busy = true; const n = await sendPending(ctx); busy = false; if (n && !ctx.signal.aborted) onSaved(n); };
  ctx.interval(go, 20_000); ctx.on(window, 'online', go);
  return go;
}
