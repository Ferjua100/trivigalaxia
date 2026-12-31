// Torneo de ajedrez: EL ORDEN al arrancar y al apagar (docs/TORNEO-AJEDREZ.md §10), con el hub todavía vacío. No es un detalle: cada partida del torneo
// es una mesa de Clásicos, y al apagar el torneo tiene que escribir las suyas ANTES de que classics.js las cierre. Los módulos se cargan por orden
// alfabético y se cierran al revés, así que el orden lo decide el nombre del archivo: si alguien lo cambia (con «chess-tournament.js» era al revés), esto falla.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { listModuleFiles } from '../../server/lib/loader.js';
import { GAMES, codeTaken, sitsElsewhere } from '../../server/realtime/lib/shared-seats.js';
import { CHESS_TOURNAMENT } from '../../shared/clasicos/ajedrez/torneo-online.js';
import { startTableServer } from '../mesas-kit.js';

const REALTIME = new URL('../../server/realtime', import.meta.url).pathname;

test('el nombre del módulo: se carga después de las mesas (y se cierra antes), y el hub está en la lista delante de ellas', () => {
  const files = listModuleFiles(REALTIME);
  assert.ok(files.includes('tournament-chess.js'), 'server/realtime/tournament-chess.js: ese nombre y no otro');
  assert.ok(files.indexOf('tournament-chess.js') > files.indexOf('classics.js'), 'después de classics.js');
  assert.ok(!files.some((file) => /^chess/.test(file)), 'ningún módulo del torneo antes que las mesas');
  assert.equal(CHESS_TOURNAMENT.hub, 'chessTournaments');
  assert.ok(GAMES.includes('chessTournaments') && GAMES.indexOf('chessTournaments') < GAMES.indexOf('tableRooms'), 'a quien intente entrar en otra sala le contesta el torneo, no su mesa (§7.2)');
});

test('al arrancar, recover() después del de las mesas; al apagar, close() con las mesas aún vivas y en juego', { timeout: 60_000 }, async () => {
  const order = [];
  const srv = await startTableServer({ classics: 'real', beforeListen(created) {
    const { tableRooms, chessTournaments } = created.services;
    assert.ok(chessTournaments, 'el servicio chessTournaments existe antes de escuchar');
    for (const [name, hub] of [['mesas', tableRooms], ['torneo', chessTournaments]]) for (const step of ['recover', 'serving']) { const real = hub[step]; hub[step] = (...args) => { order.push(`${step}:${name}`); return real.apply(hub, args); }; }
  } });
  let closed = false;
  try {
    assert.deepEqual(order, ['recover:mesas', 'recover:torneo', 'serving:mesas', 'serving:torneo']);
    const hub = srv.services.chessTournaments, tables = srv.services.tableRooms;
    // vacío, pero un hub como los demás: los otros juegos lo miran sin romperse
    assert.ok(hub.rooms instanceof Map && hub.seats instanceof Map && hub.rooms.size === 0 && hub.seats.size === 0);
    for (const fn of ['releaseOwn', 'permissionChanged', 'controlChanged', 'recover', 'serving', 'close']) assert.equal(typeof hub[fn], 'function', fn);
    const [ana, leo] = await srv.players(2), code = await srv.play(ana, [leo], { game: 'chess', config: { time: '10+0', white: 0 } });
    assert.equal(codeTaken(srv.ctx, code), true); assert.equal(sitsElsewhere(srv.ctx, `u${ana.id}`, 'chessTournaments'), true); assert.equal(sitsElsewhere(srv.ctx, `u${ana.id}`, 'tableRooms'), false);
    assert.doesNotThrow(() => srv.services.online.permissionChanged(ana.id), 'cambia el permiso en línea: se avisa también a este hub');
    // al apagar: cuando le toca al torneo, la mesa sigue ahí y jugándose; cuando acaba todo, ya no
    const seen = [], closeTables = tables.close;
    hub.close = () => { const room = tables.rooms.get(code); seen.push(['torneo', tables.rooms.size, room?.phase, Boolean(room?.closed), Boolean(room?.engine)]); };
    tables.close = (...args) => { seen.push(['mesas']); return closeTables.apply(tables, args); };
    closed = true; await srv.close();
    assert.deepEqual(seen, [['torneo', 1, 'playing', false, true], ['mesas']], 'primero el torneo, con su mesa viva; luego las mesas');
    assert.equal(tables.rooms.size, 0, 'y al final, las mesas cerradas');
    assert.deepEqual(srv.warnings, []);
  } finally { if (!closed) await srv.close(); }
});
