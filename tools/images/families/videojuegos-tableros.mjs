// Planeta Píxel, tableros: piezas de cuatro cuadros, buscaminas, serpiente, cajas, burbujas, fichas que suman, luces, palas y rocas.
// Las reglas son las de los juegos de verdad; el dibujo es nuestro. Lo que se puede contar o deducir, se comprueba en imagenes-videojuegos.test.js.
import { AGUA, AZUL, C, CIELO, CLARO, FICHA, L, LETRAS, LILA, LIMA, NARANJA, NOCHE, P, REJA, ROSA, SOL, bloque, chapa, circ, duda, elip, fallo, lamina, letra, mover, n, p, panel, raya, rect } from './_videojuegos.mjs';

const filasDe = (t) => t.split('/').map((f) => [...f]);
const par = (k) => (t) => { const m = k.exec(t); return m ? m.slice(1) : null; };

// ---------- Piezas de cuatro cuadros ----------
export const PIEZAS = {
  o: [[0, 0], [1, 0], [0, 1], [1, 1]], i: [[0, 0], [1, 0], [2, 0], [3, 0]], t: [[0, 0], [1, 0], [2, 0], [1, 1]], l: [[0, 0], [0, 1], [0, 2], [1, 2]], j: [[1, 0], [1, 1], [1, 2], [0, 2]],
  s: [[1, 0], [2, 0], [0, 1], [1, 1]], z: [[0, 0], [1, 0], [1, 1], [2, 1]], cruz: [[1, 0], [0, 1], [1, 1], [2, 1], [1, 2]],
};
const COLOR = { o: SOL, i: AGUA, t: ROSA, l: LILA, j: CIELO, s: NARANJA, z: LIMA, cruz: ROSA };
const NOMBRE = { o: 'pieza cuadrada', i: 'pieza larga', t: 'pieza en forma de te', l: 'pieza en forma de ele', j: 'pieza en forma de jota', s: 'pieza en forma de ese', z: 'pieza en forma de zeta', cruz: 'cruz de cinco cuadros' };
/** `l-90` → cuadros ya girados (un cuarto de vuelta a la derecha por cada 90) y pegados a la esquina. */
export function pieza(t) {
  const [, k, a] = /^(cruz|[oitljsz])(?:-(90|180|270))?$/.exec(t) ?? []; if (!k) return null;
  let c = PIEZAS[k]; for (let i = 0; i < Number(a ?? 0) / 90; i++) c = c.map(([x, y]) => [-y, x]);
  const mx = Math.min(...c.map((q) => q[0])), my = Math.min(...c.map((q) => q[1])); c = c.map(([x, y]) => [x - mx, y - my]);
  return { k, c, w: 1 + Math.max(...c.map((q) => q[0])), h: 1 + Math.max(...c.map((q) => q[1])) };
}
const pon = (q, x, y, s, color = COLOR[q.k]) => q.c.map(([a, b]) => bloque(x + a * s, y + b * s, s, color));
const centrada = (q, x, y, s, color) => pon(q, x - (q.w * s) / 2, y - (q.h * s) / 2, s, color);
const tetro = {
  id: 'tetro', help: '`tetro:<pieza>`: una pieza (o, i, t, l, j, s, z y `cruz`, que tiene cinco cuadros), con `-90`, `-180` o `-270` si va girada. `tetro:s.z` pone dos con letras y `tetro:todas`, las siete.',
  list: () => [...Object.keys(PIEZAS), 's.z', 'todas'], names: (q) => (q === 'todas' ? 'las siete piezas' : q.split('.').map((t) => NOMBRE[t.split('-')[0]]).join(' y ')),
  render(q) {
    if (q === 'todas') { const s = 44, m = [['i', 0, 0], ['o', 5, 0], ['t', 8, 0], ['s', 0, 3], ['z', 4, 3], ['l', 8, 2.5], ['j', 11, 2]]; return lamina(13 * s + 20, 5.5 * s + 20, m.map(([k, x, y]) => pon(pieza(k), 10 + x * s, 10 + y * s, s))); }
    const xs = q.split('.').map(pieza); if (xs.includes(null) || xs.length > 2) fallo('tetro', q, 'una pieza, dos separadas por un punto, o «todas»');
    if (xs.length === 2) return lamina(560, 260, xs.map((z, i) => [centrada(z, 150 + i * 260, 150, 72), chapa(LETRAS[i], 34 + i * 260, 36, 24)]));
    const z = xs[0], s = Math.min(84, 300 / z.w); return lamina(z.w * s + 20, z.h * s + 20, pon(z, 10, 10, s));
  },
};
const giros = {
  id: 'giros', help: '`giros:<modelo>:<a>,<b>,<c>,<d>`: una pieza arriba y cuatro debajo con letras, cada una con su giro (`l-90`).',
  list: () => ['l:j-90,s,l-90,t'], names: () => 'una pieza y otras cuatro giradas',
  render(q) {
    const [m, r] = q.split(':'), xs = (r ?? '').split(',').map(pieza), z = pieza(m); if (!z || xs.length !== 4 || xs.includes(null)) fallo('giros', q, '<modelo>:<cuatro piezas>');
    const s = 48; return lamina(700, 372, [rect(262, 6, 176, 168, p(CLARO), 18), centrada(z, 350, 90, s, SOL), xs.map((y, i) => [centrada(y, 88 + i * 175, 318, s, AGUA), chapa(LETRAS[i], 88 + i * 175, 226, 23)])]);
  },
};
/** Filas de cuadros de colores (0 = vacío). Devuelve también cuántas están llenas. */
export const llenas = (t) => filasDe(t).filter((f) => !f.includes('0')).length;
const tetris = {
  id: 'tetris', help: '`tetris:<filas>`: filas separadas por `/`, con un color del 1 al 7 o `0` si está vacío. `:cae=o` pone una pieza cayendo (`iv` = la larga de pie; `:col=3`, en qué columna) y `:letras=1,4,7.5`, letras en los huecos de esas columnas.',
  list: () => ['2200033/2210334/1114445', '1012023003/1012023003/1112223333:cae=o:letras=1,4,7.5'], names: () => 'tablero de bloques',
  render(q) {
    const [t, ...op] = q.split(':'), F = filasDe(t), c = F[0].length, o = Object.fromEntries(op.map((x) => x.split('=')));
    if (F.some((f) => f.length !== c || f.some((x) => !/[0-7]/.test(x)))) fallo('tetris', q, 'filas igual de largas con cifras del 0 al 7');
    const z = o.cae && pieza(o.cae === 'iv' ? 'i-90' : o.cae), aire = z ? z.h + 1.5 : 1, s = Math.min(52, 400 / (F.length + aire)), x0 = 14, y0 = 14, yb = y0 + aire * s, W = c * s;
    const col = o.col !== undefined ? Number(o.col) : z ? (c - z.w) / 2 : 0;
    return lamina(W + 28, yb + F.length * s + 14, [panel(x0, y0, c, 0, s), rect(x0 - 10, y0 - 10, W + 20, (aire + F.length) * s + 20, p(AZUL), 16),
      F.map((f, i) => f.map((k, j) => rect(x0 + j * s + 2, yb + i * s + 2, s - 4, s - 4, { fill: NOCHE }, 6) + (k !== '0' ? bloque(x0 + j * s, yb + i * s, s, FICHA[k]).join('') : ''))),
      z && [pon(z, x0 + col * s, y0 + 0.3 * s, s), L(`M${n(x0 + (col + z.w / 2) * s)} ${n(y0 + (z.h + 0.55) * s)}v${n(s * 0.55)}m${n(-s * 0.24)} ${n(-s * 0.24)}l${n(s * 0.24)} ${n(s * 0.24)}l${n(s * 0.24)} ${n(-s * 0.24)}`, '#fff', 6)],
      o.letras && o.letras.split(',').map((v, i) => chapa(LETRAS[i], x0 + (Number(v) + 0.5) * s, yb + s * 0.8, s * 0.4, C.senal))]);
  },
};

// ---------- Buscaminas ----------
const NUM = ['', '#2F6BD8', '#178A5C', '#C22F3A', '#6A3FC4'];
const minas = {
  id: 'minas', help: '`minas:<filas>`: cifras (casillas abiertas; 0 sale en blanco), `w x y z` (tapadas, con las letras A, B, C y D), `h` (tapada) y `f` (bandera). Quien escribe la pregunta comprueba que solo hay una solución.',
  list: () => ['wxyz/1110/0000', '0000/1221/wxyz'], names: () => 'buscaminas',
  render(q) {
    const F = filasDe(q), c = F[0].length, s = 92; if (F.some((f) => f.length !== c || f.some((x) => !/[0-4wxyzhf]/.test(x)))) fallo('minas', q, 'cifras del 0 al 4 y w, x, y, z, h, f');
    return lamina(c * s + 28, F.length * s + 28, [rect(4, 4, c * s + 20, F.length * s + 20, p(AZUL), 18), F.map((f, i) => f.map((k, j) => {
      const x = 14 + j * s, y = 14 + i * s, cx = x + s / 2, cy = y + s / 2;
      if (/\d/.test(k)) return [rect(x + 2, y + 2, s - 4, s - 4, { fill: '#F3F1FF' }, 8), k === '0' ? null : letra(k, cx, cy, 62, { color: NUM[k], peso: 17 })];
      return [rect(x + 3, y + 3, s - 6, s - 6, p(AGUA, 4), 12), L(`M${x + 14} ${y + 34}V${y + 14}H${x + 40}`, '#fff', 6), k === 'f' ? [L(`M${cx - 8} ${cy + 24}V${cy - 24}`, C.tinta, 6), P(`M${cx - 8} ${cy - 24}L${cx + 24} ${cy - 11}L${cx - 8} ${cy + 2}Z`, p(C.rojo, 4))] : k === 'h' ? null : letra('ABCD'['wxyz'.indexOf(k)], cx, cy + 2, 54, { peso: 17 })];
    }))]);
  },
};

// ---------- Serpiente ----------
const FRUTA = {
  manzana: () => [L('M0-14Q2-26 10-28', C.verdeOsc, 5), P('M0-12C-10-22-26-14-24 4C-22 20-10 26 0 20C10 26 22 20 24 4C26-14 10-22 0-12Z', p('#F0524B', 4)), L('M-13-2q1-6 6-8', '#fff', 4)],
  pera: () => [L('M0-22Q2-30 8-31', C.verdeOsc, 5), P('M0-23C10-23 9-8 16 0C26 14 16 26 0 26S-26 14-16 0C-9-8-10-23 0-23Z', p('#C9DD4E', 4)), L('M-11 8q0-6 4-9', '#fff', 4)],
  cereza: () => [L('M-9 4Q-4-18 10-26Q14-10 11 2', C.verdeOsc, 5), circ(-11, 12, 12, p('#D42A49', 4)), circ(12, 10, 12, p('#D42A49', 4)), circ(-14, 8, 3, { fill: '#fff' }), circ(9, 6, 3, { fill: '#fff' })],
  uva: () => [L('M0-14V-28', C.verdeOsc, 5), [[-12, -8], [0, -10], [12, -8], [-6, 4], [6, 4], [0, 16]].map(([x, y]) => circ(x, y, 9, p('#8A5CF0', 4)))],
};
const celda = (t) => { const m = /^([a-l])(\d)$/.exec(t); return m ? [m[1].charCodeAt(0) - 97, Number(m[2]) - 1] : null; };
const culebra = {
  id: 'culebra', help: '`culebra:<columnas>x<filas>:<cuadros de la cola a la cabeza>:<fruta=cuadro,…>`, con cuadros como en el ajedrez pero con la fila 1 arriba (`b3,c3,d3`). Frutas: manzana, pera, cereza, uva.',
  list: () => ['9x6:b3,c3,d3,e3:cereza=h3,pera=e1,uva=b6,manzana=h6'], names: () => 'serpiente en su tablero',
  render(q) {
    const [t, cu, fr = ''] = q.split(':'), [, c, f] = (/^(\d+)x(\d+)$/.exec(t) ?? []).map(Number), K = cu.split(',').map(celda); if (!c || K.includes(null)) fallo('culebra', q, 'tamaño y cuadros');
    const s = Math.min(66, 560 / c), at = ([x, y]) => [14 + (x + 0.5) * s, 14 + (y + 0.5) * s], pts = K.map(at), d = `M${pts.map((v) => v.map(n).join(' ')).join('L')}`, h = pts.at(-1), u = pts.at(-2), gi = (Math.atan2(h[1] - u[1], h[0] - u[0]) * 180) / Math.PI;
    return lamina(c * s + 28, f * s + 28, [panel(14, 14, c, f, s, { fondo: '#1F7A67', reja: '#CFF5E4' }), Array.from({ length: c * f }, (_, i) => ((i % c) + Math.floor(i / c)) % 2 && rect(14 + (i % c) * s, 14 + Math.floor(i / c) * s, s, s, { fill: '#BBEED7' })),
      fr && fr.split(',').map((x) => { const [k, w] = x.split('='), v = celda(w); if (!FRUTA[k] || !v) fallo('culebra', q, `fruta «${x}»`); return mover(FRUTA[k](), ...at(v), s / 66); }),
      L(d, C.tinta, s * 0.74), L(d, ROSA, s * 0.74 - 10), pts.slice(0, -1).map(([x, y]) => circ(x, y, s * 0.13, { fill: '#FFC2D5' })),
      mover([L('M24 0H40M40 0l9-6M40 0l9 6', '#C22F3A', 4), P('M-20-27H8Q32-26 32 0T8 27H-20Q-30 0-20-27Z', p(ROSA)), [-1, 1].map((k) => [circ(9, k * 13, 8, { fill: '#fff' }), circ(12, k * 13, 4.5, { fill: C.tinta })])], ...h, s / 66, gi)]);
  },
};

// ---------- Cajas que se empujan ----------
const caja = (x, y, s, t) => [rect(x + 5, y + 5, s - 10, s - 10, p('#E8B878', 4), 6), L(`M${x + 15} ${y + 15}L${x + s - 15} ${y + s - 15}M${x + s - 15} ${y + 15}L${x + 15} ${y + s - 15}`, '#B47B3F', 6), rect(x + 14, y + 14, s - 28, s - 28, p('none', 4, '#B47B3F'), 3), t ? chapa(t, x + s / 2, y + s / 2, s * 0.27) : null];
const mozo = (x, y) => [elip(x, y + 4, 22, 17, p(AGUA, 4)), circ(x, y, 15, p('#F7C79C', 4)), P(`M${x - 17} ${y - 2}Q${x - 15} ${y - 20} ${x} ${y - 20}T${x + 17} ${y - 2}Q${x} ${y - 10} ${x - 17} ${y - 2}Z`, p(ROSA, 4)), circ(x - 5, y + 4, 2.4, { fill: C.tinta }), circ(x + 5, y + 4, 2.4, { fill: C.tinta })];
const sokoban = {
  id: 'sokoban', help: '`sokoban:<filas>`: `h` pared, `0` suelo, `c` caja, `w x y z` cajas con letra A, B, C y D, `m` marca, `j` mozo.',
  list: () => ['hhhhhhh/h00000h/h0jc0mh/h00000h/hhhhhhh'], names: () => 'almacén con cajas',
  render(q) {
    const F = filasDe(q), c = F[0].length, s = 62; if (F.some((f) => f.length !== c || f.some((x) => !/[h0cwxyzmj]/.test(x)))) fallo('sokoban', q, 'solo h, 0, c, w, x, y, z, m y j');
    return lamina(c * s + 12, F.length * s + 12, [rect(3, 3, c * s + 6, F.length * s + 6, p('#F6EBD6'), 12), F.map((f, i) => f.map((k, j) => {
      const x = 6 + j * s, y = 6 + i * s; if (k === 'h') return [rect(x, y, s, s, p('#7C76C9', 3), 4), L(`M${x} ${y + s / 2}H${x + s}M${x + s / 2} ${y}v${s / 2}M${x + s / 4} ${y + s / 2}v${s / 2}`, '#5A54A6', 4)];
      return [rect(x, y, s, s, p((i + j) % 2 ? '#F6EBD6' : '#EFE0C4', 0)), k === 'm' ? [circ(x + s / 2, y + s / 2, 19, p('#FFD5E2', 5, C.senal)), circ(x + s / 2, y + s / 2, 7, { fill: C.senal })] : k === 'j' ? mozo(x + s / 2, y + s / 2 + 2) : /[cwxyz]/.test(k) ? caja(x, y, s, k === 'c' ? '' : 'ABCD'['wxyz'.indexOf(k)]) : null];
    }))]);
  },
};

// ---------- Burbujas ----------
const BOLA = { r: '#F0524B', a: '#FFD03A', v: '#3FB56B', m: '#8A5CF0' };
const SENA = { r: 'M-9 0H9M0-9V9', a: 'M0-9L9 7H-9Z', v: 'M-9-5Q0 11 9-5', m: 'M-8-8L8 8M8-8L-8 8' }; // además del color, una marca: se distinguen sin ver los colores
const bola = (x, y, k, r = 31, o = {}) => [circ(x, y, r, { ...p(BOLA[k], 4), ...o }), L(SENA[k], '#fff', 5, { transform: `translate(${n(x)} ${n(y)})`, strokeOpacity: 0.85 }), L(`M${n(x - r * 0.66)} ${n(y - r * 0.16)}q${n(r * 0.1)} ${n(-r * 0.4)} ${n(r * 0.42)} ${n(-r * 0.48)}`, '#fff', 5)];
/** Bolas que explotan y que caen si la de color `k` se para en [fila, columna]. */
export function explotan(t, k, [f, c]) {
  const F = filasDe(t), M = new Map(); F.forEach((r, i) => r.forEach((x, j) => x !== '0' && M.set(`${i}.${j}`, x))); M.set(`${f}.${c}`, k);
  const junto = (s) => { const [i, j] = s.split('.').map(Number), d = i % 2 ? [0, 1] : [-1, 0]; return [[i, j - 1], [i, j + 1], ...d.flatMap((e) => [[i - 1, j + e], [i + 1, j + e]])].map((v) => v.join('.')).filter((v) => M.has(v)); };
  const grupo = (ini, vale) => { const v = new Set(ini), cola = [...ini]; while (cola.length) for (const x of junto(cola.pop())) if (!v.has(x) && vale(x)) { v.add(x); cola.push(x); } return v; };
  const e = grupo([`${f}.${c}`], (x) => M.get(x) === k); if (e.size < 3) return { explotan: 0, caen: 0 };
  e.forEach((x) => M.delete(x)); const techo = grupo([...M.keys()].filter((x) => x.startsWith('0.')), () => true); return { explotan: e.size, caen: M.size - techo.size };
}
const burbujas = {
  id: 'burbujas', help: '`burbujas:<filas>:tiro=<color>`: bolas `r a v m` (roja, amarilla, verde, morada; cada una con su marca) o `0`, al tresbolillo. `:camino=3.2` marca con puntos dónde se para el tiro (fila.columna) y `:letras=0.5,2.5`, grupos con letra en el techo.',
  list: () => ['rrvvaamm/0rv0a0m0:tiro=a:letras=0.5,2.5,4.5,6.5'], names: () => 'bolas de colores y un cañón',
  render(q) {
    const [t, ...op] = q.split(':'), F = filasDe(t), c = F[0].length, o = Object.fromEntries(op.map((x) => x.split('='))), s = 62, top = 58; if (!BOLA[o.tiro] || F.some((f) => f.length !== c)) fallo('burbujas', q, 'filas iguales y un tiro de color r, a, v o m');
    const at = (i, j) => [20 + (j + 0.5 + (i % 2 ? 0.5 : 0)) * s, top + 32 + i * 54], W = 40 + (c + 0.5) * s, H = Math.max(360, top + F.length * 54 + (o.camino ? 290 : 210)), cx = W / 2, cy = H - 56, des = o.camino && at(...o.camino.split('.').map(Number)), a = des ? (Math.atan2(des[0] - cx, cy - des[1]) * 180) / Math.PI : 0;
    return lamina(W, H, [rect(4, 4, W - 8, H - 8, p('#E4F4FF'), 18), rect(4, 4, W - 8, top - 6, p(REJA), 14), F.map((f, i) => f.map((k, j) => (k === '0' ? null : bola(...at(i, j), k)))),
      o.letras && o.letras.split(',').map((v, i) => chapa(LETRAS[i], 20 + (Number(v) + 0.5) * s, 30, 21, C.senal)),
      des && [L(`M${n(cx)} ${n(cy - 74)}L${n(des[0])} ${n(des[1] + 40)}`, C.tinta, 6, { strokeDasharray: '1 15' }), circ(...des, 30, { ...p('#fff', 5, BOLA[o.tiro]), strokeDasharray: '10 9' })],
      mover([P('M-26 0L-20-74H20L26 0Z', p(LILA)), L('M-12-18L-9-58', '#fff', 6)], cx, cy, 1, a), elip(cx, cy + 26, 62, 24, p(REJA)), bola(cx, cy - 2, o.tiro, 30)]);
  },
};

// ---------- Fichas que se suman ----------
const TONO = { 2: '#EDEBFF', 4: '#D5F4EE', 8: '#A6EBDD', 16: '#FFE29A', 32: '#FFC46B', 64: '#FF9F8A', 128: '#FF8DB3', 256: '#C79BFF' };
const ficha = (v, x, y, s) => [rect(x, y, s, s, p(TONO[v] ?? '#fff', 5), s * 0.14), letra(v, x + s / 2, y + s / 2, s * 0.5, { max: s * 0.76, peso: 15 })];
const fichas = {
  id: 'fichas', help: '`fichas:32+32`: dos fichas que se juntan y el hueco del resultado. `fichas:128,64,32,32` las pone en fila; con `/`, en varias filas (0 = hueco).',
  list: () => ['32+32', '128,64,32,32'], names: (q) => `fichas ${q.replaceAll(',', ', ')}`,
  render(q) {
    if (q.includes('+')) { const [a, b] = q.split('+'); return lamina(600, 190, [ficha(a, 14, 30, 130), ficha(b, 200, 30, 130), L('M150 74l16 21l-16 21M194 74l-16 21l16 21', C.senal, 8), raya(352, 95, 424, 95), duda(514, 95, 58)]); }
    const F = q.split('/').map((f) => f.split(',')), c = F[0].length, s = F.length > 2 ? 92 : 132; if (F.some((f) => f.length !== c || f.some((v) => v !== '0' && !TONO[v]))) fallo('fichas', q, 'potencias de 2, hasta 256, o 0');
    return lamina(c * (s + 10) + 30, F.length * (s + 10) + 30, [rect(4, 4, c * (s + 10) + 22, F.length * (s + 10) + 22, p(NOCHE), 20), F.map((f, i) => f.map((v, j) => { const x = 20 + j * (s + 10), y = 20 + i * (s + 10); return v === '0' ? rect(x, y, s, s, { fill: REJA }, 14) : ficha(v, x, y, s); }))]);
  },
};

// ---------- Luces ----------
/** Cómo queda el tablero si tocas [fila, columna]: cambian ella y las cuatro de al lado. */
export const toca = (t, f, c) => filasDe(t).map((r, i) => r.map((x, j) => (Math.abs(i - f) + Math.abs(j - c) < 2 ? String(1 - x) : x)).join('')).join('/');
const luces = {
  id: 'luces', help: '`luces:010/111/010`: luces encendidas (1) y apagadas (0). `:letras=11,33` pone A, B… en la fila y columna que digas, contando desde 1.',
  list: () => ['010/111/010'], names: () => 'cuadro de luces',
  render(q) {
    const [t, l] = q.split(':'), F = filasDe(t), s = 118, le = new Map((l?.split('=')[1] ?? '').split(',').filter(Boolean).map((v, i) => [v, LETRAS[i]])); if (F.some((f) => f.some((x) => !/[01]/.test(x)))) fallo('luces', q, 'ceros y unos');
    return lamina(F[0].length * s + 28, F.length * s + 28, [rect(4, 4, F[0].length * s + 20, F.length * s + 20, p(AZUL), 22), F.map((f, i) => f.map((x, j) => {
      const a = 14 + j * s, b = 14 + i * s, m = s / 2, k = le.get(`${i + 1}${j + 1}`), on = x === '1';
      return [rect(a + 8, b + 8, s - 16, s - 16, p(on ? '#FFF0A8' : '#4A4592'), 20), circ(a + m, b + m, 33, p(on ? SOL : '#6C66B5')), on ? L(`M${a + m} ${b + 22}v-4M${a + m} ${b + s - 22}v4M${a + 22} ${b + m}h-4M${a + s - 22} ${b + m}h4`, '#E58A00', 6) : L(`M${a + m - 17} ${b + m - 6}q3-10 11-13`, '#A8A3E0', 6), k ? letra(k, a + m, b + m + 1, 46, { color: on ? C.tinta : '#fff', peso: 17 }) : null];
    }))]);
  },
};

// ---------- Palas, ladrillos y rocas ----------
const campo = (w, h) => [rect(5, 5, w - 10, h - 10, p(AZUL), 14)];
const pala = (x, y, color, v = true) => (v ? rect(x - 12, y - 54, 24, 108, p(color), 9) : rect(x - 60, y - 9, 120, 18, p(color), 8));
const pelota = (x, y, r = 15) => circ(x, y, r, p('#fff', 4));
const pong = {
  id: 'pong', help: '`pong:derecha` (la pelota va hacia la pala de la derecha) o `pong:rebote` (va hacia la pared de arriba; cuatro puntos con letra a la derecha).',
  list: () => ['derecha', 'rebote'], names: (q) => (q === 'rebote' ? 'pelota que va a la pared de arriba' : 'partido de dos palas'),
  render(q) {
    const red = L('M310 26V334', REJA, 8, { strokeDasharray: '18 20' });
    if (q === 'derecha') return lamina(620, 360, [campo(620, 360), red, pala(44, 130, AGUA), pala(576, 220, ROSA), L('M196 126L330 174', REJA, 8, { strokeDasharray: '1 20' }), pelota(352, 182, 18), raya(384, 193, 458, 220, SOL, 9)]);
    if (q !== 'rebote') fallo('pong', q, 'derecha o rebote');
    // Sube de (90, 300) al techo (y = 26) y baja con la misma inclinación: acaba en x = 560 a la altura de la C.
    const b = [90, 300], top = 26, lado = 560, yC = 205, px = b[0] + ((b[1] - top) * (lado - b[0])) / ((b[1] - top) + (yC - top)); const t = 0.42;
    return lamina(620, 360, [campo(620, 360), L('M14 12H606', CIELO, 10), L(`M${n(b[0])} ${n(b[1])}L${n(b[0] + (px - b[0]) * t)} ${n(b[1] + (top - b[1]) * t)}`, REJA, 8, { strokeDasharray: '1 20' }), raya(b[0] + (px - b[0]) * t, b[1] + (top - b[1]) * t, px - 12, top + 11, SOL, 7), pelota(...b, 17), [44, 124, yC, 318].map((y, i) => [chapa('ABCD'[i], lado + 8, y, 23, C.senal)])]);
  },
};
const ladrillos = {
  id: 'ladrillos', help: '`ladrillos:recto` (la pelota sube en línea recta) o `ladrillos:rebote` (toca antes la pared de la izquierda). Cuatro ladrillos con letra.',
  list: () => ['recto', 'rebote'], names: () => 'pared de ladrillos y pelota',
  render(q) {
    const w = 640, h = 400, lw = 153, col = [ROSA, SOL, AGUA, LILA], pared = [Array.from({ length: 4 }, (_, j) => [rect(14 + j * lw, 16, lw, 44, p(col[(j + 2) % 4], 4), 6), rect(14 + j * lw, 60, lw, 54, p(col[j], 4), 6), letra('ABCD'[j], 14 + (j + 0.5) * lw, 87, 42, { peso: 17 })])];
    if (q === 'recto') { const b = [180, 330], a = [396, 114], t = 0.5; const m = [b[0] + (a[0] - b[0]) * t, b[1] + (a[1] - b[1]) * t]; return lamina(w, h, [campo(w, h), pared, pala(168, 366, CIELO, false), L(`M${b}L${m.map(n)}`, '#fff', 8, { strokeDasharray: '1 18' }), raya(m[0], m[1], m[0] + 36, m[1] - 36, SOL, 8), pelota(...b, 17)]); }
    if (q !== 'rebote') fallo('ladrillos', q, 'recto o rebote');
    // De (250, 350) a la pared (x = 26) y de ahí, con la misma inclinación, a (244, 114): el ladrillo B.
    const b = [246, 346], ax = 26, sl = (346 - 114) / ((246 - 26) + (244 - 26)), y1 = 346 - (246 - 26) * sl, t = 0.45, m = [b[0] + (ax - b[0]) * t, b[1] + (y1 - b[1]) * t];
    return lamina(w, h, [campo(w, h), pared, L('M12 122V388', CIELO, 10), pala(262, 374, CIELO, false), L(`M${b}L${m.map(n)}`, '#fff', 8, { strokeDasharray: '1 18' }), raya(m[0], m[1], ax + 12, y1 + 12 * sl, SOL, 8), pelota(...b, 17)]);
  },
};
const ROCA = 'M-50-12L-34-44L-4-50L22-42L50-20L46 14L30 42L-6 50L-36 38L-52 14Z';
const roca = (x, y, k, color = '#A9A3D8', giro = 0) => mover([P(ROCA, p(color, 5 / k)), circ(-14, -14, 11, p('#8C86C4', 4 / k)), circ(16, 12, 15, p('#8C86C4', 4 / k)), L('M-36-10l8-18', '#E4E1FA', 6)], x, y, k, giro);
const rocas = {
  id: 'rocas', help: '`rocas:grande` (una grande, dos medianas y un hueco) o `rocas:borde` (una nave que sale por arriba y cuatro letras abajo).',
  list: () => ['grande', 'borde'], names: (q) => (q === 'borde' ? 'nave que sale por arriba' : 'roca que se parte'),
  render(q) {
    const cielo = (w, h, k) => [rect(5, 5, w - 10, h - 10, p(AZUL), 16), Array.from({ length: k }, (_, i) => circ(30 + ((i * 97) % (w - 60)), 30 + ((i * 61) % (h - 60)), 2.5, { fill: '#B9B4F0' }))];
    if (q === 'grande') return lamina(660, 260, [cielo(660, 260, 16), roca(112, 130, 1.5), raya(206, 130, 256, 130, SOL, 9), roca(326, 74, 0.86, '#A9A3D8', 20), roca(326, 186, 0.86, '#A9A3D8', 150), raya(398, 130, 448, 130, SOL, 9), duda(548, 130, 56)]);
    if (q !== 'borde') fallo('rocas', q, 'grande o borde');
    const nave = [P('M0-46L32 34L0 16L-32 34Z', p(AGUA)), P('M-9 24L0 50L9 24L0 18Z', p(SOL, 4))];
    return lamina(600, 420, [cielo(600, 420, 20), roca(470, 150, 0.8), roca(120, 190, 0.55, '#A9A3D8', 90), mover(nave, 226, 92, 1), raya(226, 42, 226, 18, SOL, 8), L('M226 142V210', REJA, 8, { strokeDasharray: '1 18' }), [100, 226, 350, 500].map((x, i) => [L(`M${x - 26} 408H${x + 26}`, C.senal, 10), chapa('ABCD'[i], x, 372, 24, C.senal)])]);
  },
};

// ---------- Otros tableros ----------
const suelo = {
  id: 'suelo-pintado', help: '`suelo-pintado:<filas>`: cuadros pintados de morado (`m`) o amarillo (`a`).', list: () => ['mmaaaa/mmmaaa/mmaaam/mmmmaa'], names: () => 'suelo pintado de dos colores',
  render(q) {
    const F = filasDe(q), s = 84, c = F[0].length; if (F.some((f) => f.length !== c || f.some((x) => !/[ma]/.test(x)))) fallo('suelo-pintado', q, 'solo m y a');
    const brocha = (x, y, color, e) => mover([rect(-8, 0, 16, 66, p('#E8B878', 4), 6), P('M-26 4H26V-18H-26Z', p(C.gris, 4)), P('M-26-18H26V-44Q18-56 10-46Q2-60-8-46Q-18-58-26-44Z', p(color, 4))], x, y, 1, e);
    return lamina(c * s + 200, F.length * s + 24, [F.map((f, i) => f.map((x, j) => [rect(100 + j * s, 12 + i * s, s, s, p(x === 'm' ? '#8A5CF0' : '#FFD03A', 3)), x === 'm' ? L(`M${100 + j * s + 20} ${12 + i * s + 30}q12-14 24-4`, '#C9B0FF', 7) : circ(100 + j * s + 26, 12 + i * s + 28, 7, { fill: '#FFF0AE' })])), rect(100, 12, c * s, F.length * s, p('none', 7), 4), brocha(48, 170, '#8A5CF0', -12), brocha(c * s + 152, 170, '#FFD03A', 12)]);
  },
};
const enraya = {
  id: 'enraya', help: '`enraya:xwo/xoy/zvo`: tres en raya con `x`, `o`, `0` (vacía) y `w y z v` (vacías con las letras A, B, C y D).', list: () => ['xwo/xoy/zvo'], names: () => 'tres en raya empezado',
  render(q) {
    const F = filasDe(q), s = 120; if (F.length !== 3 || F.some((f) => f.length !== 3 || f.some((x) => !/[xo0wyzv]/.test(x)))) fallo('enraya', q, 'tres filas de tres');
    return lamina(390, 390, [rect(5, 5, 380, 380, p('#11352E'), 22), F.map((f, i) => f.map((k, j) => { const x = 15 + (j + 0.5) * s, y = 15 + (i + 0.5) * s; return k === 'x' ? L(`M${x - 30} ${y - 30}l60 60M${x + 30} ${y - 30}l-60 60`, '#7BF0C0', 14) : k === 'o' ? circ(x, y, 32, p('none', 14, '#FFD97A')) : k === '0' ? null : [circ(x, y, 27, { ...p('none', 4, '#5FA893'), strokeDasharray: '8 9' }), letra('ABCD'['wyzv'.indexOf(k)], x, y + 1, 38, { color: '#fff' })]; })), L('M135 26V364M255 26V364M26 135H364M26 255H364', '#4FA58C', 8)]);
  },
};
const PALO = (x, y, k, rojo) => mover(rojo ? P('M0 30C-34 4-34-24-14-26C-4-27 0-18 0-14C0-18 4-27 14-26C34-24 34 4 0 30Z', { fill: '#E23B3B' }) : [P('M0-30C-32-4-32 18-14 18C-6 18-3 12 0 8C3 12 6 18 14 18C32 18 32-4 0-30Z', { fill: C.tinta }), P('M-10 32Q0 24 0 6Q0 24 10 32Z', { fill: C.tinta })], x, y, k);
const solitario = {
  id: 'solitario', help: '`solitario:7r:8n,6r,6n,7n`: una carta sobre la mesa y cuatro con letras; `r` roja, `n` negra.', list: () => ['7r:8n,6r,6n,7n'], names: () => 'un siete rojo y cuatro cartas',
  render(q) {
    const [m, r = ''] = q.split(':'), lee = par(/^([2-9])([rn])$/), a = lee(m), xs = r.split(',').map(lee); if (!a || xs.length !== 4 || xs.includes(null)) fallo('solitario', q, '7r:8n,6r,6n,7n');
    const carta = ([v, c], x, y, k = 1) => mover([rect(-52, -74, 104, 148, p('#fff'), 12), letra(v, -28, -46, 42, { color: c === 'r' ? '#D32F2F' : C.tinta, peso: 16 }), PALO(0, 18, 1.15, c === 'r')], x, y, k);
    return lamina(700, 270, [rect(5, 5, 690, 260, p('#2C9C78'), 18), L('M196 34V236', '#1F7A5C', 6, { strokeDasharray: '4 16' }), mover(rect(-52, -74, 104, 148, p('#1F7A5C', 4, '#17614A'), 12), 104, 135), carta(a, 104, 135, 1.14), xs.map((z, i) => [carta(z, 272 + i * 118, 152, 0.94), chapa('ABCD'[i], 272 + i * 118, 50, 22)])]);
  },
};
export const familias = [tetro, giros, tetris, minas, culebra, sokoban, burbujas, fichas, luces, pong, ladrillos, rocas, suelo, enraya, solitario];
