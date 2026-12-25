// «El Gran Viaje» en línea: el contenido DE VERDAD de los seis minijuegos. Se mira todo lo que puede salir (los 26 planetas, los tres niveles) y se
// busca lo que no se podría jugar: lo que no da tiempo a leer, lo que tiene dos respuestas buenas, las frases que no son verdad ni mentira claras.
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { FORMAT_LIMITS, isWrittenRight, normalizeWritten } from '../../shared/formats.js';
import { MINIS } from '../../shared/tablero/online.js';
import { createRng } from '../../server/lib/rng.js';
import { cut } from '../../server/realtime/board-lib/minis/estrellas.js';
import { MODES, READING, fits, lookSeconds, pairsFor, readSeconds } from '../../server/realtime/board-lib/minis/filtros.js';
import { GAMES, preloadOf } from '../../server/realtime/board-lib/minis/index.js';
import { createMaterial } from '../../server/realtime/board-lib/minis/material.js';
import { createTestContext } from '../helpers.js';

const LEVELS = [1, 2, 3];
let ctx, packIds, all;
before(async () => {
  ctx = await createTestContext({ config: { CONTENT_DIR: fileURLToPath(new URL('../../content', import.meta.url)) } });
  packIds = ctx.services.packs.list().map((pack) => pack.id);
  all = ctx.services.packs.list().flatMap((pack) => pack.questions);
});
after(() => ctx.close());

/** Todo lo que puede salir en esa clase y nivel. */
const servable = (mode, level) => all.filter((q) => q.d === level && fits(mode, q, level));
const everything = (mode, look) => { const bad = []; for (const level of LEVELS) for (const q of servable(mode, level)) { const why = look(q, level); if (why) bad.push(`${q.id} ${why}: ${q.q}`); } assert.deepEqual(bad, []); };
const same = (text) => normalizeWritten('text', String(text));
const repeated = (texts, by = same) => new Set(texts.map(by)).size < texts.length;
const plain = (text) => text.trim().toLowerCase();
const material = (options = {}) => createMaterial(ctx, { packIds, asked: [], userIds: [], rng: createRng(7), ...options });
const people = (...levels) => levels.map((difficulty, i) => ({ id: `p${i + 1}`, difficulty, forgiven: false }));

test('hay de sobra en los tres niveles, y de los 26 planetas salen casi todos', () => {
  assert.equal(packIds.length, 26);
  const least = { cielo: 300, motor: 98, fila: 65, luces: 190, estrellas: 85, caza: 130, cazaTexto: 200 };
  for (const mode of MODES) for (const level of LEVELS) {
    const list = servable(mode, level);
    assert.ok(list.length >= least[mode], `${mode} nivel ${level}: ${list.length}`);
    if (mode !== 'cazaTexto') assert.ok(new Set(list.map((q) => q.packId)).size >= 20, `${mode} nivel ${level}`);
  }
});

test('«A todo motor» en Fácil: al menos 130 respuestas de un número o de 6 letras como mucho, de todos los planetas', () => {
  const list = servable('motor', 1);
  assert.ok(list.length >= 130, `${list.length}`);
  assert.equal(new Set(list.map((q) => q.packId)).size, 26);
  for (const q of list) assert.ok(String(q.a).replace(/\P{L}/gu, '').length <= FORMAT_LIMITS.easyLetters, q.id);
});

test('ninguna pide oír nada, y a todas les da tiempo', () => {
  const seconds = { cielo: MINIS.cielo.playMs / 2, motor: 18_000, fila: 25_000, luces: MINIS.luces.playMs - 4_000 };
  for (const mode of MODES) everything(mode, (q, level) => (q.snd ? 'suena' : readSeconds(q, level) * 1000 > (seconds[mode] ?? Infinity) && 'larga'));
  for (const mode of ['caza', 'cazaTexto']) everything(mode, (q, level) => q.q.length / READING[level] > 8 && 'el último cometa sale antes de leerla');
  everything('estrellas', (q, level) => lookSeconds(q, level, pairsFor(q, level)) * 1000 > MINIS.estrellas.lookMs[1] && 'no da tiempo a mirarlas');
});

test('elegir (Luces falsas y Caza el cometa): cuatro distintas y una sola buena; nada de «todas», «ninguna» ni preguntas al revés', () => {
  for (const mode of ['luces', 'caza', 'cazaTexto']) {
    everything(mode, (q) => (q.o.length !== 4 || !(q.a in q.o)) && 'no tiene cuatro' || (repeated(q.o, plain) && !q.oi && 'dos iguales') || (q.oi && new Set(q.oi).size < 4 && 'dos dibujos iguales'));
    everything(mode, (q) => /(^| )(NO|no|nunca|jamás|excepto|salvo|falsa|falso|mentira|intruso|sobra)( |\?|$)/.test(q.q) && 'al revés');
    everything(mode, (q) => q.o.some((o) => /^(todas|todos|ninguna|ambas|ambos|las (dos|tres)|los (dos|tres))( (las|los|son|anteriores).*)?$/i.test(o)) && 'todas o ninguna');
  }
  everything('caza', (q) => /(?<!\p{L})(más|menos|mayor|menor|mejor|peor|demás|distint[oa])(?!\p{L})/iu.test(q.q) && 'hay que compararlos');
});

test('Encender el cielo: frases claras, ni preguntas ni opiniones', () => {
  everything('cielo', (q) => typeof q.a !== 'boolean' && 'sin verdad ni mentira' || (/[¿?]/.test(q.q.replace(/ ¿Es verdad\?$/, '')) && 'es una pregunta') || (/\b(quizás?|tal vez|puede que|probablemente|más o menos|aproximadamente|creo que|opin|debería|bonit[oa]|fe[oa]|aburrid|divertid|favorit)/i.test(q.q.replace(/«[^»]*»|patito feo/g, '')) && 'no es clara'));
  // Ni verdades ni mentiras de más: contestando siempre lo mismo no se gana.
  for (const level of LEVELS) { const list = servable('cielo', level), yes = list.filter((q) => q.a).length / list.length; assert.ok(yes > 0.35 && yes < 0.65, `nivel ${level}: ${yes}`); }
});

test('Todos en fila: tarjetas distintas, y los números van seguidos hacia un lado', () => {
  const amount = (text) => (/^[\d.,]+$/.test(text) ? Number(text.replace(/\./g, '').replace(',', '.')) : NaN);
  everything('fila', (q) => (repeated(q.o) && 'dos iguales') || (q.oi && new Set(q.oi).size < q.oi.length && 'dos dibujos iguales') || (q.o.length < 3 && 'cortísima'));
  everything('fila', (q) => { const n = q.o.map(amount); return n.every(Number.isFinite) && !n.every((x, i) => !i || x > n[i - 1]) && !n.every((x, i) => !i || x < n[i - 1]) && 'números sin orden'; });
});

test('Estrellas dormidas: cada estrella con una sola pareja, también al quedarse en tres', () => {
  everything('estrellas', (q, level) => {
    const left = q.li ? q.li.map((ref, i) => `${ref} ${q.l[i]}`) : q.l, right = q.ri ? q.ri.map((ref, i) => `${ref} ${q.r[i]}`) : q.r;
    return (repeated(left) || repeated(right)) && 'dos iguales' || (repeated(q.r) && !q.ri && 'dos iguales') || (level === 1 && q.l.length > 3 && /cuatro/i.test(q.q) && 'cuenta las parejas');
  });
  let told = 0, all = 0;
  for (const q of servable('estrellas', 1)) {
    all += 1; if (cut(q, 3).x) told += 1;
    const three = cut(q, 3);
    three.l.forEach((text, i) => { const at = q.l.indexOf(text); assert.deepEqual([three.r[i], three.li?.[i], three.ri?.[i]], [q.r[at], q.li?.[at], q.ri?.[at]], q.id); });
    // y su explicación no habla de la pareja que se ha quitado
    for (const text of q.l.concat(q.r).filter((x) => !three.l.includes(x) && !three.r.includes(x) && x.length > 3)) assert.ok(!three.x?.toLowerCase().includes(text.toLowerCase()), `${q.id}: «${text}» en «${three.x}»`);
  }
  assert.ok(told > all / 4, `con explicación, ${told} de ${all}`);
});

test('A todo motor: la respuesta y las otras que valen se admiten como las escribiría cualquiera', () => {
  everything('motor', (q) => [q.a, ...(q.ok ?? [])].some((text) => !isWrittenRight(q, String(text)) || !isWrittenRight(q, ` ${String(text).toUpperCase()} `)) && 'no se admite'
    || (q.kind === 'number' && q.unit && !isWrittenRight(q, `${q.a} ${q.unit}`) && 'no admite la unidad'));
});

// ───────────────────────── con las preguntas servidas de verdad ─────────────────────────

test('cada pregunta servible se puede servir y ganar, y no enseña la solución', () => {
  const m = material();
  for (const [mode, game] of [['cielo', 'cielo'], ['motor', 'motor'], ['fila', 'fila'], ['luces', 'luces'], ['estrellas', 'estrellas'], ['caza', 'caza'], ['cazaTexto', 'caza']]) for (const level of LEVELS) for (const q of servable(mode, level)) {
    const fixed = { ...m, asked: [], pick: ({ count }) => [q, { ...q, id: `${q.id}-bis` }].slice(0, count) };
    const state = GAMES[game].create(fixed, people(level, level));
    assert.ok(state, q.id);
    state.parts.forEach((_, part) => GAMES[game].enterPart(state, part));
    const sent = JSON.stringify([GAMES[game].view(state, 'p1', { part: 0, ms: 0 }), preloadOf(state, 'p1')]);
    if (q.x.length > 12) assert.ok(!sent.includes(JSON.stringify(q.x).slice(1, -1)), `${q.id}: la explicación`);
    assert.doesNotMatch(sent, /"(reveal|key|asks|a|ok|x|correct)":(?!null)/, q.id);
    if (mode === 'motor') assert.ok(!new RegExp(`"${String(q.a).replace(/[^\p{L}\d]/gu, '.')}"`, 'iu').test(sent), `${q.id}: la respuesta`);
  }
});

test('con cualquier trío de planetas y nivel sale algún minijuego, y casi siempre los seis', () => {
  const counts = Object.fromEntries(MODES.map((mode) => [mode, LEVELS.map((level) => { const by = {}; for (const q of servable(mode, level)) by[q.packId] = (by[q.packId] ?? 0) + 1; return by; })]));
  const NEEDS = { cielo: 2, luces: 2, caza: 2, estrellas: 1, fila: 1, motor: 2 };
  let trios = 0, short = 0;
  packIds.forEach((a, i) => packIds.slice(i + 1).forEach((b, j) => packIds.slice(i + j + 2).forEach((c) => LEVELS.forEach((level) => {
    const has = (mode) => [a, b, c].reduce((n, id) => n + (counts[mode][level - 1][id] ?? 0), 0);
    const missing = Object.entries(NEEDS).filter(([game, need]) => (game === 'caza' && level === 1 ? has('caza') + has('cazaTexto') : game === 'motor' && level === 1 ? 99 : has(game)) < need);
    trios += 1; short += missing.length ? 1 : 0;
    assert.ok(missing.length <= 1, `${a}, ${b} y ${c} en nivel ${level}: faltan ${missing.map(([game]) => game)}`);
  }))));
  assert.ok(short / trios < 0.01, `${short} de ${trios}`);
});

test('partida larga con seis y tres planetas: ninguna pregunta se repite mientras haya, y si se acaban se elige otro', () => {
  const asked = [], m = material({ packIds: ['oceanos', 'records', 'tecnologia'], asked }), players = people(1, 1, 2, 2, 3, 3), out = [];
  for (let round = 0; round < 6; round++) for (const game of Object.keys(GAMES)) {
    const before = [...asked], state = GAMES[game].create(m, players);
    if (!state) { out.push(game); continue; }
    const now = asked.slice(before.length);
    assert.ok(now.length > 0 && now.every((id) => !before.includes(id)), game);
    assert.equal(new Set(asked).size, asked.length);
    for (const p of players) { const mine = GAMES[game].solution(state, p.id).map((one) => one.question.q); assert.equal(new Set(mine).size, mine.length, `${game}: dos veces la misma`); }
  }
  assert.ok(out.length < 30);
});

test('de dónde salen: planetas de la partida, lo que nadie ha visto delante, y nada de lo ya usado', () => {
  const list = (o, mode = 'cielo', difficulty = 2, count = 999) => material(o).pick({ mode, difficulty, count }).map((q) => q.id), mates = { packIds: ['mates'] };
  assert.ok(material(mates).pick({ mode: 'cielo', difficulty: 2, count: 99 }).every((q) => q.packId === 'mates' && q.d === 2));
  const [ana, leo] = [ctx.createUser(), ctx.createUser()], ids = list(mates);
  ctx.services.questions.markSeen(ana.id, ids.slice(0, 5));
  ctx.services.questions.markSeen(leo.id, ids.slice(5, -3));
  assert.deepEqual(list({ ...mates, userIds: [ana.id, leo.id] }, 'cielo', 2, 3).sort(), ids.slice(-3).sort());
  const asked = [], m = material({ ...mates, asked }), [q] = m.pick({ mode: 'cielo', difficulty: 2, count: 1 });
  assert.deepEqual(asked, [], 'elegir no gasta');
  m.serve(q); m.serve(q);
  assert.deepEqual(asked, [q.id]);
  assert.ok(!m.pick({ mode: 'cielo', difficulty: 2, count: 999 }).some((other) => other.id === q.id));
});

test('A todo motor en Fácil: de los 26 planetas, menos los que el profe ha apagado', (t) => {
  const from = (difficulty) => new Set(material({ packIds: ['mates'] }).pick({ mode: 'motor', difficulty, count: 999 }).map((q) => q.packId));
  assert.equal(from(1).size, 26);
  assert.deepEqual([...from(2)], ['mates']);
  t.after(() => ctx.services.control.update(null, { packs: { lengua: true } }));
  ctx.services.control.update(null, { packs: { lengua: false } });
  assert.equal(from(1).has('lengua'), false);
  assert.equal(from(1).size, 25);
});

test('paquetes propios: valen de cualquier nivel si no hay bastantes, y se sigue con ellos aunque se apaguen a media partida', () => {
  const profe = ctx.createUser({ teacher: true }), pack = ctx.services.customPacks.create(profe.id, { name: 'Los ríos' });
  const add = (q) => ctx.services.customPacks.addQuestion(profe.id, pack.id, q);
  for (let i = 0; i < 6; i++) add({ d: 1 + (i % 3), t: 'truefalse', q: `El río número ${i} llega al mar.`, a: i % 2 === 0, x: '' });
  add({ d: 2, t: 'order', q: 'Ordena la lista de la clase', o: ['Uno', 'Dos', 'Tres'], x: '' });
  const m = material({ packIds: [`custom:${pack.id}`] }), found = m.pick({ mode: 'cielo', difficulty: 2, count: 9 });
  assert.deepEqual(found.map((q) => q.d).slice(0, 2), [2, 2]);
  assert.equal(found.length, 6);
  assert.ok(GAMES.cielo.create(m, people(2, 2)));
  assert.ok(GAMES.fila.create(m, people(1, 3)));
  assert.equal(GAMES.fila.create(material({ packIds: [`custom:${pack.id}`] }), people(2, 2, 2, 2)), null, 'tres tarjetas para cuatro');
  for (const id of ['luces', 'estrellas', 'caza']) assert.equal(GAMES[id].create(m, people(2, 2)), null, `${id}: el paquete no tiene de esas`);
});

test('tocar el mapa no entra en ningún minijuego, tampoco con Planeta Brújula solo', () => {
  assert.ok(all.some((q) => q.t === 'tap'));
  const m = material({ packIds: ['mapas'] });
  for (const mode of MODES) for (const level of LEVELS) {
    const list = m.pick({ mode, difficulty: level, count: 999 });
    assert.ok(!list.some((q) => q.t === 'tap'), `${mode} ${level}`);
    assert.ok(!all.filter((q) => q.t === 'tap').some((q) => fits(mode, q, level)), `${mode} ${level}: tampoco vale para el filtro`);
  }
});
