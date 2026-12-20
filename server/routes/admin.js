// Administración: solo para los apodos de ADMIN_USERS. Lógica en services/admin.js.
import { Router } from 'express';

export default function register(ctx) {
  const router = Router();
  router.use(ctx.auth.requireAdmin);

  router.get('/stats', (req, res) => {
    res.json(ctx.services.admin.stats());
  });

  return { path: '/admin', router };
}
