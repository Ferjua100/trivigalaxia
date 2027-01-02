// El clan de la clase, para el alumno (docs/CLAN.md §16.1). Los permisos, en services/clanAccess.js; aquí no se decide nada.
// El chat va en clanChat.js y lo del profe en clanTeacher.js y clanTeacherChat.js. Los clanes de Operation Royale son otra cosa: royale-clanes.js.
import { Router } from 'express';
import { v } from '../lib/validate.js';
import { pending } from '../services/clan/pending.js';

const WRITE_LIMIT = { windowMs: 60_000, max: 60 };

export default function register(ctx) {
  const { clan, clanAccess } = ctx.services;
  if (!clan) return undefined;
  const router = Router();
  router.use(ctx.auth.requireAuth);
  router.use((req, res, next) => {
    if (req.method !== 'GET') ctx.limiter.consume('clan-write', req.user.id, WRITE_LIMIT);
    next();
  });
  const groupId = (req) => v.id(req.params.id, 'clan', { field: 'id' });
  /** Comprueba quién es y contesta que aún no está. */
  const later = (what) => (req) => { clanAccess.check(req.user, groupId(req), what); throw pending(); };

  router.get('/', (req, res) => { res.json({ clans: clan.list(req.user) }); });
  router.get('/:id', (req, res) => { res.json(clan.front(req.user, groupId(req))); });
  router.post('/:id/welcome', (req, res) => { res.json(clan.welcome(req.user, groupId(req))); });
  router.get('/:id/people', (req, res) => { res.json(clan.people(req.user, groupId(req))); });
  router.get('/:id/missions', later('clan'));
  router.post('/:id/claim', later('clan'));
  router.post('/:id/seen', later('clan'));
  router.get('/:id/vote', later('vote'));
  router.post('/:id/vote', later('vote'));
  return { path: '/clan', router };
}
