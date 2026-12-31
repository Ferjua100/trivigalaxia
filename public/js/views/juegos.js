// TriviGalaxia — ¿A QUÉ JUGAMOS HOY? · #/juegos (docs/CRUCIGRAMAS.md §6.8)
//
// Una tarjeta grande por juego (el registro es core/games.js; el dibujo, art/crucigramas/portal.js) con lo pendiente de cada uno
// y el último marcado. Al entrar cada día, antes de elegir, el día nuevo y su premio (juegos/dia-nuevo.js). Sale al entrar sin destino y desde «Cambiar de juego». Encima de las tarjetas, lo que no puede costar un
// toque más por haber varios juegos: la partida a medias, los deberes del alumno y los accesos del profe. En la cabecera, los
// códigos (sala o clase) y los ajustes, por donde se llega a la Zona de adultos.
// Con un solo juego (el profe ha apagado los demás, o no hay otro) no hay nada que elegir: se sigue hasta su inicio.
//
// Teclado: flechas para pasar de una tarjeta a otra, Intro para entrar.

import { h, useCss, fx } from '/js/core/dom.js';
import { control, onControl } from '/js/core/control.js';
import { availableGames, blockedText, GAMES, lastGame, noticesReady } from '/js/core/games.js';
import { resumeGame } from '/js/core/launch.js';
import { Button, toast } from '/js/ui/index.js';
import { icon, logoEl } from '/js/art/index.js';
import { glyph } from '/js/ui/glyphs.js';
import { CRU_PORTAL_CSS, portalArt } from '/js/art/crucigramas/portal.js';
import { HomeworkStrip } from './inicio/deberes.js';
import { TeacherStrip } from './inicio/clases-profe.js';
import { installNavBadges } from './inicio/comun.js';
import { greetNewDay } from './juegos/dia-nuevo.js';
import { halfDone, openPath, pendingOf } from './juegos/pendiente.js';

const LINES = { trivia: 'Preguntas de todo, planetas y premios', crosswords: 'Palabras escondidas en un montón de mapas', torres: 'Cartas, torres y cálculo mental' };
/** La de Clásicos, según los juegos que tenga encendidos. */
function lineOf(id) {
  if (id !== 'classics') return LINES[id] ?? '';
  const [draw, cards, chess] = ['draw', 'cards', 'chess'].map((mode) => control.modeOn(mode)), mesa = cards && chess ? 'cartas y ajedrez' : cards ? 'La Última Carta' : chess ? 'ajedrez' : '';
  if (draw) return `Dibuja y adivina${mesa ? `, ${mesa}` : ', con tu clase'}`;
  return `${cards && chess ? 'La Última Carta y ajedrez' : cards ? 'La Última Carta' : chess ? 'Ajedrez' : 'Juegos de mesa'}, con tus amigos`;
}

export default async function juegos(ctx) {
  const { session, store } = ctx;
  const css = Promise.all(['/js/art/art.css', CRU_PORTAL_CSS, '/css/views/inicio.css', '/css/views/juegos.css'].map(useCss));
  // recién entrado con la contraseña, los avisos (qué juegos hay, qué queda pendiente) aún no han llegado
  if (!noticesReady()) await session.refresh();
  await css;
  if (!stillHere() || !session.me) return h('div');
  const go = (id) => ctx.navigate(openPath(id, session.me));
  // su dibujo trae la baraja entera: se espera aquí para que la tarjeta salga ya pintada
  if (availableGames().some((game) => game.id === 'classics')) { await import('/js/art/clasicos/portada.js').catch(() => {}); if (!stillHere()) return h('div'); }
  if (availableGames().some((game) => game.id === 'torres')) { await import('/js/art/torres/portada.js').catch(() => {}); if (!stillHere()) return h('div'); }
  if (availableGames().length < 2) {
    ctx.navigate(openPath(availableGames()[0].id, session.me), { replace: true });
    return h('div');
  }
  installNavBadges();

  const notices = () => store.get('meta')?.notices ?? {};
  const me = session.me;

  /* ---------- la partida a medias, los deberes y el profe: un solo toque, como siempre ---------- */
  const halfTitle = h('strong'), halfSub = h('span');
  let resuming = false;
  const half = h('button.inicio-hw.has-work.juegos__half', {
    type: 'button', hidden: true, 'data-focus-key': 'juegos-seguir',
    'on:click': async () => {
      if (resuming) return;
      resuming = true;
      ctx.sfx.play('clickBig');
      try { await resumeGame(ctx, { from: '/inicio' }); } finally { resuming = false; }
    },
  },
  h('span.inicio-hw__icon', { aria: { hidden: 'true' } }, icon('jugar', { size: null })),
  h('span.inicio-hw__text', halfTitle, halfSub), h('span.inicio-hw__go', { aria: { hidden: 'true' } }, glyph('next')));
  function paintHalf() {
    const g = notices().soloGame;
    const hw = ['homework', 'assignment'].includes(g?.mode);
    half.hidden = !g || (hw && homework.tells?.());        // los deberes a medias ya los dice su recuadro
    if (half.hidden) return;
    halfTitle.textContent = halfDone(g.mode);
    halfSub.textContent = hw ? 'Tus respuestas están guardadas. ¡Sigue!' : 'Trivial · continúa donde lo dejaste';
  }
  const homework = HomeworkStrip(ctx);
  const teacher = TeacherStrip(ctx);
  const strips = h('div.juegos__strips', half, homework.el, teacher.el);

  /* ---------- tarjetas ---------- */
  let portal = null, signature = '';
  function games() {
    const last = lastGame();
    return availableGames().map((game) => ({
      id: game.id, name: game.name, line: lineOf(game.id), last: game.id === last,
      pending: pendingOf(game.id, notices(), { modeOn: control.modeOn, isTeacher: me.isTeacher, strips: true }),
    }));
  }
  const cards = () => [...portal.querySelectorAll('.cru-juego')];
  function paint() {
    homework.paint(); paintHalf(); teacher.paint();
    strips.hidden = [...strips.children].every((n) => n.hidden);
    const list = games(), next = JSON.stringify(list);
    if (next === signature) return;
    signature = next;
    const focused = portal ? cards().indexOf(document.activeElement) : -1;
    const fresh = portalArt(list, { hello: `¡Hola, ${me.username}!`, onOpen: (id) => { ctx.sfx.play('clickBig'); go(id); } });
    fresh.querySelector('.cru-portal__cabecera').after(strips);
    fresh.querySelectorAll('.cru-juego').forEach((card, i) => {
      const { id, name, pending, last } = list[i];
      card.dataset.focusKey = `juego-${id}`;
      card.setAttribute('aria-label', [name, lineOf(id), ...pending.map((p) => p.text), last ? 'El último que jugaste' : null].filter(Boolean).join('. '));
    });
    if (portal) portal.replaceWith(fresh);
    portal = fresh;
    (cards()[list.findIndex((g) => g.last)] ?? cards()[0]).dataset.autofocus = '';
    if (focused >= 0) (cards()[focused] ?? cards()[0]).focus({ preventScroll: true });
  }

  const head = h('header.juegos__top',
    h('span.juegos__logo', logoEl({ size: null, variant: 'horizontal', title: 'TriviGalaxia' })),
    h('span.juegos__actions',
      me.isTeacher ? null : Button({ label: 'Tengo un código', icon: 'llave', variant: 'secondary', size: 'sm', class: 'juegos__code', onClick: () => ctx.navigate('/unirse'), attrs: { 'data-focus-key': 'juegos-codigo' } }),
      Button({ label: 'Ajustes', icon: 'ajustes', variant: 'secondary', size: 'sm', class: 'juegos__settings', onClick: () => ctx.navigate('/ajustes'), attrs: { 'data-focus-key': 'juegos-ajustes' } })));
  paint();
  const el = h('section.juegos', head, portal);
  fx.stagger(cards(), { step: 80 });

  homework.load().then(paint).catch(() => {});       // sin conexión se queda con lo que se sabía
  teacher.load().catch(() => {});
  ctx.onCleanup(store.subscribe('meta', () => { if (availableGames().length > 1) paint(); }));
  // el profe apaga un juego con esta pantalla abierta: si solo queda uno, no hay nada que elegir
  const alone = () => {
    if (availableGames().length > 1) return paint();
    const off = GAMES.find((game) => game.mode && !control.modeOn(game.mode));
    if (off) toast(blockedText(off.id), { type: 'info', id: 'juego-apagado', duration: 6000 });
    return ctx.navigate(openPath(availableGames()[0].id, session.me), { replace: true });
  };
  onControl(ctx, alone);

  const move = (step) => {
    const list = cards(), i = list.indexOf(document.activeElement);
    list[(i < 0 ? 0 : i + step + list.length) % list.length]?.focus();
  };
  ctx.keys({ ArrowRight: () => move(1), ArrowDown: () => move(1), ArrowLeft: () => move(-1), ArrowUp: () => move(-1) });
  // lo primero del día, antes de elegir: los días que ha venido y su premio
  // y al acabar (los premios no devuelven el foco), otra vez en su tarjeta: Intro abre el juego
  const backToCard = () => { if (!ctx.signal.aborted && document.activeElement === document.body) portal.querySelector('[data-autofocus]')?.focus({ preventScroll: true }); };
  return { el, onShow: () => { greetNewDay(ctx).catch(() => {}).then(backToCard); } };
}

/** Mientras se esperaba a los avisos, quizá ya se iba a otra parte (`?volver=`, un código pendiente…). */
const stillHere = () => /^#\/juegos(\?|$)/.test(location.hash);
