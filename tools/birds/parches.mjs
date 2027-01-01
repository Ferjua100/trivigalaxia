// EN QUÉ se aparta birds/src del juego de origen (docs/BIRDS.md §2). Tres maneras, y ninguna a escondidas:
//   · PARCHES       tools/birds/parches/<archivo>.diff: unas líneas cambiadas. Cada una lleva el texto de antes, así que se puede quitar y queda el original, byte a byte.
//   · SUSTITUIDOS   el archivo entero lo hace otro de birds/casa/juego/. En su sitio queda una línea que lleva hasta él y quien lo usaba no se entera.
//   · QUITADOS      no se copia: lo hace ahora la web. Nadie lo importa.
// tools/birds/traer.mjs los aplica al copiar; tests/unit/birds-copia.test.js los quita y comprueba que lo que queda es lo del juego de origen.
//
// Para cambiar algo del juego: se edita birds/src y luego BIRDS_ORIGEN=… npm run birds:traer -- --parches, que vuelve a escribir los .diff.
// Antes: ¿se puede hacer desde birds/casa/, sin tocar el juego? Cargar por partes y pararse con una ventana delante se hacen así.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parches } from '../parches-de-juego.mjs';

export const CARPETA = join(dirname(fileURLToPath(import.meta.url)), 'parches');

/** Monedas, nivel, cofres y premios son de la cuenta (docs/BIRDS.md §6). */
export const SUSTITUIDOS = Object.freeze({
  'progression/Progression.js': 'monedas, nivel, pájaros y ayudas salen de la cuenta',
  'progression/index.js': 'los cofres, las misiones y los logros los da el servidor',
  'progression/Chests.js': 'los cofres son los de la cuenta',
  'progression/WorldRewards.js': 'los premios de mundo y de jefe los da el servidor',
  'scenes/ChestOpenScene.js': 'la pantalla de los cofres de adornos',
});
export const QUITADOS = Object.freeze({
  'scenes/ShopScene.js': 'la tienda es la de la web',
  'scenes/ProfileScene.js': 'el perfil es el de la web',
  'scenes/StatsScene.js': 'lo suyo está en el álbum, y lo del profe, en su panel',
  'scenes/AchievementsScene.js': 'los logros son los de la web',
  'progression/Achievements.js': 'los logros son los de la web',
  'progression/DailyMissions.js': 'las misiones son las de la web',
  'progression/ShopOffers.js': 'la tienda es la de la web',
  'data/missions.js': 'las misiones son las de la web',
  'ui/ProfileTag.js': 'la placa del jugador solo salía en pantallas que ya no están',
  'ui/RewardPopup.js': 'no lo usa ninguna pantalla',
});
export const puerta = (f) => { const a = `${'../'.repeat(f.split('/').length)}casa/juego/${f.split('/').at(-1)}`; return `// [web] ${SUSTITUIDOS[f]}: birds/casa/juego/${f.split('/').at(-1)}\nexport * from '${a}';\nexport { default } from '${a}';\n`; };

export const { PARCHES, poner, quitar } = parches(CARPETA);
