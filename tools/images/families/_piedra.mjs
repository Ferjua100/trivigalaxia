// Piezas de piedra que comparten los monumentos: suelo, almenas, arcos, ventanas, tejados y agua. Sin paquetes.
import { C, P, circ, g, linea, mover, n, pinta, poli, rect } from './_trazo.mjs';

export const PIEDRA = '#C9CCDA'; export const PIEDRA2 = '#AEB3C8'; export const ARENA = '#EBCB90'; export const ARENA2 = '#CFA765';
export const CREMA = '#F7E7C8'; export const CREMA2 = '#F5DDAE'; export const MARMOL = '#F4EFE2'; export const MARMOL2 = '#DDD3BA'; export const TEJA = '#D9713F'; export const TEJA2 = '#A84E27';
export const PIZARRA = '#5B6B94'; export const PIZARRA2 = '#3E4A70'; export const SOMBRA = '#34406E'; export const HIERBA = '#8BD06B'; export const HIERBA2 = '#5FAE4B';
export const suelo = (w, y, col = '#9BD97C') => P(`M6 ${y}H${w - 6}`, pinta('none', 12, col));
/** Torre o muro con almenas: k dientes. */
export const almenado = (x, y, w, h, k, col = PIEDRA) => { const d = w / (2 * k - 1); let p = `M${n(x)} ${n(y + h)}V${n(y)}`; for (let i = 0; i < k; i++) p += `h${n(d)}${i < k - 1 ? `v18h${n(d)}v-18` : ''}`; return P(`${p}V${n(y + h)}Z`, pinta(col, 6)); };
export const sillares = (l) => P(l.map(([x, y, w = 26]) => `M${x} ${y}h${w}`).join(''), pinta('none', 5, PIEDRA2));
export const arcos = (x0, y, k, paso, w, h, fondo = '#fff') => Array.from({ length: k }, (_, i) => { const x = x0 + i * paso; return P(`M${n(x)} ${y + h}V${n(y + w / 2)}A${n(w / 2)} ${n(w / 2)} 0 0 1 ${n(x + w)} ${n(y + w / 2)}V${y + h}Z`, pinta(fondo, 5)); });

// ---------- Para los monumentos nuevos: casi todo devuelve trazados que se juntan en un solo <path> ----------
export const serie = (k, f) => Array.from({ length: k }, (_, i) => f(i));
/** Hueco con arco de medio punto, con arco apuntado y rectangular. (x, y) es la esquina de arriba a la izquierda. */
export const hueco = (x, y, w, h) => `M${n(x)} ${n(y + h)}v${n(w / 2 - h)}a${n(w / 2)} ${n(w / 2)} 0 0 1 ${n(w)} 0v${n(h - w / 2)}z`;
export const ojiva = (x, y, w, h) => `M${n(x)} ${n(y + h)}v${n(w * 0.8 - h)}q0-${n(w * 0.5)} ${n(w / 2)}-${n(w * 0.8)}q${n(w / 2)} ${n(w * 0.3)} ${n(w / 2)} ${n(w * 0.8)}v${n(h - w * 0.8)}z`;
export const caja = (x, y, w, h) => `M${n(x)} ${n(y)}h${n(w)}v${n(h)}h${n(-w)}z`;
/** Muchas formas iguales con el mismo color y borde. */
export const junta = (l, forma, col, ancho = 4, trazo) => P(l.map((a) => forma(...a)).join(''), pinta(col, ancho, trazo));
/** Rayas sueltas de un color: textura, juntas, dibujo del ladrillo. */
export const rayas = (d, col, ancho = 4) => P(d, pinta('none', ancho, col));
/** Almenas de cualquier tamaño: k dientes de `d` de hondo. */
export const almenas = (x, y, w, h, k, d, col, ancho = 6) => { const p = w / (2 * k - 1); return P(`M${n(x)} ${n(y + h)}V${n(y)}${serie(k, (i) => `h${n(p)}${i < k - 1 ? `v${d}h${n(p)}v-${d}` : ''}`).join('')}V${n(y + h)}Z`, pinta(col, ancho)); };
/** Tejado de cucurucho con la base en y, centrado en x. */
export const cono = (x, y, w, h, col = PIZARRA, ancho = 6) => P(`M${n(x - w / 2)} ${n(y)}L${n(x)} ${n(y - h)}L${n(x + w / 2)} ${n(y)}Z`, pinta(col, ancho));
/** Torre redonda con cucurucho: cx, pie, ancho, alto del muro y alto del tejado. */
export const torreon = (x, pie, w, h, techo, col = CREMA, tejado = PIZARRA) => [rect(x - w / 2, pie - h, w, h, pinta(col, 6)), cono(x, pie - h, w + 16, techo, tejado)];
export const cruz = (x, y, h = 24, ancho = 5) => P(`M${n(x)} ${n(y)}v${n(-h)}M${n(x - h * 0.3)} ${n(y - h * 0.68)}h${n(h * 0.6)}`, pinta('none', ancho));
/** Agua de una orilla a otra, con olas blancas. */
export const agua = (w, y, h, olas = [], col = C.agua) => [rect(6, y, w - 12, h, pinta(col, 6), 10), olas.length ? P(olas.map(([x, v]) => `M${x} ${v}q12-9 24 0t24 0`).join(''), pinta('none', 5, '#fff')) : ''];
/** Lo mismo a un lado y al otro: se dibuja la mitad y se repite en espejo. `w`: ancho del dibujo. */
export const espejo = (w, cuerpo, id = 'p1') => `${g(cuerpo, { id })}<use href="#${id}" transform="matrix(-1 0 0 1 ${n(w)} 0)"/>`;
/** Una pieza dibujada una vez y puesta en varios sitios: [x, y, escala?, giro?, espejo?]. */
export const pon = (id, pieza, sitios) => `<defs>${g(pieza, { id })}</defs>${sitios.map(([x, y, k = 1, giro = 0, da = 1]) => `<use href="#${id}" transform="translate(${n(x)} ${n(y)})${giro ? ` rotate(${n(giro)})` : ''}${k !== 1 || da !== 1 ? ` scale(${n2(k * da)} ${n2(k)})` : ''}"/>`).join('')}`;
const n2 = (v) => String(Math.round(v * 100) / 100);
/** Lo de dentro solo se ve en la forma `d`. */
export const recorta = (id, d, cuerpo) => `<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs>${g(cuerpo, { clipPath: `url(#${id})` })}`;
export { C, P, circ, g, linea, mover, n, pinta, poli, rect };
