// «El Gran Viaje» en línea: lo que hace falta para la pantalla de crear sala (docs/TABLERO-ONLINE.md §10.2). El juego va por WebSocket.
//   GET /api/board/options    planetas que puede elegir, su dificultad, las que están encendidas y los emblemas que se proponen
import { Router } from 'express';
import { BOARD_MODE, boardDifficulty, proposedEmblems } from '../../shared/tablero/online.js';
import { describePacks } from '../realtime/lib/config.js';

export default function register(ctx) {
  const router = Router();
  router.get('/options', ctx.auth.requireAuth, (req, res) => {
    const { boardRooms, control, online, users } = ctx.services, user = users.getById(req.user.id);
    online.assertAllowed(user, 'room');
    control.assertMode(BOARD_MODE.id);
    const difficulty = control.effectiveDifficulty(boardDifficulty(user.grade));
    res.json({ packs: describePacks(ctx, boardRooms.questions.usablePacks(user.id), user.id), difficulty, difficulties: boardRooms.questions.levels(), emblems: proposedEmblems(difficulty) });
  });
  return { path: '/board', router };
}
