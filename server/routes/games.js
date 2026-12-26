// Partidas individuales: crear, reanudar, pedir pregunta, responder, comodines, terminar (o plantarse) y abandonar.
// Aquí solo se validan los TIPOS de lo que llega; las reglas están en services/games.js.
// Los manejadores son síncronos a propósito: una jugada se aplica entera antes de atender la siguiente.
import { Router } from 'express';
import { ADVENTURE, DIFFICULTIES, DIFFICULTY_AUTO, LADDER } from '../../shared/constants.js';
import { FORMAT_LIMITS, formatsLevel } from '../../shared/formats.js';
import { looksLikeHands } from '../../shared/hands.js';
import { knowsSounds, supportsSounds } from '../../shared/sounds.js';
import { errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';
import { POWERUP_IDS } from '../services/powerups.js';
import { GAME_MODE_IDS, SOLO_RULES } from '../services/solo/rules.js';

const DIFFICULTY_CHOICES = [...Object.values(DIFFICULTIES).map((d) => d.id), DIFFICULTY_AUTO];
const packId = (value, name, opts = {}) => v.string(value, name, { min: 1, max: 40, ...opts });
// Opcional en todas las jugadas: si viene y no es la partida en curso → 409 not_current (petición rezagada).
const gameId = (body) => v.string(body.gameId, 'partida', { optional: true, min: 1, max: 40, field: 'gameId' });

/** Cuerpo opcional de next, finish y abandon: solo se mira `gameId` (cualquier otro cuerpo se ignora, como antes). */
const parseGameRef = (raw) => ({ gameId: raw && typeof raw === 'object' && !Array.isArray(raw) ? gameId(raw) : undefined });

/** `views`: versión de las pantallas del cliente (shared/version.js). Sin ella, es una pestaña anterior a los modos que la piden. */
const viewsOf = (value) => (/^\d{1,6}$/.test(String(value ?? '')) ? Number(value) : 0);

function parseCreate(raw) {
  const body = v.object(raw);
  return {
    mode: v.oneOf(body.mode, 'modo', GAME_MODE_IDS, { field: 'mode' }),
    packIds: v.array(body.packIds, 'planetas', { optional: true, max: SOLO_RULES.maxPacksPerGame, unique: true, field: 'packIds', of: (id, name) => packId(id, name, { field: 'packIds' }) }),
    difficulty: v.oneOf(body.difficulty, 'dificultad', DIFFICULTY_CHOICES, { optional: true, field: 'difficulty' }),
    trial: v.boolean(body.trial, 'prueba del día', { default: false, field: 'trial' }),
    packId: packId(body.packId, 'planeta', { optional: true, field: 'packId' }),
    level: v.int(body.level, 'nivel', { optional: true, min: 1, max: ADVENTURE.levelsPerPlanet, field: 'level' }),
    homeworkId: v.id(body.homeworkId, 'deberes', { optional: true, field: 'homeworkId' }),
    // Los deberes nuevos (docs/DEBERES.md §7.3): una parada, o el repaso de unos deberes
    taskId: v.id(body.taskId, 'parada', { optional: true, field: 'taskId' }),
    assignmentId: v.id(body.assignmentId, 'deberes', { optional: true, field: 'assignmentId' }),
    review: v.boolean(body.review, 'repaso', { default: false, field: 'review' }),
    hold: v.boolean(body.hold, 'hold', { default: false, field: 'hold' }),
    formats: formatsLevel(body.formats),
    sounds: supportsSounds(body.sounds),
    knowsSounds: knowsSounds(body.sounds),
  };
}

const MAX_ZONE = 999; // número de una zona del mapa
const isPosition = (value, max) => Number.isInteger(value) && value >= 0 && value <= max;
/** ¿Tiene la pinta de alguna de las respuestas posibles? Si es la que toca para la pregunta en curso lo mira el motor. */
function looksLikeAnswer(answer) {
  if (answer === null || typeof answer === 'boolean' || isPosition(answer, MAX_ZONE) || looksLikeHands(answer)) return true;
  if (typeof answer === 'string') return answer.length >= 1 && answer.length <= FORMAT_LIMITS.answer;
  return Array.isArray(answer) && answer.length <= FORMAT_LIMITS.items.max && answer.every((at) => at === null || isPosition(at, FORMAT_LIMITS.items.max - 1));
}

function parseAnswer(raw) {
  const body = v.object(raw);
  // La respuesta debe venir siempre, aunque sea null (tiempo agotado): un cuerpo roto no es un fallo del niño.
  if (!Object.hasOwn(body, 'answer')) throw errors.validation('Falta el dato «respuesta».', { field: 'answer' });
  const { answer } = body;
  if (!looksLikeAnswer(answer)) throw errors.validation('Esa respuesta no es válida.', { field: 'answer' });
  return {
    seq: v.int(body.seq, 'número de pregunta', { min: 1, field: 'seq' }),
    answer,
    advance: v.boolean(body.advance, 'advance', { default: false, field: 'advance' }),
    gameId: gameId(body),
  };
}

function parsePowerup(raw) {
  const body = v.object(raw);
  return {
    powerup: v.oneOf(body.powerup, 'comodín', POWERUP_IDS, { field: 'powerup' }),
    seq: v.int(body.seq, 'número de pregunta', { optional: true, min: 1, field: 'seq' }),
    gameId: gameId(body),
  };
}

/** Comodín de la Escalera estelar (docs/ESCALERA.md §4.6). El `seq` es obligatorio: dice en qué pregunta se gasta. */
function parseLifeline(raw) {
  const body = v.object(raw);
  return {
    lifeline: v.oneOf(body.lifeline, 'comodín', LADDER.lifelines, { field: 'lifeline' }),
    seq: v.int(body.seq, 'número de pregunta', { min: 1, field: 'seq' }),
    gameId: gameId(body),
  };
}

export default function register(ctx) {
  const router = Router();
  const games = () => ctx.services.games;
  router.use(ctx.auth.requireAuth);

  router.post('/', (req, res) => {
    res.json(games().create(req.user, parseCreate(req.body)));
  });

  router.get('/overview', (req, res) => {
    res.json(games().overview(req.user));
  });

  router.get('/records', (req, res) => {
    res.json({ records: games().records(req.user.id) });
  });

  router.get('/last', (req, res) => {
    res.json({ result: games().lastResult(req.user.id) });
  });

  router.get('/current', (req, res) => {
    res.json(games().getCurrent(req.user.id, { formats: formatsLevel(req.query.formats), sounds: knowsSounds(req.query.sounds), views: viewsOf(req.query.views) }) ?? { game: null, question: null, finished: false, result: null, lastQuestion: null, serverTime: new Date(ctx.now()).toISOString() });
  });

  router.post('/current/next', (req, res) => {
    res.json(games().next(req.user.id, parseGameRef(req.body)));
  });

  router.post('/current/answer', (req, res) => {
    res.json(games().answer(req.user.id, parseAnswer(req.body)));
  });

  router.post('/current/powerup', (req, res) => {
    res.json(games().usePowerup(req.user.id, parsePowerup(req.body)));
  });

  // Escalera estelar: Mitad, El público o Llamada a Lumi.
  router.post('/current/lifeline', (req, res) => {
    res.json(games().useLifeline(req.user.id, parseLifeline(req.body)));
  });

  // «Ahora no puedo oír»: cambia la pregunta por otra sin sonido.
  router.post('/current/no-sound', (req, res) => {
    const body = v.object(req.body);
    res.json(games().skipSound(req.user.id, { seq: v.int(body.seq, 'número de pregunta', { min: 1, field: 'seq' }), gameId: gameId(body) }));
  });

  router.post('/current/finish', (req, res) => {
    res.json(games().finish(req.user.id, parseGameRef(req.body)));
  });

  router.post('/current/abandon', (req, res) => {
    // `views` (en el cuerpo): una pestaña anterior no puede dejar una partida de un modo que no conoce (avisaría de otra cosa).
    res.json(games().abandon(req.user.id, { ...parseGameRef(req.body), views: viewsOf(req.body?.views) }));
  });

  return { path: '/games', router };
}
