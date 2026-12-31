// TriviGalaxia · «El Gran Viaje» · EL MARCO de los minijuegos: explicación (el guía de quien mira, la frase y un dibujo que se mueve), reloj, quién ha
// terminado, solución y elegir objeto. Contrato: docs/TABLERO-ONLINE.md §8.3. Encargo D.
//
//   MiniFrame(host, env) → { el, stage, update(game, you), demo(módulo), watch(mini), pause(on), left(), destroy() }
//        stage      donde se monta el minijuego            demo(m)    el módulo ya ha llegado: se pone su teatrillo
//        watch()    aquí hoy no se juega (se descansa o se ha entrado tarde): se mira      left()   ms que quedan de este tramo
//   La frase del final, lo de cada cual y las respuestas buenas: cierre.js
//
// Cada juego puede exportar `finale({ mapa, well, crew, calm, shared })`: el dibujo de cómo ha acabado la cosa, que sale con la solución.
import { h, fx, animate, reducedMotion, centerOf } from '/js/core/dom.js';
import { tts } from '/js/core/tts.js';
import { sfx } from '/js/audio/sfx.js';
import { Button } from '/js/ui/button.js';
import { glyph } from '/js/ui/glyphs.js';
import { TimeBar } from '/js/ui/timers.js';
import { preloadPictures } from '/js/ui/picture.js';
import { particles } from '/js/fx/particles.js';
import { guideEl } from '/js/art/guias/index.js';
import { avatarUse } from '/js/art/tablero/piezas.js';
import { sceneEl } from '/js/art/viaje/escenas.js';
import { miniIconEl } from '/js/art/viaje/minis.js';
import { BOARD_TIMES, MINIS } from '/shared/tablero/online.js';
import { ITEMS, RULES } from '/shared/tablero/mecanicas.js';
import { SolutionList, closing } from './cierre.js';
import { ItemPick } from './objetos.js';
import { crewOf, mapaOf, speaker } from './piezas.js';

const PARTS = { mirar: 'A mirar', jugar: 'Tiempo' };
const LAST_MS = BOARD_TIMES.lastMs ?? 15_000;      // una pestaña abierta con los números de antes no lo tiene
/** Qué se gana, dicho ANTES de jugar: quien no lo supera no se lleva nada, y eso no puede ser una sorpresa. */
const prizeText = (M) => (M.together ? 'Si lo conseguís, elegís un truco para el dado.' : 'Si lo consigues, eliges un truco para el dado.');

export function MiniFrame(host, env) {
  const mapa = mapaOf(env), calm = () => env.calm || reducedMotion();
  const icon = h('span.vm-top__icon', { aria: { hidden: 'true' } }), title = h('h1.vm-top__name', { tabindex: '-1' }), who = h('ul.vm-who'), live = h('p.sr-only', { role: 'status', aria: { live: 'polite' } });
  const bar = TimeBar({ warnAt: 5, label: 'Tiempo que queda', icon: 'cronometro' }), barName = h('span.vm-top__part');
  const back = h('div.vm-back', { aria: { hidden: 'true' } }), stage = h('div.vm-stage'), panel = h('div.vm-panel');
  const el = h('section.vm', { dataset: { mapa }, aria: { label: 'Minijuego' } }, back,
    h('div.vm-in', h('header.vm-top', icon, title, h('div.vm-top__time', barName, bar), who), stage, panel), live);
  host.replaceChildren(el);
  let key = null, clock = null, now = null, demoSlot = null, pick = null, paused = false, frozen = 0, dead = false, looking = false, small = null, foot = null, seen = { own: null, hits: new Map() };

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
  /** Lo mismo para el lector de pantalla y, con el ajuste «voz», en voz alta. */
  const tell = (t) => { say(t); tts.speak(t); };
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
    const { mini } = game, M = MINIS[mini.id], prize = prizeText(M), spoken = `${M.name}. ${M.text} ${prize}`, count = TimeBar({ warnAt: 0, sound: false, showNumber: false, icon: false, label: 'Empieza en' });
    small = count;
    demoSlot = h('div.vm-ex__demo');
    const go = h('p.vm-ex__go', h('span', '¡Preparaos!'), count);
    panel.replaceChildren(h('div.vm-ex',
      h('div.vm-ex__head', miniIconEl(mini.id), h('div', h('h1.vm-ex__name', { tabindex: '-1' }, M.name), h('p', { class: ['vm-ex__kind', M.together ? 'is-all' : null] }, glyph(M.together ? 'heart' : 'star'), M.together ? 'Se juega en equipo' : 'Cada cual con el suyo'))),
      demoSlot,
      h('div.vm-ex__say', guideEl({ size: null, mood: 'point', animated: !calm() }), h('div.vm-ex__bubble', h('div', h('p', M.text), h('p', prize)), speaker(() => tts.speak(spoken, { force: true }), 'Escuchar la explicación'))), go));
    const card = panel.firstChild;
    animate(card, [{ opacity: 0, transform: 'translateY(34px) scale(.9)' }, { opacity: 1, transform: 'none' }], { duration: 520, easing: 'spring', fill: 'backwards' });
    card.querySelector('h1').focus({ preventScroll: true });
    say(`Minijuego: ${spoken}`); sfx.play('reveal'); tts.speak(spoken);
    preloadPictures(env.br.you?.mini?.preload ?? []);
  }

  /* ---------- solución ---------- */
  /** Lo que queda para leer y «Seguir»: quien ya ha leído lo dice, y cuando están todos no se espera al reloj. */
  function ReadFoot(mini) {
    const count = TimeBar({ warnAt: 0, sound: false, showNumber: false, icon: false, label: 'Tiempo para leer' }), wait = h('p.vm-end__wait', { role: 'status' });
    small = count;
    let sent = false;
    const go = Button({ label: 'Seguir', variant: 'success', class: 'vm-end__go', onClick: () => { if (sent || paused) return; sent = true; set(now); env.br.act('next').catch(() => { sent = false; if (!dead && now?.stage === 'solucion') set(now); }); } });
    function set(m) {
      const ok = sent || m.done?.includes(env.you.id), had = go.contains(document.activeElement);
      go.hidden = ok; wait.textContent = ok ? 'Esperando a los demás…' : '';
      if (ok && had) panel.querySelector('h1')?.focus({ preventScroll: true });
    }
    set(mini);
    return { el: h('div.vm-end__foot', count, go, wait), set };
  }
  function solve(game, you) {
    const { mini } = game, m = you.mini ?? {}, rests = mini.resting?.includes(you.id), { title: text, line } = rests ? { title: 'La próxima vez, ¡a jugar!', line: null } : closing(mini, m, seen);
    foot = rests ? null : ReadFoot(mini);
    const hero = h('div.vm-end__hero', { aria: { hidden: 'true' } }), many = m.solution?.length ?? 0;
    panel.replaceChildren(h('div', { class: ['vm-end', m.well ? 'is-well' : null] }, hero, h('div.vm-end__paper', h('div.vm-end__head', h('h1.vm-end__title', { tabindex: '-1' }, text), line ? h('p.vm-end__mine', line) : null), many ? h('div.vm-end__scroll', { tabindex: '0', role: 'region', aria: { label: 'Soluciones' } }, SolutionList(m.solution, env.ctx)) : null, foot?.el)));
    const shared = mini.shared ?? {};
    env.load(mini.id)?.then((mod) => { if (!dead && now?.stage === 'solucion') hero.replaceChildren(mod.finale?.({ mapa, well: m.well, crew: crewOf(env), calm: calm(), shared }) ?? guideEl({ size: null, mood: m.well ? 'celebrate' : 'happy', animated: !calm() })); }, () => {});
    const paper = panel.querySelector('.vm-end__paper');
    animate(paper, [{ opacity: 0, transform: 'translateY(40px) scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: 460, easing: 'spring', fill: 'backwards' });
    panel.querySelector('h1').focus({ preventScroll: true });
    tell(`${text} ${line ?? ''}`);
    sfx.play(m.well ? 'win' : 'reveal');
    if (m.well && !calm()) setTimeout(() => { if (!dead && hero.isConnected) { const at = centerOf(hero); particles.confetti({ x: at.x, y: at.y, count: 60, spread: 80 }); } }, 260);
  }

  /* ---------- elegir objeto ---------- */
  /** Quien no elige: a su guía y algo bueno que ya tiene. No se dice quién elige ni por qué. */
  function meanwhile({ item, hits = 0 }) {
    const own = item ? `Tú sigues con el tuyo: ${ITEMS[item].name}.` : hits >= RULES.hits ? `Tus ${RULES.hits} estrellitas te dan uno en tu turno.` : hits ? `Llevas ${hits} de ${RULES.hits} estrellitas. ¡Con todas, te llevas uno!` : `Con ${RULES.hits} estrellitas también te llevas uno.`;
    return { text: 'Están eligiendo truco…', own: `${own} Seguimos en cuanto elijan.`, el: h('div.vm-watch', guideEl({ size: null, mood: 'happy', animated: !calm() }), h('p', own, h('br'), 'Seguimos en cuanto elijan.')) };
  }
  function choose(game, you) {
    const m = you.mini ?? {}, cards = m.cards ?? [], me = game.players.find((p) => p.id === you.id), waits = cards.length ? null : meanwhile(me);
    // con un minuto para elegir, la barra no se ve ni corre hasta los últimos segundos (update): al empezar, a quien le falta elegir le suena un aviso
    let warned = waits || game.ms <= LAST_MS;
    small = TimeBar({ warnAt: 0, sound: false, showNumber: false, icon: false, label: waits ? 'Seguimos en' : 'Tiempo para elegir', onSecond: () => { if (!warned && !env.you.mini?.card) sfx.play('notify'); warned = true; } });
    const text = waits?.text ?? '¿Con cuál te quedas?', mine = '¡Tuyo! Esperamos a los demás…', head = h('h1.vm-prize__title', { tabindex: '-1' }, m.card ? mine : text);
    pick = waits ? null : ItemPick({ cards, have: me.item, onPick: (id) => { head.textContent = mine; env.br.act('card', { id }).catch((e) => { pick?.untake?.(); head.textContent = text; if (!e?.isNetwork) say(e?.message ?? ''); }); } });
    panel.replaceChildren(h('div.vm-prize', head, (waits ?? pick).el, small));
    panel.querySelector('h1').focus({ preventScroll: true });
    if (waits) tell(`${text} ${waits.own}`); else { say(`${text} Elige con las teclas ${cards.length > 2 ? '1 a 3' : '1 y 2'}.`); tts.speak(text); }
    sfx.play(waits ? 'pop' : 'unlock');
    if (m.card) pick?.taken(m.card, { quiet: true });
  }

  /** Aquí no se juega: quien descansa ve el decorado y a su guía, sin que nadie lo cuente como un fallo. */
  function watch(mini) {
    if (looking) return; looking = true;
    const rest = mini.resting?.includes(env.you.id);
    stage.replaceChildren(h('div.vm-watch', guideEl({ size: null, mood: 'wave', animated: !calm() }), h('p', rest ? 'Este minijuego lo verás en la próxima partida. ¡Anima a los demás!' : 'Este ya ha empezado. ¡En el siguiente entras!')));
  }

  return {
    el, stage, left, watch,
    update(game, you) {
      const { mini } = game, M = MINIS[mini.id], k = `${game.id}/${game.trip?.round}/${mini.id}/${mini.stage}`;
      env.you = you; now = mini;
      paintWho(mini);
      if (k !== key) {
        const first = key?.split('/').slice(0, 3).join('/') !== k.split('/').slice(0, 3).join('/');
        key = k; clock = null; small = null; foot = null; pick?.destroy(); pick = null; looking = false; tts.cancel();
        el.dataset.stage = mini.stage; el.dataset.mini = mini.id;
        if (first) { seen = { own: null, hits: new Map() }; icon.replaceChildren(miniIconEl(mini.id)); title.textContent = M.name; }
        panel.hidden = mini.stage === 'juega'; stage.hidden = !panel.hidden;
        if (mini.stage === 'explica') explain(game);
        else if (mini.stage === 'solucion') solve(game, you);
        else if (mini.stage === 'objeto') choose(game, you);
        else { panel.replaceChildren(); demoSlot = null; title.focus({ preventScroll: true }); if (!calm()) fx.popIn(icon); sfx.play('whoosh'); }
        if (mini.stage !== 'juega') bar.stop();
      }
      if (mini.stage === 'juega') {
        const { own } = you.mini ?? {}; if (own) { seen.own = own; if (own.last && 'card' in own.last) seen.hits.set(own.last.card, own.last.correct); }
        const part = mini.parts?.[mini.part ?? 0] ?? { id: 'jugar', ms: game.ms };
        barName.textContent = PARTS[part.id] ?? 'Tiempo';
        setClock(bar, `${mini.part}`, part.ms, mini.partEndsAt ?? game.endsAt);
      } else if (small) setClock(small, mini.stage, mini.stage === 'objeto' ? Math.min(game.ms, LAST_MS) : game.ms, game.endsAt);
      if (mini.stage === 'solucion') foot?.set(mini);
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
