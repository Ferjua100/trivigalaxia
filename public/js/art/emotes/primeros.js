// TriviGalaxia · Arte — los EMOTES que faltaban para salir. Los tiene todo el mundo desde el primer día. Movimientos, en /css/emotes.css.
import { g, P, C, E, R, f, stroke, defs, starD, spark, en, sombra, rotulo, estrella, gota, nube, corazon, brazo, guia, lienzo, NOCHE, ORO, ORO_B } from './kit.js';

const CORAL = ['#FF7263', '#8A1F3A', '#FFD9CB'];
const PELO = '#9DB3E3', PELO_B = '#3B477F', TRAJE = '#F4F6FF', TRAJE_B = '#56639B';
const golpe = (d, color = '#FFFFFF') => rotulo(d, color, 4.6);
/** Los ojos grandes de los guías, centrados en (0, 0): para cuando un emote los mueve por su cuenta. */
const pupila = (tinta) => [E(0, 0, 14.5, 17.5, tinta), C(-4.500, -6.500, 5.4, '#FFFFFF'), C(5, 7, 2.6, '#FFFFFF')];
const tintaOjo = (d) => d.lin([[0, '#141A48'], [0.55, '#2B3A9C'], [1, '#5B7BFF']]);

/** Cometa rompe la pantalla, saluda con las dos patas y, al irse, tapa el agujero con una tirita. */
export async function hola() {
  const d = defs(), c = await guia('cometa', 'cheer', { quita: ['co-cola', 'co-piernaL', 'co-piernaR', 'armL', 'armR'] });
  // el agujero: un borde roto a trozos desiguales y sus picos de papel doblados hacia fuera [grados, radio del borde, radio de la punta]
  const roto = [[-100, 100, 118], [-66, 106, 130], [-34, 102, 128], [0, 107, 126], [30, 102, 134], [66, 104, 120], [104, 101, 124], [138, 106, 134], [172, 102, 124], [206, 108, 132], [236, 102, 126]];
  const pol = (gr, r) => [Math.cos(gr * Math.PI / 180) * r, Math.sin(gr * Math.PI / 180) * r * 0.95], punto = ([x, y]) => `${f(x)} ${f(y)}`;
  const pico = (i) => {
    const [a, ra, rp] = roto[i], [b0, rb] = roto[(i + 1) % roto.length], b = b0 < a ? b0 + 360 : b0, A = pol(a, ra), B = pol(b, rb), T = pol(a + (b - a) * (0.36 + (i % 3) * 0.16), rp), M = [A[0] * 0.5 + B[0] * 0.5, A[1] * 0.5 + B[1] * 0.5];
    return [P(`M${punto(A)}L${punto(T)}L${punto(B)}Z`, '#FFFFFF', stroke(TRAJE_B, 3.4)), P(`M${punto(M)}L${punto(T)}L${punto(B)}Z`, '#C3D0F4')];
  };
  const picos = roto.map((_, i) => i), abajo = [4, 5, 6, 7];
  const boca = P(`M${roto.map(([a, r]) => punto(pol(a, r))).join('L')}Z`, d.rad([[0, '#5A4AC8'], [0.6, '#2A2078'], [1, '#110D3C']], 0.5, 0.42, 0.6), stroke(TRAJE_B, 3.4));
  const redondos = [[0, 5, 17], [-14.500, -7, 8], [-5.500, -15, 8.500], [6, -15, 8.500], [15, -7, 8]];
  const pata = () => [redondos.map(([x, y, r]) => C(x, y, r + 3.2, PELO_B)), redondos.map(([x, y, r]) => C(x, y, r, '#B9CBF2')), P('M0 15C-9 16-12 8-7 4C-4 0 4 0 7 4C12 8 9 16 0 15Z', '#FF9DAE'), [[-14, -7], [-5.500, -15], [6, -15], [14.500, -7]].map(([x, y]) => E(x, y, 3.6, 4.2, '#FF9DAE'))];
  const saluda = (l) => g(l > 0 ? { transform: 'translate(240 0) scale(-1 1)' } : null, [
    brazo('M82 183Q58 189 42 175', TRAJE, TRAJE_B, '#FFFFFF', 18),
    en(42, 175, `ho-saluda ho-saluda${l > 0 ? 'R' : 'L'}`, [brazo('M0 0L-8-34', TRAJE, TRAJE_B, '#FFFFFF', 18), P('M-22-35L4-41', null, stroke('#A8480F', 15)), P('M-22-35L4-41', null, stroke('#FF9A3D', 8.4)), g({ transform: 'translate(-13 -66) rotate(-10) scale(1.24)' }, pata())]),
  ]);
  const tirita = [R(-30, -11.500, 60, 23, 11.500, '#FFD9B8', stroke('#A86A3E', 3.2)), R(-11, -11, 22, 22, 2, '#F2A97E'), [[-5, -5], [5, -5], [-5, 5], [5, 5], [-21, 0], [21, 0]].map(([x, y]) => C(x, y, 2, '#FFF3E4'))];
  return lienzo('hola', d, [
    en(120, 133, 'ho-boca', [picos.map(pico), boca, [[-58, -40, 5], [52, -56, 4], [66, 8, 4]].map(([x, y, r]) => P(starD(x, y, r, r * 0.45), '#FFFFFF', { opacity: 0.8 }))]),
    g({ class: 'ho-sale' }, [g({ transform: 'translate(120 167) scale(.95) translate(-120 -156)' }, [c])]),
    en(120, 133, 'ho-boca', abajo.map(pico)),
    g({ class: 'ho-sale' }, [saluda(-1), saluda(1)]),
    en(18, 62, 'ho-hola', golpe('M-14 8L-24 1M-3 0L-8-12M10-2L11-15', ORO)), en(222, 62, 'ho-hola ho-hola2', golpe('M14 8L24 1M3 0L8-12M-10-2L-11-15', ORO)),
    en(120, 133, 'ho-raja', rotulo('M0 0L-18-10L-26-30L-46-38M4 2L24-8L30-28L50-36M0 4L-8 26L-30 36M6 6L18 26L42 32', '#FFFFFF', 3.4)),
    [[-88, -66], [82, -84], [-104, 14], [106, 4], [-40, -112], [48, -116]].map(([x, y], i) => en(120, 133, 'ho-trozo', P(i % 2 ? 'M-9-6L7-9L4 9Z' : 'M-8 7L-3-10L10 4Z', i % 3 ? '#FFFFFF' : '#C3D0F4', stroke(TRAJE_B, 2.6)), { '--dx': `${x}px`, '--dy': `${y}px` })),
    en(120, 133, 'ho-tirita', tirita, { r: -24, s: 1.55 }),
  ], '¡Hola, hola!');
}

/** A Tuerca se le salen los ojos con muelles. Vuelven con un «boing»: primero uno… y el otro, tarde. */
export async function ostras() {
  const d = defs(), t = await guia('tuerca', 'surprised', { quita: ['eyes', 'brow-wow', 'tu-boca-o', 'tu-luz'] }), cara = t.querySelector('.lm-look');
  const gOjo = tintaOjo(d), gBola = d.rad([[0, '#FFFFFF'], [0.62, '#F3F7FF'], [1, '#AEBEEA']], 0.4, 0.32, 0.75);
  // el muelle, de abajo arriba: una vuelta detrás de otra
  const muelle = (largo, n) => {
    const pt = (i) => { const a = i * Math.PI / 4; return [14 * Math.sin(a), 4 - (largo + 4) * i / (8 * n) - 6 * (1 - Math.cos(a))]; };
    let p = `M${pt(0).map(f).join(' ')}`; for (let i = 1; i < 8 * n; i++) { const [x, y] = pt(i), [u, v] = pt(i + 1); p += `Q${f(x)} ${f(y)} ${f((x + u) / 2)} ${f((y + v) / 2)}`; }
    return [P(p, null, stroke(NOCHE, 10)), P(p, null, stroke('#AFC0EA', 5.2)), P(p, null, stroke('#FFFFFF', 2, { transform: 'translate(-1 -1)' }))];
  };
  const ojo = (l, x, largo, n) => en(x, 106, `os-eje os-eje${l}`, [g({ class: `os-muelle os-muelle${l}` }, muelle(largo, n)), g({ class: `os-bola os-bola${l}` }, [C(0, 0, 33, gBola, stroke(NOCHE, 4.4)), P('M-22-11Q-18-21-8-25', null, stroke('#FFFFFF', 3.6)), g({ transform: 'scale(1.16)' }, pupila(gOjo))])]);
  cara.append(
    ...[['L', 97], ['R', 143]].flatMap(([l, x]) => [en(x, 106, `os-dentro os-dentro${l}`, pupila(gOjo)), en(x, 106, `os-hueco os-hueco${l}`, E(0, 0, 13, 10.5, NOCHE))]),
    en(120, 129, 'os-boca', [E(0, 0, 14, 13, '#7A2540', stroke(NOCHE, 3.6)), E(0, 6.5, 8.5, 4.5, '#FF7A9A')]), en(120, 128, 'os-risa', P('M-11-3Q0 8 11-3', null, stroke(NOCHE, 4.4))),
  );
  t.querySelector('.gu-cabeza').append(ojo('L', 97, 84, 4), ojo('R', 143, 106, 5));
  return lienzo('ostras', d, [
    sombra(120, 44, 246, 'os-sombra'),
    g({ transform: 'translate(120 242) scale(.86) translate(-120 -236)' }, [g({ class: 'os-cuerpo' }, [t])]),
  ], 'A Tuerca se le salen los ojos');
}

/** Olmo piensa tanto que se come la pluma sin enterarse: le salen engranajes, se atascan y le entra hipo. */
export async function pienso() {
  const d = defs(), o = await guia('olmo', 'think', { quita: ['ol-brillo'] }), cabeza = o.querySelector('.gu-cabeza'), pico = o.querySelector('.lm-eyes').nextElementSibling;
  const rueda = (n, color, borde, luz, giro) => {
    const m = 7.6, rp = n * m / 2, paso = 2 * Math.PI / n, pt = (r, a) => `${f(Math.cos(a) * r)} ${f(Math.sin(a) * r)}`; let p = '';
    for (let i = 0; i < n; i++) { const a = i * paso + giro * Math.PI / 180; p += `${i ? 'L' : 'M'}${pt(rp - 4, a - paso * 0.3)}L${pt(rp + 3.8, a - paso * 0.17)}L${pt(rp + 3.8, a + paso * 0.17)}L${pt(rp - 4, a + paso * 0.3)}`; }
    return [P(`${p}Z`, color, stroke(borde, 3.8)), C(0, 0, rp * 0.62, null, stroke(luz, 3.4, { opacity: 0.8 })), C(0, 0, rp * 0.32, NOCHE, stroke(borde, 3.4))];
  };
  const sale = (i, x, y, kids) => en(x, y, `pe-sale pe-sale${i}`, [g({ class: `pe-rueda pe-rueda${i}` }, kids)]);
  cabeza.prepend(sale(1, 111, 22, rueda(10, '#FFC93C', '#955800', '#FFF0A8', -32)), sale(2, 165.8, -12.2, rueda(7, '#8FB4FF', '#2F458F', '#E2ECFF', 173.71)), sale(3, 64.4, -17, rueda(6, '#FF8A6B', '#93291F', '#FFD5C4', 70)));
  // la pluma de escribir: la punta en el pico y la cola hacia fuera
  const pluma = [P('M0 0L42 0', null, stroke('#33539C', 8)), P('M30 0C38-15 62-21 100-13C95-8 92-6 88-4L99-1C92 6 84 8 78 8L84 13C62 19 40 15 30 0Z', '#EAF3FF', stroke('#33539C', 3.4)), P('M34 0Q60 3 88-6M52 0L44-8M66 0L60-11M60 2L54 10M74 0L68 9', null, stroke('#7FA4E8', 2.6)), P('M0 0L40 0', null, stroke('#FFFFFF', 3))];
  // el ala, la pluma y el pico van por delante de la cara, en ese orden: así se ve que la está mordiendo
  const abierto = [E(120, 146, 8, 10, '#7A2540', stroke(NOCHE, 3)), E(120, 151, 5, 3.6, '#FF7A9A'), P('M107 134C108 126 115 123 120 123C125 123 132 126 133 134C129 137 123 138 120 142C117 138 111 137 107 134Z', '#FFB938', stroke('#A8600E', 2.6))];
  const plumon = [P('M0 14Q-2 4 0-12', null, stroke('#33539C', 6)), P('M0 10C-10 8-12-6 0-18C12-6 10 8 0 10Z', '#EAF3FF', stroke('#33539C', 3)), P('M0 12V-8M0 3L-5-2M0 3L5-2', null, stroke('#7FA4E8', 2.2))];
  o.querySelector('.lm-move').append(g({ class: 'gu-cabeza' }, [
    en(122, 141, 'pe-pluma', pluma, { r: 14, s: 1.12 }), g({ class: 'pe-pico' }, [pico]), g({ class: 'pe-abre' }, abierto),
    [0, 1, 2].map((i) => en(134, 143, `pe-miga pe-miga${i}`, P('M-9 0Q-1-9 9-2Q2 6-9 0Z', '#EAF3FF', stroke('#33539C', 2.6)), { '--dx': `${[24, 46, 30][i]}px`, '--dy': `${[-14, 6, 30][i]}px` })),
    en(120, 146, 'pe-plumon', plumon),
  ]));
  return lienzo('pienso', d, [
    sombra(120, 46, 246),
    g({ transform: 'translate(120 244) scale(.84) translate(-120 -236)' }, [g({ class: 'pe-cuerpo' }, [o])]),
    g({ class: 'pe-humo' }, [en(46, 48, 'e-puf', nube(11)), en(194, 58, 'e-puf', nube(10), { '--r': '-.25s' })]),
    en(208, 132, 'pe-hip', rotulo('M-22-9V9M-22 0H-11M-11-9V9M-1-9V9M9 9V-9H15Q22-9 22-3.500T15 2H9', ORO, 5), { r: 10, s: 1.2 }),
  ], 'Olmo se lo está pensando');
}

const LLAMA = 'M0 53C-30 37-59 21-60-6C-60-16-58-23-61-34C-52-30-47-25-44-18C-45-30-41-41-31-49C-30-40-26-34-19-31C-18-42-9-52 4-58C3-47 8-39 16-33C23-36 27-42 28-50C38-41 43-32 43-20C49-23 54-28 58-35C62-23 61-14 60-5C57 21 30 37 0 53Z';
/** Brasa sopla un corazón de fuego, lo achucha, se le va de tamaño y ¡pum!: corazoncitos para todos. */
export async function encanta() {
  const d = defs(), b = await guia('brasa', 'cheer', { quita: ['br-brota'] }), mira = b.querySelector('.lm-look');
  const gFuego = d.rad([[0, '#FFF3A6'], [0.55, '#FFC63A'], [1, '#FF8A2A']], 0.5, 0.62, 0.62), gRojo = d.rad([[0, '#FF86A6'], [0.5, '#FF3F74'], [1, '#D3164F']], 0.36, 0.26, 0.85);
  const fuego = [g({ class: 'en-llama' }, [P(LLAMA, gFuego, stroke('#A8430F', 4))]), g({ transform: 'translate(0 8) scale(2.1)' }, [P('M0 15C-9 7-17 1-17-8C-17-16-11-20-6-19C-3-18.500-1-16 0-13C1-16 3-18.500 6-19C11-20 17-16 17-8C17 1 9 7 0 15Z', gRojo, stroke('#9C0F3C', 1.9)), P('M-11.500-6Q-12-12.500-7-14', null, stroke('#FFFFFF', 2.8, { opacity: 0.9 }))])];
  const abraza = (l) => g(l > 0 ? { transform: 'translate(240 0) scale(-1 1)' } : null, [brazo('M76 173Q42 184 62 208', CORAL[0], CORAL[1], CORAL[2], 15.5), C(68, 211, 12.5, CORAL[0], stroke(CORAL[1], 3.2)), P('M62 207Q68 207 72 205M63 214Q68 214 72 212', null, stroke(CORAL[1], 2.4, { opacity: 0.7 }))]);
  // tres caras: la de soplar, la de quererlo mucho (la suya) y la de «ay, que crece»
  const gOjo = tintaOjo(d), ama = g({ class: 'en-ama' }, [...mira.querySelectorAll('.lm-eyes-happy, .lm-m-open')]);
  mira.append(ama,
    g({ class: 'en-sopla' }, [P('M79 98Q92 110 105 98M135 98Q148 110 161 98', null, stroke(NOCHE, 6)), C(78, 140, 15, '#FF9C8C', stroke(CORAL[1], 3)), C(162, 140, 15, '#FF9C8C', stroke(CORAL[1], 3)), E(120, 146, 8, 9, '#7A2540', stroke(NOCHE, 3.4))]),
    g({ class: 'en-guau' }, [en(92, 101, 'en-ojo en-ojoL', pupila(gOjo)), en(148, 101, 'en-ojo en-ojoR', pupila(gOjo)), E(120, 147, 7, 8, '#7A2540', stroke(NOCHE, 3.4))]));
  const cor = (i, s) => corazon(s, ['#FF4F86', '#FFC63A', '#FF9ECD', '#FF8A2A'][i % 4], ['#A81E55', '#A8630A', '#B23A78', '#9C3E08'][i % 4]);
  b.querySelector('.gu-cabeza').append(en(120, 112, 'en-ultimo', cor(0, 0.92)), en(120, 146, 'en-aire', golpe('M-64-22L-46-13M-70 6H-50M-60 32L-44 21M64-22L46-13M70 6H50M60 32L44 21', '#FFFFFF')));
  b.querySelector('.lm-move').append(en(120, 197, 'en-corazon', fuego), g({ class: 'en-abrazo' }, [abraza(-1), abraza(1)]));
  return lienzo('encanta', d, [
    sombra(120, 52, 246),
    g({ transform: 'translate(120 240) scale(.95) translate(-120 -236)' }, [g({ class: 'en-cuerpo' }, [b])]),
    en(120, 178, 'en-pum', [P(starD(0, 0, 122, 66, 12), '#FFC63A', { opacity: 0.6 }), P(starD(0, 0, 86, 48, 12, -75), '#FFF3C4', { opacity: 0.85 })]),
    [[-104, -52], [-72, -118], [-30, -146], [26, -150], [70, -122], [104, -58], [-98, 20], [98, 26], [-52, -76], [54, -80]].map(([x, y], i) => en(120, 178, 'en-lluvia', cor(i, [0.9, 0.62, 0.78][i % 3]), { '--dx': `${x}px`, '--dy': `${y}px`, '--g': `${(i % 2 ? 1 : -1) * (14 + i * 4)}deg` })),
  ], '¡Me encanta!');
}

const TELA = ['#E4DCFF', '#5B49B0', '#FFFFFF'];
/** A Suspiro le pasa un cometa rozando el mechón: se seca la frente, suelta el aire y sale volando como un globo pinchado. */
export async function uf() {
  const d = defs(), s = await guia('suspiro', 'idle', { quita: ['eyes', 'su-atras'] }), mira = s.querySelector('.lm-look'), gOjo = tintaOjo(d);
  mira.querySelectorAll(':scope > g:not([class]), :scope > [class=""]').forEach((n) => n.remove());
  const manga = 'M160 160Q208 148 200 106Q194 74 146 76', dedos = 'M140 78L127 71M140 78L124 80M141 80L129 89';
  mira.append(
    g({ class: 'uf-susto' }, [en(98, 107, 'uf-ojo', pupila(gOjo)), en(142, 107, 'uf-ojo', pupila(gOjo)), P('M84 82Q94 71 107 74M156 82Q146 71 133 74', null, stroke('#6F5FBE', 4.6)), P('M105 135Q110 128 115 134T125 134T135 133', null, stroke(NOCHE, 4))]),
    g({ class: 'uf-alivio' }, [P('M85 105Q98 118 110 105M130 105Q143 118 155 105', null, stroke(NOCHE, 6)), P('M104 131Q112 128 118 133Q116 143 107 141Q101 137 104 131Z', '#7A2540', stroke(NOCHE, 3.2))]),
  );
  s.querySelector('.lm-move').append(g({ class: 'uf-brazo' }, [P(dedos, null, stroke(TELA[1], 15)), P(manga, null, stroke(TELA[1], 21.5)), P(manga, null, stroke(TELA[0], 15)), P(dedos, null, stroke(TELA[0], 8.6)), P('M176 82Q192 90 192 108', null, stroke('#FFFFFF', 3.4, { opacity: 0.8 }))]));
  return lienzo('uf', d, [
    sombra(130, 50, 246, 'uf-sombra'),
    [[86, 60], [170, 34], [206, 140], [76, 190], [54, 92], [116, 60]].map(([x, y], i) => en(x, y, 'uf-puf', nube(8 + i % 3 * 2), { '--n': i })),
    g({ transform: 'translate(131 240) scale(.92) translate(-120 -226)' }, [g({ class: 'uf-cuerpo' }, [s])]),
    [[72, 38, 1.3, 54, 40], [42, 72, 1.05, 78, 14], [100, 14, 0.85, 32, 60]].map(([x, y, k, dx, dy], i) => en(x, y, 'uf-gota', g({ transform: `rotate(${i * 12 - 40})` }, [gota(k)]), { '--dx': `${dx}px`, '--dy': `${dy}px`, '--n': i })),
    en(35, 138, 'uf-soplo', [nube(21), P('M-16-10V1Q-16 9-8.500 9T-1 1V-10M8 9.500V-10H18M8 0H16', null, stroke(NOCHE, 5, { transform: 'translate(-1 1)' }))]),
    en(120, 50, 'uf-cometa', [P('M-92-8Q-50-9-8-6M-112 1H-8M-84 10Q-50 9-8 6', null, stroke('#FF8A2A', 7)), P('M-62-4H-8M-74 4H-8', null, stroke('#FFE08A', 4.4)), estrella(19)]),
  ], '¡Uf, por los pelos!');
}

/** Lumi respira hondo dentro de una burbuja: se hincha, se deshincha… y abre un ojo, a ver si ya. */
export async function calma() {
  const d = defs(), l = await guia('lumi', 'idle', { quita: ['feet', 'eyes', 'armL-pose', 'armR-pose'], pon: ['m-o'] }), mira = l.querySelector('.lm-look');
  const tubo = (dd) => brazo(dd, '#7CF5C4', '#14806F', '#E3FFF4');
  l.querySelector('.lm-move').append(g({ class: 'ca-piernas' }, [tubo('M166 196Q150 220 104 215'), tubo('M74 196Q90 220 136 215'), [94, 146].map((x) => [E(x, 212, 15.5, 11, '#A9FBDC', stroke('#14806F', 3)), P(`M${x - 7} 207Q${x - 3} 204 ${x + 2} 204.500`, null, stroke('#FFFFFF', 3, { opacity: 0.85 }))])]), g({ class: 'ca-brazoL' }, tubo('M70 164Q42 178 60 200')), g({ class: 'ca-brazoR' }, tubo('M170 164Q198 178 180 200')));
  const parpado = (x) => P(`M${x - 12} 140Q${x} 152 ${x + 12} 140`, null, stroke(NOCHE, 5.6));
  mira.append(parpado(96), g({ class: 'ca-duerme' }, [parpado(144)]), g({ class: 'ca-mira' }, [en(145, 141, 'ca-ojo', pupila(tintaOjo(d)))]));
  const cristal = d.rad([[0, '#FFFFFF', 0], [0.7, '#D6F6FF', 0.1], [0.9, '#8FDCFF', 0.34], [1, '#E9FBFF', 0.75]], 0.5, 0.5, 0.5);
  return lienzo('calma', d, [
    sombra(120, 46, 252, 'ca-sombra'),
    g({ class: 'ca-flota' }, [
      en(120, 128, 'ca-halo', C(0, 0, 122, d.rad([[0, '#7CF5C4', 0.5], [0.7, '#7CF5C4', 0.22], [1, '#7CF5C4', 0]], 0.5, 0.5, 0.5))),
      en(120, 214, 'ca-lumi', g({ transform: 'scale(.86) translate(-120 -218)' }, [l])),
      en(97, 172, 'ca-pompa', [C(0, 0, 11, '#CDF3FF', stroke('#3E8FCB', 2.6)), P('M-5-1.500Q-3.500-4-2-1.500M2-1.500Q3.500-4 5-1.500M-3 3.500Q0 6.500 3 3.500', null, stroke(NOCHE, 2)), P('M-7-5Q-5-8-2-8.500', null, stroke('#FFFFFF', 2.4))]),
      en(120, 128, 'ca-burbuja', [C(0, 0, 112, cristal, stroke('#3E8FCB', 3)), P('M-92-38A100 100 0 0 1-44-89', null, stroke('#FFFFFF', 9, { opacity: 0.95 })), C(-26, -96, 4.6, '#FFFFFF'), P('M97 22A100 100 0 0 1 60 80', null, stroke('#FFFFFF', 6, { opacity: 0.8 })), P('M-97 20A99 99 0 0 0-70 70', null, stroke('#FF9ECD', 6, { opacity: 0.7 })), P('M52-85A100 100 0 0 1 88-47', null, stroke(ORO, 6, { opacity: 0.7 }))]),
      [[-92, -8], [-64, -66], [2, -96], [70, -60], [93, -4], [66, 62], [-68, 60]].map(([x, y], i) => en(120, 134, 'ca-mota', i % 2 ? spark(0, 0, 8) : C(0, 0, 3.6, '#FFFFFF', stroke('#8FDCFF', 1.6)), { '--dx': `${x}px`, '--dy': `${y}px` })),
      en(36, 96, 'ca-plop', golpe('M-10-2L-18-6M-5-10L-9-18M-10 7L-18 10', '#FFFFFF')),
    ]),
  ], 'Con calma');
}
