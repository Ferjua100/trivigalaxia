// TriviGalaxia · «El Gran Viaje» · MINIJUEGO «Luces falsas» (cada uno): cuatro faroles con cara. Se apagan los falsos y se queda el bueno.
// Contrato: docs/TABLERO-ONLINE.md §8.2. Encargo D.
//   Teclas: 1 a 4, soplar a ese farol · Intro, plantarse. Cada farol dice lo que es por su texto, su figura (▲◆●■) y su cara, no por el color.
//   Al tocar uno se queda pensándoselo hasta que contesta el servidor: la pantalla no sabe cuál es el bueno.
import { h, animate, reducedMotion, fx } from '/js/core/dom.js';
import { sfx } from '/js/audio/sfx.js';
import { Button } from '/js/ui/button.js';
import { listenKeys } from '/js/ui/trivia.js';
import { particles } from '/js/fx/particles.js';
import { lampEl } from '/js/art/viaje/luces.js';
import { Content, Prompt, Pill, count, demoBox, mapaOf } from './piezas.js';

export const id = 'luces';
const three = (mapa, moods) => moods.map((m, i) => { const l = lampEl(mapa, i); l.set(m); return h('span', { class: ['vm-lampbox', `is-${m}`] }, l); });
export const demo = ({ mapa }) => demoBox('luces', three(mapa, ['on', 'on', 'on']).map((n, i) => { n.classList.add(`vm-demo__l${i}`); n.append(h('b', ['2 + 2 = 5', '2 + 2 = 4', '2 + 2 = 9'][i])); const off = lampEl(mapa, i); if (i !== 1) { off.set('off'); off.classList.add('vm-demo__off'); n.append(off); } return n; }));
export const finale = ({ mapa, well }) => h('div.vm-trio', three(mapa, well ? ['off', 'good', 'off'] : ['off', 'on', 'on']));

export function mount(stage, env) {
  const mapa = mapaOf(env), card = Prompt(), pill = Pill(), grid = h('div.vm-lamps', { role: 'group', aria: { label: 'Faroles. Toca los falsos para apagarlos.' } });
  const stop = Button({ label: 'Me planto', variant: 'info', class: 'vm-stop', onClick: () => plant() }), kept = h('p.vm-kept');
  const el = h('div.vm-g.vm-g--luces', card, grid, pill, h('div.vm-foot', kept, stop));
  stage.append(el);
  let own = null, round = -1, lamps = [], waiting = new Set(), paused = false, dead = false;
  const over = () => paused || !own || own.done || own.stopped || own.good !== null;

  async function blow(i) {
    if (over() || waiting.has(i) || own.off.includes(i) || own.forgiven === i) return;
    waiting.add(i); lamps[i].lamp.set('wait'); lamps[i].b.classList.add('is-wait'); sfx.play('whoosh');
    if (!reducedMotion()) animate(lamps[i].lamp, [{ transform: 'none' }, { transform: 'rotate(-7deg) scale(.95)' }, { transform: 'rotate(6deg)' }, { transform: 'none' }], { duration: 360, easing: 'out', fill: 'none' });
    try { await env.send({ do: 'off', i }); } catch { /* vuelve a como estaba */ }
    waiting.delete(i); if (!dead) paint();
  }
  async function plant() { if (over() || !own.off.length) return; sfx.play('clickBig'); try { await env.send({ do: 'stop' }); } catch { /* sigue jugando */ } }

  function build(q) {
    lamps = q.options.map((text, i) => {
      const lamp = lampEl(mapa, i), b = h('button.vm-lampbox', { type: 'button', 'on:click': () => blow(i) }, lamp, h('span.vm-plate', Content({ text, image: q.optionImages?.[i] ?? null }), h('kbd.kbd.kbd--auto', { aria: { hidden: 'true' } }, String(i + 1))));
      return { b, lamp, text, state: 'on' };
    });
    grid.classList.toggle('has-pics', !!q.optionImages);
    grid.replaceChildren(...lamps.map((l) => l.b));
    if (!reducedMotion()) lamps.forEach((l, i) => animate(l.b, [{ opacity: 0, transform: 'translateY(-50px) rotate(-8deg)' }, { opacity: 1, transform: 'none' }], { duration: 460, delay: i * 70, easing: 'spring', fill: 'backwards' }));
  }
  function paint(quiet = false) {
    lamps.forEach((l, i) => {
      const s = own.good === i || own.forgiven === i ? 'good' : own.off.includes(i) ? 'off' : waiting.has(i) ? 'wait' : 'on', was = l.state;
      l.state = s; l.lamp.set(s); l.b.className = `vm-lampbox is-${s}`; l.b.disabled = s === 'off' || s === 'good';
      l.b.setAttribute('aria-label', `${l.text || `Dibujo ${i + 1}`}${s === 'off' ? ', apagado' : s === 'good' ? ', es el bueno' : ''}`);
      if (quiet || was === s) return;
      if (s === 'off') { sfx.play('toggleOff'); fx.bump(l.b); }
      if (s === 'good') { sfx.play('pop'); if (!reducedMotion()) particles.sparks(l.lamp, { color: '#FFF3B0', count: 12 }); }
    });
    grid.classList.toggle('is-over', own.done || own.stopped || own.good !== null);
    const n = own.off.length; stop.hidden = over() || n === 0 || n >= 3; stop.querySelector('.btn__label').textContent = n ? `Me planto con ${n === 1 ? 'una' : count(n, '', '').trim()}` : 'Me planto';
    const saved = own.kept.reduce((a, b) => a + b, 0); kept.textContent = saved ? `Ya tienes ${count(saved, 'guardada', 'guardadas')}` : ''; kept.hidden = !saved;
  }
  listenKeys(el, (key) => {
    if (/^[1-4]$/.test(key)) { blow(Number(key) - 1); return true; }
    if (key === 'Enter' && !document.activeElement?.matches?.('button')) { plant(); return true; }
    return false;
  });
  return {
    update(_mini, next) {
      const first = round === -1, fresh = next.round !== round, was = own;
      own = next;
      if (fresh) { round = next.round; waiting.clear(); build(next.question); card.set(next.question); card.kick(next.rounds > 1 ? `Ronda ${round + 1} de ${next.rounds}` : ''); card.focusText(); pill.say(first ? 'Sopla a las falsas' : '¡Otra ronda!', 'info', 2200); if (!first) sfx.play('reveal'); }
      paint(fresh);
      if (fresh && !next.done && next.good === null) return;
      if (next.good !== null && was?.good == null) pill.say('¡Uy, esa era la buena! Esta ronda ya está.', 'info');
      else if (next.forgiven !== null && was?.forgiven == null) pill.say('Esa era la buena: vuelve a encenderse. ¡Sigue!', 'info', 3200);
      else if (next.off.length === 3 && was?.off.length !== 3) { pill.say('¡Solo queda la buena!', 'bien'); sfx.play('correct', { combo: 0 }); const last = lamps.find((l) => l.state === 'on'); if (last && !reducedMotion()) particles.starBurst(last.lamp); }
      else if (next.stopped && !was?.stopped) pill.say('¡Guardadas! A ver los demás…', 'bien');
    },
    pause(on) { paused = on; el.inert = on; },
    destroy() { dead = true; pill.stop(); card.close(); el.remove(); },
  };
}
