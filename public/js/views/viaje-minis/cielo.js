// TriviGalaxia · «El Gran Viaje» · MINIJUEGO «Encender el cielo» (juntos): el cielo se llena de estrellas y aparece una figura del mapa.
// Contrato: docs/TABLERO-ONLINE.md §8.2. Encargo D.
//   Teclas: ← o V, verdad · → o F, mentira. También se empuja la tarjeta con el dedo, y siempre están los dos botones.
//   El cielo es de todos y sin cifras: nadie sabe quién ha encendido qué. La frase siguiente no espera a la fiesta de la anterior.
import { h, animate, reducedMotion } from '/js/core/dom.js';
import { sfx } from '/js/audio/sfx.js';
import { glyph } from '/js/ui/glyphs.js';
import { listenKeys } from '/js/ui/trivia.js';
import { particles } from '/js/fx/particles.js';
import { skyEl } from '/js/art/viaje/cielo.js';
import { sleeperEl } from '/js/art/viaje/estrellas.js';
import { Prompt, Pill, demoBox, flyTo, mapaOf } from './piezas.js';

export const id = 'cielo';
const btn = (yes, onTap) => h('button', { type: 'button', class: ['vm-tf', yes ? 'vm-tf--si' : 'vm-tf--no'], 'on:click': onTap }, glyph(yes ? 'check' : 'cross'), h('span', yes ? 'Verdad' : 'Mentira'), h('kbd.kbd.kbd--auto', { aria: { hidden: 'true' } }, yes ? 'V' : 'F'));

export const demo = ({ mapa }) => {
  const sky = skyEl(mapa, { goal: 0.7 }); sky.set(0.25);
  return demoBox('cielo', [sky, h('div.vm-demo__card', 'Los peces vuelan'), h('div.vm-demo__row', h('span.vm-demo__b.is-si', glyph('check')), h('span.vm-demo__b.is-no', glyph('cross'))), h('span.vm-demo__star', sleeperEl('naranja', { mood: 'fiesta' }))]);
};
export function finale({ mapa, well, shared }) { const s = skyEl(mapa, { goal: shared?.goal ?? 0.7 }); s.set(shared?.light ?? (well ? 0.8 : 0.5)); return s; }

export function mount(stage, env) {
  const goal = env.br.game?.mini?.shared?.goal ?? 0.7, sky = skyEl(mapaOf(env), { goal }), card = Prompt(), pill = Pill(), dots = h('span.vm-dots', { aria: { hidden: 'true' } });
  const yes = btn(true, () => answer(true)), no = btn(false, () => answer(false));
  const deck = h('div.vm-deck', card), play = h('div.vm-play', deck, h('div.vm-tfs', { role: 'group', aria: { label: '¿Verdad o mentira?' } }, yes, no));
  const end = h('p.vm-wait', '¡Mira cómo se enciende el cielo!');
  end.hidden = true;
  const el = h('div.vm-g.vm-g--cielo', h('div.vm-sky-box', sky, pill), play, end, dots);
  stage.append(el);
  let own = null, busy = false, seen = null, light = null, full = false, paused = false, dead = false;

  async function answer(v) {
    if (busy || paused || !own || own.done) return;
    busy = true; el.classList.add('is-sent'); (v ? yes : no).classList.add('is-on'); sfx.play('select');
    try { if (await env.send({ card: own.card, answer: v }) === null) free(); } catch { free(); }
  }
  const free = () => { busy = false; el.classList.remove('is-sent'); yes.classList.remove('is-on'); no.classList.remove('is-on'); };

  /** La tarjeta contestada se va volando (o cae flotando, si no era) mientras ya se lee la siguiente. */
  function leave(last) {
    if (reducedMotion()) return;
    const ghost = card.cloneNode(true), up = last.correct;
    ghost.classList.add('vm-q--ghost'); ghost.setAttribute('aria-hidden', 'true'); ghost.inert = true;
    ghost.append(h('span', { class: ['vm-seal', up ? 'is-ok' : null] }, glyph(up ? 'star' : last.answer ? 'cross' : 'check')));
    deck.append(ghost);
    animate(ghost, up ? [{ transform: 'none', opacity: 1 }, { transform: 'scale(1.03) rotate(-2deg)', opacity: 1, offset: 0.25 }, { transform: 'translateY(-70%) scale(.2) rotate(18deg)', opacity: 0 }]
      : [{ transform: 'none', opacity: 1 }, { transform: 'translateX(-3%) rotate(-3deg)', opacity: 1, offset: 0.3 }, { transform: 'translate(8%, 60%) rotate(10deg)', opacity: 0 }], { duration: up ? 520 : 760, easing: 'in' }).finished.then(() => ghost.remove());
  }
  async function star() {
    const to = sky.nextStar();
    await flyTo(env.layer, sleeperEl('naranja', { mood: 'fiesta' }), card, to, { ms: 640, scale: 0.25 });
    if (!dead && !reducedMotion()) particles.sparks(to, { color: '#FFE98A', count: 10 });
  }
  function shine(value) {
    if (value === light) return;
    const was = light; light = value;
    const now = sky.set(value);
    if (now && !full && was !== null) { sfx.play('achievement'); if (!reducedMotion()) particles.starBurst(sky); pill.say(`¡Ha aparecido ${sky.figure}!`, 'bien', 2600); }
    else if (was !== null && value > was) sfx.play('star', { index: Math.min(4, Math.floor(value * 5)) });
    full = now;
  }

  // empujar la tarjeta: hacia un lado o el otro, con un sitio en medio donde no pasa nada
  let x0 = null, dx = 0;
  const drag = (e) => { dx = e.clientX - x0; card.style.transform = `translateX(${dx}px) rotate(${dx / 26}deg)`; yes.classList.toggle('is-near', dx < -70); no.classList.toggle('is-near', dx > 70); };
  const drop = () => { card.removeEventListener('pointermove', drag); const d = dx; x0 = null; dx = 0; card.style.transform = ''; yes.classList.remove('is-near'); no.classList.remove('is-near'); if (Math.abs(d) > 70) answer(d < 0); };
  card.addEventListener('pointerdown', (e) => { if (busy || paused || own?.done || e.target.closest('button') || !e.isPrimary) return; x0 = e.clientX; try { card.setPointerCapture(e.pointerId); } catch { /* sin captura también vale */ } card.addEventListener('pointermove', drag); });
  for (const t of ['pointerup', 'pointercancel']) card.addEventListener(t, () => { if (x0 !== null) drop(); });
  listenKeys(play, (key) => { const k = key.toLowerCase(), v = k === 'arrowleft' || k === 'v' ? true : k === 'arrowright' || k === 'f' ? false : null; if (v === null) return false; answer(v); return true; });

  return {
    update(mini, next) {
      const first = own === null, last = next.last;
      const news = last && last.card !== seen && !first;
      if (last) seen = last.card;
      own = next;
      if (news) {
        leave(last);
        pill.say(last.correct ? '¡Estrella encendida!' : last.correctAnswer ? '¡Era verdad!' : '¡Era mentira!', last.correct ? 'bien' : 'info', 2200);
        if (last.correct) { sfx.play('correct', { combo: 0 }); star(); } else sfx.play('pop');
        free();
      }
      // la luz de todos espera a que llegue la estrella propia
      if (first || reducedMotion() || !news) shine(mini.shared.light); else setTimeout(() => { if (!dead) shine(env.br.game?.mini?.shared?.light ?? mini.shared.light); }, 560);
      dots.replaceChildren(...Array.from({ length: next.total }, (_, i) => h('i', { class: { 'is-past': next.done || i < next.card, 'is-now': !next.done && i === next.card } })));
      if (next.done) { play.hidden = true; end.hidden = false; el.classList.add('is-over'); } else { card.set(next.question, { animate: true }); if (first || news) card.focusText(); }
    },
    pause(on) { paused = on; el.inert = on; },
    destroy() { dead = true; pill.stop(); card.close(); el.remove(); },
  };
}
