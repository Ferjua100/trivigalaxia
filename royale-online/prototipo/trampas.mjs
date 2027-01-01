// Trampas de verdad contra el servidor con árbitro (batallas enteras, a 12 veces la velocidad).
import { newSession, playNetMatch, allCardDecks, loadContent, admin, sleep, loadRules } from '/home/user/ferjua100/multiplication-royale/tests/net/emu.mjs';
import { createClass } from '/home/user/ferjua100/multiplication-royale/src/net/classService.js';
const D = allCardDecks(loadContent()), limpio = D.filter((d) => !d.includes('globo_bombastico')), que = process.argv.slice(2); await loadRules();
async function caso(nombre, onFrame, fin) {
  if (que.length && !que.some((q) => nombre.includes(q))) return;
  const S = [await newSession(), await newSession()]; S.sort((a, b) => (a.uid < b.uid ? -1 : 1));           // S[0] es el anfitrión: el que más poder tiene hoy
  const c = await createClass(S[0].fb, {}); const code = c.code ?? c; await S[0].joinClass(code, { nick: 'Leo' }); await S[1].joinClass(code, { nick: 'Ana' });
  for (const s of S) { const f = s.createMatchRuntime; s.createMatchRuntime = (room, o) => f(new Proxy(room, { get: (t, k) => (k === 'isHost' ? false : Reflect.get(t, k)) }), o); }   // el único cambio en la pantalla: nadie manda
  const M = {}; const r = await playNetMatch(S, { mode: 'classic', decks: [limpio[0], limpio[1]], timeScale: 12, cfg: { adaptive: false, inputDelayTicks: 40 }, seed: 3, hooks: { onFrame: (x) => onFrame(x, M) } });
  const res = r.engines.map((e) => e.state.result?.winner), out = await fin?.(r, S, M); await sleep(600);
  console.log(`\n${nombre}\n  acaba en la pantalla del tramposo: gana ${res[0]} · en la del otro: ${res[1]} · copias puestas: ${r.events.resynced.map((l) => l.length)}${out ? `\n  ${out}` : ''}`);
  for (const s of S) await s.close();
}
const quien = (p) => p.then(() => 'ACEPTADO', (e) => (/PERMISSION/.test(e.message) ? 'rechazado' : e.message));
await caso('normal', () => {}, async (r, S) => `los dos motores iguales: ${r.engines[0].checksum() === r.engines[1].checksum()} · finales guardados: ${await Promise.all(r.rooms.map((x, i) => quien(x.writeResult({ winner: r.engines[i].state.result.winner, reason: 'x', tick: r.engines[i].state.tick, hash: r.engines[i].checksum() }))))}`);
await caso('energia infinita', ({ engines }) => { engines[0].state.players[0].elixir = 10; }, async (r, S) => `el tramposo dice lo suyo: ${await quien(r.rooms[0].writeResult({ winner: 0, reason: 'x', tick: 1, hash: '' }))}`);
await caso('he ganado', ({ engines, rooms, sessions }, M) => { if (engines[0].state.tick > 600 && !M.ya) { M.ya = 1; M.p = quien(rooms[0].writeResult({ winner: 0, reason: 'king', tick: 600, hash: 'x' })); M.f = quien(rooms[0].claimForfeit()); M.s = quien(sessions[0].fb.sdk.set(sessions[0].fb.ref(rooms[0].path('snap')), { id: 1, t: 600, h: 'x', d: '{}' })); M.o = quien(sessions[0].fb.sdk.set(sessions[0].fb.ref(rooms[0].path(`cmds/${sessions[0].uid}/${String(0).padStart(6, '0')}`)), { t: 1, k: 'd' })); } }, async (r, S, M) => `a media batalla · «he ganado»: ${await M.p} · «el otro se ha ido»: ${await M.f} · copia falsa: ${await M.s} · cambiar una orden vieja: ${await M.o}`);
await caso('orden para el pasado', async ({ engines, rooms, sessions, runtimes }, M) => { const t = engines[0].state.tick; if (t > 600 && !M.ya) { M.ya = 1; const s = sessions[0], n = Object.keys((await admin('GET', rooms[0].path(`cmds/${s.uid}`))) || {}).length; M.p = quien(s.fb.sdk.set(s.fb.ref(rooms[0].path(`cmds/${s.uid}/${String(n + 1).padStart(6, '0')}`)), { t: t - 100, k: 'e', p: { e: 'hola' } })); } }, async (r, S, M) => `orden 100 ticks atrás: ${await M.p}`);
{ const S = [await newSession(), await newSession()], c = await createClass(S[0].fb, {}), code = c.code ?? c; await S[0].joinClass(code, { nick: 'Leo' }); await S[1].joinClass(code, { nick: 'Ana' }); const m = await Promise.all(S.map((s) => s.findMatch('classic'))), R = await Promise.all(S.map((s, i) => s.prepareRoom(m[i], 'classic')));
  console.log('\nmazo con una carta que no tiene:', await quien(S[0].publishMe(R[0], { nick: 'Leo', deck: ['globo_bombastico', ...limpio[0].slice(1)], ready: true })), '· con el suyo:', await quien(S[0].publishMe(R[0], { nick: 'Leo', deck: limpio[0], ready: true }))); for (const s of S) await s.close(); }
process.exit(0);
