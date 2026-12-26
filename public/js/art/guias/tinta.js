// TriviGalaxia · Arte — Tinta, el pulpo: escribe con ocho lápices y siempre anda a medias de una idea. Brazos con forma (no tubos) y un rizo de gota.
import { el, g, P, C, E, R, f, stroke, spark, starD, alt, en, salvo, junta, sitioGorro, sitioCuello, sombra, aura, tinta, ojo, estela, efectos, NOCHE, ROSA } from './base.js';

const LILA_L = '#DCC0FF', LILA = '#A97BF5', LILA_D = '#7A45D6', BORDE = '#45208F', FUCSIA = '#FF8CCB', VENTOSA = '#FFD9EE';
const AMARILLO = '#FFC93C', CORAL = '#FF6474', MENTA = '#3DD9A4', CIELO = '#38B9F5', NARANJA = '#FF9640', CHICLE = '#FF7AC8', TINTA = '#4A58F2', TINTA_B = '#232B8F';

const CABEZA = 'M120 44C168 43 195 70 195 106C195 128 184 140 175 150C163 162 144 168 120 168C96 168 77 162 65 150C56 140 45 128 45 106C45 70 72 43 120 44Z';
const TORSO = 'M80 146C78 168 74 184 84 197Q92 207 102 200Q111 208 120 202Q129 208 138 200Q148 207 156 197C166 184 162 168 160 146Z';
const RIZO = 'M103 53C99 38 108 21 128 19C142 18 150 28 146 37C143 44 133 44 132 37C126 39 129 47 139 53C130 60 112 60 103 53Z';

/** Un brazo de pulpo: curva suave por los puntos, de grosor w0 a w1. Devuelve su contorno, la línea de luz y la de ventosas. */
function brazo(pts, w0, w1, lado = 1) {
  const p = [pts[0], ...pts, pts.at(-1)], eje = [];
  for (let i = 1; i < p.length - 2; i++) for (let k = 0; k < 3; k++) {
    const t = k / 3, [a, b, c, e] = [p[i - 1], p[i], p[i + 1], p[i + 2]];
    eje.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - e[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + e[j]) * t ** 3)));
  }
  eje.push(pts.at(-1));
  const n = eje.length - 1, off = (k, s) => { const [x0, y0] = eje[Math.max(0, k - 1)], [x1, y1] = eje[Math.min(n, k + 1)], l = Math.hypot(x1 - x0, y1 - y0) || 1, w = (w0 + (w1 - w0) * k / n) / 2 * s; return [eje[k][0] - (y1 - y0) / l * w, eje[k][1] + (x1 - x0) / l * w]; };
  const suave = (q) => { let d = `M${f(q[0][0])} ${f(q[0][1])}`; for (let i = 1; i < q.length - 1; i++) d += `Q${f(q[i][0])} ${f(q[i][1])} ${f((q[i][0] + q[i + 1][0]) / 2)} ${f((q[i][1] + q[i + 1][1]) / 2)}`; return `${d}L${f(q.at(-1)[0])} ${f(q.at(-1)[1])}`; };
  const k = eje.map((_, i) => i), ida = k.map((i) => off(i, lado)), vuelta = k.map((i) => off(i, -lado)).reverse(), r = f(w1 / 2);
  return { d: `${suave(ida)}A${r} ${r} 0 0 ${lado > 0 ? 0 : 1} ${f(vuelta[0][0])} ${f(vuelta[0][1])}${suave(vuelta).replace(/^M[^Q]+/, '')}Z`, luz: suave(k.slice(2, -2).map((i) => off(i, lado * 0.5))), vent: suave(k.slice(3, -1).map((i) => off(i, -lado * 0.5))) };
}
const espejo = (lado) => (lado > 0 ? { transform: 'translate(240 0) scale(-1 1)' } : null);

/** Lápiz gordo con la punta hacia arriba; (0, 0) = por donde se agarra. */
const lapiz = (c, [luz, oscuro], alto = 38) => [
  P(`M-7.500 ${20 - 2}V24Q-7.500 31 0 31T7.500 24V18Z`, '#FF9EC2', stroke(oscuro, 2.8)),
  P(`M-7.500 ${-alto + 14}V19H7.500V${-alto + 14}Z`, c, stroke(oscuro, 2.8)), P(`M-3 ${-alto + 16}V17`, null, stroke(luz, 3)),
  P(`M-7.500 ${-alto + 14}L0 ${-alto - 4}L7.500 ${-alto + 14}Q3.700 ${-alto + 18} 0 ${-alto + 14}T-7.500 ${-alto + 14}Z`, '#FFE7C4', stroke(oscuro, 2.8)),
  P(`M-3.200 ${-alto + 3.5}L0 ${-alto - 4}L3.200 ${-alto + 3.5}Z`, c, stroke(oscuro, 2.8)),
];
const TONOS = { [AMARILLO]: ['#FFEFA6', '#9A6206'], [CORAL]: ['#FFB9BC', '#A01F3C'], [MENTA]: ['#B4F8DC', '#12745A'], [CIELO]: ['#B5E8FF', '#125C93'], [NARANJA]: ['#FFD0A0', '#A34A0C'], [CHICLE]: ['#FFC6E8', '#A1286F'] };
const lap = (c, alto) => lapiz(c, TONOS[c], alto);
/** Garabato de lápiz de color, con (0, 0) en el centro. */
const garabato = (dd, c, w = 5) => [P(dd, null, stroke(TONOS[c][1], w + 3.6)), P(dd, null, stroke(c, w))];
const CORAZON = 'M0 11C-15 1-13-11-6-11Q-1-11 0-5Q1-11 6-11C13-11 15 1 0 11Z', ESPIRAL = 'M1 1Q4-3 0-5T-7 1T1 9T12-1T0-13', ZIGZAG = 'M-12 5L-6-6L0 5L6-6L12 5';

export default {
  gorro: {
    x: 120, y: 80, escala: [1.38, 1.14],
    mapas: {
      barrio: { giro: 4, dy: -2, escala: [1.08, 1.1] }, campamento: { dy: -7, escala: [0.92, 1.08] }, jardin: { dy: -7, escala: [0.9, 1.08] }, atracciones: { escala: [0.76, 0.92], dy: -4 }, pirata: { escala: [0.95, 1.06] }, teatro: { dy: -7, escala: [0.94, 0.86] }, hotel: { dy: -4, escala: [1.08, 1] }, detectives: { escala: [0.96, 1.08] }, abuela: { dy: 2, escala: [1.14, 1.04] },
      castillo: { escala: [0.9, 0.9] }, pasteleria: { escala: [0.86, 0.86] }, oeste: { dy: -4, escala: [0.88, 0.96] }, tren: { dy: -5, giro: 5, escala: [0.96, 1] }, aeropuerto: { dy: -4, escala: [0.92, 0.96] }, magia: { dy: -3, escala: [0.86, 0.9] }, granja: { escala: [0.96, 1] },
    },
    piezas: { gafas: { x: 120, y: 112, escala: [1.2, 0.98] }, panuelo: { x: 120, y: 160, escala: [1.06, 1] }, correa: null },
  },

  build(d) {
    const gCabeza = d.rad([[0, '#EBD9FF'], [0.42, LILA], [1, LILA_D]], 0.34, 0.2, 0.88), gTorso = d.lin([[0, LILA_D], [0.5, '#9565EA'], [1, '#C07BE6']]);
    const de = (x1, y1, x2, y2) => d.lin([[0, '#8450DC'], [0.45, LILA], [1, FUCSIA]], x1, y1, x2, y2, true), gOjo = tinta(d);
    const gAlto = de(88, 160, 14, 146), gBajo = de(92, 184, 32, 200), gPie = de(110, 186, 78, 236), cCabeza = d.clip(P(CABEZA));
    const pinta = ({ d: dd, luz, vent }, color, conLuz = true) => [P(dd, color, stroke(BORDE, 3.4)), P(vent, null, stroke(VENTOSA, 4.6, { 'stroke-dasharray': '0 8.500' })), conLuz && P(luz, null, stroke('#F1E4FF', 3, { opacity: 0.75 }))];

    // Cada brazo se dibuja una vez y se usa en los dos lados (y dos veces al pensar).
    const forma = (b, color) => { const id = d.sym(g(null, pinta(b, color))); return () => el('use', { href: `#${id}` }); };
    const ALTO = brazo([[90, 158], [68, 170], [46, 169], [28, 159], [14, 148], [16, 137]], 23, 9);
    const BAJO = brazo([[94, 184], [76, 196], [58, 199], [42, 196], [31, 188], [33, 180]], 21, 8.5);
    const FUERA = brazo([[102, 188], [92, 210], [78, 224], [62, 226], [56, 217]], 21, 9), DENTRO = brazo([[110, 190], [107, 214], [98, 230], [83, 235], [76, 227]], 22, 9);
    const ABANICO = brazo([[104, 128], [74, 88], [52, 62], [38, 46], [27, 42], [23, 50]], 24, 9);
    // brazo alto con su lápiz (sin lápiz al saludar y al dormir) y brazo bajo, que escribe en el suelo
    // Al pensar, dos brazos salen de detrás y vuelven por delante: el mismo dibujo dos veces, y el de delante recortado a la punta.
    const SIEN = brazo([[88, 158], [58, 172], [30, 162], [16, 138], [22, 114], [36, 104]], 23, 9), CUADERNO = brazo([[96, 178], [70, 178], [48, 188], [42, 205], [56, 214], [72, 207]], 21, 9);
    const dAlto = forma(ALTO, gAlto), dBajo = forma(BAJO, gBajo), dFuera = forma(FUERA, gPie), dDentro = forma(DENTRO, gPie), dAbanico = forma(ABANICO, gAlto), dSien = forma(SIEN, gAlto), dCuaderno = forma(CUADERNO, gBajo);
    const cSien = d.clip(R(-20, 40, 100, 94)), cCuaderno = d.clip(R(0, 196, 110, 50));
    const alto = (lado, c) => junta(lado < 0 ? 'lm-armL' : 'lm-armR', [g(espejo(lado), [
      salvo(lado > 0 ? 'wave sleep' : 'sleep', [g({ transform: 'translate(25 154) rotate(-14)' }, [junta('ti-lapiz', lap(c))])]), dAlto()])]);
    const bajo = (lado, c) => junta(lado < 0 ? 'ti-bajoL' : 'ti-bajoR', [g(espejo(lado), [
      salvo(lado > 0 ? 'wave' : '', [g({ transform: 'translate(42 197) rotate(192)' }, [junta('ti-lapiz', lap(c, 36))])]), dBajo()])]);
    const pie = (lado, dibujo) => g(espejo(lado), dibujo());
    const abanico = (lado, c) => junta(lado < 0 ? 'ti-abaL' : 'ti-abaR', [g(espejo(lado), [g({ transform: 'translate(36 47) rotate(-24)' }, lap(c)), dAbanico()])]);
    const cuadros = [[-27, -14], [-18, -14], [-9, -14], [0, -14], [-18, -5], [-9, -5], [0, -5], [-9, 4]].map(([x, y]) => `M${x} ${y}h9v9h-9Z`).join('');

    return [
      sombra(52),
      // lo que va escribiendo en el suelo: un garabato por cada brazo de abajo
      estela([g({ transform: 'translate(36 240)' }, garabato('M-14 2Q-10-5-6 1T2 1T10 0', MENTA, 3.4)), spark(84, 246, 3.6, AMARILLO), g({ transform: 'translate(206 240)' }, garabato('M-12 1Q-8-5-4 1T4 1T13 1', CIELO, 3.4)), C(150, 246, 2.4, CHICLE), C(112, 247, 2, '#FFFFFF')]),
      g({ class: 'lm-pose' }, [g({ class: 'lm-move' }, [
        aura(d, '#C79BFF'),
        en('surprised', [P('M18 234A8 8 0 1 1 19 219Q41 208 11 205A9 9 0 1 1 15 189Q45 191 24 175A7 7 0 1 1 31 164Q120 150 209 164A7 7 0 1 1 216 175Q195 190 225 187A9 9 0 1 1 229 203Q199 208 221 219A8 8 0 1 1 222 234Q200 236 160 238Q120 243 80 238Q40 236 18 234Z', TINTA, stroke(TINTA_B, 3.4)), C(-8, 178, 5, TINTA, stroke(TINTA_B, 3)), C(250, 176, 6, TINTA, stroke(TINTA_B, 3)), C(238, 152, 3.4, TINTA, stroke(TINTA_B, 2.6)), C(6, 156, 3, TINTA, stroke(TINTA_B, 2.6)), P('M6 193Q8 189 12 190M224 190Q227 187 231 188', null, stroke('#AEB9FF', 3.4))], { class: 'ti-borron' }),
        en('celebrate', [abanico(-1, NARANJA), abanico(1, CHICLE)]),
        g({ class: 'lm-feet' }, [salvo('celebrate', [pie(-1, dFuera), pie(1, dFuera)])]),
        salvo('sleep', bajo(-1, MENTA)), salvo('think sleep', bajo(1, CIELO)), en('think', [junta('ti-escribe', [g(espejo(1), dCuaderno())]), junta('ti-sien', [g(espejo(1), dSien())])]),
        alto(-1, AMARILLO), salvo('think', alto(1, CORAL)),
        g({ class: 'lm-feet' }, [pie(-1, dDentro), pie(1, dDentro)]),
        P(TORSO, gTorso, stroke(BORDE, 3.4)), P('M84 158Q120 186 156 158L158 172Q120 194 82 172Z', BORDE, { opacity: 0.3 }), P('M97 186V190M112 189V193M128 189V193M143 186V190', null, stroke(VENTOSA, 5.4, { opacity: 0.9 })),
        sitioCuello(),
        // piensa: el cuaderno en el regazo y dos lápices escribiendo en él
        en('think', [
          g({ transform: 'translate(116 207) rotate(-4)' }, [R(-37, -20, 74, 44, 5, '#5B66D6', stroke(NOCHE, 3.2)), R(-33, -22, 66, 41, 3, '#FFFFFF', stroke('#7D86C9', 2)), P(cuadros, '#FFFFFF', stroke('#7D86C9', 1.6)), P('M14 6Q17 0 20 5T27 4', null, stroke(CIELO, 3.4))]),
          junta('ti-escribe', [g({ transform: 'translate(171 201) rotate(236)' }, lap(CIELO, 28)), g({ ...espejo(1), 'clip-path': cCuaderno }, dCuaderno())]),
        ]),
        en('sleep', [g({ transform: 'translate(138 187) rotate(63)' }, lap(AMARILLO, 52)), pinta(brazo([[84, 166], [84, 188], [98, 201], [118, 199], [130, 187]], 21, 9), gBajo), g(espejo(1), pinta(brazo([[84, 166], [82, 192], [96, 207], [114, 206], [122, 195]], 21, 9), gBajo))]),
        junta('gu-cabeza', [
          junta('ti-rizo', [P(RIZO, gCabeza, stroke(BORDE, 3.4)), P('M110 44Q110 31 122 27', null, stroke('#FFFFFF', 3.4, { opacity: 0.7 }))]),
          P(CABEZA, gCabeza, stroke(BORDE, 3.4)),
          g({ 'clip-path': cCabeza }, [
            P('M52 104C52 74 74 53 112 51', null, stroke('#FFFFFF', 6.4, { opacity: 0.55 })), P('M191 104C190 140 160 163 120 164', null, stroke(BORDE, 10, { opacity: 0.2 })),
            g({ class: 'ti-pecas', fill: FUCSIA, opacity: 0.75 }, [E(158, 66, 9, 6.5, undefined, { transform: 'rotate(28 158 66)' }), E(175, 82, 5, 6), E(140, 58, 4.4, 3.4)]),
          ]),
          g({ class: 'lm-look' }, [
            g({ class: 'lm-cheeks', fill: ROSA, opacity: 0.8 }, [E(71, 138, 11, 7), E(169, 138, 11, 7)]),
            g({ class: 'lm-eyes' }, [g({ class: 'lm-eyes-open' }, [g({ class: 'lm-blink' }, [ojo(gOjo, 93, 116, 15.5, 19), ojo(gOjo, 147, 116, 15.5, 19)])])]),
            alt('lm-eyes-happy', [P('M79 121Q93 99 107 121M133 121Q147 99 161 121', null, stroke(NOCHE, 6.8))]),
            alt('lm-eyes-sleep', [P('M80 115Q93 127 106 115M134 115Q147 127 160 115', null, stroke(NOCHE, 6))]),
            g({ class: 'lm-m-smile' }, [P('M106 141Q120 155 134 141', null, stroke(NOCHE, 5))]),
            alt('lm-m-open', [P('M103 137Q120 142 137 137Q136 160 120 160T103 137Z', '#7A2540', stroke(NOCHE, 3.6)), P('M110 153Q120 145 130 153Q126 158.500 120 158.500T110 153Z', '#FF7A9A')]),
            alt('lm-m-o', [E(120, 149, 8, 10, '#7A2540', stroke(NOCHE, 3.6))]),
            alt('lm-m-think', [P('M112 147Q124 151 134 141', null, stroke(NOCHE, 5))]),
            alt('lm-m-soft', [P('M109 143Q121 153 133 141', null, stroke(NOCHE, 5))]),
          ]),
          alt('lm-brow-soft', [P('M77 92Q88 83 101 85M163 92Q152 83 139 85', null, stroke(BORDE, 5))]),
          alt('lm-brow-think', [P('M135 81Q147 71 161 79', null, stroke(BORDE, 5)), P('M79 90Q91 86 103 90', null, stroke(BORDE, 5))]),
          alt('lm-brow-wow', [P('M78 84Q90 74 103 81M162 84Q150 74 137 81', null, stroke(BORDE, 5))]),
          sitioGorro(),
        ]),
        // el lápiz en la sien, por delante de la cabeza
        en('think', [junta('ti-sien', [g({ transform: 'translate(212 109) rotate(74)' }, lap(CORAL, 34)), g({ ...espejo(1), 'clip-path': cSien }, dSien())])]),
      ])]),
      efectos({
        salta: [[garabato(CORAZON, CORAL), 26, 62], [garabato(starD(0, 0, 14, 6.5), AMARILLO, 4.4), 214, 46], [garabato(ESPIRAL, MENTA), 60, 24], [garabato(ZIGZAG, CIELO), 180, 8], [spark(0, 0, 7), 18, 22]],
        confeti: (i, c) => (i % 4 === 0 ? garabato('M-7 2Q-4-5 0 0T7-2', [AMARILLO, MENTA, CIELO, CORAL][i / 4 % 4], 3.2) : null),
        mueve: { piensa: [14, -26], duerme: [16, -4], guau: [-42, -36], rayas: [18, -6], suave: [-4, -56] },
      }),
    ];
  },
};
