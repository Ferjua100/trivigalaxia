// Planeta Píxel, dibujos hechos con cuadros: tallas, tonos, reflejos, baldosas y cajas de choque. Todos los muñecos son nuestros.
import { C, CIELO, L, ROSA, chapa, circ, fallo, lamina, letra, mover, n, p, raya, rect } from './_videojuegos.mjs';

// Un cuadro por letra; «.» es vacío. k tinta, b blanco y una letra por color.
const TINTE = { k: C.tinta, b: '#FFFFFF', r: '#F0524B', R: '#B92F45', a: '#FFD03A', A: '#E29A1E', v: '#57BF62', V: '#2B8A46', m: '#8A5CF0', M: '#5B36B8', c: '#62B6FF', t: '#35D0BA', T: '#179A88', p: '#FFC9A3', o: '#D99A55', O: '#8A5A2C', q: '#FF6B9A', Q: '#C93F78', g: '#C5CADF' };
export const DIBUJO = {
  pera: ['.....kk...', '....kVk...', '...kk.....', '...kvvk...', '..kvbvvk..', '..kvbvvk..', '.kvbvvvvk.', 'kvbvvvvVVk', 'kvvvvvvVVk', 'kvvvvvVVVk', '.kvvvVVVk.', '..kkkkkk..'],
  bicho: ['..k......k..', '..kk....kk..', '..kttttttk..', '.kttttttttk.', 'kttbbttbbttk', 'kttbkttkbttk', 'kttttttttttk', 'ktttqqqqtttk', '.kttttttttk.', '..kkkkkkkk..', '..kk....kk..', '.kkk....kkk.'],
};
const filas = (k) => DIBUJO[k];
/** Pinta filas de cuadros juntando los del mismo color: pesa poco. `traduce` cambia un color por otro. */
export function pinta(F, x, y, s, { traduce = (c) => TINTE[c], reja } = {}) {
  const por = new Map();
  F.forEach((f, i) => { for (let j = 0; j < f.length;) { let k = 1; while (f[j + k] === f[j]) k++; if (f[j] !== '.') por.set(f[j], (por.get(f[j]) ?? '') + `M${n(x + j * s)} ${n(y + i * s)}h${n(k * s)}v${n(s)}h${n(-k * s)}z`); j += k; } });
  const w = F[0].length * s, h = F.length * s;
  return [[...por].map(([c, d]) => `<path d="${d}" fill="${traduce(c)}"/>`), reja && L(`${Array.from({ length: F[0].length + 1 }, (_, j) => `M${n(x + j * s)} ${n(y)}v${n(h)}`).join('')}${Array.from({ length: F.length + 1 }, (_, i) => `M${n(x)} ${n(y + i * s)}h${n(w)}`).join('')}`, reja, 2)];
}
const GRIS = { k: '#1F2A24', b: '#E6EBDD', v: '#A9B59C', V: '#62705C' }, NEON = { k: '#2E2A6B', b: '#FFFFFF', v: '#FF6B9A', V: '#62B6FF' }, DOS = { k: '#16161F', b: '#FFFFFF', v: '#FFFFFF', V: '#FFFFFF' };
const pixel = {
  id: 'pixel', help: `\`pixel:<dibujo>\`, hecho con cuadros. Dibujos: ${Object.keys(DIBUJO).join(', ')}. La pera admite \`:gris\` (cuatro tonos), \`:dos\` (blanco y negro), \`:neon\` y \`:color\`.`,
  list: () => ['pera:gris', 'pera:color', 'pera:dos', 'pera:neon', 'bicho'], names: (q) => `${q.split(':')[0]} de cuadros`,
  render(q) {
    const [k, e] = q.split(':'), F = filas(k); if (!F || (e && !['gris', 'color', 'dos', 'neon'].includes(e))) fallo('pixel', q, 'un dibujo de la lista');
    const s = 30, w = F[0].length * s, h = F.length * s, T = { gris: GRIS, neon: NEON, dos: DOS }[e];
    if (!e) return lamina(w + 20, h + 20, pinta(F, 10, 10, s, { reja: '#1D174722' }));
    return lamina(w + 80, h + 80, [rect(5, 5, w + 70, h + 70, p({ gris: '#CBD5BE', neon: '#E8E4FF', dos: '#FFFFFF', color: '#FFF6DF' }[e]), 20), pinta(F, 40, 40, s, { traduce: (c) => (T ?? TINTE)[c] })]);
  },
};

/** Un corazón dibujado con `k` cuadros de lado. */
const enCorazon = (u, v) => { const x = (u - 0.5) * 2.35, y = 1.22 - v * 2.24; return (x * x + y * y - 1) ** 3 - x * x * y ** 3 <= 0; };
const tallas = {
  id: 'pixel-tallas', help: '`pixel-tallas:corazon`: el mismo corazón con cuadros medianos, muy grandes, pequeños y muy pequeños (A, B, C y D).', list: () => ['corazon'], names: () => 'cuatro corazones de cuadros',
  render(q) {
    if (q !== 'corazon') fallo('pixel-tallas', q, 'solo hay corazon');
    return lamina(760, 236, [13, 5, 19, 30].map((k, i) => { const L0 = 168, s = L0 / (k === 5 ? 7 : k), x = 12 + i * 188, F = k === 5 ? ['.qq.qq.', 'qqqqqqq', 'qqqqqQQ', '.qqqQQ.', '..qQQ..', '...Q...'] : Array.from({ length: k }, (_, f) => Array.from({ length: k }, (_, c) => (enCorazon((c + 0.5) / k, (f + 0.5) / k) ? (c / k > 0.62 ? 'Q' : 'q') : '.')).join('')); return [pinta(F, x, k === 5 ? 62 : 56, s, { reja: '#FFFFFF66' }), chapa('ABCD'[i], x + L0 / 2, 24, 21)]; }));
  },
};

const reflejo = (F) => F.map((f) => [...f].reverse().join(''));
/** El andarín: una bola con un pie delante y otro atrás. */
const ANDARIN = { base: ['....kkkk....', '..kkcccckk..', '.kcccccccck.', '.kccccccbbk.', 'kccccccckbck', 'kccccccckbck', 'kcccccccccck', 'kccccccqqqck', '.kcccccccck.', '..kkkkkkkk..'],
  pies: [['.kOOk..kk...', 'kOOOk.kOOk..', 'kkkkk.kkkk..'], ['...kOkkOk...', '...kOkkOk...', '...kkkkkk...'], ['...kk..kOOk.', '..kOOk.kOOOk', '..kkkk.kkkkk'], ['..kkkkkkkk..', '..kOOkkOOk..', '..kkkk.kkkk.'.slice(0, 12)]] };
const andar = (i) => [...ANDARIN.base, ...ANDARIN.pies[i]];
const espejo = {
  id: 'pixel-espejo', help: 'Un andarín de cuadros y su reflejo, con una flecha de ida y vuelta.', list: () => [''], names: () => 'un bicho y su reflejo',
  render() {
    const s = 20, F = andar(0), w = 12 * s; return lamina(2 * w + 190, 13 * s + 24, [pinta(F, 12, 12, s), pinta(reflejo(F), w + 178, 12, s), L(`M${w + 95} 16V${13 * s + 8}`, '#C9C4F2', 6, { strokeDasharray: '4 14' }), raya(w + 62, 118, w + 130, 118, C.senal, 8), raya(w + 130, 166, w + 62, 166, C.senal, 8)]);
  },
};
const pasos = {
  id: 'pasos', help: 'Los cuatro dibujos de un bicho que anda, con letras.', list: () => [''], names: () => 'cuatro dibujos de un bicho andando',
  render: () => lamina(840, 236, [0, 1, 2, 3].map((i) => [rect(8 + i * 208, 6, 200, 224, p(['#FFF3D6', '#DDF7F1', '#FFE3EC', '#E9E4FF'][i], 4), 18), pinta(andar(i), 24 + i * 208, 48 - (i % 2) * 8, 14), chapa('ABCD'[i], 34 + i * 208, 30, 19), L(`M${20 + i * 208} 219h176`, '#C9C4F2', 5)])),
};
export const MAPA = ['hbshwww', 'hcshhww', 'hhssssw', 'bbhshcw', 'hhhsbhw'];
const BALDOSA = {
  h: () => [rect(0, 0, 80, 80, { fill: '#8EDB7C' }), L('M18 30l5-9l5 9M52 62l5-9l5 9', '#4FA553', 5)], w: () => [rect(0, 0, 80, 80, { fill: '#62B6FF' }), L('M12 28q8-8 16 0t16 0M34 58q8-8 16 0t16 0', '#fff', 5)],
  s: () => [rect(0, 0, 80, 80, { fill: '#F3DDA0' }), circ(22, 24, 4, { fill: '#C9A453' }), circ(56, 52, 4, { fill: '#C9A453' }), circ(30, 62, 3, { fill: '#C9A453' })],
  b: () => [BALDOSA.h()[0], rect(34, 46, 12, 24, p('#9A6A3F', 4), 2), circ(40, 32, 23, p('#2F9A55', 4)), L('M28 30q2-9 10-10', '#BFF0CB', 5)], c: () => [BALDOSA.h()[0], rect(18, 38, 44, 32, p('#FFF3D6', 4), 2), `<path d="M10 40L40 12L70 40Z" fill="#FF6B9A" stroke="${C.tinta}" stroke-width="4" stroke-linejoin="round"/>`, rect(33, 50, 14, 20, p('#8A5A2C', 3))],
};
const baldosas = {
  id: 'baldosas', help: 'Un mapa visto desde arriba hecho con cinco baldosas que se repiten.', list: () => [''], names: () => 'mapa de baldosas',
  render: () => lamina(7 * 80 + 16, 5 * 80 + 16, [MAPA.map((f, i) => [...f].map((c, j) => mover(BALDOSA[c](), 8 + j * 80, 8 + i * 80))), L(`${Array.from({ length: 6 }, (_, j) => `M${88 + j * 80} 8v400`).join('')}${Array.from({ length: 4 }, (_, i) => `M8 ${88 + i * 80}h560`).join('')}`, '#1D1747', 2, { strokeOpacity: 0.35 }), rect(8, 8, 560, 400, p('none', 7), 4)]),
};
const choque = {
  id: 'cajas-choque', help: 'Cuatro parejas de bichos dentro de su caja de puntos; solo se montan las cajas de la D.', list: () => [''], names: () => 'parejas de bichos con su caja',
  render() {
    const B = filas('bicho'), s = 8, l = 12 * s + 12, caja = (x, y, c) => [rect(x, y, l, l, { fill: c, fillOpacity: 0.16 }), pinta(B, x + 6, y + 6, s, { traduce: (k) => (k === 't' ? c : TINTE[k]) }), rect(x, y, l, l, { ...p('none', 4, c === ROSA ? C.senal : '#2457B8'), strokeDasharray: '9 8' })];
    const par = [[[10, 50], [140, 50]], [[10, 20], [130, 136]], [[56, 12], [70, 134]], [[18, 22], [108, 112]]];
    return lamina(600, 600, par.map(([a, b], i) => { const x = 10 + (i % 2) * 295, y = 10 + Math.floor(i / 2) * 295; return [rect(x, y, 285, 285, p('#FBFAFF', 4), 18), mover([caja(...a, ROSA), caja(...b, CIELO)], x + 12, y + 14), chapa('ABCD'[i], x + 258, y + 27, 21)]; }));
  },
};
export const familias = [pixel, tallas, espejo, pasos, baldosas, choque];
