// TriviGalaxia · «El Gran Viaje» · MINIJUEGO «Caza el cometa» (cada uno): pasan cuatro cometas con su respuesta a cuestas.
// Contrato: docs/TABLERO-ONLINE.md §8.2. Encargo D.
//   Teclas 1 a 4: el cometa que ya ha salido con ese número. Se puede cazar volando o cuando ya se han parado en fila: la puntería no cuenta.
//   El botón ES lo que vuela, cada uno por su carril: dos arriba y dos abajo en lo apaisado; cuatro, uno debajo de otro, en lo alto. Con menos movimiento, cada uno aparece en su sitio a su hora. Quien no es se ríe y se va; nadie se ríe de ti.
import { h, animate, reducedMotion, fx } from '/js/core/dom.js';
import { sfx } from '/js/audio/sfx.js';
import { listenKeys } from '/js/ui/trivia.js';
import { particles } from '/js/fx/particles.js';
import { cometEl, netEl } from '/js/art/viaje/caza.js';
import { Content, Prompt, Pill, demoBox, mapaOf } from './piezas.js';

export const id = 'caza';
const FLY = 3400;
export const demo = ({ mapa }) => demoBox('caza', [0, 1, 2].map((i) => { const c = cometEl(mapa, i); return h('span', { class: ['vm-comet-box', `vm-demo__k${i}`] }, c, h('span.vm-plate', ['Lunes', 'Marte', 'Mayo'][i])); }).concat(h('span.vm-demo__net', netEl()), h('p.vm-demo__q', '¿Qué es un planeta?')));
export const finale = ({ mapa, well }) => h('div.vm-trio', [1, 0, 3].map((i, k) => h('span.vm-comet-box', cometEl(mapa, i).set(well ? 'fiesta' : k === 1 ? 'guasa' : 'feliz'))));

export function mount(stage, env) {
  const mapa = mapaOf(env), card = Prompt(), pill = Pill(), lane = h('div.vm-lane', { role: 'group', aria: { label: 'Cometas' } }), nets = h('p.vm-nets');
  const el = h('div.vm-g.vm-g--caza', card, lane, pill);
  card.append(nets);
  stage.append(el);
  let own = null, round = -1, comets = [], timers = [], flights = [], busy = false, paused = false, dead = false, ms = 15_000, soon = 0;
  const elapsed = () => ms - env.left();
  const over = () => paused || !own || own.done || own.caught !== null;

  async function hunt(i) {
    const c = comets[i];
    if (over() || busy || !c?.out || own.missed.includes(i)) return;
    busy = true; c.fly?.pause(); c.b.classList.add('is-wait'); const net = netEl(); c.b.append(net); sfx.play('whoosh');
    if (!reducedMotion()) animate(net, [{ transform: 'translate(40%, -70%) rotate(40deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'out' });
    let ok = false;
    try { ok = await env.send({ i }) !== null; } catch { /* se suelta y se puede probar otra vez */ }
    busy = false; if (dead) return;
    net.remove(); c.b.classList.remove('is-wait'); if (!ok) c.fly?.play();
  }
  /** Sale por un lado, da un paseo por su carril y se para en medio. */
  function launch(i, late = 0) {
    const c = comets[i]; if (!c || c.out) return;
    c.out = true; c.b.disabled = false; c.b.classList.add('is-out');
    c.b.setAttribute('aria-label', `${i + 1}: ${c.text || `dibujo ${i + 1}`}`);
    if (!late) sfx.play('whoosh');
    if (reducedMotion() || late > FLY) { if (!late) fx.fadeIn(c.b); return; }
    // Cada cual por SU carril: entra por el lado de fuera, llega casi al otro borde y vuelve al medio, sin salirse. Nunca tapa la pregunta ni a otro.
    const T = c.track.getBoundingClientRect(), b = c.b.getBoundingClientRect(), edge = lane.getBoundingClientRect().left - env.layer.getBoundingClientRect().left, side = i % 2 ? 1 : -1;
    const far = Math.max(0, (T.width - b.width) / 2), lift = Math.max(0, (T.height - b.height) / 2), out = (T.width + b.width) / 2 + edge + 24;
    const ease = (t) => t * t * (3 - 2 * t), x = (t) => (t < 0.5 ? out + (-far - out) * (1 - (1 - t / 0.5) ** 2) : -far * (1 - ease((t - 0.5) / 0.5)));
    c.b.style.setProperty('--dir', side < 0 ? '-1' : '1');
    c.b.classList.add('is-flying');
    c.fly = animate(c.b, Array.from({ length: 21 }, (_, k) => { const t = k / 20; return { transform: `translate(${(side * x(t)).toFixed(1)}px, ${(Math.sin(t * Math.PI * 3) * lift * (1 - t)).toFixed(1)}px)` }; }), { duration: FLY, easing: 'linear', fill: 'none' });
    if (late) c.fly.currentTime = late;
    flights.push(c.fly);
    c.fly.finished.then(() => { c.b.classList.remove('is-flying'); if (!dead && c.state === 'pillo') fx.bump(c.b); }, () => {});
  }
  function schedule() {
    for (const t of timers) clearTimeout(t); timers = [];
    const t = elapsed();
    comets.forEach((c, i) => { if (c.out) return; const at = own.firstMs + i * own.everyMs, d = at - t; if (d <= 0) launch(i, -d < 250 ? 0 : -d); else timers.push(setTimeout(() => { if (!dead && !paused) launch(i); }, d)); });
    clearTimeout(soon); if (own.firstMs - t > 900) { pill.say('Lee bien… ¡que ya vienen!', 'info'); soon = setTimeout(() => pill.say('¡Ahí van! Atrapa el bueno', 'info', 2600), own.firstMs - t); }
  }
  function build(q) {
    comets = q.options.map((text, i) => {
      const art = cometEl(mapa, i), b = h('button.vm-comet-box', { type: 'button', disabled: true, aria: { label: `Cometa ${i + 1}, aún no ha salido` }, 'on:click': () => hunt(i) }, h('span.vm-tail', { aria: { hidden: 'true' } }), art, h('span.vm-plate', Content({ text, image: q.optionImages?.[i] ?? null }), h('kbd.kbd.kbd--auto', { aria: { hidden: 'true' } }, String(i + 1))));
      return { b, art, text, track: h('div.vm-track', b), out: false, fly: null, state: 'pillo' };
    });
    lane.classList.toggle('has-pics', !!q.optionImages); lane.replaceChildren(...comets.map((c) => c.track));
  }
  function paint(quiet) {
    comets.forEach((c, i) => {
      const s = own.caught === i ? 'fiesta' : own.missed.includes(i) ? 'guasa' : own.caught !== null ? 'feliz' : 'pillo';
      if (c.state === s) return;
      c.state = s; c.art.set(s); c.b.classList.toggle('is-caught', s === 'fiesta'); c.b.classList.toggle('is-miss', s === 'guasa'); c.b.disabled = s !== 'pillo' || !c.out;
      if (quiet) return;
      if (s === 'fiesta') { sfx.play('correct', { combo: 1 }); fx.bump(c.b); if (!reducedMotion()) particles.starBurst(c.b); }
      if (s === 'guasa') { sfx.play('emote'); c.fly?.play(); if (!reducedMotion()) animate(c.art, [{ transform: 'none' }, { transform: 'rotate(-14deg) scale(1.1)' }, { transform: 'rotate(12deg) scale(1.1)' }, { transform: 'none' }], { duration: 520, easing: 'out', fill: 'none' }); }
    });
    const n = own.done || own.caught !== null ? 0 : own.tries; nets.hidden = !n;
    nets.replaceChildren(...(n ? [netEl(), h('span', n === 1 ? 'Te queda una red' : 'Tienes dos redes')] : []));
  }
  listenKeys(el, (key) => { if (!/^[1-4]$/.test(key)) return false; hunt(Number(key) - 1); return true; });

  return {
    update(mini, next) {
      const fresh = next.round !== round, was = own;
      own = next; ms = mini.parts?.[mini.part]?.ms ?? ms;
      if (fresh) { for (const f of flights) f.cancel?.(); flights = []; round = next.round; build(next.question); card.set(next.question); card.kick(next.rounds > 1 ? `Caza ${round + 1} de ${next.rounds}` : ''); card.focusText(); }
      paint(fresh);
      if (fresh && !next.done) { requestAnimationFrame(() => { if (!dead && !paused) schedule(); }); return; }
      if (next.caught !== null && was?.caught == null) pill.say(next.missed.length ? '¡A la segunda! ¡Bien visto!' : '¡Atrapado!', 'bien');
      else if (next.missed.length > (was?.missed.length ?? 0)) pill.say(next.done ? '¡Qué rápidos son! Ahora verás cuál era.' : '¡Ese no era! Prueba con otro.', 'info');
    },
    pause(on) { paused = on; el.inert = on; for (const f of flights) { if (f.playState === 'finished') continue; if (on) f.pause(); else f.play(); } if (on) for (const t of timers) clearTimeout(t); else if (own) schedule(); },
    destroy() { dead = true; for (const t of timers) clearTimeout(t); clearTimeout(soon); for (const f of flights) f.cancel?.(); pill.stop(); card.close(); el.remove(); },
  };
}
