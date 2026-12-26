// TriviGalaxia · Arte — EMOTES de cada juego: ajedrez, La Última Carta, crucigramas, campaña, El Gran Viaje, escalera y deberes. Movimientos, en /css/emotes.css.
import { g, P, C, E, R, f, stroke, defs, starD, spark, en, vars, sombra, rotulo, estrella, gota, nube, corazon, ojito, mofletes, brazo, guia, lienzo, mix, NOCHE, ORO, ORO_B, AGUA, PAPELES } from './kit.js';

/* las mismas siluetas que las piezas del tablero (art/clasicos/ajedrez.js), en 100 × 100 */
const PIE = 'M27 82Q50 87 73 82L79 87Q82 93 76 93.500H24Q18 93 21 87Z', bola = (x, y, r) => `M${x - r} ${y}A${r} ${r} 0 1 0 ${x + r} ${y}A${r} ${r} 0 1 0 ${x - r} ${y}Z`;
const aro = (y, w, h = 7) => `M${50 - w} ${y}Q${50 - w} ${y - h / 2} ${50 - w + h / 2} ${y - h / 2}H${50 + w - h / 2}Q${50 + w} ${y - h / 2} ${50 + w} ${y}Q${50 + w} ${y + h / 2} ${50 + w - h / 2} ${y + h / 2}H${50 - w + h / 2}Q${50 - w} ${y + h / 2} ${50 - w} ${y}Z`;
const PEON = ['M43 50Q43 68 29 80Q50 88 71 80Q57 68 57 50Z', PIE, bola(50, 34, 14.5), aro(52, 17)];
const pieza = (sil, fill, edge = '#4A2A12') => [sil.map((dd) => P(dd, edge, stroke(edge, 4.2))), sil.map((dd) => P(dd, fill, stroke(edge, 1)))];
const marfil = (d) => d.lin([[0.02, '#FFF3DA'], [0.26, '#FFFFFF'], [0.5, '#FFF3DA'], [1, '#DDB57C']], 20, 30, 82, 44, true);

/** ¡Ay, mi rey!: se marea y se tambalea; dos peones lo empujan para que no se caiga, y la corona salta y vuelve a caer torcida. */
export async function jaque() {
  const d = defs(), gM = marfil(d), gO = d.lin([[0, '#FFF0A0'], [0.45, '#FFD23F'], [1, '#F09A12']]), B = '#4A2A12', OB = '#8A5200';
  const CUERPO = 'M34 44Q36 66 20 80Q50 90 80 80Q64 66 66 44Z', manga = (dd) => [P(dd, null, stroke(B, 9)), P(dd, null, stroke('#FFF3DA', 4.6))], guante = (x, y) => C(x, y, 5.8, '#FFFFFF', stroke(B, 2.4));
  const corona = [P('M-23 9L-29-14L-12-3L0-22L12-3L29-14L23 9Q0 15-23 9Z', gO, stroke(OB, 3)), P('M-22 3Q0 9 22 3', null, stroke('#C97A08', 2.6)), C(0, 3, 3.6, '#EE3F5F', stroke(OB, 1.4)), C(-14, 1.5, 2.4, '#4CC9F0'), C(14, 1.5, 2.4, '#4CC9F0'), C(-29, -14, 3.6, gO, stroke(OB, 2)), C(29, -14, 3.6, gO, stroke(OB, 2)), P('M-2.500-37H2.500V-32H7.500V-27H2.500V-21H-2.500V-27H-7.500V-32H-2.500Z', gO, stroke(OB, 2.4))];
  const espiral = (x) => en(x, 33, 'ja-ojo', [C(0, 0, 8.2, '#FFFFFF', stroke(B, 2.2)), P('M0 0Q2.500-2.500 3.500 .5T-1 4.500T-5-1T1.500-6', null, stroke(NOCHE, 2.2))]);
  const rey = [
    pieza([CUERPO, PIE], gM), P('M28 78Q50 84 72 78', null, stroke('#C9A36A', 2.6)), pieza([aro(56, 21)], '#E5384F', B),
    P('M20 26Q20 8 50 8T80 26Q82 50 50 52T20 26Z', B, stroke(B, 4.2)), P('M20 26Q20 8 50 8T80 26Q82 50 50 52T20 26Z', gM), P('M27 26Q28 15 40 13', null, stroke('#FFFFFF', 3.4)),
    mofletes(50, 42, 21, 3.6), espiral(38), espiral(62), P('M28 22L38 20M72 22L62 20', null, stroke(B, 2.6)), g({ class: 'ja-boca' }, [P('M42 44Q45 40.500 48 44T54 44T59 43', null, stroke(NOCHE, 2.8))]),
    g({ class: 'ja-manoL' }, [manga('M34 62Q18 58 13 44'), guante(12, 42)]), g({ class: 'ja-manoR' }, [manga('M66 62Q82 58 87 44'), guante(88, 42)]),
    en(50, 10, 'ja-corona', corona)];
  // el de la izquierda empuja hacia la derecha; el otro, al revés
  const peon = (cls, x, l) => g({ transform: `translate(${x} 240) scale(${l} 1)` }, [g({ class: `ja-peon ${cls}` }, [g({ transform: 'scale(.94) translate(-50 -94)' }, [pieza(PEON, gM), P('M41 29Q43 24 48 23', null, stroke('#FFFFFF', 3)),
    mofletes(52, 40, 9, 2.4), P('M43 31L49 34.500L43 37M61 31L55 34.500L61 37', null, stroke(NOCHE, 2.5)), P('M47 43H57M50 42V44.500M54 42V44.500', null, stroke(NOCHE, 2)), [['M57 60Q68 60 78 50', 80, 48], ['M58 66Q70 70 80 64', 82, 63]].map(([dd, gx, gy]) => [manga(dd), guante(gx, gy)])])])]);
  return lienzo('jaque', d, [
    sombra(120, 96, 243, 'ja-sombra'),
    en(120, 238, 'ja-rey', [g({ transform: 'scale(1.72) translate(-50 -90)' }, rey)]),
    peon('ja-peonL', 34, 1), peon('ja-peonR', 206, -1),
    [[24, 130, 0], [216, 130, -1]].map(([x, y, i]) => en(x, y, 'ja-sudor', gota(0.8), { '--r': `${i}s`, '--x': `${i ? 16 : -16}px` })),
    en(120, 60, 'ja-mareo', [0, 1, 2].map((i) => en(0, 0, `ja-astro ja-astro${i}`, estrella(10, i === 1 ? '#FFFFFF' : ORO)))),
  ], 'Dos peones sujetan al rey, que está mareado');
}

/** ¡Me ha caído el +4!: la carta cae encima de Tinta, que saca bandera blanca. */
export async function mascuatro() {
  const d = defs(), t = await guia('tinta', 'surprised'), gN = d.lin([[0, '#4A4480'], [0.5, '#1E1A3E'], [1, '#0E0B24']], 0, 0, 0.6, 1);
  t.querySelector('path[d^="M18 234"]').parentNode.remove();   // sin la tinta del susto
  const palos = [['#E22B33', 'M0-8L8.500 7H-8.500Z'], ['#FFC41F', 'M-7.500 0A7.500 7.500 0 1 0 7.500 0A7.500 7.500 0 1 0-7.500 0Z'], ['#1FA24D', 'M-7-7H7V7H-7Z'], ['#1F66E5', 'M0-9L8 0L0 9L-8 0Z']];
  const mas4 = 'M-42-4V32M-60 14H-24M22-32L-6 14H40M22-10V36', marca = (x, y, r) => g({ transform: `translate(${x} ${y}) rotate(${r}) scale(.3)` }, [P(mas4, null, stroke('#FFFFFF', 15))]);
  const cartaDe = (c, b, i) => [R(-50, -152, 100, 152, 13, '#FFFFFF', stroke('#8C93B8', 2.6)), R(-42, -144, 84, 136, 8, c, stroke(b, 2)), g({ transform: 'translate(0 -76) scale(2.7)' }, [P(palos[i][1], '#FFFFFF')]), g({ transform: 'translate(-28 -128)' }, [P(palos[i][1], '#FFFFFF')])];
  const carta = [
    g({ transform: 'translate(-34 -14) rotate(-19)' }, cartaDe('#E22B33', '#8E1119', 0)), g({ transform: 'translate(34 -14) rotate(19)' }, cartaDe('#1F66E5', '#123E93', 3)),
    R(-62, -186, 124, 186, 16, '#FFFFFF', stroke('#8C93B8', 2.8)), R(-51, -175, 102, 164, 9, gN),
    g({ transform: 'translate(4 -108) scale(.84)' }, [P(mas4, null, stroke('#0A0820', 26)), P(mas4, null, stroke('#FFFFFF', 15))]),
    marca(-30, -157, 0), marca(30, -29, 180),
    palos.map(([c, dd], i) => g({ transform: `translate(${(i - 1.5) * 23} -54)` }, [R(-10, -10, 20, 20, 5.500, c, { stroke: '#FFFFFF', 'stroke-width': 2.4 }), g({ transform: 'scale(.66)' }, [P(dd, '#FFFFFF')])]))];
  const bandera = [P('M0 0V-66', null, stroke('#6E3A1C', 8)), P('M0 0V-66', null, stroke('#E9B26C', 3.6)), g({ class: 'ma-tela' }, [P('M2-66Q18-76 32-66T60-66V-36Q46-28 32-36T2-36Z', '#FFFFFF', stroke('#7D8AC9', 3.2)), P('M14-58Q24-62 34-56', null, stroke('#DCE4FF', 3.4))])];
  const dolor = (l) => P(l < 0 ? 'M-9-8L5 0L-9 8' : 'M9-8L-5 0L9 8', null, stroke(NOCHE, 6.4));
  t.querySelector('.lm-look').append(g({ class: 'ma-ay' }, [E(93, 116, 19, 21, '#A77BF0'), E(147, 116, 19, 21, '#A77BF0'), g({ transform: 'translate(95 117)' }, [dolor(-1)]), g({ transform: 'translate(145 117)' }, [dolor(1)])]));
  return lienzo('mascuatro', d, g({ transform: 'translate(15.6 30.1) scale(.87)' }, [   // todo un poco más pequeño: el abanico, la bandera y los brazos caben enteros
    en(120, 241, 'ma-sombra', E(0, 0, 100, 8, '#0B1030', { opacity: 0.28 })),
    en(196, 214, 'ma-bandera', bandera, { r: 14 }),
    g({ class: 'ma-aplasta' }, [t]),
    en(120, 184, 'ma-carta', carta), 
    en(28, 176, 'ma-golpe', rotulo('M-4-12L-20-24M-10 2H-30M0-24L-8-40', ORO, 4.6)), en(212, 176, 'ma-golpe', rotulo('M4-12L20-24M10 2H30M0-24L8-40', ORO, 4.6)),
    en(40, 232, 'ma-polvo', nube(13), { '--x': '-22px' }), en(200, 232, 'ma-polvo', nube(13), { '--x': '22px' }),
  ]), 'A Tinta le cae encima un más cuatro');
}

/** ¡Echo humo!: el lápiz del crucigrama escribe tan deprisa que se pone al rojo. */
export async function lapiz() {
  const d = defs(), gA = d.lin([[0, '#FFE58A'], [0.45, '#FFC52E'], [1, '#EE9410']], 0, 0, 1, 0), gRojo = d.lin([[0, '#FF3B2F', 0], [0.45, '#FF3B2F', 0.35], [1, '#FF2A1F', 0.95]]);
  const B = '#7A4300', CUERPO = 'M-29-112H29V38H-29Z', PUNTA = 'M-29 38Q-19 30-10 38Q0 30 10 38Q19 30 29 38L5 90Q0 96-5 90Z';
  const cuerpo = [
    P('M-29-126V-136Q-29-152 0-152T29-136V-126Z', d.lin([[0, '#FFB3C7'], [1, '#F0648C']]), stroke('#99294F', 3.4)), P('M-18-138Q-14-144-4-145', null, stroke('#FFFFFF', 3.4, { opacity: 0.8 })),
    R(-31, -128, 62, 20, 4, '#DDE4F5', stroke('#5C6890', 3.4)), P('M-31-118H31', null, stroke('#5C6890', 2.6)),
    P(CUERPO, gA, stroke(B, 3.4)), P('M-10-108V34M11-108V34', null, stroke('#D98400', 2.4, { opacity: 0.6 })), P('M-20-98V22', null, stroke('#FFFFFF', 4.6, { opacity: 0.65 })),
    P(PUNTA, '#FFE2B8', stroke(B, 3.4)), P('M-9.500 78Q0 72 9.500 78L5 90Q0 96-5 90Z', '#4C5BD0', stroke(NOCHE, 2.6)),
    g({ class: 'la-rojo' }, [P(`${CUERPO}${PUNTA}`, gRojo)]),
    C(0, 86, 26, d.rad([[0, '#FFE98A', 0.95], [0.45, '#FF8A3D', 0.5], [1, '#FF5A2A', 0]], 0.5, 0.5, 0.5), { class: 'la-ascua' }),
    mofletes(0, -28, 20, 6), ojito(-13, -44, 8, 10), ojito(13, -44, 8, 10), P('M-25-62L-8-56M25-62L8-56', null, stroke(B, 5)), P('M-12-22Q-7-28-2-23T8-23T14-26', null, stroke(NOCHE, 4)),
  ];
  const celdas = [[0, 0, 'S'], [1, 0, 'O'], [2, 0, 'L'], [3, 0, ''], [4, 0, ''], [2, 1, ''], [2, -1, '']], trazo = { S: 'M6-6Q4-9 0-9Q-6-9-6-4.500Q-6 0 0 0Q6 0 6 4.500Q6 9 0 9Q-4 9-6 6', O: 'M0-8A7 8 0 1 0 .1-8', L: 'M-5-8V8H6' };
  return lienzo('lapiz', d, [
    sombra(112, 92, 246),
    g({ transform: 'translate(44 206) skewX(-14) scale(1.12)' }, [celdas.map(([x, y]) => R(x * 33 - 16.5, y * 27 - 13.5, 33, 27, 3, '#FFFFFF', stroke('#4C5BD0', 3))), celdas.slice(0, 3).map(([x, , l], i) => en(x * 33, 0, `la-letra la-letra${i}`, P(trazo[l], null, stroke('#4C5BD0', 4))))]),
    g({ class: 'la-mano' }, [en(160, 124, 'la-lapiz', [g({ transform: 'rotate(26) scale(.8)' }, cuerpo)])]),
    [[98, 176, 11, 0], [156, 182, 13, -0.5], [76, 190, 9, -1]].map(([x, y, r, t], i) => en(x, y, 'la-humo', nube(r, '#EDEBF7'), { '--r': `${t}s`, '--x': `${(i - 1) * -16}px` })),
    [[224, 30, 11, -0.3], [196, 14, 9, -0.9]].map(([x, y, r, t]) => en(x, y, 'la-humo la-pitido', nube(r, '#FFFFFF'), { '--r': `${t}s`, '--x': '14px' })),
    en(98, 74, 'la-sudor', gota(0.95)), en(222, 92, 'la-sudor', gota(0.8), { '--r': '-.5s' }),
    [[118, 208], [96, 214], [140, 214]].map(([x, y], i) => en(x, y, 'la-chispa', spark(0, 0, 8, ORO), { '--dx': `${(i - 1) * 30}px`, '--r': `${-i * 0.13}s` })),
  ], 'El lápiz echa humo');
}

/** ¡Despegamos!: tiembla, sale disparada por arriba y vuelve en paracaídas. */
export async function despegue() {
  const { rocketEl } = await import('../scenes.js'), d = defs(), nave = rocketEl({ flame: false });
  const llama = [P('M-20 0Q-36 40 0 72Q36 40 20 0Q0 9-20 0Z', d.lin([[0, '#FFC93C'], [1, '#FF5D2E']]), stroke('#C2410C', 3.4)), P('M-12 3Q-20 28 0 48Q20 28 12 3Q0 8-12 3Z', ORO), P('M-6 5Q-9 18 0 28Q9 18 6 5Z', '#FFFFFF')];
  const paras = [P('M-74 0C-70-54-30-74 0-74S70-54 74 0Q50-15 25 0Q0-15-25 0Q-50-15-74 0Z', '#FF7E9D', stroke('#99294F', 3.6)), P('M-25 0C-24-46-12-74 0-74C12-74 24-46 25 0Q0-15-25 0Z', '#FFF4D9', stroke('#99294F', 2.8)), P('M-72 1L-8 58M-25 1L-4 58M25 1L4 58M72 1L8 58', null, stroke('#FFFFFF', 2.6)), P('M-60-22Q-50-50-26-62', null, stroke('#FFFFFF', 4, { opacity: 0.6 }))];
  return lienzo('despegue', d, [
    [[34, 46, 7], [206, 60, 9], [58, 112, 5], [190, 130, 5]].map(([x, y, r], i) => en(x, y, 'de-astro', estrella(r), { '--r': `${-i * 0.4}s` })),
    en(120, 243, 'de-pista', [E(0, 0, 72, 10, '#7480AE', stroke('#39406E', 3.2)), E(0, -3, 52, 5, '#A9B4D6')]),
    g({ class: 'de-vuela' }, [g({ class: 'de-tiembla' }, [
      en(120, 34, 'de-paracaidas', paras, { s: 0.82 }),
      en(120, 190, 'de-llama', llama),
      g({ transform: 'translate(42 64) scale(.78)' }, [[...nave.children].filter((n) => n.tagName !== 'title')]),
    ])]),
    [[76, 226, 20, -1, 0], [164, 228, 21, 1, -0.25], [104, 238, 23, -0.5, -0.5], [140, 239, 22, 0.5, -0.7], [46, 238, 14, -1.4, -0.35], [196, 238, 15, 1.4, -0.6]].map(([x, y, r, l, t]) => en(x, y, 'de-humo', nube(r), { '--x': `${l * 26}px`, '--r': `${t}s` })),
  ], 'La nave despega');
}

/** Hula-planeta: un planeta con su anillo de aro. */
export async function hula() {
  const d = defs(), gP = d.rad([[0, '#FFD9A0'], [0.45, '#FF9A5C'], [1, '#D9487A']], 0.34, 0.24, 0.86), clip = d.clip(C(0, 0, 66)), gR = d.lin([[0, '#9BF3FF'], [0.5, '#5FD0F5'], [1, '#8E7BFF']], 0, 0, 1, 0), B = '#8A2350';
  const medio = (detras) => { const dd = `M-104 0A104 27 0 0 ${detras ? 1 : 0} 104 0`; return [P(dd, null, stroke('#2F3E9E', 21)), P(dd, null, stroke(gR, 14.5)), P(dd, null, stroke('#FFFFFF', 3, { opacity: 0.75, transform: 'translate(0 -3)' }))]; };
  const mano = (l) => g({ class: l < 0 ? 'hu-manoL' : 'hu-manoR' }, brazo(l < 0 ? 'M-54-28Q-84-40-80-72' : 'M54-28Q84-40 80-72', '#FF9A5C', B, '#FFE6C8', 14));
  const planeta = [mano(-1), mano(1), g({ class: 'hu-pies' }, [P('M-22 58V84M22 58V84', null, stroke(B, 19)), P('M-22 58V84M22 58V84', null, stroke('#F07C5C', 12)), E(-28, 90, 17, 9, '#5FD0F5', stroke('#2F3E9E', 3.2)), E(28, 90, 17, 9, '#5FD0F5', stroke('#2F3E9E', 3.2))]),
    C(0, 0, 66, gP, stroke(B, 3.6)),
    g({ 'clip-path': clip }, [P('M-70-34Q-20-20 70-40V-22Q-10-4-70-18ZM-70 30Q10 44 70 24V40Q0 58-70 46Z', '#FFE1B0', { opacity: 0.55 }), P('M-70 4Q0 18 70 0', null, stroke('#C93A6C', 5, { opacity: 0.35 })), C(8, 8, 62, null, { stroke: '#7A1548', 'stroke-width': 13, opacity: 0.2, transform: 'translate(-12 -14)' })]),
    P('M-46-34Q-36-50-18-55', null, stroke('#FFFFFF', 6, { opacity: 0.75 })), C(-51, -20, 3.4, '#FFFFFF', { opacity: 0.75 }),
    mofletes(0, -2, 34, 7), P('M-32-12Q-21-29-10-12M10-12Q21-29 32-12', null, stroke(NOCHE, 6)), P('M-13-1Q-12 17 0 17T13-1Q0 4-13-1Z', '#7A2540', stroke(NOCHE, 3.2)), P('M-7 11Q0 5 7 11Q4 16 0 16T-7 11Z', '#FF7A9A')];
  return lienzo('hula', d, [
    sombra(120, 52, 243), [[22, 48, 9, 0], [214, 40, 11, -0.5], [28, 208, 7, -0.9], [220, 204, 8, -1.3]].map(([x, y, r, t]) => en(x, y, 'hu-astro', estrella(r), { '--r': `${t}s` })),
    en(120, 158, 'hu-aro', g({ class: 'hu-gira' }, medio(true))),
    en(120, 134, 'hu-cuerpo', planeta),
    en(120, 158, 'hu-aro', g({ class: 'hu-gira' }, [medio(false), g({ class: 'hu-luna' }, [C(0, 0, 11, '#FFF3C4', stroke(ORO_B, 3)), C(-3, -3, 2.4, '#E9C95C'), C(4, 3, 1.8, '#E9C95C')])])),
  ], 'Un planeta baila el hula-hop con su anillo');
}

/** Paso a paso: Cometa sube a saltos una escalera sin fin que se enciende a su paso, y el último salto es doble y con voltereta. */
export async function escalera() {
  const d = defs(), c = await guia('cometa', 'cheer'), W = 58, H = 30, X0 = 78, Y0 = 196;     // el peldaño 0 es donde empieza; cada salto baja la escalera un peldaño
  const TONO = [['#38BDF8', '#0B6FA8'], ['#36D58A', '#0F7A4B'], ['#FFC93C', '#B87500'], ['#FF7EB6', '#A81E55'], ['#B58CFF', '#5B2FB0']];
  const peldano = (i) => {
    const [cl, bo] = TONO[((i % 5) + 5) % 5], x = X0 + i * W, y = Y0 - i * H, alto = 290 - y + 190, en1 = i > 0 && i <= 5;
    const cara = (a, b2, l) => [P(`M${x} ${y + 12}V${y + alto}H${x + W}V${y + 12}Z`, b2), P(`M${x + 0.5} ${y + 9}Q${x + 0.5} ${y} ${x + 9} ${y}H${x + W - 9}Q${x + W - 0.5} ${y} ${x + W - 0.5} ${y + 9}V${y + 15}H${x + 0.5}Z`, a), P(`M${x + 9} ${y + 5.500}H${x + W - 12}`, null, stroke('#FFFFFF', 3.6, { opacity: l }))];
    return [cara(mix(cl, NOCHE, 0.62), mix(bo, NOCHE, 0.7), 0.25), i <= 5 ? g({ class: en1 ? `es-luce es-luce${i}` : null }, [cara(cl, bo, 0.85), g({ transform: `translate(${x + W / 2} ${y + 34})` }, [estrella(9.500, '#FFFFFF', bo)])]) : null, P(`M${x} ${y + alto}V${y + 9}Q${x} ${y} ${x + 9} ${y}H${x + W - 9}Q${x + W} ${y} ${x + W} ${y + 9}V${y + alto}`, null, stroke(NOCHE, 3.4))];
  };
  return lienzo('escalera', d, [
    [[30, 40, 8, 0], [92, 26, 6, -0.7], [26, 112, 5, -1.3]].map(([x, y, r, t]) => en(x, y, 'es-astro', estrella(r), { '--r': `${t}s` })),
    g({ 'clip-path': d.clip(C(120, 130, 129)) }, [g({ class: 'es-escalera' }, [-2, -1, 0, 1, 2, 3, 4, 5, 6, 7, 8].map(peldano))]),      // rematada en redondo: en línea recta parecía cortada
    en(X0 + W / 2, Y0 + 3, 'es-golpe', rotulo('M-34-4L-46-14M34-4L46-14M-30 0', ORO, 4)),
    en(X0 + W / 2, Y0 + 5, 'es-bota', [en(0, -62, 'es-vuelta', [g({ class: 'es-estira' }, [g({ transform: 'scale(.6) translate(-120 -134)' }, [c])])])]),
    [[-46, -52, 0], [-18, -74, 1], [26, -72, 1], [52, -46, 0]].map(([x, y, k]) => en(X0 + W / 2, Y0 - 60, 'es-chispa', k ? estrella(8) : spark(0, 0, 10, '#FFFFFF'), { '--dx': `${x}px`, '--dy': `${y}px` })),
  ], 'Cometa sube la escalera a saltos');
}

/** ¡Deberes hechos!: Olmo sube en el globo de la clase con la libreta llena de aciertos. */
export async function globo() {
  const { globoEl } = await import('../deberes.js'), d = defs(), gl = globoEl({ etapa: 4, c: '#FF7B9C' }), o = await guia('olmo', 'cheer');
  o.querySelectorAll('.lm-armR-pose').forEach((n) => n.remove());
  const libreta = [R(-30, -38, 60, 76, 7, '#5B66D6', stroke(NOCHE, 3.4)), R(-23, -33, 50, 66, 4, '#FFFFFF', stroke('#7D86C9', 2)), P('M-31-22H-25M-31-8H-25M-31 6H-25M-31 20H-25', null, stroke('#DCE4FF', 4)), P('M0-20H18M0 0H18M0 20H18', null, stroke('#B9C2EA', 5)), [-20, 0, 20].map((y, i) => en(-11, y, `gl-ok gl-ok${i}`, P('M-6 0L-2 5L7-6', null, stroke('#1FA24D', 5.4))))];
  const cesta = [P('M-46-20H46L38 28Q0 38-38 28Z', d.lin([[0, '#F0B46A'], [1, '#B0702E']]), stroke('#6B3E12', 3.6)), P('M-44-4Q0 4 44-4M-41 11Q0 20 41 11M-22-18L-18 30M0-18V33M22-18L18 30', null, stroke('#6B3E12', 2.4, { opacity: 0.5 })), P('M-50-21Q0-14 50-21', null, stroke('#6B3E12', 12)), P('M-50-21Q0-14 50-21', null, stroke('#FFD49A', 5.4))];
  return lienzo('globo', d, [
    [[36, 70, 17, 0], [214, 130, 14, -1.6], [28, 206, 13, -2.4]].map(([x, y, r, t]) => en(x, y, 'gl-nube', nube(r, '#FFFFFF', '#A9B6E4'), { '--r': `${t}s` })),
    g({ class: 'gl-sube' }, [
      g({ transform: 'translate(120 158) scale(.78)' }, [...gl.children].filter((n) => n.tagName !== 'title')),
      P('M84 126L79 196M156 126L161 196', null, stroke('#6B3E12', 3.6)),
      g({ transform: 'translate(66 98) scale(.45)' }, [o]), en(120, 212, 'gl-cesta', cesta),
      en(166, 176, 'gl-libreta', libreta, { s: 0.86, r: 10 }),
    ]),
    [[58, 34, 0], [196, 38, -0.6], [212, 210, -1.1]].map(([x, y, t]) => en(x, y, 'gl-brillo', spark(0, 0, 11), { '--r': `${t}s` })),
  ], '¡Deberes hechos!');
}
