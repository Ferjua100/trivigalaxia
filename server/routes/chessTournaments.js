// REST del torneo de ajedrez (docs/TORNEO-AJEDREZ.md §8.4). Lo que pasa con el torneo abierto va por el WebSocket (`ct_…`); esto es lo de fuera: las tarjetas
// del menú del Ajedrez y de Mis clases, la pestaña «Torneos» del docente, y cambiar o borrar uno que está cerrado. Lógica en services/chessTournaments.js.
//
//   GET    /api/chess-tournaments/mine          { tournaments: [Tarjeta], people }     los suyos sin acabar: creados, apuntado o de una de sus clases
//   GET    /api/chess-tournaments/group/:id     { running: [Tarjeta], finished: [Acabado], people }     docente de esa clase
//   GET    /api/chess-tournaments/:id           { tournament, rounds, table, people }     docente que lo creó: rondas, resultados y puntos
//   PATCH  /api/chess-tournaments/:id           { tournament }     quien lo creó: days, perDay, lesson, minutes (desde la ronda siguiente), title
//   DELETE /api/chess-tournaments/:id           { removed: true }  quien lo creó; abierto, 409 con `reason: 'open'`
//
// Tarjeta: { id, kind, mode, title, group: { id, name } | null, hostId, mine, joined, state: 'waiting'|'playing', open, code, days: [1..7], perDay, lesson, minutes, help,
//            round, rounds, semis: true|false|null, stage, people, saved, played, cup, createdAt, updatedAt, you: { half?, wins, games, gone } | null }
//   `cup`: el cuadro con la forma de `ct_state` (§8.2), para cuadroDe() de las piezas · `you.half` (medios puntos) no va desde que hay cuadro · `code`, solo si está abierto y es
//   suyo o está apuntado · `joined: false` y `mine: false`: es de una de sus clases y aún no ha entrado · `played`: los días ya jugados, [{ day: '2027-01-14', rounds: [1, 2], semis, final }],
//   como `tour.days`; lo que queda se cuenta con `days`, `perDay`, `round` y `rounds` · `people`: cuánta gente apuntada · `saved`: partidas a medias.
// Detalle: rounds: [{ round, stage, games: [{ n, cup, white, black, state, won: 'w'|'b'|'draw'|null, reason, plies, startedAt, endedAt }], rest: id|null, off: [ids] }] ·
//   table: [{ id, half, wins, games, here, gone, place }], de quien va delante a quien va detrás.
// Acabado: { id, title, mode, state: 'done'|'stopped', people, rounds, finishedAt, champion, medals: { silver, bronze: [ids] }, cup }
// people: [{ id, username, equipped }]; al docente, además `name` (el que le ha puesto en su clase).
// De nadie sale aquí un punto que no sea suyo, salvo al docente en los torneos que ha montado (§9.2). Vale con el ajedrez apagado: lo guardado sigue siendo suyo.
import { Router } from 'express';
import { v } from '../lib/validate.js';

const CHANGE_LIMIT = Object.freeze({ windowMs: 60_000, max: 20 });

export default function register(ctx) {
  const records = ctx.services.chessTournamentRecords;
  if (!records) return undefined;      // servidor de pruebas con solo la base
  const router = Router();
  router.use(ctx.auth.requireAuth);
  const idOf = (req, what = 'torneo') => v.id(req.params.id, what, { field: 'id' });
  const slow = (req) => ctx.limiter.consume('chess-tournament-change', req.user.id, CHANGE_LIMIT, '¡Qué deprisa! Espera un poquito y prueba otra vez.');

  router.get('/mine', (req, res) => { res.json(records.mine(req.user)); });
  router.get('/group/:id', (req, res) => { res.json(records.ofGroup(req.user.id, idOf(req, 'clase'))); });
  router.get('/:id', (req, res) => { res.json(records.detail(req.user.id, idOf(req))); });
  router.patch('/:id', (req, res) => { slow(req); res.json(records.update(req.user.id, idOf(req), req.body)); });
  router.delete('/:id', (req, res) => { slow(req); res.json(records.remove(req.user.id, idOf(req))); });

  return { path: '/chess-tournaments', router };
}
