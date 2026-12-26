// Modo torneo: qué viaja y qué no (docs/TORNEO.md §8.2 a §8.4). Se lee TODO lo que recibe cada conexión en un torneo de veinticinco, campo a campo, y
// se mira que nadie se entere antes de tiempo de lo que aún no se puede decir, ni nunca de quién va peor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classroom, last, sleep, until } from '../torneo-aula.js';
import { assertNoTournamentLeaks } from '../torneo-kit.js';
import { C2S, S2C } from '../../shared/torneo/online.js';

const FACE = ['avatar', 'frame', 'title', 'guide'], keys = (value) => Object.keys(value);
const TOUR = ['code', 'kind', 'title', 'phase', 'phaseStartedAt', 'phaseEndsAt', 'locked', 'leg', 'minutes', 'paused', 'restart', 'host', 'past', 'ownLevel', 'hostId', 'config', 'plan', 'step', 'sky', 'duels', 'cups', 'scene', 'ending'];
const YOU = ['id', 'userId', 'role', 'status', 'duel', 'done', 'sky', 'cup', 'alive', 'pickFrom', 'picked', 'rivalsPicked', 'fan', 'extra', 'guess', 'host', 'prizes'];
/** Campo → los que lleva cada uno. Lo que no esté aquí hace fallar la prueba. */
const INNER = {
  'tour.leg': ['n', 'of'], 'tour.paused': ['by', 'at'], 'tour.restart': ['back', 'expected', 'resumesAt'], 'tour.host': ['name', 'here'], 'tour.past[]': ['shape', 'stage', 'colors', 'day'],
  'tour.plan': ['duels', 'cups'], 'tour.config': ['packs', 'difficulty', 'pace', 'rounds', 'questions', 'calm', 'surprises', 'cheers', 'fans', 'crowd', 'slowMentions'], 'tour.config.packs[]': ['id', 'name', 'emoji'],
  'tour.step': ['kind', 'n', 'of', 'name', 'special', 'draw'], 'tour.step.draw': ['cards', 'pick'], 'tour.sky': ['lights', 'points'], 'tour.duels[]': ['id', 'who', 'cup', 'passes', 'over', 'won', 'how'],
  'tour.cups[]': ['id', 'who', 'rounds', 'winner'], 'tour.cups[].rounds[]': ['name', 'duels'], 'tour.cups[].rounds[].duels[]': ['id', 'who', 'won'], 'tour.scene': ['id', 'i', 'of', 'page'],
  'tour.ending': ['crowdGoal', 'shape', 'stage', 'lights', 'colors', 'stars', 'cups', 'mentions'], 'tour.ending.cups[]': ['cup', 'who', 'rivals'], 'tour.ending.mentions[]': ['who', 'id', 'arg'],
  'you.duel': ['id', 'code', 'seats', 'met'], 'you.done[]': ['id', 'rivals', 'lights', 'theirs', 'won', 'tie', 'comeback', 'special', 'bridge'], 'you.done[].bridge': ['planks', 'goal'],
  'you.pickFrom[]': ['id', 'name', 'emoji', 'colors', 'style'], 'you.fan': ['cup', 'who', 'right'], 'you.extra': ['id', 'kind', 'question', 'left'], 'you.guess': ['options', 'picked'],
  'you.host': ['needsHelp', 'endsAt', 'until', 'suggest', 'shorterEndsAt', 'batches', 'fill', 'reportId'],
};
const OPAQUE = new Set(['you.duel.seats', 'you.extra.question', 'you.prizes', 'you.host.suggest', 'you.host.fill']);
const HOW = ['comeback', 'tie', 'all-lights', 'steady'];
function walk(value, path) {
  if (!value || typeof value !== 'object' || OPAQUE.has(path)) return;
  if (path === 'tour.duels[].how') { assert.ok(Object.entries(value).every(([id, how]) => /^t\d+$/.test(id) && HOW.includes(how)), JSON.stringify(value)); return; }
  if (Array.isArray(value)) { for (const one of value) walk(one, `${path}[]`); return; }
  const allowed = { tour: TOUR, you: YOU }[path] ?? INNER[path];
  assert.ok(allowed, `«${path}» no está en la lista: ${JSON.stringify(value).slice(0, 200)}`);
  assert.deepEqual(keys(value).filter((key) => !allowed.includes(key)), [], `sobra en «${path}»`);
  for (const [key, inner] of Object.entries(value)) walk(inner, `${path}.${key}`);
}
const OTHERS = {
  [S2C.people]: ['t', 'seq', 'people'], [S2C.ok]: ['t', 'rid'], [S2C.pulse]: ['t', 'seq', 'sky', 'left', 'live'], [S2C.moment]: ['t', 'kind', 'who', 'n'], [S2C.cheers]: null,
  [S2C.extra]: null, [S2C.watch]: null, [S2C.session]: ['t', 'on', 'room', 'invites', 'rid'],
};

const room25 = { room: null, tour: null, seen: [] };
test('todo lo que recibe cada conexión en un torneo de 25: solo los campos de §8.2', async (t) => {
  const room = await classroom(t, { people: 25, guests: 4, scale: 0.012, play: { right: (bot) => (Number(bot.t.slice(1)) + bot.done.size) % 4 !== 0 } });
  // de paso, la grada anima, adivina y contesta sus ratos
  for (const kid of room.kids) kid.ws.ws.on('message', (raw) => {
    const msg = JSON.parse(raw.toString());
    if (msg.t !== S2C.state) return;
    if (msg.you.guess && !msg.you.guess.picked) kid.ws.send({ t: C2S.guess, shape: msg.you.guess.options[0] });
    if (msg.tour.phase === 'fans') { const cup = msg.tour.cups[0], who = cup.rounds.at(-1)?.duels[0]?.won; if (who) kid.ws.send({ t: C2S.fan, cup: cup.id, who }); }
    if (msg.you.extra && kid.asked !== msg.you.extra.id) { kid.asked = msg.you.extra.id; kid.ws.send({ t: C2S.extra, id: msg.you.extra.id, answer: 0 }); }
  });
  await room.phase('finished', null, 90_000);
  await until(() => room.kids.every((kid) => last(kid).you.prizes), 'los premios');
  await sleep(100);
  Object.assign(room25, { room, tour: room.tour(), seen: room.all.map((who) => [who, who.ws.messages]) });
  const kinds = new Set();
  for (const [, messages] of room25.seen) {
    assertNoTournamentLeaks(messages);
    for (const msg of messages) {
      kinds.add(msg.t);
      if (msg.t === S2C.state) { assert.deepEqual(keys(msg).filter((key) => !['t', 'rid', 'now', 'seq', 'tour', 'you'].includes(key)), []); walk(msg.tour, 'tour'); walk(msg.you, 'you'); }
      else if (msg.t in OTHERS && OTHERS[msg.t]) assert.deepEqual(keys(msg).filter((key) => ![...OTHERS[msg.t], 'rid'].includes(key)), [], `sobra en ${msg.t}: ${JSON.stringify(msg).slice(0, 200)}`);
      if (msg.t === S2C.people) for (const one of msg.people) { assert.deepEqual(keys(one).sort(), ['equipped', 'guest', 'hello', 'here', 'id', 'name'], 'en clase, sin la cuenta de nadie'); assert.deepEqual(keys(one.equipped), FACE); }
    }
  }
  for (const type of [S2C.state, S2C.people, S2C.pulse, S2C.extra, S2C.moment, S2C.watch]) assert.ok(kinds.has(type), `ha llegado algún ${type}`);
});

test('nada antes de su hora: la solución, los dibujos, quién gana la copa y las menciones', () => {
  for (const [who, messages] of room25.seen) {
    let prev = null;
    for (const msg of messages) {
      if (msg.t !== S2C.state) continue;
      const { tour, you } = msg;
      if (!['ceremony', 'finished'].includes(tour.phase)) { assert.equal(tour.ending, null, `en «${tour.phase}» no hay final`); for (const cup of tour.cups ?? []) assert.equal(cup.winner, null); assert.equal(you.fan?.right ?? null, null); }
      if (tour.phase === 'ceremony') {
        const shown = new Set(tour.ending.cups.map(({ cup }) => cup));
        for (const cup of tour.cups) if (!shown.has(cup.id)) assert.equal(cup.winner, null, 'su copa aún no ha salido');
        for (const duel of tour.duels) if (!shown.has(duel.cup)) assert.deepEqual([duel.over, duel.won], [false, null], 'ni en la lista de duelos');
        if (tour.scene.id === 'telon') assert.deepEqual([tour.ending.shape, tour.ending.stage, tour.ending.stars], [null, null, []]);
        if (prev?.phase === 'ceremony') assert.ok(tour.ending.mentions.length >= prev.ending.mentions.length);
      }
      if (tour.phase !== 'finished') assert.equal(you.prizes, null);
      if (tour.phase !== 'lobby' && tour.phase !== 'finished') assert.equal(JSON.stringify(tour).includes('"shape":"') && tour.phase !== 'ceremony', false, `en «${tour.phase}» no se dice qué dibujo es`);
      if (you.extra) assert.ok(!('correctAnswer' in you.extra.question) && !('c' in you.extra.question), 'la pregunta de Cazaluces, sin solución');
      for (const duel of tour.duels) if (!duel.cup) assert.equal(duel.won, null, 'en clasificación no se dice quién gana cada duelo');
      assert.equal(you.role === 'host', you.host !== null, `la barra del profe es solo suya (${who.username})`);
      prev = tour;
    }
  }
});

test('de cada persona, solo lo suyo: sus luces, sus duelos y sus premios', () => {
  const { room, tour, seen } = room25;
  for (const [who, messages] of seen) for (const msg of messages) {
    if (msg.t !== S2C.state || who === room.host) continue;
    assert.equal(msg.you.id, who.t);
    for (const done of msg.you.done) assert.ok(!done.rivals.includes(who.t));
  }
  // el orden en que salen las copas y las menciones no dice nada: es al azar, no por luces
  const light = (id) => tour.people.get(id).sky, order = tour.ending.mentions.map(({ who }) => light(who));
  assert.notDeepEqual(order, [...order].sort((a, b) => b - a));
  assert.notDeepEqual(order, [...order].sort((a, b) => a - b));
});

test('los momentos no señalan nunca a quien falla: solo encender, remontar, empatar y pasar', () => {
  const kinds = new Set(room25.seen.flatMap(([, messages]) => messages).filter((msg) => msg.t === S2C.moment).map(({ kind }) => kind));
  assert.ok(kinds.size > 0);
  for (const kind of kinds) assert.ok(['last', 'tie', 'comeback', 'all-lights', 'bridge', 'round-light'].includes(kind), `momento «${kind}»`);
});
