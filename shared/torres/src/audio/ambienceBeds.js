// =====================================================================================================================
// «Camas» de ambiente de las 12 arenas 2.0 (sfxBed de audio_renderer_new.json): sonidos de fondo muy suaves que se repiten
// a intervalos aleatorios mientras dura el combate (ranas, viento con arena, olas y gaviotas, truenos lejanos…).
// Cada cama = { every: [min, max] s, layer(s, r) } donde s = sintetizador ({tone, noise}, como las recetas de SFX) y
// r() un aleatorio 0..1. Volúmenes bajos (≤ 0,12): nunca tapan la música ni los efectos del combate.
// Lógica pura (se prueba sin navegador con un sintetizador falso).
// =====================================================================================================================

const pick = (r, list) => list[Math.floor(r() * list.length) % list.length];

export const AMBIENCE_BEDS = {
  // Pantano: croar de ranas (dos notas que suben) y burbujitas.
  frogsAndBubbles: { every: [1.6, 3.2], layer(s, r) {
    const f = 140 + r() * 60;
    s.tone({ f, f1: f * 1.6, type: 'triangle', dur: 0.09, vol: 0.06 });
    s.tone({ f: f * 1.1, f1: f * 1.8, type: 'triangle', dur: 0.09, vol: 0.05, t: 0.13 });
    if (r() < 0.6) s.tone({ f: 600 + r() * 300, f1: 1300, type: 'sine', dur: 0.05, vol: 0.04, t: 0.4 + r() * 0.4 });
  } },
  // Desierto: ráfaga de viento con arena.
  windSand: { every: [2.5, 4.5], layer(s, r) {
    s.noise({ dur: 1.6 + r(), vol: 0.06, filter: 'bandpass', freq: 400 + r() * 200, freq1: 900 + r() * 300, q: 0.7 });
    s.noise({ dur: 0.9, vol: 0.03, filter: 'highpass', freq: 5000, t: 0.4 });
  } },
  // Pirata: ola que rompe y alguna gaviota.
  wavesGulls: { every: [2.2, 4], layer(s, r) {
    s.noise({ dur: 1.8, vol: 0.07, filter: 'lowpass', freq: 500, freq1: 1400, q: 0.6 });
    if (r() < 0.4) { const f = 1500 + r() * 400; s.tone({ f, f1: f * 0.75, type: 'triangle', dur: 0.18, vol: 0.035, t: 0.6 }); s.tone({ f: f * 0.95, f1: f * 0.7, type: 'triangle', dur: 0.2, vol: 0.03, t: 0.85 }); }
  } },
  // Cumbres del Trueno: lluvia suave y trueno lejano (grave, sin sustos).
  distantThunder: { every: [3, 6], layer(s, r) {
    s.noise({ dur: 1.4, vol: 0.035, filter: 'highpass', freq: 4000 });
    if (r() < 0.45) { s.noise({ dur: 1.6, vol: 0.08, filter: 'lowpass', freq: 220, freq1: 60, t: 0.2 }); s.tone({ f: 55, f1: 38, type: 'sine', dur: 1.2, vol: 0.06, t: 0.2 }); }
  } },
  // Imperio de Cristal: campanitas de cristal.
  crystalChimes: { every: [1.4, 2.8], layer(s, r) {
    const base = pick(r, [1568, 1760, 1976, 2093, 2349]);
    s.tone({ f: base, type: 'sine', dur: 0.9, vol: 0.035 });
    s.tone({ f: base * 1.5, type: 'sine', dur: 0.6, vol: 0.02, t: 0.12 + r() * 0.1 });
  } },
  // Necrópolis festiva: marimba alegre y viento.
  marimbaWind: { every: [1.8, 3.4], layer(s, r) {
    const notes = [523, 587, 659, 784, 880];
    for (let i = 0; i < 3; i++) s.tone({ f: pick(r, notes), type: 'sine', dur: 0.25, vol: 0.04, t: i * 0.16 });
    if (r() < 0.5) s.noise({ dur: 1.2, vol: 0.03, filter: 'bandpass', freq: 700, freq1: 1100, q: 0.8, t: 0.3 });
  } },
  // Reino de los Fénix: chisporroteo de hoguera.
  cracklingFire: { every: [0.8, 1.8], layer(s, r) {
    for (let i = 0; i < 3; i++) s.noise({ dur: 0.03, vol: 0.05, filter: 'highpass', freq: 2500 + r() * 2000, t: i * (0.05 + r() * 0.12) });
    s.noise({ dur: 0.8, vol: 0.025, filter: 'lowpass', freq: 400 });
  } },
  // Dimensión Cuántica: zumbido y blips.
  humBlips: { every: [1.5, 3], layer(s, r) {
    s.tone({ f: 110, type: 'sine', dur: 1.2, vol: 0.03 });
    const f = 900 + Math.floor(r() * 6) * 150;
    s.tone({ f, f1: f * 1.5, type: 'square', dur: 0.05, vol: 0.025, t: 0.3 });
    if (r() < 0.5) s.tone({ f: f * 0.8, type: 'square', dur: 0.05, vol: 0.02, t: 0.45 });
  } },
  // Imperio de los Colosos: martillos de forja lejanos.
  forgeHammers: { every: [1.6, 3], layer(s, r) {
    const n = 1 + Math.floor(r() * 2);
    for (let i = 0; i < n; i++) { s.tone({ f: 1250 + r() * 200, type: 'triangle', dur: 0.25, vol: 0.035, t: i * 0.35 }); s.noise({ dur: 0.05, vol: 0.04, filter: 'bandpass', freq: 2400, q: 3, t: i * 0.35 }); }
  } },
  // Reino de los Dioses: coro de aire («aah» suave).
  choirAir: { every: [3, 5], layer(s, r) {
    const root = pick(r, [349, 392, 440]);
    s.tone({ f: root, type: 'sine', dur: 2.2, vol: 0.03, a: 0.6 });
    s.tone({ f: root * 1.25, type: 'sine', dur: 2.2, vol: 0.022, a: 0.6 });
    s.noise({ dur: 2, vol: 0.015, filter: 'bandpass', freq: 1200, q: 2 });
  } },
  // Abismo Eterno: agua profunda y burbujas.
  deepWater: { every: [1.8, 3.4], layer(s, r) {
    s.noise({ dur: 2, vol: 0.05, filter: 'lowpass', freq: 260, freq1: 160 });
    for (let i = 0; i < 2; i++) s.tone({ f: 300 + r() * 200, f1: 700 + r() * 300, type: 'sine', dur: 0.06, vol: 0.03, t: 0.3 + i * (0.15 + r() * 0.3) });
  } },
  // Trono de los Campeones: público que anima.
  crowdCheer: { every: [3, 5.5], layer(s, r) {
    s.noise({ dur: 1.8, vol: 0.05, filter: 'bandpass', freq: 900, freq1: 1300, q: 0.6 });
    if (r() < 0.35) for (let i = 0; i < 3; i++) s.noise({ dur: 0.04, vol: 0.04, filter: 'bandpass', freq: 2200, q: 4, t: 0.4 + i * 0.12 });   // aplausos
  } },
};

export const AMBIENCE_BED_IDS = Object.keys(AMBIENCE_BEDS);
