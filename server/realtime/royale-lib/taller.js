// EL MOTOR DE LAS BATALLAS en el servidor: el mismo código que corre en la pantalla (royale/casa/batallas.js, juntado en server/royale/batallas.cjs).
// Con el contenido del juego ocupa unos cuantos MB, así que se carga con la primera batalla y se suelta cuando hace un rato que no hay ninguna.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { PAQUETE } from '../../../shared/royale/contrato.js';

const PROGRAMA = fileURLToPath(new URL('../../royale/batallas.cjs', import.meta.url));
const CONTENIDO = new URL(`../../../public${PAQUETE.contenido}`, import.meta.url);
const require = createRequire(import.meta.url);

export function creaTaller() {
  let motor = null, version = null;
  return {
    /** Cargado. La primera vez son unas décimas de segundo. */
    motor: () => (motor ??= require(PROGRAMA).crearBatallas(JSON.parse(readFileSync(CONTENIDO, 'utf8')))),
    cargado: () => motor !== null,
    /** Cambia si cambia el motor: la copia de una batalla solo vale para el mismo. */
    version: () => (version ??= createHash('sha256').update(readFileSync(PROGRAMA)).update(readFileSync(CONTENIDO)).digest('hex').slice(0, 16)),
    suelta() {
      motor = null;
      delete require.cache[PROGRAMA];
    },
  };
}
