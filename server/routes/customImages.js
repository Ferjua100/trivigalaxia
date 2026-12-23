// Imágenes para los paquetes de los profes (docs/IMAGENES.md §4), solo con cuenta de profe:
//   GET  /library   los dibujos del juego con su nombre. No es un fichero público porque dice qué es cada dibujo.
//   POST /          sube una foto. El cuerpo es la foto tal cual (image/jpeg o image/webp); lo que es de verdad lo comprueba
//                   lib/photo.js. Se sirven en GET /img/foto/<id> (server/index.js).
import { Router } from 'express';
import { errors } from '../lib/errors.js';
import { asyncHandler, readBinary } from '../lib/http.js';
import { assertTeacher } from '../services/groups/common.js';

const UPLOAD_LIMIT = { windowMs: 600_000, max: 120 }; // fotos por profe cada 10 minutos
const UPLOAD_TIMEOUT_MS = 60_000;

export default function register(ctx) {
  const router = Router();
  const { images } = ctx.services;
  const { maxBytes } = images.PHOTO_LIMITS;
  const tooLarge = `La foto pesa demasiado: como mucho pueden ser ${maxBytes / 1024} KB.`;

  router.get('/library', ctx.auth.requireAuth, (req, res) => {
    assertTeacher(req.user, 'La biblioteca de dibujos es cosa de profes. La cuenta de profe se activa en la Zona de adultos.');
    // El navegador la guarda, pero pregunta siempre antes de usarla (ETag → 304): en el ordenador de clase entran también alumnos.
    res.set('Cache-Control', 'private, no-cache').json({ library: images.library() });
  });

  // Quién es y cuántas lleva se mira ANTES de leer el cuerpo.
  router.post('/', ctx.auth.requireAuth, asyncHandler(async (req, res) => {
    assertTeacher(req.user, 'Subir fotos es cosa de profes. La cuenta de profe se activa en la Zona de adultos.');
    ctx.limiter.consume('custom-image', req.user.id, UPLOAD_LIMIT, 'Has subido muchas fotos seguidas. Espera un poco y sigue.');
    if (!req.is(['image/jpeg', 'image/webp'])) throw errors.validation('Solo valen fotos JPEG o WebP. Prueba con otra.', { field: 'image', reason: 'image_format' });
    const body = await readBinary(req, res, { maxBytes, timeoutMs: UPLOAD_TIMEOUT_MS, tooLarge });
    // Mientras llegaba la foto se ha podido borrar la cuenta o dejar de ser de profe.
    assertTeacher(ctx.services.users.getById(req.user.id));
    res.json({ image: images.addPhoto(req.user.id, body) });
  }));

  return { path: '/custom-images', router };
}
