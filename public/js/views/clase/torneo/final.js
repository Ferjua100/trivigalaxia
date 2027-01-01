// TriviGalaxia — LA PIZARRA DEL TORNEO: la presentación de las finales y la Gran Final (docs/TORNEO.md §4.6 y §12.3).
// Aquí no hay ningún número de luces de una persona, ni se dice quién gana: eso sale en la ceremonia.
import { h, fx, animate, listText } from '/js/core/dom.js';
import { QuestionCard, TimerRing, glyph } from '/js/ui/index.js';
import { Picture } from '/js/ui/picture.js';
import { showCredits } from '/js/ui/credit.js';
import { icon } from '/js/art/index.js';
import { emblemaEl } from '/js/art/torneo/copas.js';
import { Cara, Guia, copaEl, cuerda, luces, nombreEl, rayos } from '/js/ui/torneo/piezas.js';
import { TIMINGS } from '/shared/torneo/online.js';
import { Mayus, Persona, ajustaNombres, alMedir, coloresDe, cuenta, entran, luces as luz, nombreDeCopa } from './comun.js';
import { finalesDe } from './copas.js';

/* ------------------------------------------------------------------ */
/* la presentación: una copa cada tres segundos                         */
/* ------------------------------------------------------------------ */
const HOW = { comeback: 'Llega de remontada', tie: 'Llega tras un desempate', 'all-lights': 'Llega con todas las luces', steady: 'Llega paso a paso' };
export function Presenta(env) {
  const finals = finalesDe(env.tour), el = h('section.tor-piz.tor-presenta');
  let shown = -1;
  function show(i) {
    if (i === shown) return;
    shown = i;
    const { cup, who, how } = finals[i], name = nombreDeCopa(cup), cards = who.map((id) => { const person = env.person(id); return h('div.tor-presenta__quien', h('div.tor-presenta__cara', Cara(person, { animated: true }), Guia(person, 'cheer')), h('b', { dataset: { fit: '' } }, nombreEl(person?.name)), how?.[id] ? h('p', HOW[how[id]]) : null); });
    for (const [key, value] of Object.entries(coloresDe(cup))) el.style.setProperty(key, value);
    el.replaceChildren(h('header', h('p', finals.length === 1 ? 'La Gran Final' : `La Gran Final · ${i + 1} de ${finals.length}`), h('h1', { tabindex: '-1' }, name)),
      h('div.tor-presenta__medio', { dataset: { n: who.length } }, cards[0], h('div.tor-presenta__copa', rayos(coloresDe(cup)['--cc']), copaEl(cup, { size: null, animated: true })), cards.slice(1)));
    entran(cards, 160); requestAnimationFrame(() => { if (el.isConnected) ajustaNombres(el); });
    env.ctx.sfx.play('whoosh');
  }
  show(0);
  env.tick((ms) => { if (ms !== null) show(Math.min(finals.length - 1, Math.max(0, Math.floor((env.total() - ms) / TIMINGS.vsPerCupMs)))); });
  const stop = alMedir(el, () => ajustaNombres(el)), { cups, config } = env.tour, q = config.questions ?? 5, n = cups?.length ?? finals.length;
  return { el, update() {}, lee: () => [`La Gran Final. ${Mayus(cuenta(n, 'copa', 'copas'))}, ${cuenta(q, 'pregunta', 'preguntas')}.`], destroy: stop };
}

/* ------------------------------------------------------------------ */
/* la Gran Final                                                        */
/* ------------------------------------------------------------------ */
const ASKING = ['question', 'reveal'];
/** «Pregunta 2 de 5»; de la última, que vale doble. */
export const numero = ({ index }, total) => (index === total - 1 ? 'Última pregunta. Vale doble.' : `Pregunta ${index + 1} de ${total}`);
/**
 * Lo que es igual en la Gran Final y en la Copa Galaxia (galaxia.js): la pregunta con sus opciones, la corrección, el reloj y el 3-2-1. Quien la usa pone en
 * su sitio `ring`, `ask` y `count`, y con cada mensaje llama a `show(room, el)`; `el`, su pantalla, lleva las clases. `total`: cuántas preguntas son.
 */
export function Preguntas(env, total) {
  const ring = TimerRing({ size: '6.8rem', warnAt: 5, sound: true, label: 'Tiempo de la pregunta' }), card = QuestionCard({ guide: 'lumi', projector: true, zoom: false }), options = h('ul.tor-gran__ops');
  const ask = h('div.tor-gran__medio', card, options), count = h('div.tor-gran__cuenta', { aria: { live: 'off' } });
  let room = null, asked = null, revealed = null, lastCount = null;
  function paintOptions({ question, correctAnswer }, reveal) {
    const texts = question.t === 'truefalse' ? ['Verdadero', 'Falso'] : question.options ?? [], right = question.t === 'truefalse' && typeof correctAnswer === 'boolean' ? (correctAnswer ? 0 : 1) : correctAnswer;
    options.dataset.n = texts.length; options.classList.toggle('con-dibujos', Boolean(question.optionImages));
    if (!reveal) { options.replaceChildren(...texts.map((text, i) => h('li', question.optionImages?.[i] ? Picture(question.optionImages[i]) : null, h('span', text)))); entran([...options.children], 70); return; }
    showCredits(options);
    [...options.children].forEach((li, i) => { li.classList.toggle('is-buena', i === right); li.classList.toggle('is-otra', i !== right); if (i === right) li.append(h('i', { role: 'img', aria: { label: 'La respuesta' } }, glyph('check'))); });
  }
  function show(now, el) {
    room = now;
    const { phase, round, duel } = room, reveal = phase === 'reveal' || (phase !== 'question' && revealed !== null);
    el.dataset.phase = phase;
    el.classList.toggle('is-doble', !duel.tie && round?.index === total - 1);
    if (round?.question && ASKING.includes(phase)) {
      const { question } = round;
      if (asked !== question.id) {
        asked = question.id; revealed = null; el.classList.remove('is-corregida');
        const pack = env.tour.config.packs.find((one) => one.id === question.packId);
        card.setQuestion({ text: question.q, category: pack?.name, image: question.image ?? null });
        paintOptions(round, false);
        if (phase === 'question') env.ctx.sfx.play('reveal');
      }
      if (reveal && revealed !== question.id) {
        revealed = question.id; el.classList.add('is-corregida');
        if (options.children.length) paintOptions(round, true);
        card.showExplanation(round.explanation, { title: '¿Sabías que…?', say: round.say });
        env.ctx.sfx.play('chime');
      }
    }
    count.hidden = ASKING.includes(phase) || asked !== null; ask.hidden = asked === null;
    clock();
  }
  function clock() {
    if (!room) return;
    if (room.paused) { if (room.phase === 'question') { ring.style.visibility = ''; ring.set(room.pauseRemainingMs ?? 0, room.phaseDurationMs); } return; }
    const left = room.phaseEndsAt === null ? 0 : env.leftOf(room.phaseEndsAt), seconds = Math.ceil(left / 1000);
    ring.style.visibility = room.phase === 'question' ? '' : 'hidden';
    if (room.phase === 'question') ring.set(left, room.phaseDurationMs);
    else if (room.phase === 'countdown' && seconds > 0 && seconds !== lastCount) { lastCount = seconds; count.replaceChildren(h('b.t-num', String(seconds)), h('p', 'En silencio: ¡que no se oiga!')); animate(count.firstChild, [{ transform: 'scale(.4)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'back' }); env.ctx.sfx.play('countdown', { n: seconds }); }
  }
  ring.style.visibility = 'hidden'; ask.hidden = true;
  env.tick(clock);
  /** Lo que se lee con «Leer otra vez»: la pregunta y las opciones y, ya corregida, la explicación. Sin pregunta, null. */
  const lee = () => { const round = room?.round; if (!round?.question) return null; return revealed ? [round.explanation].filter(Boolean) : [round.question.q, ...(round.question.t === 'truefalse' ? ['¿Verdadero o falso?'] : round.question.optionImages ? ['Mira las imágenes.'] : round.question.options ?? [])]; };
  return { ring, ask, count, show, lee };
}
export function GranFinal(env) {
  const { cups, config } = env.tour, sola = env.tour.duels.length === 1 && env.tour.duels[0].who.length === 2, total = config.questions ?? 5;
  const title = h('h1', { tabindex: '-1' }, sola ? `Final de la ${nombreDeCopa(env.tour.duels[0].cup)}` : 'La Gran Final'), sub = h('p'), crowdText = h('b'), bar = h('i'), crowd = h('div.tor-gran__grada', icon('amigos', { size: null }), h('div', crowdText, h('span.tor-gran__barra', { aria: { hidden: 'true' } }, bar))), { ring, ask, count, show, lee } = Preguntas(env, total);
  const strips = h('div.tor-gran__tiras', { dataset: { n: env.tour.duels.length } }), sides = [h('div.tor-gran__lado'), h('div.tor-gran__lado')];
  const el = h('section.tor-piz.tor-gran', { class: { 'is-sola': sola }, style: sola ? coloresDe(env.tour.duels[0].cup) : {} }, h('header.tor-cab', h('div', title, sub), crowd, ring), sola ? [sides[0], ask, sides[1]] : ask, count, strips);
  let built = false, room = null;

  const seats = new Map();                                     // asiento de la sala (p1) → sus luces en pantalla
  let ropes = [];
  function build() {
    built = true;
    const byId = new Map(room.players.map((player) => [player.id, player]));
    const seat = (id) => { const lights = h('span.tor-gran__luces'); seats.set(id, lights); return lights; };
    const finals = room.duel.finals ?? [{ cup: env.tour.duels[0].cup, who: room.players.map((player) => player.id) }];
    const rope = (who) => { const node = cuerda(0, 0, { label: 'La cuerda de luz' }); ropes.push({ who, node }); return node; };
    if (sola) {
      const { who, cup } = finals[0];
      who.forEach((id, i) => { const person = byId.get(id); sides[i].append(h('div.tor-gran__cara', Cara(person), Guia(person, 'cheer')), h('b', { dataset: { fit: '' } }, nombreEl(person.name)), seat(id)); });
      strips.replaceChildren(h('article.tor-gran__cuerda', h('span', emblemaEl(cup, { size: null })), rope(who)));
    } else strips.replaceChildren(...finals.map(({ cup, who }) => h('article', { style: coloresDe(cup) }, h('h2', emblemaEl(cup, { size: null }), nombreDeCopa(cup)), h('div.tor-gran__duelo', { dataset: { n: who.length } }, who.map((id, i) => [i === 1 && who.length === 2 ? h('div.tor-gran__entre', rope(who)) : null, Persona(byId.get(id))])), h('div.tor-gran__marcas', { dataset: { n: who.length } }, who.map(seat)))));
  }
  function watch(msg) {
    room = msg.room;
    const { phase, round, duel } = room, { tie } = duel;
    if (!built) build();
    const names = tie ? listText(tie.who.map((id) => room.players.find((player) => player.id === id)?.name).filter(Boolean)) : '';
    sub.textContent = tie ? `¡Desempate${names ? ` entre ${names}` : ''}!` : round?.question ? numero(round, total) : `${Mayus(cuenta(cups?.length ?? 1, 'copa', 'copas'))}, ${cuenta(total, 'pregunta', 'preguntas')}.`;
    show(room, el);
    for (const [id, node] of seats) {
      const marks = duel.marks[id] ?? [], key = JSON.stringify([marks, round?.index]);
      if (node.key === key) continue;
      const grew = node.key !== undefined && marks.at(-1) === 1; node.key = key;
      const row = luces({ marks, total, now: phase === 'question' && !tie ? round?.index : null });
      row.setAttribute('aria-label', 'Sus luces'); node.replaceChildren(row);
      if (grew) fx.bump(row);
    }
    for (const { who, node } of ropes) node.set(duel.lights[who[0]] ?? 0, duel.lights[who[1]] ?? 0);
    crowd.hidden = !duel.crowd;
    if (duel.crowd) { crowdText.textContent = duel.crowd.lights === null ? 'La grada enciende luces' : `La grada enciende ${luz(duel.crowd.lights)}`; bar.style.width = `${Math.round(100 * duel.crowd.bar)}%`; }
    requestAnimationFrame(() => { if (el.isConnected) ajustaNombres(el); });
  }
  crowd.hidden = true;
  count.replaceChildren(h('p', 'Respirad. Son preguntas como las demás.'));
  sub.textContent = `${Mayus(cuenta(cups?.length ?? env.tour.duels.length, 'copa', 'copas'))}, ${cuenta(total, 'pregunta', 'preguntas')}.`;
  const stop = alMedir(el, () => ajustaNombres(el));
  if (env.watched) watch(env.watched);
  return { el, update() {}, watch, destroy: stop, lee: () => lee() ?? [title.textContent] };
}
