// Perfil público de un jugador: lo que otros niños pueden ver (nada sensible: ni ajustes, ni
// monedas, ni curso, ni fechas exactas de actividad).
import { leagueFor } from '../../shared/constants.js';
import { errors } from '../lib/errors.js';
import { monthOf, gameDay } from '../lib/dates.js';

export const FEATURED_ACHIEVEMENTS = 6;

/**
 * @param {{ now: () => number, services: any }} ctx
 */
export default function createProfileService(ctx) {
  /**
   * Perfil público por apodo, visto por `viewer`.
   * @param {object} viewer User interno de quien mira
   * @param {string} username apodo (sin distinguir mayúsculas ni tildes)
   * @returns {object} ver docs/API.md §15. Lanza 'not_found' si no existe.
   */
  function get(viewer, username) {
    const { users, progression, packs, achievements, friends, stats } = ctx.services;
    const user = users.getByUsername(username);
    if (!user) throw errors.notFound('No encontramos a ningún jugador con ese apodo.');
    const relation = friends ? friends.relation(viewer.id, user.id) : viewer.id === user.id ? 'self' : 'none';
    const canSeePresence = relation === 'self' || relation === 'friend';
    return {
      ...users.toPublic(user),
      bestTrophies: user.bestTrophies,
      bestLeague: leagueFor(user.bestTrophies).id,
      memberSince: monthOf(gameDay(user.createdAt)),
      stars: progression.totalStars(user.id),
      packsOwned: packs.ownedIds(user.id).length,
      packsTotal: packs.list().length,
      streak: { current: user.loginStreak, best: user.bestLoginStreak },
      achievements: {
        ...(achievements?.summary(user.id) ?? { unlocked: 0, total: 0 }),
        featured: achievements?.featured(user.id, FEATURED_ACHIEVEMENTS) ?? [],
      },
      stats: stats?.summary(user.id) ?? null,
      relation,
      friends: friends?.countFriends(user.id) ?? 0,
      // La conexión solo se enseña entre amigos.
      online: canSeePresence && friends ? friends.isOnline(user.id) : null,
    };
  }

  return { get };
}
