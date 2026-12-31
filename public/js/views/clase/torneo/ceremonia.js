// TriviGalaxia — LA PIZARRA DEL TORNEO: la ceremonia, la foto final y el final (docs/TORNEO.md §6.2, §12.3 y §13.7).
import { h, animate, fmtNumber, reducedMotion } from '/js/core/dom.js';
import { Button } from '/js/ui/index.js';
import { cieloEl, faceSpots } from '/js/art/torneo/cielo.js';
import { cielo, copa, momento, telon } from '/js/ui/torneo/escenas.js';
import { Cara, caraSvg } from '/js/ui/torneo/piezas.js';
import { FIGURES } from '/shared/torneo/figuras.js';
import { GALAXY } from '/shared/torneo/galaxia.js';
import { ajustaNombres, alMedir, enLetra, fraseDe, luces, nombreDeCopa } from './comun.js';

const titleOfCups = (n) => (n === 1 ? '¡La copa ya tiene nombre!' : `¡Las ${enLetra(n)} copas ya tienen nombre!`);
const figureOf = (shape) => FIGURES[shape].un;                // «una ballena»
const facesOf = (stars, person) => stars.map((ids) => ids.map(person).filter(Boolean).map((one) => caraSvg(one)));

/* ------------------------------------------------------------------ */
/* las escenas                                                          */
/* ------------------------------------------------------------------ */
export function Ceremonia(env) {
  const { scene, ending, sky, cups } = env.tour, el = h('section.tor-piz.tor-plena.tor-ceremonia', { dataset: { scene: scene.id } });
  const done = [];
  let words = [], playing = null;
  const put = (made, ...more) => { playing = made; el.replaceChildren(...more.slice(0, 1).filter(Boolean), h('div.tor-plena__sitio', made.el), ...more.slice(1).filter(Boolean)); };
  if (scene.id === 'telon') { put(telon({ size: 'pizarra', fireworks: Boolean(ending?.crowdGoal) })); env.ctx.sfx.play('reveal'); words = ending?.crowdGoal ? ['¡Menuda grada! Fuegos artificiales para todos.'] : []; }
  else if (scene.id === 'cielo' && ending?.shape) {
    const lights = ending.lights ?? sky.lights;
    put(cielo({ size: 'pizarra', shape: ending.shape, stage: ending.stage, colors: ending.colors, stars: ending.stars, people: env.people, lights }));
    words = [`Habéis dibujado ${figureOf(ending.shape)}. ${fmtNumber(lights)} luces entre todos.`]; env.ctx.sfx.play('star');
  } else if (scene.id === 'copa' && ending?.cups.length) {
    const { cup, who, rivals } = ending.cups.at(-1), winner = env.person(who), others = rivals.map(env.person).filter(Boolean);
    if (winner) {
      put(copa({ size: 'pizarra', cup, who: winner, rivals: others }), h('h1.tor-ceremonia__titulo', { tabindex: '-1' }, titleOfCups(cups?.length ?? 1)));
      words = [`${nombreDeCopa(cup)}: ${winner.name}.`]; env.ctx.sfx.play('win');
    }
  } else if (scene.id === GALAXY.id && ending?.galaxy) {
    const { lead, who, lights, tie } = ending.galaxy, winner = env.person(lead);
    // por qué: lo suyo y nada más; de los otros equipos, ningún número
    const why = lights ? `Ha encendido ${luces(lights)}${tie ? ' y ha ganado el desempate' : ''}.` : '';
    if (winner) {
      put(copa({ size: 'pizarra', cup: GALAXY.id, who: winner, crew: who.map(env.person).filter(Boolean) }), h('header.tor-ceremonia__titulo', h('h1', { tabindex: '-1' }, `¡La ${GALAXY.name} es para el equipo de ${winner.name}!`), why ? h('p', why) : null));
      words = [`${GALAXY.name}: el equipo de ${winner.name}.`, why].filter(Boolean); env.ctx.sfx.play('win');
    }
  } else if (scene.id === 'momentos') Momentos();
  else if (scene.id === 'aplauso') { el.append(Foto(env)); env.ctx.sfx.play('achievement'); }
  /* tres, seis o doce por página; al acabar, cada avatar vuelve a su estrella (con doce no queda sitio para el cielo) */
  function Momentos() {
    // las que aún no se han visto; si se acaba de entrar, las de esta página: de tres, de seis o de doce, según las que lleguen
    const seen = env.memo.mentions ??= new Set(), all = ending.mentions, size = [3, 6, 12].find((n) => all.length <= n * (scene.page + 1)) ?? 12;
    const fresh = seen.size ? all.filter(({ who }) => !seen.has(who)) : all.slice(size * scene.page), page = fresh.length ? fresh : all.slice(-size), items = page.map((mention) => ({ who: env.person(mention.who), text: fraseDe(mention, { packs: env.tour.config.packs, person: env.person }) })).filter(({ who }) => who);
    if (!seen.size) all.forEach(({ who }) => seen.add(who));
    page.forEach(({ who }) => seen.add(who));
    if (!items.length) return;
    const art = ending.shape && items.length <= 6 ? cieloEl({ shape: ending.shape, stage: ending.stage, colors: ending.colors, faces: facesOf(ending.stars, (id) => (seen.has(id) && !page.some(({ who }) => who === id) ? env.person(id) : null)) }) : null, band = art ? h('div.tor-ceremonia__cielo', { aria: { hidden: 'true' } }, art) : null;
    put(momento({ size: 'pizarra', items }), null, band);
    words = items.map(({ who, text }) => `${who.name}: ${text}.`); env.ctx.sfx.play('pop');
    let flown = false;
    env.tick((ms) => {
      if (flown || ms === null || ms > 1000 || !art || reducedMotion()) return;
      flown = true;
      const spots = faceSpots(ending.shape), box = art.getBoundingClientRect(), area = el.getBoundingClientRect();
      items.forEach(({ who }, i) => {
        const at = spots[ending.stars.findIndex((ids) => ids.includes(who.id))], card = el.querySelectorAll('.tor-momento__face')[i];
        if (!at || !card) return;
        const from = card.getBoundingClientRect(), flying = Cara(who); flying.classList.add('tor-vuelo'); flying.setAttribute('aria-hidden', 'true');
        flying.style.width = `${from.width}px`; el.append(flying); done.push(() => flying.remove());
        animate(flying, [{ transform: `translate(${from.left - area.left}px, ${from.top - area.top}px)` }, { transform: `translate(${box.left - area.left + at[0] * box.width - from.width / 2}px, ${box.top - area.top + at[1] * box.height - from.height / 2}px) scale(.18)` }], { duration: 850, delay: i * 40, easing: 'inOut' });
        card.closest('li').style.opacity = '.25';
      });
    });
  }
  done.push(alMedir(el, () => ajustaNombres(el)));       // también al ponerla a pantalla completa
  if (words.length) env.read(words);
  return { el, update() {}, lee: () => words, destroy() { playing?.stop(); done.forEach((fn) => fn()); } };
}

/* ------------------------------------------------------------------ */
/* la foto final                                                        */
/* ------------------------------------------------------------------ */
/** «La ballena de 4.º B»: lo que ha quedado en el cielo y, debajo, todo el mundo. */
export function Foto(env) {
  const { tour, people } = env, { ending, title } = tour, drawn = ending?.shape, name = drawn ? FIGURES[ending.shape].name : 'Vuestro cielo', of = title ? ` de ${title}` : '';
  return h('div.tor-foto', h('h1', { tabindex: '-1' }, `${name}${of}`),
    drawn ? h('div.tor-foto__cielo', cieloEl({ shape: ending.shape, stage: ending.stage, colors: ending.colors, faces: facesOf(ending.stars, env.person), title: `${name}${of}` })) : null,
    h('ul', { aria: { label: 'Quiénes habéis jugado' }, dataset: { many: people.length > 27 ? '' : null } }, people.map((person) => h('li', { title: person.name }, Cara(person), h('span.sr-only', person.name)))));
}

/* ------------------------------------------------------------------ */
/* el final                                                             */
/* ------------------------------------------------------------------ */
export function Fin(env) {
  const { leg } = env.tour, more = leg.n < leg.of, actions = h('footer.tor-fin__botones'), report = h('p.tor-fin__informe', 'El informe está en «Mis informes».');
  const button = (label, iconName, variant, act, onClick) => Button({ label, icon: iconName, variant, size: 'lg', dataset: { act }, onClick });
  let key = null;
  const el = h('section.tor-piz.tor-fin', Foto(env), more ? h('p.tor-fin__segundo', h('b', '¡A por el segundo!'), ' Otras parejas, otro cielo. Podéis descansar un rato antes.') : null, actions, report);
  function update() {
    const { reportId } = env.you.host, next = String(reportId);
    if (next === key) return;
    key = next;
    report.hidden = !reportId;      // aquí no se abre: lo está mirando toda la clase, y dice quién puede necesitar ayuda
    actions.replaceChildren(...[
      more ? button('Empezar el segundo', 'jugar', 'primary', 'segundo', () => env.host('leg')) : button('Otro torneo', 'recargar', 'primary', 'otro', () => env.act('again', {})),
      more ? null : button('Uno corto', 'cronometro', 'secondary', 'corto', () => env.act('again', { pace: 'corto' })),
      button('Terminar', 'salir', 'secondary', 'terminar', env.finish)].filter(Boolean));
  }
  update();
  return { el, update, lee: () => [more ? '¡A por el segundo! Otras parejas, otro cielo.' : `${el.querySelector('h1').textContent}. ¡Hasta la próxima!`], destroy() {} };
}
