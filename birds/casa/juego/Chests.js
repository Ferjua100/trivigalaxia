// Multiplica Birds en la web · en lugar de src/progression/Chests.js. Los cofres son los de la cuenta: aquí se cuentan y se pintan; qué sale lo decide el servidor.
// Solo hay dos, «Cofre de adornos» y «Gran cofre de adornos», con cualquiera de los cinco dibujos que ya traía el juego.
import { GRAN, NORMAL } from '../../../shared/cofres-de-juego.js';
import { NOMBRES } from '../../../shared/birds/cofres.js';
import Cuenta, { CAJA } from '../cuenta.js';

const ficha = (id, color, clase) => ({ id, name: NOMBRES[clase], color, texture: `chest_${id}` });
export const TIER_INFO = Object.freeze({ wood: ficha('wood', 0x9c6b3c, NORMAL), silver: ficha('silver', 0xb8c4d0, NORMAL), gold: ficha('gold', 0xffc93c, NORMAL), epic: ficha('epic', 0x9c4dff, GRAN), legend: ficha('legend', 0xff6ad5, GRAN) });

const Chests = {
  TIER_INFO,
  /** Los que están por abrir, los mejores delante: [{ id, motivo, clase, dibujo, tier }] */
  lista: () => Cuenta.datos.cofres.map((c) => ({ ...c, tier: CAJA[c.dibujo] ?? 'wood' })).sort((a, b) => (b.clase === GRAN) - (a.clase === GRAN)),
  count: () => Cuenta.datos.cofres.length,
  best() { return this.lista()[0]?.tier ?? null; },
  // Lo que daba el juego por su cuenta ya no lo da nadie más que el servidor
  grant: () => null, grantOnce: () => null,
};
export default Chests;
export { Chests };
