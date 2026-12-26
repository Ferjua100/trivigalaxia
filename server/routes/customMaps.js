// Los mapas y planos que un profe puede poner en sus preguntas de tocar (docs/MAPAS.md §9), solo con cuenta de profe:
//   GET /    la lista, con los nombres de sus zonas. No es un fichero público porque dice qué es cada sitio. Los dibujos se bajan de uno en uno.
import { Router } from 'express';
import { assertTeacher } from '../services/groups/common.js';

export default function register(ctx) {
  const router = Router();
  router.get('/', ctx.auth.requireAuth, (req, res) => {
    assertTeacher(req.user, 'La lista de mapas es cosa de profes. La cuenta de profe se activa en la Zona de adultos.');
    // El navegador la guarda, pero pregunta siempre antes de usarla (ETag → 304), como la biblioteca de dibujos.
    res.set('Cache-Control', 'private, no-cache').json(ctx.services.maps.list());
  });
  return { path: '/custom-maps', router };
}
