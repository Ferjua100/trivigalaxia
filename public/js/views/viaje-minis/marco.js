// TriviGalaxia · «El Gran Viaje» · EL MARCO de los minijuegos: explicación (Lumi, la frase y un dibujo que se mueve), reloj, quién ha
// terminado, solución y elegir objeto. Contrato: docs/TABLERO-ONLINE.md §8.3. Encargo D.
//
//   MiniFrame(host, env) → { el, stage, update(game, you), demo(módulo), watch(mini), pause(on), left(), destroy() }
//        stage      donde se monta el minijuego            demo(m)    el módulo ya ha llegado: se pone su teatrillo
//        watch()    aquí hoy no se juega (se descansa o se ha entrado tarde): se mira      left()   ms que quedan de este tramo
//   SolutionList(soluciones) → nodo     las preguntas de `you.mini.solution` con su respuesta buena y la tuya. Igual en los seis
//
// Cada juego puede exportar `finale({ mapa, well, crew, calm, shared })`: el dibujo de cómo ha acabado la cosa, que sale con la solución.
import { h, fx, animate, reducedMotion, listText, centerOf } from '/js/core/dom.js';
import { tts } from '/js/core/tts.js';
import { sfx } from '/js/audio/sfx.js';
import { glyph } from '/js/ui/glyphs.js';
import { TimeBar } from '/js/ui/timers.js';
import { PictureThumb, preloadPictures } from '/js/ui/picture.js';
import { withTexts } from '/js/ui/formats.js';
import { particles } from '/js/fx/particles.js';
import { lumiEl } from '/js/art/mascot.js';
import { avatarUse } from '/js/art/tablero/piezas.js';
import { sceneEl } from '/js/art/viaje/escenas.js';
import { miniIconEl } from '/js/art/viaje/minis.js';
import { answerText } from '/shared/formats.js';
import { MINIS } from '/shared/tablero/online.js';
import { ItemPick } from './objetos.js';
import { crewOf, mapaOf, speaker } from './piezas.js';

const PARTS = { mirar: 'A mirar', jugar: 'Tiempo' };
const cardText = (c) => (typeof c === 'string' ? c : c?.text ?? ''), cardPic = (c) => (typeof c === 'string' ? null : c?.image ?? null);
const chip = (c) => h('span.vm-sol__chip', cardPic(c) ? PictureThumb(cardPic(c), { size: 'xs', alt: cardText(c) }) : null, cardText(c) ? h('span', cardText(c)) : null);

/** La respuesta buena, dibujada según el formato: la fila en orden, las parejas o la opción con su imagen. */
function goodAnswer(q, right) {
  if (q.t === 'order' && Array.isArray(right)) return h('ol.vm-sol__row', right.map((i) => h('li', chip(q.items?.[i]))));
  if (q.t === 'match' && Array.isArray(right)) return h('ul.vm-sol__pairs', (q.left ?? []).map((l, i) => h('li', chip(l), h('i', { aria: { hidden: 'true' } }, '='), chip(q.right?.[right[i]]))));
  const pic = q.optionImages?.[right];
  return h('p.vm-sol__ok', glyph('check'), pic ? PictureThumb(pic, { size: 'sm', alt: q.options?.[right] ?? '', decorative: !!q.options?.[right] }) : null, h('b', h('span.sr-only', 'La respuesta es: '), answerText(q, right)));
}
/** Lo que se hizo, sin nota ni color: es para acordarse, no para señalar. */
function myAnswer(q, mine) {
  if (mine === null || mine === undefined || q.t === 'order' || q.t === 'match') return null;
  const text = Array.isArray(mine) ? listText(mine.map((i) => q.options?.[i]).filter(Boolean)) : answerText(q, mine);
  return text ? h('p.vm-sol__mine', Array.isArray(mine) ? 'Has apagado: ' : 'Has dicho: ', h('span', text)) : null;
}
export function SolutionList(solution) {
  return h('ol', { class: ['vm-sol', solution.length > 2 ? 'is-many' : null] }, solution.map(({ question, reveal = {}, mine }) => {
    const q = withTexts(question, reveal.texts) ?? question;
    return h('li.vm-sol__item', q.image ? PictureThumb(q.image, { size: 'md', zoom: true }) : null,
      h('div.vm-sol__txt', h('p.vm-sol__q', q.q), goodAnswer(q, reveal.correctAnswer), myAnswer(q, mine), reveal.explanation ? h('p.vm-sol__why', reveal.explanation) : null));
  }));
}

const headline = (mini, well) => {
  const all = MINIS[mini.id].together;
  if (well === true) return all ? '¡Lo habéis conseguido!' : '¡Conseguido!';
  if (well === false) return all ? '¡Qué buen intento! La próxima, seguro.' : '¡Buen intento! Así era:';
  return 'Así era:';
};

export function MiniFrame(host, env) {
  const mapa = mapaOf(env), calm = () => env.calm || reducedMotion();
  const icon = h('span.vm-top__icon', { aria: { hidden: 'true' } }), title = h('h1.vm-top__name', { tabindex: '-1' }), who = h('ul.vm-who'), live = h('p.sr-only', { role: 'status', aria: { live: 'polite' } });
  const bar = TimeBar({ warnAt: 5, label: 'Tiempo que queda', icon: 'cronometro' }), barName = h('span.vm-top__part');
  const back = h('div.vm-back', { aria: { hidden: 'true' } }), stage = h('div.vm-stage'), panel = h('div.vm-panel');
  const el = h('section.vm', { dataset: { mapa }, aria: { label: 'Minijuego' } }, back,
    h('div.vm-in', h('header.vm-top', icon, title, h('div.vm-top__time', barName, bar), who), stage, panel), live);
  host.replaceChildren(el);
  let key = null, clock = null, now = null, demoSlot = null, pick = null, paused = false, frozen = 0, dead = false, looking = false, small = null;

  /* ---------- el fondo se pinta para la forma del hueco y solo se repite si cambia de verdad ---------- */
  let ratio = 0, redraw = 0;
  const paintScene = () => {
    const w = el.clientWidth, hh = el.clientHeight; if (!w || !hh) return;
    const r = w / hh; if (Math.abs(r - ratio) / r < 0.12) return;
    ratio = r; back.replaceChildren(sceneEl(mapa, { w, h: hh }));
  };
  const ro = new ResizeObserver(() => { clearTimeout(redraw); if (!ratio) paintScene(); else redraw = setTimeout(paintScene, 160); });
  ro.observe(el); paintScene();

  const say = (t) => { live.textContent = ''; requestAnimationFrame(() => { if (!dead) live.textContent = t; }); };
  const left = () => (paused ? frozen : clock ? Math.max(0, clock.end - Date.now()) : 0);
  /** Pone en hora un reloj solo si es otro tramo o ha cambiado de verdad (una respuesta no lo mueve). */
  function setClock(bars, id, ms, endsAt) {
    if (endsAt == null) return;
    const end = Date.now() + env.br.left(endsAt);
    if (clock?.id === id && Math.abs(clock.end - end) < 350) return;
    clock = { id, end, ms };
    if (paused) { frozen = Math.max(0, end - Date.now()); bars.set(frozen, ms); } else bars.start(ms, { endsAt: end, hold: ms });
  }

  function paintWho(mini) {
    const crew = crewOf(env), sig = JSON.stringify([crew, mini.done, mini.resting]);
    if (who.dataset.sig === sig) return;
    who.dataset.sig = sig;
    const had = new Set([...who.querySelectorAll('.is-done')].map((n) => n.dataset.id));
    who.replaceChildren(...crew.map((p) => {
      const rest = mini.resting?.includes(p.id), done = mini.done?.includes(p.id), me = p.id === env.you.id;
      const li = h('li', { class: ['vm-who__p', { 'is-done': done, 'is-rest': rest, 'is-me': me }], dataset: { id: p.id }, title: p.name }, avatarUse(p.avatar), done ? h('span.vm-who__ok', glyph('check')) : null,
        h('span.sr-only', `${me ? 'Tú' : p.name}${rest ? ', descansa en este' : done ? ', ha terminado' : ''}`));
      if (done && !had.has(p.id)) animate(li, [{ transform: 'none' }, { transform: 'translateY(-10px) rotate(-6deg)' }, { transform: 'none' }], { duration: 420, easing: 'out', fill: 'none' });
      return li;
    }));
  }

  /* ---------- explicación ---------- */
  function explain(game) {
    const { mini } = game, M = MINIS[mini.id], count = TimeBar({ warnAt: 0, sound: false, showNumber: false, icon: false, label: 'Empieza en' });
    small = count;
    demoSlot = h('div.vm-ex__demo');
    const go = h('p.vm-ex__go', h('span', '¡Preparaos!'), count);
    panel.replaceChildren(h('div.vm-ex',
      h('div.vm-ex__head', miniIconEl(mini.id), h('div', h('h1.vm-ex__name', { tabindex: '-1' }, M.name), h('p', { class: ['vm-ex__kind', M.together ? 'is-all' : null] }, glyph(M.together ? 'heart' : 'star'), M.together ? 'Se juega en equipo' : 'Cada cual con el suyo'))),
      demoSlot,
      h('div.vm-ex__say', lumiEl({ size: null, mood: 'point', animated: !calm() }), h('div.vm-ex__bubble', h('p', M.text), speaker(() => tts.speak(`${M.name}. ${M.text}`, { force: true }), 'Escuchar la explicación'))), go));
    const card = panel.firstChild;
    animate(card, [{ opacity: 0, transform: 'translateY(34px) scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 520, easing: 'spring', fill: 'backwards' });
    card.querySelector('h1').focus({ preventScroll: true });
    say(`Minijuego: ${M.name}. ${M.text}`); sfx.play('reveal'); tts.speak(`${M.name}. ${M.text}`);
    preloadPictures(env.br.you?.mini?.preload ?? []);
  }

  /* ---------- solución ---------- */
  function solve(game, you) {
    const { mini } = game, m = you.mini ?? {}, rests = mini.resting?.includes(you.id), text = rests ? 'La próxima vez, ¡a jugar!' : headline(mini, m.well);
    const hero = h('div.vm-end__hero', { aria: { hidden: 'true' } }), many = m.solution?.length ?? 0;
    panel.replaceChildren(h('div', { class: ['vm-end', m.well ? 'is-well' : null] }, hero, h('div.vm-end__paper', h('h1.vm-end__title', { tabindex: '-1' }, text), many ? h('div.vm-end__scroll', { tabindex: '0', role: 'region', aria: { label: 'Soluciones' } }, SolutionList(m.solution)) : null)));
    const shared = mini.shared ?? {};
    env.load(mini.id)?.then((mod) => { if (!dead && now?.stage === 'solucion') hero.replaceChildren(mod.finale?.({ mapa, well: m.well, crew: crewOf(env), calm: calm(), shared }) ?? lumiEl({ size: null, mood: m.well ? 'celebrate' : 'happy', animated: !calm() })); }, () => {});
    const paper = panel.querySelector('.vm-end__paper');
    animate(paper, [{ opacity: 0, transform: 'translateY(40px) scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 460, easing: 'spring', fill: 'backwards' });
    panel.querySelector('h1').focus({ preventScroll: true });
    say(text);
    sfx.play(m.well ? 'win' : 'reveal');
    if (m.well && !calm()) setTimeout(() => { if (!dead && hero.isConnected) { const at = centerOf(hero); particles.confetti({ x: at.x, y: at.y, count: 60, spread: 80 }); } }, 260);
  }

  /* ---------- elegir objeto ---------- */
  function choose(game, you) {
    const m = you.mini ?? {}, cards = m.cards ?? [], me = game.players.find((p) => p.id === you.id), count = TimeBar({ warnAt: 0, sound: false, showNumber: false, icon: false, label: 'Tiempo para elegir' });
    small = count;
    pick = cards.length ? ItemPick({ cards, have: me?.item ?? null, onPick: (id) => env.br.act('card', { id }).catch((e) => { pick?.untake?.(); if (!e?.isNetwork) say(e?.message ?? ''); }) }) : null;
    const text = !cards.length ? '¡Seguimos el viaje!' : cards.length === 1 ? '¡Esto es para ti!' : '¿Con cuál te quedas?';
    panel.replaceChildren(h('div.vm-prize', h('h1.vm-prize__title', { tabindex: '-1' }, text), pick?.el ?? h('div.vm-prize__none', lumiEl({ size: null, mood: 'wave', animated: !calm() })), cards.length > 1 ? count : null));
    panel.querySelector('h1').focus({ preventScroll: true });
    say(`${text}${cards.length > 1 ? ' Elige con las teclas 1 a 3.' : ''}`);
    sfx.play(cards.length ? 'unlock' : 'pop');
    if (m.card) pick?.taken(m.card, { quiet: true });
  }

  /** Aquí no se juega: quien descansa ve el decorado y a Lumi, sin que nadie lo cuente como un fallo. */
  function watch(mini) {
    if (looking) return; looking = true;
    const rest = mini.resting?.includes(env.you.id);
    stage.replaceChildren(h('div.vm-watch', lumiEl({ size: null, mood: 'wave', animated: !calm() }), h('p', rest ? 'Este minijuego lo verás en la próxima partida. ¡Anima a los demás!' : 'Este ya ha empezado. ¡En el siguiente entras!')));
  }

  return {
    el, stage, left, watch,
    update(game, you) {
      const { mini } = game, M = MINIS[mini.id], k = `${game.id}/${game.trip?.round}/${mini.id}/${mini.stage}`;
      env.you = you; now = mini;
      paintWho(mini);
      if (k !== key) {
        const first = key?.split('/').slice(0, 3).join('/') !== k.split('/').slice(0, 3).join('/');
        key = k; clock = null; small = null; pick?.destroy(); pick = null; looking = false; tts.cancel();
        el.dataset.stage = mini.stage; el.dataset.mini = mini.id;
        if (first) { icon.replaceChildren(miniIconEl(mini.id)); title.textContent = M.name; }
        panel.hidden = mini.stage === 'juega'; stage.hidden = !panel.hidden;
        if (mini.stage === 'explica') explain(game);
        else if (mini.stage === 'solucion') solve(game, you);
        else if (mini.stage === 'objeto') choose(game, you);
        else { panel.replaceChildren(); demoSlot = null; title.focus({ preventScroll: true }); if (!calm()) fx.popIn(icon); sfx.play('whoosh'); }
        if (mini.stage !== 'juega') bar.stop();
      }
      if (mini.stage === 'juega') {
        const part = mini.parts?.[mini.part ?? 0] ?? { id: 'jugar', ms: game.ms };
        barName.textContent = PARTS[part.id] ?? 'Tiempo';
        setClock(bar, `${mini.part}`, part.ms, mini.partEndsAt ?? game.endsAt);
      } else if (small) setClock(small, mini.stage, game.ms, game.endsAt);
      if (mini.stage === 'objeto' && you.mini?.card) pick?.taken(you.mini.card);
    },
    demo(mod) {
      if (!demoSlot?.isConnected || demoSlot.firstChild) return;
      demoSlot.append(mod.demo({ calm: calm(), mapa }));
      fx.fadeIn?.(demoSlot);
    },
    pause(on) {
      if (on === paused) return;
      if (on) { frozen = left(); paused = true; bar.pause(); small?.pause(); } else { paused = false; clock = null; }
      el.classList.toggle('is-paused', on);
    },
    destroy() { dead = true; ro.disconnect(); clearTimeout(redraw); bar.destroy(); small?.destroy(); pick?.destroy(); tts.cancel(); el.remove(); },
  };
}
