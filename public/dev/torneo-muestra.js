// Modo torneo · MUESTRA de las escenas y las piezas, con los mensajes de torneo-ejemplos.js y sin servidor.
//   /dev/torneo.html      en el móvil          /dev/torneo-pizarra.html      en la pizarra
//   (sin parámetros) el índice · ?ver=telon|fuegos|cielo|puntos|foto|sorteo|regla|copa|momento|piezas
//   &figura=cohete · &color=1|2|3 (cielo) · &ronda=puente (sorteo y regla) · &copa=cometa · &n=1|3|6|12 (momento) · &yo=t4
// Ajustes para mirar: &letra=grande · &contraste=alto · &quieto=1 (menos movimiento) · &fin=1 (la escena, ya acabada: `stop()`)
import { h, mount } from '/js/core/dom.js';
import { CAN_DRAW } from '/js/art/torneo/cielo.js';
import { cielo, copa, momento, regla, sorteo, telon } from '/js/ui/torneo/escenas.js';
import { Camino, Cara, Estampa, Marcador, chapaCopa, copaEl, cuerda, encogeNombre, luces, tresSombras } from '/js/ui/torneo/piezas.js';
import { CUPS, MENTIONS, SPECIALS } from '/shared/torneo/online.js';
import { FIGURES } from '/shared/torneo/figuras.js';
import { EXAMPLES } from './torneo-ejemplos.js';

const q = new URLSearchParams(location.search), main = document.getElementById('tor-dev'), root = document.documentElement, { size } = main.dataset;
root.classList.toggle('large-text', q.get('letra') === 'grande'); root.classList.toggle('high-contrast', q.get('contraste') === 'alto');
root.classList.toggle('reduce-motion', q.has('quieto') || matchMedia('(prefers-reduced-motion: reduce)').matches);

const { people } = EXAMPLES.people, person = (id) => people.find((one) => one.id === id), { ending } = EXAMPLES.host.ceremony.tour;
const shape = q.get('figura') ?? ending.shape, special = q.get('ronda') ?? 'eclipse', goal = special === 'puente' ? 6 : null, n = Number(q.get('n') ?? 3), me = q.get('yo') ?? (size === 'movil' ? 't1' : null);
const stars = FIGURES[shape].points.map(() => []);
people.forEach(({ id }, i) => stars[(i * 7) % stars.length].push(id));
const PLANET = { animales: 'Planeta Animalia', espacio: 'Planeta Cosmos', mates: 'Planeta Númerix' };
const phrase = ({ id, arg }) => MENTIONS.find((mention) => mention.id === id).text.replace('{n}', arg).replace('{planeta}', PLANET[arg]).replace('{nombre}', person(arg)?.name);
const cup = ending.cups.find((one) => one.cup === (q.get('copa') ?? 'luna')) ?? ending.cups[0];
const ALL = [...CUPS.ids, 'galaxia'];
const galaxy = EXAMPLES.scenes.galaxia.tour.ending.galaxy;
const board = (marks, more = {}) => ({ sides: marks.map((lit, i) => ({ person: person(['t1', 't6', 't18'][i]), marks: lit, you: i === 0 })), total: 5, now: 3, ...more });

function pieces() {
  const { you: mine } = EXAMPLES.player.fans, steps = [...mine.done.map(({ won }, i) => ({ label: ['Ronda 1', 'Ronda 2', 'Puente', 'Cuartos', 'Semis'][i], state: won ? 'won' : 'played' })), { label: 'Final', state: 'now' }];
  return h('div.tor-dev__piezas',
    Marcador(board([[1, 0, 1], [1, 1, 0]])), Marcador(board([[1, 0, 1], [1, 1, 0]], { covered: true })), Marcador(board([[1, 0, 1], [1, 1, 0]], { bridge: { planks: 4, goal: 6 } })), Marcador(board([[1, 0, 1], [1, 1, 1], [0, 0, 1]])),
    h('div', luces({ marks: [1, 0, 1, 1, 1], total: 5 }), luces({ marks: [1, 0], total: 3, now: 2 })), h('div', [[4, 0], [2, 2], [0, 5]].map(([a, b]) => { const rope = cuerda(a, b); rope.style.width = '12rem'; return rope; })),
    h('div', ALL.map((id) => copaEl(id, { size: 90 })), ALL.map((id) => chapaCopa(id))), h('div', { style: { maxWidth: '18rem' } }, tresSombras()),
    Camino({ steps, cup: 'luna', me: person('t1') }), Camino({ steps: [{ label: 'Ronda 1', state: 'won' }, { label: 'Ronda 2', state: 'now' }, { label: 'Ronda 3', state: 'next' }], me: person('t2') }),
    h('div', CAN_DRAW.map((id, i) => { const stamp = Estampa({ shape: id, stage: 1 + (i % 3), colors: ending.colors, mention: 'A la segunda, sí', day: '9 de enero', seal: i === 1, star: 4 }); stamp.style.width = '9.5rem'; return stamp; })),
    h('div', people.map((one) => { const face = Cara(one); face.style.width = '3rem'; return face; })));
}
const SHOW = {
  telon: () => telon({ size }), fuegos: () => telon({ size, fireworks: true }),
  cielo: () => cielo({ size, shape, stage: Number(q.get('color') ?? 2), colors: ending.colors, stars, people, mine: me, lights: ending.lights }),
  puntos: () => cielo({ size, points: EXAMPLES.player.recap.tour.sky.points }), foto: () => cielo({ size, shape, stage: 3, colors: ending.colors, stars, people, mine: me, still: true }),
  sorteo: () => sorteo({ size, cards: SPECIALS.slice(0, 3), pick: Math.max(0, SPECIALS.indexOf(special)) }), regla: () => regla({ size, special, goal, pay: true }),
  copa: () => copa({ size, cup: cup.cup, who: person(cup.who), rivals: cup.rivals.map(person) }), galaxia: () => copa({ size, cup: 'galaxia', who: person(galaxy.lead), crew: galaxy.who.map(person) }), momento: () => momento({ size, items: ending.mentions.slice(6, 6 + n).map((mention) => ({ who: person(mention.who), text: phrase(mention) })) }),
  piezas: () => ({ el: pieces(), stop() {} }),
};
const wanted = q.get('ver');
if (!SHOW[wanted]) mount(main, h('nav.tor-dev__indice', Object.keys(SHOW).map((id) => h('a', { href: `?ver=${id}` }, id))));
else {
  const scene = SHOW[wanted]();
  mount(main, scene.el); encogeNombre(main);
  if (q.has('fin')) scene.stop();
  window.muestra = scene;
}
