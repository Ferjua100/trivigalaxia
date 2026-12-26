// TriviGalaxia · Arte — Suspiro, el fantasma simpático y miedoso. Una sábana larga con un mechón que se le cae, un lazo naranja y su
// farolillo de calabaza, porque la oscuridad no le hace gracia. Receta: docs/GUIAS.md.
import { g, P, C, E, f, stroke, spark, alt, en, salvo, junta, sitioGorro, sitioCuello, sombra, aura, tinta, ojo, estela, efectos, NOCHE, ORO, ROSA } from './base.js';

const MANO = '#E4DCFF', BORDE_D = '#5B49B0', TELA = '#EDEBFF', TELA_D = '#B9AEEF', BORDE = '#6F5FBE', FORRO = '#8272CC', MALVA = '#A797E6', NARANJA = '#FF9A3D', NARANJA_L = '#FFC98A', NARANJA_B = '#A9480F', VERDE = '#5DAE62', VERDE_B = '#2C6B3D';

// la sábana, según cómo esté Suspiro: de pie, dormido (se desinfla) y de fiesta (vuela con el bajo hacia un lado)
const PIE = 'M120 46C152 46 171 69 172 102C173 137 177 166 190 197C194 208 185 219 174 216C166 214 161 208 155 208C147 208 146 224 134 225C123 226 122 211 114 211C106 211 104 226 92 225C81 224 80 209 72 210C66 211 62 219 54 216C45 213 47 205 51 196C64 166 67 137 68 102C69 69 88 46 120 46Z';
const SUELO = 'M120 86C152 86 171 107 173 136C175 160 186 180 206 199C216 209 210 222 197 221C186 220 182 212 172 213C161 214 160 227 146 227C133 227 131 215 120 215C109 215 107 227 94 227C80 227 79 214 68 213C58 212 54 220 43 221C30 222 24 209 34 199C54 180 65 160 67 136C69 107 88 86 120 86Z';
const VUELO = 'M124 46C156 46 174 69 174 102C174 133 170 158 160 180C152 197 160 205 153 213C145 221 137 209 128 212C118 216 117 230 103 230C91 230 91 217 81 218C70 220 69 234 53 232C41 230 37 218 27 219C15 220 13 206 24 201C54 188 70 156 71 102C71 69 92 46 124 46Z';
const MECHON = 'M94 54C104 45 107 20 137 19C159 19 174 33 172 48C170 59 157 59 154 51C151 43 143 45 146 63';
const DUDA = 'M121 33Q120 26 130 21Q141 15 137 7Q131-1 119 1Q109 3 107 12';

export default {
  // La correa del hotel le cruzaría la cara; las gafas de la abuela sí le quedan bien.
  gorro: {
    x: 120, y: 80, escala: [1.16, 1.06],
    mapas: {
      campamento: { dy: -8 }, jardin: { dy: -8 }, teatro: { dy: -4 }, pirata: { dy: -3 }, detectives: { dy: -4 },
      castillo: { dy: -2, escala: [0.96, 0.92] }, pasteleria: { escala: [0.94, 0.92] }, nieve: { dy: -2 }, oeste: { dy: -5, escala: [0.92, 1] }, tren: { dy: -8, giro: 6 }, aeropuerto: { dy: -7 }, magia: { dy: -5, escala: [0.92, 0.92] }, granja: { dy: -3 },
    },
    piezas: { gafas: { x: 120, y: 105, escala: 0.92 }, panuelo: { x: 120, y: 157, escala: [1.26, 1.1] }, correa: null },
  },

  build(d) {
    const gTela = d.rad([[0, '#FFFFFF'], [0.5, TELA], [1, TELA_D]], 0.34, 0.2, 0.92), gMano = d.rad([[0, '#FFFFFF'], [0.6, '#F1EFFF'], [1, '#CFC7F6']], 0.36, 0.26, 0.85);
    const gLazo = d.rad([[0, NARANJA_L], [0.5, NARANJA], [1, '#EE6E22']], 0.34, 0.24, 0.85), gOjo = tinta(d);

    const gRizo = d.lin([[0, '#FFFFFF'], [0.55, '#F3F1FF'], [1, '#FCFBFF']]);
    const sabana = (forma, pliegues, forro) => [
      forro, P(forma, gTela, stroke(BORDE, 3.4)),
      g({ 'clip-path': d.clip(P(forma)) }, [P(forma, null, { stroke: '#5B49B0', 'stroke-width': 14, opacity: 0.2, transform: 'translate(-6 -6)' }), P(pliegues, null, stroke(MALVA, 3.2, { opacity: 0.6 }))]),
    ];
    // manitas de tela: la manga y la mano son una pieza; `m` = dedos o puño
    const brazo = (dd, m, w = 15) => [P(dd, null, stroke(BORDE, w + 6)), P(m, null, stroke(BORDE, w + 4)), P(dd, null, stroke('#F3F1FF', w)), P(m, null, stroke('#F8F7FF', w - 2))];
    const abre = (x, y, giro, k = 1) => { const a = (gr, r) => { const t = (giro + gr - 90) * Math.PI / 180; return `M${x} ${y}L${f(x + Math.cos(t) * r * k)} ${f(y + Math.sin(t) * r * k)}`; }; return a(-42, 13) + a(0, 16) + a(42, 13); };
    const espejo = (kids) => g({ transform: 'translate(240 0) scale(-1 1)' }, kids);
    // la mano abierta en la cara (en el moflete o junto a la boca, nunca sobre los ojos): un poco más malva que la sábana, para que se vea a 48 px. k = tamaño de la mano
    const tapa = (x, y, k = 1) => {
      const dedos = [[-14, -20], [1, -27], [15, -20]].map(([a, b]) => `M${x} ${y}L${f(x + a * k)} ${f(y + b * k)}`).join(''), manga = `M80 162Q66 146 ${x} ${y}`;
      return [P(dedos, null, stroke(BORDE_D, 18 * k + 1)), P(manga, null, stroke(BORDE_D, 21)), P(manga, null, stroke(MANO, 14.4)), P(dedos, null, stroke(MANO, 11.4 * k + 1)),
        P(`M${f(x - 6 * k)} ${f(y - 11 * k)}L${f(x - 9 * k)} ${f(y - 16 * k)}M${f(x + 7 * k)} ${f(y - 11 * k)}L${f(x + 10 * k)} ${f(y - 16 * k)}`, null, stroke(BORDE_D, 2.6))];
    };

    // farolillo de calabaza: su asa está en (0, 0) y cuelga
    const luz = () => C(0, 24, 42, d.rad([[0, '#FFE98A', 0.9], [0.4, '#FFC65A', 0.36], [1, '#FFC65A', 0]], 0.5, 0.5, 0.5), { class: 'su-luz' });
    const farol = () => [
      P('M-11 14Q-11-1 0-1T11 14', null, stroke(NARANJA_B, 3)),
      P('M0 10C8 6 21 10 21 25C21 38 11 42 0 40C-11 42-21 38-21 25C-21 10-8 6 0 10Z', gLazo, stroke(NARANJA_B, 3)), P('M-9 11Q-15 25-8 39M9 11Q15 25 8 39', null, stroke('#D9601C', 2.2, { opacity: 0.7 })),
      P('M-1 11Q-2 5 4 3', null, stroke(VERDE_B, 6)), P('M-1 11Q-2 5 4 3', null, stroke(VERDE, 2.6)),
      P('M-10 24Q-7 18-4 24M4 24Q7 18 10 24M-7 30Q0 36 7 30', null, stroke('#FFF6B8', 3.4)),
    ];
    const lazo = () => [
      P('M120 160L108 177L117 175L120 180L123 175L132 177Z', gLazo, stroke(NARANJA_B, 2.8)),
      P('M118 158C108 148 98 147 96 151C94 156 94 164 97 167C101 170 110 167 118 161ZM122 158C132 148 142 147 144 151C146 156 146 164 143 167C139 170 130 167 122 161Z', gLazo, stroke(NARANJA_B, 3)), P('M100 153Q99 158 101 162', null, stroke('#FFFFFF', 2.6, { opacity: 0.7 })),
      E(120, 159, 6, 6.5, NARANJA, stroke(NARANJA_B, 2.8)),
    ];
    const rizo = (cls, dd, luz) => g({ class: cls }, [P(dd, gRizo, stroke(BORDE, 3.4)), P(luz, null, stroke('#CFC7F6', 5))]);

    return [
      sombra(46),
      estela([spark(84, 236, 4.6, '#D9CFFF'), C(103, 242, 2.6, '#FFFFFF'), g({ fill: NARANJA }, [C(156, 238, 3.4)]), spark(141, 243, 4, ORO), C(122, 246, 2.2, '#D9CFFF')]),
      g({ class: 'lm-pose' }, [g({ class: 'lm-move' }, [
        aura(d, '#C9BBFF', { op: 0.44 }),
        // con gorro, el mechón asoma por detrás de la cabeza
        g({ class: 'su-atras' }, [junta('gu-cabeza', [rizo('su-mechon', 'M142 50C168 40 193 54 193 77C193 92 180 96 176 87C173 79 166 77 156 82Z', 'M181 62Q187 70 186 80')])]),
        junta('su-sabana', [
          salvo('sleep celebrate', sabana(PIE, 'M84 176Q80 194 74 206M112 190Q113 200 114 209M152 180Q156 196 156 206', E(120, 203, 62, 10, FORRO, stroke(BORDE, 3)))),
          en('sleep', sabana(SUELO, 'M76 180Q70 198 68 210M120 196V213M164 180Q170 198 172 210', E(120, 206, 82, 10, FORRO, stroke(BORDE, 3)))),
          en('celebrate', sabana(VUELO, 'M92 176Q86 204 82 215M130 184Q126 200 128 209M66 194Q50 210 28 215', E(86, 209, 54, 9, FORRO, { ...stroke(BORDE, 3), transform: 'rotate(2 86 214)' }))),
        ]),
        g({ class: 'su-lazo' }, lazo()),
        sitioCuello(),
        junta('gu-cabeza', [
          junta('su-mechon', [
            rizo('su-rizo', MECHON, 'M158 34Q166 40 165 48'),
            en('think', [P(DUDA, null, stroke(BORDE, 17.500)), P(DUDA, null, stroke('#F6F4FF', 11)), C(121, 50, 7.5, '#F6F4FF', stroke(BORDE, 3.2))], { class: 'su-duda' }),
          ]),
          g({ class: 'lm-look' }, [
            g({ class: 'lm-cheeks', fill: ROSA, opacity: 0.6 }, [E(83, 128, 9.5, 6.2), E(157, 128, 9.5, 6.2)]),
            g({ class: 'lm-eyes' }, [g({ class: 'lm-eyes-open' }, [g({ class: 'lm-blink' }, [ojo(gOjo, 98, 107, 14, 18), ojo(gOjo, 142, 107, 14, 18)])])]),
            alt('lm-eyes-happy', [P('M86 111Q98 92 110 111M130 111Q142 92 154 111', null, stroke(NOCHE, 6.2))]),
            alt('lm-eyes-sleep', [P('M87 106Q98 117 109 106M131 106Q142 117 153 106', null, stroke(NOCHE, 5.4))]),
            alt('lm-brow-soft', [P('M84 86Q93 78 106 77M156 86Q147 78 134 77', null, stroke(BORDE, 4.6))]),
            alt('lm-brow-think', [P('M132 78Q144 71 155 79', null, stroke(BORDE, 4.6)), P('M84 85Q95 80 107 84', null, stroke(BORDE, 4.6))]),
            alt('lm-brow-wow', [P('M86 80Q96 71 107 74M154 80Q144 71 133 74', null, stroke(BORDE, 4.6))]),
            salvo('happy cheer celebrate wave surprised sleep think point sad-soft', [P('M112 129Q120 137 128 129', null, stroke(NOCHE, 4.2))]),
            alt('lm-m-open', [P('M105 125Q106 145 120 145T135 125Q120 130 105 125Z', '#7A2540', stroke(NOCHE, 3.2)), P('M112 139Q120 133 128 139Q126 144 120 144T112 139Z', '#FF7A9A')]),
            alt('lm-m-soft', [P('M111 130Q119 138 130 128', null, stroke(NOCHE, 4.2))]),
            alt('lm-m-think', [P('M113 131Q120 133 126 128', null, stroke(NOCHE, 4.2))]),
            en('surprised', [P('M106 136Q110.500 130 115 135T124 135T133 134', null, stroke(NOCHE, 4))]),     // sonrisa de apuro
            en('point', [P('M111 129Q120 138 129 128', null, stroke(NOCHE, 4.2))]),
            en('sleep', [E(120, 131, 4.2, 5, '#7A2540', stroke(NOCHE, 3))]),
          ]),
          sitioGorro(),
        ]),
        // brazos: uno por gesto
        junta('lm-armL', [
          en('idle', brazo('M80 158C54 160 48 184 74 187Q88 189 100 187', 'M100 187H109')), en('happy', brazo('M78 160Q50 162 54 140', abre(54, 136, -14, 0.9))), en('cheer celebrate', brazo('M78 158Q40 142 40 108', abre(40, 102, -10))),
          en('think', brazo('M80 162Q78 192 116 192', 'M116 192H138')), en('wave sad-soft', brazo('M80 160Q72 184 100 184', 'M100 184L106 180')),
          en('surprised', tapa(74, 146, 0.8)), en('point', tapa(82, 152, 0.78)),
        ]),
        en('sleep', [g({ transform: 'translate(121 180)' }, [luz(), farol()])]),
        en('sad-soft', [g({ transform: 'translate(212 121)' }, luz())]),
        junta('lm-armR', [
          en('idle', espejo(brazo('M80 158C54 160 48 184 74 187Q88 189 100 187', 'M100 187H109'))), en('happy', espejo(brazo('M78 160Q50 162 54 140', abre(54, 136, -14, 0.9)))), en('cheer celebrate', espejo(brazo('M78 158Q40 142 40 108', abre(40, 102, -10)))),
          en('think', brazo('M163 164Q170 190 150 182Q138 174 135 160', 'M135 160L132 146', 14)),
          en('sad-soft', brazo('M161 158Q190 152 204 126', 'M204 126L213 115')),
          en('wave', brazo('M162 158Q200 142 202 106', abre(202, 100, 12, 1.1))),
          en('surprised', espejo(tapa(74, 146, 0.8))),
          en('point', [P('M162 160Q182 164 200 152', null, stroke(BORDE, 21)), P('M200 152L230 145', null, stroke(BORDE, 16)), C(203, 152, 13, BORDE), P('M162 160Q182 164 200 152', null, stroke('#F3F1FF', 15)), P('M200 152L230 145', null, stroke('#F8F7FF', 10)), C(203, 152, 10, '#F8F7FF'), P('M197 157Q203 161 209 156', null, stroke(BORDE, 2.6))]),
        ]),
        en('sad-soft', [g({ transform: 'translate(212 121)' }, [g({ class: 'su-farol' }, farol())])]),
        en('sleep', [brazo('M70 182Q70 204 90 202', 'M90 202L94 200'), espejo(brazo('M70 182Q70 204 90 202', 'M90 202L94 200'))]),
      ])]),
      efectos({
        salta: [[spark(0, 0, 11, '#D9CFFF'), 30, 60], [spark(0, 0, 9), 212, 58], [C(0, 0, 5, NARANJA, stroke(NARANJA_B, 2)), 62, 24], [spark(0, 0, 8, ORO), 218, 160], [C(0, 0, 4, '#D9CFFF', stroke(BORDE, 1.8)), 20, 160]],
        colores: ['#FF9A3D', '#B79CFF', '#FFFFFF', '#FFD166', '#80ED99', '#FF9ECD'],
        mueve: { piensa: [0, -4], duerme: [6, 14], guau: [-20, 6], rayas: [2, -4], suave: [-10, -40] },
      }),
    ];
  },
};
