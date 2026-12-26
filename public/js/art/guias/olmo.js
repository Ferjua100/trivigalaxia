// TriviGalaxia · Arte — Olmo, el búho: tranquilo y sabiondo. Dos hojas de olmo por orejas y unas gafas que siempre se coloca.
// Sirve de modelo para los demás guías: docs/GUIAS.md, «Receta».
import { g, P, C, E, f, stroke, spark, alt, en, salvo, junta, sitioGorro, sitioCuello, sombra, aura, tinta, ojo, estela, efectos, NOCHE, ORO, ROSA } from './base.js';

const PLUMA = '#D08B57', PLUMA_L = '#F0B884', PLUMA_D = '#A9622F', BORDE = '#6E3A1C', CREMA = '#FFF0D6', CREMA_D = '#F3CFA0';
const HOJA = '#8FD16A', HOJA_D = '#3F9A55', HOJA_B = '#235F3A', PICO = '#FFB938', PICO_B = '#A8600E', MONTURA = '#1F6F86', MONTURA_L = '#5FC3D6';

const CUERPO = 'M120 112C158 112 180 146 180 178C180 205 154 218 120 218C86 218 60 205 60 178C60 146 82 112 120 112Z';
const CABEZA = 'M120 52C148 50 178 62 186 92C194 126 172 164 120 164C68 164 46 126 54 92C62 62 92 50 120 52Z';
const CARA = 'M120 90C113 74 96 69 81 75C62 83 57 105 63 125C70 147 94 158 120 158C146 158 170 147 177 125C183 105 178 83 159 75C144 69 127 74 120 90Z';
const ALA = 'M75 132C57 137 45 158 46 184C46.500 194 54 197 58.500 190.500C60.500 198 69 198.500 71.500 190.500C75.500 195.500 82.500 192.500 83.500 184C86.500 164 88 146 75 132Z';

/** Hoja de olmo de punta hacia arriba, con el borde de sierra. (0, 0) = rabito. */
function hoja(alto, ancho, dientes = 5) {
  const lado = (s, k) => { let d = ''; for (let i = 1; i <= dientes; i++) { const t = i / dientes, w = Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.1)) ** 0.8 * ancho * k, y = -alto * t; d += i < dientes ? `Q${f(s * (w + 3))} ${f(y + alto / dientes * 0.55)} ${f(s * w)} ${f(y)}L${f(s * (w - 2.6))} ${f(y + 0.6)}` : `Q${f(s * ancho * 0.34)} ${f(y + alto * 0.1)} 0 ${f(y)}`; } return d; };
  return `M0 0${lado(1, 1)}M0 0${lado(-1, 0.86)}`;
}
const contorno = (alto, ancho) => { const [a, b] = hoja(alto, ancho, alto > 30 ? 5 : 3).split(/(?<=.)M/); return [`${a}Z`, `M${b}Z`]; };

export default {
  // Ni las gafas de la casa de la abuela (ya lleva las suyas) ni la correa del gorro del hotel (le cruzaría los cristales).
  gorro: {
    x: 120, y: 84, escala: [1.24, 1.12],
    mapas: {
      barrio: { giro: 7, dy: -2 }, detectives: { dy: -6 }, campamento: { dy: -8, escala: [0.88, 0.95] }, jardin: { dy: -7, escala: [0.86, 0.95] }, pirata: { dy: 0, escala: [0.92, 1] }, teatro: { dy: -4, escala: [0.92, 0.86] },
      abuela: { dy: 3, escala: [1.2, 1.06] }, atracciones: { dy: -2, escala: [0.8, 0.9] },
      tren: { dy: -8, giro: 6, escala: [0.94, 0.92] }, aeropuerto: { dy: -8, escala: [0.92, 0.9] }, castillo: { dy: -1, escala: [0.96, 0.9] }, pasteleria: { escala: [0.92, 0.9] }, nieve: { dy: -2 }, oeste: { dy: -5, escala: [0.92, 0.96] }, magia: { dy: -4, escala: [0.9, 0.92] }, granja: { dy: -4 },
    },
    piezas: { gafas: null, panuelo: { x: 120, y: 166, escala: [1.36, 1.1] }, correa: null },
  },

  build(d) {
    const gCuerpo = d.rad([[0, PLUMA_L], [0.45, PLUMA], [1, PLUMA_D]], 0.34, 0.24, 0.86);
    const gCabeza = d.rad([[0, '#F7CB9C'], [0.45, PLUMA], [1, PLUMA_D]], 0.36, 0.2, 0.9);
    const gAla = d.rad([[0, '#DDA06E'], [0.6, '#B8703C'], [1, '#93502A']], 0.36, 0.2, 0.9);
    const gCara = d.rad([[0, '#FFFBF0'], [0.6, CREMA], [1, CREMA_D]], 0.42, 0.3, 0.75);
    const gHoja = d.lin([[0, '#C6EE8E'], [0.45, HOJA], [1, HOJA_D]]), gPico = d.lin([[0, '#FFE08A'], [0.5, PICO], [1, '#F08A1F']]), gOjo = tinta(d);
    const cCuerpo = d.clip(P(CUERPO)), cCabeza = d.clip(P(CABEZA));

    const hojita = (alto = 15, ancho = 5, color = gHoja, w = 1.5) => { const [a, b] = contorno(alto, ancho); return [P(a + b, color, stroke(HOJA_B, w)), P(`M0 1V${-alto * 0.8}`, null, stroke(HOJA_B, w * 0.6))]; };
    const oreja = (lado) => {
      const [a, b] = contorno(52, 13.5);
      return junta(lado < 0 ? 'ol-hojaL' : 'ol-hojaR', [g({ transform: `translate(${120 + lado * 45} 75) rotate(${lado * 33}) scale(${lado} 1)` }, [
        P(a + b, null, stroke(HOJA_B, 6.4)), P(b, HOJA_D), P(a, gHoja),
        P('M0 4V-44', null, stroke(HOJA_B, 2.2)), P('M0-10L8-17M0-20L9-28M0-30L6.500-37M0-12L-7-18M0-22L-7-29', null, stroke(HOJA_B, 1.4, { opacity: 0.55 })), P('M3.500-34Q6-26 6-20', null, stroke('#FFFFFF', 2.2, { opacity: 0.6 })),
      ])]);
    };
    const ala = (lado) => junta(lado < 0 ? 'lm-armL' : 'lm-armR', [g(lado > 0 ? { transform: 'translate(240 0) scale(-1 1)' } : null, [
      P(ALA, gAla, stroke(BORDE, 3.4)), P('M58.500 190Q57 180 60 170M71.500 190Q71 180 73 171', null, stroke(BORDE, 2.4, { opacity: 0.6 })), P('M66 141Q53 153 52 174', null, stroke('#FFD9AE', 3.4, { opacity: 0.8 })),
    ])]);
    const pata = (x) => { const dedos = `M${x - 11} 224Q${x - 10} 215 ${x} 213Q${x + 10} 215 ${x + 11} 224M${x} 213V227`; return [P(dedos, null, stroke(PICO_B, 11.5)), P(dedos, null, stroke(PICO, 6.4)), P(`M${x - 12} 220V223M${x - 1} 219V224M${x + 10} 220V223`, null, stroke('#FFE8AE', 1.8))]; };
    const motas = [[104, 178], [120, 178], [136, 178], [96, 191], [112, 191], [128, 191], [144, 191], [104, 204], [120, 204], [136, 204]];
    const lente = (x) => C(x, 114, 24.5, '#F2FDFF', { opacity: 0.75 });
    const aro = (x) => [C(x, 114, 24.5, null, stroke(MONTURA, 6.4)), P(`M${x - 23.500} 109A24.500 24.500 0 0 1 ${x + 4} 90`, null, stroke(MONTURA_L, 2.4)), P(`M${x + 9} 131Q${x + 16} 126 ${x + 17.500} 118`, null, stroke('#FFFFFF', 3, { opacity: 0.85 }))];

    return [
      sombra(47),
      estela([g({ transform: 'translate(84 238) rotate(64)' }, hojita(13, 4.6)), C(102, 243, 2.6, '#FFFFFF'), g({ transform: 'translate(162 240) rotate(-58)' }, hojita(11, 4, ORO)), spark(74, 226, 4, ORO), C(143, 243, 2.2, '#FFFFFF')]),
      g({ class: 'lm-pose' }, [g({ class: 'lm-move' }, [
        aura(d, '#FFD08A'),
        P('M98 210Q104 236 120 236T142 210Z', '#93502A', stroke(BORDE, 3)), P('M112 216L114 232M128 216L126 232', null, stroke(BORDE, 2.2, { opacity: 0.6 })),   // cola
        g({ class: 'lm-feet' }, [pata(100), pata(140)]),
        P(CUERPO, gCuerpo, stroke(BORDE, 3.4)),
        g({ 'clip-path': cCuerpo }, [
          E(120, 190, 43, 40, gCara), g({ fill: '#D99A62' }, motas.map(([x, y]) => P(`M${x - 5} ${y - 3}Q${x} ${y - 5.500} ${x + 5} ${y - 3}Q${x + 3} ${y + 4} ${x} ${y + 5}Q${x - 3} ${y + 4} ${x - 5} ${y - 3}Z`))),
          P(CUERPO, null, { stroke: '#5A2710', 'stroke-width': 12, opacity: 0.2, transform: 'translate(-5 -6)' }), E(120, 160, 56, 14, '#5A2710', { opacity: 0.28 }),   // sombra de la cabeza
        ]),
        sitioCuello(),
        ala(-1), salvo('think point', ala(1)), en('sad-soft', [g({ class: 'ol-regalo', transform: 'translate(218 150) rotate(24) scale(1.35)' }, [P(contorno(50, 14).join(''), gHoja, stroke(HOJA_B, 3.2)), P('M0 12V-42M0-10L8-17M0-20L9-28M0-12L-7-18M0-22L-7-29', null, stroke(HOJA_B, 2))])]),
        // señala con la pluma más larga, como un dedo; y al dar ánimos ofrece una de sus hojas
        en('point', [g({ class: 'ol-senala' }, [
          P('M156 134C174 124 196 122 212 124L240 121C248 121 249 131 241 133L218 138C224 142 221 150 213 149C215 156 207 161 200 157C186 165 166 164 156 154Z', gAla, stroke(BORDE, 3.4)), P('M218 138L200 139M213 149L197 149', null, stroke(BORDE, 2.4, { opacity: 0.6 })), P('M172 133Q190 127 210 129', null, stroke('#FFD9AE', 3.4, { opacity: 0.8 })),
        ])]),
        junta('gu-cabeza', [
          oreja(-1), oreja(1),
          P(CABEZA, gCabeza, stroke(BORDE, 3.4)),
          g({ 'clip-path': cCabeza }, [
            P('M58 104C60 74 84 60 116 58', null, stroke('#FFFFFF', 6, { opacity: 0.5 })), P('M182 92C190 124 168 158 124 161', null, stroke('#5A2710', 9, { opacity: 0.2 })),
            P('M108 62Q112 68 111 74M120 60V71M132 62Q128 68 129 74', null, stroke(PLUMA_D, 3.4)),
          ]),
          P(CARA, gCara, stroke('#B8703C', 2.4)), junta('ol-gafas', [94, 146].map(lente)),
          g({ class: 'lm-look' }, [
            g({ class: 'lm-cheeks', fill: ROSA, opacity: 0.62 }, [E(78, 142, 10, 6.5), E(162, 142, 10, 6.5)]),
            g({ class: 'lm-eyes' }, [g({ class: 'lm-eyes-open' }, [g({ class: 'lm-blink' }, [ojo(gOjo, 94, 114, 14, 17), ojo(gOjo, 146, 114, 14, 17)])])]),
            alt('lm-eyes-happy', [P('M82 118Q94 100 106 118M134 118Q146 100 158 118', null, stroke(NOCHE, 6.2))]),
            alt('lm-eyes-sleep', [P('M82 103Q94 114 106 103M134 103Q146 114 158 103', null, stroke(NOCHE, 5.4))]),
            // el pico: cerrado (con su sonrisa) y abierto, contento o asombrado
            salvo('happy cheer celebrate wave surprised', [P('M120 126C127 126 131.500 131 130 137C128.500 144 123 149 120 150C117 149 111.500 144 110 137C108.500 131 113 126 120 126Z', gPico, stroke(PICO_B, 2.6)), P('M116 130.500Q113.500 133 114 137', null, stroke('#FFFFFF', 2.4, { opacity: 0.8 }))]),
            en('idle point', [P('M103 143Q105 149 111 149M137 143Q135 149 129 149', null, stroke(NOCHE, 3))]),
            en('happy cheer celebrate wave', [P('M107 134Q109 158 120 158T133 134Z', '#7A2540', stroke(NOCHE, 3)), P('M112.500 149Q120 143 127.500 149Q125 156 120 156T112.500 149Z', '#FF7A9A'), P('M105 134C107 126 114 124 120 124C126 124 133 126 135 134C130 139 124 141 120 145C116 141 110 139 105 134Z', gPico, stroke(PICO_B, 2.6))]),
            en('surprised', [E(120, 146, 7.5, 9.5, '#7A2540', stroke(NOCHE, 3)), P('M108 134C109 126 115 124 120 124C125 124 131 126 132 134C128 137 123 138 120 142C117 138 112 137 108 134Z', gPico, stroke(PICO_B, 2.6))]),
          ]),
          junta('ol-gafas', [
            P('M70 110L57 104M170 110L183 104', null, stroke(MONTURA, 5.4)), P('M115 108Q120 103 125 108', null, stroke(MONTURA, 5.4)), [94, 146].map(aro),
            en('point think', [spark(164, 94, 9)], { class: 'ol-brillo' }),
          ]),
          alt('lm-brow-soft', [P('M78 87Q88 78 101 80M162 87Q152 78 139 80', null, stroke(BORDE, 4.6))]),
          alt('lm-brow-think', [P('M134 76Q146 68 160 76', null, stroke(BORDE, 4.6)), P('M80 86Q91 81 104 85', null, stroke(BORDE, 4.6))]),
          alt('lm-brow-wow', [P('M78 78Q90 68 102 75M162 78Q150 68 138 75', null, stroke(BORDE, 4.6))]),
          sitioGorro(),
        ]),
        en('think', ala(1)),        // la que coloca las gafas, por delante de la cara
      ])]),
      efectos({
        salta: [[hojita(26, 8), 14, 84], [spark(0, 0, 11), 226, 66], [hojita(20, 6.5, ORO), 30, 34], [hojita(23, 7), 232, 140], [spark(0, 0, 6), 16, 150]],
        confeti: (i, c) => (i % 2 ? null : hojita(15, 5, i % 4 ? c : gHoja)),
        mueve: { piensa: [8, -10], duerme: [20, -16], guau: [-30, 4], rayas: [16, 6], suave: [18, -44] },
      }),
    ];
  },
};
