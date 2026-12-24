// TriviGalaxia · Arte — caja de dibujo de los guías (docs/GUIAS.md, «Receta»). Lumi no la usa: vive en ../mascot.js.
// Lo que da es lo que hace que los siete parezcan de la misma familia: el mismo ojo, la misma sombra, el mismo brillo y los
// mismos efectos de cada estado. Los nombres de clase `lm-…` son los de Lumi a propósito: así heredan sus animaciones (../art.css).
import { el, g, P, C, E, R, f, stroke, tint, shade, ink, mix, starD, spark } from '../core.js';

export { el, g, P, C, E, R, f, stroke, tint, shade, ink, mix, starD, spark };
/** Azul noche de ojos, bocas y cejas; dorado de las estrellas; rosa de los mofletes. Los de Lumi. */
export const NOCHE = '#232B63', ORO = '#FFE66D', ORO_BORDE = '#C98A00', ROSA = '#FF8FB1';

/** Pieza alternativa de las de Lumi (ojos, boca, cejas): apagada hasta que la enciende ../art.css en su estado. */
export const alt = (cls, kids, more) => g({ class: `lm-alt ${cls}`, opacity: 0, ...more }, kids);
/** Pieza que SOLO se ve en esos estados: en('happy cheer', […]). */
export const en = (moods, kids, more = {}) => { const { class: cls = '', ...rest } = more; return g({ class: `lm-alt ${moods.split(' ').map((m) => `gu-en-${m}`).join(' ')} ${cls}`.trim(), opacity: 0, ...rest }, kids); };
/** Pieza que se ve siempre MENOS en esos estados: salvo('sleep', […]). */
export const salvo = (moods, kids, more = {}) => { const { class: cls = '', ...rest } = more; return g({ class: `gu-fijo ${moods.split(' ').map((m) => `gu-no-${m}`).join(' ')} ${cls}`.trim(), ...rest }, kids); };

/** Articulación: el grupo de fuera lleva la POSE del estado (con su transición) y el de dentro la animación en bucle. */
export const junta = (name, kids, more) => g({ class: `gu-pose ${name}-pose`, ...more }, [g({ class: name }, kids)]);
/** Sitios vacíos donde se cuelgan el gorro y lo que va al cuello (gorros.js). */
export const sitioGorro = () => g({ class: 'gu-gorro' });
export const sitioCuello = () => g({ class: 'gu-cuello' });

export const sombra = (rx = 44) => E(120, 249, rx, 6.5, '#0B1030', { opacity: 0.2, class: 'lm-shadow' });
/** Resplandor suave por detrás. Más flojo que el de Lumi: la que brilla es ella. */
export const aura = (d, color, { x = 120, y = 140, r = 104, op = 0.34 } = {}) => C(x, y, r, d.rad([[0, color, op], [0.55, color, op * 0.36], [1, color, 0]], 0.5, 0.5, 0.5), { class: 'lm-aura' });

/** Pupila de la casa: óvalo azul noche con sus dos brillos. `fill` = tinta(d). */
export const tinta = (d) => d.lin([[0, '#1B2152'], [0.55, NOCHE], [1, '#3B56C9']]);
export const ojo = (fill, x, y, rx = 15.5, ry = 19) => g(null, [
  E(x, y, rx, ry, fill, stroke('#141A45', 1.6)),
  E(x, y + ry * 0.53, rx * 0.62, ry * 0.32, '#6E93FF', { opacity: 0.55 }),
  C(x - rx * 0.32, y - ry * 0.4, rx * 0.375, '#FFFFFF'), C(x + rx * 0.35, y + ry * 0.37, rx * 0.175, '#FFFFFF', { opacity: 0.9 }),
]);
/** Brazo o pata en forma de tubo, como los de Lumi. */
export const tubo = (dd, { borde, color, luz = '#FFFFFF', w = 15.5 }) => [P(dd, null, stroke(borde, w + 6)), P(dd, null, stroke(color, w)), P(dd, null, stroke(luz, w * 0.23, { opacity: 0.6, transform: 'translate(-2 -3)' }))];

/** Estela de los pies, en reposo. `kids`: hasta cinco dibujitos ya colocados alrededor de (120, 230). */
export const estela = (kids) => g({ class: 'lm-trail' }, kids.map((k, i) => g({ class: `lm-tr lm-tr${i + 1}` }, k)));

const zeta = (x, y, s, cls) => g({ transform: `translate(${x} ${y}) scale(${s})` }, [g({ class: `lm-z ${cls}` }, [P('M0 0H11L0 13H11', null, stroke(NOCHE, 6)), P('M0 0H11L0 13H11', null, stroke('#FFFFFF', 2.8))])]);
const CONFETI = ['#FFD166', '#EF476F', '#4CC9F0', '#B79CFF', '#80ED99', '#FF9ECD', '#FFFFFF'];
/**
 * Los efectos de alrededor en cada estado (chispas al animar, puntos al pensar, zetas, ¡!, confeti). Van FUERA de lm-pose.
 *   salta: [[nodo dibujado en (0,0), x, y], …] lo que brota en «cheer» (hasta cinco). Sin él, estrellas y destellos.
 *   confeti: (i, color) => nodo dibujado en (0,0), para cambiar el papelito; null = el normal en esa vuelta.
 *   mueve: { piensa, duerme, guau, rayas, suave } → [dx, dy] si el efecto choca con la silueta (guau = el «!»; rayas = las de al lado).
 */
export function efectos({ salta, confeti, mueve = {}, colores = CONFETI } = {}) {
  const lejos = (k) => ({ transform: `translate(${(mueve[k] ?? [0, 0]).join(' ')})` });
  const brota = salta ?? [
    [P(starD(0, 0, 12, 6), ORO, stroke(ORO_BORDE, 2.4)), 34, 92], [spark(0, 0, 11), 206, 74], [spark(0, 0, 8, '#9BFFD9'), 52, 44],
    [P(starD(0, 0, 9, 4.5), '#FF9ECD', stroke('#B8437E', 2.2)), 210, 130], [spark(0, 0, 6), 22, 146]];
  const papeles = Array.from({ length: 16 }, (_, i) => {
    const a = (-90 + (i - 7.5) * 21 + (i % 2 ? 6 : -6)) * Math.PI / 180, r = 78 + (i * 37 % 46), c = colores[i % colores.length];
    const n = g({ class: 'lm-conf' }, confeti?.(i, c) ?? (i % 3 === 0 ? C(0, 0, 4.2, c) : i % 3 === 1 ? R(-4.5, -2.6, 9, 5.2, 1.4, c) : P('M0-5L4.6 3.4H-4.6Z', c)));
    n.style.setProperty('--dx', `${f(Math.cos(a) * r)}px`); n.style.setProperty('--dy', `${f(Math.sin(a) * r - 20)}px`);
    n.style.setProperty('--rot', `${(i * 97) % 360 + 240}deg`); n.style.setProperty('--dl', `${-(i % 5) * 0.07}s`);
    return n;
  });
  return [
    alt('lm-fx lm-fx-cheer', brota.map(([n, x, y], i) => g({ transform: `translate(${x} ${y})` }, [g({ class: `lm-pop lm-p${i + 1}` }, n)]))),
    alt('lm-fx lm-fx-think', [g({ fill: '#FFFFFF', ...stroke(NOCHE, 2.6) }, [[180, 78, 5], [196, 60, 7], [215, 40, 9.5]].map(([x, y, r], i) => C(x, y, r, undefined, { class: `lm-dot lm-p${i + 1}` })))], lejos('piensa')),
    alt('lm-fx lm-fx-sleep', [zeta(176, 86, 0.8, 'lm-p1'), zeta(192, 62, 1.05, 'lm-p2'), zeta(210, 34, 1.35, 'lm-p3')], lejos('duerme')),
    alt('lm-fx lm-fx-wow', [g({ class: 'lm-bang' }, [g(lejos('guau'), [P('M52 30L62 28L60 62L55 62Z', ORO, stroke(ORO_BORDE, 2.6)), C(58, 73, 5, ORO, stroke(ORO_BORDE, 2.6))]), P('M196 52l8-12M206 66l14-6M184 42l2-13', null, { ...stroke('#FFFFFF', 4), ...lejos('rayas') })])]),
    alt('lm-fx lm-fx-soft', [g({ class: 'lm-pop lm-p1' }, [spark(200, 96, 8, ORO)]), g({ class: 'lm-pop lm-p3' }, [spark(212, 118, 4.6)])], lejos('suave')),
    alt('lm-fx lm-fx-celebrate', [g({ transform: 'translate(120 120)' }, papeles)]),
  ];
}
