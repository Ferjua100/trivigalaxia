// Sonidos para los paquetes de los profes (docs/SONIDO.md §5), solo con cuenta de profe:
//   GET  /library   los sonidos del juego con lo que se oye. No es un fichero público porque da las respuestas.
//   POST /          sube un sonido. El cuerpo es el WAV tal cual (audio/wav, mono, 16 kHz, 16 bits, hasta 12 s); lo que es
//                   de verdad lo comprueba lib/audio.js. Se sirven en GET /snd/audio/<id> (server/index.js).
import { Router } from 'express';
import { errors } from '../lib/errors.js';
import { asyncHandler, readBinary } from '../lib/http.js';
import { assertTeacher } from '../services/groups/common.js';

const UPLOAD_LIMIT = { windowMs: 600_000, max: 120 }; // sonidos por profe cada 10 minutos
const UPLOAD_TIMEOUT_MS = 60_000;

export default function register(ctx) {
  const router = Router();
  const { sounds } = ctx.services;
  const { maxBytes, maxMs } = sounds.AUDIO_LIMITS;
  const tooLarge = `El sonido es demasiado largo: como mucho puede durar ${maxMs / 1000} segundos.`;
  const tooSlow = 'El sonido está tardando demasiado en llegar. Vuelve a intentarlo.';

  router.get('/library', ctx.auth.requireAuth, (req, res) => {
    assertTeacher(req.user, 'La biblioteca de sonidos es cosa de profes. La cuenta de profe se activa en la Zona de adultos.');
    // El navegador la guarda, pero pregunta siempre antes de usarla (ETag → 304): en el ordenador de clase entran también alumnos.
    res.set('Cache-Control', 'private, no-cache').json({ library: sounds.library() });
  });

  // Quién es y cuántos lleva se mira ANTES de leer el cuerpo.
  router.post('/', ctx.auth.requireAuth, asyncHandler(async (req, res) => {
    assertTeacher(req.user, 'Subir sonidos es cosa de profes. La cuenta de profe se activa en la Zona de adultos.');
    ctx.limiter.consume('custom-sound', req.user.id, UPLOAD_LIMIT, 'Has subido muchos sonidos seguidos. Espera un poco y sigue.');
    if (!req.is(['audio/wav', 'audio/x-wav', 'audio/wave'])) throw errors.validation('Ese archivo no es un sonido que valga. Prueba con otro.', { field: 'sound', reason: 'sound_format' });
    const body = await readBinary(req, res, { maxBytes, timeoutMs: UPLOAD_TIMEOUT_MS, tooLarge, tooSlow });
    // Mientras llegaba el sonido se ha podido borrar la cuenta o dejar de ser de profe.
    assertTeacher(ctx.services.users.getById(req.user.id));
    res.json({ sound: sounds.addSound(req.user.id, body) });
  }));

  return { path: '/custom-sounds', router };
}
