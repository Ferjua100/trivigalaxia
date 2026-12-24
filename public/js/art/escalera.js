// TriviGalaxia · Arte — ESCALERA ESTELAR (modo `ladder`, docs/ESCALERA.md §4.13).
//
//   import { ladderIcon, lifelineIcon, stationEl, summitEl, climberEl, citizenEl, CITIZENS, LADDER_SFX, LADDER_ART_CSS } from '/js/art/escalera.js';
//   await useCss(LADDER_ART_CSS);                          // animaciones de estas piezas (clases `tga-esc-*`)
//   ladderIcon({ size: null })                             // icono del modo (cabeceras, chips, banda de «partida a medias»)
//   ladderCardEl({ size: null, animated: true })           // ilustración de la tarjeta del modo en «Jugar»
//   rungEl({ size: 56, lit: true })                        // peldaño normal: una plataforma flotante
//   stationEl({ size: 56, lit: true })                     // estación espacial: peldaños 5 y 10
//   summitEl({ size: 72, lit: false })                     // la cima: peldaño 15 (la estrella grande, dormida hasta que llegas)
//   climberEl({ size: 44, animated: true })                // la nave que marca por dónde vas
//   lifelineIcon('half' | 'crowd' | 'lumi', { size: 40 })  // icono de cada comodín (con `used`, gastado)
//   citizenEl(i, { size: 48, mood: 'vote' })               // habitante de la galaxia n.º i (0 … CITIZENS − 1) para «El público»
//   crowdEl({ size: 240, mood: 'think' })                  // los seis habitantes en su grada flotante
//   recordMedalEl({ size: 48, step: 9 })                   // medalla del récord (el metal depende del peldaño más alto)
//   sfx.play(LADDER_SFX.confirm)                           // qué efecto de /js/audio/sfx.js suena en cada momento
//   mascot.setMood(LADDER_LUMI.sure)                       // qué cara de Lumi (la de siempre) va con cada momento
//
// Todas las piezas devuelven un <svg> (clase `tg-art`), sin estilos en línea (CSP), con `aria-hidden` salvo que se pase `title`.
// `size`: ancho en px, cadena CSS o null (lo dimensiona el CSS de quien lo usa), igual que en el resto de /js/art/.
// `rungEl`, `stationEl` y `summitEl` comparten ancho (96 unidades): con el mismo `size` se apilan en una columna y encajan.
// Nada de esto se parece a ningún concurso de la tele: es espacio, Lumi y vecinos de la galaxia. Sin focos, sin plató y sin
// casillas: plataformas que flotan, una estación, una estrella y una nave.

import { root, defs, add, g, P, C, E, R, f, stroke, use, tint, shade, ink, mix, starD, spark, eye } from './core.js';

/** Hoja de estilos de estas piezas: la carga la pantalla con useCss(). */
export const LADDER_ART_CSS = '/js/art/escalera.css';

/** Cuántos habitantes distintos hay para citizenEl(i). */
export const CITIZENS = 6;

/** Ids de los comodines que sabe dibujar lifelineIcon (los de LADDER.lifelines). */
export const LIFELINE_ICONS = Object.freeze(['half', 'crowd', 'lumi']);

/** Estados de ánimo de un habitante. */
export const CITIZEN_MOODS = Object.freeze(['idle', 'think', 'vote', 'cheer']);

/**
 * Efecto de sonido de cada momento (nombres de /js/audio/sfx.js). Todos existen ya en el juego: no hay música ni efectos
 * nuevos. Las pantallas usan siempre `sfx.play(LADDER_SFX.<momento>)`; si un día cambia un efecto, se cambia aquí.
 *  · `right` admite `{ combo }` (0-10): con `combo: peldaño − 1` el arpegio sube de tono a medida que se sube la escalera.
 *  · `suspense` dura 1,1 s: para esperas más largas, `sfx.play(LADDER_SFX.suspense, { delay: (ms − 1100) / 1000 })`.
 *  · `crowd` admite `{ ratio }` (0-1): un tic por barra, más agudo cuanto más alta.
 */
export const LADDER_SFX = Object.freeze({
  mark: 'select',          // marcar una respuesta (o cambiarla)
  confirm: 'clickBig',     // «¡Confirmo!»
  suspense: 'chestDrum',   // la espera antes de saber si es correcta
  right: 'correct',        // acierto: sube un peldaño
  station: 'levelUp',      // llega a una estación espacial (5 y 10)
  summit: 'win',           // la cima (15)
  fall: 'lose',            // fallo: baja a la última estación (amable, nunca humillante: acaba en un acorde alegre)
  walk: 'coinRain',        // «Me planto»: se lleva el premio
  lifeline: 'powerup',     // se usa un comodín
  half: 'whoosh',          // «Mitad»: se van dos respuestas
  crowd: 'xpFill',         // «El público»: suben las barras (admite { ratio })
  lumi: 'notify',          // «Llamada a Lumi»: Lumi contesta
});

/**
 * Qué estado de Lumi (los de siempre, /js/art/mascot.js) va con cada momento del modo. Lumi no se redibuja.
 * `calling` = mientras piensa la «Llamada a Lumi»; `sure` / `discard` / `unsure` = sus tres respuestas (§4.5).
 */
export const LADDER_LUMI = Object.freeze({
  intro: 'wave',           // presenta la partida
  ask: 'idle',             // pregunta a la vista
  marked: 'point',         // hay una respuesta marcada: «¿la confirmas?»
  suspense: 'think',       // la espera tras confirmar
  right: 'happy',          // acierto
  station: 'cheer',        // llega a una estación
  summit: 'celebrate',     // la cima
  fall: 'sad-soft',        // fallo: ánimo, sin burla
  walk: 'wave',            // se planta
  calling: 'think',        // «Llamada a Lumi»: pensando
  sure: 'point',           // «¡Esta me la sé!»: segura, señala
  discard: 'think',        // «No estoy segura… pero esa seguro que no es»
  unsure: 'sad-soft',      // «Entre esas dos yo también dudo. ¡Confía en ti!»
});

// ───────────────────────── paleta y utilidades ─────────────────────────
const NAVY = '#232B63';
const GOLD = '#FFD23F', GOLD_HI = '#FFF3B0', GOLD_LO = '#F08A00', GOLD_INK = '#8A5A00';
const VIOLET = '#8B7CFF', DIM = '#7C76B4', CYAN = '#4CC9F0', PINK = '#FF5D73', MINT = '#7CF5C4', STEEL = '#C3CAE8';

/** Volumen de la casa: luz arriba a la izquierda. */
const vol = (d, c, k = 0.42) => d.rad([[0, tint(c, k)], [0.5, c], [1, shade(c, 0.3)]]);
/** «Tubo»: línea gruesa de color con su contorno del mismo tono. */
const tube = (dd, c, w, more) => [P(dd, null, { ...stroke(ink(c, 0.5), w + 2.4), ...more }), P(dd, null, { ...stroke(c, w), ...more })];
/** Destello con borde fino para que se vea también sobre fondo claro. */
const glint = (x, y, r, fill = '#FFFFFF', cls = null) => spark(x, y, r, fill, { stroke: '#E0A100', 'stroke-width': 0.8, 'stroke-opacity': 0.6, 'stroke-linejoin': 'round', class: cls });
const twk = (animated, extra = '') => (animated ? `tga-twinkle ${extra}`.trim() : null);
const kls = (...names) => names.filter(Boolean).join(' ');

/**
 * Plataforma flotante: el peldaño. Tablero redondeado, canto con lucecitas y, si está encendida, resplandor debajo.
 * (cx, cy) = centro del tablero; w = ancho.
 */
function platform(d, x0, y0, w, { c = VIOLET, on = false, glow = CYAN, animated = false } = {}) {
  const I = ink(c, 0.5), x = x0 - w / 2, n = w >= 60 ? 4 : 3;
  const bulbs = [];
  for (let i = 0; i < n; i++) {
    const bx = x + 9 + (w - 18) * (n === 1 ? 0.5 : i / (n - 1));
    bulbs.push(C(bx, y0 + 5.6, 1.9, on ? '#FFF3B0' : mix(shade(c, 0.5), NAVY, 0.4), { stroke: on ? GOLD_INK : I, 'stroke-width': 0.9 }));
  }
  return g(null, [
    on ? E(x0, y0 + 13.4, w * 0.3, 3.1, glow, { opacity: 0.6, class: kls('tga-esc-glow', animated && 'tga-esc-glow--on') }) : null,
    R(x + 2.5, y0 - 2, w - 5, 11.5, 5.7, d.lin([[0, shade(c, 0.22)], [1, shade(c, 0.5)]]), stroke(I, 2.4)),
    bulbs,
    R(x, y0 - 8, w, 11.5, 5.7, d.lin([[0, tint(c, 0.5)], [1, c]]), stroke(I, 2.4)),
    P(`M${f(x + 7)} ${f(y0 - 4.6)}H${f(x + w - 16)}`, null, stroke('#FFFFFF', 2, { opacity: 0.65 })),
  ]);
}

/**
 * La estrella grande de la cima, con cara: dormida mientras no se llega, despierta y contenta al llegar.
 * Centro (x0, y0), radio R0.
 */
function bigStar(d, x0, y0, R0, { lit = false, animated = false } = {}) {
  const c = lit ? GOLD : '#A9A3DB', I = lit ? GOLD_INK : ink('#8B7CFF', 0.5);
  const D = starD(x0, y0, R0, R0 * 0.54), k = R0 / 33;
  const fill = lit ? d.lin([[0, GOLD_HI], [0.45, GOLD], [1, '#FFA51F']], 0.2, 0, 0.8, 1) : d.lin([[0, '#D9D5F5'], [1, '#8F88CF']], 0.2, 0, 0.8, 1);
  const line = lit ? '#8A4B00' : '#4A4391';
  const ey = y0 + 1.5 * k, ex = 7 * k, er = 3.4 * k;
  return g(null, [
    lit ? C(x0, y0, R0 * 1.36, d.rad([[0, GOLD, 0.55], [0.55, GOLD, 0.2], [1, GOLD, 0]], 0.5, 0.5, 0.5), { class: kls('tga-esc-glow', animated && 'tga-esc-glow--on') }) : null,
    g({ class: kls('tga-esc-summit__star', animated && lit && 'tga-esc-beat') }, [
      P(D, c, stroke(I, 9 * k)),
      P(D, fill, stroke(c, 4.2 * k)),
      P(D, fill),
      // brillo del pico de arriba a la izquierda
      P(`M${f(x0 - 15 * k)} ${f(y0 - 6 * k)}Q${f(x0 - 9 * k)} ${f(y0 - 9 * k)} ${f(x0 - 5 * k)} ${f(y0 - 19 * k)}`, null, stroke('#FFFFFF', 3.2 * k, { opacity: lit ? 0.85 : 0.5 })),
      g({ fill: '#FF7FA5', opacity: lit ? 0.6 : 0.35 }, [E(x0 - 12.5 * k, y0 + 7 * k, 3.6 * k, 2.3 * k), E(x0 + 12.5 * k, y0 + 7 * k, 3.6 * k, 2.3 * k)]),
      lit ? g({ class: animated ? 'tga-blink' : null }, [eye(x0 - ex, ey, er, { color: '#5A2E00' }), eye(x0 + ex, ey, er, { color: '#5A2E00' })])
        : [eye(x0 - ex, ey + k, er, { color: line, mood: 'closed' }), eye(x0 + ex, ey + k, er, { color: line, mood: 'closed' })],
      lit ? P(`M${f(x0 - 5 * k)} ${f(y0 + 8 * k)}Q${f(x0)} ${f(y0 + 14.5 * k)} ${f(x0 + 5 * k)} ${f(y0 + 8 * k)}Z`, '#8A2540', stroke('#5A2E00', 1.6 * k))
        : P(`M${f(x0 - 2.6 * k)} ${f(y0 + 9.5 * k)}Q${f(x0)} ${f(y0 + 11.5 * k)} ${f(x0 + 2.6 * k)} ${f(y0 + 9.5 * k)}`, null, stroke(line, 1.8 * k)),
    ]),
  ]);
}

/** La nave (coordenadas 48×56, morro hacia arriba): la hermana pequeña del cohete de la Partida rápida. */
function ship(d, animated) {
  const BODY = 'M100 16C128 42 142 82 142 124V158Q142 168 132 168H68Q58 168 58 158V124C58 82 72 42 100 16Z';
  const FIN = 'M64 112C34 126 22 158 26 194Q31 201 38 194Q48 176 66 172Z';
  const IB = '#4B5488', IN = ink(PINK, 0.5);
  const gNose = d.lin([[0, tint(PINK, 0.35)], [0.5, PINK], [1, shade(PINK, 0.3)]], 0, 0, 1, 0);
  const gFin = d.lin([[0, tint(PINK, 0.2)], [1, shade(PINK, 0.32)]]);
  const finId = d.sym(P(FIN, gFin, stroke(IN, 8)));
  return g({ transform: 'translate(0.5 0) scale(0.2375)' }, [
    g({ class: kls('tga-esc-climber__flame', animated && 'tga-esc-flame') }, [
      P('M78 180Q62 214 100 236Q138 214 122 180Q100 190 78 180Z', d.lin([[0, '#FFC93C'], [1, '#FF5D2E']]), stroke('#C2410C', 7)),
      P('M90 186Q84 206 100 220Q116 206 110 186Q100 190 90 186Z', '#FFF3B0'),
    ]),
    use(finId), use(finId, { transform: 'translate(200 0) scale(-1 1)' }),
    P('M74 162H126L120 184Q100 191 80 184Z', d.lin([[0, '#A9B4D6'], [1, '#5A668F']]), stroke('#39406E', 7)),
    P(BODY, d.lin([[0, '#FFFFFF'], [0.55, '#F4F6FF'], [1, '#C5CCEA']], 0, 0, 1, 0), stroke(IB, 8)),
    g({ 'clip-path': d.clip(P(BODY)) }, [
      R(40, 0, 120, 66, 0, gNose), P('M56 66H144', null, stroke(IN, 6)),
      R(40, 144, 120, 16, 0, gNose), P('M56 144H144', null, stroke(IN, 5)),
    ]),
    P(BODY, null, stroke(IB, 8)),
    P('M73 128C73 100 78 78 87 60', null, stroke('#FFFFFF', 8, { opacity: 0.85 })),
    C(100, 106, 24, d.lin([[0, '#EEF2FF'], [1, '#8E9BC0']]), stroke('#39406E', 7)),
    C(100, 106, 15, d.rad([[0, tint(CYAN, 0.7)], [0.6, CYAN], [1, shade(CYAN, 0.35)]]), stroke(ink(CYAN, 0.5), 5)),
    P('M90 102Q92 95 99 93', null, stroke('#FFFFFF', 6, { opacity: 0.9 })),
  ]);
}

// ───────────────────────── icono y tarjeta del modo ─────────────────────────
/**
 * Icono del modo: una escalera que sube hacia una estrella.
 * @param {{ size?: number|string|null, title?: string }} [o]
 * @returns {SVGSVGElement} viewBox 0 0 48 48
 */
export function ladderIcon({ size = 24, title } = {}) {
  const d = defs();
  const s = root('0 0 48 48', { size, title, cls: 'tga-esc tga-esc-icon' });
  const RAIL = '#B7A8FF', STEP = '#EDE8FF', I = ink(VIOLET, 0.46);
  const rails = 'M16.5 44V18M31.5 44V18', steps = 'M16.5 38.6H31.5M16.5 31.4H31.5M16.5 24.2H31.5';
  const STAR = starD(28.2, 11.2, 9.4, 4.7, 5, -80);
  add(s, [d.el,
    g({ transform: 'rotate(11 24 31)' }, [
      P(rails, null, stroke(I, 6.8)), P(steps, null, stroke(I, 5.6)),
      P(steps, null, stroke(STEP, 2.6)), P(rails, null, stroke(RAIL, 3.8)),
      P('M15.7 42V27', null, stroke('#FFFFFF', 1.2, { opacity: 0.7 })),
    ]),
    P(STAR, GOLD, stroke(GOLD_INK, 4)),
    P(STAR, d.lin([[0, GOLD_HI], [0.5, GOLD], [1, '#FFA51F']], 0.2, 0, 0.8, 1), stroke(GOLD, 1.3)),
    P('M23.6 10.6Q25.2 9.6 26.4 6.8', null, stroke('#FFFFFF', 1.4, { opacity: 0.85 })),
    glint(8.5, 12, 3.6, '#FFFFFF'), glint(41.5, 27, 2.8, '#FFE66D'),
  ]);
  return s;
}

/**
 * Ilustración de la tarjeta del modo («Jugar»): la nave salta de plataforma en plataforma hacia la estrella de la cima.
 * @param {{ size?: number|string|null, animated?: boolean, title?: string }} [o]
 * @returns {SVGSVGElement} viewBox 0 0 200 200 (cuadrada, como el hueco de arte de la tarjeta)
 */
export function ladderCardEl({ size = 200, animated = false, title } = {}) {
  const d = defs();
  const s = root('0 0 200 200', { size, title, cls: kls('tga-esc tga-esc-card', animated && 'tga-esc-anim') });
  add(s, [d.el,
    glint(22, 40, 8, '#FFE66D', twk(animated)), glint(186, 112, 6.5, '#FFFFFF', twk(animated, 'tga-d2')), glint(92, 20, 5, '#FFFFFF', twk(animated, 'tga-d4')),
    C(18, 96, 2.6, '#9BE7FF'), C(176, 168, 2.4, '#FFD6F0'), C(64, 62, 2, '#FFFFFF', { opacity: 0.8 }),
    // la estela de la nave: de plataforma en plataforma
    P('M30 150Q34 126 50 112', null, stroke('#FFFFFF', 3.2, { opacity: 0.55, 'stroke-dasharray': '1 8' })),
    platform(d, 60, 178, 92, { c: VIOLET, on: true, animated }),
    platform(d, 104, 146, 74, { c: VIOLET, on: true, animated }),
    platform(d, 140, 116, 58, { c: GOLD, on: true, glow: GOLD, animated }),
    bigStar(d, 142, 58, 38, { lit: true, animated }),
    g({ transform: 'translate(22 62) rotate(24 36 42) scale(1.5)' }, [g({ class: animated ? 'tga-float' : null }, [ship(d, animated)])]),
  ]);
  return s;
}

// ───────────────────────── la escalera: peldaño, estación, cima y nave ─────────────────────────
/**
 * Peldaño normal: una plataforma flotante. Apagada (por subir), encendida (superada) o dorada (la que se está jugando).
 * @param {{ size?: number|string|null, lit?: boolean, current?: boolean, animated?: boolean, title?: string }} [o]
 * @returns {SVGSVGElement} viewBox 0 0 96 40
 */
export function rungEl({ size = 56, lit = false, current = false, animated = false, title } = {}) {
  const d = defs();
  const s = root('0 0 96 40', { size, title, cls: kls('tga-esc tga-esc-rung', lit && 'is-lit', current && 'is-current', animated && 'tga-esc-anim') });
  add(s, [d.el,
    platform(d, 48, 17, 80, { c: current ? GOLD : lit ? VIOLET : DIM, on: lit || current, glow: current ? GOLD : CYAN, animated }),
    current ? [glint(10, 8, 4.6, '#FFFFFF', twk(animated)), glint(88, 27, 3.6, '#FFE66D', twk(animated, 'tga-d3'))] : null,
  ]);
  return s;
}

/**
 * Estación espacial: el dibujo de los dos peldaños seguros. Apagada, tiene las ventanas a oscuras; al llegar se encienden
 * las ventanas y la baliza.
 * @param {{ size?: number|string|null, lit?: boolean, animated?: boolean, title?: string }} [o]  lit: ya se ha llegado a ella
 * @returns {SVGSVGElement} viewBox 0 0 96 64
 */
export function stationEl({ size = 56, lit = false, animated = false, title } = {}) {
  const d = defs();
  const s = root('0 0 96 64', { size, title, cls: kls('tga-esc tga-esc-station', lit && 'is-lit', animated && 'tga-esc-anim') });
  const hull = lit ? '#F4F1FF' : '#BDB9E2', band = lit ? VIOLET : DIM, pan = lit ? CYAN : '#6F8FBF', glass = lit ? CYAN : '#7C8FC4';
  const I = ink(VIOLET, 0.44), IP = ink(pan, 0.48);
  const MODULE = 'M39 27H57A10 10 0 0 1 67 37V38A10 10 0 0 1 57 48H39A10 10 0 0 1 29 38V37A10 10 0 0 1 39 27Z';
  const panel = (x) => g(null, [
    R(x, 25, 19, 24, 4, d.lin([[0, tint(pan, 0.4)], [1, shade(pan, 0.28)]]), stroke(IP, 2.4)),
    P(`M${f(x + 6.3)} 26.5v21M${f(x + 12.7)} 26.5v21M${f(x + 1.5)} 37h16`, null, stroke(IP, 1.2, { opacity: 0.55 })),
    P(`M${f(x + 3.2)} 29.2h4.2`, null, stroke('#FFFFFF', 1.8, { opacity: 0.8 })),
  ]);
  const win = (x) => [
    R(x, 31.4, 6.4, 6.6, 2.1, lit ? d.lin([[0, '#FFF8C9'], [1, '#FFC02E']]) : '#3A3F86', stroke(lit ? GOLD_INK : I, 1.5)),
    lit ? C(x + 1.9, 33.2, 0.9, '#FFFFFF', { opacity: 0.9 }) : P(`M${f(x + 1.6)} 33.6V33.1`, null, stroke('#FFFFFF', 1, { opacity: 0.35 })),
  ];
  add(s, [d.el,
    // brazos y paneles solares
    P('M21 37H30M66 37H75', null, stroke(I, 5.4)), P('M21 37H30M66 37H75', null, stroke(STEEL, 2.2)),
    panel(2), panel(75),
    // antena con baliza
    P('M48 19V10.5', null, stroke(I, 4.6)), P('M48 19V10.5', null, stroke(STEEL, 1.8)),
    lit ? C(48, 8, 9, d.rad([[0, GOLD, 0.8], [0.5, GOLD, 0.3], [1, GOLD, 0]], 0.5, 0.5, 0.5), { class: kls('tga-esc-glow', animated && 'tga-esc-glow--on') }) : null,
    C(48, 8, 4, lit ? d.rad([[0, '#FFFBD1'], [1, GOLD]]) : '#6E78B8', { ...stroke(lit ? GOLD_INK : I, 1.8), class: 'tga-esc-station__light' }),
    // puerto de atraque (abajo) y cúpula (arriba)
    P('M41 47h14l-2.4 8.4h-9.2Z', d.lin([[0, '#A9B4D6'], [1, '#5A668F']]), stroke('#39406E', 2.2)),
    P('M39.5 28A8.5 9.5 0 0 1 56.5 28Z', d.lin([[0, tint(glass, 0.6)], [1, glass]]), stroke(ink(glass, 0.46), 2.2)),
    P('M43 24.6Q44.4 21.6 47.4 20.8', null, stroke('#FFFFFF', 1.5, { opacity: 0.85 })),
    // módulo principal: cápsula con franja y tres ventanas cuadradas
    P(MODULE, vol(d, hull, 0.6), stroke(I, 2.6)),
    g({ 'clip-path': d.clip(P(MODULE)) }, [R(28, 41.4, 40, 8, 0, d.lin([[0, tint(band, 0.25)], [1, shade(band, 0.2)]])), P('M28 41.4H68', null, stroke(I, 1.5))]),
    P(MODULE, null, stroke(I, 2.6)),
    P('M33.4 33.6Q34.6 30.6 38.4 30', null, stroke('#FFFFFF', 2, { opacity: 0.85 })),
    win(36.4), win(44.8), win(53.2),
    lit ? [glint(86, 13, 4.6, '#FFFFFF', twk(animated)), glint(11, 58, 3.4, '#FFE66D', twk(animated, 'tga-d3'))] : null,
  ]);
  return s;
}

/**
 * La cima de la escalera: la gran estrella sobre la última plataforma, con su corona de estrellitas. Mientras no se llega,
 * duerme (apagada, ojos cerrados); al llegar, despierta, brilla y se enciende la corona.
 * @param {{ size?: number|string|null, lit?: boolean, animated?: boolean, title?: string }} [o]  lit: se ha llegado a la cima
 * @returns {SVGSVGElement} viewBox 0 0 96 96
 */
export function summitEl({ size = 72, lit = false, animated = false, title } = {}) {
  const d = defs();
  const s = root('0 0 96 96', { size, title, cls: kls('tga-esc tga-esc-summit', lit && 'is-lit', animated && 'tga-esc-anim') });
  // corona: cuatro estrellitas en arco alrededor del pico de arriba
  const crown = [[9.5, 30, 0], [23, 10.5, 1], [73, 10.5, 2], [86.5, 30, 3]].map(([x, y, i]) => (lit
    ? g({ class: twk(animated, `tga-d${i + 1}`) }, [P(starD(x, y, 5.6, 2.7), GOLD_HI, stroke(GOLD_INK, 1.3))])
    : C(x, y, 2.1, '#A9A3DB', { stroke: '#4A4391', 'stroke-width': 0.9 })));
  add(s, [d.el,
    platform(d, 48, 79, 62, { c: lit ? GOLD : DIM, on: lit, glow: GOLD, animated }),
    crown,
    bigStar(d, 48, 41, 30, { lit, animated }),
  ]);
  return s;
}

/**
 * La nave que sube por la escalera (marca el peldaño en el que estás). Apunta hacia arriba.
 * @param {{ size?: number|string|null, animated?: boolean, title?: string }} [o]
 * @returns {SVGSVGElement} viewBox 0 0 48 56
 */
export function climberEl({ size = 44, animated = false, title } = {}) {
  const d = defs();
  const s = root('0 0 48 56', { size, title, cls: kls('tga-esc tga-esc-climber', animated && 'tga-esc-anim') });
  add(s, [d.el, ship(d, animated)]);
  return s;
}

// ───────────────────────── comodines ─────────────────────────
/**
 * Icono de un comodín de la Escalera. `half`: un planeta partido, con una mitad que se va · `crowd`: tres habitantes de la
 * galaxia · `lumi`: Lumi con su antena mandando ondas (ni tijeras, ni «50:50», ni teléfono, ni gradas).
 * @param {'half'|'crowd'|'lumi'} id
 * @param {{ size?: number|string|null, used?: boolean, title?: string }} [o]  used: ya gastado (apagado)
 * @returns {SVGSVGElement} viewBox 0 0 48 48
 */
export function lifelineIcon(id, { size = 40, used = false, title } = {}) {
  const key = LIFELINE_ICONS.includes(id) ? id : 'half';
  const d = defs();
  const s = root('0 0 48 48', { size, title, cls: kls('tga-esc tga-esc-lifeline', `tga-esc-lifeline--${key}`, used && 'is-used') });
  s.appendChild(d.el);
  if (key === 'half') {
    const c = CYAN, I = ink(c, 0.46), L = 'M22 7.5A16.5 16.5 0 0 0 22 40.5Z', Rr = 'M0 -16.5A16.5 16.5 0 0 1 0 16.5Z';
    add(s, [
      // la mitad que se queda
      P(L, vol(d, c), stroke(I, 2.6)),
      g({ 'clip-path': d.clip(P(L)) }, [
        P('M2 21Q12 16 24 19V25Q12 22 2 27Z', '#B8F1FF', { opacity: 0.9 }), P('M2 32Q12 29 24 31.5V35Q12 33 2 36Z', shade(c, 0.3), { opacity: 0.5 }),
        E(13, 14, 4.6, 2.6, '#FFFFFF', { opacity: 0.7, transform: 'rotate(-32 13 14)' }),
      ]),
      P(L, null, stroke(I, 2.6)),
      // la mitad que se va: se aparta, se aclara y pierde el contorno
      g({ transform: 'translate(29.5 25.5) rotate(14)', class: 'tga-esc-lifeline__gone' }, [
        P(Rr, c, { opacity: 0.26 }),
        P(Rr, null, stroke(shade(c, 0.12), 2.3, { 'stroke-dasharray': '0.1 4.6' })),
      ]),
      glint(40.5, 9, 4, '#FFFFFF'),
    ]);
  } else if (key === 'crowd') {
    const head = (x, y, r, c, one) => {
      const I = ink(c, 0.46);
      return g(null, [
        P(`M${x} ${f(y - r + 1)}V${f(y - r - 3.4)}`, null, stroke(I, 1.8)), C(x, y - r - 4.2, 1.9, GOLD, stroke(GOLD_INK, 1)),
        P(`M${f(x - r * 0.95)} 47.5C${f(x - r * 0.95)} ${f(y + r * 0.9)} ${f(x + r * 0.95)} ${f(y + r * 0.9)} ${f(x + r * 0.95)} 47.5Z`, vol(d, c), stroke(I, 2)),
        C(x, y, r, vol(d, c), stroke(I, 2)),
        one ? [C(x, y - 0.4, r * 0.46, '#FFFFFF', stroke(I, 1)), C(x + 0.3, y - 0.1, r * 0.24, NAVY), C(x - 0.6, y - 1, r * 0.09, '#FFFFFF')]
          : [E(x - r * 0.38, y - 0.6, r * 0.2, r * 0.25, NAVY), E(x + r * 0.38, y - 0.6, r * 0.2, r * 0.25, NAVY), C(x - r * 0.44, y - 1.3, r * 0.08, '#FFFFFF'), C(x + r * 0.32, y - 1.3, r * 0.08, '#FFFFFF')],
        P(`M${f(x - r * 0.3)} ${f(y + r * 0.42)}Q${x} ${f(y + r * 0.72)} ${f(x + r * 0.3)} ${f(y + r * 0.42)}`, null, stroke(I, 1.3)),
      ]);
    };
    add(s, [g({ 'clip-path': d.clip(R(0, 0, 48, 46.5, 0)) }, [head(11.5, 21.5, 8.2, FOLK[2].c, false), head(36.5, 21.5, 8.2, FOLK[1].c, false), head(24, 28, 10.8, FOLK[0].c, true)])]);
  } else {
    // Lumi (la cabeza de siempre, en pequeño) con la antena lanzando ondas
    const BODY = 'M120 58C137 60 151 77 162 98C172 117 178 135 178 154C178 190 153 212 120 212C87 212 62 190 62 154C62 135 68 117 78 98C89 77 103 60 120 58Z';
    const wave = (r) => `M${f(31 + r * Math.cos(-1.150))} ${f(10.5 + r * Math.sin(-1.150))}A${r} ${r} 0 0 1 ${f(31 + r * Math.cos(0.5))} ${f(10.5 + r * Math.sin(0.5))}`;
    add(s, [
      tube(wave(8.6), GOLD, 1.9), tube(wave(13.6), GOLD, 1.9),
      P('M19.6 19Q18.8 11.5 26.5 10.5', null, stroke('#14806F', 3.4)), P('M19.6 19Q18.8 11.5 26.5 10.5', null, stroke(MINT, 1.5)),
      g({ transform: 'translate(-4.4 2.6) scale(0.2)' }, [
        P(BODY, d.rad([[0, '#E6FFF5'], [0.38, MINT], [1, '#2EC4A6']], 0.34, 0.26, 0.86), stroke('#14806F', 11.5)),
        E(93, 98, 15, 8, '#FFFFFF', { opacity: 0.75, transform: 'rotate(-48 93 98)' }),
        g({ fill: '#FF8FB1', opacity: 0.62 }, [E(87, 165, 11.5, 7.5), E(153, 165, 11.5, 7.5)]),
        E(96, 141, 14.5, 18.5, NAVY), E(144, 141, 14.5, 18.5, NAVY), C(91, 133.5, 5.8, '#FFFFFF'), C(139, 133.5, 5.8, '#FFFFFF'),
        P('M108 167Q120 180 132 167', null, stroke(NAVY, 7)),
      ]),
      P(starD(29.5, 10, 6.4, 3.2, 5, -78), GOLD, stroke('#C98A00', 3.2)), P(starD(29.5, 10, 6.4, 3.2, 5, -78), d.lin([[0, '#FFFBD1'], [1, GOLD]])),
    ]);
  }
  return s;
}

// ───────────────────────── el público: habitantes de la galaxia ─────────────────────────
// Seis vecinos que se distinguen por la silueta, no solo por el color (y ninguno es menta: ese es Lumi).
const FOLK = [
  { c: '#8EDB5A', head: 'round', eyes: 1, top: 'ball' },     // verde, un solo ojo y una antena con bolita
  { c: '#5CC8FF', head: 'wide', eyes: 2, top: 'twin' },      // azul, cabeza ancha y dos antenas
  { c: '#FF8FB8', head: 'round', eyes: 2, top: 'ears' },     // rosa, con orejitas redondas
  { c: '#FFC93C', head: 'square', eyes: 2, top: 'bolt' },    // amarillo, cabeza cuadrada de robot
  { c: '#B79CFF', head: 'tall', eyes: 3, top: 'curls' },     // violeta, tres ojos y dos cuernos rizados
  { c: '#FF9F5A', head: 'round', eyes: 2, top: 'crest' },    // naranja, con cresta
];

/** Un habitante en coordenadas 48×56 (lo comparten citizenEl y crowdEl). */
function folk(d, i, mood, animated) {
  const F = FOLK[i], c = F.c, I = ink(c, 0.46), fill = vol(d, c), line = ink(c, 0.36);
  const up = mood === 'think' ? [0.5, -0.7] : [0, 0];
  const tops = {
    ball: () => [P('M24 10V4.6', null, stroke(I, 2.2)), C(24, 3.8, 2.7, GOLD, stroke(GOLD_INK, 1.2))],
    twin: () => [P('M17 12L14.2 5M31 12L33.8 5', null, stroke(I, 2.2)), C(13.8, 4.2, 2.5, '#FF8FB8', stroke(ink('#FF8FB8', 0.46), 1.2)), C(34.2, 4.2, 2.5, '#FF8FB8', stroke(ink('#FF8FB8', 0.46), 1.2))],
    ears: () => [C(13.2, 11.2, 5.2, fill, stroke(I, 2)), C(34.8, 11.2, 5.2, fill, stroke(I, 2)), C(13.4, 11.5, 2.4, tint(c, 0.55)), C(34.6, 11.5, 2.4, tint(c, 0.55))],
    bolt: () => [R(6.8, 18, 5, 8, 2, '#A9B4D6', stroke('#39406E', 1.6)), R(36.2, 18, 5, 8, 2, '#A9B4D6', stroke('#39406E', 1.6)), P('M24 10V5.5', null, stroke(I, 2.2)), R(21.4, 1.8, 5.2, 4.8, 1.6, PINK, stroke(ink(PINK, 0.46), 1.2))],
    curls: () => [tube('M17.5 9.5Q15 2.5 10 5.5Q8.5 8 11.2 8.6', c, 2.2), tube('M30.5 9.5Q33 2.5 38 5.5Q39.5 8 36.8 8.6', c, 2.2)],
    crest: () => [P('M14.5 13L16 3.6L21.2 9L24 1.8L26.8 9L32 3.6L33.5 13Z', '#FF6B4A', stroke(ink('#FF6B4A', 0.46), 2))],
  };
  const heads = {
    round: () => E(24, 22, 13.5, 13, fill, stroke(I, 2)),
    wide: () => E(24, 23, 15.2, 12, fill, stroke(I, 2)),
    square: () => R(11, 10, 26, 24.5, 8.5, fill, stroke(I, 2)),
    tall: () => E(24, 21.5, 12.2, 14, fill, stroke(I, 2)),
  };
  const happy = mood === 'cheer';
  const eyes = F.eyes === 1
    ? (happy ? eye(24, 21, 5, { color: NAVY, mood: 'happy' }) : [C(24, 20.5, 6.4, '#FFFFFF', stroke(I, 1.4)), C(24 + up[0] * 2, 21 + up[1] * 2, 3.5, NAVY), C(22.8 + up[0] * 2, 19.6 + up[1] * 2, 1.3, '#FFFFFF')])
    : F.eyes === 3
      ? [[17.8, 22.5], [24, 18], [30.2, 22.5]].map(([x, y]) => eye(x, y, 2.5, { color: NAVY, mood: happy ? 'happy' : 'open', look: up }))
      : [eye(19, 21, 3.1, { color: NAVY, mood: happy ? 'happy' : 'open', look: up }), eye(29, 21, 3.1, { color: NAVY, mood: happy ? 'happy' : 'open', look: up })];
  const my = F.eyes === 3 ? 29 : 28;
  const mouth = happy ? [P(`M20 ${my - 0.8}Q24 ${my + 6.4} 28 ${my - 0.8}Z`, '#7A2540', stroke(line, 1.5)), E(24, my + 1.8, 2, 1.1, '#FF7A9A')]
    : mood === 'think' ? P(`M21.6 ${my + 0.7}L26.6 ${my - 0.5}`, null, stroke(line, 1.8))
      : P(`M20.4 ${my - 0.6}Q24 ${my + 3.2} 27.6 ${my - 0.6}`, null, stroke(line, 1.7));
  const arm = (dd, hx, hy) => [tube(dd, c, 3.2), C(hx, hy, 2.5, fill, stroke(I, 1.5))];
  const armL = happy ? arm('M15 42L8.6 33', 8.3, 32.5) : arm('M14.8 42Q10.2 45 10.6 49.5', 10.6, 49.8);
  const armR = happy ? arm('M33 42L39.4 33', 39.7, 32.5)
    : mood === 'think' ? arm('M33.2 43Q40 41 32.6 34.2', 32.2, 33.8)
      : mood === 'vote' ? g({ class: kls('tga-esc-fig__arm', animated && 'tga-esc-wave') }, [
        // paleta de votar: un disco con una estrella (sin letras ni números)
        P('M40.8 32.5L42.6 21', null, stroke('#39406E', 3.4)), P('M40.8 32.5L42.6 21', null, stroke('#FFFFFF', 1.5)),
        C(43, 16.5, 5, '#FFFFFF', stroke('#39406E', 1.6)), P(starD(43, 16.7, 3.3, 1.6), GOLD, stroke(GOLD_INK, 0.9)),
        arm('M33 42L40.6 33', 40.8, 32.6),
      ]) : arm('M33.2 42Q37.8 45 37.4 49.5', 37.4, 49.8);
  return g({ class: kls('tga-esc-fig', `tga-esc-fig--${mood}`, animated && `tga-esc-fig--anim tga-esc-d${i}`) }, [
    E(19.2, 53.3, 4.2, 2.3, fill, stroke(I, 1.6)), E(28.8, 53.3, 4.2, 2.3, fill, stroke(I, 1.6)),
    E(24, 44.5, 10.5, 9.8, fill, stroke(I, 2)), E(24, 47.2, 6, 5, tint(c, 0.62), { opacity: 0.6 }),
    tops[F.top](),
    heads[F.head](),
    E(17.5, 14.5, 4.2, 2.3, '#FFFFFF', { opacity: 0.42, transform: 'rotate(-30 17.5 14.5)' }),
    g({ fill: '#FF7FA5', opacity: 0.5 }, [E(14.2, 26.5, 2.7, 1.7), E(33.8, 26.5, 2.7, 1.7)]),
    g({ class: animated && !happy ? 'tga-blink' : null }, eyes),
    mouth,
    armL, armR,
    mood === 'think' ? g({ fill: '#FFFFFF', ...stroke(NAVY, 1.1) }, [C(39.5, 10.5, 1.7, undefined, { class: animated ? 'tga-esc-dot' : null }), C(43.6, 5.8, 2.5, undefined, { class: animated ? 'tga-esc-dot tga-esc-dot--b' : null })]) : null,
    happy ? [glint(5, 24, 3, '#FFE66D', twk(animated)), glint(43.5, 22, 2.6, '#FFFFFF', twk(animated, 'tga-d2'))] : null,
  ]);
}

/**
 * Un habitante de la galaxia (los que votan en «El público»). Cada índice es un personaje distinto y siempre el mismo.
 * `idle` espera · `think` se lo piensa (mano en la barbilla) · `vote` levanta su paleta de votar · `cheer` celebra.
 * @param {number} index  0 … CITIZENS − 1 (se reduce con el resto si es mayor)
 * @param {{ size?: number|string|null, mood?: 'idle'|'think'|'vote'|'cheer', animated?: boolean, title?: string }} [o]
 * @returns {SVGSVGElement} viewBox 0 0 48 56
 */
export function citizenEl(index = 0, { size = 48, mood = 'idle', animated = false, title } = {}) {
  const i = (((Math.trunc(Number(index)) || 0) % CITIZENS) + CITIZENS) % CITIZENS;
  const m = CITIZEN_MOODS.includes(mood) ? mood : 'idle';
  const d = defs();
  const s = root('0 0 48 56', { size, title, cls: kls('tga-esc tga-esc-citizen', `tga-esc-citizen--${m}`, animated && 'tga-esc-anim') });
  add(s, [d.el, folk(d, i, m, animated)]);
  return s;
}

/**
 * El público entero: los seis habitantes en su grada (dos bancos curvos que flotan). Es un público de ficción: quien lo
 * enseñe lo presenta como «los habitantes de la galaxia».
 * @param {{ size?: number|string|null, mood?: 'idle'|'think'|'vote'|'cheer', moods?: string[], animated?: boolean, title?: string }} [o]
 *   mood: el de todos · moods: uno por habitante (0 … CITIZENS − 1), si se quiere que no hagan todos lo mismo.
 * @returns {SVGSVGElement} viewBox 0 0 240 150
 */
export function crowdEl({ size = 240, mood = 'idle', moods = null, animated = false, title } = {}) {
  const d = defs();
  const s = root('0 0 240 150', { size, title, cls: kls('tga-esc tga-esc-crowd', animated && 'tga-esc-anim') });
  const moodOf = (i) => { const m = moods?.[i] ?? mood; return CITIZEN_MOODS.includes(m) ? m : 'idle'; };
  const seat = (i, x, y, k) => g({ transform: `translate(${f(x - 24 * k)} ${y}) scale(${k})` }, [folk(d, i, moodOf(i), animated)]);
  const I = ink(VIOLET, 0.44);
  const bench = (x0, x1, y, h, bend, c, front) => {
    const m = (x0 + x1) / 2, D = `M${x0} ${y}Q${m} ${y + bend} ${x1} ${y}V${y + h}Q${m} ${y + h + bend} ${x0} ${y + h}Z`;
    const studs = [];
    for (let i = 1; i <= 5; i++) {
      const t = i / 6, x = x0 + (x1 - x0) * t, yy = y + h * 0.56 + bend * 2 * t * (1 - t);
      studs.push(i % 2 ? P(starD(x, yy, 4.2, 2.1), GOLD_HI, stroke(GOLD_INK, 1.1)) : C(x, yy, 2.2, '#FFF3B0', { stroke: GOLD_INK, 'stroke-width': 0.9 }));
    }
    return g(null, [
      front ? E(m, y + h + bend / 2 + 9, (x1 - x0) * 0.3, 4, CYAN, { opacity: 0.5, class: kls('tga-esc-glow', animated && 'tga-esc-glow--on') }) : null,
      P(D, d.lin([[0, tint(c, 0.38)], [0.45, c], [1, shade(c, 0.36)]]), stroke(I, 9)),
      P(D, d.lin([[0, tint(c, 0.38)], [0.45, c], [1, shade(c, 0.36)]]), stroke(c, 4)),
      P(`M${x0 + 8} ${y + 2.5}Q${m} ${y + bend + 1.5} ${x1 - 26} ${y + 3.4}`, null, stroke('#FFFFFF', 2.4, { opacity: 0.6 })),
      studs,
    ]);
  };
  add(s, [d.el,
    glint(16, 20, 6, '#FFE66D', twk(animated)), glint(226, 34, 5, '#FFFFFF', twk(animated, 'tga-d2')), C(34, 44, 2, '#9BE7FF'), C(208, 12, 2.2, '#FFD6F0'),
    seat(3, 72, 4, 0.98), seat(4, 120, 0, 0.98), seat(5, 168, 4, 0.98),
    bench(40, 200, 50, 15, 7, '#7466E8', false),
    seat(0, 52, 56, 1.16), seat(1, 120, 60, 1.16), seat(2, 188, 56, 1.16),
    bench(16, 224, 112, 19, 9, VIOLET, true),
  ]);
  return s;
}

// ───────────────────────── medalla del récord ─────────────────────────
const METAL = {
  none: { c: '#A7B0CF', hi: '#DCE2F3', lo: '#6E789F' },
  bronce: { c: '#E7985E', hi: '#FFD9B5', lo: '#AD5B2C' },
  plata: { c: '#CBD5EA', hi: '#FFFFFF', lo: '#8491B8' },
  oro: { c: '#FFD23F', hi: '#FFF6C2', lo: '#F08A00' },
};

/** Metal de la medalla según el peldaño más alto: sin récord · 1-4 bronce · 5-9 plata · 10-14 oro · 15 oro con corona. */
export const recordTier = (step) => { const n = Math.trunc(Number(step) || 0); return n >= 15 ? 'cima' : n >= 10 ? 'oro' : n >= 5 ? 'plata' : n >= 1 ? 'bronce' : 'none'; };

/**
 * Medalla del récord del modo («Récord: peldaño 9»). El número lo escribe la pantalla al lado; la medalla cambia de metal
 * con las estaciones pasadas y lleva tantas estrellitas en la cinta como tramos superados (0-3), para no depender del color.
 * @param {{ size?: number|string|null, step?: number, animated?: boolean, title?: string }} [o]  step: peldaño más alto (0 = aún sin récord)
 * @returns {SVGSVGElement} viewBox 0 0 120 150 (como medalEl)
 */
export function recordMedalEl({ size = 48, step = 0, animated = false, title } = {}) {
  const tier = recordTier(step), top = tier === 'cima', T = METAL[top ? 'oro' : tier], I = ink(T.lo, 0.55);
  const rb = tier === 'none' ? '#8E96BD' : VIOLET, IR = ink(rb, 0.5), stars = { none: 0, bronce: 0, plata: 1, oro: 2, cima: 3 }[tier];
  const d = defs();
  const s = root('0 0 120 150', { size, title, cls: kls('tga-esc tga-esc-medal', `tga-esc-medal--${tier}`, animated && 'tga-esc-anim') });
  const rungs = 'M47 114.5H73M42.5 124H77.5';
  add(s, [d.el,
    // cinta en V
    P('M22 4H50L69 62L46 73Z', shade(rb, 0.22), stroke(IR, 3)), P('M33 4H40L58.5 66L52 69.5Z', tier === 'none' ? '#FFFFFF' : MINT, { opacity: 0.75 }),
    P('M98 4H70L51 62L74 73Z', d.lin([[0, tint(rb, 0.3)], [1, rb]]), stroke(IR, 3)), P('M87 4H80L61.5 66L68 69.5Z', tier === 'none' ? '#FFFFFF' : MINT, { opacity: 0.9 }),
    R(51, 58, 18, 13, 5, d.lin([[0, T.hi], [1, T.c]]), stroke(I, 2.6)),
    g({ class: animated ? 'tga-medal-swing' : null }, [
      C(60, 104, 40, d.lin([[0, T.hi], [0.45, T.c], [1, T.lo]], 0.15, 0, 0.85, 1), stroke(I, 3.6)),
      C(60, 104, 30.5, d.lin([[0, T.lo], [0.6, T.c], [1, T.hi]], 0.15, 0, 0.85, 1), stroke(mix(T.lo, I, 0.4), 2.2)),
      C(60, 104, 26.5, d.rad([[0, T.hi], [0.7, T.c], [1, mix(T.c, T.lo, 0.5)]], 0.36, 0.3, 0.8)),
      // emblema: la estrella sobre dos peldaños
      P(rungs, null, stroke(I, 8.4)), P(rungs, null, stroke('#FFFFFF', 4.2)),
      P(starD(60, 96, 14, 7), '#FFFFFF', stroke(I, 6.4)), P(starD(60, 96, 14, 7), '#FFFFFF', stroke('#FFFFFF', 1.6)),
      P('M29 92A33 33 0 0 1 48 73', null, stroke('#FFFFFF', 4, { opacity: 0.8 })), C(86, 126, 2.6, '#FFFFFF', { opacity: 0.6 }),
    ]),
    // estrellitas de la cinta: una por tramo superado
    Array.from({ length: stars }, (_, i) => P(starD(60 + (i - (stars - 1) / 2) * 17, 20 + Math.abs(i - (stars - 1) / 2) * 3, 7.5, 3.7), GOLD_HI, stroke(GOLD_INK, 2))),
    top ? [glint(106, 70, 8, '#FFFFFF', twk(animated)), glint(13, 120, 6, '#FFE66D', twk(animated, 'tga-d3')), glint(104, 136, 4.5, '#FFFFFF', twk(animated, 'tga-d2'))] : tier === 'oro' ? glint(104, 72, 6.5, '#FFFFFF', twk(animated)) : null,
  ]);
  return s;
}
