// Sustituye a src/ui/accountClient.js. El juego traía sus propias cuentas (apodo y clave) y su nube. Aquí se entra con la cuenta de MultiGalaxia y la partida es la de la cuenta:
// una sola, en el hueco de siempre, que llega y se va por el puente.
import { applyDeviceFields } from '../../src/persistence/deviceFields.js';
import { GUEST_SLOT } from '../../src/persistence/saveManager.js';
import { engancha } from '../arranque.js';
import { puente } from '../puente.js';

export async function bootAccount({ adapter, content, saveManagerFactory }) {
  const saveManager = saveManagerFactory(GUEST_SLOT), initial = await saveManager.load();
  initial.profile.name = puente.nombre;
  if (puente.clase) applyDeviceFields(initial, puente.clase);      // lo que ha puesto su profe, cada vez que se abre
  return { adapter, content, saveManager, initial };
}
/** ctx.account con lo justo: el juego pregunta por su estado ('signed' | 'guest' en origen) y por dónde empezar. */
export function installAccount(ctx) {
  ctx.account = { state: 'web', takeStart: () => null };
  engancha(ctx);
}
