// TriviGalaxia · Modo torneo · EL DUELO en la pantalla de quien juega (docs/TORNEO.md §12.1 y §12.2). La pregunta, las respuestas, el reloj y la voz son
// los de siempre, views/sala/juego.js: aquí va su `env.duel`, que cambia la cabecera por el marcador, el pie y lo que se dice al corregir.
//   DuelScreen(env) → { el, update(), onCheers(items), destroy() }      un duelo entero: del 3-2-1 al último «¡Listo!»
//
// Tú eres siempre el lado azul. Un fallo es una luz sin encender: ni cruz, ni rojo, ni sonido de error. Lo que contestó el rival no se enseña.
import { h, animate, listText, mount, reducedMotion } from '/js/core/dom.js';
import { rng } from '/js/art/core.js';
import { icon } from '/js/art/index.js';
import { Button, IconButton, showVerdict } from '/js/ui/index.js';
import { puenteEl } from '/js/art/torneo/rondas.js';
import { ReportButton } from '/js/ui/question-report.js';      // de su archivo y no de ui/index.js (docs/CLIENT.md §4.10 quater)
import { isNewFormat } from '/shared/formats.js';
import { CHEERS, CUP_NAMES } from '/shared/torneo/online.js';
import { Cara, Marcador, caraSvg, colorDeCopa, cuerda, emblemaEl, encogeNombre, luces, lucesDe, nombreEl } from '/js/ui/torneo/piezas.js';
import { GameScreen } from '/js/views/sala/juego.js';
import { clearMemo, loadMemo, saveMemo } from '/js/views/sala/comun.js';
import { teamTotal } from '/shared/torneo/reglas.js';
import { luz } from './comun.js';

const SUSPENSE_MS = 2000, LIGHT_MS = 420, QUICK = 0.2, TIE_POSTER_MS = 3000;
const wide = () => matchMedia('(min-width: 60rem)').matches, tiny = () => matchMedia('(max-width: 24rem)').matches;

/** `order[sitio]` = índice de siempre. */
export function ownOrder(n, seed) {
  const r = rng(seed), order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) { const k = r.i(0, i); [order[i], order[k]] = [order[k], order[i]]; }
  return order;
}

export function DuelScreen(env) {
  const { ctx, rc, to } = env, code = rc.room.code, memo = loadMemo(code);
  const hudEl = h('div.tor-hud'), pill = h('p.tor-duelo__dice'), ready = Button({ label: '¡Listo!', icon: 'jugar', size: 'lg', dataset: { act: 'listo' }, onClick: sayReady });
  const exit = IconButton({ icon: 'salir', label: 'Salir del torneo', size: 'sm', round: true, variant: 'secondary', dataset: { act: 'salir' }, onClick: () => env.exit() });
  const foot = h('div.tor-duelo__pie', exit, pill, ready);
  const root = h('div.tor-duelo-sitio');
  let ring = null, marcador = null, hudKey = '', noted = null, sent = -1, answeredAt = null, poster = null, posterFor = null, dead = false;
  let lights = null;                  // Eclipse, al final: las luces que ya se ven, { p1: 2, p2: 5 }; null, todas
  let galaxy = false;                 // la sala es la de la Copa Galaxia
  let hearing = -1;                   // la corrección que ya se ha contado en la zona viva
  const timers = new Set();
  const later = (fn, ms) => { const t = setTimeout(() => { timers.delete(t); if (!dead) fn(); }, ms); timers.add(t); };

  /* ---------- quién juega ---------- */
  const byId = (room, id) => room.players.find((p) => p.id === id);
  /** Mi lado y los de enfrente. En la Gran Final, solo los de mi copa; en la grada, null. */
  function sidesOf({ room, you }) {
    const { finals, teams } = room.duel;
    if (teams) return [you.id];                  // Copa Galaxia: aquí no hay rivales ni se nombra a los otros equipos (§24.7)
    if (!finals) return [you.id, ...room.players.filter((p) => p.id !== you.id).map((p) => p.id)];
    const mine = finals.find(({ who }) => who.includes(you.id));
    return mine ? [you.id, ...mine.who.filter((id) => id !== you.id)] : null;
  }
  const rivalsOf = (s) => (sidesOf(s) ?? [s.you.id]).slice(1).map((id) => byId(s.room, id)).filter(Boolean);
  /** Copa Galaxia: mi equipo, con sus luces, quien lo lleva y si soy yo. En lo demás, null. */
  function teamOf({ room: { duel, players }, you }) {
    const team = duel.teams?.find(({ cup }) => cup === duel.team);
    return team ? { ...team, mine: team.lead === you.id, person: players.find(({ id }) => id === team.lead) } : null;
  }
  const isLast = (room) => !room.duel.tie && room.round?.index === room.duel.questions - 1;

  /* ---------- cabecera ---------- */
  /** Las marcas que se enseñan: la de ahora, solo cuando se corrige; en Eclipse, las del rival solo al final y de una en una. */
  function marksOf({ room }, id, hold) {
    const all = room.duel.marks[id] ?? [], shown = hold ? all.slice(0, room.round.index) : all;
    return lights ? shown.slice(0, lights[id] ?? 0) : shown;
  }
  const covered = ({ room, you }, hold) => room.duel.special === 'eclipse' && (hold || !lights && room.players.some((p) => p.id !== you.id && !room.duel.marks[p.id]));

  function paintHud(s, hold) {
    const { room, you } = s, { duel, round } = room, sides = sidesOf(s), total = duel.questions, asking = room.phase === 'question' || hold;
    if (duel.teams) { paintTeam(s, hold, asking && round.index < total ? round.index : null); return; }
    const now = asking && round && round.index < total ? round.index : null;
    const view = { sides: sides?.map((id) => [id, marksOf(s, id, hold), asking && id !== you.id && round?.answeredIds?.includes(id), duel.away.includes(id)]), now, tie: duel.tie?.who ?? null, cov: covered(s, hold), bridge: duel.bridge && [hold ? sum(s, true) : duel.bridge.planks, duel.bridge.goal],
      crowd: sides ? null : duel.finals.map(({ who }) => who.map((id) => lucesDe(marksOf(s, id, hold), total))), bar: hold ? null : duel.crowd };
    const key = JSON.stringify(view);
    if (key === hudKey) return;
    hudKey = key;
    if (duel.bridge) { paintBridge(s, view); return; }
    if (!sides) { paintCrowd(s, view); return; }
    const cup = duel.finals?.find(({ who }) => who.includes(you.id))?.cup, playing = duel.tie?.who.includes(you.id);
    const board = { total, now, clock: ring, covered: view.cov, rope: !duel.tie, sides: view.sides.map(([id, marks, answered, away]) => ({ person: byId(room, id), marks, answered, away, you: id === you.id })) };
    if (!marcador) { marcador = Marcador(board); mount(hudEl); } else marcador.set(board);
    mount(hudEl, cup ? h('p.tor-finh', { style: colorDeCopa(cup) }, emblemaEl(cup, { size: null }), `Final de la ${CUP_NAMES[cup]}`) : null, marcador, duel.tie ? h('p.tor-emp', playing ? 'Quien acierte' : 'Contesta por el cielo') : null);
    encogeNombre(hudEl);
  }
  /** Las dos filas de luces de mi equipo. En el suspense de la última, tampoco enseñan esa todavía. */
  function paintTeam(s, hold, now) {
    const { duel, round } = s.room, total = duel.questions, team = teamOf(s);
    if (!team) return;
    const row = (marks) => (hold ? marks.slice(0, round.index) : marks), lead = row(team.marks.lead), crew = row(team.marks.crew), { name } = team.person, away = duel.away.includes(team.lead), key = JSON.stringify([team.cup, name, team.mine, lead, crew, now, away]);
    if (key === hudKey) return;
    hudKey = key;
    const line = (label, marks) => h('p', h('b', { dataset: { fit: '' } }, label), luces({ marks, total, now }));
    mount(hudEl, h('header.tor-hudg', { style: colorDeCopa(team.cup) },
      h('div.tor-hudg__t', { role: 'img', aria: { label: `Equipo de ${name}: ${luz(teamTotal({ lead, crew }, total))}.` } }, h('span.tor-hudg__cara', { class: { 'is-lejos': away } }, Cara(team.person), h('i', emblemaEl(team.cup, { size: null }))), h('h2', { dataset: { fit: '' } }, 'Equipo de ', nombreEl(name)), h('div.tor-hudg__l', line(team.mine ? 'Tú' : nombreEl(name), lead), line('Equipo', crew))),
      h('div.tor-hudg__r', ring)));
    if (hudEl.isConnected) encogeNombre(hudEl);
  }
  const sum = ({ room }, hold) => room.players.reduce((n, p) => n + lucesDe((room.duel.marks[p.id] ?? []).slice(0, hold ? room.round.index : undefined), room.duel.questions), 0);
  function paintBridge(s, { bridge: [planks, goal] }) {
    const { room } = s, faces = [s.you.id, ...rivalsOf(s).map((p) => p.id)].map((id) => caraSvg(byId(room, id)));
    mount(hudEl, h('header.tor-hudp', h('div.tor-hudp__t', h('b', planks >= goal ? '¡Habéis cruzado!' : !planks ? '¡A por la primera tabla!' : `Lleváis ${planks} ${planks === 1 ? 'tabla' : 'tablas'} de ${goal}`), h('span', 'Jugáis juntos: ', nombreEl(rivalsOf(s).map((p) => p.name).join(', ')), ' y tú')), h('div.tor-hudp__r', ring), puenteEl({ planks, goal, faces })));
  }
  function paintCrowd({ room }, { crowd, bar }) {
    const { duel } = room;
    mount(hudEl, h('header.tor-gradam', h('div.tor-gradam__t', icon('amigos', { size: null }), h('div', h('b', 'La grada'), h('span', bar?.lights != null ? `Enciende ${luz(bar.lights)}` : 'Tú también contestas')), h('div.tor-gradam__r', ring)),
      h('div.tor-gradam__b', { role: 'img', aria: { label: 'Camino de los fuegos artificiales' } }, h('i', { style: { '--bar': bar?.bar ?? barra } })),
      h('ul', duel.finals.map(({ cup, who }, i) => h('li', { style: colorDeCopa(cup) }, emblemaEl(cup, { size: null }), who.length === 2 ? cuerda(crowd[i][0], crowd[i][1], { label: `${CUP_NAMES[cup]}: ${listText(who.map((id) => byId(room, id)?.name))}` }) : h('span.tor-gradam__caras', who.map((id) => Cara(byId(room, id)))))))));
    if (bar) barra = bar.bar;
  }
  let barra = 0;

  /* ---------- pie ---------- */
  const names = (list) => listText(list.map((p) => p.name));
  function lastText(s) {
    const { duel } = s.room;
    if (!sidesOf(s) || duel.teams || duel.bridge || duel.special === 'eclipse') return ' Vale doble.';
    const all = Object.fromEntries(sidesOf(s).map((id) => [id, lucesDe(duel.marks[id] ?? [], duel.questions)])), mine = all[s.you.id];
    const others = sidesOf(s).slice(1).map((id) => all[id]).sort((a, b) => b - a), beat = others[duel.finals ? 0 : Math.min(duel.passes, others.length) - 1], gap = mine - beat;
    if (Math.abs(gap) > 2) return ' Dos luces para vuestro cielo.';
    return gap === 0 ? ' Vale doble. ¡Todo por decidir!' : gap < 0 ? ' Vale doble. ¡Aún se puede!' : ' Vale doble.';
  }
  function askText(s, { sending, timeUp, late }) {
    const { room, you } = s, { duel, round } = room, rivals = rivalsOf(s), out = rivals.filter((p) => duel.away.includes(p.id)), done = rivals.filter((p) => round.answeredIds?.includes(p.id));
    if (noted?.index === round.index) return [noted.text];
    if (late) return ['Has llegado con la pregunta empezada. ¡Juegas desde la siguiente!'];
    if (you.answered || sending) { const wait = rivals.filter((p) => !done.includes(p) && !out.includes(p)); return [h('b', '¡Enviada! '), wait.length ? h('span', 'Esperando a ', nombreEl(names(wait))) : ' Ahora lo vemos.']; }
    if (timeUp) return ['¡Tiempo! Vamos a ver la respuesta…'];
    if (out.length) return [h('b', nombreEl(names(out))), out.length === 1 ? ' se ha quedado sin conexión. Sigue tú: cada acierto cuenta.' : ' se han quedado sin conexión. Sigue tú: cada acierto cuenta.'];
    if (duel.tie) return duel.tie.who.includes(you.id) ? ['Si acertáis ', duel.tie.who.length === 2 ? 'los dos' : 'varios', ', gana quien haya contestado antes.'] : ['Desempate. Cada acierto cuenta para el cielo.'];
    const team = teamOf(s), alone = team && !team.mine && duel.waiting.includes(team.lead) ? ['La luz de ', nombreEl(team.person.name), ' va con la del equipo hasta que vuelva.'] : null;
    if (isLast(room)) return ['is-ult', h('b', 'Última pregunta.'), lastText(s), ...(alone ? [' ', ...alone] : [])];
    if (alone) return alone;
    if (team && round.index === 0) return [team.mine ? 'Respira. Es una pregunta como las demás.' : 'Tu respuesta cuenta para el equipo. En silencio: ¡que no se oiga!'];
    if (done.length) return [h('b', nombreEl(names(done))), done.length === 1 ? ' ya está. Tú, a tu ritmo.' : ' ya están. Tú, a tu ritmo.'];
    if (duel.finals && round.index === 0) return [sidesOf(s) ? 'Respira. Es una pregunta como las demás.' : 'Tú también contestas. En silencio: ¡que no se oiga!'];
    return isNewFormat(round.question.t) ? [] : ['Elige una respuesta'];
  }
  function revealText(s) {
    const { room, you } = s, { duel } = room, mine = room.results.find(({ id }) => id === you.id);
    if (!sidesOf(s) && duel.crowd?.lights != null) return ['La grada enciende ', h('b', luz(duel.crowd.lights)), '.'];
    if (lights && lights.done !== true) return [h('b', 'Vuelve la luz…')];
    if (!mine?.correct) return [];
    const team = teamOf(s);
    if (team) return duel.tie ? [] : team.mine ? ['is-ok', h('b', isLast(room) ? '¡+2 luces' : '+1 luz'), ` para tu equipo${isLast(room) ? '!' : '.'}`] : ['is-ok', h('b', '¡Eso es!'), ` ${isLast(room) ? 'Dos luces' : 'Una luz'} para vuestro cielo.`];
    const two = isLast(room), quick = answeredAt?.index === room.round.index && answeredAt.share < QUICK;
    return ['is-ok', h('b', two ? '¡+2 luces!' : '+1 luz'), duel.rule === 'light' ? ' ¡Dos para el cielo!' : two ? ' ¡La última valía doble!' : quick ? ' ¡Lo has visto en un momento!' : null];
  }
  let footKey = '';
  function paintFoot(s, f) {
    const { room, you } = s, asking = room.phase === 'question', corr = !asking && !f.hold;
    let parts = f.hold ? ['is-ult', h('b', 'Y la respuesta es…')] : corr ? revealText(s) : askText(s, f);
    const cls = ['is-ult', 'is-ok'].includes(parts[0]) ? parts[0] : '';
    if (cls) parts = parts.slice(1);
    const text = parts.map((part) => part?.textContent ?? part ?? '').join(''), waiting = sent === room.round?.index || you.ready;
    if (corr && waiting && cls === 'is-ok') parts = parts.slice(0, 1);      // con «Esperando a…» al lado, solo la luz
    const wait = rivalsOf(s).filter((p) => !room.duel.ready.includes(p.id) && !room.duel.away.includes(p.id));
    const key = [room.phase, room.round?.index, f.hold, cls, text, waiting, wait.map((p) => p.id)].join('|');
    if (key === footKey) return;
    footKey = key;
    foot.classList.toggle('is-reveal', corr); foot.classList.toggle('is-asking', !corr);
    pill.className = `tor-duelo__dice ${cls}`; pill.hidden = !text; mount(pill, parts);
    exit.hidden = corr;
    ready.hidden = !corr || !!room.duel.finals || !!room.duel.teams || isLast(room) || !!room.duel.tie;      // la última, los desempates y la Gran Final pasan solos (§4.1, 8)
    foot.classList.toggle('is-empty', corr && pill.hidden && ready.hidden);
    ready.setDisabled(waiting); ready.setLabel(waiting ? (wait.length ? `Esperando a ${names(wait)}` : '¡Vamos!') : '¡Listo!'); ready.classList.toggle('is-waiting', !!waiting);
  }
  function sayReady() {
    const index = rc.room?.round?.index;
    if (index == null || sent === index) return;
    sent = index; paintFoot(rc.snapshot, {});
    to.act('ready', { index }).catch((e) => { if (!dead && e?.isNetwork && sent === index) { sent = -1; footKey = ''; if (rc.snapshot) paintFoot(rc.snapshot, {}); } });
  }

  /* ---------- «¡Empate!» ---------- */
  function showTie({ room, you }) {
    const { tie } = room.duel;
    if (!tie || posterFor === `${tie.n}|${room.round.index}`) return;
    posterFor = `${tie.n}|${room.round.index}`;
    // al volver a mitad del desempate ya no toca: el cartel es de los primeros segundos
    if (rc.serverNow() - room.phaseStartedAt > TIE_POSTER_MS / 2) return;
    const faces = [...tie.who].sort((a, b) => (b === you.id) - (a === you.id)).map((id) => byId(room, id)).filter(Boolean);
    poster?.remove();
    poster = h('section.tor-empate', { class: { 'tor-empate--tres': faces.length > 2 } }, h('div.tor-empate__c', faces.flatMap((p, i) => (i ? [h('span', '='), Cara(p, { animated: true })] : [Cara(p, { animated: true })]))), h('h1', '¡Empate!'),
      h('p', tie.who.includes(you.id) ? `Una más. Si acertáis ${faces.length > 2 ? 'varios' : 'los dos'}, gana quien haya contestado antes.` : 'Una más. Contesta por el cielo.'));
    root.append(poster);
    ctx.sfx.play('draw');
    if (room.duel.teams) env.live(`Empate. Una pregunta más para ${names(tie.who.map((id) => byId(room, id)).filter(Boolean))}. Gana quien acierte antes.`);
    if (!reducedMotion()) animate(poster, [{ opacity: 0, transform: 'scale(1.06)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'out' });
    const mine = poster; later(() => { mine.remove(); if (poster === mine) poster = null; }, TIE_POSTER_MS);
  }

  /* ---------- que la corrección quepa ---------- */
  // Con la explicación, en un móvil bajo puede no caber. Primero se recoge (sin guía ni fichas, respuestas bajas) y, si ni así, se quedan la buena y la
  // tuya. Con letra grande también, y lo que falte se desplaza con «¡Listo!» a la vista.
  let fitted = null;
  const sobra = () => document.documentElement.scrollHeight > innerHeight + 1;
  function aprieta(of) {
    if (dead || fitted !== of || !sobra()) return;
    root.classList.add('is-justo');
    if (sobra()) root.classList.add('is-minimo');
  }
  function ajusta(of) {
    if (of === fitted) return;
    fitted = of; root.classList.remove('is-justo', 'is-minimo');
    if (of) for (const ms of [30, 320, 900, 1600]) later(() => aprieta(of), ms);
  }

  /* ---------- lo que pide views/sala/juego.js ---------- */
  const duel = {
    class: 'tor-duelo', ringSize: wide() ? '6rem' : tiny() ? '3.7rem' : '4.4rem', foot,
    hud(node) { ring = node; return hudEl; },
    pack(id) { const pack = to.tour?.config.packs.find((one) => one.id === id); return pack ? { ...env.planets.get(id), ...pack } : env.planets.get(id) ?? null; },
    /** Cada pantalla, las respuestas en su orden (§12.1.6): lo decide quién eres y qué pregunta es, así que al recargar salen igual. */
    order: (q) => (q.options ? ownOrder(q.options.length, `${env.code}|${to.you?.id}|${q.id}`) : null),
    corrected(room) {
      const { round } = room;
      return round && round.correctAnswer !== undefined ? { results: room.results.map((one) => ({ ...one, playerId: one.id })), correctAnswer: round.correctAnswer, texts: round.texts, explanation: round.explanation, say: round.say, reportRev: round.reportRev } : null;
    },
    asked(card) {
      const s = rc.snapshot, { room, you } = s, owner = room.duel.owners?.[room.round.index];
      noted = null; lights = null;
      card.querySelector('.tor-duenno')?.remove();
      if (room.duel.owners) {
        card.querySelector('.qcard__top')?.append(h('span.tor-duenno', { class: { 'is-mine': owner === you.id, 'is-theirs': owner && owner !== you.id } }, owner == null ? 'Sorpresa' : owner === you.id ? 'La tuya' : ['La de ', nombreEl(byId(room, owner)?.name)]));
      }
      showTie(s);
      const title = card.textEl;
      if (title && !isNewFormat(room.round.question.t) && !document.activeElement?.matches?.('input, textarea')) { title.tabIndex = -1; const go = () => title.focus({ preventScroll: true }); if (title.isConnected) go(); else requestAnimationFrame(go); }      // al recargar, la pantalla aún no está puesta
      if (room.round.index === 0 || room.duel.special === 'eclipse') env.live(room.duel.special === 'eclipse' ? `Pregunta ${room.round.index + 1}. Lo de ${names(rivalsOf(s))} está tapado.` : '');
    },
    note(text) { noted = { index: rc.room?.round?.index, text }; if (rc.snapshot) paintFoot(rc.snapshot, {}); },
    paint(s, f = {}) {
      const { room, you } = s;
      if (!room.round || !room.duel) return;
      if (room.phase === 'question' && (you.answered || f.sending) && answeredAt?.index !== room.round.index) answeredAt = { index: room.round.index, share: Math.max(0, rc.serverNow() - room.phaseStartedAt) / Math.max(1, room.phaseDurationMs ?? 1) };
      root.classList.toggle('is-last', isLast(room) && (room.phase === 'question' || !!f.hold));
      root.classList.toggle('is-tie', !!room.duel.tie); root.classList.toggle('is-bridge', !!room.duel.bridge); root.classList.toggle('is-reveal', room.phase !== 'question' && !f.hold);
      root.classList.toggle('is-crowd', !sidesOf(s));
      paintHud(s, !!f.hold); paintFoot(s, f); ajusta(room.phase !== 'question' && !f.hold ? `${room.code}:${room.round.index}` : null);
    },
    suspense: ({ room }) => (isLast(room) ? SUSPENSE_MS : 0),
    reveal(s, { rev, mine, chosen, live, card, timeUp }) {
      const { room, you } = s, two = isLast(room), verdict = mine?.correct ? true : null, eclipse = room.duel.special === 'eclipse' && room.round.index >= room.duel.questions - 1;
      const title = mine?.correct ? '¡Eso es!' : chosen == null ? (timeUp || mine ? '¡Tiempo! Mira:' : 'Mira:') : you.near ? '¡Casi! Mira:' : 'Mira:';
      const explain = () => {
        const text = rev.explanation || (mine?.correct ? '¡Muy bien!' : 'Mira cuál era.');
        card.showExplanation(text, { correct: verdict, title, say: rev.say, report: mine && !env.guest ? ReportButton({ ctx, questionId: room.round.question.id, packId: room.round.question.packId, rev: rev.reportRev }) : null });
        // en Fácil, quien aún no lee del todo la oye (solo si tiene puesta la voz)
        if (live && room.round.question.d === 1 && rev.explanation) ctx.tts.speak(rev.explanation);
      };
      if (live && mine?.correct) {
        ctx.sfx.play('correct');
        showVerdict(true, { points: room.duel.teams && room.duel.tie ? null : two ? '+2 luces' : '+1 luz', at: card });      // en el desempate de la Copa Galaxia no hay luz: gana quien acierte antes
      }
      if (live) later(() => { if (rc.room?.round?.index === room.round.index) explain(); }, mine?.correct ? 700 : 150); else explain();
      if (eclipse && live && room.players.every((p) => room.duel.marks[p.id])) lightsBack(s); else lights = null;
      tell(s, mine);
    },
    anchorOf: (id) => { const s = rc.snapshot, i = s ? (sidesOf(s) ?? []).indexOf(id) : -1; return i < 0 ? hudEl : hudEl.querySelectorAll('.tor-lado__face, .tor-hudp__t')[i] ?? hudEl; },
  };

  /** Eclipse, al acabar: las luces vuelven de una en una, primero las suyas y luego las tuyas. */
  function lightsBack(s) {
    const { room, you } = s, order = [...room.players.map((p) => p.id).filter((id) => id !== you.id), you.id], step = reducedMotion() ? 0 : LIGHT_MS;
    lights = Object.fromEntries(order.map((id) => [id, 0]));
    const again = () => { if (rc.snapshot?.room.duel) duel.paint(rc.snapshot); };
    let at = step * 2;
    for (const id of order) for (let n = 1; n <= room.duel.marks[id].length; n++) { at += step; later(() => { if (!lights) return; lights[id] = n; if (room.duel.marks[id][n - 1]) ctx.sfx.play('tick'); again(); }, at); }
    later(() => { lights = null; footKey = ''; again(); }, at + step);
  }

  /** Lo que oye quien usa lector de pantalla, una vez por corrección (§14). */
  function tell(s, mine) {
    const { room, you } = s, { duel: d, round } = room;
    if (hearing === round.index) return;
    hearing = round.index;
    const total = (id) => lucesDe(d.marks[id] ?? [], d.questions), rivals = rivalsOf(s);
    const how = mine?.correct ? 'Has acertado.' : 'Esta vez no.', team = teamOf(s);
    if (team) { env.live(`${how} Tu equipo lleva ${luz(teamTotal(team.marks, d.questions))}.`); return; }
    env.live(d.bridge ? `${how} Lleváis ${d.bridge.planks} ${d.bridge.planks === 1 ? 'tabla' : 'tablas'} de ${d.bridge.goal}.` : !sidesOf(s) ? how : `${how} Llevas ${luz(total(you.id))}${rivals.map((p) => (d.marks[p.id] ? `, ${p.name} lleva ${total(p.id)}` : `. Lo de ${p.name} está tapado`)).join('')}.`);
  }

  const game = GameScreen({ ctx, rc, code, guest: env.guest, memo, saveMemo: () => saveMemo(code, memo), exit: env.exit, duel });
  root.prepend(game.el);

  return {
    el: root, code,
    onShow() { game.onShow?.(); encogeNombre(hudEl); },
    update() {
      const s = rc.snapshot;
      if (s?.room.code === code && ['question', 'reveal', 'scoreboard'].includes(s.room.phase)) { galaxy = !!s.room.duel?.teams; game.update(s); }
      // la Copa Galaxia se cierra sin decir aquí quién la gana: eso, en la pizarra
      else if (galaxy) { footKey = ''; pill.className = 'tor-duelo__dice is-ult'; pill.hidden = false; mount(pill, h('b', '¡Y ya está!'), ' Mira a la pizarra.'); ready.hidden = true; foot.classList.remove('is-empty'); }
    },
    hold() { game.hold(); },
    onAnswered(m) { game.onAnswered(m); },
    onEmote(m) { game.onEmote?.(m); },
    /** Los ánimos de la grada: llegan juntos, al corregir, y sin nombres. */
    onCheers({ items }) {
      const chip = h('p.tor-animos', { aria: { hidden: 'true' } }, h('b', 'La grada os anima'), h('span.emoji', [...new Set(items)].slice(0, 4).map((i) => h('span', CHEERS[i]))));
      root.querySelector('.tor-animos')?.remove(); root.append(chip);
      if (!reducedMotion()) animate(chip, [{ opacity: 0, transform: 'translate(-50%, 1.2rem)' }, { opacity: 1, transform: 'translate(-50%, 0)' }], { duration: 300, easing: 'spring' });
      later(() => chip.remove(), 2600);
    },
    destroy({ over = false } = {}) { dead = true; timers.forEach(clearTimeout); game.destroy?.(); if (over) clearMemo(code); },
  };
}
