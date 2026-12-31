// TriviGalaxia · Arte — LA COPA DE AJEDREZ y las medallas de su torneo (docs/TORNEO-AJEDREZ.md §12 y §13). Una sola Copa: el rey con su corona. La
// corona es la copa, y la gema de dentro, su cara. Verde esmeralda y oro. Mismo tamaño y misma peana que las copas del torneo del Trivial.
//
//   import { copaAjedrez, emblemaAjedrez, medalla, CORONA, COLORES } from '/js/art/torneo/copa-ajedrez.js';
//   copaAjedrez({ size, animated, title })      la Copa entera (proporción 1:1,2)
//   emblemaAjedrez({ size, title })             su chapa redonda, que se lee desde 22 px
//   medalla(2 | 3, { size })                    medalla de plata, con el caballo, y de bronce, con la torre. Son premios, no «segundo ganador»
//   nombreMedalla(2 | 3)                        «Medalla de plata» · «Medalla de bronce»
//   CORONA · COLORES                            { c, hi, lo, ink }: sus colores, y los mismos como variables de CSS (--cc, --ch, --cl, --ct), para .tor-chapa
//   NOMBRE_COPA                                 «Copa de Ajedrez»
//
// Archivo propio, y con su copia del pie: art/torneo/copas.js no se toca.
import { el, g, P, C, E, R, stroke, root, defs, starD, spark, eye, cheeks } from '../core.js';
import { piezaEl } from '../clasicos/ajedrez.js';

export const CORONA = Object.freeze({ c: '#2FBF71', hi: '#C9FFDF', lo: '#0E7A45', ink: '#04331D' });
export const COLORES = { '--cc': CORONA.c, '--ch': CORONA.hi, '--cl': CORONA.lo, '--ct': CORONA.ink };
const ORO = ['#FFF6C9', '#FFD34D', '#E8920C'], OI = '#7A4600', K = CORONA;
const brillo = (d, w, op = 0.85) => P(d, null, stroke('#FFFFFF', w, { opacity: op }));
/** El pie de las copas del torneo del Trivial (art/torneo/copas.js), igual: es una copia, porque aquel archivo lo está cambiando la Copa Galaxia. */
function pie(d, oro) {
  const noche = d.lin([[0, '#4A4FA8'], [0.5, '#2A2E78'], [1, '#171A4E']]);
  return g(null, [E(120, 279, 74, 8, '#050822', { opacity: 0.35 }), P('M62 246H178Q184 246 185 252L190 270Q192 278 184 278H56Q48 278 50 270L55 252Q56 246 62 246Z', noche, stroke('#0E1038', 4)), P('M66 252H150', null, stroke('#FFFFFF', 3, { opacity: 0.35 })),
    P('M74 231H166Q172 231 173 237L175 247H65L67 237Q68 231 74 231Z', oro, stroke(OI, 3.6)), brillo('M76 236.500H140', 2.6, 0.8), P('M90 255H150Q154 255 154 259V267Q154 271 150 271H90Q86 271 86 267V259Q86 255 90 255Z', oro, stroke(OI, 2.6)),
    P(starD(120, 263, 6.6, 3.2), K.c, stroke(K.ink, 1.6)), P('M95 263H106M134 263H145', null, stroke(OI, 2.6, { opacity: 0.55 }))]);
}
export function copaAjedrez({ size = null, animated = false, title } = {}) {
  const d = defs(), s = root('0 0 240 288', { size, title, cls: 'tor-copa' }), tw = (x = '') => (animated ? `tga-twinkle ${x}`.trim() : null);
  s.append(d.el);
  const oro = d.lin([[0, ORO[0]], [0.45, ORO[1]], [1, ORO[2]]], 0.1, 0, 0.9, 1), marfil = d.lin([[0, '#FFF3DA'], [0.28, '#FFFFFF'], [0.55, '#FFEFCF'], [1, '#D9AE74']], 0, 0, 1, 0.15), gema = d.rad([[0, '#F2FFF7'], [0.3, K.hi], [0.66, K.c], [1, K.lo]], 0.38, 0.3, 0.8);
  // el rey: la corona es la copa, y la gema de dentro, su cara
  const lob = 'M120 62C136 62 146 70 149 82C168 66 194 70 202 90C210 112 194 138 172 154C140 164 100 164 68 154C46 138 30 112 38 90C46 70 72 66 91 82C94 70 104 62 120 62Z';
  const cuerpo = 'M88 158C92 188 84 208 68 226Q120 240 172 226C156 208 148 188 152 158Z', cruz = 'M112 14H128V28H142V43H128V64H112V43H98V28H112Z';
  const damero = []; for (let i = 0; i < 7; i += 1) for (let j = 0; j < 2; j += 1) damero.push(R(85 + i * 10, 184 + j * 10, 10, 10, 0, (i + j) % 2 ? '#FFFDF4' : K.lo));
  const banda = d.clip(P(cuerpo, '#fff'));
  s.append(g(null, [
    pie(d, oro),
    g({ class: animated ? 'tga-pulse-soft' : null }, [C(120, 104, 112, d.rad([[0, '#FFE99A', 0.65], [0.55, K.c, 0.2], [1, K.c, 0]], 0.5, 0.5, 0.5))]),
    P(cuerpo, marfil, stroke('#4A2A12', 4.6)), g({ 'clip-path': banda }, damero), g({ 'clip-path': banda }, [P('M70 183H170M70 205H170', null, stroke(OI, 7)), P('M70 183H170M70 205H170', null, stroke('#FFD34D', 3.6))]), brillo('M97 166Q98 174 97 179', 4),
    R(76, 148, 88, 17, 8.5, oro, stroke(OI, 4)), brillo('M86 154H138', 2.8),
    P(cruz, oro, stroke(OI, 4.4)), brillo('M117 19V33M104 33H112', 3, 0.9),
    P(lob, oro, stroke(OI, 5)), P('M120 74C130 74 137 80 139 92C158 78 182 80 190 96C196 112 184 132 166 144C138 152 102 152 74 144C56 132 44 112 50 96C58 80 82 78 101 92C103 80 110 74 120 74Z', gema, stroke(K.ink, 3.4)),
    brillo('M60 104C64 92 76 88 88 93', 6, 0.95), C(56, 116, 3.4, '#FFFFFF'), brillo('M46 86C52 76 64 74 74 78', 3, 0.8),
    C(38, 88, 8, oro, stroke(OI, 3.4)), C(202, 88, 8, oro, stroke(OI, 3.4)), C(120, 63, 8.5, '#FF5D73', stroke('#6B0F22', 3)), C(117, 60.500, 2.4, '#FFFFFF'),
    eye(104, 116, 9, { color: K.ink, mood: 'happy' }), eye(136, 116, 9, { color: K.ink, mood: 'happy' }), cheeks(120, 128, 27, 5.4, '#FF4F86', 0.55), P('M112 126Q120 137 128 126', null, stroke(K.ink, 3.8)),
    spark(214, 40, 12, '#FFF6C9', { ...stroke(OI, 2), class: tw() }), spark(26, 44, 9, '#FFFFFF', { class: tw('tga-d3') }), spark(196, 190, 9, K.hi, { class: tw('tga-d2') }), C(52, 190, 4, '#FFF6C9'), C(66, 26, 3.4, '#FFFFFF'), C(222, 128, 3.2, '#FFFFFF'),
  ]));
  return s;
}
export function emblemaAjedrez({ size = null, title } = {}) {
  const d = defs(), s = root('0 0 48 48', { size, title, cls: 'tor-emblema' }), m = '#FFFFFF';
  s.append(d.el, C(24, 24, 21.6, d.lin([[0, '#7FE3AB'], [0.5, K.c], [1, K.lo]]), stroke(K.ink, 2.8)), C(24, 24, 18.4, null, { stroke: '#FFD34D', 'stroke-width': 2.2 }), P('M13 18.500L18.500 24L24 15L29.500 24L35 18.500L32.500 32H15.500Z', m, stroke(m, 2.6)), P('M24 8.500V13.500M21.500 11H26.500', null, stroke(m, 2.6)), P('M16 35.600H32', null, stroke(m, 2.6)));
  return s;
}
export const NOMBRE_COPA = 'Copa de Ajedrez';

/* ───── las medallas ───── */
const METAL = { 2: { m: ['#FFFFFF', '#CFDAEE', '#8494B8'], ink: '#38456B', pieza: 'N', name: 'Medalla de plata' }, 3: { m: ['#FFE3C4', '#E79A5B', '#A8571F'], ink: '#5A2708', pieza: 'R', name: 'Medalla de bronce' } };
export const nombreMedalla = (n) => METAL[n].name;
export function medalla(n, { size = null } = {}) {
  const { m, ink, pieza, name } = METAL[n], d = defs(), s = root('0 0 160 210', { size, title: name, cls: 'ta-medalla' }), metal = d.lin([[0, m[0]], [0.5, m[1]], [1, m[2]]], 0.1, 0, 0.9, 1);
  s.append(d.el, P('M44 6H78L94 78L66 92Z', K.c, stroke(K.ink, 4)), P('M116 6H82L66 78L94 92Z', K.lo, stroke(K.ink, 4)), P('M54 8L76 84M106 8L84 84', null, stroke('#FFFFFF', 5, { opacity: 0.85 })), E(80, 204, 46, 5, '#050822', { opacity: 0.3 }),
    C(80, 138, 58, metal, stroke(ink, 5)), C(80, 138, 46, d.lin([[0, m[1]], [1, m[0]]]), stroke(m[2], 3)), brillo('M33 122A50 50 0 0 1 58 95', 5, 0.95));
  const p = piezaEl(`w${pieza}`, { title: false }); for (const [k, v] of Object.entries({ x: 42, y: 98, width: 76, height: 76 })) p.setAttribute(k, v); s.append(p);
  s.append(C(124, 180, 19, '#FFD34D', stroke('#7A4600', 4)), el('text', { x: 124, y: 188.5, 'text-anchor': 'middle', 'font-family': 'Fredoka, sans-serif', 'font-weight': 700, 'font-size': 25, fill: '#4A2B00' }, String(n)));
  return s;
}
