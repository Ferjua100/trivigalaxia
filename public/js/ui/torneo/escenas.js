// TriviGalaxia · Modo torneo — ESCENAS: lo que se pinta igual en la pizarra y en el móvil (docs/TORNEO.md §6.2, §12 y §18.3).
//
//   import { useScenes, telon, cielo, sorteo, regla, copa, momento } from '/js/ui/torneo/escenas.js';
//   await useScenes();                                        // una vez, antes de la primera
//   const scene = copa({ size: 'pizarra', cup: 'luna', who, rivals });
//   sitio.replaceChildren(scene.el);   …   scene.stop();
//
// Todas devuelven { el, stop }. `size`: 'movil' (la pantalla de quien juega) | 'pizarra'. Llenan su caja. La animación empieza al crearlas, y al
// volver a mitad, o con menos movimiento, basta con `stop()`: deja la escena acabada, sin nada que se mueva solo. No ponen sonido ni leen en voz
// alta: eso, quien las usa. Las personas son las de `to_people`.
//   telon({ size, fireworks })                                         la nave a oscuras, solo con las luces; con fuegos si la grada llegó a su meta
//   cielo({ size, shape, stage, colors, stars, people, mine, lights })  la figura se dibuja, y cada avatar enciende su estrella
//        cielo({ size, points })                                       «¿Qué será?»: solo los puntos, sin texto
//        cielo({ …, still: true })                                     ya dibujada y sin texto, para la foto final y para quien vuelve
//   sorteo({ size, cards, pick, pay })                                 las cartas se mezclan y se gira la `pick`
//   regla({ size, special, goal, pay })                                la carta entera, con su dibujo en movimiento
//   copa({ size, cup, who, rivals })                                   quien gana, con su copa, su guía y su rival al lado
//        copa({ size, cup: 'galaxia', who, crew })                     la Copa Galaxia: quien lleva el equipo y, a su lado, todo su equipo con sus nombres
//   momento({ size, items: [{ who, text }] })                          1, 3, 6 o 12 a la vez
import { h, useCss, animate, reducedMotion, listText, fmtNumber } from '/js/core/dom.js';
import { g, P, C, polar, root, spark, stroke, rng } from '/js/art/core.js';
import { rondaEl } from '/js/art/torneo/rondas.js';
import { cieloEl } from '/js/art/torneo/cielo.js';
import { CUP_NAMES } from '/shared/torneo/online.js';
import { FIGURES } from '/shared/torneo/figuras.js';
import { GALAXY } from '/shared/torneo/galaxia.js';
import { Cara, Guia, PIECES_CSS, RONDAS, caraSvg, chapaCopa, colorDeCopa, confeti, copaEl, encogeNombre, nombreEl, rayos } from './piezas.js';

export const SCENES_CSS = '/css/views/torneo-escenas.css';
export const useScenes = () => Promise.all([PIECES_CSS, SCENES_CSS, '/js/art/art.css'].map(useCss));
const SCREENS_CSS = ['/css/views/torneo.css', '/css/views/torneo-pizarra.css'];
/** Los móviles y la pizarra comparten nombres de clase: con las dos hojas cargadas (de la pizarra a un torneo con amigos, sin recargar) solo vale la de esta pantalla. */
export function soloHoja(mine) { for (const { sheet } of document.querySelectorAll(SCREENS_CSS.map((href) => `link[href="${href}"]`).join())) if (sheet) sheet.disabled = !sheet.ownerNode.matches(`[href="${mine}"]`); }

/** El armazón: apunta animaciones y temporizadores para poder pararlos. `end`, lo que falte para dejarla acabada. */
function scene(id, size, ...kids) {
  const el = h('section', { class: ['tor-esc', `tor-esc--${id}`, `tor-esc--${size === 'pizarra' ? 'pizarra' : 'movil'}`] }, kids);
  const moves = [], timers = [], ends = [];
  let over = false;
  const fit = () => { if (el.isConnected) encogeNombre(el, '[data-fit]'); };
  requestAnimationFrame(fit);
  document.fonts?.ready.then(() => requestAnimationFrame(fit));
  return {
    el, fit,
    move(node, frames, opts) { if (node && !over) moves.push(animate(node, frames, { easing: 'out', ...opts })); },
    later(ms, fn) { if (reducedMotion()) fn(); else timers.push(setTimeout(fn, ms)); },
    atEnd(fn) { ends.push(fn); },
    api: { el, stop() { if (over) return; over = true; timers.forEach(clearTimeout); moves.forEach((move) => move.cancel()); ends.forEach((fn) => fn()); el.classList.add('is-still'); fit(); } },
  };
}
const POP = [{ opacity: 0, transform: 'scale(.4)' }, { opacity: 1, transform: 'scale(1)' }], RISE = [{ opacity: 0, transform: 'translateY(1.2em)' }, { opacity: 1, transform: 'none' }], FADE = [{ opacity: 0 }, { opacity: 1 }];

/* ------------------------------------------------------------------ */
/* telón                                                                */
/* ------------------------------------------------------------------ */
const FIRE = ['#FFD34D', '#17CFC0', '#FF6B8B', '#9A7BFF', '#7CF5C4'];
export function telon({ size, fireworks = false }) {
  const tall = size !== 'pizarra', [w, hh] = tall ? [360, 640] : [960, 540], r = rng('telon'), sky = root(`0 0 ${w} ${hh}`, { cls: 'tor-esc__sky' });
  sky.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  sky.append(g(null, Array.from({ length: 70 }, (_, i) => spark(r.r(0, w), r.r(0, hh), r.r(2, 7), ['#FFE27A', '#FFFFFF', '#7BE7F7'][i % 3], { class: `tga-twinkle tga-d${1 + (i % 5)}` }))));
  const bursts = !fireworks ? [] : [[0.24, 0.3], [0.74, 0.24], [0.5, 0.2], [0.16, 0.7], [0.84, 0.68]].map(([x, y], i) => g({ class: 'tor-esc__burst' }, Array.from({ length: 14 }, (_, k) => { const at = (d) => polar(w * x, hh * y, d, k * 360 / 14), [a, b, z] = [at(26), at(64), at(76)]; return [P(`M${a.join(' ')}L${b.join(' ')}`, null, stroke(FIRE[i], 4)), C(z[0], z[1], 4, '#FFFFFF')]; })));
  sky.append(...bursts);
  const s = scene('telon', size, sky, fireworks ? h('p.tor-esc__say', h('b', '¡Menuda grada!'), ' Fuegos artificiales para todos.') : null);
  // despacio: cada fuego tarda más de un segundo y ninguno parpadea
  bursts.forEach((burst, i) => s.move(burst, [{ opacity: 0, transform: 'scale(.1)' }, { opacity: 1, transform: 'scale(1)', offset: 0.35 }, { opacity: 0.35, transform: 'scale(1.06)' }], { duration: 2600, delay: 300 + i * 700, easing: 'out' }));
  return s.api;
}

/* ------------------------------------------------------------------ */
/* cielo                                                                */
/* ------------------------------------------------------------------ */
export function cielo({ size, shape = null, stage = 2, colors = null, stars = null, people = [], mine = null, points = null, lights = null, still = false }) {
  const byId = new Map(people.map((person) => [person.id, person])), mineAt = mine === null || !stars ? null : stars.findIndex((ids) => ids.includes(mine));
  const faces = stars?.map((ids) => ids.map((id) => byId.get(id)).filter(Boolean).map((person) => caraSvg(person)));
  const art = cieloEl({ shape, stage, colors, faces, points: shape ? null : points, mine: mineAt === -1 ? null : mineAt });
  const extra = stage >= 3 ? '¡Una estrella fugaz! Pide un deseo.' : stage === 2 ? '¡Y a todo color!' : null;
  const text = !shape || still ? null : h('div.tor-esc__text', h('h1', `Habéis dibujado ${FIGURES[shape].un}`), h('p', [lights === null ? null : `${fmtNumber(lights)} luces entre todos.`, extra].filter(Boolean).join(' ')));
  const s = scene('cielo', size, h('div.tor-esc__art', art), text);
  if (still) return s.api;
  const all = (selector) => [...art.querySelectorAll(selector)];
  if (!shape) { all('.tor-cielo__dot').forEach((dot, i) => s.move(dot, POP, { duration: 420, delay: i * 90, easing: 'back' })); return s.api; }
  // primero cada persona enciende la suya; luego se unen, y al final, el color
  const lit = all('.tor-cielo__face, .tor-cielo__dot, .tor-cielo__mine'), step = Math.min(230, 5200 / lit.length), joined = 500 + lit.length * step;
  lit.forEach((node, i) => s.move(node, POP, { duration: 520, delay: 400 + i * step, easing: 'back' }));
  s.move(art.querySelector('.tor-cielo__line'), [{ strokeDasharray: '1 1', strokeDashoffset: 1 }, { strokeDasharray: '1 1', strokeDashoffset: 0 }], { duration: 2600, delay: joined, easing: 'inOut' });
  for (const node of all('.tor-cielo__fill, .tor-cielo__dust')) s.move(node, FADE, { duration: 1400, delay: joined + 2200 });
  s.move(art.querySelector('.tor-cielo__shot'), [{ opacity: 0, transform: 'translate(40%, -20%)' }, { opacity: 1, transform: 'none' }], { duration: 900, delay: joined + 3900 });
  s.move(text, RISE, { duration: 600, delay: joined + 3000 });
  return s.api;
}

/* ------------------------------------------------------------------ */
/* cartas: sorteo y regla                                               */
/* ------------------------------------------------------------------ */
const front = (special, { goal = null, pay = false, animated = false } = {}) => h('div.tor-carta__front', rayos('#FFD34D'), rondaEl(special, { animated }), h('h2', `¡${RONDAS[special].name}!`), h('p', RONDAS[special].rule({ goal, pay })));
const back = () => h('div.tor-carta__back', { aria: { hidden: 'true' } }, '¿?');

export function sorteo({ size, cards, pick, pay = false }) {
  const list = cards.map((special, i) => h('div.tor-carta', { class: { 'is-pick': i === pick }, style: { '--n': i - (cards.length - 1) / 2 } }, back()));
  const row = h('div.tor-sorteo', { style: { '--count': cards.length } }, list), s = scene('sorteo', size, h('h1', '¿Qué ronda tocará?'), row);
  let shown = false;
  const show = () => { if (shown) return; shown = true; row.classList.add('is-shown'); list[pick].replaceChildren(front(cards[pick], { pay })); list[pick].setAttribute('role', 'status'); };
  s.atEnd(show);
  // se mezclan: cada una cruza por detrás de las demás y vuelve a su sitio
  list.forEach((card, i) => s.move(card, [0, 1, -1, 0.6, 0].map((k, n) => ({ transform: `translateX(${(k * (i % 2 ? -1 : 1) * 70).toFixed(0)}%) rotate(${n === 4 ? 0 : (i % 2 ? -1 : 1) * k * 9}deg)` })), { duration: 2400, delay: 300, easing: 'inOut', fill: 'none' }));
  s.later(2900, () => { s.move(list[pick], [{ transform: 'rotateY(0)' }, { transform: 'rotateY(90deg)' }], { duration: 260, easing: 'in', fill: 'none' }); });
  s.later(3150, () => { show(); s.move(list[pick], [{ transform: 'rotateY(-90deg) scale(.8)' }, { transform: 'none' }], { duration: 620, easing: 'back', fill: 'none' }); });
  return s.api;
}

export function regla({ size, special, goal = null, pay = false }) {
  const card = h('div.tor-carta.is-pick', front(special, { goal, pay, animated: true })), s = scene('regla', size, card);
  s.move(card, POP, { duration: 520, easing: 'back' });
  return s.api;
}

/* ------------------------------------------------------------------ */
/* copa y momentos                                                      */
/* ------------------------------------------------------------------ */
export function copa({ size, cup, who, rivals = [], crew = null }) {
  const cupArt = h('span.tor-podio__cup', copaEl(cup, { size: null, animated: true })), guide = h('span.tor-podio__guide', Guia(who, 'celebrate', { animated: true })), face = h('div.tor-podio__face', Cara(who, { animated: true }));
  const name = h('b.tor-podio__name', { dataset: { fit: '' } }, nombreEl(who.name));
  const rival = rivals.length ? h('div.tor-podio__rivals', rivals.map((person) => Cara(person)), h('p', `¡Y qué final con ${listText(rivals.map((person) => person.name))}!`)) : null;
  const mates = crew?.map((person) => h('li', Cara(person), h('b', { dataset: { fit: '' } }, nombreEl(person.name)))), team = mates && h('ul.tor-podio__crew', { dataset: { n: mates.length <= 9 ? 9 : mates.length <= 14 ? 14 : 20 }, aria: { label: 'Su equipo' } }, mates);
  const s = scene('copa', size, confeti(size === 'pizarra' ? { n: 130, seed: cup } : { n: 60, width: 390, height: 844, seed: cup }), h('article.tor-podio', { style: colorDeCopa(cup) }, rayos(colorDeCopa(cup)['--cc']), h('div.tor-podio__top', face, guide, cupArt), h('div.tor-podio__base', name, chapaCopa(cup, cup === GALAXY.id ? GALAXY.name : CUP_NAMES[cup]))), rival, team);
  if (team) s.el.classList.add('con-equipo');
  s.move(cupArt, [{ opacity: 0, transform: 'translateY(-60%)' }, { opacity: 1, transform: 'none' }], { duration: 900, easing: 'back' });
  s.move(face, POP, { duration: 700, delay: 1100, easing: 'back' });
  s.move(guide, POP, { duration: 520, delay: 1700, easing: 'back' });
  s.move(name, RISE, { duration: 520, delay: 1300 });
  s.move(rival, RISE, { duration: 520, delay: 2600 });
  mates?.forEach((mate, i) => s.move(mate, POP, { duration: 420, delay: 1900 + i * 110, easing: 'back' }));
  return s.api;
}

export function momento({ size, items }) {
  const cards = items.map(({ who, text }) => h('li', h('div.tor-momento__face', items.length <= 3 ? rayos('#9A7BFF') : null, Cara(who, { animated: items.length <= 3 })), h('b', { dataset: { fit: '' } }, nombreEl(who.name)), h('p', text)));
  const s = scene('momento', size, items.length > 1 ? h('h1', 'Vuestros momentos') : null, h('ul.tor-momentos', { dataset: { n: items.length <= 1 ? 1 : items.length <= 3 ? 3 : items.length <= 6 ? 6 : 12 } }, cards));
  cards.forEach((card, i) => s.move(card, POP, { duration: 520, delay: 120 + i * (items.length <= 3 ? 260 : 90), easing: 'back' }));
  return s.api;
}
