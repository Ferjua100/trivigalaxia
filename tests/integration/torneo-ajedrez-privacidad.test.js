// Torneo de ajedrez · LO QUE NO VIAJA (docs/TORNEO-AJEDREZ.md §9.2 y §16, «Privacidad»). Se busca en el TEXTO de lo que recibe cada conexión, no en la
// pantalla: un alumno y la pizarra no reciben puntos ajenos (salvo los de quienes van delante), ni nada de `host`, ni quién ha ganado la final antes de la
// ceremonia, ni el orden de las cuatro, ni a cuánto se quedó nadie; y los portátiles, el cuadro, no antes de que la pizarra acabe de enseñarlo.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { C2S, audit, createAndOpen, ok, playDay, startTourServer, until } from '../torneo-ajedrez-robot.js';

test('una clase de 19 de principio a fin: a cada cual, lo suyo y nada más', { timeout: 110_000 }, async () => {
  const kit = await startTourServer({ timings: { revealMs: 120 } });
  try {
    const profe = await kit.teacher(), gente = await kit.people(19), pizarra = await kit.boardOf(profe);
    const { id, code } = await createAndOpen(profe, { kind: 'class', mode: 'today', minutes: 5, help: true, title: '3.º B' });
    await ok(pizarra, C2S.board, { code });
    for (const who of gente) await ok(who, C2S.join, { code });
    await until(profe, (m) => m.tour.here === 19);
    await ok(profe, C2S.start);
    let k = 0;
    assert.equal(await playDay(kit, id, { result: () => ['w', 'draw', 'b', 'w', 'b', 'draw', 'w'][k++ % 7] }), 'ceremony');
    await until(pizarra, (m) => m.tour.phase === 'ceremony');
    assert.ok(audit(kit) > 300, 'todo lo recibido pasa leakProblems con su papel');
    const states = (who) => who.ws.messages.filter((m) => m.t === 'ct_state'), text = (who) => states(who).map((m) => JSON.stringify(m)).join('\n');
    // nada de `host` fuera del docente
    for (const who of [pizarra, ...gente]) for (const word of ['"host":', '"results"', '"flags"', '"missing"', '"undo"', '"cut"', '"own"', '"all":', '"today":', '"key":']) assert.equal(text(who).includes(word), false, `${who.role}: ${word}`);
    assert.ok(text(profe).includes('"cut"') && text(profe).includes('"results"'));
    // ni el orden, ni las suertes, ni la fuerza de los rivales, ni nada que diga quién va última
    for (const who of [pizarra, ...gente]) for (const word of ['"luck"', '"line"', '"seeds"', '"order"', '"report"', '"next":', '"perfect"', '"deep"', '"ahead":[{"half":0']) assert.equal(text(who).replace(/"why":"(deep|luck)"/g, '').includes(word), false, `${who.role}: ${word}`);      // `cup.why` sí puede decir qué deshizo el empate (§4.6)
    // los puntos: los suyos, y los de quienes van delante; la pizarra, ninguno más
    for (const m of states(pizarra)) assert.equal((JSON.stringify(m).match(/"half":/g) ?? []).length, m.tour.ahead.length);
    for (const who of gente) for (const m of states(who)) assert.ok((JSON.stringify(m).match(/"half":/g) ?? []).length <= m.tour.ahead.length + 1);
    // las mesas, sin quién ha ganado; la final, hasta la ceremonia
    for (const who of [pizarra, ...gente]) for (const m of states(who)) { assert.ok(m.tour.tables.every((x) => Object.keys(x).join() === 'n,white,black,state')); if (m.tour.phase !== 'ceremony') { assert.equal(m.tour.cup?.final.won ?? null, null); assert.equal(m.tour.champion, null); assert.equal(m.tour.medals, null); } }
    // el cuadro llega primero a la pizarra: mientras vuelan las caras, a los portátiles solo `reveal`
    const first = (who) => states(who).find((m) => m.tour.cup !== null), boardAt = first(pizarra).serverTime;
    assert.equal(states(pizarra).some((m) => m.tour.reveal), false);
    for (const who of gente) { assert.ok(states(who).some((m) => m.tour.reveal && m.tour.cup === null && m.you.cup === undefined && m.you.half === undefined && m.you.tied === undefined)); assert.ok(first(who).serverTime - boardAt >= 100, 'el cuadro, no antes de que la pizarra acabe de enseñarlo'); }
    // a quien ha empatado y no entra se le dice, solo en su portátil; a nadie del cuadro
    const cut = states(profe).findLast((m) => m.host.cut).host.cut, four = first(pizarra).tour.cup.semis.flatMap((g) => g.ids);
    for (const who of gente) { const tied = states(who).some((m) => m.you.tied); assert.equal(tied, cut.out.some((o) => o.id === who.id), `${who.username}: tied`); if (four.includes(who.id)) assert.equal(tied, false); }
    assert.equal(text(pizarra).includes('"tied"'), false);
    // lo que se dice al acabar una mesa: solo quien gana, y en tablas, las dos personas
    for (const m of states(pizarra)) for (const mo of m.tour.moments) assert.ok(['mate', 'pass', 'point', 'draw', 'best'].includes(mo.kind) && !/pierde|perdido|últim/i.test(mo.text));
    // lo mejor de la ronda: tres como mucho, y personas distintas
    const best = states(pizarra).filter((m) => m.tour.phase === 'between').map((m) => m.tour.moments.filter((x) => x.kind === 'best').map((x) => x.id));
    assert.ok(best.every((ids) => ids.length <= 3 && new Set(ids).size === ids.length));
    assert.deepEqual(kit.warnings, []);
  } finally { await kit.close(); }
});
