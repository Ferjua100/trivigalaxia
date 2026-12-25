// TriviGalaxia · «El Gran Viaje» · MINIJUEGO «A todo motor» (juntos): la nave lleva a toda la gente; cada acierto enciende un motor.
// Contrato: docs/TABLERO-ONLINE.md §8.2. Encargo D.
//   Se escribe con la pieza de siempre (ui/write.js): su teclado de números, sus teclas y su Comprobar. Con el teclado del móvil abierto la
//   nave se encoge y el campo queda a la vista. «¡Casi!»: una letra; se repasa y se manda otra vez, sin borrar nada.
import { h, animate, reducedMotion, wait } from '/js/core/dom.js';
import { sfx } from '/js/audio/sfx.js';
import { WriteBox } from '/js/ui/write.js';
import { particles } from '/js/fx/particles.js';
import { root, P, stroke } from '/js/art/core.js';
import { shipEl } from '/js/art/viaje/motor.js';
import { Prompt, Pill, crewOf, demoBox, flyTo, mapaOf } from './piezas.js';

export const id = 'motor';
const crewAvatars = (env) => crewOf(env).map((p) => p.avatar);
const spark = () => { const s = root('0 0 60 60'); s.append(P('M34 4L10 34H27L22 56L50 24H32Z', '#FFD23F', stroke('#7A4B00', 4))); return s; };

export const demo = ({ mapa }) => { const ship = shipEl(mapa, { of: 3, crew: ['lumi'] }); ship.set(1); return demoBox('motor', [ship, h('div.vm-demo__write', h('i', '4'), h('i', '+'), h('i', '3'), h('i', '='), h('b', '7'))]); };
export function finale({ mapa, well, crew, shared }) {
  const of = shared?.of ?? 4, ship = shipEl(mapa, { of, crew: crew.map((p) => p.avatar) });
  ship.set(well ? of : shared?.engines ?? 1); if (well) setTimeout(() => ship.launch(true), 500); else ship.classList.add('is-hop');
  return ship;
}

export function mount(stage, env) {
  const shared = env.br.game?.mini?.shared ?? {}, ship = shipEl(mapaOf(env), { of: shared.of ?? 4, crew: crewAvatars(env) });
  const card = Prompt({ zoom: true }), pill = Pill(), box = WriteBox({ onSelect: (text) => answer(text), hint: false, animateIn: false });
  const play = h('div.vm-play', card, box), end = h('p.vm-wait', '¡Motores listos! A ver si despega…');
  end.hidden = true;
  const el = h('div.vm-g.vm-g--motor.gplay', h('div.vm-ship-box', ship, pill), play, end);
  stage.append(el);
  let own = null, seen = null, shown = null, busy = false, paused = false, dead = false, showing = false;

  async function answer(text) {
    if (busy || paused || !own || own.done || !text) { box.unlock(); return; }
    busy = true;
    try { if (await env.send({ card: own.card, answer: text }) === null) box.unlock(); } catch { box.unlock(); pill.say('Escríbelo otra vez.', 'info', 2000); }
    busy = false;
  }
  function fire(on, quiet) {
    const fresh = ship.set(on);
    if (quiet || !fresh.length) return;
    sfx.play('powerup');
    if (reducedMotion()) return;
    for (const m of fresh) particles.sparks(m, { color: '#FF9A1F', count: 14 });
    animate(ship.querySelector('.vm-ship__body'), [{ transform: 'none' }, { transform: 'translate(-3px, 3px) rotate(-1deg)' }, { transform: 'translate(3px, -4px) rotate(1deg)' }, { transform: 'none' }], { duration: 420, easing: 'out', fill: 'none' });
  }
  /** Se ve un momento cómo se escribe y se pasa a la siguiente. */
  async function result(last, next) {
    showing = true;
    box.reveal({ correct: last.correctAnswer, chosen: last.answer, ok: last.correct, sound: false });
    pill.say(last.correct ? '¡Motor encendido!' : 'Se escribe así', last.correct ? 'bien' : 'info', last.correct ? 1200 : 2100);
    sfx.play(last.correct ? 'correct' : 'pop', { combo: 0 });
    if (last.correct) { const cold = ship.querySelector('.vm-motor:not(.is-on)') ?? ship; await flyTo(env.layer, spark(), box, cold, { ms: 600, spin: 20 }); }
    if (dead) return;
    fire(env.br.game?.mini?.shared?.engines ?? 0);
    await wait(last.correct ? 700 : 2200);
    if (dead) return;
    showing = false; ask(own ?? next, true);
  }
  function ask(o, focus) {
    if (o.done) { play.hidden = true; end.hidden = false; el.classList.add('is-over'); return; }
    if (shown === o.card) return;
    shown = o.card; card.set(o.question); box.setQuestion(o.question, { animate: false });
    if (focus && document.activeElement !== box.input) box.focusField();
  }
  return {
    update(mini, next) {
      const first = own === null, near = next.near && !own?.near && next.card === shown, news = next.last && next.last.card !== seen && !first;
      if (next.last) seen = next.last.card;
      own = next;
      if (near) { box.unlock(); pill.say('¡Casi! Repasa una letra.', 'info'); sfx.play('pop'); box.input.focus({ preventScroll: true }); }
      if (news) { result(next.last, next); return; }
      if (!showing) { fire(mini.shared.engines, first); ask(next, true); }
    },
    pause(on) { paused = on; el.inert = on; },
    destroy() { dead = true; pill.stop(); card.close(); el.remove(); },
  };
}
