// Clásicos · cuatro personas de verdad, cada una en su navegador, contra el servidor de verdad (docs/CLASICOS.md §17.4 y §17.5). Lo usa
// tests/integration/clasicos-cuatro-navegador.test.js.
//
//   sala(t, { n, sizes, timings, config }) → { srv, code(), room(), pages, people, … }     servidor, cuentas y una pestaña por persona
//     abre({ config, starter })     Nora crea la sala, los demás entran con el código (todo con el ratón) y se reparte
//     turno({ right })              quien tenga el turno juega DESDE SU PANTALLA: toca su carta, el mazo, el color, el teclado de números…
//     pon({ hands, top, turn })     deja la mesa en una situación (sin perder ninguna carta: siguen siendo 108) y se la cuenta a todos
//     reinicia()                    apaga el servidor y lo enciende con la misma base y en el mismo puerto
//     cable()                       repasa TODO lo que ha llegado a cada pestaña por el WebSocket: nada que no sea suyo. @returns cuántos mensajes
//     foto(nombre, quién?)          con FOTOS=<carpeta>, una captura de cada pestaña (ESCALA=2, al doble de detalle)
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import * as R from '../shared/clasicos/cartas.js';
import { S2C } from '../shared/clasicos/online.js';
import { leakProblems, roomProblems, sizeProblem } from './clasicos-forma.js';
import { startTableServer } from './mesas-kit.js';

const ROOT = new URL('../', import.meta.url).pathname;
let chromium = null;
for (const dir of [process.env.PLAYWRIGHT_DIR && path.join(process.env.PLAYWRIGHT_DIR, '/'), ROOT]) try { chromium ??= dir && createRequire(dir)('playwright').chromium; } catch { /* no está aquí */ }
export const OPTS = { skip: !chromium && 'sin Playwright', timeout: 170_000 };
export const SIZES = [{ width: 390, height: 844 }, { width: 1366, height: 768 }, { width: 820, height: 1180 }, { width: 360, height: 640 }];
const WHO = [['Nora', 'michi', 3], ['Leo', 'lumi', 4], ['Vega', 'pompa', 1], ['Hugo', 'bolt', 6]];
/** Una carta escrita: `r7.1`, `wwild.2`, `w+4.1`. Fuera de un `tb_room`, por el cable no va ninguna. */
const CARD = /"(?:[rygb](?:\d|skip|turn|\+2)|w(?:wild|\+4))\.\d"/, SECRETS = /"(?:guilty|trick|result|calcLevel|ops|hands)"/;

export async function sala(t, { n = 4, sizes = SIZES, timings = {}, motion = 'no-preference', seen = true, settings = [] } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'tg-cuatro-')), port = Number(process.env.PUERTO ?? 0), servers = [];
  const s = { srv: null, pages: [], people: [], seen: new Map(), n: 0 };
  const start = async (at) => {
    s.srv = await startTableServer({ classics: 'real', timings, config: { DATA_DIR: dir, PORT: at } });
    servers.push(s.srv);
    // con qué partida se escribió cada mensaje: es con lo que se compara luego lo que ha llegado
    const { views } = s.srv.hub, { roomFor } = views;
    views.roomFor = (room, member, shared) => { const msg = roomFor(room, member, shared); if (room.engine) s.seen.set(`${room.code}:${msg.seq}:${member.id}`, room.engine.t.state); return msg; };
  };
  await start(port);
  const at = Number(new URL(s.srv.url).port);
  const browser = await chromium.launch().catch(() => null);
  t.after(async () => { await browser?.close(); for (const one of servers) await one.close(); rmSync(dir, { recursive: true, force: true }); });
  if (!browser) { t.skip('Playwright no tiene navegador'); return null; }

  for (let i = 0; i < n; i++) {
    const [name, avatar, grade] = WHO[i], who = await s.srv.registerUser({ username: name, avatar, grade });
    s.people.push(who);
    s.srv.db.prepare("UPDATE users SET flags = json_set(COALESCE(flags, '{}'), '$.tutorialDone', json('true'), '$.onlineIntroSeen', json('true'), '$.classicsCardsSeen', json(?), '$.classicsCalcSeen', json(?)) WHERE id = ?").run(String(seen), String(seen), who.id);
    if (settings[i]) s.srv.services.users.updateSettings(who.id, settings[i]);
    const context = await browser.newContext({ viewport: sizes[i % sizes.length], reducedMotion: motion, serviceWorkers: 'block', deviceScaleFactor: Number(process.env.ESCALA ?? 1) });
    await context.addCookies([...who.client.cookies].map(([key, value]) => ({ name: key, value, url: s.srv.url })));
    const page = await context.newPage();
    Object.assign(page, { fallos: [], cable: [], quien: name, context: () => context });
    page.on('pageerror', (e) => page.fallos.push(`${name}: ${e.message}`));
    page.on('websocket', (ws) => ws.on('framereceived', ({ payload }) => page.cable.push(String(payload))));
    s.pages.push(page);
  }
  for (let i = 0; i < n; i++) for (let k = i + 1; k < n; k++) s.srv.befriend(s.people[i], s.people[k]);
  await Promise.all(s.pages.map((page) => page.goto(`${s.srv.url}/#/clasicos`)));

  s.code = null;
  s.room = () => s.srv.room(s.code);
  s.member = (i) => [...s.room().members.values()].find((m) => m.userId === s.people[i].id && !m.left);
  s.pageOf = (seat) => s.pages[s.people.findIndex((who) => who.id === [...s.room().members.values()].find((m) => m.seat === seat && !m.left)?.userId)];
  s.state = () => s.room().engine.t.state;
  s.clock = () => s.room().engine?.t.clock ?? null;
  s.foto = async (name, only = s.pages) => { if (process.env.FOTOS) for (const page of [only].flat()) await page.screenshot({ path: path.join(process.env.FOTOS, `${name}-${page.quien.toLowerCase()}.png`) }).catch(() => {}); };
  s.ver = (page, sel, o = {}) => page.waitForSelector(sel, { timeout: 15_000, ...o });
  s.toca = (page, sel) => page.locator(sel).first().click({ timeout: 15_000 });

  /** Nora crea, los demás escriben el código y se reparte. */
  s.abre = async ({ config = {}, starter = 0, photo = null } = {}) => {
    const [nora, ...rest] = s.pages;
    await s.toca(nora, '.cla-hero [data-act=crear], .cla-hero__b > .btn'); await s.ver(nora, '.cla-crear');
    if (config.calc) await nora.locator('.cla-crear button, .cla-crear label', { hasText: 'Con cálculo' }).first().click({ timeout: 15_000 });
    await s.toca(nora, '.cla-crear .cla-pie .btn'); await s.ver(nora, '.cla-espera');
    s.code = (await nora.locator('.cla-letras').first().innerText()).replace(/\s/g, '');
    for (const page of rest) {
      await page.evaluate(() => { location.hash = '#/unirse'; });
      await page.locator('.code-input__cell').first().click({ timeout: 15_000 }); await page.keyboard.type(s.code);
      await page.locator('.btn', { hasText: 'Sentarme' }).click({ timeout: 15_000 }); await s.ver(page, '.cla-espera');
    }
    const extra = Object.fromEntries(Object.entries(config).filter(([key]) => key !== 'calc'));
    if (Object.keys(extra).length) s.srv.hub.configure(s.room(), extra);
    assert.equal(s.room().config.calc, Boolean(config.calc));
    if (photo) { await nora.waitForTimeout(400); await s.foto(photo); }
    const { startWith } = s.srv.hub;
    s.srv.hub.startWith = (room, players) => startWith(room, players, starter);
    await nora.locator('.cla-espera .btn', { hasText: 'Repartir' }).click({ timeout: 15_000 });
    await Promise.all(s.pages.map((page) => s.ver(page, '.cla-mesa .cme:not(.is-empty)')));
    s.srv.hub.startWith = startWith;
  };

  /** Deja las cartas como haga falta. `hands`: { asiento: [cartas] }; lo que sobre vuelve al mazo. */
  s.pon = ({ hands = {}, top = null, turn = 0, deckTop = [], dir = 1 }) => {
    const room = s.room(), { state } = room.engine.t, { r } = state, wanted = new Set([...Object.values(hands).flat(), ...deckTop, ...(top ? [top] : [])]);
    const free = [...r.deck, ...r.pile, ...r.hands.flat()].filter((id) => !wanted.has(id));
    const all = r.hands.map((hand, seat) => hands[seat] ?? Array.from({ length: hand.length }, () => free.splice(free.findIndex((id) => R.card(id).number !== null), 1)[0]));
    const pile = [top ?? free.splice(free.findIndex((id) => R.card(id).number !== null), 1)[0]], next = { ...r, hands: all, pile, deck: [...free, ...deckTop], color: R.card(pile[0]).color, turn, dir, phase: 'play', drawn: null, solving: null, doubt: null, debt: null, called: r.called.map(() => false), late: [] };
    const cards = [...next.deck, ...next.pile, ...next.hands.flat()];
    assert.equal(new Set(cards).size, 108); assert.equal(cards.length, 108);
    assert.equal(state.config.calc, false, 'pon() es para la normal: en cálculo cada carta lleva su operación');
    room.engine.t.state = { ...state, r: next }; room.engine.t.windows = {};
    Object.assign(room.engine.t.clock, { seat: turn, kind: 'play', ms: 20_000, endsAt: Date.now() + 20_000 });
    room.seq += 1; room.turnSeq += 1;
    s.srv.hub.broadcastRoom(room); s.srv.hub.schedule(room);
  };

  /**
   * Un toque de ratón de verdad en algo que puede estar moviéndose (el mazo brilla, las cartas suben): se busca un punto suyo que no tape nadie.
   * Si no hay ninguno en 9 s, es que ahí no se puede tocar, y falla.
   */
  s.pulsa = async (page, sel) => {
    await page.waitForSelector(sel, { state: 'attached', timeout: 15_000 });
    for (let i = 0; i < 90; i++) {
      const at = await page.evaluate((q) => {
        for (const el of document.querySelectorAll(q)) {
          const b = el.getBoundingClientRect();
          for (const [x, y] of [[0.5, 0.5], [0.2, 0.2], [0.15, 0.5], [0.8, 0.3], [0.3, 0.8]]) { const p = { x: b.left + b.width * x, y: b.top + b.height * y }, hit = document.elementFromPoint(p.x, p.y); if (hit && el.contains(hit)) return p; }
        }
        return null;
      }, sel);
      if (at) { await page.mouse.click(at.x, at.y); return; }
      await page.waitForTimeout(100);
    }
    assert.fail(`${page.quien}: no se puede tocar ${sel}`);
  };
  s.carta = (page, id) => s.pulsa(page, `.cme__carta[data-card="${id}"]`);
  s.teclea = async (page, value) => { for (const d of String(value)) await s.pulsa(page, `.cmp-calc .cmp-tecla[data-k="${d}"]`); await s.pulsa(page, '.cmp-calc .cmp-tecla[data-k=ok]'); };
  /** Espera a que cambie el turno (o la partida). */
  s.sigue = async (seq, ms = 9000) => { for (let i = 0; i < ms / 20; i++) { const room = s.room(); if (!room || room.turnSeq !== seq || room.phase !== 'playing') return true; await new Promise((ok) => { setTimeout(ok, 20); }); } return false; };
  s.turno = async ({ right = true, avoid = [], call = true } = {}) => {
    const clock = s.clock(), room = s.room(), seq = room.turnSeq, { seat } = clock;
    if (seat === null) { await s.sigue(seq, 20_000); return; }
    const page = s.pageOf(seat), { r, ops } = s.state();
    await page.waitForFunction(async (want) => { const { tables } = await import('/js/online/tables-client.js'); return tables.room?.turnSeq === want; }, seq, { timeout: 9000 });
    if (r.phase === 'solve') {
      await s.ver(page, '.cmp-calc.is-calcula');
      const { result } = ops[r.solving.card];
      await s.teclea(page, right ? result : result + 1);
    } else if (r.phase === 'doubt') { await s.pulsa(page, `.cmp-duda__b[data-act=${right ? 'si' : 'no'}]`); } else if (r.phase === 'color') await s.pulsa(page, `.cmp-color__b[data-color=${R.bestColor(r, seat)}]`);
    else {
      const can = R.playable(r, seat).filter((id) => !avoid.some((sign) => id.includes(sign)));
      if (call && r.hands[seat].length === 2 && can.length && r.phase === 'play') { await s.pulsa(page, '[data-act=ultima]'); await page.waitForTimeout(120); }
      if (r.phase === 'drawn') await s.pulsa(page, can.length ? '[data-act=echarla]' : '[data-act=quedarla]');
      else if (can.length) {
        // como una persona: hasta que la mesa no acaba de moverse y la carta se ilumina, no se toca (con dos, un cambio de sentido devuelve el turno al momento)
        await page.waitForFunction(({ id, n }) => document.querySelectorAll('.cme__carta').length === n && /, vale$|elegida/.test(document.querySelector(`.cme__carta[data-card="${id}"]`)?.getAttribute('aria-label') ?? ''), { id: can[0], n: r.hands[seat].length }, { timeout: 9000 });
        await s.carta(page, can[0]);
      } else {
        // y el mazo, igual: cuando la mesa ya enseña esta mano y pide robar
        await page.waitForFunction((n) => document.querySelectorAll('.cme__carta').length === n && document.querySelector('.cme__mazo.is-glow:not([aria-disabled=true])'), r.hands[seat].length, { timeout: 9000 });
        await s.pulsa(page, '.cme__mazo');
      }
      const card = can[0] && R.card(can[0]);
      if (card?.wild && r.hands[seat].length > 1) { await s.ver(page, '.cmp-color__b'); await s.pulsa(page, `.cmp-color__b[data-color=${R.bestColor(r, seat)}]`); }
    }
    assert.ok(await s.sigue(seq), `${page.quien} ha jugado desde su pantalla y la mesa no se ha enterado (${r.phase})`);
  };
  s.juega = async (turns, opts) => { for (let k = 0; k < turns && s.room()?.phase === 'playing'; k++) await s.turno(opts); };
  s.hasta = async (where, { max = 400, ...opts } = {}) => { let k = 0; for (; k < max && s.room()?.phase === 'playing' && !where(s.state(), s.room()); k++) await s.turno(opts); assert.ok(s.room().phase !== 'playing' || where(s.state(), s.room()), 'no ha llegado a pasar'); return k; };

  s.reinicia = async () => { await s.srv.stop(); assert.deepEqual(s.srv.warnings, []); await start(at); };
  /** Todo lo que ha salido por el cable, mensaje a mensaje. */
  s.cable = () => {
    let looked = 0;
    for (const page of s.pages) for (const raw of page.cable.splice(0)) {
      const msg = JSON.parse(raw);
      looked += 1;
      if (msg.t !== S2C.room) { if (msg.t !== S2C.did) assert.doesNotMatch(raw, SECRETS, `${page.quien}: ${raw.slice(0, 300)}`); assert.doesNotMatch(raw, CARD, `${page.quien}: ${raw.slice(0, 300)}`); continue; }
      assert.deepEqual(roomProblems(msg), [], page.quien);
      assert.equal(sizeProblem(msg), null);
      if (!msg.state) continue;
      const state = s.seen.get(`${msg.code}:${msg.seq}:${msg.you.id}`);
      assert.ok(state, 'un tb_room que no ha escrito el servidor');
      assert.deepEqual(leakProblems(msg, state, msg.you.seat), [], `${page.quien}, seq ${msg.seq}`);
    }
    return looked;
  };
  s.bien = () => { for (const page of s.pages) assert.deepEqual(page.fallos, []); assert.deepEqual(s.srv.warnings, []); };
  return s;
}
