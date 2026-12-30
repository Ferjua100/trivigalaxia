// TriviGalaxia · «El Gran Viaje» · MINIJUEGO «Todos en fila» (juntos): un convoy del mapa y cada tarjeta, un vagón. Cada uno lleva las suyas.
// Contrato: docs/TABLERO-ONLINE.md §8.2. Encargo D.
//   Con ratón o dedo: tocar la tarjeta y tocar el vagón, o arrastrarla. Teclas: A, S, D… coge una tarjeta tuya · 1 a 5, a ese vagón · 0 o
//   Retroceso, fuera del vagón · Intro, listos. El botón «?» de un vagón vacío pregunta al grupo «¿Quién tiene esta?», sin escribir nada.
//   Nunca se dice de quién era una tarjeta mal puesta: es la fila de todos.
import { h, animate, reducedMotion, fx } from '/js/core/dom.js';
import { sfx } from '/js/audio/sfx.js';
import { glyph } from '/js/ui/glyphs.js';
import { Button } from '/js/ui/button.js';
import { listenKeys } from '/js/ui/trivia.js';
import { particles } from '/js/fx/particles.js';
import { avatarUse } from '/js/art/tablero/piezas.js';
import { tugEl } from '/js/art/viaje/fila.js';
import { Content, Prompt, Pill, crewOf, demoBox, mapaOf } from './piezas.js';

export const id = 'fila';
const LETTERS = ['A', 'S', 'D', 'G', 'H'];
const SLIP = 24;                  // lo que puede resbalar un toque sin ser un arrastre, como las monedas (docs/HACER.md): el panel táctil y los dedos pequeños tiemblan

export const demo = ({ mapa }) => demoBox('fila', [tugEl(mapa, { crew: ['lumi', 'lumi'] }), ...[1, 2, 3].map((n) => h('span', { class: ['vm-wagon', `vm-demo__w${n}`] }, h('b', String(n))))]);
export function finale({ mapa, well, crew }) {
  const box = h('div', { class: ['vm-convoy', 'vm-convoy--end', well ? 'is-off' : null] }, tugEl(mapa, { crew: crew.slice(0, 4).map((p) => p.avatar) }), ...[1, 2, 3].map((n) => h('span.vm-wagon', h('b', glyph(well ? 'star' : 'dots')), h('span.sr-only', String(n)))));
  return box;
}

export function mount(stage, env) {
  const mapa = mapaOf(env), card = Prompt(), pill = Pill(), convoy = h('ol.vm-convoy', { aria: { label: 'La fila' } }), tug = h('div.vm-tug-box', { aria: { hidden: 'true' } }), tray = h('div.vm-tray', { role: 'group', aria: { label: 'Tus tarjetas' } });
  const readyWho = h('span.vm-ready__who'), go = Button({ label: '¡Listos!', variant: 'success', class: 'vm-ready__go', onClick: ready }), foot = h('div.vm-ready', readyWho, go);
  const el = h('div.vm-g.vm-g--fila', card, h('div.vm-rail', tug, convoy), pill, tray, foot);
  stage.append(el);
  let own = null, held = null, paused = false, dead = false, group = '', asked = null, wasTry = null, drag = null, spots = [], made = new Map();

  const q = () => own.question, can = (c) => own.mine.includes(c) || own.free.includes(c), stop = () => paused || !own || own.done || own.right;
  const name = (c) => q().items[c].text || `dibujo ${c + 1}`;
  async function send(play) { try { await env.send(play); } catch { /* se queda como lo diga el servidor */ paint(); } }
  function hold(c) { if (stop() || !can(c)) return; held = held === c ? null : c; sfx.play(held === null ? 'back' : 'select'); paint(); }
  function put(slot, c = held) {
    if (stop() || c === null || own.fixed[slot]) return;
    const there = own.slots[slot];
    held = null;
    if (there === c) { paint(); return; }
    if (there !== null && !(can(there) && own.slots.includes(c))) { if (!can(there)) { fx.wiggle(spots[slot]); pill.say('Ese vagón ya está ocupado.', 'info', 1800); paint(); return; } }
    sfx.play('click');
    // se ve ya en su sitio; si el servidor dice otra cosa, manda él
    const from = own.slots.indexOf(c), slots = [...own.slots]; if (from >= 0) slots[from] = there; slots[slot] = c;
    own = { ...own, slots }; paint();
    send({ do: 'put', card: c, slot });
  }
  function take(c) { if (stop() || !can(c)) return; const at = own.slots.indexOf(c); if (at < 0 || own.fixed[at]) return; held = null; sfx.play('back'); own = { ...own, slots: own.slots.map((x) => (x === c ? null : x)) }; paint(); send({ do: 'take', card: c }); }
  function ask(slot) { if (stop()) return; sfx.play('emote'); send({ do: 'ask', slot }); }
  function ready() { if (stop() || own.slots.includes(null)) { pill.say('Aún hay vagones vacíos.', 'info', 1800); return; } sfx.play('clickBig'); send({ do: 'ready' }); }

  function tile(c, i, inRow) {
    const it = q().items[c], fixed = inRow && own.fixed[i], mine = can(c), free = own.free.includes(c), key = LETTERS[[...own.mine, ...own.free].indexOf(c)];
    const b = h(mine && !fixed ? 'button' : 'span', { class: ['vm-tile', { 'is-mine': mine, 'is-fixed': fixed, 'is-held': held === c, 'is-free': free }], type: mine && !fixed ? 'button' : null, dataset: { c: String(c) },
      aria: mine && !fixed ? { pressed: String(held === c), label: `${name(c)}${inRow ? `, en el vagón ${i + 1}` : ''}${free ? '. Está libre: cógela si quieres' : ''}` } : {} },
    Content(it), fixed ? h('span.vm-tile__ok', glyph('check')) : mine && key ? h('kbd.kbd.kbd--auto.vm-tile__key', { aria: { hidden: 'true' } }, key) : null, free ? h('span.vm-tile__free', { aria: { hidden: 'true' } }, 'Libre') : null);
    if (b.localName === 'button') { b.addEventListener('click', () => { if (drag?.moved) return; if (inRow && held !== null && held !== c) put(i); else hold(c); }); b.addEventListener('pointerdown', (e) => grab(e, c, b)); }
    return b;
  }
  /* ---------- arrastrar: una copia sigue al dedo y se ilumina el vagón de debajo ---------- */
  function grab(e, c, node) {
    if (!e.isPrimary || stop() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    drag = { c, x: e.clientX, y: e.clientY, moved: false, ghost: null, over: null };
    const at = (ev) => { const spot = document.elementFromPoint(ev.clientX, ev.clientY)?.closest?.('.vm-wagon'); return spot ? spots.indexOf(spot) : -1; };
    const move = (ev) => {
      if (!drag) return;
      const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < SLIP) return;
      if (!drag.ghost) { drag.moved = true; const r = node.getBoundingClientRect(); drag.ghost = node.cloneNode(true); drag.ghost.classList.add('vm-tile--ghost'); drag.ghost.setAttribute('aria-hidden', 'true'); Object.assign(drag.ghost.style, { width: `${r.width}px`, height: `${r.height}px`, left: `${r.left - env.layer.getBoundingClientRect().left}px`, top: `${r.top - env.layer.getBoundingClientRect().top}px` }); env.layer.append(drag.ghost); node.classList.add('is-lifted'); }
      ev.preventDefault(); drag.ghost.style.transform = `translate(${dx}px, ${dy}px) rotate(4deg) scale(1.05)`;
      const i = at(ev); if (i !== drag.over) { spots[drag.over]?.classList.remove('is-over'); drag.over = i; if (i >= 0 && !own.fixed[i]) spots[i].classList.add('is-over'); }
    };
    const end = (ev) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end);
      const d = drag; if (!d) return;
      d.ghost?.remove(); node.classList.remove('is-lifted'); spots[d.over]?.classList.remove('is-over');
      if (d.moved && !dead) { const i = ev.type === 'pointerup' ? at(ev) : -1; if (i >= 0) put(i, d.c); else if (own.slots.includes(d.c) && ev.type === 'pointerup') take(d.c); paint(); }
      setTimeout(() => { if (drag === d) drag = null; }, 0);
    };
    window.addEventListener('pointermove', move, { passive: false }); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  }

  /** Una pieza solo se rehace si cambia algo suyo: así, cuando mueve alguien, lo demás ni parpadea ni pierde el foco. */
  function keep(key, sig, make) { const was = made.get(key), text = JSON.stringify(sig); if (was?.text === text) return was.node; const node = make(); made.set(key, { text, node }); return node; }
  const settle = (box, nodes) => { if (nodes.length !== box.children.length || nodes.some((n, i) => box.children[i] !== n)) box.replaceChildren(...nodes); };
  const sigOf = (c) => (c === null ? null : [c, can(c), own.free.includes(c), held === c, [...own.mine, ...own.free].indexOf(c)]);

  function paint() {
    if (dead) return;
    const ends = q().ends ?? [], focus = document.activeElement?.closest?.('.vm-tile, .vm-wagon__hit')?.dataset, n = own.slots.length;
    el.style.setProperty('--n', n);
    spots = own.slots.map((c, i) => keep(`v${i}`, [sigOf(c), own.fixed[i], own.asking === i, c === null || own.fixed[i] ? held : held !== null, stop()], () => h('li', { class: ['vm-wagon', { 'is-full': c !== null, 'is-fixed': own.fixed[i], 'is-asked': own.asking === i, 'is-target': held !== null && !own.fixed[i] }], 'on:click': (e) => { if (held !== null && !e.target.closest('.vm-tile, .vm-wagon__ask')) put(i); } },
      h('b.vm-wagon__n', String(i + 1), i === 0 && ends[0] ? h('i', ends[0]) : i === n - 1 && ends[1] ? h('i', ends[1]) : null),
      c !== null ? tile(c, i, true) : h('button.vm-wagon__hit', { type: 'button', dataset: { slot: String(i) }, aria: { label: held !== null ? `Poner aquí ${name(held)}, vagón ${i + 1}` : `Vagón ${i + 1}, vacío` }, 'on:click': (e) => { e.stopPropagation(); if (held !== null) put(i); else fx.wiggle(tray); } }),
      c === null && held === null && !stop() ? h('button.vm-wagon__ask', { type: 'button', title: '¿Quién tiene esta?', aria: { label: `Preguntar quién tiene la del vagón ${i + 1}` }, 'on:click': (e) => { e.stopPropagation(); ask(i); } }, '?') : null,
      own.asking === i ? h('span.vm-wagon__say', '¿Quién la tiene?') : null)));
    settle(convoy, spots);
    const rest = [...own.mine, ...own.free].filter((c, i, a) => a.indexOf(c) === i && !own.slots.includes(c));
    const open = own.slots.includes(null);
    settle(tray, rest.length ? rest.map((c) => keep(`t${c}`, sigOf(c), () => tile(c, null, false))) : [keep('nada', open, () => h('p.vm-tray__none', open ? 'Ya has puesto lo tuyo. ¡Ayuda a los demás!' : '¿Está todo en orden? ¡Pulsad «Listos»!'))]);
    const people = crewOf(env, own.group);
    settle(readyWho, people.map((p) => keep(`p${p.id}`, [p, own.ready.includes(p.id)], () => h('span', { class: { 'is-ok': own.ready.includes(p.id) } }, avatarUse(p.avatar), own.ready.includes(p.id) ? glyph('check') : null, h('span.sr-only', `${p.name}${own.ready.includes(p.id) ? ', a punto' : ''}`)))));
    const me = own.ready.includes(env.you.id), ok = !own.slots.includes(null);
    go.disabled = !ok || stop(); go.classList.toggle('is-pressed', me); go.querySelector('.btn__label').textContent = me ? 'Esperando…' : '¡Listos!'; foot.classList.toggle('is-hot', ok && !me);
    if (focus && !el.contains(document.activeElement)) (focus.c !== undefined ? el.querySelector(`button.vm-tile[data-c="${focus.c}"]`) : el.querySelector(`.vm-wagon__hit[data-slot="${focus.slot}"]`))?.focus({ preventScroll: true });
  }
  listenKeys(el, (key) => {
    if (stop()) return false;
    const all = [...own.mine, ...own.free], c = all[LETTERS.indexOf(key.toUpperCase())], slot = Number(key) - 1;
    if (c !== undefined && LETTERS.includes(key.toUpperCase())) { hold(c); return true; }
    if (/^[1-5]$/.test(key) && slot < own.slots.length) { if (held !== null) put(slot); return true; }
    if ((key === '0' || key === 'Backspace') && held !== null) { if (own.slots.includes(held)) take(held); else { held = null; paint(); } return true; }
    if (key === 'Enter' && !document.activeElement?.matches?.('button')) { ready(); return true; }
    return false;
  });

  return {
    update(_mini, next) {
      const first = own === null, was = own, moved = was && next.slots.some((c, i) => c !== null && was.slots[i] !== c);
      own = next;
      if (held !== null && (!can(held) || own.fixed[own.slots.indexOf(held)])) held = null;
      const sig = next.group.join(); if (sig !== group) { group = sig; tug.replaceChildren(tugEl(mapa, { crew: crewOf(env, next.group).map((p) => p.avatar) })); }
      card.set(next.question); if (first) card.focusText();
      el.classList.toggle('has-pics', next.question.items.some((c) => c.image));
      if (!drag?.moved) paint();
      if (moved && !first) sfx.play('pop');
      if (next.asking !== null && next.asking !== asked && !first) sfx.play('notify');
      asked = next.asking;
      if (next.right === true && was?.right !== true) {
        pill.say('¡Todo en orden! ¡Allá vamos!', 'bien'); el.classList.add('is-right');
        if (!first) { sfx.play('win'); if (!reducedMotion()) spots.forEach((s, i) => setTimeout(() => { if (!dead) { fx.bump(s); particles.sparks(s, { color: '#6FE9A6', count: 8 }); } }, i * 110)); }
      } else if (next.done && !next.right) pill.say('¡Fin! Ahora veréis cómo era.', 'info');
      else if (next.wrong && next.try !== wasTry) { pill.say(next.fixed.some(Boolean) ? 'Algo no encaja: lo que está bien ya se queda.' : 'Algo no encaja: ¡probad otra vez!', 'info'); if (!first) { sfx.play('pop'); if (!reducedMotion()) spots.forEach((s, i) => { if (!own.fixed[i]) animate(s, [{ transform: 'none' }, { transform: 'translateY(-14px) rotate(-5deg)' }, { transform: 'translateY(0) rotate(4deg)' }, { transform: 'none' }], { duration: 520, delay: i * 50, easing: 'out', fill: 'none' }); }); } }
      wasTry = next.try;
    },
    pause(on) { paused = on; el.inert = on; },
    destroy() { dead = true; drag?.ghost?.remove(); drag = null; pill.stop(); card.close(); el.remove(); },
  };
}
