// Sonidos y música del MUNDO 7 — El Reino de las Sombras (dueño: agente world7).
// Tema 'shadows' (world.music del mundo 7): caja de música misteriosa pero amable (re dórico, 96 bpm):
// bajo de pizzicato, acordes suaves, arpegio de celesta y una melodía pegadiza. Nada de miedo.
// Efectos de ambiente: w7_chime (campanitas mágicas), w7_owl (búho simpático), w7_wind (brisa nocturna).
// Los efectos de los enemigos y mecánicas se registran en sus propios archivos (behaviors/mechanics world7).

const NOTE = (n) => 440 * Math.pow(2, (n - 69) / 12);

const ROOT = 62; // re
const SCALE = [0, 2, 3, 5, 7, 9, 10]; // dórico
// progresión: Rem – Sib – Fa – Do (raíz en semitonos respecto a re, y tipo de acorde)
const CHORDS = [
  { r: 0, t: [0, 3, 7] },
  { r: -4, t: [0, 4, 7] },
  { r: 3, t: [0, 4, 7] },
  { r: -2, t: [0, 4, 7] },
];
// melodía de 64 corcheas (grados de la escala; null = silencio), dos frases que se contestan
const MELODY = [
  7, null, 9, 10, 9, null, 7, null, 6, null, 7, null, 4, null, null, null,
  5, null, 6, 7, 6, null, 5, null, 4, null, 2, null, 3, null, null, null,
  7, null, 9, 10, 11, null, 10, 9, 10, null, 9, null, 7, null, null, null,
  6, null, 5, 4, 5, null, 6, null, 7, null, null, null, null, null, null, null,
];
const ARP = [0, 1, 2, 1, 0, 2, 1, 2];

const degree = (d) => {
  const oct = Math.floor(d / SCALE.length);
  return ROOT + SCALE[((d % SCALE.length) + SCALE.length) % SCALE.length] + oct * 12;
};

const shadows = {
  root: ROOT,
  scale: SCALE,
  bpm: 96,
  lead: 'triangle',
  bass: 'sine',
  prog: [0, 5, 2, 6],
  /** Una corchea de música (this = AudioManager) */
  step(step, delay, stepDur, dest) {
    const bar = Math.floor(step / 8) % CHORDS.length;
    const inBar = step % 8;
    const ch = CHORDS[bar];
    const chordNote = (i, oct = 0) => ROOT + ch.r + ch.t[i % 3] + 12 * (oct + Math.floor(i / 3));
    // bajo pizzicato (tiempos 1 y 3) + quinta suave
    if (inBar === 0 || inBar === 4) {
      this.tone({ freq: NOTE(ROOT + ch.r - 24), dur: stepDur * 2.2, type: 'sine', vol: 0.32, delay, dest, attack: 0.008 });
      this.tone({ freq: NOTE(ROOT + ch.r - 12), dur: stepDur * 0.9, type: 'triangle', vol: 0.08, delay, dest, attack: 0.005 });
    }
    if (inBar === 6) this.tone({ freq: NOTE(ROOT + ch.r - 17), dur: stepDur * 1.2, type: 'sine', vol: 0.18, delay, dest, attack: 0.008 });
    // acorde suave (pad)
    if (inBar === 0) {
      for (let i = 0; i < 3; i++) this.tone({ freq: NOTE(chordNote(i, -1)), dur: stepDur * 7.5, type: 'sine', vol: 0.045, delay, dest, attack: 0.25 });
    }
    // arpegio de celesta (caja de música)
    const an = chordNote(ARP[inBar], 1);
    this.tone({ freq: NOTE(an), dur: stepDur * 1.6, type: 'sine', vol: 0.05, delay, dest, attack: 0.004 });
    this.tone({ freq: NOTE(an + 12), dur: stepDur * 0.8, type: 'sine', vol: 0.015, delay, dest, attack: 0.003 });
    // melodía (más tranquila la mitad de las vueltas para no cansar)
    const m = MELODY[step % MELODY.length];
    const rest = Math.floor(step / MELODY.length) % 3 === 2;
    if (m != null && !rest) {
      this.tone({ freq: NOTE(degree(m)), dur: stepDur * 1.8, type: 'triangle', vol: 0.085, delay, dest, attack: 0.01 });
      this.tone({ freq: NOTE(degree(m) + 12), dur: stepDur * 0.6, type: 'sine', vol: 0.02, delay, dest, attack: 0.005 });
    }
    // percusión de juguete: tic suave en contratiempos y "bloque de madera" en el 3
    if (inBar % 2 === 1) this.noise({ dur: 0.03, vol: 0.035, filter: 'highpass', freq: 8000, delay, dest });
    if (inBar === 4) this.tone({ freq: 1400, to: 900, dur: 0.05, type: 'triangle', vol: 0.05, delay, dest });
    // campanita al final de cada 4 compases
    if (step % 32 === 31) this.tone({ freq: NOTE(ROOT + 31), dur: 0.9, type: 'sine', vol: 0.04, delay, dest, attack: 0.005 });
  },
};

export default {
  sfx: {
    w7_chime(k) {
      [1568, 1976, 2349, 2637].forEach((f, i) => this.tone({ freq: f, dur: 0.6, type: 'sine', vol: 0.035 * k, delay: i * 0.09 }));
    },
    w7_owl(k) {
      this.tone({ freq: 420, to: 380, dur: 0.22, type: 'sine', vol: 0.06 * k });
      this.tone({ freq: 400, to: 330, dur: 0.38, type: 'sine', vol: 0.06 * k, delay: 0.3 });
    },
    w7_wind(k) {
      this.noise({ dur: 1.6, vol: 0.05 * k, filter: 'bandpass', freq: 400, to: 900, q: 1.5, attack: 0.5 });
    },
  },
  music: { shadows },
};
