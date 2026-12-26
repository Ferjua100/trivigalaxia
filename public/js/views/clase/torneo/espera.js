// TriviGalaxia — LA PIZARRA DEL TORNEO: la sala de espera. Cada persona que entra enciende una luz (docs/TORNEO.md §12.3).
import { h, mount, fx, animate } from '/js/core/dom.js';
import { Button, IconButton, openModal } from '/js/ui/index.js';
import { cieloEl } from '/js/art/torneo/cielo.js';
import { Persona, ajustaNombres, alMedir, dato, esPar, hora } from './comun.js';
import { HELLOS, TOURNAMENT_MODE } from '/shared/torneo/online.js';
import { qrSvg } from '../qr.js';
import { joinAddress, joinLink, DIFF_NAME } from '../comun.js';
import { Ajustes } from './crear.js';

const HELLO_MS = 4500;
/** 25 en 5×5; de 26 a 36, 6×6; hasta 40, 8×5. */
const gridOf = (n) => (n <= 25 ? [5, 5] : n <= 36 ? [6, 6] : [8, 5]);

export function Espera(env) {
  const { code } = env.tour, min = TOURNAMENT_MODE.minPlayers;
  const seats = new Map(), timers = new Set();
  let first = true;

  const title = h('h1', { tabindex: '-1' }), open = h('div.tor-espera__abierta',
    h('p.tor-espera__lead', 'Entra en'), h('p.tor-espera__url', joinAddress()), h('p.tor-espera__lead', 'y escribe'),
    h('div.tor-espera__code', { role: 'img', aria: { label: `El código ${[...code].join(' ')}` } }, [...code].map((letter) => h('span', letter))),
    h('div.tor-espera__qr', qrSvg(joinLink(code), { title: 'Código QR para entrar en el torneo' })));
  const closed = h('div.tor-espera__cerrada', h('p.tor-espera__lead', 'La entrada está cerrada'), h('p', 'Ya no puede entrar nadie más.'), Button({ label: 'Abrir la entrada', icon: 'candado-abierto', size: 'lg', variant: 'secondary', dataset: { act: 'abrir' }, onClick: () => env.host('lock', { on: false }) }));
  const past = h('div.tor-espera__cielos'), left = h('div.tor-espera__entrar', title, open, closed, past);

  const count = h('b.t-num', '0'), word = h('span'), note = h('p'), lock = IconButton({ icon: 'candado-abierto', label: 'Cerrar la entrada', round: true, variant: 'secondary', dataset: { act: 'entrada' }, onClick: () => env.host('lock', { on: !env.tour.locked }) });
  const controls = h('div.tor-mandos',
    IconButton({ icon: 'altavoz-voz', label: 'Leer en voz alta cómo se entra (L)', round: true, variant: 'secondary', dataset: { act: 'leer' }, onClick: env.readAgain }),
    IconButton({ icon: 'amigos', label: 'Quiénes están', round: true, variant: 'secondary', dataset: { act: 'gente' }, onClick: env.openPeople }), lock,
    IconButton({ icon: 'ajustes', label: 'Cambiar el torneo', round: true, variant: 'secondary', dataset: { act: 'ajustes' }, onClick: change }),
    IconButton({ icon: 'pantalla-completa', label: 'Pantalla completa (F)', round: true, variant: 'secondary', dataset: { act: 'pantalla' }, onClick: env.fullscreen }),
    IconButton({ icon: 'salir', label: 'Cerrar el torneo', round: true, variant: 'secondary', dataset: { act: 'cerrar' }, onClick: env.exit }));
  const room = h('ul.tor-espera__sala', { aria: { label: 'Quiénes han entrado' } }), facts = h('div.tor-espera__datos'), warn = h('p.tor-espera__aviso'), start = Button({ label: '¡Que empiece!', icon: 'jugar', size: 'xl', shine: true, sound: 'clickBig', dataset: { act: 'empezar' }, onClick: () => env.act('start') });
  const el = h('section.tor-piz.tor-espera', left, h('div.tor-espera__dentro', h('header', h('p.tor-espera__cuenta', count, ' ', word), note, controls), room, warn, h('footer', facts, start)));

  function change() {
    const form = Ajustes(env.ctx, { tour: env.tour, until: env.you.host.until, people: env.people.length });
    const modal = openModal({
      title: 'Cambiar el torneo', size: 'xl', align: 'left', class: 'tor-ajustes', content: form.el, onClose: form.destroy,
      actions: [Button({ label: 'Ahora no', variant: 'ghost', onClick: () => modal.close() }), Button({ label: 'Guardar', icon: 'check', dataset: { act: 'guardar' }, onClick: async () => {
        const patch = form.changes();
        if (!patch) return;
        if (!Object.keys(patch).length || await env.act('config', { config: patch })) modal.close();
      } })],
    });
  }
  function hello(li, person) {
    const text = HELLOS[person.hello];
    if (!text || li.hello === person.hello) return;
    li.hello = person.hello;
    if (first) return;
    li.querySelector('.tor-espera__hola')?.remove();
    const bubble = h('span.tor-espera__hola', text), timer = setTimeout(() => { bubble.remove(); timers.delete(timer); }, HELLO_MS);
    timers.add(timer); li.append(bubble); fx.popIn(bubble, { duration: 300 });
  }
  function paintSeats() {
    const { people } = env, [cols, rows] = gridOf(people.length), ids = new Set(people.map((person) => person.id));
    room.style.setProperty('--cols', cols); room.style.setProperty('--rows', rows); room.dataset.cols = cols;
    for (const [id, li] of seats) if (!ids.has(id)) { li.remove(); seats.delete(id); }
    let joined = 0;
    for (const person of people) {
      let li = seats.get(person.id);
      if (!li) { li = Persona(person, 'li'); seats.set(person.id, li); if (!first) { joined += 1; animate(li, [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'none' }], { duration: 520, easing: 'back' }); } }
      li.classList.toggle('is-lejos', !person.here);
      hello(li, person);
    }
    room.replaceChildren(...people.map((person) => seats.get(person.id)), ...Array.from({ length: Math.max(0, cols * rows - people.length) }, () => h('li.is-hueco', { aria: { hidden: 'true' } })));
    if (joined) env.ctx.sfx.play('join');
  }
  function update() {
    const { tour, you, people } = env, n = people.length, missing = Math.max(0, min - n), { batches, fill, until } = you.host;
    title.textContent = tour.title ? `Torneo de ${tour.title}` : 'Enciende tu luz';
    open.hidden = tour.locked; closed.hidden = !tour.locked;
    lock.setIcon?.(tour.locked ? 'candado' : 'candado-abierto');
    lock.setAttribute('aria-label', tour.locked ? 'Abrir la entrada' : 'Cerrar la entrada'); lock.title = lock.getAttribute('aria-label');
    count.textContent = String(n); word.textContent = n === 1 ? 'luz' : 'luces';
    note.textContent = missing ? `Con ${missing} más ya se puede empezar.` : tour.title ? 'Enciende tu luz' : 'Van llegando…';
    paintSeats();
    past.hidden = !tour.past.length; left.classList.toggle('is-sola', !tour.past.length);
    mount(past, h('p', 'Vuestros cielos'), h('ul', tour.past.slice(0, 3).map(({ shape, stage, colors, day }) => h('li', { style: { '--e1': colors[0] ?? '#3B2FB0', '--e2': colors[1] ?? colors[0] ?? '#0F5E86' } }, cieloEl({ shape, stage, colors, mini: true }), h('span', day)))));
    const { packs, difficulty } = tour.config, duels = Math.floor(n / 2);
    mount(facts, dato('reloj', until ? `Hasta las ${hora(until)}` : `Unos ${tour.minutes} minutos`), dato('planeta', packs.length === 1 ? packs[0].name : `${packs.length} planetas`), dato('cerebro', tour.ownLevel ? 'Cada cual a su nivel' : DIFF_NAME[difficulty]),
      missing ? null : dato('amigos', esPar(n) ? `${duels} duelos a la vez` : `${duels} ${duels === 1 ? 'duelo' : 'duelos'}, y uno de tres`));
    warn.textContent = batches === 0 ? 'Con estos planetas no hay bastantes preguntas de elegir o de verdadero y falso. Añade otro.' : fill ? `Faltan preguntas de este nivel: completaremos con las de ${DIFF_NAME[fill]}.` : batches === 1 && n >= min ? 'Con estos planetas, todas las mesas tendrán las mismas preguntas. Añade otro si quieres.' : '';
    warn.hidden = !warn.textContent;
    start.setDisabled(missing > 0 || batches === 0);
    first = false;
    requestAnimationFrame(() => { if (el.isConnected) ajustaNombres(room); });
  }
  const stop = alMedir(room, () => ajustaNombres(room));
  update();
  return { el, update, primary: () => { if (!start.disabled) start.press(); }, lee: () => (env.tour.locked ? ['La entrada está cerrada.'] : [`Entra en ${joinAddress()} y escribe ${[...code].join(', ')}.`]), destroy() { stop(); timers.forEach(clearTimeout); } };
}
