// La mesa de «Dibuja y adivina» en un navegador de verdad, sin servidor: la mesa es la de verdad (views/dibuja/mesa.js) y lo que ve cada pantalla sale de las reglas de
// verdad (viewOf). De mentira solo es la conexión. Lo usan dibuja-mesa-navegador.test.js y quien quiera hacerle fotos.
//
//   const nav = await abrirNavegador()                  null si no hay Playwright · nav.pagina({ width, height, touch, clase }) → { page, fallos, context } · nav.cerrar()
//   En la página, `window.kit`:
//     partida({ … }) → { s, people }                    una partida por equipos en el punto que se diga
//     sala(p, quién, { left, room }) → tb_room          lo que ve esa persona
//     montar(room, { logs }) → mesa                     la monta. `logs`: { 'n.asiento': registro } lo que hay ya dibujado
//     llega(room) · tinta(id, at, d) · mandado · jugadas · contesta(jugada) → lo que contesta el servidor · corta(sí)
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), sleep = (ms) => new Promise((ok) => { setTimeout(ok, ms); });
const CSS = ['tokens', 'base', 'components', 'views/sala', 'views/clasicos', 'views/clasicos-sala', 'views/dibuja-lienzo', 'views/dibuja-arte', 'views/dibuja', 'views/dibuja-fuera', 'views/dibuja-profe'].map((c) => `<link rel="stylesheet" href="/css/${c}.css">`).join('') + '<link rel="stylesheet" href="/js/art/art.css">';
const PAGE = (clase) => `<!doctype html><html lang="es" class="${clase}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mesa</title>${CSS}</head><body><div id="app"><main id="view"></main></div><div id="overlay-root"></div><script type="module" src="/mesa-kit.js"></script></body></html>`;

/** Corre en la página. */
const DENTRO = `
import { defaultConfig, TYPE_IDS } from '/shared/clasicos/dibuja/opciones.js';
import { newGame, viewOf } from '/shared/clasicos/dibuja/reglas.js';
import { WIRE } from '/shared/clasicos/dibuja/tinta.js';
import { mountDibuja } from '/js/views/dibuja/mesa.js';
const G = (name, avatar, k) => ({ name, avatar, k }), GENTE = [G('NORA', 'michi', 0), G('VEGA', 'unicornio', 1), G('LEO', 'rayo', 0), G('HUGO', 'dino', 1), G('ALMA', 'panda', 0), G('IKER', 'pirata', 1), G('OMAR', 'pompa', 2), G('DUNA', 'coco', 2), G('IRIS', 'nube', 2), G('BRUNO', 'zip', 3), G('ELSA', 'kira', 3), G('SARA', 'lumi', 3)];
const oyen = new Map(), estados = new Set();
let logs = {}, seq = 1, viva = null, conectada = true;
const di = (type, msg) => { for (const fn of [...(oyen.get(type) ?? [])]) fn(msg); };
const ws = {
  get connected() { return conectada; },
  on(type, fn) { if (!oyen.has(type)) oyen.set(type, new Set()); oyen.get(type).add(fn); return () => oyen.get(type).delete(fn); },
  onStatus(fn) { estados.add(fn); return () => estados.delete(fn); },
  send(type, data) {
    if (!conectada) return false;
    kit.mandado.push({ type, ...data, t: performance.now() });
    if (type === WIRE.get) setTimeout(() => di(WIRE.put, { sheet: data.sheet, v: 0, at: 0, d: logs[data.sheet] ?? '' }), 20);
    if (type === WIRE.put) { const log = logs[data.sheet] ?? ''; if (data.at === log.length) logs[data.sheet] = log + data.d; setTimeout(() => di(WIRE.got, { sheet: data.sheet, v: 0, at: (logs[data.sheet] ?? '').length }), 20); }
    return true;
  },
};
const kit = window.kit = {
  mandado: [], jugadas: [], otras: [], fuera: null, contesta: () => ({ t: 'tb_did', ok: true }), get logs() { return logs; },
  partida({ mode = 'teams', card = { w: 'paraguas' }, type = 'trastos', drawer = 'NORA', at = [12, 9, 9, 4], turn = 0, phase = 'draw', all = false, drawers = null, said = [], how = 'write', n = 6, hint = 0, config = {}, patch = {} } = {}) {
    const words = Object.fromEntries(TYPE_IDS.map((id) => [id, [{ w: 'uno' }, { w: 'dos' }, { w: 'tres' }]])), people = GENTE.slice(0, mode === 'duo' ? 2 : n), teams = mode === 'teams' ? new Set(people.map((p) => p.k)).size : 'auto', sit = (x) => people.findIndex((p) => p.name === x);
    const { state: s } = newGame({ config: { ...defaultConfig(), mode, teams, ...config }, seats: people.map((p) => ({ base: 4, how, team: mode === 'teams' ? p.k : null })), words, starter: 0 }, () => 0.42);
    s.types = [...TYPE_IDS]; s.teams.forEach((t, i) => { t.at = at[i]; });
    Object.assign(s, { phase, all, turn: mode === 'teams' ? turn : null, type, card, n: 7, drawers: (drawers ?? [drawer]).map(sit), hint, said: said.map(([who, w]) => ({ seat: sit(who), w, team: all ? people[sit(who)].k : null })), ...(patch) });
    if (how === 'tiles') s.tray ??= [...'otragsm'];
    return { s, people, sit };
  },
  sala({ s, people, sit }, who, { left = 34, ms = 60, phase = 'playing', events = [], room = {}, draw = {}, kind = s.phase } = {}) {
    const seat = who === null ? null : sit(who), t = Date.now();
    return { t: 'tb_room', now: t, code: 'NUBES', game: 'draw', phase, seq: seq += 1, turnSeq: 1, config: s.config, host: 'p1', people: people.map((p, i) => ({ id: 'p' + (i + 1), seat: i, name: p.name, avatar: p.avatar, frame: 'basico', connected: true, resting: s.people[i].away, again: null })), watching: [],
      clock: { seat: null, kind, endsAt: phase === 'paused' ? null : t + left * 1000, ms: ms * 1000 }, windows: [], alone: null, events, animMs: 0, you: { id: seat === null ? 'p99' : 'p' + (seat + 1), seat, host: false, muted: [] }, state: viewOf(s, seat), final: null, draw: { group: { id: 1, name: '3.º A' }, sign: 'cohete', batch: true, stopped: false, you: { team: null, draws: true, how: null, tells: 3 }, ...draw }, ...room };
  },
  async montar(room, o = {}) {
    viva?.destroy(); logs = { ...(o.logs ?? {}) }; kit.mandado.length = kit.jugadas.length = kit.otras.length = 0; conectada = true;
    const host = document.createElement('div'); host.className = 'dib-sala'; host.tabIndex = -1; document.getElementById('view').replaceChildren(host);
    const anota = (what) => (...args) => { kit.otras.push([what, ...args]); return Promise.resolve({ t: 'tb_did', ok: true }); };
    viva = kit.mesa = mountDibuja(host, { ws, settings: null, sfx: null, act: async (move) => { kit.jugadas.push(move); return kit.contesta(move); }, emote: anota('emote'), mute: anota('mute'), here: anota('here'), finish: anota('finish'), leave: anota('leave'), tell: anota('tell'), me: anota('me') });
    viva.update(room); await document.fonts.ready; await kit.pinta();
    return true;
  },
  pinta: () => new Promise((ok) => { requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(ok, 60))); }),
  llega(room) { viva.update(room); },
  tinta(id, at, d) { logs[id] = (logs[id] ?? '').slice(0, at) + d; di(WIRE.put, { sheet: id, v: 0, at, d }); },
  corta(si) { conectada = !si; for (const fn of estados) fn(si ? 'reconnecting' : 'open'); if (!si) di('tb_room', {}); },
  caja(sel) { const e = document.querySelector(sel), b = e?.getBoundingClientRect(); return b && b.width ? { x: b.x, y: b.y, w: b.width, h: b.height } : null; },
};
window.lista = true;
`;

export async function servir({ port = 0 } = {}) {
  port ||= await new Promise((ok, no) => { const s = net.createServer(); s.on('error', no); s.listen(0, '127.0.0.1', () => { const { port: p } = s.address(); s.close(() => ok(p)); }); });
  const web = spawn(process.execPath, ['tools/dev-static.mjs', String(port), '--strict-csp'], { cwd: ROOT, stdio: 'ignore' }), url = `http://localhost:${port}/`;
  for (let n = 0; n < 100; n += 1) { if (await fetch(`${url}css/tokens.css`).then((r) => r.ok, () => false)) break; await sleep(100); }
  return { url, cerrar: () => web.kill() };
}
export async function abrirNavegador(o) {
  const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR ? path.join(process.env.PLAYWRIGHT_DIR, '/') : ROOT)('playwright'), browser = await chromium.launch().catch(() => null);
  if (!browser) return null;
  const web = await servir(o);
  return {
    url: web.url, browser,
    async pagina({ width = 1366, height = 657, touch = false, clase = '' } = {}) {
      const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch }), page = await context.newPage(), fallos = [];
      page.on('pageerror', (e) => fallos.push(e.stack ?? e.message)); page.on('console', (m) => { if (m.type() === 'error' || /Content.Security|Refused/i.test(m.text())) fallos.push(m.text()); });
      const headers = { 'content-security-policy': "default-src 'self'; img-src 'self' data: blob:; media-src 'self' data: blob:" };
      await page.route('**/prueba-mesa', (route) => route.fulfill({ body: PAGE(clase), contentType: 'text/html; charset=utf-8', headers }));
      await page.route('**/mesa-kit.js', (route) => route.fulfill({ body: DENTRO, contentType: 'text/javascript; charset=utf-8' }));
      await page.goto(`${web.url}prueba-mesa`); await page.waitForFunction(() => window.lista, null, { timeout: 60_000 });
      return { page, fallos, context };
    },
    async cerrar() { await browser.close(); web.cerrar(); },
  };
}
export { DENTRO, PAGE };
