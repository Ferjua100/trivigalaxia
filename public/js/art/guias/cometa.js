// TriviGalaxia · Arte — Cometa, el gato astronauta: dormilón y gracioso. Los párpados siempre a media asta y una cola que dice más que la cara:
// se hace interrogación al pensar, se eriza al asustarse y le sirve de almohada. Lleva el traje sin casco: solo el aro del cuello.
import { g, P, C, E, R, f, stroke, starD, spark, alt, en, salvo, junta, sitioGorro, sitioCuello, sombra, aura, tinta, ojo, tubo, estela, efectos, NOCHE, ORO, ORO_BORDE, ROSA } from './base.js';

const PELO = '#9DB3E3', PELO_L = '#DCE7FC', PELO_D = '#6F86C6', BORDE = '#3B477F', RAYA = '#6478B8', CREMA = '#FFF8EC', CREMA_D = '#E3DDF0', PATA = '#FF9DAE';
const TRAJE = '#F4F6FF', TRAJE_D = '#BCC7E6', TRAJE_B = '#56639B', NARANJA = '#FF9A3D', NARANJA_L = '#FFC56B', NARANJA_D = '#E8742A', NARANJA_B = '#A8480F';

const CUERPO = 'M120 142C150 142 168 162 171 190C173 211 152 221 120 221C88 221 67 211 69 190C72 162 90 142 120 142Z';
const CABEZA = 'M120 54C152 52 179 70 184 100C186 109 190 113 196 116C193 121 189 123 185 124C187 129 189 132 192 134C186 139 180 139 175 139C163 153 143 160 120 160C97 160 77 153 65 139C60 139 54 139 48 134C51 132 53 129 55 124C51 123 47 121 44 116C50 113 54 109 56 100C61 70 88 52 120 54Z';
const OREJA = 'M59 98C50 74 48 46 57 25C60 18 67 18 72 22C88 32 101 46 110 62Z';
const COLA = 'M156 208C196 222 222 204 218 172C215 148 204 136 210 116C213 106 222 102 230 106';
const COLA_DUDA = 'M156 208C186 224 214 214 214 190C214 164 240 156 238 126C236 100 200 100 200 128';

const estrellita = (x, y, r = 8, color = ORO, borde = ORO_BORDE) => P(starD(x, y, r, r * 0.52), color, stroke(borde, Math.max(1.6, r * 0.22)));

export default {
  gorro: {
    x: 120, y: 82, escala: [1.16, 1.06],
    mapas: {
      barrio: { dy: -5, giro: 7 }, campamento: { dy: -9, escala: [0.9, 1] }, jardin: { dy: -8, escala: [0.88, 1] }, pirata: { dy: -3, escala: [0.94, 1] }, teatro: { dy: -4, escala: [0.92, 0.9] },
      detectives: { dy: -4 }, abuela: { dy: 3, escala: [1.12, 1] }, atracciones: { dy: -5, escala: [0.88, 0.92] }, puerto: { dy: -2 }, robots: { dy: -3 },
      castillo: { dy: -3, escala: [0.96, 0.92] }, pasteleria: { dy: -3, escala: [0.94, 0.9] }, nieve: { dy: -2 }, oeste: { dy: -6, escala: [0.92, 1] }, tren: { dy: -8, giro: 6 }, aeropuerto: { dy: -8, escala: [0.96, 0.96] }, magia: { dy: -5, escala: [0.92, 0.92] }, granja: { dy: -4 },
    },
    piezas: { gafas: { x: 120, y: 109, escala: [1.27, 1.04] }, panuelo: { x: 120, y: 163, escala: [1.36, 0.92] }, correa: null },
  },

  build(d) {
    const gCabeza = d.rad([[0, '#EDF3FF'], [0.42, PELO], [1, PELO_D]], 0.36, 0.2, 0.9), gPelo = d.rad([[0, PELO_L], [0.5, PELO], [1, PELO_D]], 0.34, 0.24, 0.86);
    const gTraje = d.rad([[0, '#FFFFFF'], [0.5, TRAJE], [1, TRAJE_D]], 0.34, 0.24, 0.86), gNaranja = d.lin([[0, NARANJA_L], [0.5, NARANJA], [1, NARANJA_D]]);
    const gCrema = d.rad([[0, '#FFFFFF'], [0.6, CREMA], [1, CREMA_D]], 0.42, 0.26, 0.8), gOjo = tinta(d);
    const cCabeza = d.clip(P(CABEZA)), cCuerpo = d.clip(P(CUERPO)), cOjo = d.clip(E(92, 109, 15, 18));
    const espejo = (lado) => (lado > 0 ? { transform: 'translate(240 0) scale(-1 1)' } : null);

    const oreja = (lado) => junta(lado < 0 ? 'co-orejaL' : 'co-orejaR', [g(espejo(lado), [P(OREJA, gPelo, stroke(BORDE, 3.4)), P('M67 84C60 66 59 48 64 36C78 44 89 54 96 66Z', '#FFB9A8'), P('M68 82Q72 70 82 66', null, stroke('#FFFFFF', 5, { opacity: 0.85 }))])]);
    const brazo = (lado, almohadillas) => g(espejo(lado), [
      ...tubo('M77 172L60 191', { borde: TRAJE_B, color: TRAJE, w: 17 }),
      P('M66 199L52 186.500', null, stroke(NARANJA_B, 11)), P('M66 199L52 186.500', null, stroke(NARANJA, 5.4)),
      C(53, 199.5, 12.4, gPelo, stroke(BORDE, 3.2)),
      almohadillas ? [E(54.500, 197.500, 5, 4, PATA, { transform: 'rotate(-45 54.500 197.500)' }), [[45, 197.5], [48, 205.5], [56, 208.5]].map(([x, y]) => C(x, y, 2.5, PATA))] : P('M47.500 209V204M54 211L53 205.500', null, stroke(BORDE, 2.4, { opacity: 0.7 })),
    ]);
    const pierna = (lado) => junta(lado < 0 ? 'co-piernaL' : 'co-piernaR', [g(espejo(lado), [P('M98 206V214', null, stroke(TRAJE_B, 27)), P('M98 206V214', null, stroke(TRAJE, 20.5)), P('M79 224C78 213 88 210 98 210C109 210 116 214 115 224C114 229 80 229 79 224Z', gNaranja, stroke(NARANJA_B, 3.2)), P('M86 216Q91 213 97 213.500', null, stroke('#FFF1D2', 3))])]);
    const rabo = (dd, punta) => [P(dd, null, stroke(BORDE, 23)), P(dd, null, stroke(PELO, 16.4)), P(dd, null, stroke(RAYA, 16.4, { 'stroke-linecap': 'butt', 'stroke-dasharray': '7 13', 'stroke-dashoffset': -46 })), P(punta, null, stroke(CREMA, 16.4)), P(dd, null, stroke('#FFFFFF', 3.4, { opacity: 0.5, transform: 'translate(-3 -2)' }))];
    // la cola erizada: el mismo gesto, el doble de gorda y con el pelo de punta
    const puas = (() => {
      const izq = [], der = [], N = 9, tramos = [[[156, 208], [200, 220], [226, 200], [222, 166]], [[222, 166], [219, 142], [208, 126], [222, 96]]];
      for (let i = 0; i <= N; i++) {
        const u = i / N * 2, k = Math.min(1, Math.floor(u)), t = u - k, q = 1 - t, b = tramos[k], n = (j) => q * q * q * b[0][j] + 3 * q * q * t * b[1][j] + 3 * q * t * t * b[2][j] + t * t * t * b[3][j], v = (j) => q * q * (b[1][j] - b[0][j]) + 2 * q * t * (b[2][j] - b[1][j]) + t * t * (b[3][j] - b[2][j]);
        const [x, y, a, c] = [n(0), n(1), v(0), v(1)], L = Math.hypot(a, c), w = 8 + 11 * Math.sin(Math.PI * Math.min(1, i / N * 0.8 + 0.08)), en = (s, d, av) => `${f(x - c / L * s * d + a / L * av)} ${f(y + a / L * s * d + c / L * av)}`;
        izq.push(i ? `L${en(-1, w, -3)}` : en(-1, w, 0)); if (i < N) izq.push(`L${en(-1, w + 9, 11)}`);
        der.unshift(i < N ? `L${en(1, w + 9, 11)}L${en(1, w, -3)}` : `L${en(-1, 6, 20)}L${en(-1, 2, 12)}L${en(1, 1, 25)}L${en(1, 4, 11)}L${en(1, 9, 17)}L${en(1, w, -3)}`);
      }
      return `M${izq.join('')}${der.join('')}Z`;
    })();

    return [
      sombra(48),
      estela([estrellita(82, 238, 4.6), C(101, 243, 2.6, '#FFFFFF'), C(120, 246, 2.2, NARANJA_L), estrellita(161, 239, 4.2, '#FFFFFF', TRAJE_B), C(141, 243, 2.2, '#BFD3FF')]),
      g({ class: 'lm-pose' }, [g({ class: 'lm-move' }, [
        aura(d, '#BFD3FF'),
        salvo('think surprised sleep', [junta('co-cola', rabo(COLA, 'M212 111C216 103 223 102 230 106'))]),
        en('think', [junta('co-cola', rabo(COLA_DUDA, 'M203 114C200 118 199.500 122 200 128'))]),
        en('surprised', [g({ class: 'co-puas' }, [P(puas, gPelo, stroke(BORDE, 3.4)), P('M188 202L198 220M206 186L228 196M208 164L234 164M207 142L228 134', null, stroke(RAYA, 6))])]),
        salvo('sleep', [
          pierna(-1), pierna(1),
          P(CUERPO, gTraje, stroke(TRAJE_B, 3.4)),
          g({ 'clip-path': cCuerpo }, [P('M88 140Q74 180 84 222M152 140Q166 180 156 222', null, stroke(NARANJA, 6)), P(CUERPO, null, { stroke: '#2B3468', 'stroke-width': 12, opacity: 0.16, transform: 'translate(-5 -6)' }), E(120, 168, 54, 11, '#2B3468', { opacity: 0.22 })]),
          // el panel del pecho: una estrella, dos botones y la luz de «encendido»
          R(99, 184, 42, 25, 8, '#DCE4FA', stroke(TRAJE_B, 2.8)), estrellita(111, 197, 7.5), C(127, 192.5, 3.4, '#FF6B7E', stroke(TRAJE_B, 1.6)), C(134.5, 201, 3.4, '#5FE0B5', stroke(TRAJE_B, 1.6)), P('M123 202H128', null, stroke(TRAJE_B, 2.6)),
          E(120, 160, 50, 13.5, gNaranja, stroke(NARANJA_B, 3.4)), P('M76 163Q92 172 114 172.500', null, stroke('#FFF1D2', 3.4, { opacity: 0.9 })),
        ]),
        // hecho un ovillo: el traje, la pata de almohada
        en('sleep', [
          P('M52 224C44 188 78 150 138 150C192 150 224 180 218 212C214 232 196 235 160 235H78C62 235 54 232 52 224Z', gTraje, stroke(TRAJE_B, 3.4)), P('M172 155Q200 186 190 232', null, stroke(NARANJA, 7)),
          P('M134 234C130 206 146 188 166 188C190 188 204 206 202 234Z', gTraje, stroke(TRAJE_B, 3)), P('M146 204Q152 196 162 195', null, stroke('#FFFFFF', 4.4)),
          E(108, 196, 58, 14, gNaranja, stroke(NARANJA_B, 3.4)),
        ]),
        sitioCuello(),
        junta('gu-cabeza', [
          oreja(-1), oreja(1),
          P(CABEZA, gCabeza, stroke(BORDE, 3.4)),
          g({ 'clip-path': cCabeza }, [
            P('M66 100C68 78 88 64 112 61', null, stroke('#FFFFFF', 6, { opacity: 0.55 })), P('M182 104C186 134 162 156 124 158', null, stroke('#2B3468', 9, { opacity: 0.15 })),
            // el lucero de la frente: un cometa
            g({ class: 'co-lucero' }, [P('M112 70Q115 63 122 60.500M118 73Q125 66 135 64M122 80Q129 75 138 74.500', null, stroke(CREMA, 4.8)), P(starD(112, 80, 10.5, 5.6, 5, -100), CREMA, stroke(CREMA, 3))]),
            P('M52 104L68 108M50 120L66 119M188 104L172 108M190 120L174 119', null, stroke(RAYA, 5.4)),
          ]),
          g({ class: 'lm-look' }, [
            P('M120 121C127 116 151 116 152 134C152 148 136 153 120 153C104 153 88 148 88 134C89 116 113 116 120 121Z', gCrema),
            g({ class: 'lm-cheeks', fill: ROSA, opacity: 0.62 }, [E(76, 133, 10, 6.5), E(164, 133, 10, 6.5)]),
            [[BORDE, 5.6], ['#FFFFFF', 2.8]].map(([c, w]) => P('M62 141L39 145M65 148L45 158M178 141L201 145M175 148L195 158', null, stroke(c, w))),
            g({ class: 'lm-eyes' }, [g({ class: 'lm-eyes-open' }, [g({ class: 'lm-blink' }, [
              ojo(gOjo, 92, 109, 14.5, 17.5), ojo(gOjo, 148, 109, 14.5, 17.5),
              // párpados de recién levantado
              salvo('surprised', [[-1, 1].map((l) => g(espejo(l), [
                g({ 'clip-path': cOjo }, [g({ class: 'co-parpados' }, [P('M70 84H114V100Q92 95 70 100Z', '#A9BDEA'), P('M114 100Q92 95 70 100', null, stroke(BORDE, 3.4))])]),
                P('M77.500 104C78.500 85 105.500 85 106.500 104', null, stroke('#8398D4', 2.4)), P('M78 99.500L74.500 97', null, stroke(BORDE, 3.4)),
              ]))]),
            ])])]),
            alt('lm-eyes-happy', [P('M79 113Q92 94 105 113M135 113Q148 94 161 113', null, stroke(NOCHE, 6.2))]),
            alt('lm-eyes-sleep', [P('M79 109Q92 120 105 109M135 109Q148 120 161 109', null, stroke(NOCHE, 5.6))]),
            P('M113 122.500C113 119 127 119 127 122.500C127 126 122.500 129.500 120 129.500C117.500 129.500 113 126 113 122.500Z', '#FF8A8F', stroke(BORDE, 2.4)),
            // boca de gato
            en('idle point think sad-soft', [P('M120 130V135Q113 146 102 136M120 135Q127 146 138 136', null, stroke(NOCHE, 3.8))], { class: 'co-boca' }),
            en('sleep', [P('M112 136Q120 142 128 136', null, stroke(NOCHE, 3.8))]),
            en('happy cheer celebrate wave', [P('M104 134Q112 138 120 133Q128 138 136 134Q135 154 120 154T104 134Z', '#7A2540', stroke(NOCHE, 3.2)), P('M111 147.500Q120 140 129 147.500Q126 153 120 153T111 147.500Z', '#FF7A9A')]),
            en('surprised', [E(120, 141, 7, 8.500, '#7A2540', stroke(NOCHE, 3.2))]),
            // el bostezo de vez en cuando (solo animado: en quieto no se ve)
            en('idle', [g({ class: 'co-bostezo', opacity: 0 }, [P('M80 112Q91 101 105 109M160 112Q149 101 135 109', null, stroke(NOCHE, 5.6)), E(120, 142, 12, 13, '#7A2540', stroke(NOCHE, 3.2)), E(120, 149, 7.5, 5, '#FF7A9A')])]),
            alt('lm-brow-soft', [P('M80 84Q90 77 102 80M160 84Q150 77 138 80', null, stroke(BORDE, 4.4))]),
            alt('lm-brow-think', [P('M136 80Q148 71 161 79', null, stroke(BORDE, 4.4)), P('M80 86Q92 83 104 87', null, stroke(BORDE, 4.4))]),
            alt('lm-brow-wow', [P('M79 80Q91 70 103 77M161 80Q149 70 137 77', null, stroke(BORDE, 4.4))]),
          ]),
          sitioGorro(),
        ]),
        salvo('cheer celebrate sad-soft sleep', [junta('lm-armL', brazo(-1))]), salvo('cheer celebrate wave sad-soft sleep point', [junta('lm-armR', brazo(1))]),
        en('cheer celebrate sad-soft', [junta('lm-armL', brazo(-1, true))]), en('cheer celebrate wave sad-soft', [junta('lm-armR', brazo(1, true))]),   // enseñando las almohadillas
        en('point', [g({ class: 'co-senala' }, [...tubo('M164 174Q182 175 196 165', { borde: TRAJE_B, color: TRAJE, w: 17 }), P('M199 171L192 156', null, stroke(NARANJA_B, 11)), P('M199 171L192 156', null, stroke(NARANJA, 5.4)), P('M210 156L236 144', null, stroke(BORDE, 16)), C(208, 159, 13, gPelo, stroke(BORDE, 3.2)), P('M210 156L235.500 144.500', null, stroke('#B4C6EF', 9.6)), P('M203 164Q208 170 215 166', null, stroke(BORDE, 2.4, { opacity: 0.7 }))])]),
        en('sleep', [
          P('M212 204C228 226 204 244 160 243C122 242 96 240 76 230', null, stroke(BORDE, 23)), P('M212 204C228 226 204 244 160 243C122 242 96 240 76 230', null, stroke(PELO, 16.4)), P('M212 204C228 226 204 244 160 243C122 242 96 240 76 230', null, stroke(RAYA, 16.4, { 'stroke-linecap': 'butt', 'stroke-dasharray': '7 13', 'stroke-dashoffset': -30 })), P('M90 235Q82 233 76 230', null, stroke(CREMA, 16.4)),
        ]),
      ])]),
      efectos({
        salta: [[estrellita(0, 0, 13), 16, 78], [spark(0, 0, 11), 228, 66], [estrellita(0, 0, 9, NARANJA_L, NARANJA_B), 34, 36], [estrellita(0, 0, 10, '#FFFFFF', TRAJE_B), 234, 132], [spark(0, 0, 6), 12, 140]],
        confeti: (i, c) => (i % 2 ? null : estrellita(0, 0, 7, c, i % 4 ? TRAJE_B : ORO_BORDE)),
        mueve: { piensa: [24, -10], duerme: [10, 8], guau: [-44, 4], rayas: [16, 0], suave: [-176, -40] },
      }),
    ];
  },
};
