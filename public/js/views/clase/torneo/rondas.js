// TriviGalaxia — LA PIZARRA DEL TORNEO: cómo va, la carta de la ronda, los duelos en marcha y el cielo de entre rondas (docs/TORNEO.md §12.3).
import { h, animate, countUp, fx, plural, reducedMotion } from '/js/core/dom.js';
import { Button, glyph } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { cieloEl } from '/js/art/torneo/cielo.js';
import { planetaTapadoEl } from '/js/art/torneo/rondas.js';
import { cielo, regla, sorteo } from '/js/ui/torneo/escenas.js';
import { RONDAS, copaEl, luces as bolitas } from '/js/ui/torneo/piezas.js';
import { CUPS } from '/shared/torneo/online.js';
import { bridgeGoal } from '/shared/torneo/reglas.js';
import { Mayus, Persona, ajustaNombres, alMedir, conMonedas, cuenta, entran, esPar, luces, planeta } from './comun.js';
import { cartelDe } from './carteles.js';

/* ------------------------------------------------------------------ */
/* cómo va                                                              */
/* ------------------------------------------------------------------ */
export function ComoVa(env) {
  const { tour } = env, second = tour.leg.n > 1, { questions } = tour.config, { cups } = tour.plan, names = ['Duelos', 'Copas', 'Gran Final'];
  // con «Una ronda menos» cambian sin salir de aquí
  const textos = () => [
    `${Mayus(cuenta(questions, 'pregunta', 'preguntas'))}. Cada acierto, una luz. La última vale doble.`,
    `Después de ${plural(env.tour.plan.duels, 'duelo', 'duelos')}, cada cual va a una copa. Todo el mundo empieza de cero.`,
    `${Mayus(cuenta(cups, 'copa', 'copas'))} y un cielo que encendéis entre todos.`,
  ];
  const arts = [bolitas({ marks: [1, 1, 0, 1, 1].slice(-questions), total: questions }), h('span.tor-como__copas', CUPS.ids.slice(0, cups).map((id) => copaEl(id, { size: null }))), cieloEl({ shape: 'velero', mini: true })];
  const texts = names.map(() => h('p')), update = () => textos().forEach((text, i) => { texts[i].textContent = text; });
  const cards = names.map((name, i) => h('li', h('i', { aria: { hidden: 'true' } }, String(i + 1)), h('div.tor-como__art', { aria: { hidden: 'true' } }, arts[i]), h('h2', name), texts[i]));
  const lines = () => textos().map((text, i) => `${names[i]}. ${text}`), title = h('h1', { tabindex: '-1' }, second ? '¡A por el segundo!' : 'Cómo va');
  const again = () => env.read(second ? ['¡A por el segundo! Otras parejas, otro cielo.'] : lines(), { onLine: (i) => light(second ? -1 : i), onEnd: () => light(-1) });
  const light = (on) => cards.forEach((card, i) => card.classList.toggle('is-on', i === on));
  const el = h('section.tor-piz.tor-como', title, second ? h('p.tor-como__sub', 'Otras parejas, otro cielo.') : null, h('ol', cards),
    h('footer', second ? null : Button({ label: 'Otra vez', icon: 'altavoz-voz', size: 'lg', variant: 'secondary', dataset: { act: 'otra-vez' }, onClick: again }), Button({ label: '¡Allá vamos!', icon: 'jugar', size: 'xl', shine: true, sound: 'clickBig', dataset: { act: 'vamos' }, onClick: () => env.host('next', { phase: env.tour.phase }) })));
  update();
  entran(cards, 110);
  again();
  return { el, update, again, destroy() {} };
}

/* ------------------------------------------------------------------ */
/* la carta: sorteo y regla                                             */
/* ------------------------------------------------------------------ */
/** Con sorteo, la carta se gira a los tres segundos; un poco después pasa a verse entera, con su dibujo en movimiento, y se lee. */
const RULE_LEFT_MS = 3600;
export function Carta(env) {
  const { step, config } = env.tour, { special, draw } = step, pay = conMonedas(env.tour), goal = special === 'puente' && esPar(env.people.length) ? bridgeGoal(2, config.questions ?? 5) : null;
  const ronda = RONDAS[special], el = h('section.tor-piz.tor-plena'), foot = h('p.tor-plena__pie', special === 'puente' && step.n === step.of ? `Ronda ${step.n} de ${step.of}. La última antes de las copas.` : `Ronda ${step.n} de ${step.of}`), host = h('div.tor-plena__sitio');
  const lee = () => [`¡${ronda.name}!`, ronda.rule({ goal, pay })];
  let scene = null, ruled = false;
  el.append(host, foot);
  const put = (next) => { scene?.stop(); scene = next; host.replaceChildren(next.el); };
  const rule = () => { if (ruled) return; ruled = true; put(regla({ size: 'pizarra', special, goal, pay })); env.ctx.sfx.play('unlock'); env.read(lee()); };
  if (!draw) rule();
  else { put(sorteo({ size: 'pizarra', cards: draw.cards, pick: draw.pick, pay })); env.ctx.sfx.play('whoosh'); env.tick((ms) => { if (ms <= RULE_LEFT_MS) rule(); }); }
  return { el, update() {}, lee: () => (ruled ? lee() : ['¿Qué ronda tocará?']), destroy() { scene?.stop(); } };
}

/* ------------------------------------------------------------------ */
/* los duelos de una ronda                                              */
/* ------------------------------------------------------------------ */
const gridOf = (n) => (n <= 2 ? [2, 1] : n <= 4 ? [2, 2] : n <= 6 ? [3, 2] : n <= 9 ? [3, 3] : n <= 12 ? [4, 3] : [5, Math.ceil(n / 5)]);
const SAY = { vs: 'Busca con quién juegas', pick: 'Cada cual elige un planeta', duels: 'Cada planeta se enciende según avanza su duelo' };
/** El nombre de la ronda, tal como sale arriba y se lee. */
export const nombreDeRonda = ({ step }) => (step.kind === 'cup' ? { cuartos: 'Cuartos de final', semis: 'Semifinales' }[step.name] : `Ronda ${step.n}${step.special ? ` · ${RONDAS[step.special].name}` : ''}`);

export function Ronda(env) {
  const { packs, questions } = env.tour.config, total = questions ?? 5, covered = env.tour.step.special === 'eclipse';
  const title = h('h1', { tabindex: '-1' }, nombreDeRonda(env.tour)), sub = h('p'), list = h('ul.tor-ronda__duelos'), pie = Pie(env), cards = new Map();
  const el = h('section.tor-piz.tor-rondas', h('header.tor-cab', h('div', title, sub)), list, pie.el);
  function paint(id, n, over) {
    const card = cards.get(id);
    if (!card || (card.over && !over)) return;
    card.world.style.setProperty('--n', over ? 1 : Math.min(1, n / total));
    if (over && !card.over) { card.over = true; card.el.classList.add('is-hecho'); if (!card.fresh) fx.bump(card.world); }
  }
  function update() {
    const { tour } = env, [cols, rows] = gridOf(tour.duels.length);
    sub.textContent = SAY[tour.phase];
    list.style.setProperty('--cols', cols); list.style.setProperty('--rows', rows); list.dataset.cols = cols; list.dataset.rows = rows;
    if (!cards.size) {
      tour.duels.forEach((duel, i) => {
        const people = duel.who.map((id) => Persona(env.person(id))), world = h('div.tor-duelo__mundo', { class: { 'is-tapado': covered } }, h('span', covered ? planetaTapadoEl() : planeta(packs[i % packs.length])), h('i', glyph('check')));
        const node = h('li.tor-duelo', { class: { 'is-tres': people.length === 3 } }, people[0], world, people.slice(1));
        cards.set(duel.id, { el: node, world, over: false, fresh: true }); list.append(node); paint(duel.id, 0, false);
      });
      entran([...cards.values()].map((card) => card.el), 45);
    }
    for (const duel of tour.duels) { if (duel.over) paint(duel.id, total, true); if (cards.has(duel.id)) cards.get(duel.id).fresh = false; }
    pie.update();
  }
  const stop = alMedir(list, () => ajustaNombres(list));
  update();
  return {
    el, update, moment: pie.moment, lee: () => leeRonda(env),
    pulse(msg) { for (const { d, n, over } of msg.live) paint(d, n, over); pie.update(msg); },
    destroy() { stop(); pie.destroy(); },
  };
}
export function leeRonda({ tour, people }) {
  const { special } = tour.step;
  if (!special) return [`${nombreDeRonda(tour)}.`, `${Mayus(cuenta(tour.config.questions ?? 5, 'pregunta', 'preguntas'))}. Cada acierto, una luz. La última vale doble.`];
  return [`¡${RONDAS[special].name}!`, RONDAS[special].rule({ goal: special === 'puente' && esPar(people.length) ? bridgeGoal(2, tour.config.questions ?? 5) : null, pay: conMonedas(tour) })];
}

/** El pie de una ronda: las luces de la clase, el cartel del momento y cuántos duelos han acabado. */
const POSTER_MS = 8000;
export function Pie(env, { extra = null } = {}) {
  const number = h('span.t-num'), pill = h('span.tor-luz', number), poster = h('b.tor-pie__cartel'), done = h('span.tor-pie__dice');
  const el = h('footer.tor-pie-ronda', pill, poster, done);
  let shown = env.tour.sky.lights, timer = 0;
  number.textContent = luces(shown);
  const rest = () => { poster.replaceChildren(...(extra?.() ? [extra()] : [])); };
  function update(pulse = null) {
    const { tour } = env, all = tour.duels.length, over = pulse ? all - pulse.left : tour.duels.filter((duel) => duel.over).length, sky = pulse?.sky ?? tour.sky.lights;
    if (sky > shown) { fly(pill, sky - shown); countUp(number, shown, sky, 700, { format: luces }); shown = sky; }
    done.textContent = tour.phase !== 'duels' ? '' : over === 0 ? plural(all, 'duelo en marcha', 'duelos en marcha') : `${over === 1 ? 'Ya ha acabado' : 'Ya han acabado'} ${over} de ${plural(all, 'duelo', 'duelos')}`;
  }
  function moment(msg) {
    const text = cartelDe(msg, env);
    if (!text) return;
    clearTimeout(timer);
    poster.replaceChildren(text); fx.popIn(poster, { duration: 380 });
    env.ctx.sfx.play('star');
    timer = setTimeout(rest, POSTER_MS);
  }
  rest(); update();
  return { el, update, moment, destroy: () => clearTimeout(timer) };
}
/** Las luces vuelan al contador sin decir de quién son: salen de cualquier sitio, no del duelo que las ha encendido. */
function fly(pill, n) {
  if (reducedMotion() || !pill.isConnected) return;
  const root = pill.closest('.tor-piz'), box = root.getBoundingClientRect(), to = pill.getBoundingClientRect();
  for (let i = 0; i < Math.min(5, n); i++) {
    const spark = h('i.tor-chispa', { aria: { hidden: 'true' } }), x = box.width * (0.1 + 0.8 * Math.random()), y = box.height * (0.25 + 0.4 * Math.random());
    root.append(spark);
    animate(spark, [{ transform: `translate(${x}px, ${y}px) scale(.3)`, opacity: 0 }, { transform: `translate(${x}px, ${y - 30}px) scale(1)`, opacity: 1, offset: 0.3 }, { transform: `translate(${to.left - box.left + to.width / 2}px, ${to.top - box.top}px) scale(.5)`, opacity: 0.9 }], { duration: 1100, delay: i * 110, easing: 'inOut' }).finished.finally(() => spark.remove());
  }
}

/* ------------------------------------------------------------------ */
/* el cielo: entre rondas, y con dos duelos o menos en marcha           */
/* ------------------------------------------------------------------ */
export function Cielo(env) {
  const { sky } = env.tour, before = h('span'), number = h('b.t-num', luces(sky.lights)), last = h('p.tor-sera__casi'), title = h('h1', { tabindex: '-1' }, sky.points.length ? '¿Qué será?' : 'Vuestro cielo'), poster = h('p.tor-sera__cartel');
  const scene = sky.points.length ? cielo({ size: 'pizarra', points: sky.points }) : null;
  const el = h('section.tor-piz.tor-sera', scene ? h('div.tor-sera__cielo', scene.el) : h('div.tor-sera__cielo.is-vacio', icon('estrella', { size: null })), h('div.tor-sera__texto', title, h('p', before, number), last, poster));
  let shown = sky.lights, timer = 0;
  const lead = () => (shown === 1 ? 'Ya hay ' : 'Ya sois ');
  function update(pulse = null) {
    const { tour } = env, now = pulse?.sky ?? tour.sky.lights;
    if (now > shown) { countUp(number, shown, now, 700, { format: luces }); shown = now; before.textContent = lead(); }
    last.textContent = tour.phase === 'duels' ? 'Ya casi estamos.' : '';
  }
  before.textContent = lead();
  update();
  env.ctx.sfx.play('reveal');
  return {
    el, update: () => update(), pulse: update, lee: () => [`${lead()}${luces(shown)}.${sky.points.length ? ' ¿Qué será?' : ''}`],
    moment(msg) { const text = cartelDe(msg, env); if (!text) return; clearTimeout(timer); poster.textContent = text; fx.popIn(poster, { duration: 380 }); timer = setTimeout(() => { poster.textContent = ''; }, POSTER_MS); },
    destroy() { clearTimeout(timer); scene?.stop(); },
  };
}
