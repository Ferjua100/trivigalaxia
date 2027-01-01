// Multiplica Birds · AYUDAS: Pista, Pájaro extra y Escudo de racha. Se guardan en la cuenta y se gastan dentro de un nivel (docs/BIRDS.md §6).
import { AYUDAS, TOPES_AYUDA, pegaAyuda } from '../../../shared/birds/economia.js';
import { errors } from '../../lib/errors.js';
import { emptyRewards } from '../rewards.js';

const RECUERDA_MS = 60 * 86_400_000;

/** @param {any} ctx  @param {ReturnType<import('./cuenta.js').crearCuenta>} cuenta */
export function crearAyudas(ctx, cuenta) {
  const sql = {
    note: ctx.db.prepare('INSERT OR IGNORE INTO birds_uses (user_id, clave, que, at) VALUES (?, ?, ?, ?)'),
    seen: ctx.db.prepare('SELECT 1 FROM birds_uses WHERE user_id = ? AND clave = ?').pluck(),
    forget: ctx.db.prepare('DELETE FROM birds_uses WHERE user_id = ? AND at < ?'),
  };
  /** true si ese toque es nuevo; false si ya había llegado. */
  const nuevo = (userId, clave, que) => { sql.forget.run(userId, ctx.now() - RECUERDA_MS); return sql.note.run(userId, clave, que, ctx.now()).changes === 1; };

  function comprar(userId, id, clave) {
    if (!nuevo(userId, clave, `compra:${id}`)) return { rewards: emptyRewards() };
    const c = cuenta.lee(userId), { wallet, events, users } = ctx.services, { nombre, precio } = AYUDAS[id], compradasHoy = c.compras[id] ?? 0;
    const pega = pegaAyuda(id, { monedas: users.getWallet(userId).coins, compradasHoy, guardadas: c.armario.ayudas[id] });
    if (pega === 'llena') throw errors.conflict(`Ya tienes ${TOPES_AYUDA.guardadas}. ¡Gasta alguna antes de comprar más!`, { reason: pega });
    if (pega === 'tope-del-dia') throw errors.conflict(`Hoy ya has comprado ${TOPES_AYUDA.dia}. ¡Mañana puedes comprar más!`, { reason: pega });
    wallet.spendCoins(userId, precio, `shop:birds:${id}`);                                       // si faltan monedas, lo dice ella
    c.armario.ayudas[id]++; c.compras[id] = compradasHoy + 1;
    cuenta.apuntaCompra(userId, 'birds_help', id, precio); cuenta.guarda(c);
    return { rewards: events.emit('purchase', userId, { kind: 'birds_help', id, currency: 'coins', price: precio, qty: 1, name: nombre }) };
  }

  /** Gasta una. `gastada` false: no le quedaba ninguna (en otra pestaña la ha gastado ya), y el nivel sigue. */
  function gastar(userId, id, clave) {
    const c = cuenta.lee(userId);
    if (!c.armario.ayudas[id]) return { gastada: sql.seen.get(userId, clave) === 1 };
    if (!nuevo(userId, clave, `gasto:${id}`)) return { gastada: true };
    c.armario.ayudas[id]--; cuenta.guarda(c);
    return { gastada: true };
  }

  return { comprar, gastar };
}
