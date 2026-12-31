// Dibuja y adivina (docs/DIBUJA.md §9.3): lo que no va en directo. Las mesas van por WebSocket; la lógica está en services/draw.js y services/draw/.
//
//   GET    /api/draw                              { groups: [{ id, name, color, teacher, play, open, mine, friends }], subjects, lists }     lo que necesita la pantalla de crear
//   GET    /api/draw/lists                        { lists: [{ id, name, words, at }] }
//   POST   /api/draw/lists { name, text }         { list, dropped: [{ word, why }] }      PUT /api/draw/lists/:id, lo mismo
//   DELETE /api/draw/lists/:id                    { ok: true }
//   GET    /api/draw/groups/:id                   { group: { id, name, color, grade }, play, last, notes, members: [{ id, name, avatar, frame, how, allowed }] }
//   PATCH  /api/draw/groups/:id { play }          { play }
//   PATCH  /api/draw/groups/:id/members/:user { how }      { id, how }
//   GET    /api/draw/groups/:id/notes             { total, notes: [{ id, at, word, sign, log, author, by, now }] }
//   DELETE /api/draw/groups/:id/notes/:note       { notes: n }
//   GET    /api/draw/groups/:id/words?days=       { from, played: { n, of }, missing: [{ id, name }], words: [{ type, name, word, times, hits }] }
//
// Menos la primera, todas son del profe, y cada clase, solo del suyo. Con el juego apagado siguen funcionando: puede ir preparando sus listas y mirar los avisos.
import { Router } from 'express';
import { errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';
import { PROGRESS_DAYS } from '../services/groupProgress.js';
import { assertTeacher } from '../services/groups/common.js';

const MINUTE = 60_000, READ = Object.freeze({ windowMs: MINUTE, max: 60 }), WRITE = Object.freeze({ windowMs: MINUTE, max: 30 });
const PLAYS = ['always', 'tables', 'never'], HOWS = ['tiles', 'write'];

export default function register(ctx) {
  const { draw, groups, users, friends } = ctx.services;
  if (!draw) return undefined;      // servidor de pruebas con solo la base
  const router = Router();
  router.use(ctx.auth.requireAuth);
  router.use((req, res, next) => { if (req.method === 'GET') ctx.limiter.consume('draw-read', req.user.id, READ); else ctx.limiter.consume('draw-write', req.user.id, WRITE); next(); });
  const listId = (req) => v.id(req.params.id, 'lista', { field: 'id' });
  const own = (req) => groups.requireOwned(req.user.id, v.id(req.params.id, 'clase', { field: 'id' }));

  router.get('/', (req, res) => {
    const me = req.user, mine = new Set(friends.friendIds(me.id));
    res.json({
      groups: draw.groupsOf(me.id).map(({ id, name, color, teacher, play }) => {
        const placed = ctx.services.tableRooms?.placeOf(me.id, id);
        return {
          id, name, color, teacher, play,
          open: (ctx.services.tableRooms?.openIn(id) ?? []).map(({ code, sign, people, max, config }) => ({ code, sign, people, max, config })),
          mine: placed ? { code: placed.code, sign: placed.sign } : null,
          friends: draw.membersOf(id).map((m) => m.id).filter((one) => mine.has(one)),
        };
      }),
      subjects: draw.subjects(),
      lists: me.isTeacher ? draw.lists.list(me.id).map(({ id, name, words }) => ({ id, name, count: words.length })) : [],
    });
  });

  // ───────── de aquí en adelante, solo cuentas de profe ─────────

  router.use((req, res, next) => { assertTeacher(req.user); next(); });

  router.get('/lists', (req, res) => { res.json({ lists: draw.lists.list(req.user.id) }); });
  router.post('/lists', (req, res) => { const { name, text } = v.object(req.body); res.json(draw.lists.save(req.user.id, { name, text })); });
  router.put('/lists/:id', (req, res) => { const { name, text } = v.object(req.body); res.json(draw.lists.save(req.user.id, { id: listId(req), name, text })); });
  router.delete('/lists/:id', (req, res) => { draw.lists.remove(req.user.id, listId(req)); res.json({ ok: true }); });

  router.get('/groups/:id', (req, res) => {
    const { id, name, color, grade } = own(req);
    res.json({
      group: { id, name, color, grade }, play: draw.playOf(id), last: draw.lastOf(id), notes: draw.notesOf(id),
      members: draw.membersOf(id).map((m) => { const { avatar, frame } = users.getById(m.id).equipped; return { id: m.id, name: m.name, avatar, frame, how: draw.howOf(m.id), allowed: m.allowed }; }),
    });
  });
  router.patch('/groups/:id', (req, res) => {
    const { id } = own(req), play = v.oneOf(v.object(req.body).play, 'cuándo se juega', PLAYS, { field: 'play' });
    res.json({ play: draw.setPlay(id, play) });
  });
  router.patch('/groups/:id/members/:user', (req, res) => {
    const { id } = own(req), user = v.id(req.params.user, 'alumno', { field: 'user' }), { how } = v.object(req.body);
    if (!draw.membersOf(id).some((m) => m.id === user)) throw errors.notFound('Ese alumno no está en esta clase.');
    res.json({ id: user, how: draw.setHow(user, how === null ? null : v.oneOf(how, 'cómo contesta', HOWS, { field: 'how' })) });
  });
  router.get('/groups/:id/notes', (req, res) => { res.json(draw.notes(own(req).id)); });
  router.delete('/groups/:id/notes/:note', (req, res) => { res.json({ notes: draw.seeNote(own(req).id, v.id(req.params.note, 'aviso', { field: 'note' })) }); });
  router.get('/groups/:id/words', (req, res) => {
    const { days } = req.query;
    res.json(draw.wordsOf(own(req).id, v.oneOf(days === undefined || days === 'all' ? days : Number(days), 'días', PROGRESS_DAYS, { field: 'days', default: 30 })));
  });

  return { path: '/draw', router };
}
