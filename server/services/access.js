// Permiso de las cuentas de profe (docs/CONTROL.md §1.6): lo tienen todo ABIERTO para poder enseñarlo. Es el ÚNICO sitio que lo decide.
//
// Es un permiso que se calcula cada vez, no un regalo que se guarda: aquí no se escribe nada en lo que tiene la cuenta, y por eso se abre al
// hacerse profe y se cierra al dejar de serlo sin tener que deshacer nada. «Tener» algo (packs.owns, inventory.ownsItem, guides.owns, las
// estrellas...) sigue siendo haberlo ganado o comprado: de ahí salen los logros, los recuentos, los cofres y los desbloqueos. Quien pregunte
// si se puede USAR una cosa pregunta aquí; quien CUENTE lo que tiene alguien pregunta a esos servicios.
// Lo que un profe apaga en el Panel es otra cosa (services/control.js) y no se abre por esto.
import { DEFAULT_EQUIPPED } from '../../shared/catalog.js';
import { DEFAULT_GUIDE } from '../../shared/guides.js';
import { errors } from '../lib/errors.js';

/** Lo que se le dice si intenta comprar algo que ya puede usar: no se le cobra. */
const NO_NEED = 'Ya lo tienes abierto por ser profe: no te hace falta comprarlo.';

/** @param {{ db: import('better-sqlite3').Database, now: () => number, services: any }} ctx */
export default function createAccessService(ctx) {
  const teacher = ctx.db.prepare('SELECT is_teacher FROM users WHERE id = ?').pluck();
  const worn = ctx.db.prepare('SELECT equipped_avatar AS avatar, equipped_frame AS frame, equipped_theme AS theme, equipped_title AS title, equipped_guide AS guide FROM users WHERE id = ?');
  const wear = ctx.db.prepare(`UPDATE users SET equipped_avatar = @avatar, equipped_frame = @frame, equipped_theme = @theme, equipped_title = @title,
    equipped_guide = @guide, updated_at = @now WHERE id = @userId`);

  /** ¿Lo tiene todo abierto? @param {number|{ isTeacher: boolean }|null|undefined} who id o User interno */
  const opensAll = (who) => (who && typeof who === 'object' ? who.isTeacher === true : teacher.get(who ?? null) === 1);

  /** ¿Puede jugar ese planeta? Suyo o abierto. Si está apagado lo dice services/control.js. */
  const canPlay = (userId, packId) => ctx.services.packs.owns(userId, packId) || (opensAll(userId) && ctx.services.packs.get(packId) !== null);

  /** ids de los planetas que puede jugar, en el orden del juego. */
  const playableIds = (userId) => (opensAll(userId) ? ctx.services.packs.list().map((pack) => pack.id) : ctx.services.packs.ownedIds(userId));

  /** ¿Puede ponerse ese cosmético (del catálogo)? */
  const canWear = (userId, kind, itemId) => ctx.services.inventory.ownsItem(userId, kind, itemId) || opensAll(userId);

  /**
   * El campo `key` (owned, open, unlocked) de una vista: `own` es lo que le toca por lo que ha hecho o comprado. Lo que solo está abierto por ser
   * profe sale también como `true`, para que lo abran los clientes de siempre, y además con `byTeacher: true`. A los demás no les cambia nada.
   * @param {boolean} all opensAll() de quien mira
   */
  const field = (key, own, all) => (all && !own ? { [key]: true, byTeacher: true } : { [key]: own });

  /** ¿Es suyo de verdad? Para contar sobre vistas hechas con field('owned', ...). */
  const isOwn = (view) => view.owned && !view.byTeacher;

  /** Antes de cobrar algo que solo se compra una vez. */
  function assertWorthBuying(userId) {
    if (opensAll(userId)) throw errors.alreadyOwned(NO_NEED, { reason: 'by_teacher' });
  }

  /** Ha dejado de ser profe: lo que lleve puesto sin ser suyo pasa a ser lo de siempre. Lo demás se cierra solo. */
  function takeOff(userId) {
    const { inventory, guides } = ctx.services;
    const now = worn.get(userId);
    if (!now) return;
    const next = Object.fromEntries(Object.entries(DEFAULT_EQUIPPED).map(([kind, basic]) => [kind, inventory.ownsItem(userId, kind, now[kind]) ? now[kind] : basic]));
    next.guide = !guides || guides.owns(userId, now.guide) ? now.guide : DEFAULT_GUIDE;
    if (Object.keys(next).some((kind) => next[kind] !== now[kind])) wear.run({ ...next, userId, now: ctx.now() });
  }

  return { opensAll, canPlay, playableIds, canWear, field, isOwn, assertWorthBuying, takeOff };
}
