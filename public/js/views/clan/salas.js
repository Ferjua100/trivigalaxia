// Jugar con el clan (docs/CLAN.md §11): de «¿Alguien para una partida de cartas?» a la sala de siempre, con lo último que se eligió en ese juego, y su tarjeta en el chat.
//
//   GAMES[juego]              { icon, name } de las tarjetas
//   openRoom(ctx, juego)      la crea → { code, go() }. Lo que no se puede lo dice, o lleva a la sala en la que ya está → null
// Cada juego se pide cuando hace falta: aquí dentro no se carga ninguno.
import { TRIVIA_NAME, gradeToDifficulty } from '/shared/constants.js';
import { roomRoute } from '/js/online/room-path.js';

export const GAMES = {
  private: { icon: 'planeta', name: TRIVIA_NAME }, crosswords: { icon: 'crucigrama', name: 'Crucigramas' }, board: { icon: 'mapa', name: 'El Gran Viaje' }, cards: { icon: 'corona', name: 'La Última Carta' },
  chess: { icon: 'cerebro', name: 'Ajedrez' }, draw: { icon: 'editar', name: 'Dibuja y adivina' }, tournament: { icon: 'trofeo', name: 'Torneo' }, 'chess-tournament': { icon: 'trofeo', name: 'Torneo de ajedrez' },
};
const KEEP = ['pace', 'packIds', 'difficulty', 'rounds', 'questions', 'calm', 'surprises', 'cheers', 'fans', 'crowd'];

const MAKE = {
  async private() { const { roomClient: rc } = await import('/js/online/room-client.js'); await rc.connect({ timeout: 8000 }); return [(await rc.createRoom('private')).room.code, null]; },
  async crosswords(ctx) { const { cruciRooms: cr } = await import('/js/online/cruci-client.js'); await cr.connect({ timeout: 8000 }); return [(await cr.createRoom('duo', gradeToDifficulty(ctx.session.me?.grade ?? 3))).room.code, 'crosswords']; },
  async board(ctx) {
    const [{ boardRooms: br }, { proposal }, options] = await Promise.all([import('/js/online/board-client.js'), import('/js/views/viaje-sala/ajustes.js'), ctx.api.get('/board/options')]);
    await br.connect();
    return [(await br.create(proposal(options))).room.code, 'board'];
  },
  cards: () => table('cards', async () => (await import('/js/views/clasicos/comun.js')).savedConfig()),
  chess: () => table('chess', async () => (await import('/js/views/ajedrez/portal.js')).savedChess()),
  async tournament(ctx) {
    const [{ tournaments }, { TOURNAMENT_CONFIG }, { packs }] = await Promise.all([import('/js/online/tournament-client.js'), import('/shared/torneo/online.js'), ctx.api.get('/tournaments/options', { query: { kind: 'friends' } })]);
    const some = packs.filter((p) => !p.custom && p.enough[2]).map(({ id }) => [Math.random(), id]).sort(([a], [b]) => a - b).slice(0, 3).map(([, id]) => id);
    await tournaments.connect();
    await tournaments.create('friends', { ...Object.fromEntries(KEEP.map((key) => [key, TOURNAMENT_CONFIG[key]])), pace: 'corto', packIds: some });
    return [tournaments.tour.code, 'tournament'];
  },
};
async function table(game, config) { const { tables } = await import('/js/online/tables-client.js'); await tables.connect(); return [(await tables.create(game, await config())).code, 'classics']; }

export async function openRoom(ctx, game) {
  try {
    const [code, where] = await MAKE[game](ctx);
    return { code, go: () => ctx.navigate(roomRoute(where), { params: { code } }) };
  } catch (e) {
    (await import('/js/views/clasicos/comun.js')).enterError(ctx, e);
    return null;
  }
}
