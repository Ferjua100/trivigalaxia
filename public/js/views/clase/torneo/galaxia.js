// TriviGalaxia — LA PIZARRA DEL TORNEO: la Copa Galaxia, la final por equipos de toda la clase (docs/TORNEO.md §24.7 y §24.12).
// Los equipos van siempre en el orden en que llegan, nunca por luces, y aquí no hay ningún número: quién gana sale en la ceremonia.
import { h, fx, listText } from '/js/core/dom.js';
import { emblemaEl } from '/js/art/torneo/copas.js';
import { Cara, copaEl, luces, nombreEl } from '/js/ui/torneo/piezas.js';
import { GALAXY } from '/shared/torneo/galaxia.js';
import { teamTotal } from '/shared/torneo/reglas.js';
import { Persona, ajustaNombres, alMedir, coloresDe, cuenta, entran, luces as luz, Mayus } from './comun.js';
import { Preguntas, numero } from './final.js';

const TITLE = `La ${GALAXY.name}`;
const cab = (...more) => h('header.tor-cab.tor-cab--galaxia', copaEl(GALAXY.id, { size: null, animated: true }), ...more);
/** Cuánta gente cabe con cada tamaño: hasta 6 y hasta 9, en filas de tres; con más, cada cara al lado de su nombre (§24.12). */
const sizeOf = (n) => (n <= 6 ? 6 : n <= 9 ? 9 : n <= 13 ? 13 : 20);

/** «La Copa Galaxia»: quién lleva cada equipo y quién va en él. */
export function Equipos(env) {
  const { teams } = env.tour.galaxy, size = sizeOf(Math.max(...teams.map(({ who }) => who.length)));
  const list = h('section.tor-equipos__sitio', { dataset: { n: teams.length, size } });
  const el = h('section.tor-piz.tor-equipos', cab(h('div', h('h1', { tabindex: '-1' }, TITLE), h('p', 'Quien ganó cada copa lleva un equipo. ¡Juega toda la clase!'), h('p.tor-equipos__regla', 'Dos luces por pregunta: una si acierta quien lleva el equipo y otra si acierta al menos la mitad del equipo.'))), list);
  let key = null;
  /** Si alguien se va, o quien ganó la copa vuelve, llega otra lista: se pone al día sin que vuelva a entrar todo. */
  function update() {
    const now = env.tour.galaxy.teams, next = JSON.stringify([now, env.people.map(({ id, here }) => [id, here])]);
    if (next === key) return;
    const first = key === null; key = next;
    const cards = now.map(({ cup, lead, instead, who }) => {
      const person = env.person(lead);
      return h('article', { style: coloresDe(cup) }, h('div.tor-equipos__lleva', { class: { 'is-lejos': person?.here === false } }, Cara(person), h('i', emblemaEl(cup, { size: null }))),
        h('h2', { dataset: { fit: '' } }, 'Equipo de ', nombreEl(person?.name)), instead ? h('p', { dataset: { fit: '' } }, `en lugar de ${env.person(instead)?.name ?? ''}`) : null,
        h('ul', who.map((id) => Persona(env.person(id), 'li'))));
    });
    list.replaceChildren(...cards);
    if (first) entran(cards, 900); else ajustaNombres(el);
  }
  update();
  const lee = () => [`${TITLE}.`, 'Dos luces por pregunta: una, si acierta quien lleva el equipo.', 'Otra, si acierta al menos la mitad del equipo.'];
  const stop = alMedir(el, () => ajustaNombres(el));
  env.ctx.sfx.play('whoosh'); env.read(lee());
  return { el, update, lee, destroy: stop };
}

/** Las preguntas: como en la Gran Final, con una tira por equipo y sus dos filas de luces. */
export function CopaGalaxia(env) {
  const total = env.tour.config.questions ?? 5, title = h('h1', { tabindex: '-1' }, TITLE), sub = h('p', `${Mayus(cuenta(total, 'pregunta', 'preguntas'))}.`), strips = h('div.tor-gran__tiras.tor-tiras-gx');
  const { ring, ask, count, show, lee } = Preguntas(env, total);
  const el = h('section.tor-piz.tor-gran.tor-galaxia', cab(h('div', title, sub), ring), ask, count, strips);
  let key = null, before = null, told = null;
  const crewOf = (cup) => env.tour.galaxy?.teams.find((team) => team.cup === cup)?.who ?? [];

  function paintStrips({ players, phase, round, duel }) {
    const next = JSON.stringify([duel.teams, duel.away, duel.waiting, phase, round?.index, players.map(({ id, name }) => [id, name]), env.tour.galaxy]);
    if (next === key) return;
    key = next;
    const now = phase === 'question' && !duel.tie ? round?.index : null, lit = JSON.stringify(duel.teams.map(({ marks }) => marks.lead.length)), grew = before !== null && before !== lit;
    before = lit;
    strips.dataset.n = duel.teams.length;
    strips.replaceChildren(...duel.teams.map(({ cup, lead, marks }) => {
      const person = players.find(({ id }) => id === lead), crew = crewOf(cup).slice(0, 3).map(env.person);
      const row = (list) => { const node = luces({ marks: list, total, now }); if (grew && list.at(-1) === 1) requestAnimationFrame(() => fx.bump(node)); return node; };
      return h('article', { style: coloresDe(cup), role: 'img', aria: { label: `Equipo de ${person?.name}: ${luz(teamTotal(marks, total))}.` } },
        h('h2', h('span', { dataset: { fit: '' } }, 'Equipo de ', nombreEl(person?.name))),
        h('div.tor-gx__fila', { class: { 'is-lejos': duel.away.includes(lead) } }, Cara(person), row(marks.lead), duel.waiting.includes(lead) ? h('b', { dataset: { fit: '' } }, 'con el equipo') : h('b', { dataset: { fit: '' } }, nombreEl(person?.name))),
        h('div.tor-gx__fila', h('span.tor-gx__caras', crew.map((one) => Cara(one))), row(marks.crew), h('b', 'equipo')));
    }));
  }
  function watch({ room }) {
    const { round, duel } = room, names = duel.tie ? listText(duel.tie.who.map((id) => room.players.find((player) => player.id === id)?.name).filter(Boolean)) : null;
    title.textContent = names ? `¡Desempate entre ${names}!` : TITLE;
    sub.textContent = names ? 'Gana quien acierte antes.' : round?.question ? numero(round, total) : `${Mayus(cuenta(total, 'pregunta', 'preguntas'))}.`;
    el.classList.toggle('is-empate', Boolean(names));
    paintStrips(room); show(room, el);
    if (duel.tie && room.phase === 'question' && told !== duel.tie.n) { told = duel.tie.n; env.read([title.textContent, sub.textContent]); }
    requestAnimationFrame(() => { if (el.isConnected) ajustaNombres(el); });
  }
  const stop = alMedir(el, () => ajustaNombres(el));
  if (env.watched) watch(env.watched);
  return { el, update() { if (env.watched && env.tour.galaxy) paintStrips(env.watched.room); }, watch, destroy: stop, lee: () => { const words = lee(); return !words ? [title.textContent] : el.classList.contains('is-empate') && !el.classList.contains('is-corregida') ? [title.textContent, sub.textContent, ...words] : words; } };
}
