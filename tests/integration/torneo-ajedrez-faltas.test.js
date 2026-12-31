// Torneo de ajedrez · FALTAR, LLEGAR TARDE, IRSE Y VOLVER (docs/TORNEO-AJEDREZ.md §6.3 y §16): quien llega con la ronda empezada, quien falta un día, y
// sobre todo quien iba a jugar el cuadro y no está: el docente elige, una vez, esperar o que entre quien va después. Con robots y mesas de mentira.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as R from '../../shared/clasicos/ajedrez/torneo.js';
import { C2S, audit, fails, ok, playDay, playRound, sleep, startTourServer, state, until, untilTour } from '../torneo-ajedrez-robot.js';

const DAYS = { kind: 'class', mode: 'days', days: [2, 4], perDay: 2, lesson: 45, minutes: 7, help: true, title: '3.º B' };
/** Una clase con su torneo por jornadas, y `abrir(quienes)` para cada día. */
async function clase(kit, n, more = {}) {
  const profe = await kit.teacher(), gente = await kit.people(n), groupId = kit.group(profe, gente), pizarra = await kit.boardOf(profe);
  const { id } = await ok(profe, C2S.create, { ...DAYS, groupId, ...more });
  const abrir = async (who = gente) => { const opened = await ok(profe, C2S.open, { id }); await ok(pizarra, C2S.board, { code: opened.tour.code }); for (const one of who) await ok(one, C2S.join, { id }); await until(profe, (m) => m.tour.here === who.length); return opened.tour.code; };
  return { profe, gente, pizarra, id, abrir, by: (userId) => gente.find((who) => who.id === userId) };
}
const alt = (x) => (x.n % 2 ? 'w' : 'b');
/** Juega hasta que se cierra la última ronda de antes del cuadro, y devuelve el torneo justo ahí, sin dejar que avance. */
async function hastaElCorte(kit, id) {
  for (;;) { const tour = kit.hubTour(id); if (tour.phase === 'round') { await playRound(kit, id, { result: alt }); if (kit.hubTour(id).closed >= kit.hubTour(id).rounds) return kit.hubTour(id); } await sleep(2); }
}

test('llegar tarde: en los 3 primeros minutos se sienta con quien descansa; después, juega la siguiente. Y quien llega nuevo otro día, con medio punto por ronda', { timeout: 100_000 }, async () => {
  const kit = await startTourServer({ timings: { pairsMs: { class: 40, friends: 40 }, lateMs: 400 } });
  try {
    const { profe, gente, id, abrir } = await clase(kit, 9), tarde = gente[8], muyTarde = gente[7];
    await abrir(gente.slice(0, 7)); await ok(profe, C2S.start);
    let tour = await untilTour(kit, id, (t) => t.phase === 'round');
    const descansa = gente.find((who) => who.id === tour.resting);
    assert.ok(descansa, 'con 7, descansa una persona'); assert.equal((await until(descansa, (m) => m.tour.phase === 'round')).you.state, 'resting');
    await ok(tarde, C2S.join, { id });
    const sentada = await until(tarde, (m) => m.you.state === 'playing');
    assert.equal(sentada.you.rival, descansa.id, '«¡Ha llegado! Te toca»'); assert.equal(sentada.tour.resting, null, 'y ya no descansa nadie');
    assert.equal((await until(descansa, (m) => m.you.state === 'playing')).you.rival, tarde.id);
    await sleep(450);
    await ok(muyTarde, C2S.join, { id });
    const fuera = await until(muyTarde, (m) => m.tour.phase === 'round');
    assert.deepEqual([fuera.you.state, fuera.you.table, fuera.you.rival], ['late', null, null], '«¡Ya estás! Juegas en la próxima ronda»');
    await playRound(kit, id, { result: alt });
    tour = await untilTour(kit, id, (t) => t.phase === 'round' && t.round === 2);
    assert.equal(tour.rounds, 3); assert.equal(tour.semis, true, 'las rondas se fijan con quienes juegan o descansan en la ronda 1: 8');
    assert.ok(tour.inRound.has(muyTarde.id), 'la siguiente ya la juega');
    const dos = await until(muyTarde, (m) => m.tour.round === 2 && m.tour.phase === 'round');
    assert.deepEqual(dos.you.log, [{ round: 1, rival: null, colour: null, got: R.HALF.off }], 'medio punto por la ronda que no estaba'); assert.equal(dos.you.half, 1);
    assert.equal(await playDay(kit, id, { result: alt }), 'dayend');
    audit(kit); assert.deepEqual(kit.warnings, []);
  } finally { await kit.close(); }
});

test('falta quien iba a jugar una semifinal: «que juegue quien va después». Quien se ganó el sitio tiene su medalla de bronce', { timeout: 100_000 }, async () => {
  const kit = await startTourServer({ timings: { betweenCupMs: 150 } });
  try {
    const { profe, gente, pizarra, id, abrir, by } = await clase(kit, 10), marks = new Map();
    await abrir(); await ok(profe, C2S.start); assert.equal(await playDay(kit, id, { result: alt }), 'dayend');
    await abrir(); await ok(profe, C2S.start);
    const tour = await hastaElCorte(kit, id), want = kit.tour.cuadro.want(tour), falta = by(want.seeds[0]);
    await kit.drop(falta);      // justo antes de hacer el cuadro
    const pregunta = await until(profe, (m) => m.host.missing !== null);
    assert.deepEqual([pregunta.host.missing.what, pregunta.host.missing.ids, pregunta.host.missing.next], ['semis', [falta.id], [want.next[0]]]);
    assert.deepEqual(pregunta.host.missing.minutes, { wait: R.finalDay({ lesson: 45, semis: 7 }).total, next: R.roundMinutes(7) }); assert.match(pregunta.host.missing.day, /^20\d\d-\d\d-\d\d$/);
    assert.deepEqual([pregunta.tour.phase, pregunta.tour.phaseEndsAt, pregunta.tour.cup], ['between', null, null], 'no viene nada marcado: se espera a que elija');
    assert.equal(state(pizarra).host, undefined, 'solo lo ve el docente');
    await fails(profe, C2S.do, { do: 'next' }, 'wrong_phase');
    await fails(gente.find((who) => who !== falta), C2S.missing, { do: 'next' }, 'not_host');
    await ok(profe, C2S.missing, { do: 'next' });
    const cuadro = await until(pizarra, (m) => m.tour.cup !== null);
    const four = cuadro.tour.cup.semis.flatMap((g) => g.ids);
    assert.ok(!four.includes(falta.id) && four.includes(want.next[0]) && want.seeds.slice(1).every((x) => four.includes(x)), 'entra la 5.ª, y quien ya estaba dentro no sale');
    assert.equal(await playDay(kit, id, { result: alt }), 'dayend');
    audit(kit, undefined, marks);
    // el día de la final vuelve: lo lee claro
    await kit.connect(falta); await abrir();
    const vuelve = state(falta);
    assert.deepEqual([vuelve.you.cup, vuelve.you.missed.what, vuelve.you.missed.by], ['bronze', 'semis', [want.next[0]]]);
    await ok(profe, C2S.start); assert.equal(await playDay(kit, id, { result: alt }), 'ceremony');
    const fin = await until(pizarra, (m) => m.tour.phase === 'ceremony');
    assert.equal(fin.tour.medals.bronze.length, 3, 'tres bronces: quienes jugaron una semifinal, y quien se la ganó y no pudo venir'); assert.ok(fin.tour.medals.bronze.includes(falta.id));
    audit(kit, undefined, marks); assert.deepEqual(kit.warnings, []);
  } finally { await kit.close(); }
});

test('falta alguien de las semifinales: «esperar». Hoy, una ronda más para todo el mundo; otro día, las semifinales delante de la final. Y si llega mientras se decide, todo sigue', { timeout: 100_000 }, async () => {
  const kit = await startTourServer({ timings: { betweenCupMs: 150 } });
  try {
    const { profe, gente, pizarra, id, abrir, by } = await clase(kit, 10);
    await abrir(); await ok(profe, C2S.start); assert.equal(await playDay(kit, id, { result: alt }), 'dayend');
    await abrir(); await ok(profe, C2S.start);
    let tour = await hastaElCorte(kit, id);
    const want = kit.tour.cuadro.want(tour), [uno, dos] = [by(want.seeds[1]), by(want.seeds[2])];
    await kit.drop(uno); await kit.drop(dos);
    const pregunta = await until(profe, (m) => m.host.missing?.ids.length === 2);
    assert.equal(pregunta.host.missing.next.length, 2, 'faltan dos: se pregunta una sola vez');
    // llega una de las dos: se sigue preguntando por la otra
    await kit.connect(uno); await ok(uno, C2S.resume, {});
    assert.deepEqual((await until(profe, (m) => m.host.missing?.ids.length === 1)).host.missing.ids, [dos.id]);
    await ok(profe, C2S.missing, { do: 'wait' });
    tour = await untilTour(kit, id, (t) => t.phase === 'round' && t.round === 4);
    assert.equal(tour.cup, null); assert.equal(tour.tables.length, 4, 'juegan también quienes están en el cuadro, menos quien falta: 9, y descansa alguien');
    assert.equal(await playDay(kit, id, { result: alt }), 'dayend');
    assert.deepEqual(JSON.parse(kit.ctx.db.prepare('SELECT cup FROM chess_tournaments WHERE id = ?').get(id).cup), null);
    // otro día: ya están. El cuadro sale igual (solo cuentan las tres rondas), y detrás de las semifinales va la final, a los minutos que quepan
    await kit.connect(dos); await abrir();
    assert.equal(state(profe).host.today.minutes, R.finalDay({ lesson: 45, semis: 7 }).total);
    assert.ok(state(profe).tour.days.at(-1).semis && state(profe).tour.days.at(-1).final, 'el calendario se corre solo');
    await ok(profe, C2S.start);
    const cuadro = await until(pizarra, (m) => m.tour.cup !== null);
    assert.deepEqual(cuadro.tour.cup.semis.flatMap((g) => g.ids).sort(), [...want.seeds].sort(), 'la ronda de más no cambia quién entra'); assert.equal(cuadro.tour.cup.minutes, R.finalDay({ lesson: 45, semis: 7 }).minutes);
    assert.equal(await playDay(kit, id, { result: alt }), 'ceremony');
    const fin = await until(pizarra, (m) => m.tour.phase === 'ceremony');
    assert.equal(fin.tour.medals.bronze.length, 2);
    audit(kit); assert.deepEqual(kit.warnings, []);
  } finally { await kit.close(); }
});

test('falta quien iba a jugar la final: entra quien jugó con esa persona la semifinal. Y si llega mientras se decide, no cambia nada', { timeout: 100_000 }, async () => {
  const kit = await startTourServer({ timings: { betweenCupMs: 150 } });
  try {
    const { profe, pizarra, id, abrir, by, gente } = await clase(kit, 10);
    await abrir(); await ok(profe, C2S.start); assert.equal(await playDay(kit, id, { result: alt }), 'dayend');
    await abrir(); await ok(profe, C2S.start); assert.equal(await playDay(kit, id, { result: alt }), 'dayend');
    const cup = JSON.parse(kit.ctx.db.prepare('SELECT cup FROM chess_tournaments WHERE id = ?').get(id).cup), [a, b] = cup.final, semi = cup.x.semis.find((g) => g.won === a), rival = semi.white === a ? semi.black : semi.white;
    await abrir(gente.filter((who) => who.id !== a));
    assert.deepEqual(state(profe).host.key, [a], 'se avisa antes de empezar, cuando aún se puede ir a buscar a alguien');
    await ok(profe, C2S.start);
    const pregunta = await until(profe, (m) => m.host.missing !== null);
    assert.deepEqual([pregunta.host.missing.what, pregunta.host.missing.ids, pregunta.host.missing.next], ['final', [a], [rival]]);
    // llega: todo sigue como estaba
    await ok(by(a), C2S.join, { id });
    await until(profe, (m) => m.host.missing === null && m.tour.phase === 'pairs');
    await ok(profe, C2S.do, { do: 'later' });      // aún no ha empezado: esa ronda no cuenta
    await untilTour(kit, id, (t) => !t);
    assert.equal(kit.ctx.db.prepare('SELECT round FROM chess_tournaments WHERE id = ?').get(id).round, 4);
    // otro día falta de verdad: que juegue quien va después
    await abrir(gente.filter((who) => who.id !== a)); await ok(profe, C2S.start);
    await until(profe, (m) => m.host.missing !== null);
    await ok(profe, C2S.missing, { do: 'next' });
    const cuadro = await until(pizarra, (m) => m.tour.phase === 'cup');
    assert.deepEqual([...cuadro.tour.cup.final.ids].sort(), [b, rival].sort());
    assert.equal(await playDay(kit, id, { result: alt }), 'ceremony');
    const fin = await until(pizarra, (m) => m.tour.phase === 'ceremony');
    assert.ok([b, rival].includes(fin.tour.champion)); assert.ok(fin.tour.medals.bronze.includes(a), 'quien se ganó la final y no pudo venir tiene su bronce');
    audit(kit); assert.deepEqual(kit.warnings, []);
  } finally { await kit.close(); }
});

test('si hoy no hay cuatro personas, no hay semifinales: Gran Final directa entre las dos que van delante', { timeout: 100_000 }, async () => {
  const kit = await startTourServer({ timings: { betweenCupMs: 150 } });
  try {
    const { profe, gente, pizarra, id, abrir } = await clase(kit, 8, { perDay: 1 });
    for (let day = 0; day < 2; day++) { await abrir(); await ok(profe, C2S.start); assert.equal(await playDay(kit, id, { result: alt }), 'dayend'); }
    await abrir(gente.slice(0, 3)); await ok(profe, C2S.start);
    await playRound(kit, id, { result: alt });
    assert.equal(await playDay(kit, id, { result: alt }), 'dayend', 'el cuadro se anuncia, y las semifinales son otro día');
    assert.equal(JSON.parse(kit.ctx.db.prepare('SELECT cup FROM chess_tournaments WHERE id = ?').get(id).cup).semis.length, 2);
    await abrir(gente.slice(0, 3)); await ok(profe, C2S.start);
    const pregunta = await until(profe, (m) => m.host.missing !== null);
    assert.equal(pregunta.host.missing.what, 'semis');
    await ok(profe, C2S.missing, { do: 'next' });
    const cuadro = await until(pizarra, (m) => m.tour.phase === 'cup' && m.tour.semis === false);
    assert.equal(cuadro.tour.cup.semis, null); assert.equal(cuadro.tour.cup.final.ids.filter(Boolean).length, 2);
    audit(kit); assert.deepEqual(kit.warnings, []);
  } finally { await kit.close(); }
});

test('con amigos no lo elige nadie: a los 2 minutos entra quien va después', { timeout: 100_000 }, async () => {
  const kit = await startTourServer({ timings: { betweenCupMs: 150, missingFriendsMs: 200 } });
  try {
    const gente = await kit.people(8), [ana] = gente, { id } = await ok(ana, C2S.create, { kind: 'friends', mode: 'today', minutes: 5, help: true });
    const { tour: { code } } = await ok(ana, C2S.open, { id });
    for (const who of gente.slice(1)) await ok(who, C2S.join, { code });
    await ok(ana, C2S.start);
    const tour = await hastaElCorte(kit, id), want = kit.tour.cuadro.want(tour), falta = gente.find((who) => who.id === want.seeds.find((x) => x !== ana.id));
    await kit.drop(falta);
    const pregunta = await until(ana, (m) => m.host.missing !== null);
    assert.equal(pregunta.host.missing.what, 'semis'); assert.equal(pregunta.host.missing.day, null);
    await fails(ana, C2S.missing, { do: 'wait' }, 'not_host');
    const cuadro = await until(ana, (m) => m.tour.cup !== null, { timeout: 5000 });
    assert.equal(cuadro.tour.cup.semis.flatMap((g) => g.ids).includes(falta.id), false);
    assert.equal(await playDay(kit, id, { result: alt }), 'ceremony');
    assert.ok((await until(ana, (m) => m.tour.phase === 'ceremony')).tour.medals.bronze.includes(falta.id));
    audit(kit, gente.filter((who) => who !== falta)); assert.deepEqual(kit.warnings, []);
  } finally { await kit.close(); }
});
