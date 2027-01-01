// TriviGalaxia · Arte — Planeta Libros y su guardián.
// Un libro abierto del todo: las hojas se abren en abanico hasta formar una bola, y de arriba asoman un molino, un barquito, una montaña con su cueva
// y un faro. En vez de anillo lleva una cinta de marcar páginas, y sus lunas son gotas de tinta. Su guardián es Tochón, un libro gordísimo: los ojos en
// la tapa, la boca entre las hojas y la cinta por lengua. Si le das, se le escapan letras; si le ganas, se abre por la última página y sale un castillo.
// Lo llaman planetEl y bossEl (planets.js); aquí no se decide nada del juego. Ni portadas ni personajes de nadie: todo está dibujado para el juego.
import { g, P, C, E, R, f, stroke, tint, shade, ink, mix, starD, spark, eye, root, defs } from './core.js';

export const withBook = (pack) => pack.id === 'libros';
const PAPER = '#FFF6E3', METAL = '#FFCB5C', WOOD = '#A9683A';

/** Gota de tinta con la punta hacia arriba, de radio `r`. */
const drop = (x, y, r, color, edge, rot = 0) => g({ transform: `translate(${f(x)} ${f(y)}) rotate(${rot}) scale(${f(r) / 10})` }, [P('M0-17C4-9 10-6 10 1A10 10 0 0 1-10 1C-10-6-4-9 0-17Z', color, stroke(edge, 2.6)), P('M-5.500 1.500A5.500 5.500 0 0 0-1.500 6', null, stroke('#FFFFFF', 2.4, { opacity: 0.75 }))]);
/** Letras sueltas a trazos (nunca forman palabra), de unos 16 de alto y centradas. */
const LETTERS = ['M-6 8L0-8L6 8M-3.500 2.500H3.500', 'M-5-8V8M-5 0L5-8M-4 0L6 8', 'M-5-8H5L-5 8H5', 'M-5 8V-8H1Q6-8 6-3.500T1 1H-5M1 1L6 8', 'M-5 8V-4L5 8V-4M-4-9Q-1-12 1-9.500T5-10', 'M-5-4Q-5-9 0-9T5-4Q5-1 0 1V3M0 8V8.300', 'M5-6Q3-9-1-8.500Q-6-8-5-4.500Q-4-1 0-0.500Q6 0.500 5 4.500Q4 8.500-1 8.300Q-5 8-6 5'];
const letter = (i, x, y, k, rot, color, edge) => g({ transform: `translate(${x} ${y}) rotate(${rot}) scale(${k})` }, [P(LETTERS[i], null, stroke(edge, 7)), P(LETTERS[i], null, stroke(color, 3.4))]);

/**
 * Lo propio del planeta. @returns {{ behind: any, clipped: any, front: any }} detrás de la bola, encima y recortado, y por delante
 */
export function bookPlanet({ cx, cy, rad: r, c0, c1, c2, locked, anim }) {
  const edge = ink(c1, 0.6), paper = locked ? tint(c0, 0.34) : PAPER, line = locked ? shade(c0, 0.12) : '#C9B58F', dull = (c) => (locked ? mix(c, c0, 0.72) : c);
  const o = (w = 2.4) => stroke(edge, w), top = cy - r;
  // las hojas: gajos entre meridianos, crema con renglones y azules
  const at = (deg) => r * Math.sin(deg * Math.PI / 180), side = (x, back) => `A${f(Math.abs(x) || 0.1)} ${r} 0 0 ${(x > 0) !== back ? 1 : 0} ${cx} ${f(back ? cy - r : cy + r)}`;
  const gore = (a, b, fill, more) => P(`M${cx} ${f(top)}${side(at(a), false)}${side(at(b), true)}Z`, fill, more);
  const mer = (a) => `M${cx} ${f(top)}${side(at(a), false)}`, cuts = [-64, -40, -18, 2, 22, 42, 64];
  const rows = [];
  for (const [a, b] of [[-40, -18], [2, 22], [42, 64]]) for (let k = -3; k <= 4; k++) {
    const y = k * r * 0.17, w = Math.sqrt(r * r - y * y) / r, pad = (b - a) * 0.2;
    rows.push(`M${f(cx + at(a + pad) * w)} ${f(cy + y)}H${f(cx + at(b - pad * (k % 3 ? 1 : 2)) * w)}`);
  }
  const clipped = [C(cx, cy, r, paper), [[-90, -64], [-18, 2], [64, 90]].map(([a, b]) => gore(a, b, c0)), [[-64, -40], [22, 42]].map(([a, b]) => gore(a, b, locked ? tint(c0, 0.2) : tint(c0, 0.5))),
    P(rows.join(''), null, stroke(line, 2.2)), P(cuts.map(mer).join(''), null, stroke(edge, 2, { opacity: 0.85 })), [[-90, -70], [70, 90]].map(([a, b]) => gore(a, b, locked ? shade(c0, 0.35) : tint(c1, 0.1), o(2))), P([-76, 76].map(mer).join(''), null, stroke(dull(METAL), 2.2))];
  // lo que asoma por arriba, con el pie metido entre las hojas
  const sails = [0, 90, 180, 270].map((a) => g({ transform: `rotate(${a + 20})` }, [P('M0 0V-17', null, stroke(edge, 2.4)), P('M0.500-16H7L6-5H0.500Z', dull('#FFFFFF'), stroke(edge, 1.7))]));
  const mill = g({ transform: `translate(${f(cx - r * 0.36)} ${f(top + 7)}) rotate(-17)` }, [P('M-9 2L-6.500-23H6.500L9 2Z', dull('#FFFFFF'), o()), P('M-8.500-22Q0-37 8.500-22Z', dull(c2), o()), P('M-2.800 1V-7Q0-10 2.800-7V1Z', dull(WOOD), stroke(edge, 1.6)), g({ transform: 'translate(0 -24)' }, g({ class: anim ? 'tga-wob' : null }, sails)), C(0, -24, 2.6, dull(METAL), stroke(edge, 1.6))]);
  const mount = g({ transform: `translate(${f(cx + r * 0.16)} ${f(top + 3)}) rotate(7)` }, [P('M-17 4L-4-20Q0-25 4-20L18 4Z', dull('#6DC48A'), o()), P('M-6-16Q0-27 6-16L2.500-12.500L0-16L-3-12Z', dull('#FFFFFF'), stroke(edge, 1.6)), P('M-6 3Q-6-9 1-9T8 3Z', edge)]);
  const light = g({ transform: `translate(${f(cx + r * 0.66)} ${f(cy - r * 0.72)}) rotate(40)` }, [locked ? null : P('M3-27L30-38V-17ZM-3-27L-26-36V-19Z', '#FFF0A0', { opacity: 0.8 }), P('M-6 3L-4-20H4L6 3Z', dull('#FFFFFF'), o()), P('M-5.600-2L-5-9H5L5.600-2Z', dull(c2)), R(-4.600, -28, 9.200, 8, 1.5, dull('#FFE27A'), stroke(edge, 1.9)), P('M-6-27.500Q0-36 6-27.500Z', dull(c2), stroke(edge, 1.9))]);
  const boat = g({ transform: `translate(${f(cx - r * 0.84)} ${f(cy - r * 0.68)}) rotate(-50)` }, [P('M0-2V-20', null, o(2.4)), P('M1.500-20L13-5H1.500Z', dull('#FFFFFF'), stroke(edge, 1.9)), P('M-1.500-17L-9-5H-1.500Z', dull('#FFD98A'), stroke(edge, 1.9)), P('M-13-3H14L9 5H-8Z', dull(c2), o())]);
  // la cinta: da la vuelta al libro y acaba en dos puntas que ondean
  const by = cy + r * 0.14, arc = (front) => { const rx = r * 1.24, ry = r * 0.36; return `M${f(cx - rx)} ${f(by)}A${f(rx)} ${f(ry)} 0 0 ${front ? 0 : 1} ${f(cx + rx)} ${f(by)}`; };
  const turn = (kids) => g({ transform: `rotate(-15 ${cx} ${cy})` }, kids), W = r * 0.24, tape = dull(c2);
  const band = (front) => turn([P(arc(front), null, { ...stroke(edge, W + 5), 'stroke-linecap': 'butt' }), P(arc(front), null, { ...stroke(front ? tape : mix(tape, c1, 0.42), W), 'stroke-linecap': 'butt' }), front ? P(arc(true), null, { ...stroke(tint(tape, 0.45), 2), 'stroke-dasharray': '5 4', transform: `translate(0 ${f(W * 0.3)})` }) : null]);
  const x0 = cx + r * 1.24, tail = (d, c) => P(d, c, o(2.5));
  const tails = turn(g({ class: anim ? 'tga-wob' : null }, [
    tail(`M${f(x0 - 9)} ${f(by - 4)}C${f(x0 + 2)} ${f(by + 12)} ${f(x0 - 10)} ${f(by + 22)} ${f(x0 - 2)} ${f(by + 42)}L${f(x0 + 6)} ${f(by + 33)}L${f(x0 + 15)} ${f(by + 39)}C${f(x0 + 6)} ${f(by + 22)} ${f(x0 + 16)} ${f(by + 12)} ${f(x0 + 7)} ${f(by - 4)}Z`, mix(tape, c1, 0.2)),
    tail(`M${f(x0 - 8)} ${f(by - 6)}C${f(x0 + 4)} ${f(by - 14)} ${f(x0 + 10)} ${f(by + 4)} ${f(x0 + 25)} ${f(by - 5)}L${f(x0 + 21)} ${f(by + 4)}L${f(x0 + 28)} ${f(by + 11)}C${f(x0 + 12)} ${f(by + 20)} ${f(x0 + 6)} ${f(by + 4)} ${f(x0 - 8)} ${f(by + 9)}Z`, tape)]));
  const inkC = locked ? shade(c0, 0.25) : c1;
  return { behind: [drop(cx - r * 1.5, cy + r * 1.02, 8.5, inkC, tint(c0, 0.35), -20), drop(cx + r * 1.36, cy - r * 1.18, 6.5, locked ? c0 : tint(c0, 0.2), edge, 18), band(false), light, boat], clipped, front: [mill, mount, band(true), tails] };
}

const crown = (edge = '#8A5A00') => [P('M-22 8L-26-14L-11-4L0-20L11-4L26-14L22 8Z', '#FFD166', stroke(edge, 3)), P('M-20 3H20', null, stroke('#FFF8D6', 2.2, { opacity: 0.8 })), C(0, -1, 3.6, '#FF5D73', stroke('#8A1F3A', 1.4)), C(-12, 1.6, 2.2, '#7FE7FF'), C(12, 1.6, 2.2, '#7FE7FF')];
/** Pluma de escribir, con la punta en (0, 0) y hacia arriba. */
const quill = (edge, c) => [P('M0 0L2-14L-2-14Z', '#3B3557', stroke(edge, 2)), P('M0-12C-16-28-14-58 6-76C18-56 16-28 0-12Z', c, stroke(edge, 2.8)), P('M0-10Q-1-40 5-66M-1-30L-9-38M0-42L-8-51M0-30L9-40M2-44L11-53', null, stroke(mix(c, edge, 0.45), 2))];

/** El guardián entero: no lleva el cuerpo redondo de los demás. Mismas medidas, mismos nombres de ánimo y mismas señales (corona, tirita, bandera blanca). */
export function bookBossEl(pack, { size = 200, mood = 'desafiante', animated = false, title } = {}) {
  const [c0, c1, c2] = pack.colors, ko = mood === 'vencido', hurt = mood === 'danado', I = mix(ink(c1, 0.5), c0, 0.16), DK = '#2A2350', o = (w = 3) => stroke(I, w);
  const d = defs(), s = root('0 0 200 200', { size, title, cls: 'tga-boss' });
  s.appendChild(d.el);
  const cover = d.lin([[0, mix(c1, c0, 0.62)], [0.6, mix(c1, c0, 0.3)], [1, mix(c1, c0, 0.14)]]), BROWN = '#D9A76A', lines = '#CDB78C';
  const glove = (x, y) => [C(x, y, 9.4, c0, o(2.8)), P(`M${x - 3} ${y - 4}v6M${x + 2} ${y - 4.6}v6`, null, stroke(I, 1.8))];
  // patitas de cartón, con su doblez
  const fold = shade(BROWN, 0.45), leg = (x, k) => [P(`M${x - 7} 160H${x + 7}V173${k > 0 ? 'h10v10' : 'v10'}H${x - 7 - (k < 0 ? 10 : 0)}V173${k < 0 ? 'h10' : ''}Z`, BROWN, stroke(fold, 2.8)), P(`M${x - 7} 174H${x + 7}M${x - 3} 167v3M${x + 2} 167v3`, null, stroke(fold, 1.8))];
  const arm = (d0) => [P(d0, null, stroke(I, 12)), P(d0, null, stroke(tint(c0, 0.1), 6.5))];

  if (ko) {       // abierto por la última página, con el castillo desplegable: él mira por la ventana
    const wall = '#FFE3B0', stone = '#E8B877', flag = (x, y, c, k) => g({ class: animated ? 'tga-wob' : null }, [P(`M${x} ${y}v-15`, null, stroke(I, 2.6)), P(`M${x + 1} ${y - 15}l${13 * k} 4.500l${-13 * k} 4.500Z`, c, stroke(I, 1.8))]);
    const tower = (x, y, w, c) => [R(x - w / 2, y, w, 152 - y, 1, wall, o(2.8)), P(`M${x - w / 2 - 4} ${y}L${x} ${y - 23}L${x + w / 2 + 4} ${y}Z`, c, o(2.8)), P(`M${x - w / 2 + 4} ${y + 30}h6M${x + 1} ${y + 42}h6M${x - w / 2 + 5} ${y + 54}h6`, null, stroke(stone, 2.2))];
    s.appendChild(g(null, [E(100, 184, 78, 7, '#0B1030', { opacity: 0.25 }),
      P('M12 160Q56 148 100 160Q144 148 188 160L192 180Q146 170 100 182Q54 170 8 180Z', cover, o(3.4)), P('M18 154Q60 140 100 154Q140 140 182 154L185 172Q142 161 100 174Q58 161 15 172Z', PAPER, o(3)), P('M17 166Q59 154 100 167Q141 154 183 166M17 160Q59 147 100 161Q141 147 183 160', null, stroke(lines, 1.8)), P('M100 155V174', null, o(2.4)),
      tower(52, 92, 24, c2), tower(148, 92, 24, c0), flag(52, 69, METAL, 1), flag(148, 69, c2, -1),
      P('M62 152V104H70V97H80V104H90V97H110V104H120V97H130V104H138V152Z', tint(wall, 0.25), o(2.8)), tower(100, 74, 46, '#FF9ECD'), flag(100, 52, '#8FE3FF', 1),
      R(80, 82, 40, 31, 11, '#3A2C6E', o(3)), g({ class: animated ? 'tga-blink' : null }, [-1, 1].map((k) => [E(100 + k * 9.500, 97, 8, 9, '#FFFFFF', stroke(I, 1.8)), eye(100 + k * 9.500, 98, 4.6, { color: DK })])), P('M87 86L95 83.500M113 86L105 83.500', null, stroke('#B9C6FF', 3)), P('M78 113H122', null, stroke(I, 6)), P('M79 113H121', null, stroke(METAL, 2.6)),
      P('M88 152V134Q88 122 100 122T112 134V152Z', WOOD, o(2.8)), P('M100 123V152M94 126V152M106 126V152', null, stroke(shade(WOOD, 0.3), 1.8)), P('M90 152Q100 160 92 170L99 168L106 172Q112 160 108 152Z', c2, o(2.4)),
      P('M68 126h7M124 120h7M70 138h7M126 134h7', null, stroke(stone, 2.2)),
      g({ transform: 'translate(167 167) rotate(20) scale(0.85)' }, crown()),
      g({ transform: 'translate(25 130) rotate(-10)' }, [P('M0 14V-50', null, stroke('#6B4423', 6.5)), P('M0 14V-50', null, stroke('#C08A4E', 3)), P('M1-49Q9-56 16-49T31-47V-28Q23-32 16-28T1-28Z', '#FFFFFF', stroke('#8E9BD8', 2.6))]), glove(27, 139),
      [[0, 30, 34, 0.9, -14], [3, 166, 36, 0.85, 16], [5, 128, 26, 0.75, 8]].map(([i, x, y, k, a], n) => g({ class: animated ? `tga-twinkle${n % 2 ? ' tga-d2' : ''}` : null }, letter(i, x, y, k, a, [METAL, '#FF9ECD', '#8FE3FF'][n], I))),
      g({ transform: 'translate(100 22)' }, [g({ class: animated ? 'tga-halo' : null }, [P(starD(-32, 2, 7, 3.5), '#FFD166', stroke('#8A5A00', 1.8)), P(starD(-4, -7, 6, 3), '#FFFFFF', stroke('#9AA6D6', 1.6))])]),
    ]));
    return s;
  }

  const open = hurt ? 9 : 0;      // tocado, la tapa se le abre más y se ladea
  const corner = (x, y, kx, ky) => P(`M${x} ${y}h${18 * kx}q${-3 * kx} ${8 * ky} ${-10 * kx} ${8 * ky}q0 ${7 * ky} ${-8 * kx + 2 * kx} ${8 * ky}Z`, METAL, stroke('#8A5A00', 2));
  const eyes = [-1, 1].map((k) => (hurt && k < 0 ? eye(100 + k * 23, 74, 11, { mood: 'wince', side: 1, color: '#FFFFFF' }) : g(null, [E(100 + k * 23, 73, 14, 15, '#FFFFFF', stroke(I, 2.2)), eye(100 + k * 23 - k * (hurt ? 0 : 2), 73 + (hurt ? -1 : 2.5), 8.2, { color: DK })])));
  const brow = hurt ? P('M62 58Q72 50 86 55M114 53Q126 49 138 58', null, stroke(METAL, 5.5)) : P('M60 52L90 62M140 52L110 62', null, stroke(METAL, 7));
  const upper = g({ transform: hurt ? 'rotate(-7 160 110)' : null }, [
    P('M34 92H166L164 112Q150 106 132 111T100 110T68 111T36 112Z', PAPER, o(3)), P('M37 98H163M38 104H162', null, stroke(lines, 2)),
    P('M46 36Q46 30 53 30H147Q154 30 154 36L174 84Q176 94 166 94H34Q24 94 26 84Z', cover, o(3.6)), P('M55 39H145L162 83H38Z', null, stroke(METAL, 2.2, { opacity: 0.85 })), P('M27 86Q100 92 173 86', null, stroke(shade(c1, 0.25), 3)),
    corner(48, 32, 1, 1), corner(152, 32, -1, 1), P('M27 92L34 76Q42 77 41 84Q49 85 50 92ZM173 92L166 76Q158 77 159 84Q151 85 150 92Z', METAL, stroke('#8A5A00', 2)),
    P('M60 34.500H84', null, stroke('#FFFFFF', 3, { opacity: 0.45 })), g({ fill: '#FF8FB1', opacity: 0.55 }, [E(56, 84, 8, 4.5), E(144, 84, 8, 4.5)]), g({ class: animated ? 'tga-blink' : null }, eyes), brow,
    hurt ? g({ transform: 'translate(128 41) rotate(14)' }, [R(-14, -6, 28, 12, 6, '#FFD9B8', stroke('#B9805A', 2)), R(-5, -6, 10, 12, 0, '#FFF1E0'), g({ fill: '#B9805A' }, [C(-9.5, 0, 1.1), C(9.5, 0, 1.1)])]) : null,
    g({ transform: hurt ? 'translate(88 22) rotate(-14)' : 'translate(100 23) rotate(-4)' }, crown()),
  ]);
  const lower = [P('M36 134Q52 139 68 134T100 135T132 134T164 134L166 156H34Z', PAPER, o(3)), P('M37 142H163M37 148.500H163', null, stroke(lines, 2)), P('M28 152H172Q178 152 178 158T172 165H28Q22 165 22 158T28 152Z', cover, o(3.4)), P('M24 164V153H42Q40 160 34 164ZM176 164V153H158Q160 160 166 164Z', METAL, stroke('#8A5A00', 2)), P('M54 156H92', null, stroke('#FFFFFF', 2.6, { opacity: 0.4 }))];
  const tongue = hurt ? P('M84 128Q104 120 122 130Q128 146 120 160Q126 172 116 184L107 177L97 183Q103 166 97 152Q90 140 84 128Z', c2, o(3)) : P('M82 126Q100 119 118 126Q122 142 117 154Q114 166 118 178L107 171L97 178Q99 164 94 152Q87 140 82 126Z', c2, o(3));
  const whole = g({ class: animated ? 'tga-float' : null }, [
    leg(66, -1), leg(134, 1), arm(hurt ? 'M36 146Q14 140 16 116' : 'M36 148Q20 148 20 134'), arm(hurt ? 'M164 146Q178 156 178 144' : 'M164 148Q182 146 179 126'),
    hurt ? null : g({ transform: 'translate(176 130) rotate(4)' }, quill(I, '#8FE3FF')),
    P(`M36 ${104 - open}H164L166 142H34Z`, '#33194F', o(3)), lower, tongue, P('M101 130Q106 146 107 160', null, stroke(shade(c2, 0.22), 2.4)), upper,
    hurt ? g({ transform: 'translate(174 128) rotate(195) scale(0.66)' }, quill(I, '#8FE3FF')) : null, glove(hurt ? 178 : 179, hurt ? 142 : 122), glove(hurt ? 17 : 19, hurt ? 112 : 132),
    hurt ? [[0, 26, 92, 1.15, -22], [1, 12, 62, 1, 14], [5, 36, 36, 0.9, -12], [3, 176, 92, 1.1, 20], [4, 186, 58, 1, -14], [6, 160, 24, 0.95, 18], [2, 54, 14, 0.8, 24]].map(([i, x, y, k, a], n) => g({ class: animated ? `tga-twinkle${n % 2 ? ' tga-d2' : ''}` : null }, letter(i, x, y, k, a, [METAL, '#8FE3FF', '#FF9ECD', '#B5F0A0'][n % 4], I)))
      : [drop(20, 112, 6.5, c1, tint(c0, 0.4)), spark(20, 46, 7, '#FFD166', { class: animated ? 'tga-twinkle' : null }), spark(10, 62, 4, '#FFFFFF', { class: animated ? 'tga-twinkle tga-d2' : null })],
  ]);
  s.appendChild(g(null, [E(100, 186, 62, 7, '#0B1030', { opacity: 0.25 }), whole]));
  return s;
}
