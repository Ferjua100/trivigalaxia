// EL ROBOT DEL TORNEO (docs/TORNEO.md §17): juega torneos enteros por los mensajes de §8, con cortes, sockets mudos, pausas y reinicios al azar y con
// semilla, y mira siempre lo mismo: nadie en dos sitios, nadie presente sin duelo, nadie cobra dos veces, ninguna fase parada, ningún campo prohibido.
//
//   node tests/torneo-robot.js                                  uno de clase con 25
//   node tests/torneo-robot.js --gente=4-40 --torneos=6         seis, con gente al azar entre 4 y 40
//   --semilla=7  --amigos  --ritmo=corto|normal|sesion  --copa (con la Copa Galaxia, en clase)  --lios=0..1 (cuántos cortes y pausas; 0, ninguno)  --reinicios=1  --escala=0.02  --detalle
//   Sale con 0 si todo va bien; con 1 si algo falla, con la semilla para repetirlo; con 2 si a la rama le falta alguna parte, diciendo cuál.
//
// Desde un test:  const { ok, problems, missing } = await runRobot({ seed: 7, people: 25 }, t);
import { pathToFileURL } from 'node:url';
import { restartable } from './restart-kit.js';
import { correctAnswerFor, DEFAULT_TEST_PACKS, wrongAnswerFor } from './helpers.js';
import { assertNoTournamentLeaks, cut, DUEL_TIMINGS, mute, peopleOf, sleep, unmute } from './torneo-kit.js';
import * as rules from '../shared/torneo/reglas.js';
import { C2S, CHEERS, HELLOS, S2C } from '../shared/torneo/online.js';

/** Azar con semilla (mulberry32). */
function randomOf(seed) {
  let a = seed >>> 0;
  const next = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, chance: (p) => next() < p, int: (min, max) => min + Math.floor(next() * (max - min + 1)), pick: (list) => list[Math.floor(next() * list.length)] };
}

/** Lo que aún no está en esta rama: mensajes que no atiende nadie y reglas sin escribir. */
export function missingParts(srv) {
  const missing = [], { gateway } = srv.ctx, hub = srv.services.tournaments;
  if (!hub) return ['server/realtime/tournament.js: no hay ctx.services.tournaments'];
  const silent = Object.values(C2S).filter((type) => !gateway.hasHandler(type));
  if (silent.length) missing.push(`server/realtime/tournament.js (parte B): nadie atiende ${silent.join(', ')}`);
  if (typeof hub.setTimings !== 'function') missing.push('tournament-lib/hub.js (parte B): falta setTimings({ scale })');
  const unwritten = Object.entries(rules).filter(([, fn]) => typeof fn === 'function').filter(([, fn]) => { try { fn({}, {}, {}, {}, {}); return false; } catch (error) { return /^reglas\.js: falta/.test(error.message); } }).map(([name]) => name);
  if (unwritten.length) missing.push(`shared/torneo/reglas.js (parte A): sin escribir ${unwritten.join(', ')}`);
  if (typeof srv.services.online.duels?.view !== 'function' || !srv.services.online.duels.view.length) missing.push('tournament-lib/duels.js y duel-view.js (parte A): los ganchos de los duelos están sin poner');
  return missing;
}

/**
 * Un torneo entero.
 * @param {{ seed?: number, people?: number, kind?: 'class'|'friends', pace?: string, galaxy?: boolean, mess?: number, restarts?: number, scale?: number, log?: Function }} o
 * @param {{ after: Function }} t @returns {Promise<{ ok: boolean, seed: number, problems: string[], missing: string[], phases: string[] }>}
 */
export async function runRobot({ seed = 1, people = 25, kind = 'class', pace = 'normal', galaxy = false, mess = 0.5, restarts = 0, scale = 0.02, log = () => {} } = {}, t) {
  const r = randomOf(seed), problems = [], phases = [], report = { seed, people, kind, pace, galaxy };
  const bad = (text) => { if (!problems.includes(text) && problems.length < 40) { problems.push(text); log(`MAL ${text}`); } };
  const beforeListen = ({ services }) => services.tournaments?.setTimings?.({ scale });
  const game = await restartable(t, { packs: DEFAULT_TEST_PACKS, timings: DUEL_TIMINGS, beforeListen });
  const missing = missingParts(game.srv);
  if (missing.length) return { ...report, ok: false, problems, missing, phases };

  // ───────── la gente ─────────
  const bots = [], old = [];                      // old: lo que recibieron las conexiones ya cortadas
  let over = false, code = null, paused = false, moved = Date.now(), phase = null, why = null;
  const send = (bot, type, data = {}) => { if (bot.ws.ws.readyState === 1) bot.ws.send({ t: type, ...data }); };
  function listen(bot) {
    bot.asked = -1; bot.since = Date.now();
    bot.ws.ws.on('message', (raw) => { const msg = JSON.parse(raw.toString()); try { hear(bot, msg); } catch (error) { bad(`${bot.username}: ${error.stack.split('\n').slice(0, 2).join(' ')}`); } });
  }
  const answerTo = (question) => { try { return (r.chance(0.7) ? correctAnswerFor : wrongAnswerFor)(question); } catch { return 0; } };
  function hear(bot, msg) {
    if (msg.t === 'room' && msg.room.mode === 'duel') {
      const { room, you } = msg;
      if (room.phase === 'question' && !room.paused && you && !you.answered && bot.asked !== `${room.code}:${room.round.index}`) {
        bot.asked = `${room.code}:${room.round.index}`; moved = Date.now();
        if (r.chance(0.08)) return;                                             // se lo deja en blanco
        setTimeout(() => { send(bot, C2S.here); send(bot, 'answer', { index: room.round.index, answer: answerTo(room.round.question) }); }, r.int(2, 60));
      }
      if (room.phase === 'reveal' && you && !you.ready && r.chance(0.6)) setTimeout(() => send(bot, C2S.ready, { index: room.round.index }), r.int(1, 30));
    }
    if (msg.t === S2C.people) bot.people = msg.people;
    if (msg.t === S2C.state) think(bot, msg);
    if (msg.t === S2C.closed || msg.t === S2C.kicked) { if (!over) bad(`${bot.username}: ${msg.t} (${msg.reason ?? ''}) antes de acabar, en «${phase}»`); }
    if (msg.t === 'error' && !['wrong_phase', 'rate_limited', 'already_answered', 'not_found', 'paused', 'stale_question', 'too_late'].includes(msg.code) && !(msg.re === 'answer' && msg.code === 'not_in_room')) bad(`${bot.username}: error ${msg.code} a ${msg.re}: ${msg.message}`);
  }
  function think(bot, { tour, you }) {
    const news = `${tour.phase}:${tour.step?.kind}${tour.step?.n ?? ''}:${tour.scene?.i ?? ''}`, fresh = bot.news !== news;
    Object.assign(bot, { news, tour, you, seat: you.id });
    if (tour.phase !== phase) { phase = tour.phase; phases.push(phase); log(`${phase}${tour.step ? ` ${tour.step.kind} ${tour.step.n}/${tour.step.of} ${tour.step.special ?? ''}` : ''}`); }
    if (fresh) moved = Date.now();
    paused = Boolean(tour.paused);
    // nadie en dos sitios
    const seated = tour.duels.flatMap(({ who }) => who);
    if (new Set(seated).size !== seated.length) bad(`alguien está en dos duelos en ${news}`);
    if (you.duel && !tour.duels.some(({ id, who }) => id === you.duel.id && who.includes(you.id)) && !['final', 'galaxy'].includes(tour.phase)) bad(`${bot.username}: su duelo no está en la lista, en ${news}`);
    // en los equipos, nadie en dos, y quien está y contesta, en alguno
    if (['teams', 'galaxy'].includes(tour.phase)) {
      const team = tour.galaxy.teams.flatMap(({ lead, who }) => [lead, ...who]);
      if (new Set(team).size !== team.length) bad(`alguien está en dos equipos en ${news}`);
      if (you.role === 'player' && you.status !== 'idle' && !team.includes(you.id)) bad(`${bot.username} (${you.status}) no tiene equipo, en ${news}`);
    } else if (tour.galaxy) bad(`hay equipos en ${news}`);
    if (bot.host && tour.phase === 'ceremony') why = you.host?.galaxy ?? null;
    if (tour.phase === 'finished') {
      if (you.prizes) ((bot.paid ??= {})[tour.leg.n] ??= new Set()).add(JSON.stringify([you.prizes.coins, you.prizes.xp, you.prizes.cup, you.prizes.galaxy ?? null]));
      if (tour.leg.n >= tour.leg.of && galaxy && !tour.ending.galaxy && !why) bad('no se ha jugado la Copa Galaxia, y nadie dice por qué');
      if (tour.leg.n >= tour.leg.of) over = true; else if (bot.host && fresh) setTimeout(() => send(bot, C2S.host, { do: 'leg' }), 100);      // en una Sesión, a por el segundo
    }
    if (!fresh) return;
    if (bot.host && tour.kind === 'class') { if (tour.phase === 'intro') setTimeout(() => send(bot, C2S.host, { do: 'next' }), 20); return; }
    if (tour.phase === 'lobby' && !you.host) send(bot, C2S.hello, { i: r.int(0, HELLOS.length - 1) });
    if (tour.phase === 'pick' && you.pickFrom && r.chance(0.8)) setTimeout(() => send(bot, C2S.pick, { pack: r.pick(you.pickFrom).id }), r.int(1, 20));
    if (tour.phase === 'recap' && you.guess && r.chance(0.7)) send(bot, C2S.guess, { shape: r.pick(you.guess.options) });
    if (tour.phase === 'fans' && !(tour.cups ?? []).some((cup) => cup.rounds.at(-1)?.duels.some(({ who }) => who.includes(you.id)))) { const cup = r.pick(tour.cups), who = cup.rounds.at(-1).duels[0]?.who; if (who?.length) send(bot, C2S.fan, { cup: cup.id, who: r.pick(who) }); }
    if (you.status === 'idle') send(bot, C2S.here);
    if (you.extra && !you.duel) send(bot, C2S.extra, { id: you.extra.id, answer: answerTo(you.extra.question) });
    if (tour.phase === 'duels' && you.status === 'crowd' && tour.config.cheers && tour.duels.length && r.chance(0.5)) send(bot, C2S.cheer, { duel: r.pick(tour.duels).id, i: r.int(0, CHEERS.length - 1) });
  }
  const here = () => peopleOf(game.srv);
  async function comeBack(bot) {
    old.push([bot.username, bot.ws.messages]);
    const again = await here().back(bot);
    Object.assign(bot, { ws: again.ws, hello: again.hello, session: again.session, guest: again.guest });
    listen(bot);
    send(bot, C2S.session); send(bot, C2S.resume);
  }

  // ───────── empieza ─────────
  const host = kind === 'class' ? await here().person({ teacher: true }) : await here().person();
  Object.assign(host, { host: true }); bots.push(host); listen(host);
  send(host, C2S.create, { kind, config: { packIds: DEFAULT_TEST_PACKS.map((pack) => pack.meta?.id ?? pack.id).slice(0, kind === 'class' ? 3 : 2), pace, ...(galaxy && { galaxy }) } });
  const until = async (what, why, ms = 8000) => { const end = Date.now() + ms; while (!what()) { if (Date.now() > end) { bad(why); return false; } await sleep(5); } return true; };
  if (!await until(() => host.tour, 'quien crea el torneo no recibe `to_state`')) return { ...report, ok: false, problems, missing, phases };
  code = host.tour.code;
  while (bots.length < people + (kind === 'class' ? 1 : 0)) {
    const bot = kind === 'class' && r.chance(0.2) ? await here().guest(`Robot${bots.length}`) : await here().person();
    bots.push(bot); listen(bot); send(bot, C2S.join, { code, ...(bot.id === null && { name: bot.username }) });
  }
  if (!await until(() => bots.every((bot) => bot.tour), 'alguien no ha podido entrar')) return { ...report, ok: false, problems, missing, phases };
  send(host, C2S.start);

  // ───────── los líos, y lo que se mira siempre ─────────
  const stuckMs = Math.max(4000, 60_000 * scale * 4), end = Date.now() + 240_000;
  let left = restarts, checked = null;
  while (!over && Date.now() < end) {
    await sleep(r.int(20, 90));
    if (!paused && Date.now() - moved > stuckMs) { bad(`fase parada: «${phase}» lleva ${stuckMs} ms sin que pase nada`); break; }
    // nadie presente sin duelo: al poco de abrirse los duelos de una ronda
    if (phase === 'duels' && host.tour?.phase === 'duels' && host.news !== checked && host.people) {
      checked = host.news;
      const { tour } = host, seated = new Set(tour.duels.flatMap(({ who }) => who)), alone = bots.filter((bot) => bot.seat && bot.tour?.phase === 'duels' && host.people.find(({ id }) => id === bot.seat)?.here && !seated.has(bot.seat) && Date.now() - bot.since > 1000 && !['late', 'idle'].includes(bot.you.status));
      if (alone.length > (tour.step.kind === 'league' ? 0 : 1)) bad(`sin duelo y presentes en ${checked}: ${alone.map(({ seat }) => seat).join(', ')}`);
    }
    if (r.chance(mess * 0.12)) {
      const bot = r.pick(bots.filter((one) => !one.busy));
      if (!bot) continue;
      const what = r.pick(kind === 'class' ? ['cut', 'cut', 'mute', 'pause'] : ['cut', 'cut', 'mute']);
      log(`  ${what} ${what === 'pause' ? '' : bot.username}`);
      if (what === 'pause') { if (paused) continue; send(host, C2S.host, { do: r.pick(['pause', 'hush']) }); await sleep(r.int(30, 150)); send(host, C2S.host, { do: 'resume' }); moved = Date.now(); continue; }
      bot.busy = true;
      if (what === 'mute') { mute(bot); setTimeout(() => { unmute(bot); bot.busy = false; }, r.int(20, 400)); continue; }
      await cut(bot);
      setTimeout(() => comeBack(bot).catch((error) => bad(`${bot.username} no puede volver: ${error.message}`)).finally(() => { bot.busy = false; }), r.int(5, 500));
    }
    if (left > 0 && !['lobby', null].includes(phase) && r.chance(0.02)) {
      left--; log('  reinicio');
      await until(() => !bots.some((bot) => bot.busy), 'alguien tarda en volver antes del reinicio');
      await game.stop(); for (const bot of bots) await cut(bot);
      await game.boot();
      for (const bot of bots) await comeBack(bot);
      await sleep(50); if (kind === 'class') { send(host, C2S.host, { do: 'resume' }); if (phase === 'intro') setTimeout(() => send(host, C2S.host, { do: 'next' }), 100); }      // «¡Allá vamos!», otra vez
      moved = Date.now();
    }
  }
  if (!over) bad(`no ha llegado al final: se quedó en «${phase}»`);
  await sleep(100);

  // ───────── al acabar ─────────
  for (const [name, messages] of [...old, ...bots.map((bot) => [bot.username, bot.ws.messages])]) { try { assertNoTournamentLeaks(messages); } catch (error) { bad(`fuga hacia ${name}: ${error.message.split('\n')[0]}`); } }
  for (const bot of bots) if (Object.values(bot.paid ?? {}).some((seen) => seen.size > 1)) bad(`${bot.username}: premios distintos en el mismo torneo`);
  const twice = game.srv.db.prepare("SELECT user_id AS id, COUNT(*) AS n FROM game_history WHERE mode = 'tournament' GROUP BY user_id HAVING n > ?").all(pace === 'sesion' ? 2 : 1);
  if (twice.length) bad(`cobran dos veces: ${twice.map(({ id }) => id).join(', ')}`);
  return { ...report, ok: problems.length === 0, problems, missing, phases };
}

/* ------------------------------------------------------------------ */
async function main() {
  const args = Object.fromEntries(process.argv.slice(2).map((arg) => { const [key, value = '1'] = arg.replace(/^--/, '').split('='); return [key, value]; }));
  const [min, max = min] = String(args.gente ?? (args.amigos ? '4-16' : '25')).split('-').map(Number), first = Number(args.semilla ?? 1), after = [];
  let exit = 0;
  for (let i = 0; i < Number(args.torneos ?? 1); i++) {
    const seed = first + i, people = randomOf(seed * 7919).int(min, max);
    try {
      const { ok, problems, missing, phases } = await runRobot({ seed, people, kind: args.amigos ? 'friends' : 'class', pace: args.ritmo ?? 'normal', galaxy: Boolean(args.copa), mess: Number(args.lios ?? 0.5), restarts: Number(args.reinicios ?? 0), scale: Number(args.escala ?? 0.02), log: args.detalle ? (text) => console.log(`   ${text}`) : undefined }, { after: (fn) => after.push(fn) });
      if (missing.length) { console.log(`El robot arranca, pero a esta rama le falta:\n${missing.map((text) => `  · ${text}`).join('\n')}`); exit = 2; break; }
      console.log(`${ok ? 'bien' : 'MAL '}  semilla ${seed} · ${people} personas · ${phases.length} fases${args.copa ? `, ${phases.includes('galaxy') ? 'con' : 'sin'} Copa Galaxia` : ''}${problems.map((text) => `\n   · ${text}`).join('')}`);
      if (!ok) exit = 1;
    } finally { for (const fn of after.splice(0).reverse()) await fn(); }
  }
  process.exit(exit);
}
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
