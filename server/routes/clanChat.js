// El chat del clan de la clase, para quien escribe en él (docs/CLAN.md §16.1). Escribir y recibir va por WebSocket: realtime/clan.js.
import { Router } from 'express';
import { v } from '../lib/validate.js';
import { pending } from '../services/clan/pending.js';

const WRITE_LIMIT = { windowMs: 60_000, max: 60 };

export default function register(ctx) {
  const { clanChat, clanAccess } = ctx.services;
  if (!clanChat) return undefined;
  const router = Router();
  router.use(ctx.auth.requireAuth);
  router.use((req, res, next) => {
    if (req.method !== 'GET') ctx.limiter.consume('clan-chat-write', req.user.id, WRITE_LIMIT);
    next();
  });
  const later = (req) => { clanAccess.check(req.user, v.id(req.params.id, 'clan', { field: 'id' }), 'chat'); throw pending(); };

  router.get('/:id/chat', later);
  router.patch('/:id/chat', later);
  router.post('/:id/chat/report', later);
  router.post('/:id/chat/help', later);
  router.delete('/:id/chat/:mid', later);
  return { path: '/clan', router };
}
