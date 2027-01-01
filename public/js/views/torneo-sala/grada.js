// TriviGalaxia · Modo torneo · ENTRE DUELOS: el resultado, la grada (camino, «La que se te resistió», Cazaluces y ánimos), llegar tarde y «¿Qué será?»
// (docs/TORNEO.md §4.7, §12.2 y §13.5). Nunca dice quién es el próximo rival, ni cuántas luces lleva otro duelo.
//   ResultScreen(env, { done, marks, learned, rumbos }) · StandScreen(env) · GuessScreen(env)      → { el, update(), destroy?() }
import { h, mount, animate, listText, reducedMotion } from '/js/core/dom.js';
import { Button, FormatBoard, Picture, glyph } from '/js/ui/index.js';
import { showCredits } from '/js/ui/credit.js';
import { icon } from '/js/art/index.js';
import { cieloEl } from '/js/art/torneo/cielo.js';
import { puenteEl } from '/js/art/torneo/rondas.js';
import { line } from '/js/art/guias/frases/index.js';
import { Camino, Cara, Guia, caraSvg, encogeNombre, luces, nombreEl, rayos } from '/js/ui/torneo/piezas.js';
import { CHEERS, HUNT } from '/shared/torneo/online.js';
import { FIGURES } from '/shared/torneo/figuras.js';
import { Barra, Cuenta, corto, luz, miDuelo, persona, plural, repinta, yo } from './comun.js';
import { ownOrder } from './duelo.js';

const LOST = ['¡Qué bien has jugado!', 'Ha sido un duelo precioso.', '¡Choca esa antena!'], RALLY = ['Sigo contigo. Vamos paso a paso.', 'Cada duelo es una hoja en blanco.', 'Me encanta que sigas.'], CROWD = ['¡Qué nervios! ¡Y no juego yo!', 'Aplaudo con las dos antenas.', '¡Vamos, vamos!'];
const lead = ({ kind, sky }) => (kind !== 'class' ? 'Lleváis' : sky.lights === 1 ? 'Ya hay' : 'Ya sois');
const short = (text, max = 110) => { const all = String(text ?? ''), first = all.match(/^[^]*?[.!?](?=\s)/)?.[0] ?? all; return first.length <= max ? first : `${first.slice(0, max - 1).replace(/\s+\S*$/, '')}…`; };

/* ------------------------------------------------------------------ */
/* cómo ha ido: el mismo texto para la pantalla de 5 s y para la grada  */
/* ------------------------------------------------------------------ */
/** @returns {{ title, text, tone: 'win'|'lost'|'bridge'|'crossed' }} */
export function outcome(env, done, { learned = null } = {}) {
  const { lights, theirs, won, tie, comeback, bridge, rivals } = done, all = env.to.you.done, at = all.findIndex(({ id }) => id === done.id), before = all.slice(0, at < 0 ? undefined : at), names = rivals.map((id) => persona(env, id).name);
  if (bridge) {
    const left = bridge.goal - bridge.planks, tail = `${luz(bridge.planks)} entre ${listText([...names, 'tú'])}.`;
    if (!bridge.planks) return { tone: 'bridge', title: '¡Qué puente más difícil!', text: 'Otro día lo cruzáis.' };
    return { tone: left <= 0 ? 'crossed' : 'bridge', title: left <= 0 ? '¡Habéis cruzado!' : left === 1 ? '¡Casi!' : '¡Buen equipo!', text: left <= 0 ? tail : left === 1 ? 'Os ha faltado una tabla.' : 'Buen trozo de puente.' };
  }
  const best = Math.max(...theirs, 0);
  if (won) {
    const cold = before.length >= 2 && before.slice(-2).every((one) => one.won === false);
    if (tie) return { tone: 'win', title: '¡Por los pelos!', text: 'Duelo ganado en el desempate.' };
    if (comeback) return { tone: 'win', title: '¡Remontada!', text: 'Ibas por detrás y lo has ganado en la última.' };
    if (cold) return { tone: 'win', title: '¡No te has rendido!', text: 'Duelo ganado.' };
    const mate = rivals.length === 2 && theirs[0] !== theirs[1] && !env.to.you.cup ? names[theirs[0] > theirs[1] ? 0 : 1] : null;
    return { tone: 'win', title: '¡Duelo ganado!', text: mate ? `Ganáis ${mate} y tú.` : rivals.length === 1 && best > 0 ? `${luz(lights)} a ${best}.` : `Has encendido ${luz(lights)}.` };
  }
  if (!lights) return { tone: 'lost', title: '¡Buen duelo!', text: learned ? `Te llevas algo nuevo: ${short(learned)}` : 'Te llevas preguntas nuevas.' };
  if (won === false && !tie && rivals.length === 1 && best - lights === 1) return { tone: 'lost', title: '¡Por una luz!', text: 'Qué duelo más bueno.' };
  return { tone: 'lost', title: '¡Buen duelo!', text: `Has encendido ${luz(lights)}.` };
}
/** En las copas, lo que viene después: es lo que quiere saber quien acaba. */
function cupNote(env, done) {
  const { tour, you } = env.to, { step } = tour;
  if (step?.kind !== 'cup' || !you.cup) return null;
  const duel = tour.duels.find(({ id }) => id === done.id);
  if (!duel?.cup) return 'Cada acierto ha encendido dos en el cielo.';
  if (!done.won) return 'Ahora juegas por el cielo: cada acierto enciende dos luces.';
  return step.n >= step.of - 1 ? '¡Estás en la final!' : '¡A semifinales!';
}

export function ResultScreen(env, { done, marks = null, learned = null, rumbos = null }) {
  const { ctx, to } = env, me = yo(env), { title, text, tone } = outcome(env, done, { learned }), note = cupNote(env, done), questions = to.tour.config.questions;
  const party = tone === 'win' || tone === 'crossed', streakOut = tone === 'lost' && to.you.done.slice(-2).length === 2 && to.you.done.slice(-2).every(({ won }) => won === false);
  const says = !party ? (streakOut || (done.bridge && !done.bridge.planks) ? line('rally', RALLY) : line('lost', LOST)) : line('win', ['¡Cómo brillas!', '¡Lo has clavado!', '¡Qué duelo!']);
  const el = h('section.tor-pant.tor-fin-duelo',
    done.bridge ? h('div.tor-cruza', tone === 'crossed' ? rayos() : null, puenteEl({ ...done.bridge, faces: [me, ...done.rivals.map((id) => persona(env, id))].map((p) => caraSvg(p)) })) : h('div.tor-fin-duelo__top', rayos(tone === 'win' ? '#FFD34D' : '#6C4DF6'), Cara(me, { animated: true }), h('span.tor-fin-duelo__g', Guia(me, tone === 'win' ? 'celebrate' : 'happy'))),
    h('p.tor-fin-duelo__di', says), h('h1', { tabindex: -1 }, title), h('p.tor-fin-duelo__s', text),
    marks && !done.bridge && done.lights ? luces({ marks, total: questions }) : null,
    rumbos ? h('p.tor-nota', rumbos) : done.special === 'manos' && done.lights ? h('p.tor-nota', '¡Qué buenas manos!') : null,
    h('p.tor-fin-duelo__cielo', note ?? (done.lights ? `+${done.lights} para el cielo ${to.tour.kind === 'class' ? 'de la clase' : 'de todos'}` : 'El cielo sigue creciendo entre todos.')));
  env.live(`${title} ${text}`);
  if (party) {
    ctx.sfx.play('win');
    if (!reducedMotion()) ctx.fx?.confetti?.();
  }
  if (!reducedMotion()) [...el.children].forEach((node, i) => animate(node, [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 300, delay: 60 * i, easing: 'out' }));
  return { el, update() {}, destroy() {} };
}

/* ------------------------------------------------------------------ */
/* tu camino                                                            */
/* ------------------------------------------------------------------ */
const CUP_STEPS = ['Cuartos', 'Semis', 'Final'];
export function stepsOf({ tour, you }) {
  const { step } = tour, roundOf = (id) => (id === 'gf' ? Infinity : Number(/^r(\d+)/.exec(id)?.[1] ?? 0)), first = tour.cups?.[0]?.rounds[0]?.duels[0]?.id;
  const league = step?.kind === 'league' || !step ? step?.of ?? 3 : first && first !== 'gf' ? roundOf(first) - 1 : new Set(you.done.map(({ id }) => id)).size;
  const cups = step?.kind === 'cup' ? step.of : step?.kind === 'final' ? Math.max(1, tour.cups?.[0]?.rounds.length ?? step.of) : 0;
  const labels = [...Array.from({ length: league }, (_, i) => `Ronda ${i + 1}`), ...CUP_STEPS.slice(3 - Math.min(3, cups))];
  const played = you.done.map((one) => ({ ...one, at: one.id === 'gf' ? labels.length - 1 : roundOf(one.id) - 1 }));
  let now = step?.kind === 'cup' ? league + step.n - 1 : step?.kind === 'final' ? labels.length - 1 : (step?.n ?? 1) - 1;
  if (played.some(({ at }) => at === now) && now < labels.length - 1) now += 1;
  return labels.map((label, i) => { const one = played.find(({ at }) => at === i); return { label, state: one ? (one.won ? 'won' : 'played') : i === now ? 'now' : i < now ? 'played' : 'next' }; });
}

/* ------------------------------------------------------------------ */
/* «La que se te resistió» y Cazaluces                                  */
/* ------------------------------------------------------------------ */
/** Una pregunta corta sin reloj. Al contestarla enseña la buena y, si queda otra, «Otra». */
function ExtraCard(env, { onDone }) {
  const { ctx, to } = env, el = h('section.tor-extra', { hidden: true });
  let shown = null, busy = false, hunted = 0;
  const title = (kind) => (kind === 'retry' ? h('p.tor-extra__t', h('b', 'La que se te resistió.'), ' ¿Otra vez?') : h('p.tor-extra__t', h('b', 'Cazaluces.'), ' Sin reloj. Cada acierto, una luz.'));
  /** `now`: { id, kind, question, left } */
  function show(now) {
    shown = now; busy = false; el.hidden = false; el.dataset.kind = now.kind;
    const { question: q } = now, max = HUNT.perWait, dots = now.kind === 'hunt' ? h('span.tor-extra__n', { role: 'img', aria: { label: `Quedan ${now.left}` } }, Array.from({ length: Math.max(max, now.left) }, (_, i) => h('i', { class: { 'is-on': i < Math.max(max, now.left) - now.left } }))) : null;
    const order = q.options ? ownOrder(q.options.length, `${to.you?.id}|${q.id}`) : null, sound = h('p.tor-extra__say', { role: 'status' });
    const choices = q.t === 'truefalse' ? [[true, 'Verdadero'], [false, 'Falso']] : q.options ? order.map((i) => [i, q.options[i]]) : null;
    let board = null;
    const buttons = choices?.map(([value, text], i) => h('button', { type: 'button', dataset: { value: String(value) }, 'on:click': () => answer(value) }, q.optionImages?.[q.t === 'truefalse' ? -1 : order[i]] ? Picture(q.optionImages[order[i]], { decorative: true }) : null, h('span', text))) ?? null;
    if (!buttons) board = FormatBoard({ question: { ...q }, animateIn: false, onSelect: (value) => answer(value) });
    const more = h('div.tor-extra__more');
    mount(el, title(now.kind), dots, h('h3', { tabindex: -1 }, q.q), q.image ? Picture(q.image, { class: 'tor-extra__pic' }) : null, buttons ? h('div.tor-extra__o', { class: { 'is-long': q.options?.some((text) => String(text).length > 16) } }, buttons) : h('div.tor-extra__f', board, board.actions), sound, more);
    async function answer(value) {
      if (busy) return;
      busy = true; buttons?.forEach((b) => { b.disabled = true; b.classList.toggle('is-mine', b.dataset.value === String(value)); });
      let res;
      try { res = await to.act('extra', { id: now.id, answer: value }); } catch (e) {
        if (shown !== now) return;
        busy = false; buttons?.forEach((b) => { b.disabled = false; b.classList.remove('is-mine'); });
        if (e?.isNetwork) sound.textContent = 'No hay conexión. Prueba otra vez.'; else { shown = null; el.hidden = true; onDone(); }
        return;
      }
      if (shown !== now) return;
      const { correct, reveal, next } = res, good = reveal?.correctAnswer;
      showCredits(el);
      if (correct) { hunted += 1; ctx.sfx.play('correct'); }
      buttons?.forEach((b) => { b.classList.toggle('is-good', b.dataset.value === String(good)); if (b.dataset.value === String(good)) b.append(glyph('check')); });
      board?.reveal({ correct: good, chosen: value, ok: correct, texts: reveal?.texts, animate: false });
      const what = correct ? (now.kind === 'retry' ? '¡Ahora sí! Una luz más para el cielo.' : '¡Cazada!') : now.kind === 'retry' ? 'Ya la conoces un poco más.' : 'Casi.';
      mount(sound, h('b', what), correct && now.kind === 'hunt' ? null : ` ${reveal?.explanation ?? ''}`);
      el.classList.add('is-done');
      const go = Button({ label: next ? 'Otra' : '¡Vale!', size: 'sm', dataset: { act: 'extra-siguiente' }, onClick: () => { el.classList.remove('is-done'); shown = null; if (next) { show(next); el.querySelector('h3').focus({ preventScroll: true }); } else { el.hidden = true; onDone(); } } });
      mount(more, go); go.focus({ preventScroll: true });
      onDone();
    }
  }
  return {
    el,
    get open() { return !!shown; },
    get caught() { return hunted; },
    /** Lo que ofrece el servidor. Una respuesta a la vista no se borra: espera a «Otra». */
    set(extra) { if (!shown && extra) show(extra); },
  };
}

/* ------------------------------------------------------------------ */
/* ánimos                                                               */
/* ------------------------------------------------------------------ */
function CheerPanel(env) {
  const { ctx, to } = env, list = h('ul', { aria: { label: 'Elige un duelo y anima' } }), left = h('h2'), row = h('div.tor-animo', { role: 'group', aria: { label: 'Animar' } });
  const panel = h('section.tor-grada', left, list);
  let chosen = null, words = false, cool = 0;
  const others = () => { const mine = to.you.id; return to.tour.duels.filter(({ who }) => !who.includes(mine)).sort((a, b) => a.over - b.over); };
  function paintRow() {
    const items = CHEERS.map((text, i) => [text, i]).filter(([, i]) => (words ? i >= 4 : i < 4));
    mount(row, items.map(([text, i]) => h('button', { type: 'button', class: { 'is-word': words }, aria: { label: words ? text : `Enviar ${text}` }, dataset: { cheer: i }, 'on:click': (e) => send(i, e.currentTarget) }, words ? text : h('span.emoji', text))),
      h('button.tor-animo__f', { type: 'button', aria: { label: words ? 'Volver a los dibujos' : 'Ver las frases' }, dataset: { act: 'frases' }, 'on:click': () => { words = !words; row.classList.toggle('is-words', words); paintRow(); row.querySelector('.tor-animo__f').focus(); } }, words ? glyph('back') : 'Frases'));
    row.classList.toggle('is-off', !chosen);
  }
  function send(i, button) {
    const now = Date.now();
    if (!chosen || now - cool < 700) return;
    cool = now; ctx.sfx.play('emote');
    to.act('cheer', { duel: chosen, i }).catch(() => {});
    if (reducedMotion()) return;
    animate(button, [{ transform: 'none' }, { transform: 'scale(1.15)' }, { transform: 'none' }], { duration: 240 });
    const target = list.querySelector('.is-on'), fly = h('span.tor-vuela', { class: { emoji: i < 4 }, aria: { hidden: 'true' } }, CHEERS[i]);
    if (target) { target.append(fly); animate(fly, [{ opacity: 0, transform: 'translate(-50%, 1.6rem) scale(.6)' }, { opacity: 1, transform: 'translate(-50%, 0) scale(1.1)', offset: 0.3 }, { opacity: 0, transform: 'translate(-50%, -1.6rem)' }], { duration: 900 }).finished.then(() => fly.remove(), () => fly.remove()); }
  }
  return {
    el: panel, row,
    get any() { return to.tour.config.cheers && others().length > 0; },
    update(n) {
      const duels = others();
      panel.hidden = row.hidden = !this.any;
      const open = n ?? to.tour.duels.filter(({ over }) => !over).length;
      left.replaceChildren(open <= 2 ? 'Ya casi estamos.' : `Quedan ${open} duelos.`, h('small', ' Elige uno y anima.'));
      if (!duels.some(({ id }) => id === chosen)) chosen = duels[0]?.id ?? null;
      if (repinta(list, JSON.stringify(duels.map(({ id, who, over }) => [id, over, who.map((one) => persona(env, one).name)])), () => duels.map(({ id, who, over }) => h('li', h('button.tor-vivo', { type: 'button', dataset: { duel: id }, class: { 'is-over': over, 'is-three': who.length === 3 }, aria: { label: `Animar el duelo de ${listText(who.map((one) => persona(env, one).name))}${over ? ', que ya ha acabado' : ''}` }, 'on:click': () => { chosen = id; mark(); ctx.sfx.play('select'); } },
        who.map((one, i) => [i ? h('i', { aria: { hidden: 'true' } }, 'y') : null, h('span.tor-vivo__p', Cara(persona(env, one)), h('b', { dataset: { fit: '' } }, nombreEl(persona(env, one).name)))])))))) { encogeNombre(list); paintRow(); }
      mark();
    },
  };
  function mark() { for (const b of list.querySelectorAll('.tor-vivo')) { const on = b.dataset.duel === chosen; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); } row.classList.toggle('is-off', !chosen); }
}

/** Los carteles que ve también la pizarra (§13.5). */
const MOMENT = {
  last: ([a, b]) => `¡${a} y ${b}, todo a la última!`, tie: ([a, b]) => `¡Desempate entre ${a} y ${b}!`, comeback: ([a]) => `¡Menuda remontada, ${a}!`,
  'all-lights': ([a]) => `¡${a}, todas las luces!`, bridge: (who) => `¡${listText(who)} han cruzado el puente!`, 'round-light': ([a], n) => `¡${a} ha encendido la luz ${n}!`,
};

/* ------------------------------------------------------------------ */
/* la grada                                                             */
/* ------------------------------------------------------------------ */
export function StandScreen(env) {
  const { to } = env, me = yo(env), head = h('div.tor-entre__h'), way = h('section.tor-entre__camino'), says = h('div.tor-entre__dice', { aria: { hidden: 'true' } }, Guia(me, 'cheer'), h('p', line('crowd', CROWD))), poster = h('p.tor-cartel', { hidden: true, aria: { hidden: 'true' } });
  const cheer = CheerPanel(env), extra = ExtraCard(env, { onDone: () => { if (to.tour) update(); } }), tira = h('p.tor-tira', { hidden: true });
  const tabs = h('div.tor-entre__tabs', { role: 'group', aria: { label: 'Qué hacer mientras' } }, [['extra', 'Cazaluces'], ['grada', 'Animar']].map(([id, text]) => h('button', { type: 'button', dataset: { tab: id }, 'on:click': () => { el.dataset.tab = id; paintTabs(); } }, text)));
  const el = h('section.tor-pant.tor-entre', { dataset: { tab: 'extra' } }, tira, head, way, tabs, extra.el, says, cheer.el, h('footer.tor-entre__pie', cheer.row), poster);
  let pulse = null, timer = 0;
  const paintTabs = () => tabs.querySelectorAll('button').forEach((b) => { const on = b.dataset.tab === el.dataset.tab; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); });
  function update() {
    const { tour, you } = to, last = you.done.at(-1), late = !last, cups = tour.step?.kind !== 'league', sky = pulse?.sky ?? tour.sky.lights;
    repinta(head, JSON.stringify([last?.id, late, cups, sky, you.status]), () => (late
      ? [Barra({ title: '¡Llegas a tiempo!', sub: cups ? 'Las copas ya han empezado. Juegas por el cielo: cada acierto enciende dos luces.' : 'Entras en la próxima ronda.', onExit: env.exit }), h('div.tor-entre__yo', rayos(), Cara(me, { animated: true }), h('span.tor-entre__g', Guia(me, 'wave')))]
      : (({ title, text }) => [Barra({ title, sub: text, onExit: env.exit, end: h('span.tor-hecho__sello', { role: 'img', aria: { label: luz(last.lights) } }, last.lights ? [h('b', String(last.lights)), h('small', last.lights === 1 ? 'luz' : 'luces')] : icon('estrella', { size: null })) }), h('p.tor-entre__cielo', `${tour.kind === 'class' ? 'La clase' : 'El cielo'} ya tiene `, h('b', luz(sky)), '.')])(outcome(env, last))));
    const steps = stepsOf(to);
    way.hidden = late || steps.length < 1;
    if (!way.hidden) repinta(way, JSON.stringify([steps, you.cup, innerWidth > 760]), () => [h('h2', 'Tu camino'), Camino({ steps, cup: you.cup, me, width: innerWidth > 760 ? 500 : 360, height: innerWidth > 760 ? 230 : 128 })]);
    extra.set(you.extra); cheer.update(pulse?.left); says.hidden = extra.open || late;
    const both = extra.open && cheer.any;
    el.classList.toggle('has-extra', extra.open); el.classList.toggle('has-both', both); tabs.hidden = !both;
    tabs.firstChild.textContent = extra.el.dataset.kind === 'retry' ? 'La que se te resistió' : 'Cazaluces';
    // con amigos no hay pizarra: su resumen va arriba
    tira.hidden = tour.kind !== 'friends';
    if (!tira.hidden) { const open = pulse?.left ?? tour.duels.filter(({ over }) => !over).length; mount(tira, h('b', tour.step?.kind === 'league' ? `Ronda ${tour.step.n} de ${tour.step.of}` : 'Copas'), h('span', `${luz(sky)} en el cielo`), h('span', open ? plural(open, 'duelo en marcha', 'duelos en marcha') : 'Todos listos')); }
    paintTabs();
  }
  update();
  env.live(to.you.done.length ? 'La grada. Mientras acaban los demás, puedes animar.' : '¡Llegas a tiempo! Entras en la próxima ronda.');
  return {
    el, update, onShow: () => encogeNombre(el),
    onPulse(m) { pulse = m; update(); },
    onMoment(m) {
      const make = MOMENT[m.kind];
      if (!make) return;
      clearTimeout(timer); poster.hidden = false; poster.textContent = make(m.who.map((id) => persona(env, id).name), m.n);
      if (!reducedMotion()) animate(poster, [{ opacity: 0, transform: 'translate(-50%, -1rem)' }, { opacity: 1, transform: 'translate(-50%, 0)' }], { duration: 260, easing: 'out' });
      timer = setTimeout(() => { poster.hidden = true; }, 4500);
    },
    destroy() { clearTimeout(timer); },
  };
}

/* ------------------------------------------------------------------ */
/* ¿Qué será?                                                           */
/* ------------------------------------------------------------------ */
export function GuessScreen(env) {
  const { ctx, to } = env, cuenta = Cuenta({ before: 'Seguimos en ' }), count = h('p.tor-sera__l'), sky = h('div.tor-sera__c'), say = h('p.tor-sera__p');
  let picked = to.you.guess?.picked ?? null;
  const buttons = (to.you.guess?.options ?? []).map((id) => h('button', { type: 'button', dataset: { shape: id }, 'on:click': () => pick(id) }, cieloEl({ shape: id, stage: 1, mini: true }), h('span', FIGURES[id].name)));
  const paint = () => buttons.forEach((b) => { const on = b.dataset.shape === picked; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); });
  async function pick(id) {
    if (picked === id) return;
    const before = picked;
    picked = id; paint(); ctx.sfx.play('select');
    try { await to.act('guess', { shape: id }); } catch { if (picked === id && to.tour?.phase === 'recap') { picked = before; paint(); } }
  }
  const points = to.tour.sky.points, el = h('section.tor-pant.tor-sera', count, sky, h('h1', { tabindex: -1 }, buttons.length ? '¿Qué será?' : 'Vuestro cielo'), buttons.length ? h('div.tor-sera__o', { role: 'group', aria: { label: '¿Qué será?' } }, buttons) : null, say, cuenta.el);
  function update() {
    const last = to.you.done.at(-1), { sky: { lights } } = to.tour, here = last && miDuelo(env)?.duel.id === last.id ? last.lights : 0;
    mount(count, `${lead(to.tour)} `, h('b', luz(lights)), '.');
    repinta(sky, String(points.length), () => cieloEl({ points }));
    say.textContent = [here ? `Has encendido ${here} en esta ronda.` : '', buttons.length ? 'Puedes cambiar cuando quieras.' : ''].filter(Boolean).join(' ');
    picked = to.you.guess?.picked ?? picked; paint(); cuenta.set(to.tour.phaseEndsAt);
  }
  update();
  env.live(`${lead(to.tour)} ${luz(to.tour.sky.lights)}.`);
  return { el, update, destroy: cuenta.destroy };
}

/** «Animales: 2 de 2. Matemáticas: 1 de 2.» al acabar Dos rumbos: de `rounds`, [{ owner, pack, lit }]. */
export function rumbosText(env, rounds, mine) {
  const pack = (id) => corto(env.to.tour.config.packs.find((one) => one.id === id)), of = (own) => rounds.filter(({ owner }) => owner && (owner === mine) === own);
  const text = (list) => (list.length ? `${pack(list[0].pack)}: ${list.filter(({ lit }) => lit).length} de ${list.length}.` : '');
  const [own, theirs] = [of(true), of(false)], same = own.length && theirs.length && own[0].pack === theirs[0].pack;      // los dos eligieron el mismo: se cuenta junto
  return new Set(rounds.map(({ owner }) => owner).filter(Boolean)).size === 2 ? (same ? [text([...own, ...theirs])] : [text(own), text(theirs)]).filter(Boolean).join(' ') || null : null;
}
