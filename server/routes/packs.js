// Planetas: lista con el estado del jugador (propio, desbloqueo, progreso de aventura, nº de preguntas). Los paquetes de
// profe van aparte, en `teacherPacks`: no son planetas ni cuentan en los totales.
import { Router } from 'express';
import { ADVENTURE } from '../../shared/constants.js';
import { errors } from '../lib/errors.js';
import { v } from '../lib/validate.js';

export default function register(ctx) {
  const router = Router();
  const { packs, control, access } = ctx.services;

  /** Vista para visitantes sin sesión: solo metadatos públicos (los planetas apagados por el profe no salen). */
  const anonymousView = (pack) => ({ ...packs.toPublic(pack), owned: false, off: false, unlockProgress: null, adventure: null });
  const isVisible = (user, pack) => control.isPackVisible(user, pack.id, pack.owned);

  router.get('/', ctx.auth.optionalAuth, (req, res) => {
    if (!req.user) return res.json({ packs: control.activePacks().map(anonymousView), teacherPacks: [], totals: null, trial: null });
    const list = packs.listForUser(req.user);
    const usedPackId = packs.trialPackToday(req.user.id);
    return res.json({
      packs: list.filter((pack) => isVisible(req.user, pack)),
      teacherPacks: ctx.services.customPacks?.teacherPacks(req.user) ?? [],
      // Los totales de la colección no cambian por apagar un planeta.
      totals: {
        total: list.length,
        owned: list.filter(access.isOwn).length,
        stars: list.reduce((sum, p) => sum + p.adventure.stars, 0),
        maxStars: list.length * ADVENTURE.levelsPerPlanet * 3,
      },
      // «Prueba del día»: una partida al día con un planeta bloqueado.
      trial: { available: usedPackId === null, usedPackId },
    });
  });

  router.get('/:id', ctx.auth.optionalAuth, (req, res) => {
    const id = v.string(req.params.id, 'planeta', { max: 40 });
    const found = packs.getOrThrow(id);
    const pack = req.user ? packs.listForUser(req.user).find((p) => p.id === id) : anonymousView(found);
    if (!isVisible(req.user, pack)) throw errors.notFound('Ese planeta no está en el juego por ahora.');
    return res.json({ pack });
  });

  return { path: '/packs', router };
}
