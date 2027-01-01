// Piezas que comparten los dibujos de Planeta Golazo: el campo a escala, las fichas de pizarra, balones y futbolistas que se colocan por articulaciones.
// Todo es nuestro: camisetas con colores lisos o dibujos geométricos, sin escudos, marcas, patrocinadores ni nada que copie una equipación, un balón o una copa de verdad.
import { C, L, P, cabeza, chapa, circ, elip, g, lamina, letra, linea, mover, n, p, pon, poli, rect, sueltos, tubo } from './_cine.mjs';
import { fallo } from './_trazo.mjs';

export const HIERBA = '#7FCB70', HIERBA2 = '#8FD680', CAL = '#FFFFFF', NARANJA = '#FF8A1F', AZUL = '#2F5FC4', NOCHE = '#22406B', CREMA = '#F7F4EA', MARCA = '#FFD03A', JUEZ = '#3A3760';

// ---------- El campo, en metros (105 × 68) ----------
/** Campo visto desde arriba entre los metros `x0` y `x1`, a `k` píxeles por metro. `X` e `Y` pasan de metros a dibujo; `marca` resalta una parte. */
export function campo({ k = 3.7, x0 = 0, x1 = 105, margen = 14, marca = '', cuerpo = () => '', antiguo = false } = {}) {
  const X = (m) => margen + (m - x0) * k, Y = (m) => margen + m * k, w = (x1 - x0) * k + margen * 2, h = 68 * k + margen * 2, r = (a, b, c, d, o) => rect(X(a), Y(b), (c - a) * k, (d - b) * k, o);
  const cal = p('none', 4, CAL), vivo = p(MARCA, 4, CAL), raya = (d) => [L(d, C.tinta, 13), L(d, MARCA, 7)];
  const arco = (cx, lado) => { const dx = 5.5, dy = Math.sqrt(9.15 ** 2 - dx ** 2), s = lado; return `M${n(X(cx + s * dx))} ${n(Y(34 - dy))}A${n(9.15 * k)} ${n(9.15 * k)} 0 0 ${s > 0 ? 1 : 0} ${n(X(cx + s * dx))} ${n(Y(34 + dy))}`; };
  const rincon = (x, y, a) => `M${n(X(x) + a[0])} ${n(Y(y))}A${n(2.2 * k)} ${n(2.2 * k)} 0 0 ${a[2]} ${n(X(x))} ${n(Y(y) + a[1])}`, q = 2.2 * k;
  const izq = x0 <= 0, der = x1 >= 105, medio = x0 < 52.5;
  const lineas = [
    marca === 'centro' ? '' : '', r(Math.max(0, x0), 0, Math.min(105, x1), 68, cal),
    medio ? [linea(X(52.5), Y(0), X(52.5), Y(68), 4, CAL), circ(X(52.5), Y(34), 9.15 * k, marca === 'circulo' ? vivo : cal), marca === 'circulo' ? linea(X(52.5), Y(24.85), X(52.5), Y(43.15), 4, CAL) : '', circ(X(52.5), Y(34), 4, { fill: CAL })] : '',
    [izq && 0, der && 105].filter((x) => x !== false).map((x) => {
      const s = x ? -1 : 1, caja = (a, b, o) => r(Math.min(x, x + s * a), 34 - b, Math.max(x, x + s * a), 34 + b, o), pinta1 = marca && x === 105;
      return antiguo ? [L(`M${n(X(x + s * 11))} ${n(Y(0))}V${n(Y(68))}`, CAL, 4)] : [
        caja(16.5, 20.16, pinta1 && marca === 'area-grande' ? vivo : cal), caja(5.5, 9.16, pinta1 && marca === 'area-pequena' ? vivo : cal), L(arco(x + s * 11, s), CAL, 4),
        pinta1 && marca === 'media-luna' ? raya(arco(x + s * 11, s)) : '', circ(X(x + s * 11), Y(34), 4, { fill: CAL }), pinta1 && marca === 'punto' ? circ(X(x + s * 11), Y(34), 10, p(MARCA, 4)) : '',
      ]; }),
    [izq && 0, der && 105].filter((x) => x !== false).map((x) => { const s = x ? -1 : 1; return [[0, 1], [68, -1]].map(([y, t]) => { const d = rincon(x, y, [s * q, t * q, s * t > 0 ? 1 : 0]); return [L(d, CAL, 4)]; }); }),
    // porterías, por fuera de la raya
    [izq && 0, der && 105].filter((x) => x !== false).map((x) => rect(x ? X(105) : X(0) - 9, Y(34 - 4.5), 9, 9 * k, p('#fff', 3))),
    marca === 'banda' ? raya(`M${n(X(x0 + 1))} ${n(Y(68))}H${n(X(x1 - 1))}`) : '', marca === 'meta' ? [raya(`M${n(X(105))} ${n(Y(1))}V${n(Y(67))}`)] : '',
    marca === 'esquina' ? [P(`M${n(X(105))} ${n(Y(0))}H${n(X(105) - 7 * k)}A${n(7 * k)} ${n(7 * k)} 0 0 0 ${n(X(105))} ${n(Y(0) + 7 * k)}Z`, p(MARCA, 4))] : '',
  ];
  const franjas = Array.from({ length: Math.ceil((x1 - x0) / 10.5) }, (_, i) => (i % 2 ? r(x0 + i * 10.5, 0, Math.min(x1, x0 + (i + 1) * 10.5), 68, { fill: HIERBA2 }) : ''));
  return [w, h, [rect(2, 2, w - 4, h - 4, p(HIERBA, 4), 12), franjas, lineas, cuerpo({ X, Y, k })]];
}
/** Ficha de pizarra: redonda y naranja, o cuadrada y azul (se distinguen también por la forma). */
export const ficha = (x, y, txt = '', { rival = false, r = 13, color, aro = false } = {}) => [aro ? circ(x, y, r + 8, p('none', 4, C.senal)) : '', rival ? rect(x - r, y - r, r * 2, r * 2, p(color ?? AZUL, 4), 5) : circ(x, y, r, p(color ?? NARANJA, 4)), txt !== '' ? letra(txt, x, y, r * 1.55, { color: rival ? '#fff' : C.tinta, peso: 17 }) : ''];
export const bola = (x, y, r = 8) => [circ(x, y, r, p('#fff', 3.5)), circ(x, y, r * 0.36, { fill: C.tinta })];
/** Flecha de pase (a trazos) o de carrera (seguida). */
export function flecha(x1, y1, x2, y2, { trazos = true, color = '#fff', w = 5 } = {}) {
  const a = Math.atan2(y2 - y1, x2 - x1), c = Math.cos(a), s = Math.sin(a), bx = x2 - c * 13, by = y2 - s * 13;
  return [P(`M${n(x1)} ${n(y1)}L${n(bx)} ${n(by)}`, { ...p('none', w + 4, C.tinta) }), P(`M${n(x1)} ${n(y1)}L${n(bx)} ${n(by)}`, { ...p('none', w, color), ...(trazos ? { strokeDasharray: '9 9', strokeLinecap: 'butt' } : {}) }), poli([[x2, y2], [bx - s * 10, by + c * 10], [bx + s * 10, by - c * 10]], p(color, 3.5))];
}
export const marcaLetra = (t, x, y, r = 15) => chapa(t, x, y, r);

// ---------- Balones ----------
const penta = (x, y, r, giro = 0) => `M${Array.from({ length: 5 }, (_, i) => { const a = ((giro + i * 72 - 90) * Math.PI) / 180; return `${n(x + r * Math.cos(a))} ${n(y + r * Math.sin(a))}`; }).join('L')}Z`;
/** Balón de piezas blancas y negras, centrado en (0, 0) y de radio 50. */
export const balon = () => { const r = 50, pts = [0, 72, 144, 216, 288]; return [circ(0, 0, r, p('#fff')), pts.map((a) => { const t = ((a - 90) * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t); return [L(`M${n(18 * c)} ${n(18 * s)}L${n(33 * c)} ${n(33 * s)}`, C.tinta, 3.5), P(`M${n(33 * c)} ${n(33 * s)}L${n(44 * Math.cos(t - 0.3))} ${n(44 * Math.sin(t - 0.3))}A50 50 0 0 1 ${n(44 * Math.cos(t + 0.3))} ${n(44 * Math.sin(t + 0.3))}Z`, { fill: C.tinta }), P(`M${n(49 * Math.cos(t - 0.3))} ${n(49 * Math.sin(t - 0.3))}L${n(33 * c)} ${n(33 * s)}L${n(49 * Math.cos(t + 0.3))} ${n(49 * Math.sin(t + 0.3))}A50 50 0 0 0 ${n(49 * Math.cos(t - 0.3))} ${n(49 * Math.sin(t - 0.3))}Z`, { fill: C.tinta })]; }), P(penta(0, 0, 18), { fill: C.tinta })]; };
export const balonEn = (x, y, r = 20) => mover(balon(), x, y, r / 50);

// ---------- Futbolistas ----------
const TONOS = { nina: 'nina', nino: 'nino', otro: 'otro', otra: 'otra', maestra: 'maestra' };
const PIEL = { nina: '#B97A4B', nino: '#F7C79C', otro: '#8C5A3A', otra: '#FBD3AE', maestra: '#E8B288' };
const bota = ([x, y], dir, color) => { const s = dir < 0 ? -1 : 1; return P(`M${n(x - s * 11)} ${n(y - 9)}H${n(x + s * 5)}Q${n(x + s * 21)} ${n(y - 6)} ${n(x + s * 21)} ${n(y + 7)}H${n(x - s * 11)}Z`, p(color, 4)); };
/**
 * Futbolista colocado por articulaciones, en coordenadas del dibujo. `cuello` y `cadera` dan el tronco; `brazos` y `piernas`, dos listas [codo, mano] y [rodilla, pie].
 * El primero de cada par va por detrás. `mira`: 1 a la derecha, -1 a la izquierda (hacia dónde apuntan las botas).
 */
export function futbolista({ quien = 'nina', cuello, cadera, cabeza: cab, brazos, piernas, color = NARANJA, corto = '#fff', medias = color, botas = C.tinta, guantes = false, mira = 1, giro = 0, cara = {}, k = 0.62, manga = true, pecho = '' }) {
  const piel = PIEL[TONOS[quien]], u = (a, b) => `M${n(a[0])} ${n(a[1])}L${n(b[0])} ${n(b[1])}`;
  const dx = cadera[0] - cuello[0], dy = cadera[1] - cuello[1], d = Math.hypot(dx, dy), nx = -dy / d, ny = dx / d;
  const hombro = (s) => [cuello[0] + nx * 15 * s + dx * 0.1, cuello[1] + ny * 15 * s + dy * 0.1], ingle = (s) => [cadera[0] + nx * 8 * s, cadera[1] + ny * 8 * s];
  const brazo = ([codo, mano], s) => { const h = hombro(s), m = [(h[0] + codo[0] * 1.6) / 2.6, (h[1] + codo[1] * 1.6) / 2.6]; return [L(`${u(h, codo)}L${n(mano[0])} ${n(mano[1])}`, C.tinta, 20), L(`${u(h, codo)}L${n(mano[0])} ${n(mano[1])}`, piel, 11), manga ? [L(u(h, m), C.tinta, 25), L(u(h, m), color, 16)] : '', guantes ? [circ(...mano, 14, p('#FFD03A', 4)), L(`M${n(mano[0] - 5)} ${n(mano[1] - 5)}v7M${n(mano[0] + 3)} ${n(mano[1] - 6)}v7`, C.tinta, 3)] : circ(...mano, 8, p(piel, 4))]; };
  const pierna = ([rod, pie], s, dir = mira) => { const a = ingle(s), m = [(a[0] + rod[0] * 1.5) / 2.5, (a[1] + rod[1] * 1.5) / 2.5]; return [L(`${u(a, rod)}L${n(pie[0])} ${n(pie[1])}`, C.tinta, 23), L(u(a, rod), piel, 14), L(u([rod[0] * 0.8 + pie[0] * 0.2, rod[1] * 0.8 + pie[1] * 0.2], pie), medias, 14), bota(pie, dir, botas), L(u(a, m), C.tinta, 30), L(u(a, m), corto, 21)]; };
  const ancho = 19, t = [[cuello[0] + nx * ancho, cuello[1] + ny * ancho], [cadera[0] + nx * ancho * 0.9, cadera[1] + ny * ancho * 0.9], [cadera[0] - nx * ancho * 0.9, cadera[1] - ny * ancho * 0.9], [cuello[0] - nx * ancho, cuello[1] - ny * ancho]];
  const c = cab ?? [cuello[0] - (dx / d) * 27, cuello[1] - (dy / d) * 27];
  return [brazo(brazos[0], 1), pierna(piernas[0], 1, piernas[0][2]), L(u(cuello, c), C.tinta, 18), L(u(cuello, c), piel, 9), poli(t, p(color, 5)), pecho, pierna(piernas[1], -1, piernas[1][2]), P(`M${n(t[1][0])} ${n(t[1][1])}L${n(t[2][0])} ${n(t[2][1])}`, p('none', 5)), mover(cabeza(quien, cara), c[0], c[1], k, giro), brazo(brazos[1], -1)];
}
/** De pie en (x, y), mirando de frente: la pose de quien espera. */
export const dePie = (x, y, o = {}) => futbolista({ cuello: [x, y - 122], cadera: [x, y - 74], brazos: [[[x - 34, y - 98], [x - 32, y - 70]], [[x + 34, y - 98], [x + 32, y - 70]]], piernas: [[[x - 12, y - 42], [x - 13, y - 8], -1], [[x + 12, y - 42], [x + 13, y - 8], 1]], ...o });

export const cesped = (w, y, h = 400) => [rect(-5, y, w + 10, h, { fill: HIERBA }), linea(-5, y, w + 5, y, 5)];
/** Portería de frente, con la raya en y = `y`. */
export const porteria = (x, y, w, h, { red = true, palo = 9, fondo = '#EAF4FF', hueco = 15 } = {}) => [
  red ? [rect(x, y - h, w, h, { fill: fondo }), L(Array.from({ length: Math.floor(w / hueco) }, (_, i) => `M${n(x + (i + 1) * hueco)} ${n(y - h)}V${n(y)}`).join('') + Array.from({ length: Math.floor(h / hueco) }, (_, i) => `M${n(x)} ${n(y - h + (i + 1) * hueco)}H${n(x + w)}`).join(''), '#A9B6D6', 2)] : '',
  L(`M${x} ${y}V${y - h}H${x + w}V${y}`, C.tinta, palo + 8), L(`M${x} ${y}V${y - h}H${x + w}V${y}`, '#fff', palo)];
export { C, L, P, cabeza, chapa, circ, elip, fallo, g, lamina, letra, linea, mover, n, p, pon, poli, rect, sueltos, tubo };
