// Operation Royale (docs/ROYALE.md §4). Lógica en services/royale.js.
//
//   GET /api/royale/save                          { rev, save, linea, clase, cuenta, nueva? }    linea: si está abierto el juego en línea (docs/ROYALE-EN-LINEA.md) · clase: lo que ha puesto su profe en la Zona del profesor, o null · cuenta: las monedas (§6) · nueva: sin partida, la primera
//   PUT /api/royale/save?user=&rev=&writer=&seq=  { rev, cuenta, quedan?, corrige? } { save, ordenes, mates }, o la partida sola
//   PUT /api/royale/clase?user=                   { ok }                  solo profes: lo que vale para sus clases
import { Router } from 'express';
import { ORDENES, ROYALE } from '../../shared/royale/contrato.js';
import { rutasDePartida } from '../lib/partida-guardada.js';

export default function register(ctx) {
  // La clave va SIEMPRE: el mapa de juegos espera a tener la de todos los juegos (noticesReady(), en public/js/core/games.js).
  ctx.registry.addMeNotice(ROYALE, () => true);
  const { royale } = ctx.services;
  if (!royale) return undefined;
  const router = Router();
  rutasDePartida(ctx, router, { nombre: 'royale', partida: royale, maxZip: ORDENES.maxZip, mas: (userId) => ({ linea: String(ctx.services.royaleLinea?.abierto() ?? false), clase: royale.clase(userId) ?? 'null', ...Object.fromEntries(Object.entries(royale.abre(userId)).map(([k, x]) => [k, JSON.stringify(x)])) }) });
  router.put('/clase', (req, res) => {
    ctx.limiter.consume('royale-clase', req.user.id, { windowMs: 60_000, max: 40 });
    royale.ponClase(req.user.id, req.body);
    res.json({ ok: true });
  });
  return { path: '/royale', router };
}
