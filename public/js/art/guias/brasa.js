// TriviGalaxia · Arte — Brasa, la dragona pequeña: impulsiva y risueña. Echa chispas cuando se alegra, humo cuando algo falla por poco
// y se tapa la boca si estornuda. La cola termina en corazón y las alas, demasiado pequeñas, le sirven de manta.
import { g, P, C, E, f, stroke, starD, spark, alt, en, salvo, junta, sitioGorro, sitioCuello, sombra, aura, tinta, ojo, tubo, estela, efectos, NOCHE, ORO } from './base.js';

const CORAL = '#FF7263', CORAL_L = '#FFB199', CORAL_D = '#D8404F', BORDE = '#8A1F3A', CREMA = '#FFF1D8', CREMA_D = '#FFCF9C';
const MANDARINA = '#FFA53A', MANDARINA_L = '#FFD27A', MANDARINA_D = '#F0762A', MANDARINA_B = '#A8430F', CUERNO_B = '#A3683A', HUMO = '#E6E4F4', HUMO_B = '#8D88B8';

const CUERPO = 'M120 136C152 136 172 162 175 188C177 211 153 222 120 222C87 222 63 211 65 188C68 162 88 136 120 136Z';
const CABEZA = 'M120 48C150 48 175 62 182 92C185 104 191 113 191 126C191 151 160 163 120 163C80 163 49 151 49 126C49 113 55 104 58 92C65 62 90 48 120 48Z';
const MORRO = 'M120 120C138 112 170 117 174 134C177 151 150 160 120 160C90 160 63 151 66 134C70 117 102 112 120 120Z';
const CUERNO = 'M79 70C67 55 63 38 70 23C74 15 84 17 84 26C84 37 91 47 103 54Z';
const OREJA = 'M64 84C55 75 45 72 34 75C28 77 28 82 31 86C38 97 48 104 62 106Z';
const ALA = 'M88 168C70 150 44 128 14 106C7 102 1 108 4 116C10 130 12 142 8 154C6 163 13 169 21 165C32 160 41 164 46 173C50 181 58 181 62 175C68 170 78 172 88 184Z';
const COLA = 'M140 190C156 214 176 224 194 220C206 217 213 212 216 206L227 210C224 222 212 231 197 234C172 239 146 230 134 214Z';
const CORAZON = 'M0 15C-9 7 -17 1 -17-8C-17-16 -11-20 -6-19C-3-18.500-1-16 0-13C1-16 3-18.500 6-19C11-20 17-16 17-8C17 1 9 7 0 15Z';
const TUPE = 'M99 58C90 46 94 33 106 29C105 35 108 39 112 40C111 26 120 15 134 13C129 21 131 28 137 32C147 38 149 49 141 58Z';

/** Chispa con borde, para que también se vea sobre claro. */
const chispa = (x, y, r = 8, color = ORO) => P(starD(x, y, r, r * 0.4, 4), color, stroke(MANDARINA_B, Math.max(1.6, r * 0.24)));
const humo = (x, y, r) => g({ transform: `translate(${x} ${y}) scale(${f(r / 10)})` }, [P('M-13 7C-20 6-20-4-12-4C-12-13 0-15 4-8C11-12 19-5 14 1C18 7 11 11 6 8C1 13-8 13-13 7Z', HUMO, stroke(HUMO_B, 3)), P('M-7-4Q-4-8 1-6', null, stroke('#FFFFFF', 2.6))]);

export default {
  gorro: {
    x: 120, y: 82, escala: [1.16, 1.08],
    mapas: {
      barrio: { dy: -12, giro: 7 }, campamento: { dy: -16, escala: [0.9, 1] }, jardin: { dy: -13, escala: [0.88, 1] }, pirata: { dy: -8, escala: [0.94, 1] }, teatro: { dy: -13, escala: [0.94, 0.92] },
      detectives: { dy: -12 }, abuela: { dy: 2, escala: [1.12, 1] }, atracciones: { dy: -6, escala: [0.9, 0.94] }, robots: { dy: -5 },
      castillo: { dy: -7, escala: [0.96, 0.9] }, pasteleria: { dy: -8, escala: [0.94, 0.88] }, nieve: { dy: -7 }, oeste: { dy: -10, escala: [0.92, 0.98] }, tren: { dy: -13, giro: 6 }, aeropuerto: { dy: -12, escala: [0.96, 0.94] }, magia: { dy: -9, escala: [0.92, 0.88] }, granja: { dy: -8 },
    },
    piezas: { gafas: { x: 120, y: 102, escala: [1.27, 1.06] }, panuelo: { x: 120, y: 167, escala: [1.3, 1.1], colores: ['#6FE0DC', '#219AAE', '#0F5468'] }, correa: null },
  },

  build(d) {
    const gCuerpo = d.rad([[0, CORAL_L], [0.45, CORAL], [1, CORAL_D]], 0.34, 0.24, 0.86);
    const gCabeza = d.rad([[0, '#FFC4AE'], [0.42, CORAL], [1, CORAL_D]], 0.36, 0.2, 0.9);
    const gCrema = d.rad([[0, '#FFFCF3'], [0.6, CREMA], [1, CREMA_D]], 0.42, 0.26, 0.8);
    const gAla = d.lin([[0, MANDARINA_L], [0.5, MANDARINA], [1, MANDARINA_D]]), gCuerno = d.lin([[0, '#FFFFFF'], [0.5, '#FFEBC4'], [1, '#EDB876']]), gOjo = tinta(d);
    const cCuerpo = d.clip(P(CUERPO)), cCabeza = d.clip(P(CABEZA));
    const espejo = (lado) => (lado > 0 ? { transform: 'translate(240 0) scale(-1 1)' } : null);

    const cuerno = (lado) => g(espejo(lado), [P(CUERNO, gCuerno, stroke(CUERNO_B, 3.4)), P('M68 41Q76 42 85 36M72 54Q82 53 92 46', null, stroke('#D9A05C', 2.6)), P('M73 32Q73 26 77 23', null, stroke('#FFFFFF', 3))]);
    const oreja = (lado) => junta(lado < 0 ? 'br-orejaL' : 'br-orejaR', [g(espejo(lado), [P(OREJA, gCuerpo, stroke(BORDE, 3.4)), P('M62 90C54 83 47 80 39 81.500C44 90 52 96 62 100Z', '#FFC79A')])]);
    const alita = (lado) => junta(lado < 0 ? 'br-alaL' : 'br-alaR', [g(espejo(lado), [
      P(ALA, gAla, stroke(BORDE, 3.4)), P('M62 146C44 138 28 140 14 157M70 154C60 152 52 158 48 169', null, stroke(MANDARINA_B, 2.4, { opacity: 0.55 })),
      P('M88 168C70 150 44 128 14 106', null, stroke(BORDE, 9.6)), P('M88 168C70 150 44 128 14 106', null, stroke(CORAL, 5)),
    ])]);
    const brazo = (lado) => g(espejo(lado), [...tubo('M76 171L57 191', { borde: BORDE, color: CORAL, luz: '#FFD9CB', w: 15.5 }), C(54, 194, 11.8, gCuerpo, stroke(BORDE, 3.2)), P('M58.500 189.500L63 184.500', null, stroke(CORAL, 9)), P('M49.500 204V199M56 205.500L55 200', null, stroke(BORDE, 2.4, { opacity: 0.7 }))]);
    // los brazos en alto, estirados por fuera de la cara: es un ¡bravo! también a 48 px
    const arriba = (lado) => g(espejo(lado), [...tubo('M76 173Q50 164 37 128', { borde: BORDE, color: CORAL, luz: '#FFD9CB', w: 15.5 }), C(35, 119, 13, gCuerpo, stroke(BORDE, 3.2)), P('M38 128L40 134', null, stroke(CORAL, 9.5)), P('M29 107V112M36 105.500V111', null, stroke(BORDE, 2.4, { opacity: 0.7 }))]);
    const pie = (x) => [E(x, 221, 18, 10.5, gCuerpo, stroke(BORDE, 3.2)), g({ fill: CREMA }, [-9.5, 0, 9.5].map((k) => E(x + k, 224.5 - Math.abs(k) * 0.14, 3.6, 4.2, undefined, stroke(CUERNO_B, 1.6))))];
    const corazon = (x, y, giro, s = 1) => g({ transform: `translate(${x} ${y}) rotate(${giro}) scale(${s})` }, [P(CORAZON, gAla, stroke(MANDARINA_B, 3.4)), P('M-11-8Q-11-13 -7-14', null, stroke('#FFFFFF', 3, { opacity: 0.85 }))]);
    // manos cuando no hacen de brazo suelto: tapando la boca y con el dedo estirado
    const mano = (lado) => g(espejo(lado), [...tubo('M68 176Q72 162 97 151', { borde: BORDE, color: CORAL, luz: '#FFD9CB' }), E(103, 146, 14.5, 12.5, gCuerpo, stroke(BORDE, 3)), P('M104 136V144M112 140L110 147', null, stroke(BORDE, 2.4, { opacity: 0.7 }))]);

    return [
      sombra(50),
      estela([chispa(80, 236, 5.5), C(100, 243, 2.6, MANDARINA_L), chispa(161, 239, 5), C(141, 244, 2.2, '#FFFFFF'), C(120, 246, 2, ORO)]),
      g({ class: 'lm-pose' }, [g({ class: 'lm-move' }, [
        aura(d, '#FF9A6B'),
        salvo('sleep', [alita(-1), alita(1)]),
        salvo('sleep', [junta('br-cola', [
          C(225, 192, 29, d.rad([[0, ORO, 0.8], [0.5, MANDARINA, 0.28], [1, MANDARINA, 0]], 0.5, 0.5, 0.5), { class: 'lm-starglow' }),
          P(COLA, gCuerpo, stroke(BORDE, 3.4)), P('M162 214Q188 230 212 215', null, stroke('#FFD9CB', 3.4, { opacity: 0.6 })), corazon(225, 192, 10, 1.2),
        ])]),
        g({ class: 'lm-feet' }, [pie(97), pie(143)]),
        P(CUERPO, gCuerpo, stroke(BORDE, 3.4)),
        g({ 'clip-path': cCuerpo }, [
          E(120, 194, 36, 40, gCrema, stroke('#F2A070', 2)), P('M88 180Q120 190 152 180M86 193Q120 204 154 193M89 206Q120 217 151 206', null, stroke('#F2B47E', 2.8)),
          P(CUERPO, null, { stroke: '#6E1030', 'stroke-width': 12, opacity: 0.18, transform: 'translate(-5 -6)' }), E(120, 158, 58, 14, '#6E1030', { opacity: 0.26 }),
        ]),
        sitioCuello(),
        // duerme envuelta en sus alas, con la cola por delante
        en('sleep', [
          g(null, [-1, 1].map((l) => g(espejo(l), [P('M72 156C48 168 42 196 52 217C58 225 66 223 70 217C77 226 88 226 92 218C100 226 112 225 117 215C124 192 104 164 72 156Z', gAla, stroke(BORDE, 3.4)), P('M74 162C60 180 60 198 70 214M76 162C80 184 86 202 92 214', null, stroke(MANDARINA_B, 2.4, { opacity: 0.5 }))]))),
          P('M178 206C190 222 176 238 150 236C134 235 122 232 112 229', null, stroke(BORDE, 19)), P('M178 206C190 222 176 238 150 236C134 235 122 232 112 229', null, stroke(CORAL, 12.4)), corazon(98, 226, -78, 1.02),
        ]),
        junta('gu-cabeza', [
          oreja(-1), oreja(1), cuerno(-1), cuerno(1),
          g({ class: 'br-tupe-pose' }, [g({ class: 'br-tupe' }, [P(TUPE, gAla, stroke(BORDE, 3.4)), P('M106 52Q102 45 104 38M122 50Q118 36 124 25', null, stroke('#FFF3C4', 3.4, { opacity: 0.85 }))])]),
          P(CABEZA, gCabeza, stroke(BORDE, 3.4)),
          g({ 'clip-path': cCabeza }, [
            P('M63 98C66 74 88 58 114 55', null, stroke('#FFFFFF', 6, { opacity: 0.5 })), P('M187 100C197 140 164 161 124 162', null, stroke('#6E1030', 9, { opacity: 0.18 })),
            g({ fill: '#D8404F', opacity: 0.75 }, [C(120, 66, 3.4), C(110, 72, 2.6), C(130, 72, 2.6)]),
          ]),
          g({ class: 'lm-look' }, [
            P(MORRO, gCrema, stroke('#E8815F', 2.2)),
            g({ class: 'lm-cheeks', fill: '#FF5E86', opacity: 0.55 }, [E(67, 133, 10.5, 7), E(173, 133, 10.5, 7)]),
            g({ fill: BORDE }, [E(109, 127, 2.8, 3.6, undefined, { transform: 'rotate(18 109 127)' }), E(131, 127, 2.8, 3.6, undefined, { transform: 'rotate(-18 131 127)' })]),
            g({ class: 'lm-eyes' }, [g({ class: 'lm-eyes-open' }, [g({ class: 'lm-blink' }, [ojo(gOjo, 92, 101, 14.5, 18), ojo(gOjo, 148, 101, 14.5, 18)])])]),
            alt('lm-eyes-happy', [P('M79 105Q92 85 105 105M135 105Q148 85 161 105', null, stroke(NOCHE, 6.4))]),
            alt('lm-eyes-sleep', [P('M80 101Q92 113 104 101M136 101Q148 113 160 101', null, stroke(NOCHE, 5.6))]),
            alt('lm-brow-soft', [P('M80 80Q90 71 103 73M160 80Q150 71 137 73', null, stroke(BORDE, 4.6))]),
            alt('lm-brow-think', [P('M136 72Q148 63 161 71', null, stroke(BORDE, 4.6)), P('M80 80Q92 75 104 80', null, stroke(BORDE, 4.6))]),
            alt('lm-brow-wow', [P('M79 73Q91 63 103 70M161 73Q149 63 137 70', null, stroke(BORDE, 4.6))]),
            g({ class: 'lm-m-smile' }, [P('M103 139Q111 149 120 142Q129 149 137 139', null, stroke(NOCHE, 4))]),
            alt('lm-m-open', [P('M102 137Q104 159 120 159T138 137Q120 144 102 137Z', '#7A2540', stroke(NOCHE, 3.2)), P('M110 151Q120 144 130 151Q127 157 120 157T110 151Z', '#FF7A9A')]),
            alt('lm-m-soft', [P('M107 141Q117 150 131 140', null, stroke(NOCHE, 4))]),
            alt('lm-m-think', [P('M110 145Q121 148 130 140', null, stroke(NOCHE, 4))]),
            en('sleep', [P('M112 142Q120 148 128 142', null, stroke(NOCHE, 3.8))]),
            en('sad-soft', [g({ class: 'br-humo' }, [humo(186, 122, 7), humo(209, 98, 12)])]),
          ]),
          en('happy cheer celebrate', [g({ class: 'br-brota' }, [chispa(56, 14, 9), chispa(184, 14, 9), chispa(40, 36, 5.5, '#FFFFFF'), chispa(200, 36, 5.5, '#FFFFFF')])]),
          sitioGorro(),
        ]),
        // los brazos, por delante de la cara: así llegan a la barbilla y suben al dar ánimos
        salvo('surprised sleep cheer celebrate', [junta('lm-armL', brazo(-1))]), salvo('surprised sleep point cheer celebrate wave', [junta('lm-armR', brazo(1))]),
        en('cheer celebrate', [g({ class: 'br-alto br-altoL' }, arriba(-1))]), en('cheer celebrate wave', [g({ class: 'br-alto br-altoR' }, arriba(1))]),
        // el estornudo: chispas a los lados y las dos manos en la boca
        en('surprised', [g({ class: 'br-estornudo' }, [chispa(60, 160, 11), chispa(180, 160, 11), chispa(34, 176, 8, '#FFFFFF'), chispa(206, 178, 8, '#FFFFFF'), chispa(38, 148, 8), chispa(202, 148, 8)]), mano(-1), mano(1)]),
        en('point', [g({ class: 'br-senala' }, [...tubo('M164 173Q182 174 199 161', { borde: BORDE, color: CORAL, luz: '#FFD9CB' }), P('M206 156L233 143', null, stroke(BORDE, 16)), C(204, 159, 13, gCuerpo, stroke(BORDE, 3)), P('M206 156L232.500 143.500', null, stroke(CORAL, 9.6)), P('M197 163Q202 170 210 166', null, stroke(BORDE, 2.4, { opacity: 0.7 }))])]),
      ])]),
      efectos({
        salta: [[chispa(0, 0, 14), 20, 78], [chispa(0, 0, 11), 224, 64], [chispa(0, 0, 8, '#FFFFFF'), 34, 40], [chispa(0, 0, 9, MANDARINA_L), 232, 108], [chispa(0, 0, 7), 12, 120]],
        confeti: (i, c) => (i % 2 ? null : i % 4 ? chispa(0, 0, 8) : P(CORAZON, c, { transform: 'scale(0.36)' })),
        mueve: { piensa: [10, -14], duerme: [14, -8], guau: [-34, 6], rayas: [16, 4], suave: [-176, -44] },
      }),
    ];
  },
};
