// Perfil público de un jugador: lo que otros niños pueden ver (nada sensible: ni ajustes, ni
// monedas, ni curso, ni fechas exactas de actividad). Días que ha venido, estadísticas, número de amigos, mes de
// alta y conexión, solo entre amigos.
import { leagueFor } from '../../shared/constants.js';
import { mundoAbierto } from '../../shared/birds/progreso.js';
import { MUNDOS } from '../../shared/birds/niveles.js';
import { errors } from '../lib/errors.js';
import { monthOf, gameDay } from '../lib/dates.js';

export const FEATURED_ACHIEVEMENTS = 6;

/**
 * @param {{ now: () => number, services: any }} ctx
 */
export default function createProfileService(ctx) {
  /** Lo suyo en Multiplica Birds: el último mundo que tiene abierto, sus estrellas, sus niveles y sus adornos. null si aún no ha superado ninguno. */
  function birdsOf(userId) {
    const b = ctx.services.birds?.hechos(userId);
    if (!b?.niveles) return null;
    return { mundo: MUNDOS.findLast((m) => mundoAbierto(m.id, b.porNivel)).id, estrellas: b.estrellas, niveles: b.niveles, adornos: b.adornos };
  }

  /**
   * Perfil público por apodo, visto por `viewer`.
   * @param {object} viewer User interno de quien mira
   * @param {string} username apodo (sin distinguir mayúsculas ni tildes)
   * @returns {object} ver docs/API.md §15. Lanza 'not_found' si no existe.
   */
  function get(viewer, username) {
    const { users, progression, packs, achievements, friends, stats, crosswords, classics, tournamentRecords } = ctx.services;
    const user = users.getByUsername(username);
    if (!user) throw errors.notFound('No encontramos a ningún jugador con ese apodo.');
    const relation = friends ? friends.relation(viewer.id, user.id) : viewer.id === user.id ? 'self' : 'none';
    // Lo más personal (días que ha venido, estadísticas, número de amigos, mes de alta y conexión) solo lo
    // ven sus amigos y él mismo. Quien no es amigo (también con una solicitud pendiente) ve el perfil
    // «de escaparate»: apodo, avatar, título, nivel, liga y trofeos, estrellas, planetas y logros.
    const close = relation === 'self' || relation === 'friend';
    return {
      ...users.toPublic(user),
      bestTrophies: user.bestTrophies,
      bestLeague: leagueFor(user.bestTrophies).id,
      memberSince: close ? monthOf(gameDay(user.createdAt)) : null,
      stars: progression.totalStars(user.id),
      packsOwned: packs.ownedIds(user.id).length,
      packsTotal: packs.list().length,
      streak: close ? { current: user.loginDays, best: user.loginDays } : null,      // los días que ha venido; `best`, para las pestañas de la versión 13
      achievements: {
        ...(achievements?.summary(user.id) ?? { unlocked: 0, total: 0 }),
        featured: achievements?.featured(user.id, FEATURED_ACHIEVEMENTS) ?? [],
      },
      // Las copas de sus torneos, a la vista de cualquiera: cuál y en qué mes. La clase y el día no salen de aquí (docs/TORNEO.md §10.3).
      // Entre ellas va la Copa de Ajedrez (`cup: 'ajedrez'`, docs/TORNEO-AJEDREZ.md §12): la junta tournamentRecords.publicCups. Las medallas no se enseñan a nadie más.
      tournamentCups: tournamentRecords?.publicCups(user.id) ?? [],
      crosswords: close ? crosswords?.records(user.id) ?? null : null,
      classics: close ? classics?.records(user.id) ?? null : null,
      birds: close ? birdsOf(user.id) : null,
      stats: close ? stats?.summary(user.id) ?? null : null,
      relation,
      friends: close ? friends?.countFriends(user.id) ?? 0 : null,
      online: close && friends ? friends.isOnline(user.id) : null,
    };
  }

  return { get };
}
