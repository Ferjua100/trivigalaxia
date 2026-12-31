// Arranque: conecta el sistema de recompensas y espera (con límite) a que carguen las fuentes
// de Google antes de pasar a Preload.
import { initProgression } from '../progression/index.js';
export default class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create() {
    // monedas, XP, logros, misiones, cofres + capa de avisos 'Overlay' (idempotente)
    try {
      initProgression(this.game);
    } catch (e) {
      console.error('[Boot] initProgression', e);
    }
    const go = () => {
      if (this.started) return;
      this.started = true;
      this.scene.start('Preload');
    };
    try {
      if (document.fonts && document.fonts.load) {
        Promise.all([
          document.fonts.load('700 48px "Fredoka"'),
          document.fonts.load('700 48px "Baloo 2"'),
          document.fonts.load('600 48px "Fredoka"'),
        ])
          .then(go)
          .catch(go);
        // si no hay red (fuentes no disponibles) no esperamos más de 2,5 s
        setTimeout(go, 2500);
      } else go();
    } catch (e) {
      go();
    }
  }
}
