// Multiplica Birds · ADORNOS: comprarlos y elegir el que se busca (docs/BIRDS.md §6).
import { adornoPorId } from '../../../shared/birds/adornos.js';
import { buscar as elegir, darAdorno, pegaAdorno, precioDe } from '../../../shared/birds/cofres.js';
import { errors } from '../../lib/errors.js';
import { emptyRewards } from '../rewards.js';

/** @param {any} ctx  @param {ReturnType<import('./cuenta.js').crearCuenta>} cuenta */
export function crearAdornos(ctx, cuenta) {
  /** Lanza lo que impide comprarlo o buscarlo, dicho para quien juega. */
  function comprueba(id, armario) {
    const pega = pegaAdorno(id, armario);
    if (pega === 'no-existe') throw errors.notFound('Ese adorno no existe.');
    if (pega === 'ya-lo-tiene') throw errors.alreadyOwned();
    if (pega === 'solo-jugando') throw errors.locked(`Este adorno no se vende. ${adornoPorId(id).como}.`, { reason: pega });
    if (pega) throw errors.locked('Este adorno te espera al completar su mundo.', { reason: pega, mundo: adornoPorId(id).espera });
  }

  function comprar(userId, id) {
    const c = cuenta.lee(userId), { wallet, events } = ctx.services;
    comprueba(id, c.armario);
    const price = precioDe(id);
    wallet.spendCoins(userId, price, `shop:birds:${id}`);
    c.armario = darAdorno(c.armario, id);
    cuenta.apuntaAdorno(c, id, 'compra'); cuenta.apuntaCompra(userId, 'birds', id, price); cuenta.guarda(c);
    return { rewards: [events.emit('purchase', userId, { kind: 'birds', id, currency: 'coins', price, qty: 1 }), events.emit('birds_progress', userId, { adornos: [id] })] };
  }

  /** `junto`: ya tenía los trozos, y es suyo desde ahora. */
  function buscar(userId, id) {
    const c = cuenta.lee(userId);
    comprueba(id, c.armario);
    const { armario, junto } = elegir(c.armario, id);
    c.armario = armario;
    if (junto) cuenta.apuntaAdorno(c, junto, 'trozos');
    cuenta.guarda(c);
    return { junto, rewards: [junto ? ctx.services.events.emit('birds_progress', userId, { adornos: [junto] }) : emptyRewards()] };
  }

  return { comprar, buscar };
}
