// Pantallas de «El Gran Viaje» en línea (docs/TABLERO-ONLINE.md §4, §10 y §11): el cliente de sala, lo que dice el final, la cola de
// sucesos y que nada pese de más. La conexión es de mentira; las pantallas de verdad se miran con public/dev/viaje-sala.html.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { registerHooks } from 'node:module';

const FALSOS = {
  '/js/core/ws.js': `const all = new Set(), st = new Set(); export const ws = { status: 'open', sent: [], hurry: null,
    on(t, fn) { all.add(fn); return () => all.delete(fn); }, onStatus(fn) { st.add(fn); }, send(t, data) { if (ws.status !== 'open') return false; ws.sent.push({ t, ...data }); return true; },
    llega(m) { for (const fn of all) fn(m); }, estado(s, info) { const prev = ws.status; ws.status = s; for (const fn of st) fn(s, prev, info); } };`,
  './room-client.js': `export class RoomError extends Error { constructor(m) { super(m.message ?? m.code); this.code = m.code; this.isNetwork = ['offline', 'timeout'].includes(m.code); } }
    export const roomClient = { connect: async () => {}, toLocal: (ms) => ms, serverNow: () => Date.now() };`,
};
registerHooks({ resolve: (name, context, next) => {
  if (FALSOS[name] && (name !== './room-client.js' || context.parentURL?.includes('board-client'))) return { url: `data:text/javascript,${encodeURIComponent(FALSOS[name])}`, shortCircuit: true };
  return next(/^\/(shared|js)\//.test(name) ? new URL(`../..${name.startsWith('/js/') ? '/public' : ''}${name}`, import.meta.url).href : name, context);
} });
const { ws } = await import('/js/core/ws.js');
const { boardRooms: br } = await import('../../public/js/online/board-client.js');
const { BOARD_MODE, C2S, EVENT_TYPES, GAME_PHASES, MENTIONS, S2C } = await import('../../shared/tablero/online.js');
const { EXAMPLES } = await import('../../public/dev/viaje-ejemplos.js');
const at = (path) => new URL(`../../${path}`, import.meta.url), read = (path) => readFileSync(at(path), 'utf8');
const SALA = readdirSync(at('public/js/views/viaje-sala')).map((f) => `public/js/views/viaje-sala/${f}`);
const PANTALLAS = ['public/js/views/viaje.js', 'public/js/views/viaje-sala.js', ...SALA];
const copia = (id, cambios = {}) => { const m = structuredClone(EXAMPLES[id]); Object.assign(m.game, cambios); return m; };

beforeEach(() => { ws.status = 'open'; ws.sent.length = 0; ws.llega({ t: 'bd_room_left', code: 'KM7RT', reason: 'left' }); });

test('una instantánea vieja se tira; tras una actualización manda siempre la nueva', () => {
  ws.llega(copia('turno', { seq: 41 })); ws.llega(copia('destino', { seq: 40 }));
  assert.equal(br.game.phase, 'turno');
  ws.llega(copia('destino', { seq: 42 }));
  assert.equal(br.game.phase, 'destino');
  const vuelta = copia('pregunta', { seq: 30 });
  vuelta.room.phase = 'paused'; vuelta.room.restart = { back: 1, expected: 3, resumesAt: 0 };
  ws.llega(vuelta);
  assert.equal(br.game.seq, 30);
  ws.llega({ ...copia('turno', { id: 'otra', seq: 1 }) });
  assert.equal(br.game.id, 'otra', 'una partida nueva empieza a contar de cero');
});

test('jugar manda el seq de lo que se ve, y llegar tarde no es un error', async () => {
  ws.llega(copia('turno', { seq: 41 }));
  const va = br.act('roll');
  const { t, seq, rid } = ws.sent.at(-1);
  assert.deepEqual([t, seq], [C2S.roll, 41]);
  assert.match(rid, /^v\d+$/);
  ws.llega({ t: 'error', code: 'stale', rid });
  assert.equal(await va, null);
  const mal = br.act('go', { to: 3 });
  ws.llega({ t: 'error', code: 'not_your_turn', rid: ws.sent.at(-1).rid });
  await assert.rejects(mal, { code: 'not_your_turn' });
});

test('los mensajes ligeros retocan la pregunta de ahora y ninguna otra', () => {
  const m = copia('pregunta', { seq: 44 });
  ws.llega(m);
  ws.llega({ t: S2C.answered, seq: 43, answered: ['p3'], endsAt: 1 });
  assert.deepEqual(br.game.question.answered, m.game.question.answered);
  ws.llega({ t: S2C.answered, seq: 44, answered: ['p2'], endsAt: 77 });
  assert.deepEqual([br.game.question.answered, br.game.endsAt], [['p2'], 77]);
  ws.llega({ t: S2C.taken, seq: 44, answer: 2 });
  assert.deepEqual([br.you.question.answer, br.you.question.taken], [2, true]);
});

test('mientras el juego se actualiza, la partida se queda como está', async () => {
  ws.llega(copia('turno', { seq: 41 }));
  const avisos = [], off = br.on('updating', (x) => avisos.push(!!x));
  ws.llega({ t: 'server_restarting' });
  assert.ok(br.updating && br.game, 'nadie sale de su pantalla');
  ws.estado('reconnecting', { code: 1012 });
  await assert.rejects(br.act('roll'), (e) => e.isNetwork === true);
  ws.estado('open'); ws.llega(copia('turno', { seq: 41 }));
  assert.equal(br.updating, null);
  assert.deepEqual(avisos, [true, false]);
  off();
});

test('salir sin conexión: se deja la sala y se le dice al servidor al volver', async () => {
  ws.llega(copia('turno'));
  ws.estado('reconnecting', { code: 1006 });
  await br.leave();
  assert.equal(br.snapshot, null);
  ws.estado('open'); ws.sent.length = 0;
  ws.llega({ t: S2C.session, room: { code: 'KM7RT', phase: 'playing', here: false }, invites: [] });
  assert.ok(ws.sent.some((m) => m.t === C2S.leave));
  assert.equal(br.session.room, null);
});

test('el cliente atiende todos los mensajes del servidor', () => {          // los dos que faltan solo contestan a su `rid`
  const code = read('public/js/online/board-client.js');
  for (const t of Object.values(S2C).filter((x) => !['bd_invite_sent', 'bd_invite_reply'].includes(x))) assert.match(code, new RegExp(`\\b${t}\\(`), t);
});

test('hay animación para cada suceso y pantalla para cada fase', () => {
  const sucesos = read('public/js/views/viaje-sala/sucesos.js'), todo = SALA.map(read).join('\n');
  for (const t of EVENT_TYPES) assert.match(sucesos, new RegExp(`async ${t}\\(`), t);
  for (const phase of Object.keys(GAME_PHASES).filter((p) => p !== 'fin' && !p.startsWith('mini-'))) assert.match(todo, new RegExp(`(['"]${phase}['"]|\\b${phase}:)`), phase);
});

test('el número que hace falta se dice igual que lo calcula el servidor, y si no hay nada a tiro, a cuántos saltos queda', async () => {
  const { goalsFrom, sayNumbers, stepsTo } = await import('../../public/js/views/viaje-sala/aviso.js');
  const { boardLayout, boardSpec, MAPS } = await import('../../shared/tablero/mapas/datos.js'), { luckyNumbers, reachable } = await import('../../shared/tablero/reglas.js');
  for (const { id: mapa } of MAPS) for (const n of [3, 4, 6]) {
    const packs = Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `Planeta P${i}` })), spec = boardSpec(boardLayout({ mapa, planets: n }), packs), all = packs.map((p) => p.id);
    for (const emblems of [[], ['p0'], all]) for (const c of spec.cells) {
      const { near, far } = goalsFrom(spec, { cell: c.id, emblems });
      if (c.star) { assert.deepEqual([near, far], [[], null]); continue; }
      if (emblems !== all && c.arm != null) continue;
      if (emblems !== all) assert.deepEqual(near.map((o) => [o.id, o.all]), luckyNumbers(spec, c.id, emblems).map((o) => [o.id, o.all]));
      for (const o of near) for (const x of [1, 2, 3, 4, 5, 6]) assert.equal(o.all.includes(x), reachable(spec, c.id, x, { emblems }).some((r) => r.id === o.id && (o.star || r.emblem)));
      if (!near.length) assert.ok(far.steps > 0 && far.star === (emblems === all));
      assert.ok(!near.length || near.some((o) => o.all[0] === stepsTo(spec, c.id, { emblems }).steps), 'lo más cercano está entre lo que hay a tiro');
      for (const o of goalsFrom(spec, { cell: c.id, emblems }, { quick: true }).near) if (!o.star) assert.ok(o.plus || o.all[0] === 6);
    }
  }
  assert.equal(sayNumbers({ all: [3, 6] }), 'un 3 o un 6'); assert.equal(sayNumbers({ all: [4, 5, 6], plus: true }), 'un 4 o más');
});

test('las hojas de estilo que se piden existen, y nada pesa más de lo acordado', () => {
  for (const file of PANTALLAS) for (const [, css] of read(file).matchAll(/['"](\/css\/[\w/-]+\.css)['"]/g)) assert.ok(existsSync(at(`public${css}`)), `${file}: ${css}`);
  const total = SALA.reduce((n, f) => n + statSync(at(f)).size, 0);
  // sube de 125 a 140 por lo que pidieron las dos pruebas del juego: dibujos y frases de las sorpresas, palanca con caras, avisos de la sala y el ritmo; y de 140 a 142 por los planetas prestados y los que descansan, en los ajustes; a 145 por la pregunta vista por quien no juega; y a 147 por el minuto para decidir y «Decidir deprisa»; y a 148 por «Avisar a mi clan»
  assert.ok(total < 148 * 1024, `viaje-sala/ pesa ${total}`);
  for (const css of ['viaje', 'viaje-sala', 'viaje-metas', 'viaje-pregunta', 'viaje-tallas']) assert.ok(statSync(at(`public/css/views/${css}.css`)).size < 24 * 1024, css);
  const arranque = ['public/js/online/board-global.js', 'shared/tablero/version.js'].reduce((n, f) => n + statSync(at(f)).size, 0);
  assert.ok(arranque < 5.2 * 1024, `al arrancar: ${arranque}`);
  assert.doesNotMatch(read('public/js/online/board-global.js'), /^import .*(viaje|board-client|tablero\/online)/m, 'lo demás se carga al entrar');
});

test('los textos no dan por hecho niño o niña ni riñen', () => {
  for (const file of PANTALLAS) {
    const textos = [...read(file).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '').matchAll(/'([^'\n]*[ ¡¿][^'\n]*)'|`([^`\n]*)`/g)].map((m) => m[1] ?? m[2]);
    for (const text of textos) assert.doesNotMatch(text, /\b(bienvenido|listo\b|solo tú solo|perdedor|has perdido|eliminado|último puesto|anfitrión|ranking|online está|chat)\b/i, `${file}: ${text}`);
  }
  assert.equal(BOARD_MODE.name, 'El Gran Viaje');
  assert.ok(MENTIONS.length > 6);
});

test('nada de la partida se despide con animate(): deja el estilo puesto y lo que se vuelve a usar se queda invisible', () => {
  // así falló el panel de la pregunta: desde la segunda salía con opacidad 0. Las despedidas van con una clase que show() quita
  const arte = readdirSync(at('public/js/art/tablero'), { recursive: true }).filter((f) => f.endsWith('.js')).map((f) => `public/js/art/tablero/${f}`);
  for (const file of [...PANTALLAS, ...arte]) {
    const code = read(file).replace(/\/\*[\s\S]*?\*\/|(^|\s)\/\/.*$/gm, '');
    for (const m of code.matchAll(/(?<![.\w])animate\([^;]*?\]/g)) assert.doesNotMatch(m[0], /opacity: 0(?![.\d])[^{}]*\}\s*\]$/, `${file}: ${m[0]}`);
    assert.doesNotMatch(code, /\b(fadeOut|popOut)\(/, file);
  }
});

test('el ritmo: solo es lento lo que va lento de verdad, y 30 por segundo justos no lo son', async () => {
  const { isSlow } = await import('../../public/js/views/viaje-sala/ritmo.js'), de = (ms, n) => Array(n).fill(ms);
  assert.equal(isSlow(de(16.7, 60)), false); assert.equal(isSlow(de(33.4, 30)), false);
  assert.equal(isSlow([...de(16.7, 50), 160]), false, 'un tirón suelto no cuenta');
  assert.equal(isSlow(de(45, 23)), true); assert.equal(isSlow([...de(16.7, 24), ...de(75, 8)]), true, 'a tirones');
  assert.equal(isSlow(de(100, 2)), false, 'con tan poco no se sabe');
});

test('viaje-tallas.css es siempre la última: solo la pide la sala, y al final', () => {
  // si la pidiera también la pantalla de crear, a quien crea la sala le quedaría por debajo de las demás (pasó: no se veía en la página de muestra)
  const quien = PANTALLAS.filter((f) => read(f).includes('/css/views/viaje-tallas.css')); assert.deepEqual(quien, ['public/js/views/viaje-sala.js']);
  assert.match(read('public/js/views/viaje-sala.js'), /'\/css\/views\/viaje-tallas\.css'\]\.map/);
});

test('el truco que salva la tirada se dice corto en el botón y entero para quien lo escucha', async () => {
  const { itemShot } = await import('../../public/js/views/viaje-sala/aviso.js');
  const a = (n, x) => (k) => (k === n ? [x] : [{ name: 'Lumi', emblem: false }]), numerix = { name: 'Estación Númerix', short: 'Númerix', emblem: true };
  const carta = itemShot({ item: 'carta', phase: 'turno', reach: a(5, numerix) });
  assert.deepEqual(carta, { id: 'carta', n: 5, text: '¡Con Dado a la carta llegas justo a Númerix!', short: '¡Justo a Númerix!' });
  assert.equal(itemShot({ item: 'empujon', phase: 'destino', roll: 3, reach: a(4, numerix), exact: false }).short, '¡Llegas a Númerix!');
  assert.equal(itemShot({ item: 'empujon', phase: 'destino', roll: 4, reach: a(4, numerix) }), null, 'si ya llega, no se gasta');
  assert.equal(itemShot({ item: 'carta', phase: 'turno', reach: a(2, { name: 'Gran Estrella', short: 'Gran Estrella', emblem: true, star: true }) }).short, '¡Llegas a la Gran Estrella!');
});

test('si se acaba por el reloj, el final dice por qué; si alguien ha llegado, no hace falta', async () => {
  const { whyOver } = await import('../../public/js/views/viaje-sala/aviso.js');
  assert.match(whyOver({ reason: 'reloj', winners: ['p1', 'p2'] }), /tiempo.*Ganan quienes tienen más emblemas/);
  assert.match(whyOver({ reason: 'reloj', winners: ['p1'] }), /Gana quien tiene más emblemas/);
  for (const reason of ['estrella', 'solo']) assert.equal(whyOver({ reason, winners: ['p1'] }), null);
});
