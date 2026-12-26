// Lecciones y retos de ajedrez (content/ajedrez/): todo se puede resolver, y solo como se dice. docs/AJEDREZ.md §13.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyMove, legalMoves, parseFen, VALUES } from '../../shared/clasicos/ajedrez/reglas.js';
import { hintsOf, isMate, isStalemate, openStep, solves, STEP_KINDS, tryStep } from '../../shared/clasicos/ajedrez/aprender.js';

const read = (file) => JSON.parse(readFileSync(new URL(`../../content/ajedrez/${file}`, import.meta.url)));
const book = read('lecciones.json'), retos = read('retos.json');
const steps = book.lessons.flatMap((lesson) => lesson.steps);
const asStep = (kind, reto) => ({ ...reto, kind });
const nameOf = (move) => move.from + move.to + (move.promo ?? '');
const good = (step) => { const open = openStep(step); return legalMoves(open.pos).filter((move) => tryStep(step, open, move).status === 'done'); };
const text = (value, most, what) => { assert.equal(typeof value, 'string', what); assert.ok(value.trim().length > 1 && value.length <= most, `${what}: ${value.length}`); assert.equal(value, value.trim(), what); };

test('la forma: 12 lecciones de 3 o 4 pasos, 30 y 30 retos, ids sin repetir y textos cortos', () => {
  assert.deepEqual([book.lessons.length, retos.mate.length, retos.cometela.length], [12, 30, 30]);
  const ids = [...book.lessons.map((one) => one.id), ...steps.map((one) => one.id), ...retos.mate.map((one) => one.id), ...retos.cometela.map((one) => one.id)];
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids) assert.match(id, /^[a-z0-9-]{2,20}$/);
  for (const lesson of book.lessons) {
    assert.ok(book.groups.some((group) => group.id === lesson.group)); assert.match(lesson.piece, /^[PNBRQK]$/);
    text(lesson.title, 20, lesson.id); text(lesson.phrase, 45, lesson.id); assert.ok([3, 4].includes(lesson.steps.length));
  }
  for (const step of steps) {
    assert.ok(STEP_KINDS.includes(step.kind)); text(step.title, 26, step.id); text(step.text, 95, step.id); text(step.done, 80, step.id);
    for (const more of [step.else, ...Object.values(step.oops ?? {})]) if (more !== undefined) text(more, 85, step.id);
  }
  for (const reto of [...retos.mate, ...retos.cometela]) { text(reto.title, 24, reto.id); text(reto.done, 80, reto.id); }
  const boards = [...retos.mate, ...retos.cometela].map((reto) => reto.fen.split(' ').slice(0, 2).join(' '));
  assert.equal(new Set(boards).size, 60, 'ninguna posición repetida');
});

test('cada paso se puede resolver, en las jugadas que dice, y la pista lleva al final', () => {
  for (const step of steps) {
    if (step.kind === 'quiz') { assert.ok(step.options.length >= 2 && step.options[step.right]); assert.ok(step.else); assert.ok(solves(step, [step.right])); assert.ok(!solves(step, [(step.right + 1) % step.options.length])); openStep(step); continue; }
    if (step.kind === 'move') {
      assert.deepEqual(good(step).map(nameOf).sort(), [...step.valen].sort(), step.id);
      const { pos } = openStep(step); if (legalMoves(pos).length > step.valen.length) assert.ok(step.else, `${step.id}: falta qué decir si se hace otra cosa`);
    }
    let state = openStep(step), status = 'go'; const answers = [];
    while (status === 'go') {
      const hint = hintsOf(step, state); assert.ok(hint, step.id);
      const answer = { ...hint, promo: null }, tried = [answer, ...'qrbn'].map((one) => (typeof one === 'string' ? { ...hint, promo: one } : one)).find((one) => ['done', 'go'].includes(tryStep(step, state, one).status));
      assert.ok(tried, step.id); answers.push(tried); ({ state, status } = tryStep(step, state, tried));
    }
    assert.equal(status, 'done', step.id); assert.ok(solves(step, answers), step.id);
    if (step.kind === 'stars') assert.equal(answers.length, step.max, `${step.id}: el camino más corto`);
    if (step.kind === 'take' || step.kind === 'mate') assert.equal(new Set(good(step).map((move) => move.from + move.to)).size, 1, step.id);
  }
});

test('mate en una: una sola jugada, o la misma coronando dama o torre; con los dos reyes', () => {
  for (const reto of retos.mate) {
    const step = asStep('mate', reto), { pos } = openStep(step), all = good(step);
    assert.equal(parseFen(reto.fen).problem, null, reto.id);
    assert.equal(new Set(all.map((move) => move.from + move.to)).size, 1, `${reto.id}: ${all.map(nameOf)}`);
    for (const move of legalMoves(pos)) {
      const next = applyMove(pos, move), out = tryStep(step, openStep(step), move);
      assert.equal(out.status, isMate(next) ? 'done' : 'again', `${reto.id} ${nameOf(move)}`);
      if (out.why) assert.ok(out.why.text.length > 10 && (out.why.code === 'quiet' || out.why.code === 'stalemate' || out.why.squares.length));
    }
  }
});

test('cómetela: varias a tiro, una sola sin peligro, y con las demás no se gana nada', () => {
  const worth = (piece) => VALUES[piece.toLowerCase()] ?? 0;
  for (const reto of retos.cometela) {
    const step = asStep('take', reto), { pos } = openStep(step), all = good(step), takes = legalMoves(pos).filter((move) => move.take);
    assert.equal(parseFen(reto.fen).problem, null, reto.id);
    assert.equal(all.length, 1, `${reto.id}: ${all.map(nameOf)}`); assert.ok(takes.length >= 2, reto.id);
    assert.ok(worth(all[0].take) >= 3, `${reto.id}: lo bueno vale la pena`);
    for (const move of takes) if (nameOf(move) !== nameOf(all[0])) assert.ok(worth(move.take) <= worth(move.piece), `${reto.id} ${nameOf(move)}: comerla también sale a cuenta`);
    const next = applyMove(pos, all[0]), replies = legalMoves(next);
    assert.ok(replies.every((move) => !move.take), `${reto.id}: después no te comen nada`);
    assert.ok(replies.every((move) => !isMate(applyMove(next, move))), `${reto.id}: ni te dan mate`);
    assert.ok(!legalMoves(pos).some((move) => isMate(applyMove(pos, move))), `${reto.id}: no había un mate mejor`);
  }
});

test('los tres finales que se explican: mate, ahogado y nada', () => {
  const step = steps.find((one) => one.id === 'mate-2'), open = openStep(step);
  assert.equal(tryStep(step, open, { from: 'g2', to: 'g7' }).status, 'done');
  const drawn = tryStep(step, open, { from: 'g2', to: 'g6' });
  assert.equal(drawn.status, 'again'); assert.equal(drawn.why.code, 'stalemate'); assert.match(drawn.why.text, /^¡Cuidado!/); assert.ok(isStalemate(drawn.end));
  assert.equal(tryStep(step, open, { from: 'g2', to: 'a1' }).status, 'no');
});

test('lo que llega de fuera no rompe nada ni cuela un premio', () => {
  const mate = asStep('mate', retos.mate[0]);
  for (const junk of [null, undefined, '', 'd1d8', {}, [], [null], [undefined], [{}], [[]], ['d1d8'], [{ from: 'd1' }], [{ from: 'd1', to: 'd8' }, { from: 'd1', to: 'd8' }], [{ from: 'z9', to: 'd8' }], [{ from: {}, to: [] }], [1], [{ from: 'd1', to: 'd7' }]]) assert.equal(solves(mate, junk), false, JSON.stringify(junk));
  assert.ok(solves(mate, [{ from: 'd1', to: 'd8', promo: null }]));
  const stars = steps.find((one) => one.id === 'torre-2');
  assert.equal(solves(stars, [{ from: 'd4', to: 'd7' }]), false, 'a medias no vale');
  assert.equal(solves(stars, Array(500).fill({ from: 'd4', to: 'd7' })), false);
  const only = steps.find((one) => one.id === 'torre-3');
  assert.equal(tryStep(only, openStep(only), { from: 'a3', to: 'a4' }).why.code, 'only');
});

test('con estrellas, la pista nunca lleva a fallar: o se llega con las jugadas que quedan, o dice que hay que empezar otra vez', () => {
  let dead = 0;
  for (const step of steps.filter((one) => one.kind === 'stars')) {
    const open = openStep(step);
    for (const move of legalMoves(open.pos)) {
      let { status, state } = tryStep(step, open, move);                    // cualquier primera jugada, también las que no cogen nada
      while (status === 'go') {
        const hint = hintsOf(step, state);
        if (!hint) { dead += 1; break; }
        const next = [null, 'q'].map((promo) => tryStep(step, state, { ...hint, promo })).find((one) => one.status !== 'no');
        assert.notEqual(next.status, 'again', `${step.id}: tras ${nameOf(move)}, la pista ${hint.from}${hint.to} acaba en «¡Casi!»`);
        ({ status, state } = next);
      }
    }
  }
  assert.ok(dead > 0, 'hay caminos sin salida, y se reconocen');
});
