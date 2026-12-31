// LO ÚNICO en que birds/src se aparta del juego de origen (docs/BIRDS.md §2). Cada parche: el texto de antes, que tiene que estar UNA vez, y el de ahora.
// tools/birds/traer.mjs los pone al copiar; tests/unit/birds-copia.test.js los quita y comprueba que lo que queda es, byte a byte, el original.
//
// Antes de añadir uno: ¿se puede hacer desde birds/casa/, sin tocar el juego? Lo de cargar por partes y pararse con una ventana delante se hace así.
export const PARCHES = {
  'core/SaveManager.js': [
    // la partida no se guarda en el navegador: la lleva la página de la web a la cuenta
    ["import { SAVE_KEY } from '../config/constants.js';", "import { SAVE_KEY } from '../config/constants.js';\nimport { almacen, nombre } from '../../casa/puente.js'; // [web]"],
    ['    const ls = window.localStorage;', '    const ls = almacen; // [web]'],
    ['    txt = window.localStorage.getItem(SAVE_KEY);', '    txt = almacen.getItem(SAVE_KEY); // [web]'],
    ['    window.localStorage.setItem(SAVE_KEY, txt);', '    almacen.setItem(SAVE_KEY, txt); // [web]'],
    // el nombre del jugador es el de su cuenta
    ["    player: { name: 'Jugador', xp: 0,", "    player: { name: nombre(), xp: 0,"],
    ["      playerName: 'Jugador',", '      playerName: nombre(),'],
  ],
  'scenes/SettingsScene.js': [
    // …así que aquí no se cambia: sin el botón «Cambiar»
    ['    left.add(this.nameBtn);', '    this.nameBtn.destroy(); // [web] el nombre es el de la cuenta'],
  ],
  'core/AudioManager.js': [
    // manda también el sonido general de la web
    ["import EventBus from './EventBus.js';", "import EventBus from './EventBus.js';\nimport { volumen } from '../../casa/puente.js'; // [web]"],
    ['this.sfxGain.gain.setTargetAtTime(clamp01(s.sfx), t, 0.05);', 'this.sfxGain.gain.setTargetAtTime(clamp01(s.sfx) * volumen.efectos, t, 0.05);'],
    ['this.musicGain.gain.setTargetAtTime(clamp01(s.music) * 0.35, t, 0.1);', 'this.musicGain.gain.setTargetAtTime(clamp01(s.music) * 0.35 * volumen.musica, t, 0.1);'],
  ],
};

const veces = (texto, trozo) => texto.split(trozo).length - 1;
function cambia(archivo, texto, pares, que) {
  for (const [de, a] of pares) {
    if (veces(texto, de) !== 1) throw new Error(`${archivo}: para ${que}, esto tenía que estar una vez y está ${veces(texto, de)}: ${de.slice(0, 80)}`);
    texto = texto.replace(de, () => a);
  }
  return texto;
}
export const poner = (archivo, texto) => cambia(archivo, texto, PARCHES[archivo] ?? [], 'poner el parche');
export const quitar = (archivo, texto) => cambia(archivo, texto, (PARCHES[archivo] ?? []).toReversed().map(([de, a]) => [a, de]), 'quitar el parche');
