// TriviGalaxia · Modo torneo · LO QUE SALE ANTES DE JUGAR: cómo va, el sorteo, el «VS», Dos rumbos, tu copa, el pronóstico y la entrada de la final
// (docs/TORNEO.md §12.2). Todas: Pantalla(env) → { el, update(), destroy() }.
import { h, mount, animate, listText, reducedMotion } from '/js/core/dom.js';
import { glyph } from '/js/ui/index.js';
import { icon } from '/js/art/index.js';
import { rondaEl } from '/js/art/torneo/rondas.js';
import { cieloEl } from '/js/art/torneo/cielo.js';
import { line } from '/js/art/guias/frases/index.js';
import { copaEl, chapaCopa, colorDeCopa, Cara, Guia, emblemaEl, encogeNombre, luces, nombreEl, rayos, RONDAS, tituloDe } from '/js/ui/torneo/piezas.js';
import { sorteo, regla } from '/js/ui/torneo/escenas.js';
import { CUP_NAMES, CUPS, HELLOS } from '/shared/torneo/online.js';
import { GALAXY } from '/shared/torneo/galaxia.js';
import { teamTotal } from '/shared/torneo/reglas.js';
import { Cuenta, Mayus, Planeta, corto, letra, luz, miDuelo, persona, plural, repinta, yo } from './comun.js';

const fit = (el) => { encogeNombre(el); document.fonts?.ready.then(() => { if (el.isConnected) encogeNombre(el); }); };
export const STEP_NAMES = { cuartos: 'Cuartos', semis: 'Semifinal', final: 'Final' };
const paysCoins = (env) => env.to.tour.config.packs.some(({ id }) => id === 'dinero');

/* ───────────── Cómo va ───────────── */
export function IntroScreen(env) {
  const { to } = env, { tour } = to, cuenta = Cuenta(), after = h('p');
  const step = (art, title, text) => h('li', h('span.tor-como__a', art), h('div', h('h2', title), text instanceof Node ? text : h('p', text)));
  const el = h('section.tor-pant.tor-como', h('h1', { tabindex: -1 }, 'Cómo va'), h('ol',
    step(luces({ marks: [1, 1, 0, 1, 1].slice(-tour.config.questions), total: tour.config.questions }), 'Duelos', `${Mayus(letra(tour.config.questions))} preguntas. Cada acierto, una luz. La última vale doble.`),
    step(h('span.tor-como__c', CUPS.ids.slice(0, tour.plan.cups).map((id) => copaEl(id, { size: null }))), 'Copas', after),
    step(h('span.tor-como__s', cieloEl({ shape: 'velero', stage: 1, mini: true })), 'Gran Final', `${tour.plan.cups === 1 ? 'La copa' : 'Las copas'} y un cielo que encendéis entre todos.`)), cuenta.el, h('p.tor-nota', { hidden: true }, 'Empieza cuando diga tu profe.'));
  const update = () => { after.textContent = `Después de ${plural(to.tour.plan.duels, 'duelo', 'duelos')}, cada cual va a una copa. Todo el mundo empieza de cero.`; cuenta.set(to.tour.phaseEndsAt); el.lastChild.hidden = to.tour.phaseEndsAt !== null || to.tour.kind !== 'class'; };
  update();
  return { el, update, destroy: cuenta.destroy };
}

/* ───────────── El sorteo de la ronda sorpresa ───────────── */
export function DrawScreen(env) {
  const { to } = env, { step } = to.tour, pay = paysCoins(env), scene = step.draw?.cards.length > 1 ? sorteo({ size: 'movil', cards: step.draw.cards, pick: step.draw.pick, pay }) : regla({ size: 'movil', special: step.special, pay });
  return { el: scene.el, update() {}, destroy: scene.stop };
}

/* ───────────── «VS» ───────────── */
/** Sirve para la presentación (6 s) y para el 3-2-1 del duelo, que sale dentro del estallido. */
export function VersusScreen(env) {
  const { ctx, to, rc } = env, { tour, you } = to, mine = miDuelo(env), { duel, mates, trio, final } = mine, { step } = tour, light = step.kind === 'cup' && !duel.cup;
  const burst = h('span', { aria: { hidden: 'true' } }, 'VS'), v = h('div.tor-vs__v', burst);
  function side(p, i) {
    const me = i === 0, says = p.hello == null ? (me ? line('duel', ['¡Duelo de los buenos!', '¡Vais a brillar!', '¿Preparo las luces?']) : null) : HELLOS[p.hello];
    return h('div', { class: ['tor-vs__lado', `tor-vs__lado--${'abc'[i]}`] }, h('div.tor-vs__fondo', { aria: { hidden: 'true' } }),
      h('div.tor-vs__quien', h('div.tor-vs__caras', Guia(p, me ? 'cheer' : 'happy'), Cara(p, { animated: true }), says ? h('span.tor-vs__sal', says) : null),
        h('div.tor-vs__txt', me ? h('span.tor-vs__tu', 'Tú') : null, h('b', { dataset: { fit: '' } }, nombreEl(p.name)), h('span', tituloDe(p)))));
  }
  const rule = (art, title, text, more = null) => h('div.tor-regla', art, h('div', h('b', title), h('span', text), more && h('span.tor-regla__mas', more)));
  const special = step.special && !light ? RONDAS[step.special] : null, passes = duel.passes, two = trio && passes === 2 && step.special !== 'puente';      // en el Puente no gana nadie: se cruza o no
  const rules = [
    special ? rule(rondaEl(step.special), special.name, special.rule({ goal: rc.room?.duel?.bridge?.goal ?? null, pay: paysCoins(env) }), two ? 'Ganan dos.' : null) : null,
    trio && !special ? rule(icon('amigos', { size: null }), passes === 2 ? 'Ganan dos' : 'Aquí solo pasa uno', passes === 2 ? 'Los dos que más luces enciendan.' : 'Quien más luces encienda.') : null,
    light ? rule(icon('estrella', { size: null }), 'Duelo de luces', 'Cada acierto enciende dos en el cielo.') : null,
    tour.ownLevel && !special && !trio ? rule(icon('cerebro', { size: null }), 'Cada cual juega a su nivel', 'Mismo planeta y mismas luces.') : null,
    you.duel?.met && !special && !trio && !light && !tour.ownLevel ? rule(icon('repetir', { size: null }), '¡Ya os conocéis!', 'Otro duelo, desde cero.') : null,
  ].filter(Boolean).slice(0, 1);
  const chip = duel.cup ? chapaCopa(duel.cup, `${STEP_NAMES[step.name] ?? 'Ronda'} · ${CUP_NAMES[duel.cup]}`) : h('span.tor-vs__ronda', light ? 'Duelo de luces' : [h('b', `Ronda ${step.n}`), step.of > 1 ? ` de ${step.of}` : null]);
  const people = [yo(env), ...mates.map((id) => persona(env, id))], names = listText(people.slice(1).map((p) => p.name));
  const title = h('h1.sr-only', { tabindex: -1 }, `Tu duelo con ${names}`);
  const el = h('section', { class: ['tor-vs', { 'tor-vs--tres': trio }] }, title, people.map(side), v, h('div.tor-vs__arriba', chip, trio ? h('span.tor-vs__trio', '¡Duelo de tres!') : null), rules.length ? h('div.tor-vs__abajo', rules) : null);
  if (!reducedMotion()) {
    el.querySelectorAll('.tor-vs__quien').forEach((node, i) => animate(node, [{ opacity: 0, transform: `translate(${i ? 40 : -40}px, 0)` }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'out' }));
    animate(burst, [{ opacity: 0, transform: 'scale(2.4) rotate(-20deg)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: 260, easing: 'spring' });
  }
  env.live(`Tu duelo es con ${names}.${two ? ' Ganan dos.' : trio && passes === 1 ? ' Aquí solo pasa uno.' : ''}${final ? ' Es la final.' : ''}`);
  let timer = 0, last = null;
  function tick() {
    const room = rc.room;
    if (room?.phase !== 'countdown' || room.paused || !room.phaseEndsAt) return;
    const n = Math.max(1, Math.ceil(rc.remaining(room.phaseEndsAt) / 1000));
    if (n === last) return;
    last = n; burst.textContent = String(n); el.classList.add('is-counting'); ctx.sfx.play('countdown', { n });
    if (!reducedMotion()) animate(burst, [{ transform: 'scale(1.35)' }, { transform: 'none' }], { duration: 260, easing: 'out' });
  }
  timer = setInterval(tick, 100); tick();
  return { el, onShow: () => fit(el), update: tick, destroy() { clearInterval(timer); } };
}

/* ───────────── Dos rumbos: elegir ───────────── */
export function PickScreen(env) {
  const { ctx, to } = env, cuenta = Cuenta({ before: '' }), { mates } = miDuelo(env), rivals = mates.map((id) => persona(env, id));
  let picked = to.you.picked;
  const paint = () => buttons.forEach((b) => { const on = b.dataset.pack === picked; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); });
  async function pick(id) {
    if (picked === id) return;
    const before = picked;
    picked = id; paint(); ctx.sfx.play('select');
    env.live(`Has elegido ${corto(to.you.pickFrom.find((pack) => pack.id === id))}.`);
    try { await to.act('pick', { pack: id }); } catch { if (picked === id && to.tour?.phase === 'pick') { picked = before; paint(); } }
  }
  const buttons = to.you.pickFrom.map((pack, i) => h('button', { type: 'button', dataset: { pack: pack.id }, aria: { keyshortcuts: String(i + 1) }, 'on:click': () => pick(pack.id) }, Planeta(env, pack), h('b', corto(pack)), h('i', { aria: { hidden: 'true' } }, glyph('check'))));
  const el = h('section.tor-pant.tor-rumbos', h('header.tor-rumbos__h', rondaEl('dos-rumbos'), h('div', h('h1', { tabindex: -1 }, '¡Dos rumbos!'), h('p', RONDAS['dos-rumbos'].rule())), cuenta.el), h('div.tor-rumbos__g', { role: 'group', aria: { label: 'Elige un planeta' } }, buttons),
    h('p.tor-rumbos__r', rivals.map((p) => h('span.tor-rumbos__uno', { dataset: { rival: p.id } }, Cara(p), h('span', nombreEl(p.name), h('i'))))));
  // si ya ha elegido, y nunca qué
  const paintRivals = () => rivals.forEach((p, i) => { const on = Boolean(to.you.rivalsPicked?.includes(p.id)), node = el.querySelectorAll('.tor-rumbos__uno')[i]; node.classList.toggle('is-ya', on); node.querySelector('i').textContent = on ? ' ya está' : ' eligiendo…'; });
  const update = () => { picked = to.you.picked ?? picked; paint(); paintRivals(); cuenta.set(to.tour.phaseEndsAt); };
  update();
  return { el, update, destroy: cuenta.destroy, keys: Object.fromEntries(buttons.map((b, i) => [String(i + 1), () => b.click()])) };
}

/* ───────────── Te toca copa ───────────── */
export function CupScreen(env) {
  const { to } = env, { tour, you } = to, id = you.cup ?? tour.cups?.[0]?.id, cuenta = Cuenta(), who = (tour.cups?.find((cup) => cup.id === id)?.who ?? []).filter((other) => other !== you.id).map((other) => persona(env, other));
  const el = h('section.tor-pant.tor-toca', { style: colorDeCopa(id) }, h('div.tor-toca__luz', { aria: { hidden: 'true' } }), h('p.tor-toca__p', 'Juegas la'), h('div.tor-toca__copa', rayos(colorDeCopa(id)['--cc']), copaEl(id, { size: null, animated: true })),
    h('h1', { tabindex: -1 }, CUP_NAMES[id]), h('p.tor-toca__l', 'Todo el mundo empieza de cero.'),
    who.length ? h('div.tor-toca__con', h('h2', who.length > 8 ? `Juegas con ${who.length} personas` : 'También la juegan'), h('ul', who.slice(0, 8).map((p) => h('li', Cara(p), h('span', { dataset: { fit: '' } }, nombreEl(p.name)))))) : null, cuenta.el);
  env.live(`Juegas la ${CUP_NAMES[id]}. Todo el mundo empieza de cero.`);
  const update = () => cuenta.set(to.tour.phaseEndsAt);
  update();
  return { el, onShow: () => fit(el), update, destroy: cuenta.destroy };
}

/* ───────────── «¿Con quién vas?» ───────────── */
const finalistsOf = (tour) => (tour.cups ?? []).map((cup) => ({ cup: cup.id, who: cup.rounds.at(-1)?.name === 'final' ? cup.rounds.at(-1).duels[0]?.who ?? [] : cup.rounds.at(-1)?.duels.map(({ won }) => won).filter(Boolean) ?? cup.who })).filter(({ who }) => who.length);
export function FansScreen(env) {
  const { ctx, to } = env, cuenta = Cuenta({ after: '. ¡Tú también contestas!' }), finals = finalistsOf(to.tour), mine = finals.find(({ who }) => who.includes(to.you.id));
  let fan = to.you.fan;
  const el = h('section.tor-pant'), buttons = [];
  if (mine) {
    // quien está en la final no elige: respira
    const id = mine.cup, others = mine.who.filter((one) => one !== to.you.id).map((one) => persona(env, one));
    el.className = 'tor-pant tor-toca tor-toca--final'; for (const [k, value] of Object.entries(colorDeCopa(id))) el.style.setProperty(k, value);
    mount(el, h('div.tor-toca__luz', { aria: { hidden: 'true' } }), h('div.tor-toca__copa', rayos(colorDeCopa(id)['--cc']), copaEl(id, { size: null, animated: true })), h('h1', { tabindex: -1 }, '¡Estás en la final!'), h('p.tor-toca__l', `${CUP_NAMES[id]}, con `, nombreEl(listText(others.map((p) => p.name))), '.'),
      h('div.tor-toca__cara', Cara(yo(env), { animated: true }), others.map((p) => Cara(p, { animated: true }))), h('p.tor-toca__p', 'Respira. Son preguntas como las demás.'), cuenta.el);
    cuenta.el.lastChild.textContent = '';
  } else {
    const paint = () => buttons.forEach((b) => { const on = fan?.cup === b.dataset.cup && fan?.who === b.dataset.who; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); });
    const choose = async (cup, who) => {
      const before = fan;
      fan = { cup, who, right: null }; paint(); ctx.sfx.play('select'); env.live(`Vas con ${persona(env, who).name}.`);
      try { await to.act('fan', { cup, who }); } catch { if (to.tour?.phase === 'fans') { fan = before; paint(); } }
    };
    el.classList.add('tor-pron');
    mount(el, h('h1', { tabindex: -1 }, '¿Con quién vas?'), h('p.tor-pron__n', 'Elige a una persona. Solo lo sabes tú.'), h('div.tor-pron__copas', finals.map(({ cup, who }) => h('article', { style: colorDeCopa(cup) }, h('h2', copaEl(cup, { size: null }), CUP_NAMES[cup]), h('div', { class: { 'is-three': who.length === 3 } }, who.map((id) => {
      const p = persona(env, id), b = h('button.tor-pron__op', { type: 'button', dataset: { cup, who: id }, 'on:click': () => choose(cup, id) }, Cara(p), h('b', { dataset: { fit: '' } }, nombreEl(p.name)), h('i', { aria: { hidden: 'true' } }, glyph('check')));
      buttons.push(b); return b;
    }))))), h('p.tor-pron__n', icon('estrella', { size: 24 }), h('span', 'Si aciertas, un sello para tu estampa.')), cuenta.el);
    paint();
  }
  const update = () => cuenta.set(to.tour.phaseEndsAt);
  update();
  return { el, onShow: () => fit(el), update, destroy: cuenta.destroy };
}

/* ───────────── La Gran Final va a empezar, desde la grada ───────────── */
export function FinalIntroScreen(env) {
  const { to } = env, { tour } = to, finals = finalistsOf(tour), cuenta = Cuenta({ before: 'Empieza en ' });
  const count = finals.length === 1 ? 'Una copa' : `${Mayus(letra(finals.length))} copas`;
  const el = h('section.tor-pant.tor-gran', h('p.tor-gran__k', `${count}, ${letra(tour.config.questions)} preguntas`), h('h1', { tabindex: -1 }, 'La Gran Final'),
    h('ul', finals.map(({ cup, who }) => h('li', { style: colorDeCopa(cup) }, copaEl(cup, { size: null }), h('div', h('b', CUP_NAMES[cup]), h('p', who.map((id) => h('span', Cara(persona(env, id)), h('span', { dataset: { fit: '' } }, nombreEl(persona(env, id).name))))))))),
    tour.config.crowd ? h('p.tor-gran__t', 'Tú también contestas. En silencio: ¡que no se oiga!') : h('p.tor-gran__t', tour.kind === 'class' ? 'Mira la pizarra: ahí se juega.' : 'Mira cómo se juega.'), cuenta.el);
  const update = () => cuenta.set(tour.phaseEndsAt && to.tour.phaseEndsAt);
  update();
  return { el, onShow: () => fit(el), update, destroy: cuenta.destroy };
}

/**
 * La Gran Final, o la Copa Galaxia, para quien no contesta: la pregunta y cómo van las copas o los equipos, sin nada que tocar. En un desempate de la
 * Copa Galaxia que no es suyo, quien tiene sitio lo ve con su propia sala: a esa persona no le llega `to_watch`.
 */
export function WatchScreen(env, { room = null } = {}) {
  const { to, rc } = env, galaxy = ['teams', 'galaxy'].includes(to.tour.phase), look = to.tour.kind === 'class' ? 'Mira la pizarra: ahí se juega.' : 'Un momento…';
  const title = h('h1', { tabindex: -1 }, galaxy ? `La ${GALAXY.name}` : 'La Gran Final'), body = h('div.tor-mira__q'), el = h('section.tor-pant.tor-mira', title, body);
  let own = false, told = null;
  const name = (id) => room.players.find((one) => one.id === id)?.name ?? '';
  function strips(duel, now) {
    if (!duel.teams) return h('ul.tor-mira__copas', duel.finals.map(({ cup, who }) => h('li', { style: colorDeCopa(cup) }, emblemaEl(cup, { size: null }), h('p', who.map((id) => { const p = room.players.find((one) => one.id === id); return h('span', Cara(p), h('b', nombreEl(p?.name)), luces({ marks: duel.marks[id] ?? [], total: duel.questions })); })))));
    // siempre en el orden en que llegan, nunca por luces
    return h('ul.tor-mira__copas.tor-mira__equipos', duel.teams.map(({ cup, lead, marks }) => h('li', { style: colorDeCopa(cup) }, h('div', { role: 'img', aria: { label: `Equipo de ${name(lead)}: ${luz(teamTotal(marks, duel.questions))}.` } }, Cara(room.players.find((one) => one.id === lead)), h('b', 'Equipo de ', nombreEl(name(lead))), h('p', luces({ marks: marks.lead, total: duel.questions, now }), luces({ marks: marks.crew, total: duel.questions, now }))))));
  }
  function onWatch(view) {
    room = view;
    const { round, duel, phase } = room, right = round?.correctAnswer, options = round?.question.t === 'truefalse' ? ['Verdadero', 'Falso'] : round?.question.options ?? [], good = right === undefined ? -1 : right === true ? 0 : right === false ? 1 : right;
    const tie = duel.teams && duel.tie ? listText(duel.tie.who.map(name)) : null, over = duel.teams && phase === 'finished', asked = tie && phase === 'scoreboard' ? null : round;      // al anunciar el desempate, la pregunta que hay es la anterior
    if (tie && told !== duel.tie.n) { told = duel.tie.n; env.live(`Empate. Una pregunta más para ${tie}. Gana quien acierte antes.`); }
    title.hidden = !!tie;
    repinta(body, JSON.stringify([asked?.index, right, duel.marks, duel.teams, tie, over]), () => [
      tie ? h('div.tor-mira__empate', h('h2', '¡Empate!'), h('p', 'Una pregunta más, solo para ', nombreEl(tie), '. Gana quien acierte antes.')) : null,
      strips(duel, phase === 'question' && !tie ? round?.index : null),
      asked ? h('div.tor-mira__p', h('h2', round.question.q), options.length ? h('ul', options.map((text, i) => h('li', { class: { 'is-good': i === good } }, i === good ? glyph('check') : null, text))) : null, right !== undefined && round.explanation ? h('p', round.explanation) : null) : over ? null : h('p.tor-nota', 'Ahora empieza.'),
      over ? ended() : null,
    ]);
    if (el.isConnected) encogeNombre(el);
  }
  const ended = () => h('p.tor-mira__fin', h('b', '¡Y ya está!'), ' Mira a la pizarra.');
  function update() {
    const view = rc.room;
    if (!galaxy) return;
    if (view?.mode === 'duel' && view.duel?.teams) { own = true; onWatch(view); } else if (own && !body.querySelector('.tor-mira__fin')) body.append(ended());
  }
  if (room) onWatch(room); else mount(body, h('p.tor-nota', look));
  update();
  return { el, onShow: () => fit(el), update, onWatch, destroy() {} };
}
