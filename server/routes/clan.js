// El clan de la clase, para el alumno (docs/CLAN.md §16.1). Los permisos, en services/clanAccess.js; aquí no se decide nada.
// El chat va en clanChat.js y lo del profe en clanTeacher.js y clanTeacherChat.js. Los clanes de Operation Royale son otra cosa: royale-clanes.js.
import { Router } from 'express';
import { v } from '../lib/validate.js';

const WRITE_LIMIT = { windowMs: 60_000, max: 60 };

export default function register(ctx) {
  const { clan, clanAccess, clanMissions, clanVotes } = ctx.services;
  if (!clan) return undefined;
  const router = Router();
  router.use(ctx.auth.requireAuth);
  router.use((req, res, next) => {
    if (req.method !== 'GET') ctx.limiter.consume('clan-write', req.user.id, WRITE_LIMIT);
    next();
  });
  const groupId = (req) => v.id(req.params.id, 'clan', { field: 'id' });
  /** La clase, si puede con eso. */
  const allowed = (req, what) => { const id = groupId(req); clanAccess.check(req.user, id, what); return id; };

  router.get('/', (req, res) => { res.json({ clans: clan.list(req.user) }); });
  router.get('/:id', (req, res) => { res.json(clan.front(req.user, groupId(req))); });
  router.post('/:id/welcome', (req, res) => { res.json(clan.welcome(req.user, groupId(req))); });
  router.get('/:id/people', (req, res) => { res.json(clan.people(req.user, groupId(req))); });
  router.get('/:id/missions', (req, res) => { const id = allowed(req, 'clan'); res.json({ ...clanMissions.view(req.user.id, id), rewards: clanMissions.waiting(req.user.id) }); });
  router.post('/:id/claim', (req, res) => { allowed(req, 'clan'); res.json(clanMissions.claim(req.user.id)); });
  router.post('/:id/seen', (req, res) => { res.json(clan.see(req.user, groupId(req), req.body)); });
  router.get('/:id/vote', (req, res) => { res.json(clanVotes.mine(req.user.id, allowed(req, 'vote'))); });
  router.post('/:id/vote', (req, res) => { res.json(clanVotes.vote(req.user.id, allowed(req, 'vote'), req.body)); });
  return { path: '/clan', router };
}
