// Sonidos 4.0 de los SEIS JEFES ADICIONALES (guaridas). Dueño: agente `bosses`. Formato de audio/world8.js.
// La MÚSICA propia de cada uno ('lair_spider', 'lair_colossus', 'lair_phoenix', 'lair_phoenix2', 'lair_kraken',
// 'lair_skeleton', 'lair_meteor') se registra en entities/bosses/v4/lairKit.js con bossTheme() de BossBase.
// (Los jefes finales 9-12 tienen sus sonidos en audio/v4w9…12.js.)
//
// Cada efecto es una lista de capas: ['t', freq, to|null, dur, tipo, vol, delay?] (tono) o
// ['n', dur, vol, filtro, freq, to|null, q?, delay?] (ruido). `mk` las convierte en la función que pide AudioManager.
const mk = (layers) =>
  function (k) {
    for (const l of layers) {
      if (l[0] === 't') this.tone({ freq: l[1], to: l[2], dur: l[3], type: l[4], vol: l[5] * k, delay: l[6] || 0 });
      else this.noise({ dur: l[1], vol: l[2] * k, filter: l[3], freq: l[4], to: l[5], q: l[6] || 1, delay: l[7] || 0 });
    }
  };

const DEFS = {
  // ------------------------------------------------------------ comunes
  lair_piece_hit: [['t', 520, 300, 0.1, 'square', 0.07], ['n', 0.07, 0.14, 'bandpass', 2400, null, 2]],
  lair_piece_break: [['n', 0.28, 0.24, 'highpass', 1800, 600], ['t', 700, 180, 0.3, 'triangle', 0.12], ['t', 1400, 500, 0.18, 'sine', 0.08, 0.04]],
  lair_thud: [['t', 110, 38, 0.3, 'sine', 0.45], ['n', 0.18, 0.2, 'lowpass', 500, null]],
  lair_heal: [['t', 520, 780, 0.18, 'sine', 0.14], ['t', 780, 1040, 0.2, 'sine', 0.12, 0.12], ['t', 1040, 1560, 0.3, 'triangle', 0.08, 0.24]],
  lair_shield: [['t', 300, 900, 0.35, 'sine', 0.16], ['t', 600, 1800, 0.35, 'triangle', 0.06], ['n', 0.3, 0.1, 'bandpass', 2500, 5000, 3]],
  lair_charge: [['t', 160, 900, 0.7, 'sawtooth', 0.07], ['t', 320, 1800, 0.7, 'sine', 0.08], ['n', 0.7, 0.08, 'bandpass', 800, 4000, 2]],
  // ------------------------------------------------------------ Reina Araña
  lair_spider_roar: [['t', 900, 500, 0.5, 'sawtooth', 0.07], ['t', 1350, 700, 0.5, 'square', 0.04], ['n', 0.5, 0.16, 'bandpass', 3200, 1600, 3]],
  lair_spider_hiss: [['n', 0.4, 0.2, 'highpass', 5000, 3000]],
  lair_spider_call: [['t', 1500, 1900, 0.07, 'square', 0.06], ['t', 1700, 2100, 0.07, 'square', 0.06, 0.09], ['t', 1900, 2300, 0.09, 'square', 0.06, 0.18]],
  lair_spider_climb: [['t', 400, 1200, 0.5, 'triangle', 0.1], ['n', 0.5, 0.06, 'bandpass', 3000, 6000, 4]],
  lair_web: [['n', 0.3, 0.18, 'bandpass', 4200, 1800, 3], ['t', 1800, 900, 0.22, 'sine', 0.07]],
  lair_web_catch: [['t', 700, 250, 0.3, 'triangle', 0.16], ['n', 0.2, 0.12, 'bandpass', 2000, 800, 2], ['t', 1200, 600, 0.15, 'sine', 0.08, 0.1]],
  lair_thread: [['t', 2400, 600, 0.12, 'sine', 0.16], ['n', 0.05, 0.18, 'highpass', 6000, null]],
  // ------------------------------------------------------------ Coloso Mecánico
  lair_colossus_roar: [['t', 90, 60, 0.7, 'sawtooth', 0.2], ['t', 180, 120, 0.7, 'square', 0.08], ['n', 0.6, 0.14, 'bandpass', 900, 300, 2]],
  lair_servo: [['t', 220, 520, 0.3, 'sawtooth', 0.07], ['t', 440, 1040, 0.3, 'square', 0.03], ['n', 0.25, 0.06, 'bandpass', 1800, 2600, 4]],
  lair_cannon: [['t', 160, 45, 0.3, 'sine', 0.5], ['n', 0.25, 0.3, 'lowpass', 1400, 300], ['n', 0.05, 0.2, 'highpass', 4000, null]],
  lair_laser: [['t', 1800, 300, 0.7, 'sawtooth', 0.1], ['t', 2400, 400, 0.7, 'square', 0.05], ['n', 0.7, 0.1, 'bandpass', 5000, 1500, 4]],
  lair_steam: [['n', 0.9, 0.25, 'highpass', 3500, 1500]],
  lair_zap: [['t', 1900, 200, 0.16, 'square', 0.1], ['n', 0.2, 0.2, 'bandpass', 4500, 1500, 2], ['t', 2600, 400, 0.12, 'sawtooth', 0.06, 0.08]],
  lair_repair: [['t', 600, 600, 0.06, 'square', 0.08], ['t', 800, 800, 0.06, 'square', 0.08, 0.12], ['t', 1000, 1000, 0.06, 'square', 0.08, 0.24], ['n', 0.25, 0.08, 'bandpass', 2200, 3200, 6, 0.05]],
  // ------------------------------------------------------------ Fénix Oscuro
  lair_phoenix_cry: [['t', 1300, 2100, 0.25, 'sawtooth', 0.08], ['t', 2100, 1500, 0.35, 'sawtooth', 0.07, 0.22], ['n', 0.5, 0.1, 'bandpass', 3500, 5500, 3]],
  lair_phoenix_fall: [['t', 1600, 200, 0.9, 'sawtooth', 0.09], ['n', 0.9, 0.16, 'bandpass', 3000, 400, 2]],
  lair_phoenix_rise: [['t', 260, 1560, 0.9, 'triangle', 0.14], ['t', 520, 2080, 0.9, 'sine', 0.1, 0.1], ['t', 1040, 3120, 0.8, 'sine', 0.06, 0.2], ['n', 0.9, 0.12, 'bandpass', 1500, 6000, 2]],
  lair_wing: [['n', 0.4, 0.22, 'bandpass', 600, 1800, 1.2], ['n', 0.3, 0.14, 'bandpass', 900, 400, 1.2, 0.25]],
  lair_ember: [['n', 0.35, 0.2, 'bandpass', 1200, 3200, 2], ['t', 300, 700, 0.3, 'triangle', 0.1]],
  lair_ash: [['n', 0.5, 0.2, 'lowpass', 1400, 500]],
  // ------------------------------------------------------------ Kraken de Cristal
  lair_kraken_roar: [['t', 130, 70, 0.8, 'sine', 0.3], ['t', 260, 150, 0.8, 'triangle', 0.1], ['t', 2200, 1500, 0.5, 'sine', 0.05, 0.1], ['n', 0.7, 0.1, 'lowpass', 700, 300]],
  lair_tentacle: [['n', 0.3, 0.2, 'lowpass', 900, 300], ['t', 900, 1800, 0.2, 'sine', 0.1, 0.1], ['t', 1350, 2700, 0.18, 'sine', 0.05, 0.14]],
  lair_splash: [['n', 0.45, 0.26, 'bandpass', 1800, 500, 1], ['t', 420, 180, 0.2, 'sine', 0.14]],
  lair_whip: [['n', 0.22, 0.26, 'bandpass', 900, 4200, 2], ['t', 2000, 2600, 0.1, 'sine', 0.08, 0.16]],
  lair_crystal: [['t', 1568, null, 0.4, 'sine', 0.12], ['t', 2093, null, 0.4, 'sine', 0.1, 0.07], ['t', 2637, null, 0.5, 'sine', 0.08, 0.14]],
  // ------------------------------------------------------------ Rey Esqueleto
  lair_skeleton_laugh: [['t', 520, 420, 0.1, 'square', 0.08], ['t', 480, 380, 0.1, 'square', 0.08, 0.14], ['t', 440, 340, 0.1, 'square', 0.08, 0.28], ['t', 400, 260, 0.22, 'square', 0.08, 0.42]],
  lair_bones: [['t', 1100, null, 0.05, 'triangle', 0.14], ['t', 1480, null, 0.05, 'triangle', 0.13, 0.07], ['t', 880, null, 0.05, 'triangle', 0.13, 0.13], ['t', 1320, null, 0.06, 'triangle', 0.12, 0.2], ['n', 0.2, 0.08, 'bandpass', 2600, null, 5]],
  lair_orb: [['t', 220, 660, 0.5, 'sine', 0.16], ['t', 331, 990, 0.5, 'sine', 0.1, 0.05], ['n', 0.5, 0.08, 'bandpass', 1200, 3600, 4]],
  lair_orb_cast: [['t', 900, 300, 0.3, 'sine', 0.14], ['n', 0.3, 0.12, 'bandpass', 2600, 900, 3]],
  // ------------------------------------------------------------ Devorador de Meteoritos
  lair_eater_roar: [['t', 110, 55, 0.8, 'sawtooth', 0.22], ['t', 165, 80, 0.8, 'square', 0.08], ['n', 0.8, 0.18, 'lowpass', 900, 250]],
  lair_meteor_call: [['t', 1400, 500, 0.5, 'sine', 0.12], ['n', 0.5, 0.14, 'bandpass', 2600, 900, 2]],
  lair_meteor_whoosh: [['n', 0.5, 0.22, 'bandpass', 500, 2400, 1.5], ['t', 200, 120, 0.4, 'sine', 0.12]],
  lair_chomp: [['t', 240, 90, 0.12, 'square', 0.16], ['n', 0.1, 0.24, 'lowpass', 1500, null], ['t', 200, 80, 0.12, 'square', 0.14, 0.18], ['n', 0.1, 0.2, 'lowpass', 1200, null, 1, 0.18]],
  lair_inhale: [['n', 0.9, 0.2, 'bandpass', 3000, 500, 1.5], ['t', 500, 180, 0.9, 'sine', 0.08]],
  lair_choke: [['t', 320, 520, 0.1, 'square', 0.12], ['t', 300, 480, 0.1, 'square', 0.12, 0.16], ['t', 280, 160, 0.3, 'square', 0.12, 0.32], ['n', 0.2, 0.14, 'bandpass', 1400, null, 2]],
  lair_spit: [['t', 420, 160, 0.16, 'square', 0.12], ['n', 0.16, 0.22, 'bandpass', 1600, 500, 1.5]],
  lair_breath: [['n', 1.2, 0.34, 'lowpass', 2400, 400], ['t', 140, 60, 1.2, 'sawtooth', 0.18], ['n', 0.9, 0.14, 'bandpass', 3000, 1200, 2, 0.1]],
};

const sfx = Object.fromEntries(Object.entries(DEFS).map(([name, layers]) => [name, mk(layers)]));

export default { sfx, music: {} };
