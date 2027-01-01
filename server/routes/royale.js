// Multiplication Royale (docs/ROYALE.md §4). Lógica en services/royale.js.
//
//   GET /api/royale/save                          { rev, save, clase }    clase: lo que ha puesto su profe en la Zona del profesor, o null
//   PUT /api/royale/save?user=&rev=&writer=&seq=  { rev }
//   PUT /api/royale/clase?user=                   { ok }                  solo profes: lo que vale para sus clases
import { Router } from 'express';
import { PARTIDA, ROYALE } from '../../shared/royale/contrato.js';
import { rutasDePartida } from '../lib/partida-guardada.js';

export default function register(ctx) {
  // La clave va SIEMPRE: el mapa de juegos espera a tener la de todos los juegos (noticesReady(), en public/js/core/games.js).
  ctx.registry.addMeNotice(ROYALE, () => true);
  const { royale } = ctx.services;
  if (!royale) return undefined;
  const router = Router();
  rutasDePartida(ctx, router, { nombre: 'royale', partida: royale, maxZip: PARTIDA.maxZip, mas: (userId) => ({ clase: royale.clase(userId) ?? 'null' }) });
  router.put('/clase', (req, res) => {
    ctx.limiter.consume('royale-clase', req.user.id, { windowMs: 60_000, max: 40 });
    royale.ponClase(req.user.id, req.body);
    res.json({ ok: true });
  });
  return { path: '/royale', router };
}
