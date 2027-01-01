// Los emotes de muestra, con su ficha. dibuja(id) → promesa de <svg>
import * as gente from './gente.js';
import * as juegos from './juegos.js';
const DIBUJO = { ...gente, ...juegos };
export const MUESTRA = [
  ['risa', '¡Me parto!', 'raro', 'Trivial'], ['llanto', 'Lloro a mares', 'epico', 'Repaso'], ['baile', 'El bip-bop', 'epico', 'Nivel 20'], ['aplauso', '¡Plas, plas!', 'comun', 'De entrada'],
  ['piedra', 'De piedra', 'legendario', 'Trivial'], ['choca', '¡Choca esos cinco!', 'comun', 'De entrada'], ['chocados', '…y te la chocan', 'comun', 'Entre dos'], ['sueno', 'Qué sueñito', 'raro', 'Tienda'],
  ['fiesta', '¡Achís… confeti!', 'epico', 'Campaña'], ['animo', '¡Tú puedes!', 'comun', 'De entrada'], ['jaque', '¡Ay, mi rey!', 'epico', 'Ajedrez'], ['mascuatro', '¡Me cayó el +4!', 'epico', 'La Última Carta'],
  ['lapiz', '¡Echo humo!', 'raro', 'Crucigramas'], ['despegue', '¡Despegamos!', 'raro', 'Campaña'], ['hula', 'Hula-planeta', 'epico', 'El Gran Viaje'], ['escalera', 'Paso a paso', 'raro', 'Escalera'], ['globo', '¡Deberes hechos!', 'raro', 'Mis deberes'],
].map(([id, name, rarity, from]) => ({ id, name, rarity, from }));
export const dibuja = (id) => DIBUJO[id]();
