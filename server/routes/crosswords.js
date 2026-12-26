// Crucigramas en solitario (docs/CRUCIGRAMAS.md §6.4 y §6.12). Lógica en services/crosswords.js y crosswordHelps.js.
// Los envíos entre amigos van aparte (routes/crosswordSends.js, que se monta antes).
import { Router } from 'express';
import { publicAssignment } from '../../shared/assignments.js';
import { HELP_IDS, TASK_HELPS } from '../../shared/crosswords.js';
import { v } from '../lib/validate.js';

const MINUTE = 60_000;
/** Por minuto y jugador. Un niño rápido no llega ni a la mitad. */
const LIMITS = Object.freeze({ open: 60, word: 90, help: 40, secret: 10 });
const REQUEST_ID = /^[\w-]{8,64}$/;

/** `?pistas=easy|hard` cambia la pista de esa respuesta sin tocar Ajustes; cualquier otra cosa se ignora. */
const cluesOf = (req) => (['easy', 'hard'].includes(req.query.pistas) ? req.query.pistas : undefined);
const playOf = (value) => v.string(value, 'crucigrama', { min: 1, max: 40, field: 'play' });
/** Una palabra, o el mensaje secreto entero, con sus espacios. */
const textOf = (body, max = 24) => v.string(body.word, 'palabra', { min: 1, max, field: 'word' });

/** El de unos deberes (docs/DEBERES.md §8.3) sale por su lista cerrada: ni estrellas, ni bolsa, ni nada que diga la dificultad. */
const send = (res, view) => res.json(view.kind === 'task' ? publicAssignment(view) : view);
const isTask = (play) => play.startsWith('h-');

export default function register(ctx) {
  const router = Router();
  const { crosswords, crosswordHelps } = ctx.services;
  router.use(ctx.auth.requireAuth);
  router.use((req, res, next) => { crosswords.assertReady(); next(); });
  const limit = (name) => (req, res, next) => { ctx.limiter.consume(`crossword-${name}`, req.user.id, { windowMs: MINUTE, max: LIMITS[name] }); next(); };

  router.get('/', (req, res) => res.json(crosswords.summary(req.user)));
  router.get('/maps/:map', (req, res) => res.json(crosswords.mapLevels(req.user, req.params.map)));
  router.get('/daily', (req, res) => {
    const month = v.string(req.query.month, 'mes', { optional: true, field: 'month', pattern: /^\d{4}-(0[1-9]|1[0-2])$/, patternMessage: 'Ese mes no vale.' });
    res.json(crosswords.calendar(req.user, month));
  });

  router.get('/helps', (req, res) => res.json(crosswordHelps.status(req.user)));
  router.post('/helps/buy', limit('help'), (req, res) => {
    const body = v.object(req.body);
    const kind = v.oneOf(body.kind, 'ayuda', HELP_IDS, { field: 'kind' });
    const requestId = v.string(body.requestId, 'identificador de la compra', { field: 'requestId', min: 1, max: 64, pattern: REQUEST_ID, patternMessage: 'El identificador de la compra no es válido.' });
    res.json(crosswordHelps.buy(req.user.id, kind, requestId));
  });

  router.post('/plays', limit('open'), (req, res) => {
    const body = v.object(req.body);
    const again = v.boolean(body.again, 'otra vez', { default: false, field: 'again' });
    send(res, crosswords.open(req.user, playOf(body.play), { again, clues: cluesOf(req) }));
  });
  router.get('/plays/:play', (req, res) => send(res, crosswords.get(req.user, playOf(req.params.play), { clues: cluesOf(req) })));

  router.post('/plays/:play/word', limit('word'), (req, res) => {
    const body = v.object(req.body);
    const row = v.int(body.row, 'fila', { min: 0, field: 'row' });
    send(res, crosswords.word(req.user, playOf(req.params.play), { row, word: textOf(body) }, cluesOf(req)));
  });
  router.post('/plays/:play/help', limit('help'), (req, res) => {
    const body = v.object(req.body);
    const kind = v.oneOf(body.kind, 'ayuda', isTask(req.params.play) ? TASK_HELPS.kinds : HELP_IDS, { field: 'kind' });
    const row = v.int(body.row, 'fila', { min: 0, field: 'row' });
    const cell = v.int(body.cell, 'casilla', { min: 0, optional: true, field: 'cell' });
    const seen = v.int(body.seen, 'ayudas usadas', { min: 0, field: 'seen' });
    send(res, crosswords.help(req.user, playOf(req.params.play), { kind, row, cell, seen }, cluesOf(req)));
  });
  router.post('/plays/:play/secret', limit('secret'), (req, res) => {
    send(res, crosswords.secret(req.user, playOf(req.params.play), { word: textOf(v.object(req.body), 40) }, cluesOf(req)));
  });

  return { path: '/crosswords', router };
}
