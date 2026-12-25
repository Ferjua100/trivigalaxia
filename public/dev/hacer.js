// Demo de «poner el reloj» y «pagar con monedas» con las preguntas de content/hands-questions y sin servidor: aquí la pantalla SÍ sabe las respuestas.
// Se abre con `node tools/dev-static.mjs 4201` en /dev/hacer.html. Solo para desarrollo.
//   ?q=relojes-2-501 (qué pregunta)  &pon=265 | 200,100,2,2 (lo que ya está puesto)  &corrige=1 (y comprobado)  &corrige=0 (se acabó el tiempo sin tocar nada)
//   &vista=partida | pizarra | lista (miniaturas de todas)   &votos=1 (pizarra: el reparto)
//   &calma=1  &grande=1  &contraste=1  &lectura=1  &nav=0 (sin la barra de abajo)
// window.demo: { board, layout, q } para las pruebas con navegador.
import { h } from '/js/core/dom.js';
import { prefs } from '/js/core/store.js';
import { Button, Chip, FormatAnswer, FormatBoard, GameHud, GameLayout, HandsThumb, PowerupBar, PowerupButton, QuestionCard, QuestionProgress, ScoreCounter, TimerRing, showVerdict } from '/js/ui/index.js';
import { handsTally, isHandsRight, publicHands, solutionOf } from '/shared/hands.js';
import { POWERUPS } from '/shared/constants.js';
import { sfx } from '/js/audio/sfx.js';

const P = new URLSearchParams(location.search), on = (k) => P.get(k) === '1', root = document.documentElement, host = document.getElementById('demo');
for (const [k, c] of [['calma', 'reduce-motion'], ['grande', 'large-text'], ['contraste', 'high-contrast'], ['lectura', 'dyslexia']]) root.classList.toggle(c, on(k));
if (on('calma')) prefs.set('reducedMotion', true);
const json = (u) => fetch(u).then((r) => r.json());
const [clocks, coins, images] = await Promise.all([json('/content/hands-questions/relojes.json'), json('/content/hands-questions/dinero.json'), json('/content/images.json')]);
const all = [...clocks.questions, ...coins.questions], full = all.find((q) => q.id === P.get('q')) ?? all[3];
const image = full.img && images[full.img] ? { src: `/img/q/${images[full.img].f}`, alt: full.alt, w: images[full.img].w, h: images[full.img].h } : null;
const q = { id: full.id, d: full.d, t: full.t, q: full.q, image, hands: publicHands(full) }, solution = solutionOf(full);
const correct = solution.right ?? solution.way, put = P.get('pon'), given = put === null ? null : put.includes(',') || full.t === 'pay' ? put.split(',').map(Number) : Number(put);
const demo = window.demo = { q: full };

function game() {
  const card = QuestionCard({ text: q.q, image: q.image, category: full.t === 'clock' ? 'Planeta Tictac' : 'Planeta Hucha', categoryIcon: full.t === 'clock' ? '⏰' : '🐷', difficulty: q.d, chips: [Chip({ icon: 'aventura', label: 'Nivel 3' })], onSpeak: () => {} });
  const ring = TimerRing({ size: '5.6rem', warnAt: 5 }), score = ScoreCounter({ value: 1250 });
  ring.set(31_000, 60_000);
  const board = FormatBoard({ onSelect: (value) => judge(value) }), next = Button({ label: 'Siguiente', iconRight: 'next', size: 'lg', shine: true, onClick: () => location.reload() });
  const bar = h('div.partida-pw', PowerupBar({ items: Object.keys(POWERUPS).map((id) => h('span.partida-pw__slot', PowerupButton({ id, count: 1 }))) }));
  next.hidden = true;
  const hud = GameHud({ left: [Button({ icon: 'pausa', iconOnly: true, variant: 'secondary', ariaLabel: 'Pausa' }), QuestionProgress({ total: 10, index: 3, results: [true, true, false] })], center: ring, right: [score] });
  const layout = GameLayout({ hud, main: [card, h('div.partida-answers', board)], bottom: [board.actions, bar, next], class: 'partida-play' });
  host.className = 'partida'; host.replaceChildren(layout); layout.setMedia(q); board.setQuestion(q);
  function judge(value, { quiet = false } = {}) {
    const right = isHandsRight(full, value);
    board.reveal({ correct, chosen: value, texts: solution, animate: !quiet });
    if (!quiet) { sfx.play(right ? 'correct' : 'wrong'); showVerdict(right, { points: right ? 150 : undefined, at: card, text: right ? undefined : '¡La próxima sale!' }); }
    setTimeout(() => { card.showExplanation(full.x, { correct: right, title: right ? '¡Muy bien!' : 'No pasa nada. Mira:' }); bar.hidden = true; next.hidden = false; host.classList.add('is-next'); }, quiet ? 0 : 600);
  }
  Object.assign(demo, { board, layout, card, judge });
  if (given !== null) board.setValue(given);
  if (P.has('corrige')) judge(on('corrige') ? given : null, { quiet: !on('anima') });
}
function projector() {
  const board = FormatBoard({ readOnly: true, question: q });
  host.className = 'hd-board clase-play'; host.replaceChildren(h('h1', q.q), board);
  const answers = full.t === 'clock' ? [...Array(9).fill(correct[0]), ...Array(6).fill(265), ...Array(3).fill(325), 60, 120, null] : [...Array(9).fill(correct), ...Array(4).fill([200, 100, 2, 2]), ...Array(3).fill([200, 100]), [200]];
  if (on('votos')) board.reveal({ correct, chosen: null, texts: solution, votes: handsTally(full, answers) });
  Object.assign(demo, { board });
}
const list = () => { host.className = 'hd-list'; host.replaceChildren(...all.map((one) => { const s = solutionOf(one), way = s.right?.[0] ?? s.way; return h('article', h('p', h('b', one.q)), h('div.picrow', HandsThumb(one, { answer: way, size: 'md' }), HandsThumb(one, { answer: way, kind: 'bad', size: 'sm' })), FormatAnswer(one, { chosen: one.t === 'clock' ? 270 : [200, 50] }), FormatAnswer(one, { chosen: way })); })); };
({ pizarra: projector, lista: list }[P.get('vista')] ?? game)();
if (P.get('nav') !== '0') document.body.append(h('nav.hd-nav', all.map((one) => h('a', { href: `?q=${one.id}`, aria: { current: one.id === full.id ? 'page' : null } }, one.id))));
demo.ready = true;
