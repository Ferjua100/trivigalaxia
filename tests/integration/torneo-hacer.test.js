// Poner el reloj y pagar DENTRO de un duelo (docs/TORNEO.md §4.2 y docs/HACER.md), en un móvil pequeño y con gestos de verdad: se contesta, se corrige, da
// su luz y el duelo sigue. Y la Gran Final no los lleva: allí todo son preguntas cortas, que se leen a la vez en la pizarra.
// Pide Playwright, como torneo-navegador.test.js; sin él se salta.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HAND_MADE } from '../hacer-kit.js';
import { abrir, OPTS } from '../navegador-kit.js';
import { ask, classroom, last, sleep, until } from '../torneo-aula.js';
import { DUEL_TIMINGS } from '../torneo-kit.js';
import { C2S, S2C } from '../../shared/torneo/online.js';

const PACKS = [{ id: 'alfa', handsQuestions: HAND_MADE }, { id: 'beta' }], [CLOCK, PAY] = HAND_MADE.map(({ id }) => id), HANDS = ['clock', 'pay'];

test('el reloj y las monedas en un duelo a 360×640: se ponen, dan su luz y el duelo sigue. En la Gran Final no salen', { ...OPTS, timeout: 240_000 }, async (t) => {
  const isHands = (room) => HANDS.includes(room.round.question.t);
  const room = await classroom(t, { people: 4, kind: 'friends', grades: [1, 1, 1, 1], scale: 0.05, start: false, server: { packs: PACKS, timings: { ...DUEL_TIMINGS, secondMs: 400 } },
    config: { difficulty: 1, surprises: false, pace: 'corto' }, play: { right: (bot, now) => (isHands(now) ? null : true) } }), { srv } = room;
  srv.tournaments.setTimings({ duel: { revealMs: { 1: 6000 }, revealMinMs: 60 } });
  // de las largas, solo una de estas dos: primero el reloj y, en cuanto ha salido, las monedas
  const { questions, packs } = srv.services, pick = questions.pickQuestions, asked = new Set();
  questions.pickQuestions = (o) => { if (!o.type) return pick(o); const id = o.type === 'clock' ? CLOCK : o.type === 'pay' ? PAY : null; return id && !asked.has(id) && !(o.type === 'pay' && !asked.has(CLOCK)) ? [packs.get('alfa').questions.find((q) => q.id === id)] : []; };
  const ana = await srv.registerUser({ grade: 1 }), page = await abrir(t, srv, ana, `#/torneo/${room.code}`, { width: 360, height: 640 }); if (!page) return;
  await page.waitForSelector('.tor-sala[data-screen=lobby]', { timeout: 20_000 });
  await room.start();

  const now = () => page.evaluate(async () => { const { roomClient: rc } = await import('/js/online/room-client.js'); const r = rc.room; return r?.mode === 'duel' ? { phase: r.phase, t: r.round?.question?.t, id: r.round?.question?.id, i: r.round?.index, paused: !!r.paused, answered: !!rc.you?.answered, light: r.results?.find(({ id }) => id === rc.you?.id)?.correct ?? null } : null; });
  const at = (minutes, r) => page.evaluate(([m, k]) => { const b = document.querySelector('.clk').getBoundingClientRect(), R = (b.width / 2) * (100 / 114) * k, a = (m / 60) * 2 * Math.PI; return { x: b.x + b.width / 2 + R * Math.sin(a), y: b.y + b.height / 2 - R * Math.cos(a) }; }, [minutes, r]);
  const cabe = async (what) => { const bad = await page.evaluate(() => { const out = []; if (document.documentElement.scrollHeight > innerHeight + 1) out.push(`se desplaza ${document.documentElement.scrollHeight - innerHeight}`); for (const e of document.querySelectorAll('.clk, .pay__tray, .pay-pile, .fmt__check')) { const b = e.getBoundingClientRect(); if (b.width && (b.left < -1 || b.right > innerWidth + 1 || b.bottom > innerHeight + 1 || b.top < 0)) out.push(`${e.className} ${Math.round(b.top)}-${Math.round(b.bottom)}`); } return out; }); assert.deepEqual(bad, [], what); };
  const pon = {
    async clock() {
      await page.locator('.clk').waitFor(); await cabe('el reloj');
      const drag = async (points) => { await page.mouse.move(points[0].x, points[0].y); await page.mouse.down(); for (const p of points.slice(1)) await page.mouse.move(p.x, p.y, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(150); };
      await drag([await at(0, 0.5), await at(14, 0.5), await at(26.5, 0.5)]);
      await drag(await Promise.all([0, 4, 8, 12, 16, 20].map((m) => at(m, 0.84))));
      assert.equal(await page.locator('.clk__slider--short').getAttribute('aria-valuenow'), '320');
    },
    async pay() { await page.locator('.pay-pile').first().waitFor(); await cabe('las monedas'); for (const v of [200, 100, 20, 20]) await page.locator(`.pay-pile[data-value="${v}"]`).click(); assert.equal(await page.locator('.pay__sum').innerText(), 'Llevas 3,40 €'); },
  };
  const done = {}; let key = null;
  await until(() => srv.tournaments.rooms.get(room.code).phase === 'duels', 'empiezan los duelos', 20_000);
  for (let n = 0; n < 1500 && !HANDS.every((one) => done[one]) && last(room.host).tour.phase !== 'finished'; n++) {
    const s = await now().catch(() => null);
    if (!s || s.paused) { await sleep(60); continue; }
    if (s.phase === 'reveal' && HANDS.includes(s.t) && !done[s.t]) {
      assert.equal(s.light, true, `${s.t}: bien`); asked.add(s.id);
      await page.waitForSelector('.hnd-say.is-ok', { timeout: 5000 }); await page.waitForTimeout(500);
      assert.equal(await page.locator('.tor-duelo').getByText(/puntos/i).count(), 0); await cabe(`${s.t}, corregido`);
      done[s.t] = true;
    }
    if (s.phase === 'reveal') await page.locator('[data-act=listo]:not([disabled])').click({ timeout: 300 }).catch(() => {});
    if (s.phase === 'question' && !s.answered && key !== `${s.id}:${s.i}`) {
      key = `${s.id}:${s.i}`;
      if (HANDS.includes(s.t)) { await pon[s.t](); await page.locator('.fmt__check').click(); } else await page.locator('.tor-duelo .answer:not(:disabled)').first().click({ timeout: 1500 }).catch(() => {});
    }
    await sleep(60);
  }
  assert.deepEqual(done, { clock: true, pay: true });
  assert.deepEqual(page.fallos, []);

  // lo demás, deprisa hasta la Gran Final: ni una larga
  srv.online.setTimings({ secondMs: 20 }); srv.tournaments.setTimings({ duel: { revealMs: { 1: 60 } } });
  await until(() => last(room.host).tour.phase === 'finished', 'acaba', 60_000);
  const finals = room.kids.flatMap((kid) => kid.ws.messages.filter((msg) => msg.t === 'room' && msg.room.mode === 'duel' && msg.room.duel?.finals && msg.room.round)).map((msg) => msg.room.round.question.t);
  assert.ok(finals.length > 0, 'se ha visto la Gran Final');
  assert.deepEqual([...new Set(finals)].filter((type) => !['multiple', 'truefalse'].includes(type)), []);
});
