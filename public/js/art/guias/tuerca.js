// TriviGalaxia · Arte — Tuerca, el robot manitas. Cabeza cuadrada sobre un muelle, una rueda, pinzas y su llave inglesa.
// En el pecho lleva una pantallita que dice cómo está; la antena se le enciende cuando piensa. Receta: docs/GUIAS.md.
import { g, P, C, E, R, f, stroke, spark, alt, en, salvo, junta, sitioGorro, sitioCuello, sombra, aura, tinta, ojo, estela, efectos, NOCHE, ORO, ORO_BORDE, ROSA } from './base.js';

const CHAPA = '#38B9D8', CHAPA_L = '#A5F0F4', CHAPA_D = '#1779A6', BORDE = '#0E4C70';
const CORAL = '#FF7F66', CORAL_L = '#FFB79E', CORAL_D = '#E0503F', CORAL_B = '#93291F', GOMA = '#DCEAF5', GOMA_D = '#8FA9C6', METAL = '#EEF4FF', METAL_B = '#556688', NEUMA = '#5866B4';

const CABEZA = 'M84 55Q120 50 156 55C176 57 187 67 188 86Q190 104 188 122C187 142 176 152 156 153Q120 157 84 153C64 152 53 142 52 122Q50 104 52 86C53 67 64 57 84 55Z';
const CARA = 'M90 72Q120 69 150 72C166 73 173 81 174 95Q175 106 174 118C173 133 166 140 150 141Q120 144 90 141C74 140 67 133 66 118Q65 106 66 95C67 81 74 73 90 72Z';
const CUERPO = 'M94 159H146C158 159 165 167 165 178C165 196 153 207 137 207H103C87 207 75 196 75 178C75 167 82 159 94 159Z';

/** Tuerca hexagonal con su agujero, centrada en (x, y). */
const hexa = (x, y, r, giro = 0) => { let d = ''; for (let i = 0; i < 6; i++) { const a = (giro + 60 * i) * Math.PI / 180; d += `${i ? 'L' : 'M'}${f(x + Math.cos(a) * r)} ${f(y + Math.sin(a) * r)}`; } return `${d}Z`; };
const tuerquita = (r, color = CORAL, borde = CORAL_B) => [P(hexa(0, 0, r, 30), color, stroke(borde, r * 0.24)), C(0, 0, r * 0.4, '#FFFFFF', stroke(borde, r * 0.2))];
const tornillo = (s = 1) => g({ transform: `rotate(24) scale(${s})` }, [P('M0-2V13', null, stroke(METAL_B, 9)), P('M0-2V13', null, stroke(METAL, 4.6)), P('M-8-4Q0-11 8-4Z', METAL, stroke(METAL_B, 2.4)), P('M-3 3L3 1M-3 9L3 7', null, stroke(METAL_B, 2))]);
/** Llave inglesa: se coge por (0, 0) y la boca queda arriba, en (0, -36). */
const LLAVE = 'M0 12V-22M-8.500-42A10.500 10.500 0 1 0 8.500-42';
const llave = () => [P(LLAVE, null, stroke(METAL_B, 15)), P(LLAVE, null, stroke(METAL, 9)), P('M-2 10V-20', null, stroke('#FFFFFF', 2.6)), C(0, 7, 2.2, METAL_B)];

export default {
  gorro: {
    x: 120, y: 73, escala: [1.3, 1.12],
    mapas: {
      campamento: { dy: -8 }, jardin: { dy: -7 }, teatro: { dy: -3 }, pirata: { dy: -4 }, detectives: { dy: -4 },
      castillo: { dy: 1, escala: [0.92, 0.82] }, pasteleria: { dy: 1, escala: [0.9, 0.82] }, nieve: { dy: -1, escala: [0.98, 0.94] }, oeste: { dy: -5, escala: [0.9, 0.94] }, tren: { dy: -5, giro: 5, escala: [0.96, 0.96] }, aeropuerto: { dy: -5, escala: [0.94, 0.94] }, magia: { dy: -2, escala: [0.88, 0.82] }, granja: { dy: -1, escala: [0.98, 0.9] },
    },
    piezas: { gafas: { x: 120, y: 103, escala: 0.96 }, panuelo: { x: 120, y: 160, escala: [0.98, 0.62] }, correa: null },
  },

  build(d) {
    const gChapa = d.rad([[0, '#D4FBFA'], [0.42, CHAPA], [1, CHAPA_D]], 0.32, 0.2, 0.95), gCuerpo = d.rad([[0, CHAPA_L], [0.45, CHAPA], [1, CHAPA_D]], 0.34, 0.24, 0.9);
    const gCara = d.rad([[0, '#FFFFFF'], [0.62, '#EFFCFD'], [1, '#C4E9F1']], 0.4, 0.3, 0.8), gCoral = d.rad([[0, CORAL_L], [0.5, CORAL], [1, CORAL_D]], 0.34, 0.26, 0.85);
    const gOjo = tinta(d), gPant = d.lin([[0, '#2A2F74'], [1, '#171B4C']]), cCabeza = d.clip(P(CABEZA)), cCuerpo = d.clip(P(CUERPO));

    // pinza abierta hacia arriba, girada; brazo de tubo con anillas
    const pinza = (x, y, giro) => { const p = 'M-7-13A12 12 0 1 0 7-13'; return g({ transform: `translate(${x} ${y}) rotate(${giro})` }, [P(p, null, stroke(CORAL_B, 15.5)), P(p, null, stroke(CORAL, 9.500)), P('M-9.500-7A10 10 0 0 0-8 5', null, stroke('#FFFFFF', 2.6, { opacity: 0.6 }))]); };
    const manga = (dd) => [P(dd, null, stroke(BORDE, 18)), P(dd, null, stroke(GOMA, 12)), P(dd, null, { stroke: GOMA_D, 'stroke-width': 12, fill: 'none', 'stroke-dasharray': '2.6 6.4' })];
    const hombro = (x) => C(x, 172, 9.5, gCoral, stroke(CORAL_B, 3));
    const espejo = (kids) => g({ transform: 'translate(240 0) scale(-1 1)' }, kids);
    const caido = () => [manga('M81 172Q54 174 50 194'), pinza(48, 205, 184)], abierto = () => [manga('M81 172Q46 180 30 158'), pinza(26, 147, -24)], arriba = () => [manga('M81 172Q24 174 22 112'), pinza(21, 98, -6)];
    const dedo = 'M205 150L232 146';

    const icono = {
      pulso: P('M99 182H107L111 175L117 190L122 178L125 182H141', null, stroke('#7CF5C4', 3.2)),
      amor: P('M120 193C110 187 107 181 110 176.500C113 172.500 118 173.500 120 178C122 173.500 127 172.500 130 176.500C133 181 130 187 120 193Z', CORAL),
      puntos: P('M108 182V182.1M120 182V182.1M132 182V182.1', null, stroke(ORO, 7.2)),
      tirita: g({ transform: 'rotate(-24 120 182)' }, [R(104, 176, 32, 12, 6, '#FFD9B8'), R(114, 176, 12, 12, 1, '#F2A97E'), P('M118 180V180.1M122 180V180.1M118 184V184.1M122 184V184.1', null, stroke('#FFF3E4', 2.2))]),
      ay: P('M120 173V184M120 190.500V191', null, stroke(ORO, 5)),
      sonrisa: P('M111 177V178M129 177V178M110 185Q120 193 130 185', null, stroke('#7CF5C4', 3.6)),
      pila: [R(103, 175, 30, 14, 4, null, stroke('#7CF5C4', 2.8)), P('M137 179V185', null, stroke('#7CF5C4', 3.4)), R(106.500, 178.500, 8, 7, 1.6, '#7CF5C4', { class: 'tu-carga' })],
      flecha: P('M106 182H132M124 174L133 182L124 190', null, stroke(ORO, 4.4)),
    };

    return [
      sombra(38),
      estela([g({ transform: 'translate(88 240)' }, tuerquita(5)), C(103, 244, 2.4, '#FFFFFF'), g({ transform: 'translate(155 241)' }, tuerquita(4, ORO, ORO_BORDE)), spark(76, 232, 4, '#9BF3FF'), C(141, 245, 2, '#FFFFFF')]),
      g({ class: 'lm-pose' }, [g({ class: 'lm-move' }, [
        aura(d, '#7FE9FF'),
        // la rueda, con su horquilla
        P('M106 200L109 217M134 200L131 217', null, stroke(BORDE, 9)), P('M106 200L109 217M134 200L131 217', null, stroke(GOMA, 3.6)),
        g({ class: 'tu-rueda' }, [C(120, 218, 14, gCoral, stroke('#1B2152', 12)), C(120, 218, 14.500, null, stroke(NEUMA, 7)), P('M120 209V227M112.200 213.500L127.800 222.500M127.800 213.500L112.200 222.500', null, stroke(CORAL_B, 2.6)), C(120, 218, 4.4, METAL, stroke(CORAL_B, 2.4)), P('M107.500 210.500Q111 205 117 203.500', null, stroke('#8E9AD8', 2.6))]),
        // el cuello es un muelle: se estira con los sustos
        junta('tu-muelle', [P('M108 164L132 158L108 151L132 145L108 138', null, stroke(METAL_B, 9.5)), P('M108 164L132 158L108 151L132 145L108 138', null, stroke(METAL, 4.4))]),
        P(CUERPO, gCuerpo, stroke(BORDE, 3.4)),
        g({ 'clip-path': cCuerpo }, [P(CUERPO, null, { stroke: '#063A5C', 'stroke-width': 12, opacity: 0.22, transform: 'translate(-5 -6)' }), P('M84 172Q86 164 98 163', null, stroke('#FFFFFF', 4, { opacity: 0.7 }))]),
        R(95, 168, 50, 28, 8, gPant, stroke(BORDE, 3)),
        en('idle', icono.pulso), en('happy cheer celebrate', icono.amor, { class: 'tu-amor' }), en('think', icono.puntos), en('sad-soft', icono.tirita), en('surprised', icono.ay), en('wave', icono.sonrisa), en('sleep', icono.pila), en('point', icono.flecha),
        P('M100 173H112', null, stroke('#FFFFFF', 2.4, { opacity: 0.35 })),
        sitioCuello(),
        junta('gu-cabeza', [
          // antena: por detrás de la cabeza, en la esquina
          g({ class: 'tu-ant-sitio' }, [junta('tu-ant', [
            P('M78 62Q76 42 62 30', null, stroke(BORDE, 9)), P('M78 62Q76 42 62 30', null, stroke(GOMA, 3.6)),
            en('happy cheer think celebrate surprised wave point', [C(58, 25, 30, d.rad([[0, '#FFF3B0', 0.95], [0.4, '#FFE98A', 0.4], [0.7, '#FFE98A', 0.12], [1, '#FFE98A', 0]], 0.5, 0.5, 0.5))], { class: 'tu-luz' }),
            P(hexa(58, 25, 14.500, 12), gCoral, stroke(CORAL_B, 3)),
            C(58, 25, 7.4, '#FFF3B8', stroke(CORAL_B, 2.4)),
            en('think cheer celebrate happy', [C(58, 25, 6.4, ORO)]), en('sleep', [C(58, 25, 6.4, '#5CC8B4')], { class: 'tu-reposo' }), en('sad-soft', [C(58, 25, 6.4, '#F6C98C')]), en('surprised', [C(58, 25, 6.4, '#FF5D4D')]),
            C(55.500, 22.500, 2, '#FFFFFF'),
            en('think cheer', [P('M58 3V-6M40 9L34 2M76 9L82 2M36 26H27', null, stroke(ORO, 4.4))], { class: 'tu-rayos' }),
          ])]),
          // orejas: dos tuercas
          ...[[46, 'tu-orejaL'], [194, 'tu-orejaR']].map(([x, cls]) => g({ class: cls }, [P(hexa(x, 106, 17.500, 30), gCoral, stroke(CORAL_B, 3.2)), C(x, 106, 6.8, '#7A2A24'), P(`M${x - 11} 100L${x - 5} 94`, null, stroke('#FFFFFF', 2.6, { opacity: 0.6 }))])),
          g({ class: 'tu-tapon' }, [P('M101 56V48Q101 41 109 41H131Q139 41 139 48V56Z', gCoral, stroke(CORAL_B, 3.2)), P('M112 47H128', null, stroke(CORAL_B, 3.4))]),
          P(CABEZA, gChapa, stroke(BORDE, 3.4)),
          g({ 'clip-path': cCabeza }, [P(CABEZA, null, { stroke: '#063A5C', 'stroke-width': 13, opacity: 0.2, transform: 'translate(-6 -6)' }), P('M61 92C61 72 70 63 90 62', null, stroke('#FFFFFF', 5.5, { opacity: 0.75 })), P('M176 70V70.1M64 141V141.1M176 141V141.1', null, stroke(BORDE, 5.2, { opacity: 0.55 }))]),
          P(CARA, gCara, stroke(CHAPA_D, 3)),
          g({ class: 'lm-look' }, [
            g({ class: 'lm-cheeks', fill: ROSA, opacity: 0.66 }, [E(80, 129, 9.5, 6), E(160, 129, 9.5, 6)]),
            g({ class: 'lm-eyes' }, [g({ class: 'lm-eyes-open' }, [g({ class: 'lm-blink' }, [ojo(gOjo, 97, 106, 14.5, 17.5), ojo(gOjo, 143, 106, 14.5, 17.5)])])]),
            alt('lm-eyes-happy', [P('M84 111Q97 92 110 111M130 111Q143 92 156 111', null, stroke(NOCHE, 6.4))]),
            alt('lm-eyes-sleep', [P('M85 106Q97 117 109 106M131 106Q143 117 155 106', null, stroke(NOCHE, 5.6))]),
            alt('lm-brow-soft', [P('M84 88Q93 81 105 81M156 88Q147 81 135 81', null, stroke(BORDE, 4.6))]),
            alt('lm-brow-think', [P('M132 82Q144 75 156 82', null, stroke(BORDE, 4.6)), P('M85 87Q96 83 108 88', null, stroke(BORDE, 4.6))]),
            g({ class: 'lm-m-smile' }, [P('M110 127Q120 137 130 127', null, stroke(NOCHE, 4.2))]),
            alt('lm-m-open', [P('M104 122Q104 139 120 139T136 122Q120 126 104 122Z', '#7A2540', stroke(NOCHE, 3.2)), P('M111 134Q120 128 129 134Q126 138 120 138T111 134Z', '#FF7A9A')]),
            alt('tu-boca-o gu-en-surprised', [E(120, 131, 6, 6.6, '#7A2540', stroke(NOCHE, 3.2))]),
            alt('lm-m-soft', [P('M111 129Q119 135 129 126', null, stroke(NOCHE, 4.2))]),
            alt('lm-m-think', [P('M111 130H122Q128 130 130 125', null, stroke(NOCHE, 3.8))]),
            en('sleep', [P('M113 129Q120 134.500 127 129', null, stroke(NOCHE, 4.2))]),
          ]),
          sitioGorro(),
        ]),
        // brazos: uno por gesto, siempre por delante
        junta('lm-armL', [salvo('happy cheer celebrate surprised', caido()), en('happy surprised', abierto()), en('cheer celebrate', arriba())]),
        junta('lm-armR', [
          en('idle sleep', espejo(caido())), en('happy surprised', espejo(abierto())), en('cheer wave', espejo(arriba())),
          en('think', [manga('M159 172Q200 190 219 166'), g({ class: 'tu-aprieta' }, [g({ transform: 'translate(220 153) rotate(-29) scale(1.42 1.36)' }, llave()), P(hexa(195, 107, 14, 30), gCoral, stroke(CORAL_B, 3)), C(195, 107, 5.4, '#7A2A24'), pinza(222, 157, -29)])]),
          en('sad-soft', [manga('M159 172Q198 186 211 164'), g({ transform: 'translate(216 150) rotate(12) scale(1.12)' }, llave()), pinza(215, 152, 10)]),
          en('celebrate', [manga('M159 172Q214 174 216 116'), g({ transform: 'translate(217 101) rotate(8) scale(1.15)' }, llave()), pinza(217, 103, 6)]),
          en('point', [manga('M159 172Q178 178 196 156'), P(dedo, null, stroke(CORAL_B, 15.5)), C(202, 151, 13, CORAL_B), P(dedo, null, stroke(CORAL, 9.500)), C(202, 151, 9.8, CORAL), P('M201 145L229 142', null, stroke('#FFFFFF', 2.4, { opacity: 0.6 }))]),
        ]),
        hombro(80), hombro(160),
      ])]),
      efectos({
        salta: [[tuerquita(12), 26, 58], [tornillo(1.1), 224, 58], [spark(0, 0, 8, '#9BF3FF'), 96, 18], [tuerquita(10, ORO, ORO_BORDE), 214, 208], [spark(0, 0, 6), 20, 190]],
        confeti: (i, c) => (i % 4 === 2 ? tuerquita(6.5, c, NOCHE) : null),
        mueve: { piensa: [2, -14], duerme: [14, -14], guau: [-40, 20], rayas: [16, -14], suave: [-2, -30] },
      }),
    ];
  },
};
