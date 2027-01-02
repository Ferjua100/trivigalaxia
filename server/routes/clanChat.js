// El chat del clan de la clase, para quien escribe en él (docs/CLAN.md §16.1). Escribir y recibir va por WebSocket: realtime/clan.js.
import { Router } from 'express';
import { v } from '../lib/validate.js';

const WRITE_LIMIT = { windowMs: 60_000, max: 60 };

export default function register(ctx) {
  const { clanChat } = ctx.services;
  if (!clanChat) return undefined;
  const router = Router();
  router.use(ctx.auth.requireAuth);
  router.use((req, res, next) => {
    if (req.method !== 'GET') ctx.limiter.consume('clan-chat-write', req.user.id, WRITE_LIMIT);
    next();
  });
  const clanId = (req) => v.id(req.params.id, 'clan', { field: 'id' });
  const page = (value, field) => v.id(value, 'mensaje', { field, default: null });

  router.get('/:id/chat', (req, res) => { res.json(clanChat.view(req.user, clanId(req), { before: page(req.query.before, 'before'), after: page(req.query.after, 'after') })); });
  router.patch('/:id/chat', (req, res) => { const id = clanId(req); clanChat.assertIn(req.user, id); res.json(clanChat.setDotOff(req.user, id, v.boolean(v.object(req.body).dotOff, 'No avisarme', { field: 'dotOff' }))); });
  router.post('/:id/chat/report', (req, res) => { const id = clanId(req); clanChat.assertIn(req.user, id); res.json(clanChat.report(req.user, id, v.id(v.object(req.body).id, 'mensaje', { field: 'id' }))); });
  router.post('/:id/chat/help', (req, res) => { res.json(clanChat.help(req.user, clanId(req))); });
  router.delete('/:id/chat/:mid', (req, res) => { const id = clanId(req); clanChat.assertIn(req.user, id); res.json(clanChat.removeOwn(req.user, id, v.id(req.params.mid, 'mensaje', { field: 'mid' }))); });
  return { path: '/clan', router };
}
