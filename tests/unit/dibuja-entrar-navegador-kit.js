// Una clase de verdad (tests/dibuja-robots.mjs) y navegadores con la sesión de cada cual, para las pruebas de entrar, esperar y acabar una partida de «Dibuja y adivina».
//
//   const c = await clase(t, { people, speed, timings, port }) → { srv, teacher, people, group, abre(persona, ruta, { width, height, … }), otraClase(nombre), pon(mesas, config, profe), nada }
//     abre()     una página con su sesión. `page.fallos`: los fallos de la página y de la consola
//     habla(persona, tipo, datos)      por el websocket de quien no tiene navegador
import { OPTS } from '../navegador-kit.js';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ask, ok } from '../mesas-kit.js';
import { openClass } from '../dibuja-robots.mjs';
import { C2S } from '../../shared/clasicos/online.js';
import { createWriter } from '../../shared/clasicos/dibuja/tinta.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const O = { ...OPTS, timeout: 115_000 };
export const pausa = (ms) => new Promise((done) => { setTimeout(done, ms); });
/** Un dibujo cualquiera: una caja, un redondel y un relleno no. */
export function garabato(seed = 0) {
  const pen = createWriter(); let d = '';
  for (let k = 0; k < 4; k++) {
    const x = 140 + ((seed * 97 + k * 130) % 380), y = 110 + ((seed * 53 + k * 90) % 260); d += pen.begin((seed + k) % 8, 1, x, y);
    for (let i = 1; i <= 24; i++) d += pen.point(x + 110 * Math.sin(i / 3.8), y + 90 * (1 - Math.cos(i / 3.8)));
    d += pen.lift();
  }
  return d;
}
export async function clase(t, { people = 6, speed = 1, timings = {}, port = 0 } = {}) {
  const c = await openClass({ people, speed, timings, port }), { srv } = c;
  const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR ? path.join(process.env.PLAYWRIGHT_DIR, '/') : ROOT)('playwright');
  const browser = await chromium.launch(), after = [() => browser.close(), () => srv.close()];
  t?.after(async () => { for (const fn of after) await fn().catch(() => {}); });
  return {
    ...c, browser, habla: ok, pide: ask, cierra: async () => { for (const fn of after) await fn().catch(() => {}); },
    async abre(who, ruta, { width = 1366, height = 657, falsa = null, ...opts } = {}) {
      const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'reduce', ...opts });
      await context.addCookies([...who.client.cookies].map(([name, value]) => ({ name, value, url: srv.url })));
      const page = await context.newPage(); page.fallos = [];
      page.on('pageerror', (e) => page.fallos.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) page.fallos.push(m.text()); });
      if (falsa) await page.routeWebSocket(/\/ws/, (ws) => finge(page, ws, falsa));
      page.ve = (path) => page.evaluate((p) => { location.hash = p; }, path);
      await page.goto(`${srv.url}/${ruta}`);
      return page;
    },
    /** Otra clase del mismo profe, con esta gente dentro. */
    otraClase(name, list, code = 'OTRACL') {
      const now = Date.now(), id = Number(srv.db.prepare("INSERT INTO class_groups (teacher_id, name, color, code, grade, created_at, updated_at) VALUES (?, ?, 'verde', ?, 3, ?, ?)").run(c.teacher.id, name, code, now, now).lastInsertRowid);
      for (const p of list) srv.db.prepare("INSERT INTO class_group_members (group_id, user_id, joined_at, joined_day) VALUES (?, ?, ?, '2026-12-26')").run(id, p.id, now);
      return id;
    },
    juega: (group, play) => srv.services.draw.setPlay(group, play),
    permiso(who, mode) { srv.db.prepare('UPDATE users SET online_permission = ? WHERE id = ?').run(mode, who.id); },
    async reparte(tables, config = {}, id = c.group) { if (!c.teacher.ws) await srv.connect(c.teacher); return ok(c.teacher, C2S.classDo, { group: id, do: 'open', config, tables: tables.map((t) => t.map((p) => p.id)) }); },
    orden: (what, more = {}) => ok(c.teacher, C2S.classDo, { group: c.group, do: what, ...more }),
  };
}
/**
 * Una mesa como se quiera, sin jugarla: a esa página, el servidor de verdad le contesta a todo menos a su mesa, que es `falsa.room` (uno de tests/fixtures/dibuja-ejemplos.js, cambiado o no).
 * `falsa.ink(lámina)` → lo dibujado, o null si no se puede ver · `falsa.tell(lámina)` → lo que contesta al avisar. Lo que manda, en `falsa.sent`; `page.manda(mensaje)`, lo que llegue después.
 */
function finge(page, ws, falsa) {
  const server = ws.connectToServer(), { ink = () => garabato(1), tell = () => ({ ok: true }) } = falsa; falsa.sent ??= [];
  const say = (m) => ws.send(JSON.stringify({ now: Date.now(), ...m })), fresh = (extra = {}) => ({ ...falsa.room, now: Date.now(), clock: falsa.room.clock && { ...falsa.room.clock, endsAt: Date.now() + (falsa.room.clock.endsAt - falsa.room.now) }, ...extra });
  page.manda = (m) => { if (m.t === 'tb_room') falsa.room = m; say(m.t === 'tb_room' ? fresh() : m); };
  server.onMessage((raw) => { const m = JSON.parse(raw); if (!/^tb_(room|left|called)$/.test(m.t)) ws.send(raw); });
  ws.onMessage((raw) => {
    const m = JSON.parse(raw); falsa.sent.push(m);
    if (['tb_join', 'tb_watch', 'tb_resume', 'tb_again', 'tb_me', 'tb_config', 'tb_start'].includes(m.t)) say(fresh({ rid: m.rid }));
    else if (m.t === 'tb_ink_get') { const d = ink(m.sheet); say({ t: 'tb_ink', sheet: m.sheet, at: 0, ...(d === null ? { none: true, d: '' } : { d }) }); } else if (m.t === 'tb_tell') say({ t: 'tb_did', rid: m.rid, ...tell(m.sheet) });
    else if (m.t === 'tb_leave') say({ t: 'tb_left', rid: m.rid, code: falsa.room.code, reason: 'left' }); else if (!m.t.startsWith('tb_') || m.t === 'tb_session_get') server.send(raw);
  });
}
/** Lo que se sale de la pantalla o no llega a 44 puntos, entre lo que se toca. */
export const tocable = (page, sel = 'button, a.btn, [role=switch]') => page.evaluate((s) => [...document.querySelectorAll(`#view ${s.split(', ').join(', #view ')}`)].filter((b) => b.getClientRects().length && !b.closest('[aria-hidden=true], details:not([open]) > :not(summary)')).map((b) => { const r = b.getBoundingClientRect(); return { text: (b.getAttribute('aria-label') ?? b.textContent).trim().slice(0, 40), x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), ok: r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1 }; }), sel);
/** Lo que se sale de su caja: un nombre más ancho que su botón, o un botón fuera de su fila. */
export const desborda = (page, sel) => page.evaluate((s) => [...document.querySelectorAll(s)].filter((b) => b.getClientRects().length).flatMap((b) => { const out = b.getBoundingClientRect(); return [...b.querySelectorAll('b, small, .btn')].filter((x) => { const range = document.createRange(); range.selectNodeContents(x); const r = x.matches('.btn') ? x.getBoundingClientRect() : range.getBoundingClientRect(); return r.right > out.right + 0.5 || r.left < out.left - 0.5; }).map((x) => x.textContent); }), sel);
