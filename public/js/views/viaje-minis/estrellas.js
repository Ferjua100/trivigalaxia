// TriviGalaxia · «El Gran Viaje» · MINIJUEGO «Estrellas dormidas» (cada uno): se miran despiertas, se duermen y se despiertan por parejas.
// Contrato: docs/TABLERO-ONLINE.md §8.2. Encargo D.
//   Teclas: 1 a 4, las azules · A, S, D, F, las naranjas. Las azules son redondas y con gorro; las naranjas, picudas y con antifaz.
//   La primera que se elige solo abre un ojo: NO enseña lo que lleva, que es lo que hay que recordar. Con lector de pantalla, el botón de cada
//   una dice su contenido mientras se mira; después, «Volver a escucharlas» las repite todas, porque ahí no hay dibujo que recordar.
import { h, animate, reducedMotion, fx, wait } from '/js/core/dom.js';
import { sfx } from '/js/audio/sfx.js';
import { glyph } from '/js/ui/glyphs.js';
import { listenKeys } from '/js/ui/trivia.js';
import { particles } from '/js/fx/particles.js';
import { sleeperEl } from '/js/art/viaje/estrellas.js';
import { MINI } from '/shared/tablero/online.js';
import { Content, Prompt, Pill, demoBox } from './piezas.js';

export const id = 'estrellas';
const KEYS = ['A', 'S', 'D', 'F'];
export const demo = () => demoBox('estrellas', [['azul', '2 + 1', 'e1'], ['azul', '5 + 5', 'e2'], ['naranja', '10', 'e3'], ['naranja', '3', 'e4']].map(([tone, text, k]) => h('span', { class: ['vm-sleep', `vm-sleep--${tone}`, `vm-demo__${k}`] }, sleeperEl(tone, { mood: k === 'e1' || k === 'e4' ? 'fiesta' : 'sueno' }), h('span.vm-plate', text))));
export const finale = ({ well }) => h('div.vm-trio', ['azul', 'naranja', 'azul'].map((t, i) => h('span', { class: ['vm-sleep', `vm-sleep--${t}`, well || i === 1 ? 'is-awake' : null] }, sleeperEl(t, { mood: well || i === 1 ? 'fiesta' : 'sueno' }))));

export function mount(stage, env) {
  const card = Prompt(), pill = Pill(), rows = { l: h('div.vm-sky-row', { role: 'group', aria: { label: 'Estrellas azules' } }), r: h('div.vm-sky-row', { role: 'group', aria: { label: 'Estrellas naranjas' } }) };
  const again = h('button.vm-again.sr-only', { type: 'button', 'on:click': () => tell() }, 'Volver a escucharlas'), said = h('p.sr-only', { aria: { live: 'polite' } });
  const el = h('div.vm-g.vm-g--estrellas', card, h('div.vm-nap', rows.l, rows.r), pill, again, said);
  stage.append(el);
  let own = null, stars = null, open = null, part = null, busy = false, paused = false, dead = false, peek = false, seen = '', timer = 0;
  const pairOf = (side, i) => own.pairs.findIndex((p) => p[side === 'l' ? 0 : 1] === i), text = (side, i) => own[side === 'l' ? 'left' : 'right'][i].text || `dibujo ${i + 1}`;
  const tell = () => { said.textContent = `Azules: ${own.left.map((_, i) => `${i + 1}, ${text('l', i)}`).join('. ')}. Naranjas: ${own.right.map((_, i) => `${KEYS[i]}, ${text('r', i)}`).join('. ')}.`; };

  function build() {
    stars = { l: own.left, r: own.right };
    for (const side of ['l', 'r']) stars[side] = stars[side].map((c, i) => {
      const tone = side === 'l' ? 'azul' : 'naranja', art = sleeperEl(tone), b = h('button', { type: 'button', class: ['vm-sleep', `vm-sleep--${tone}`], 'on:click': () => tap(side, i) }, art, h('span.vm-plate', Content(c), h('span.vm-plate__zz', { aria: { hidden: 'true' } }, 'z', h('i', 'z'), 'z'), h('kbd.kbd.kbd--auto', { aria: { hidden: 'true' } }, side === 'l' ? String(i + 1) : KEYS[i]), h('span.vm-sleep__pair', { aria: { hidden: 'true' } })));
      return { b, art, state: '' };
    });
    for (const side of ['l', 'r']) rows[side].replaceChildren(...stars[side].map((x) => x.b));
    el.classList.toggle('has-pics', [...own.left, ...own.right].some((c) => c.image));
    el.style.setProperty('--n', own.left.length);
    if (!reducedMotion()) [...stars.l, ...stars.r].forEach((x, i) => animate(x.b, [{ opacity: 0, transform: 'scale(.5) rotate(-20deg)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: i * 45, easing: 'spring', fill: 'backwards' }));
  }
  /** despierta: se ve lo que lleva · dormida · guiño: elegida, sin enseñar nada */
  function set(side, i, state, why = '') {
    const x = stars[side][i], pair = pairOf(side, i);
    if (x.state === state + why + pair) return;
    x.state = state + why + pair;
    x.b.className = `vm-sleep vm-sleep--${side === 'l' ? 'azul' : 'naranja'} is-${state}${pair >= 0 ? ' is-pair' : ''}`;
    x.art.set(state === 'awake' ? (why === 'no' ? 'susto' : 'fiesta') : state === 'wink' ? 'guino' : 'sueno');
    x.b.querySelector('.vm-sleep__pair').replaceChildren(...(pair >= 0 ? [glyph(['star', 'heart', 'diamond', 'circle'][pair])] : []));
    x.b.setAttribute('aria-pressed', String(state === 'wink')); x.b.disabled = pair >= 0;
    x.b.setAttribute('aria-label', `${side === 'l' ? `Azul ${i + 1}` : `Naranja ${KEYS[i]}`}${state === 'awake' ? `: ${text(side, i)}${pair >= 0 ? ', en pareja' : ''}` : state === 'wink' ? ', elegida' : ', dormida'}`);
  }
  function paint() {
    const look = part === 'mirar' || peek;
    for (const side of ['l', 'r']) stars[side].forEach((_, i) => { if (flash?.[side] === i) return; set(side, i, look || pairOf(side, i) >= 0 ? 'awake' : open?.side === side && open.i === i ? 'wink' : 'sleep'); });
    el.classList.toggle('is-look', look);
  }
  let flash = null;
  async function tap(side, i) {
    if (busy || paused || peek || part === 'mirar' || own.done || pairOf(side, i) >= 0) return;
    if (!open || open.side === side) { const same = open?.i === i && open?.side === side; open = same ? null : { side, i }; sfx.play(same ? 'back' : 'select'); paint(); return; }
    const l = side === 'l' ? i : open.i, r = side === 'r' ? i : open.i;
    open = null; busy = true; set(side, i, 'wink'); sfx.play('click');
    try { if (await env.send({ l, r }) === null) paint(); } catch { paint(); }
    busy = false;
  }
  /** Las dos se despiertan a la vez: si son pareja, se quedan; si no, se ven un momento y se vuelven a dormir. */
  async function show(last) {
    if (last.ok) { paint(); sfx.play('correct', { combo: own.pairs.length }); pill.say(own.pairs.length === own.left.length ? '¡Todas despiertas!' : '¡Pareja!', 'bien', 1800); for (const x of [stars.l[last.l], stars.r[last.r]]) { fx.bump(x.b); if (!reducedMotion()) particles.sparks(x.art, { color: '#FFE98A', count: 8 }); } return; }
    const mine = flash = { l: last.l, r: last.r };
    set('l', last.l, 'awake', 'no'); set('r', last.r, 'awake', 'no'); sfx.play('pop'); pill.say('No van juntas: fíjate y a dormir.', 'info', 2200);
    await wait(1900);
    if (dead || flash !== mine) return;
    flash = null; paint();
  }
  listenKeys(el, (key) => { const n = Number(key) - 1, k = KEYS.indexOf(key.toUpperCase()); if (own?.left[n]) { tap('l', n); return true; } if (k >= 0 && own?.right[k]) { tap('r', k); return true; } return false; });

  return {
    update(mini, next) {
      const first = own === null, was = part;
      own = next; part = mini.parts?.[mini.part]?.id ?? 'jugar';
      if (first) { build(); card.set(next.question); card.focusText(); seen = JSON.stringify([next.last, next.misses, next.pairs.length]); }
      if (first && part === 'jugar') look();                                  // se ha vuelto a entrar: se enseñan otra vez un momento
      if (part !== was) { flash = null; if (part === 'mirar') { pill.say('¡Míralas bien!', 'info'); } else if (!first) { pill.say('¡A dormir! Ahora, por parejas.', 'info', 2600); sfx.play('whoosh'); } }
      const sig = JSON.stringify([next.last, next.misses, next.pairs.length]);
      if (sig !== seen) { seen = sig; if (next.last) { flash = null; paint(); show(next.last); } } else paint();
      again.hidden = part === 'mirar';
      if (next.done && next.pairs.length < next.left.length) pill.say('¡Buenas noches a las demás!', 'info');
    },
    pause(on) { paused = on; el.inert = on; if (!on && part === 'jugar') look(); },
    destroy() { dead = true; clearTimeout(timer); pill.stop(); card.close(); el.remove(); },
  };
  function look() { peek = true; open = null; paint(); pill.say('Míralas otra vez…', 'info', MINI.resumePeekMs); clearTimeout(timer); timer = setTimeout(() => { peek = false; if (!dead) paint(); }, MINI.resumePeekMs); }
}
