// Multiplica Birds en la web · se engancha al juego SIN tocarlo: por el aviso «qa:ready» que él mismo da al final de main.js.
import EventBus from '../src/core/EventBus.js';
import AudioManager from '../src/core/AudioManager.js';
import { puente, volumen } from './puente.js';
import { prepara, rutas } from './arte.js';
import Cuenta from './cuenta.js';
import './punteria.js';
import { ajusta } from './pantalla.js';
import { trazos } from './trazos.js';

window.__MB_INLINE_ASSETS = rutas;      // el juego ya sabe no pedir su manifest si se lo dan (core/AssetLoader.js, fetchManifest)

const escenaDe = (game) => game.scene.getScenes(true).map((s) => s.scene.key).filter((k) => k !== 'Overlay').at(-1) ?? null;

/** ¿Se está con una barra o un «Cargando…» delante? El menú del principio, y cualquier pantalla que aún espera sus dibujos. */
const cargando = (game) => !game.isBooted || game.scene.scenes.some(({ sys: { settings: { key, status } } }) => status === Phaser.Scenes.LOADING || (/^(Boot|Preload)$/.test(key) && status >= Phaser.Scenes.START && status <= Phaser.Scenes.RUNNING));

/** Entrar por una pantalla concreta (#/birds?abrir=vestir): desde el menú, para que al volver atrás se esté en él. Con un solo adorno, su ficha abierta y el botón «Poner» a mano. */
function entra(game) {
  const { cual, pajaro, probar } = puente.abrir ?? {}, menu = game.scene.getScene('Menu'), va = { vestir: ['Wardrobe', { birdId: pajaro, probar, item: probar?.length === 1 ? probar[0] : null }], album: ['Album', {}], cofres: Cuenta.datos.cofres.length && ['ChestOpen', {}] }[cual];
  if (va) menu.scene.start(...va);
}

EventBus.on('qa:ready', (MB) => {
  const { game } = MB;
  // con ellos se puede ganar un nivel sin jugarlo: solo existen en las pruebas
  if (puente.pruebas) window.__MB = MB;
  trazos(); prepara(game);
  if (game.isBooted) ajusta(game); else game.events.once('ready', () => ajusta(game));
  let parado = false, antes = null, entrado = false, carga = true;
  /** Con una ventana de la web delante, o la pestaña escondida, no se mueve ni suena nada. */
  function pausar(si) {
    if (si === parado) return;
    parado = si;
    if (si) game.pause(); else game.resume();
    const son = AudioManager.ctx;
    if (son) (si ? son.suspend() : son.resume()).catch(() => {});
  }
  // un clic mientras está parado no vuelve a encender el sonido
  const encender = AudioManager.unlock.bind(AudioManager);
  AudioManager.unlock = () => { if (!parado) encender(); };
  setInterval(() => { if (cargando(game) !== carga) puente.carga?.(carga = !carga); const ahora = escenaDe(game); if (ahora !== antes) puente.escena(antes = ahora); if (ahora === 'Menu' && !entrado) { entrado = true; entra(game); } }, 200);
  puente.listo({
    pausar,
    volumen(v) { Object.assign(volumen, v); AudioManager.applyVolumes(); },
    escena: () => escenaDe(game),
    cuenta: (datos) => Cuenta.pon(datos),
    /** Phaser escucha el ratón y los dedos también en la página de la web (`window.top`): si no los suelta, el juego entero se queda en la memoria después de quitar el marco. */
    dejar() { Cuenta.deja(); game.input?.mouse?.stopListeners(); game.input?.touch?.stopListeners(); },
  });
});
