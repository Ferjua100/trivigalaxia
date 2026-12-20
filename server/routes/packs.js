// Planetas: lista con el estado del jugador (propio, desbloqueo, progreso de aventura, nº de preguntas).
import { Router } from 'express';
import { ADVENTURE } from '../../shared/constants.js';
import { errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';

export default function register(ctx) {
  const router = Router();
  const { packs } = ctx.services;

  /** Vista para visitantes sin sesión: solo metadatos públicos. */
  const anonymousView = (pack) => ({ ...packs.toPublic(pack), owned: false, unlockProgress: null, adventure: null });

  router.get('/', ctx.auth.optionalAuth, (req, res) => {
    if (!req.user) return res.json({ packs: packs.list().map(anonymousView), totals: null, trial: null });
    const list = packs.listForUser(req.user);
    const usedPackId = packs.trialPackToday(req.user.id);
    return res.json({
      packs: list,
      totals: {
        total: list.length,
        owned: list.filter((p) => p.owned).length,
        stars: list.reduce((sum, p) => sum + p.adventure.stars, 0),
        maxStars: list.length * ADVENTURE.levelsPerPlanet * 3,
      },
      // «Prueba del día»: una partida al día con un planeta bloqueado.
      trial: { available: usedPackId === null, usedPackId },
    });
  });

  router.get('/:id', ctx.auth.optionalAuth, (req, res) => {
    const id = v.string(req.params.id, 'planeta', { max: 40 });
    const pack = packs.get(id);
    if (!pack) throw errors.notFound('Ese planeta no existe.');
    if (!req.user) return res.json({ pack: anonymousView(pack) });
    return res.json({ pack: packs.listForUser(req.user).find((p) => p.id === id) });
  });

  return { path: '/packs', router };
}
