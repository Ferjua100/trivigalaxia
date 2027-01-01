// EN QUÉ se aparta royale/src del juego de origen (docs/ROYALE.md §2). Tres maneras, y ninguna a escondidas:
//   · PARCHES       tools/royale/parches/<archivo>.diff: unas líneas cambiadas. Cada una lleva el texto de antes, así que se puede quitar y queda el original, byte a byte.
//   · SUSTITUIDOS   el archivo entero lo hace otro de royale/casa/juego/. En su sitio queda una línea que lleva hasta él y quien lo usaba no se entera.
//   · QUITADOS      no se copia: lo hace ahora la web. Nadie lo importa.
// tools/royale/traer.mjs los aplica al copiar; tests/unit/royale-copia.test.js los quita y comprueba que lo que queda es lo del juego de origen.
//
// Para cambiar algo del juego: se edita royale/src y luego ROYALE_ORIGEN=… npm run royale:traer -- --parches, que vuelve a escribir los .diff.
// Antes: ¿se puede hacer desde royale/casa/, sin tocar el juego?
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GAME_NAME } from '../../shared/constants.js';
import { parches } from '../parches-de-juego.mjs';

export const CARPETA = join(dirname(fileURLToPath(import.meta.url)), 'parches');
export const SUSTITUIDOS = Object.freeze({
  'ui/accountClient.js': `la cuenta y la partida son las de ${GAME_NAME}`,
  'vendor/firebase.js': `el juego en línea irá con el servidor de ${GAME_NAME}`,
  'net/rulesTemplate.js': 'las reglas eran del servidor de antes',
});
export const QUITADOS = Object.freeze({
  'ui/screens/account.js': `se entra con la cuenta de ${GAME_NAME}`,
  'ui/screens/teacherClasses.js': `las clases y las cuentas las lleva ${GAME_NAME}`,
  'ui/screens/teacherStudents.js': `las clases y las cuentas las lleva ${GAME_NAME}`,
});
export const puerta = (f) => `// [web] ${SUSTITUIDOS[f]}: royale/casa/juego/${f.split('/').at(-1)}\nexport * from '${'../'.repeat(f.split('/').length)}casa/juego/${f.split('/').at(-1)}';\n`;
export const { PARCHES, poner, quitar } = parches(CARPETA);
