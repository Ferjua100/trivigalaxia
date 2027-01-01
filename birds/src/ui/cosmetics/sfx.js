// Sonidos de cosméticos (dueño: agente cosmetics). Se registran al importar este módulo
// (lo importa ui/CosmeticRenderer.js). Sintetizados con AudioManager.tone/noise, como los de la v1.
import AudioManager from '../../core/AudioManager.js';

const SFX = {
  // brillo especial de los objetos LEGENDARIOS (arpegio mágico ascendente)
  cos_legendary(k) {
    const notes = [1047, 1319, 1568, 2093, 2637];
    notes.forEach((f, i) => this.tone({ freq: f, dur: 0.22, type: 'triangle', vol: 0.11 * k, delay: i * 0.055 }));
    this.tone({ freq: 3136, dur: 0.4, type: 'sine', vol: 0.05 * k, delay: 0.28 });
  },
  cos_pop(k) {
    this.tone({ freq: 520, to: 1300, dur: 0.12, type: 'sine', vol: 0.18 * k });
    this.noise({ dur: 0.12, vol: 0.08 * k, filter: 'highpass', freq: 3000 });
  },
  cos_twinkle(k) {
    [1760, 2217, 2637, 3520].forEach((f, i) => this.tone({ freq: f, dur: 0.16, type: 'sine', vol: 0.08 * k, delay: i * 0.07 }));
  },
  cos_magic(k) {
    this.noise({ dur: 0.5, vol: 0.12 * k, filter: 'bandpass', freq: 600, to: 2400, q: 2 });
    this.tone({ freq: 660, to: 1320, dur: 0.4, type: 'triangle', vol: 0.08 * k, delay: 0.05 });
  },
  cos_zap(k) {
    this.tone({ freq: 1800, to: 200, dur: 0.18, type: 'sawtooth', vol: 0.1 * k });
    this.noise({ dur: 0.22, vol: 0.14 * k, filter: 'highpass', freq: 2500 });
    this.tone({ freq: 1400, to: 300, dur: 0.12, type: 'square', vol: 0.05 * k, delay: 0.09 });
  },
  cos_crystal(k) {
    [2093, 2794, 3136].forEach((f, i) => this.tone({ freq: f, dur: 0.3, type: 'sine', vol: 0.09 * k, delay: i * 0.04 }));
    this.noise({ dur: 0.15, vol: 0.08 * k, filter: 'highpass', freq: 5000 });
  },
  cos_energy(k) {
    this.tone({ freq: 110, to: 440, dur: 0.45, type: 'sawtooth', vol: 0.1 * k });
    this.tone({ freq: 220, to: 880, dur: 0.45, type: 'sine', vol: 0.12 * k, delay: 0.04 });
    this.noise({ dur: 0.4, vol: 0.1 * k, filter: 'lowpass', freq: 400, to: 3000 });
  },
  // lanzamiento con estela legendaria
  cos_whoosh(k) {
    this.noise({ dur: 0.35, vol: 0.12 * k, filter: 'bandpass', freq: 400, to: 2200, q: 1.5 });
    this.tone({ freq: 880, to: 1760, dur: 0.25, type: 'triangle', vol: 0.05 * k, delay: 0.05 });
  },
};

for (const [name, fn] of Object.entries(SFX)) AudioManager.registerSfx(name, fn);

export default SFX;
