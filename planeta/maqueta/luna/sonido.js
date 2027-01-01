// Los sonidos del planeta, hechos con código (sin archivos): ocho cortos y un ambiente muy bajito en cada tierra. En el juego van con public/js/audio y obedecen a su botón de silencio.
//   const s = crearSonido(); s.toca('abrir'); s.toca('poner', { de: 'madera' }); s.ambiente('playa'); s.dentro(true); s.lluvia(true); s.mudo(true)
//   s.compas() → { ahora, pulso }: el reloj del sonido y cuánto dura una negra, para que todo lo que suene a la vez vaya a compás. Nada suena hasta que alguien toca algo.
const NOTA = (n) => 440 * 2 ** ((n - 69) / 12);
export function crearSonido() {
  let c = null, sale = null, callado = false, ruido = null, capa = null, cual = null, reloj = 0, agua = null, llueve = false, casa = false; const PULSO = .5, alto = () => (casa ? .32 : .5);
  /** El navegador no deja sonar hasta que alguien toca algo: por eso se crea la primera vez que hace falta. */
  function listo() {
    if (callado) return false; try { c ??= new (window.AudioContext ?? window.webkitAudioContext)(); } catch { return false; } if (c.state === 'suspended') c.resume();
    if (!sale) { sale = c.createGain(); sale.gain.value = .5; const l = c.createDynamicsCompressor(); sale.connect(l); l.connect(c.destination); ruido = c.createBuffer(1, c.sampleRate * 3, c.sampleRate); const d = ruido.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    return true;
  }
  /** Una nota: frecuencia, cuándo, cuánto dura, volumen, forma y a dónde se desliza. */
  function nota(f, t = 0, dura = .25, v = .16, forma = 'sine', a = f, donde = sale) {
    const o = c.createOscillator(), g = c.createGain(), t0 = c.currentTime + t; o.type = forma; o.frequency.setValueAtTime(f, t0); if (a !== f) o.frequency.exponentialRampToValueAtTime(a, t0 + dura);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v, t0 + .012); g.gain.exponentialRampToValueAtTime(.0008, t0 + dura); o.connect(g); g.connect(donde); o.start(t0); o.stop(t0 + dura + .03);
  }
  function soplo(t, dura, v, de, a, q = 1.2) {
    const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), t0 = c.currentTime + t; s.buffer = ruido; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(de, t0); b.frequency.exponentialRampToValueAtTime(a, t0 + dura);
    g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(v, t0 + dura * .35); g.gain.exponentialRampToValueAtTime(.0008, t0 + dura); s.connect(b); b.connect(g); g.connect(sale); s.start(t0, Math.random()); s.stop(t0 + dura + .05);
  }
  const campana = (n, t, v = .13, d = .9) => { nota(NOTA(n), t, d, v); nota(NOTA(n) * 2.01, t, d * .5, v * .35); };
  const POSA = {
    madera(v = 1) { nota(260, 0, .1, .28 * v, 'triangle', 130); nota(150, .015, .08, .16 * v, 'sine', 90); }, piedra(v = 1) { nota(120, 0, .16, .42 * v, 'sine', 58); soplo(0, .08, .12 * v, 700, 260, .8); }, agua(v = 1) { for (let i = 0; i < 3; i++) nota(420 + i * 150, i * .06, .11, .13 * v, 'sine', 900 + i * 200); soplo(0, .3, .05 * v, 900, 2400); },
    planta(v = 1) { soplo(0, .16, .12 * v, 2600, 1300, .7); soplo(.09, .14, .08 * v, 3200, 1700, .7); nota(200, 0, .09, .12 * v, 'sine', 120); }, metal(v = 1) { for (const [f, a] of [[640, .1], [1010, .06], [1590, .035]]) nota(f, 0, .42, a * v); nota(180, 0, .07, .14 * v, 'triangle', 110); }, tela(v = 1) { soplo(0, .17, .13 * v, 420, 210, .6); nota(110, 0, .12, .2 * v, 'sine', 70); },
  };
  const SUENAN = {
    latido() { nota(74, 0, .16, .5, 'sine', 46); nota(66, .2, .2, .4, 'sine', 40); },
    energia() { soplo(0, .9, .07, 500, 3200); [72, 76, 79, 84].forEach((n, i) => campana(n, .12 + i * .1, .08, .5)); },
    abrir() { nota(48, 0, 1.4, .4, 'sine', 90); soplo(0, 1.5, .16, 160, 1500, .8); [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => campana(n, .75 + i * .085, .12, 1.3)); [60, 67, 76].forEach((n) => nota(NOTA(n), 1.45, 1.8, .06, 'triangle')); },
    mejorar() { [0, .13, .26, .39].forEach((t, i) => nota(150 + i * 45, t, .09, .22, 'triangle', 90)); [67, 71, 74, 79].forEach((n, i) => campana(n, .55 + i * .09, .12, 1.1)); },
    /** Cada cosa suena a lo que es al tocar el suelo. */
    poner(de) { (POSA[de] ?? POSA.madera)(); campana(79, .1, .05, .4); },
    /** Cogerla y pasar por encima de algo: casi nada, para que no canse. */
    coger() { nota(330, 0, .09, .13, 'sine', 620); }, no() { nota(240, 0, .1, .1, 'sine', 200); nota(190, .1, .14, .09, 'sine', 160); },
    /** Las cosas saludan: una nota de una escala que siempre queda bien, según cuál sea. */
    saluda(de, n = 0) { const k = [67, 69, 72, 74, 76, 79, 81][n % 7]; (POSA[de] ?? POSA.madera)(.35); campana(k, 0, .08, .6); campana(k + 7, .11, .05, .5); },
    lluvia() { [96, 91, 88, 84, 79, 91, 96].forEach((n, i) => campana(n, i * .09, .06, 1.2)); }, puerta() { nota(170, 0, .34, .05, 'sawtooth', 240); [67, 72, 76].forEach((n, i) => campana(n, .22 + i * .09, .08, .7)); },
    fuegos() { for (let i = 0; i < 4; i++) { soplo(i * .42, .3, .05, 500, 2600, 2); soplo(i * .42 + .3, .5, .16, 900, 200, .6); campana(84 + i * 3, i * .42 + .34, .06, .9); } },
    quitar() { nota(300, 0, .14, .16, 'sine', 520); },
    buzon() { nota(210, 0, .07, .2, 'triangle', 150); campana(76, .1, .1, .5); campana(83, .22, .1, .8); },
    tocar() { nota(560, 0, .07, .09, 'sine', 700); },
    cielo() { [84, 88, 91].forEach((n, i) => campana(n, i * .07, .06, .8)); },
    premio() { [67, 72, 76, 79, 84].forEach((n, i) => campana(n, i * .1, .12, 1)); },
  };
  // ───────── el ambiente: un soplo que va y viene, y algo suelto de vez en cuando
  const AIRE = { mar: [300, .5, .14], viento: [520, .8, .10], hojas: [1900, .5, .05], fuego: [190, .6, .13], noche: [260, .7, .05] };
  const DE = { pradera: ['hojas', 'pajaro'], bosque: ['hojas', 'pajaro'], playa: ['mar', 'gaviota'], nieve: ['viento'], otono: ['viento', 'pajaro'], jardin: ['hojas', 'pajaro'], desierto: ['viento'], feria: ['noche', 'cajita'], volcan: ['fuego', 'chasca'], cristal: ['noche', 'brilla'], jungla: ['hojas', 'grillo'], nubes: ['viento', 'brilla'], mar: ['mar', 'burbuja'], dulces: ['noche', 'cajita'], futuro: ['noche', 'bip'], barrio: ['noche', 'brilla'] };
  const SUELTO = {
    pajaro() { const f = 2300 + Math.random() * 900; for (let i = 0; i < 2 + Math.random() * 3; i++) nota(f * (1 + (i % 2) * .18), i * .11, .09, .02, 'sine', f * 1.25); },
    gaviota() { for (let i = 0; i < 3; i++) nota(1250 - i * 90, i * .24, .2, .016, 'triangle', 850); }, grillo() { for (let i = 0; i < 6; i++) nota(4100, i * .06, .035, .012); },
    chasca() { for (let i = 0; i < 4; i++) soplo(Math.random() * .5, .05, .07, 1800, 900, 3); }, brilla() { campana(88 + [0, 3, 7, 10][Math.random() * 4 | 0], 0, .014, 1.6); },
    burbuja() { for (let i = 0; i < 3; i++) nota(340 + Math.random() * 200, i * .13, .1, .025, 'sine', 900); }, bip() { nota(NOTA(76 + [0, 5, 7][Math.random() * 3 | 0]), 0, .12, .012, 'square'); },
    cajita() { const m = [72, 76, 79, 76, 74, 77]; for (let i = 0; i < 6; i++) campana(m[i], i * .26, .014, .7); },
  };
  function calla() { clearTimeout(reloj); if (capa) { const { g, s } = capa; g.gain.setTargetAtTime(0, c.currentTime, .4); s.stop(c.currentTime + 2); capa = null; } }
  function ambiente(id) {
    if (id === cual) return; cual = id; if (c) calla(); if (!id || !c || !listo()) return; const [aire, algo] = DE[id] ?? DE.pradera, [f, q, v] = AIRE[aire];
    const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), o = c.createOscillator(), og = c.createGain(); s.buffer = ruido; s.loop = true; b.type = 'lowpass'; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; g.gain.setTargetAtTime(v * .3, c.currentTime, 1.4);
    o.frequency.value = aire === 'mar' ? .13 : .07; og.gain.value = v * .16; o.connect(og); og.connect(g.gain); s.connect(b); b.connect(g); g.connect(sale); s.start(); o.start(); o.stop(c.currentTime + 3600); capa = { g, s };
    const otra = () => { reloj = setTimeout(() => { if (cual === id && !callado && !document.hidden && algo) SUELTO[algo](); otra(); }, 3500 + Math.random() * 6000); }; otra();
  }
  /** La lluvia, fina y por debajo de todo. Dentro de casa se oye más lejos. */
  function moja() { const debe = llueve && !callado && c; if (!debe) { agua?.g.gain.setTargetAtTime(0, c.currentTime, .5); agua?.s.stop(c.currentTime + 2.5); agua = null; return; } if (agua) { agua.b.frequency.setTargetAtTime(casa ? 900 : 5200, c.currentTime, .3); return; }
    const s = c.createBufferSource(), a = c.createBiquadFilter(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = ruido; s.loop = true; a.type = 'highpass'; a.frequency.value = 700; b.type = 'lowpass'; b.frequency.value = casa ? 900 : 5200; g.gain.value = 0; g.gain.setTargetAtTime(.028, c.currentTime, 1.2); s.connect(a); a.connect(b); b.connect(g); g.connect(sale); s.start(); agua = { s, b, g }; }
  document.addEventListener('visibilitychange', () => { if (c) document.hidden ? c.suspend() : c.resume(); });
  return {
    toca(n, { de, cual: k } = {}) { if (listo()) { SUENAN[n]?.(de, k); if (cual && !capa) { const id = cual; cual = null; ambiente(id); } if (llueve && !agua) moja(); } }, ambiente,
    compas() { const t = c?.currentTime ?? performance.now() / 1000; return { ahora: t, pulso: PULSO }; }, lluvia(si) { llueve = !!si; if (c) moja(); }, dentro(si) { casa = !!si; if (c) { if (sale && !callado) sale.gain.setTargetAtTime(alto(), c.currentTime, .25); if (agua) moja(); } },
    mudo(si) { callado = si; if (si) { if (c) { calla(); if (agua) moja(); } if (sale) sale.gain.setTargetAtTime(0, c.currentTime, .05); } else if (sale) sale.gain.value = alto(); }, get callado() { return callado; },
  };
}
