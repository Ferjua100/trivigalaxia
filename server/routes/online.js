// REST auxiliar del juego online (el juego en sí va por WebSocket, docs/API.md §20.2):
//   GET /api/online                  resumen para la pantalla «Online» (permisos, trofeos, sala en curso; con ?torneo=1, también el torneo, y con
//                                    ?ajedrez=1, el torneo de ajedrez abierto en el que está: docs/TORNEO-AJEDREZ.md §8.4 y §11)
//   GET /api/online/rooms/:code      ¿existe esa sala? (pantalla «unirse»; también para invitados). Con ?juegos=1, también las de crucigramas;
//                                    con ?tablero=1, las de «El Gran Viaje»; con ?mesas=1, las mesas de «Clásicos»; con ?torneo=1, los torneos, y con
//                                    ?ajedrez=1, los torneos de ajedrez
//   GET /api/online/history          historial de partidas online del jugador
//   GET /api/online/presence         estado de mis amigos (offline / online / playing)
import { Router } from 'express';
import { ONLINE_MODES, ROOM } from '../../shared/constants.js';
import { parseJson } from '../db/index.js';
import { toIso } from '../lib/dates.js';
import { errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';
import { ONLINE_RULES, parseRoomCode } from '../realtime/lib/config.js';

const HISTORY_MAX = 50;

export default function register(ctx) {
  const router = Router();
  const { db } = ctx;
  const sql = {
    history: db.prepare(`SELECT m.id, m.mode, m.room_code AS roomCode, m.pack_ids AS packIds, m.difficulty, m.question_count AS questionCount,
        m.player_count AS playerCount, m.summary, m.started_at AS startedAt, m.finished_at AS finishedAt,
        p.place, p.score, p.correct, p.team, p.trophies_delta AS trophiesDelta
      FROM online_match_players p JOIN online_matches m ON m.id = p.match_id
      WHERE p.user_id = @userId AND m.id < @before ORDER BY m.id DESC LIMIT @limit`),
  };
  const { access, control } = ctx.services;
  /** Los modos con `on`: false si el profe los ha apagado (el modo clase no se puede apagar). */
  const modesView = () => Object.fromEntries(Object.entries(ONLINE_MODES).map(([id, mode]) => [id, { ...mode, on: control.isModeOn(id) }]));
  const packView = (pack) => ({ id: pack.id, name: pack.name, subject: pack.subject, emoji: pack.emoji, colors: pack.colors, style: pack.style, custom: false });
  /** El hub de tiempo real (server/realtime/online.js); null si ese módulo no se ha cargado. */
  const hub = () => ctx.services.online ?? null;

  function historyEntry(row) {
    const summary = parseJson(row.summary, {});
    return {
      id: row.id, mode: row.mode, roomCode: row.roomCode, packIds: parseJson(row.packIds, []),
      difficulty: Number(row.difficulty) || row.difficulty, questionCount: row.questionCount, playerCount: row.playerCount,
      startedAt: toIso(row.startedAt), finishedAt: toIso(row.finishedAt), ended: summary.ended ?? null,
      place: row.place, score: row.score, correct: row.correct, team: row.team, trophiesDelta: row.trophiesDelta,
      won: row.mode !== 'class' && row.place === 1 && summary.ended !== 'abandoned',
      ranking: (summary.ranking ?? []).map((line) => ({ place: line.place, name: line.name, userId: line.userId, isGuest: line.isGuest, team: line.team, score: line.score, correctCount: line.correctCount, left: line.left })),
    };
  }

  router.get('/', ctx.auth.requireAuth, (req, res) => {
    // `?torneo=1`: el cliente sabe lo que es un torneo. Una pestaña de antes lo tomaría por una sala del Trivial, que no existe
    const user = ctx.services.users.getById(req.user.id);
    const knows = req.query.torneo === '1';
    // `?ajedrez=1`: lo mismo con el torneo de ajedrez, que lleva su propio parámetro (el del torneo del Trivial no se toca)
    const chess = /^[1-9]\d{0,3}$/.test(req.query.ajedrez ?? '') ? ctx.services.chessTournaments?.roomOf?.(`u${user.id}`) ?? null : null;
    const seat = hub()?.seatOfKey(`u${user.id}`) ?? null;
    const room = seat && !seat.room.duel ? { code: seat.room.code, mode: seat.room.mode, phase: seat.room.phase, role: seat.member.role } : null;
    res.json({
      available: Boolean(hub()),
      onlinePermission: user.onlinePermission,
      canQuick: user.onlinePermission === 'all',
      canRooms: user.onlinePermission !== 'off',
      // Modo clase: solo cuentas de profe (se activa en la zona de adultos, §17). Los alumnos no lo necesitan.
      isTeacher: user.isTeacher,
      canClass: user.isTeacher && user.onlinePermission !== 'off',
      trophies: ctx.services.trophies.summary(user.id),
      // Quien está en un torneo vuelve al torneo ({ code, mode: 'tournament', kind, phase, role }), no a su duelo.
      room: room ?? (knows ? ctx.services.tournaments?.roomOf(`u${user.id}`) : null) ?? chess ?? null,
      inQueue: Boolean(hub()?.matchmaking.statusOf(`u${user.id}`)),
      options: {
        modes: modesView(),
        questionCounts: ROOM.questionCounts,
        secondsOptions: ROOM.secondsOptions,
        teamCounts: ONLINE_RULES.teamCounts,
        paces: ONLINE_RULES.paces,
        powerups: ONLINE_RULES.powerups,
        codeLength: ROOM.codeLength,
        guestName: { min: ONLINE_RULES.guestNameMin, max: ONLINE_RULES.guestNameMax },
      },
      // Lo que puede elegir como anfitrión: sus planetas encendidos (un profe, todos) y, si existe esa área, sus paquetes propios jugables.
      packs: control.activePacks().filter((pack) => access.canPlay(user.id, pack.id)).map(packView),
      customPacks: ctx.services.customPacks?.listPlayable?.(user.id) ?? [],
      // Lo que puede elegir un profe para una clase: TODOS los planetas encendidos del juego (owned dice si son suyos).
      // Vacío si la cuenta no es de profe. Jugar una clase no da ningún planeta a nadie.
      classPacks: user.isTeacher ? control.activePacks().map((pack) => ({ ...packView(pack), owned: ctx.services.packs.owns(user.id, pack.id) })) : [],
    });
  });

  router.get('/rooms/:code', ctx.limiter.middleware({ name: 'online-room-check', windowMs: 60_000, max: 60, by: 'ip', message: 'Has probado muchos códigos seguidos. Espera un poquito.' }), (req, res) => {
    const code = parseRoomCode(req.params.code);
    const info = hub()?.roomInfo(code) ?? null;
    // `?juegos=1`: el cliente sabe que hay salas de más de un juego. Una pestaña anterior no: se le pide que recargue.
    const both = req.query.juegos === '1';
    const crossword = info ? null : ctx.services.crosswordRooms?.roomInfo(code) ?? null;
    const board = info || crossword ? null : ctx.services.boardRooms?.roomInfo(code) ?? null;
    const table = info || crossword || board ? null : ctx.services.tableRooms?.roomInfo(code, req.user ?? null) ?? null;
    const tournament = info || crossword || board || table ? null : ctx.services.tournaments?.roomInfo(code) ?? null;
    const chess = info || crossword || board || table || tournament ? null : ctx.services.chessTournaments?.roomInfo?.(code) ?? null;
    if (!info && !crossword && !board && !table && !tournament && !chess) throw errors.notFound('No hay ninguna sala con ese código. Revisa que esté bien escrito.');
    // `?tablero=1`: además, «El Gran Viaje»; `?mesas=1`, los clásicos; `?torneo=1`, los torneos; `?ajedrez=1`, los torneos de ajedrez
    if ((crossword && !both) || (board && req.query.tablero !== '1') || (table && req.query.mesas !== '1') || (tournament && req.query.torneo !== '1') || (chess && !/^[1-9]\d{0,3}$/.test(req.query.ajedrez ?? ''))) throw errors.clientOutdated();
    res.json({ room: chess ?? tournament ?? table ?? board ?? crossword ?? (both ? { ...info, game: 'trivia' } : info) });
  });

  router.get('/history', ctx.auth.requireAuth, (req, res) => {
    const limit = v.int(req.query.limit, 'límite', { field: 'limit', coerce: true, min: 1, max: HISTORY_MAX, default: 20 });
    const before = v.int(req.query.before, 'antes de', { field: 'before', coerce: true, min: 1, default: Number.MAX_SAFE_INTEGER });
    const matches = sql.history.all({ userId: req.user.id, before, limit }).map(historyEntry);
    res.json({ matches, nextBefore: matches.length === limit ? matches.at(-1).id : null });
  });

  router.get('/presence', ctx.auth.requireAuth, (req, res) => {
    res.json({ friends: ctx.services.presence.friendsOf(req.user.id) });
  });

  return { path: '/online', router };
}
