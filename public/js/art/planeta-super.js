// TriviGalaxia · Arte — Planeta Súper y su guardián: lo que los distingue de los demás (planets.js pone la bola, las luces, la cara y los brazos).
// Un superhéroe de tela y retales: antifaz ciruela, capa amarilla, un parche cosido y la sombra hecha con los puntos gordos de los tebeos viejos.
// Nada en el pecho: ni letras ni emblemas, y nunca un traje rojo y azul.
import { g, P, C, E, R, f, stroke, tint, shade, ink, mix } from './core.js';

export const withHero = (pack) => pack.id === 'superheroes';

/** Puntos de imprenta en la mitad de abajo a la derecha: cuanto más a la sombra, más gordos. */
const halftone = (cx, cy, r, color, opacity, step) => {
  const out = [];
  for (let j = 0, y = -r; y <= r; y += step * 0.86, j++) for (let x = -r + (j % 2) * step / 2; x <= r; x += step) {
    const k = (x + y * 1.15) / r - 0.12;                     // 0 en la frontera de la luz, 1 en lo más oscuro
    if (k > 0.05 && x * x + y * y < (r + 4) ** 2) out.push(C(cx + x, cy + y, Math.min(step * 0.47, step * (0.14 + k * 0.34))));
  }
  return g({ fill: color, opacity }, out);
};
/** Retal cosido, centrado en (0, 0), de unos 26 de lado. */
const patch = (color, edge, check) => [R(-13, -11, 26, 22, 4, color, stroke(edge, 2.4)), P('M-13-4H13M-13 4H13M-5-11V11M5-11V11', null, stroke(check, 2.2, { opacity: 0.7 })), P('M-17-6h8M-17 5h8M9-6h8M9 5h8M-6-15v8M6-15v8M-6 7v8M6 7v8', null, stroke(edge, 2.2))];
/** Antifaz con los agujeros en (±ex, 0), de radio er. Sin orejas ni picos. */
const mask = (ex, er, color, edge, holes = '#FFFFFF') => {
  const w = ex + er * 2.35, h = er * 2.05;
  const d = `M${f(-w)} ${f(-h * 0.62)}Q${f(-ex)} ${f(-h * 1.05)} 0 ${f(-h * 0.7)}Q${f(ex)} ${f(-h * 1.05)} ${f(w)} ${f(-h * 0.62)}Q${f(w * 1.08)} ${f(h * 0.55)} ${f(ex * 1.25)} ${f(h * 0.98)}Q${f(ex * 0.45)} ${f(h * 1.02)} 0 ${f(h * 0.34)}Q${f(-ex * 0.45)} ${f(h * 1.02)} ${f(-ex * 1.25)} ${f(h * 0.98)}Q${f(-w * 1.08)} ${f(h * 0.55)} ${f(-w)} ${f(-h * 0.62)}Z`;
  return [P(d, color, stroke(edge, 2.6)), P(`M${f(-w * 0.86)} ${f(-h * 0.5)}Q${f(-ex)} ${f(-h * 0.84)} ${f(-er * 0.9)} ${f(-h * 0.6)}`, null, stroke(tint(color, 0.45), 2.4, { opacity: 0.75 })),
    holes ? [-1, 1].map((s) => E(s * ex, 0, er * 1.28, er * 1.36, holes, stroke(edge, 2))) : null];
};
/** Las dos cintas del nudo del antifaz, hacia la derecha desde (0, 0). */
const ribbons = (color, edge) => [P('M0 0Q14-12 28-7L23 0L31 6Q14 6 0 0Z', color, stroke(edge, 2.4)), P('M0 0Q12 5 20 18L12 17L9 25Q0 14 0 0Z', shade(color, 0.12), stroke(edge, 2.4))];

/**
 * Lo propio del planeta. @returns {{ behind: any, clipped: any, front: any }} detrás de la bola, encima y recortado, y por delante
 */
export function heroPlanet({ cx, cy, rad, c0, c1, c2, locked, anim }) {
  const edge = ink(c1, 0.5), cape = c2, lining = mix(c2, c1, 0.34), plum = locked ? shade(c1, 0.25) : c1, r = rad;
  // capa al viento: sale por detrás, de los hombros, y ondea hacia la derecha
  const behind = g({ transform: `translate(${cx} ${cy})` }, [g({ class: anim ? 'tga-wave' : null }, [
    P(`M${f(-r * 0.78)} ${f(-r * 0.36)}C${f(-r * 1.2)} ${f(r * 0.3)} ${f(-r * 1.36)} ${f(r * 0.9)} ${f(-r * 1.16)} ${f(r * 1.36)}Q${f(-r * 0.84)} ${f(r * 1.08)} ${f(-r * 0.56)} ${f(r * 1.32)}T${f(r * 0.06)} ${f(r * 1.36)}T${f(r * 0.72)} ${f(r * 1.26)}T${f(r * 1.46)} ${f(r * 0.94)}C${f(r * 1.66)} ${f(r * 0.4)} ${f(r * 1.3)} ${f(r * 0.1)} ${f(r * 1.56)} ${f(-r * 0.36)}Q${f(r * 1.16)} ${f(-r * 0.24)} ${f(r * 0.78)} ${f(-r * 0.5)}Z`, cape, stroke(edge, 3)),
    P(`M${f(r * 0.96)} ${f(-r * 0.12)}Q${f(r * 1.26)} ${f(r * 0.3)} ${f(r * 1.12)} ${f(r * 0.86)}M${f(r * 0.7)} ${f(r * 0.78)}L${f(r * 0.82)} ${f(r * 1.12)}M${f(-r * 0.74)} ${f(r * 0.74)}L${f(-r * 0.9)} ${f(r * 1.14)}M${f(-r * 0.2)} ${f(r * 1.02)}L${f(-r * 0.22)} ${f(r * 1.24)}`, null, stroke(lining, 4.4)),
    P(`M${f(r * 1.2)} ${f(-r * 0.12)}Q${f(r * 1.38)} ${f(r * 0.02)} ${f(r * 1.36)} ${f(r * 0.2)}`, null, stroke('#FFFFFF', 3, { opacity: locked ? 0.15 : 0.7 })),
  ])]);
  const clipped = [halftone(cx, cy, r, mix(c0, c1, 0.78), locked ? 0.4 : 0.62, r * 0.17), g({ transform: `translate(${f(cx - r * 0.42)} ${f(cy - r * 0.62)}) rotate(-16) scale(${f(r / 62)})` }, patch(locked ? tint(c0, 0.15) : tint(c2, 0.45), edge, mix(c0, c2, 0.4)))];
  const y = cy + r * 0.06, chin = cy + r * 0.62;
  const front = [
    // el cuello de la capa, que da la vuelta por delante, y su botón
    P(`M${f(cx - r * 0.9)} ${f(cy + r * 0.4)}Q${cx} ${f(cy + r * 1.02)} ${f(cx + r * 0.9)} ${f(cy + r * 0.4)}L${f(cx + r * 0.82)} ${f(cy + r * 0.62)}Q${cx} ${f(cy + r * 1.26)} ${f(cx - r * 0.82)} ${f(cy + r * 0.62)}Z`, cape, stroke(edge, 2.6)),
    C(cx, chin + r * 0.18, r * 0.13, locked ? tint(c1, 0.2) : '#FFFFFF', stroke(edge, 2.6)), C(cx, chin + r * 0.18, r * 0.045, edge),
    g({ transform: `translate(${f(cx + r * 0.86)} ${f(y - r * 0.08)}) rotate(-14) scale(${f(r / 66)})` }, [g({ class: anim ? 'tga-wave' : null }, ribbons(plum, edge))]),
    g({ transform: `translate(${cx} ${f(y)})` }, mask(r * 0.3, r * 0.145, plum, edge, locked ? tint(c0, 0.25) : '#FFFFFF')),
  ];
  return { behind, clipped, front };
}

// Cifras de «1.000», trazadas: así se ven igual en todas partes.
const THOUSAND = 'M-21.500-5L-17-8.500V8.500M-10.500 8.400V8.500M-4-3.500a4 5 0 0 1 8 0v7a4 5 0 0 1-8 0ZM8.500-3.500a4 5 0 0 1 8 0v7a4 5 0 0 1-8 0ZM21-3.500a4 5 0 0 1 8 0v7a4 5 0 0 1-8 0Z';
/** Pesa de mil kilos, con la argolla arriba, de unos 64 de ancho y centrada en el asa. `paper`: se ha roto y se ve que era de cartón. */
const weight = (edge, paper = false) => {
  const iron = '#4A4E78', card = '#D9A56B', body = 'M-22 10H22Q26 10 27 14L35 46Q36 52 30 52H-30Q-36 52-35 46L-27 14Q-26 10-22 10Z';
  return [P('M-11 12V2A11 11 0 0 1 11 2V12', null, stroke(edge, 11)), P('M-11 12V2A11 11 0 0 1 11 2V12', null, stroke(iron, 5.6)), P(body, iron, stroke(edge, 3)), P('M-22 17L-27 40', null, stroke('#FFFFFF', 3.6, { opacity: 0.45 })),
    g({ transform: 'translate(-3.200 32.500) scale(.86)' }, P(THOUSAND, null, stroke('#FFFFFF', 4.6))),
    paper ? [P('M8 8L14 18L20 14L22 27L31 26L36 48Q38 34 28 10Z', card, stroke(edge, 2.6)), P('M22 13l2 8M27 15l3 8M31 30l2 8', null, stroke(shade(card, 0.35), 2)), P('M-35 46L-20 41L-12 47L-4 42L3 52H-30Q-36 52-35 46Z', card, stroke(edge, 2.6)), P('M-26 46v5M-19 44v7M-9 47v4', null, stroke(shade(card, 0.35), 2))] : null];
};

/**
 * Lo propio del guardián, según cómo le vaya. @param {{ c0: string, c1: string, c2: string, mood: string, animated: boolean, edge: string }} o
 * @returns {{ back: any, belly: any, own: any, mask: any, front: any, fx: any }} detrás del cuerpo · en la barriga · en la mano · bajo los ojos · encima de la cara · en el suelo
 */
export function heroBoss({ c0, c1, c2, mood, animated, edge }) {
  const ko = mood === 'vencido', hurt = mood === 'danado', o = (w = 3) => stroke(edge, w), fold = mix(c2, c1, 0.34);
  const cape = ko ? null : g({ class: animated ? 'tga-wob' : null }, hurt
    ? [P('M60 72C36 98 24 132 22 170Q40 158 56 172T92 172T128 174T164 170C160 140 158 100 140 72Z', c2, o()), P('M44 118L38 158M150 120L150 158', null, stroke(fold, 5))]
    : [P('M58 66C30 92 8 126 4 166Q22 152 38 168T74 174T126 174T162 168T196 158C184 126 168 92 142 66Z', c2, o()), P('M34 112L20 152M46 128L38 160M164 116L178 150M152 128L160 160', null, stroke(fold, 5)), P('M40 94Q26 112 18 132', null, stroke('#FFFFFF', 3.4, { opacity: 0.7 }))]);
  const belly = [halftone(100, 112, 62, mix(c0, c1, 0.78), 0.5, 10.5), g({ transform: 'translate(70 150) rotate(12) scale(1.050)' }, patch(tint(c2, 0.45), edge, mix(c0, c2, 0.4)))];
  const own = ko || hurt ? null : g({ transform: 'translate(166 26) rotate(7) scale(.98)' }, weight(edge));
  const plum = shade(c1, 0.06);
  const face = g({ transform: ko ? 'translate(103 72) rotate(10) scale(.74)' : hurt ? 'translate(100 104) rotate(-5)' : 'translate(100 105)' }, [
    ko ? null : g({ transform: 'translate(52 -4) rotate(-10)' }, [g({ class: animated ? 'tga-wave' : null }, ribbons(plum, edge))]), mask(23, 11.5, plum, edge, ko ? null : '#FFFFFF'), ko ? [-1, 1].map((s) => E(s * 23, 0, 13, 13.500, mix(c0, c1, 0.18), stroke(edge, 2))) : null]);
  // si le das, la pesa se le baja y el viento le echa la capa por la cara
  const front = hurt ? [g({ transform: 'translate(163 104) rotate(9) scale(.86)' }, weight(edge)), P('M52 66C62 48 96 42 118 52C108 62 104 72 106 82C96 92 92 106 82 120Q74 110 66 118T44 118C38 100 42 80 52 66Z', c2, o()), P('M66 66Q58 84 58 104M86 60Q78 80 78 104', null, stroke(fold, 4.6)), P('M56 72Q50 82 49 92', null, stroke('#FFFFFF', 3, { opacity: 0.8 }))] : null;
  const fx = ko ? [
    P('M88 189C78 176 104 168 118 175C128 164 150 170 158 176C178 172 190 184 176 189Q132 196 88 189Z', c2, o(2.6)), P('M112 186Q118 178 128 177M140 187Q146 179 158 180', null, stroke(fold, 3.6)),
    g({ transform: 'translate(52 146) rotate(-9) scale(.86)' }, weight(edge, true)),
  ] : null;
  return { back: cape, belly, own, mask: face, front, fx };
}
