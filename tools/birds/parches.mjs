// EN QUÉ se aparta birds/src del juego de origen (docs/BIRDS.md §2). Tres maneras, y ninguna a escondidas:
//   · PARCHES       tools/birds/parches/<archivo>.diff: unas líneas cambiadas. Cada una lleva el texto de antes, así que se puede quitar y queda el original, byte a byte.
//   · SUSTITUIDOS   el archivo entero lo hace otro de birds/casa/juego/. En su sitio queda una línea que lleva hasta él y quien lo usaba no se entera.
//   · QUITADOS      no se copia: lo hace ahora la web. Nadie lo importa.
// tools/birds/traer.mjs los aplica al copiar; tests/unit/birds-copia.test.js los quita y comprueba que lo que queda es lo del juego de origen.
//
// Para cambiar algo del juego: se edita birds/src y luego BIRDS_ORIGEN=… npm run birds:traer -- --parches, que vuelve a escribir los .diff.
// Antes: ¿se puede hacer desde birds/casa/, sin tocar el juego? Cargar por partes y pararse con una ventana delante se hacen así.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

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

export const PARCHES = Object.freeze(!existsSync(CARPETA) ? [] : readdirSync(CARPETA, { recursive: true }).filter((f) => f.endsWith('.diff')).map((f) => relative('.', f).replaceAll('\\', '/').slice(0, -5)).sort());

/** Los trozos de un .diff: { de, a, desde, hasta }, las líneas de antes y de ahora con las de alrededor, y dónde empiezan en cada uno (desde 0). */
function trozos(f) {
  const lista = [];
  for (const l of readFileSync(join(CARPETA, `${f}.diff`), 'utf8').split('\n')) {
    const m = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(l);
    if (m) lista.push({ de: [], a: [], desde: m[1] - (m[2] === '0' ? 0 : 1), hasta: m[3] - (m[4] === '0' ? 0 : 1) });
    else if (lista.length && ' -+'.includes(l[0]) && l !== '') { const t = lista.at(-1); if (l[0] !== '+') t.de.push(l.slice(1)); if (l[0] !== '-') t.a.push(l.slice(1)); }
  }
  return lista;
}
function cambia(f, texto, [antes, despues, sitio], que) {
  const lineas = texto.split('\n'), sale = [];
  let por = 0;
  for (const t of trozos(f)) {
    const en = t[sitio], hay = lineas.slice(en, en + t[antes].length);
    if (en < por || hay.join('\n') !== t[antes].join('\n')) throw new Error(`${f}: para ${que}, la línea ${en + 1} no es la que tenía que ser: ${hay[0]?.slice(0, 80)}`);
    sale.push(...lineas.slice(por, en), ...t[despues]); por = en + t[antes].length;
  }
  return [...sale, ...lineas.slice(por)].join('\n');
}
export const poner = (f, texto) => (PARCHES.includes(f) ? cambia(f, texto, ['de', 'a', 'desde'], 'poner el parche') : texto);
export const quitar = (f, texto) => (PARCHES.includes(f) ? cambia(f, texto, ['a', 'de', 'hasta'], 'quitar el parche') : texto);
