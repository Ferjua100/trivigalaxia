// La habitación: sus medidas, la pared, el suelo, el techo, la puerta y la ventana. Lo quieto se pinta una vez; aquí no hay estado.
// Todo va en unidades de la habitación: 1000 × 620. Pared del fondo de (78,34) a (922,392); el suelo baja hasta 620.
import { marco, boca, redonda, deCasa } from './marcos.js';
import { azarDe, papel, suelo, DIBUJITO, veta } from './papeles.js';
import { lienzo } from '../planeta/arte.js';
import * as CIELO from '../planeta/cielo.js';
export const X0 = 78, X1 = 922, Y0 = 34, Y1 = 392, W = 1000, H = 620, TAU = Math.PI * 2;
const TINTA = '#4A2A2A', entre = (v, a, b) => Math.max(a, Math.min(b, v));
/** Lo hondo que está un punto del suelo: 0 al fondo, 1 delante. */
export const hondo = (y) => entre((y - Y1) / (H - Y1), 0, 1);
export const escala = (y) => .8 + .3 * hondo(y);
/** Primer punto de suelo bajando desde (x, y): en las esquinas, la pared de lado también acaba en suelo. */
export const sueloEn = (x) => (x < X0 ? Y1 + (X0 - x) / X0 * (H - Y1) : x > X1 ? Y1 + (x - X1) / (W - X1) * (H - Y1) : Y1);
export const aSuelo = (x, y) => { x = entre(x, 2, 998); return { x, y: entre(y, sueloEn(x), H) }; };
export const aPared = (x, y) => ({ x: entre(x, X0, X1), y: entre(y, Y0, Y1) });
const quad = (x, p) => { x.beginPath(); p.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); };
const FONDO = [[X0, Y0], [X1, Y0], [X1, Y1], [X0, Y1]], SUELO = [[X0, Y1], [X1, Y1], [W, H], [0, H]], TECHO = [[0, 0], [W, 0], [X1, Y0], [X0, Y0]], IZQ = [[0, 0], [X0, Y0], [X0, Y1], [0, H]], DER = [[W, 0], [X1, Y0], [X1, Y1], [W, H]];
export const caminoSuelo = (x) => quad(x, SUELO);

const planos = new Map();
/** Un papel o un suelo, plano. Se guarda el último de cada, que es lo que se vuelve a pedir. */
function plano(que, id, w, h, D) { const k = `${que}|${id}|${w}|${D.toFixed(2)}`; let c = planos.get(k); if (c) return c; c = lienzo(w * D, h * D); const x = c.getContext('2d'); x.scale(D, D); (que === 's' ? suelo(id) : papel(id)).pinta(x, w, h, azarDe(id + w)); if (planos.size > 9) planos.delete(planos.keys().next().value); planos.set(k, c); return c; }

/** Todo lo quieto de detrás. E: { U (px por unidad), ox, oy, w, h (en px), D } · d: { casa, papel, suelo } */
export function pintaFondo(x, E, d, luz, { sinMarco = false } = {}) {
  const { U, ox, oy, w, h, D } = E, k = U * D; x.setTransform(1, 0, 0, 1, 0, 0); x.setTransform(k, 0, 0, k, ox * D, oy * D);
  if (!sinMarco) marco(x, d.casa, { x0: -ox / U - 2, y0: -oy / U - 2, x1: (w - ox) / U + 2, y1: (h - oy) / U + 2 }, luz);
  x.save(); x.beginPath(); boca(x, d.casa); x.clip(); habitacion(x, d, Math.min(2, k)); x.restore();
}
/** Techo, vigas y rodapié de cada casa (los demás, crema y madera). */
const REMATE = { roca: ['#6E5F78', null, '#A596AB'], iglu: ['#E9F7FE', null, '#FFFFFF'], nube: ['#FFFFFF', null, '#FFFFFF'], capsula: ['#D3DCEA', '#8E9BB8', '#F3F6FB'], torre: ['#C9BDA9', '#8A5430', '#D9CEBA'], calabaza: ['#FFC27A', '#C96A26', '#FFE3B4'], arbol: ['#D8AE7C', '#8E5B36', '#D8AE7C'], barco: ['#C98B50', '#7A4826', '#8C5630'], playa: ['#EFD49A', '#B98647', '#C99A5A'], colina: ['#F0DDB8', '#8E5732', '#C98B57'], caracol: ['#F6DDAE', null, '#FFF3DE'], magdalena: ['#FFF3E6', '#F7B7C6', '#FFF8F0'], caravana: ['#FFF9EE', '#5FBFAE', '#FFFFFF'], invernadero: ['#BFE9F2', null, '#58A37C'] };
export function habitacion(x, d, D, hasta = W) {
  const [CT, CV, CR] = REMATE[String(d.casa).replace(/^casa-/, '').split(':')[0]] ?? ['#FBEBD3', '#C08D5C', '#FFF6E6'];
  const P = plano('p', d.papel, X1 - X0, Y1 - Y0, D), L = plano('p', d.papel, 240, Y1 - Y0, D), S = plano('s', d.suelo, W, 420, D), cristal = String(d.casa).includes('invernadero');
  x.save(); if (hasta < W) { x.beginPath(); x.rect(0, 0, hasta, H); x.clip(); }
  // paredes de lado, a tiras; más oscuras cuanto más cerca
  for (const l of [0, 1]) for (let i = 0, n = 40; i < n; i++) { const t = i / n, a = X0 * t, b0 = Y0 * t, b1 = H - (H - Y1) * t, fw = L.width / n; x.drawImage(L, (l ? n - 1 - i : i) * fw, 0, fw, L.height, l ? W - a - X0 / n - .4 : a - .4, b0, X0 / n + .8, b1 - b0); }
  x.drawImage(P, X0, Y0, X1 - X0, Y1 - Y0);
  for (const [q, a, b] of [[IZQ, 0, X0], [DER, W, X1]]) { const g = x.createLinearGradient(a, 0, b, 0); g.addColorStop(0, 'rgba(46,22,62,.5)'); g.addColorStop(1, 'rgba(46,22,62,.24)'); quad(x, q); x.fillStyle = g; x.fill(); }
  // suelo, a filas con su perspectiva
  const n = 114, prof = (v) => (1 / 844 - 1 / (844 + 156 * v)) / (1 / 844 - 1 / W); for (let i = 0; i < n; i++) { const v = i / n, u = (i + 1) / n, y = Y1 + (H - Y1) * v, a = X0 * (1 - v), s0 = prof(v) * S.height, s1 = prof(u) * S.height; x.drawImage(S, 0, s0, S.width, Math.max(1, s1 - s0), a, y, W - 2 * a, (H - Y1) / n + .7); }
  // techo
  quad(x, TECHO); x.fillStyle = CT; x.fill(); if (cristal) { x.strokeStyle = '#4E9A74'; x.lineWidth = 5; for (let i = 0; i <= 8; i++) { x.beginPath(); x.moveTo(i * 125, 0); x.lineTo(X0 + (X1 - X0) * i / 8, Y0); x.stroke(); } } else if (CV) for (let i = 0; i <= 6; i++) { const a = i / 6, b = a + .018; quad(x, [[a * W - 9, 0], [b * W + 9, 0], [X0 + (X1 - X0) * b, Y0], [X0 + (X1 - X0) * a, Y0]]); x.fillStyle = CV; x.fill(); x.fillStyle = 'rgba(60,26,40,.2)'; x.fill(); }
  // sombras de rincón: lo que da el fondo
  const sombra = (q, g) => { quad(x, q); x.fillStyle = g; x.fill(); }, lin = (a, b, c, e, ...p) => { const g = x.createLinearGradient(a, b, c, e); p.forEach(([t, f]) => g.addColorStop(t, f)); return g; };
  sombra(FONDO, lin(0, Y0, 0, Y0 + 92, [0, 'rgba(52,22,60,.42)'], [.35, 'rgba(52,22,60,.15)'], [1, 'rgba(52,22,60,0)'])); sombra(FONDO, lin(X0, 0, X0 + 110, 0, [0, 'rgba(52,22,60,.28)'], [1, 'rgba(52,22,60,0)'])); sombra(FONDO, lin(X1, 0, X1 - 110, 0, [0, 'rgba(52,22,60,.28)'], [1, 'rgba(52,22,60,0)']));
  sombra(SUELO, lin(0, Y1, 0, Y1 + 74, [0, 'rgba(52,18,44,.46)'], [.4, 'rgba(52,18,44,.16)'], [1, 'rgba(52,18,44,0)'])); sombra(SUELO, lin(0, H, 0, H - 40, [0, 'rgba(52,18,44,.22)'], [1, 'rgba(52,18,44,0)']));
  const g = x.createRadialGradient(500, 430, 40, 500, 330, 640); g.addColorStop(0, 'rgba(255,236,190,.26)'); g.addColorStop(.6, 'rgba(255,220,170,.05)'); g.addColorStop(1, 'rgba(56,20,66,.24)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  // moldura arriba y rodapié abajo, con su canto de luz
  for (const [y, a, c] of [[Y0, 10, CR], [Y1 - 15, 15, CR]]) { x.fillStyle = c; x.fillRect(X0, y, X1 - X0, a); x.fillStyle = 'rgba(96,52,60,.26)'; x.fillRect(X0, y + a - 3, X1 - X0, 3); x.strokeStyle = 'rgba(84,48,56,.55)'; x.lineWidth = 1.5; x.strokeRect(X0, y, X1 - X0, a); }
  for (const [a, b] of [[0, X0], [W, X1]]) { quad(x, [[a, H], [b, Y1], [b, Y1 - 15], [a, H - 25]]); x.fillStyle = CR; x.fill(); x.fillStyle = 'rgba(60,26,60,.2)'; x.fill(); x.strokeStyle = 'rgba(84,48,56,.55)'; x.stroke(); }
  x.strokeStyle = 'rgba(74,38,56,.6)'; x.lineWidth = 2.2; x.beginPath(); for (const [a, b] of [[0, X0], [W, X1]]) { x.moveTo(a, 0); x.lineTo(b, Y0); x.lineTo(b, Y1); x.lineTo(a, H); } x.stroke(); puerta(x, d.casa); x.restore();
}
// ───────── la puerta, en la pared de la izquierda. (u, v): 0-1 a lo largo de la pared (de delante al fondo) y de abajo arriba
export const enIzq = (u, v) => { const x = X0 * u, a = Y0 * u, b = H - (H - Y1) * u; return [x, b - (b - a) * v]; };
export const enDer = (u, v) => { const [x, y] = enIzq(u, v); return [W - x, y]; };
export const PUERTA = { u0: .13, u1: .78, v: .6 };
function puerta(x, casa) {
  const { u0, u1, v } = PUERTA, m = (u0 + u1) / 2, arco = (d) => { x.beginPath(); x.moveTo(...enIzq(u0 - d, 0)); x.lineTo(...enIzq(u0 - d, v - .1)); x.quadraticCurveTo(...enIzq(u0 - d, v + .02 + d), ...enIzq(m, v + .02 + d)); x.quadraticCurveTo(...enIzq(u1 + d, v + .02 + d), ...enIzq(u1 + d, v - .1)); x.lineTo(...enIzq(u1 + d, 0)); x.closePath(); };
  arco(.08); x.fillStyle = '#D9A066'; x.fill(); x.lineWidth = 3; x.strokeStyle = TINTA; x.stroke(); arco(0); const g = x.createLinearGradient(0, 0, X0, 0); g.addColorStop(0, '#8A4F2C'); g.addColorStop(1, '#B06C3E'); x.fillStyle = g; x.fill(); x.stroke();
  x.lineWidth = 1.6; x.strokeStyle = 'rgba(60,26,18,.6)'; for (const u of [.29, .45, .61]) { x.beginPath(); x.moveTo(...enIzq(u, 0)); x.lineTo(...enIzq(u, v - .02)); x.stroke(); }
  const [cx, cy] = enIzq(m, v - .15); const h = x.createRadialGradient(cx, cy, 2, cx, cy, 46); h.addColorStop(0, 'rgba(255,220,130,.8)'); h.addColorStop(1, 'rgba(255,190,90,0)'); x.fillStyle = h; x.fillRect(cx - 40, cy - 46, 90, 92); x.beginPath(); x.ellipse(cx, cy, 12, 24, 0, 0, TAU); x.fillStyle = '#FFE59B'; x.fill(); x.lineWidth = 3; x.strokeStyle = TINTA; x.stroke(); x.beginPath(); x.moveTo(cx, cy - 23); x.lineTo(cx, cy + 23); x.moveTo(cx - 12, cy + 1); x.lineTo(cx + 12, cy - 2); x.lineWidth = 2; x.stroke();
  const [hx, hy] = enIzq(u1 - .1, v * .43); x.beginPath(); x.ellipse(hx, hy, 4, 5.4, 0, 0, TAU); x.fillStyle = '#FFD166'; x.fill(); x.lineWidth = 2; x.stroke();
  // felpudo
  quad(x, [[34, 516], [96, 500], [122, 526], [46, 548]]); x.fillStyle = '#C5564B'; x.fill(); x.lineWidth = 2.4; x.stroke(); quad(x, [[45, 519], [92, 507], [110, 525], [53, 540]]); x.strokeStyle = '#FFE1A8'; x.lineWidth = 2; x.stroke();
}
/** El corcho de los detalles, en la pared de la derecha: el marco. Lo de dentro lo pone casa.js. */
export const CORCHO = { u0: .16, u1: .84, v0: .4, v1: .66 };
export function corcho(x) { const { u0, u1, v0, v1 } = CORCHO, q = (d) => [enDer(u0 - d, v0 - d * .3), enDer(u1 + d, v0 - d * .3), enDer(u1 + d, v1 + d * .3), enDer(u0 - d, v1 + d * .3)]; quad(x, q(.1)); x.fillStyle = '#A9683C'; x.fill(); x.lineWidth = 2.6; x.strokeStyle = TINTA; x.stroke(); quad(x, q(0)); x.fillStyle = '#E2B27A'; x.fill(); x.lineWidth = 1.6; x.stroke(); const r = azarDe('corcho'); x.fillStyle = 'rgba(130,78,40,.35)'; for (let i = 0; i < 46; i++) { const [a, b] = enDer(u0 + r() * (u1 - u0), v0 + r() * (v1 - v0)); x.fillRect(a, b, 1.8, 2.4); } }
/** El interruptor de la luz: junto al rincón, siempre en el mismo sitio. */
export const LLAVE = { x: 99, y: 246 };
export function llave(x, on) { const { x: a, y: b } = LLAVE; x.save(); x.translate(a, b); x.beginPath(); redonda(x, -11, -16, 22, 32, 6); x.fillStyle = '#FFF9EC'; x.fill(); x.lineWidth = 2.2; x.strokeStyle = TINTA; x.stroke(); x.beginPath(); redonda(x, -5.5, on ? -10 : 0, 11, 10, 3); x.fillStyle = on ? '#FFC93C' : '#B9B2C9'; x.fill(); x.lineWidth = 1.6; x.stroke(); x.restore(); }

// ───────── la ventana de la casa
const V = {
  contra: [150, 128, (x) => x.rect(-52, -52, 104, 104)], cuadrada: [128, 124, (x) => x.rect(-52, -50, 104, 100)], redonda: [132, 132, (x) => x.arc(0, 0, 54, 0, TAU)], ojo: [136, 136, (x) => x.arc(0, 0, 52, 0, TAU)],
  arco: [128, 146, (x) => { x.moveTo(-50, 62); x.lineTo(-50, -12); x.arc(0, -12, 50, Math.PI, 0); x.lineTo(50, 62); x.closePath(); }], estrecha: [92, 166, (x) => { x.moveTo(-31, 72); x.lineTo(-31, -36); x.quadraticCurveTo(-28, -62, 0, -74); x.quadraticCurveTo(28, -62, 31, -36); x.lineTo(31, 72); x.closePath(); }],
  irregular: [146, 136, (x) => { x.moveTo(-58, 14); x.bezierCurveTo(-66, -40, -26, -62, 8, -56); x.bezierCurveTo(56, -50, 66, -8, 54, 26); x.bezierCurveTo(44, 62, -44, 66, -58, 14); }], abierta: [176, 126, (x) => x.rect(-74, -42, 148, 88)], media: [170, 104, (x) => { x.moveTo(-70, 36); x.quadraticCurveTo(-64, -40, 0, -42); x.quadraticCurveTo(64, -40, 70, 36); x.closePath(); }],
  cristalera: [250, 190, (x) => x.rect(-112, -82, 224, 164)], agujero: [150, 136, (x) => { [[-60, 8], [-42, -44], [4, -58], [48, -40], [62, 6], [40, 50], [-12, 58], [-50, 42]].forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); }], corazon: [148, 138, (x) => { x.moveTo(0, 58); x.bezierCurveTo(-104, -8, -52, -78, 0, -34); x.bezierCurveTo(52, -78, 104, -8, 0, 58); x.closePath(); }],
  marco: [148, 148, (x) => x.arc(0, 0, 56, 0, TAU)], toldo: [170, 134, (x) => redonda(x, -66, -30, 132, 82, 20)],
};
export const medidaVentana = (casa) => { const v = V[deCasa(casa).ventana]; return { w: v[0], h: v[1] }; };
const marcos = new Map();
function marcoVentana(tipo, D) {
  const k = tipo + D.toFixed(2); if (marcos.has(k)) return marcos.get(k); const [w, h, f] = V[tipo], c = lienzo((w + 20) * D, (h + 20) * D), x = c.getContext('2d'), M = { ojo: ['#C9B07A', '#F1DFA8'], agujero: ['#8C7B92', '#B5A5BC'], arco: ['#8FC3E6', '#E7F6FF'], cristalera: ['#3F7D5E', '#7CC79E'], estrecha: ['#A89B87', '#DDD2BF'], corazon: ['#E58AA4', '#FFD3DE'], toldo: ['#E9EEF0', '#FFFFFF'] }[tipo] ?? ['#A9683C', '#D9A066']; x.scale(D, D); x.translate(w / 2 + 10, h / 2 + 10); x.lineJoin = x.lineCap = 'round';
  const tr = (g, col) => { x.beginPath(); f(x); x.lineWidth = g; x.strokeStyle = col; x.stroke(); }; x.shadowColor = 'rgba(40,16,50,.45)'; x.shadowBlur = 8 * D; x.shadowOffsetX = 3 * D; x.shadowOffsetY = 5 * D; tr(20, TINTA); x.shadowColor = 'transparent'; tr(15, M[0]); tr(8, M[1]); x.globalCompositeOperation = 'destination-out'; x.beginPath(); f(x); x.fill(); x.globalCompositeOperation = 'source-over'; tr(3, TINTA);
  const barra = (a, b, p, q) => { for (const [g, s] of [[9, TINTA], [5.4, M[0]], [2, M[1]]]) { x.beginPath(); x.moveTo(a, b); x.lineTo(p, q); x.lineWidth = g; x.strokeStyle = s; x.stroke(); } };
  x.save(); x.beginPath(); f(x); x.clip(); if (['contra', 'cuadrada', 'redonda', 'arco', 'irregular', 'corazon', 'marco'].includes(tipo)) { barra(0, -90, 0, 90); barra(-90, tipo === 'arco' ? -2 : 0, 90, tipo === 'arco' ? -2 : 0); } if (tipo === 'media') { barra(-26, -60, -34, 60); barra(26, -60, 34, 60); } if (tipo === 'cristalera') { for (const a of [-56, 0, 56]) barra(a, -90, a, 90); barra(-120, -26, 120, -26); } if (tipo === 'estrecha') barra(0, -90, 0, 90); if (tipo === 'toldo') barra(0, -40, 0, 60); x.restore();
  if (tipo !== 'abierta') { x.save(); x.beginPath(); f(x); x.clip(); x.fillStyle = 'rgba(255,255,255,.16)'; x.beginPath(); x.moveTo(-70, 60); x.lineTo(-10, -80); x.lineTo(22, -80); x.lineTo(-38, 60); x.fill(); x.restore(); }
  if (tipo === 'ojo') for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + .2; x.beginPath(); x.arc(Math.cos(a) * 58.5, Math.sin(a) * 58.5, 3, 0, TAU); x.fillStyle = '#8E7440'; x.fill(); }
  if (tipo === 'contra') for (const l of [-1, 1]) { x.fillStyle = '#5B9A74'; x.strokeStyle = TINTA; x.lineWidth = 3; x.beginPath(); redonda(x, l < 0 ? -82 : 60, -56, 22, 112, 4); x.fill(); x.stroke(); for (let b = -46; b < 50; b += 13) { x.beginPath(); x.moveTo(l * 65, b); x.lineTo(l * 77, b); x.lineWidth = 3; x.strokeStyle = 'rgba(30,70,50,.7)'; x.stroke(); } }
  if (tipo === 'toldo') { for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(-78 + i * 26, -58); x.lineTo(-52 + i * 26, -58); x.lineTo(-52 + i * 26, -38); x.arc(-65 + i * 26, -38, 13, 0, Math.PI); x.closePath(); x.fillStyle = i % 2 ? '#fff' : '#5FBFAE'; x.fill(); x.lineWidth = 2.4; x.strokeStyle = TINTA; x.stroke(); } }
  if (tipo === 'abierta') { x.fillStyle = '#E2BE7A'; x.strokeStyle = TINTA; x.lineWidth = 3; for (let i = 0; i < 9; i++) { x.beginPath(); x.moveTo(-80 + i * 18, -52); x.lineTo(-62 + i * 18, -52); x.lineTo(-64 + i * 17.4, -30 + i % 2 * 6); x.lineTo(-80 + i * 17.4, -32 + i % 3 * 4); x.closePath(); x.fill(); x.stroke(); } }
  if (['contra', 'cuadrada', 'marco', 'redonda', 'irregular'].includes(tipo)) { const y = h / 2 - 6, r = azarDe(tipo); x.fillStyle = '#C98B57'; x.strokeStyle = TINTA; x.lineWidth = 2.6; x.beginPath(); redonda(x, -46, y - 10, 92, 15, 4); x.fill(); x.stroke(); for (let i = 0; i < 9; i++) { x.save(); x.translate(-40 + i * 10, y - 12 - r() * 5); i % 2 ? DIBUJITO.margarita(x, 8, ['#FF9DB4', '#FFFFFF', '#FFC24F', '#B99AF0'][i >> 1], '#FFE58F') : (x.rotate((r() - .5) * 1.4), DIBUJITO.hoja(x, 9, '#6FB85F')); x.restore(); } }
  marcos.set(k, c); return c;
}
/** Ventana entera en (cx, cy): el cielo de fuera y encima su marco. `cielo` es un lienzo cuadrado con lo que se ve. */
export function ventana(x, casa, cx, cy, e, D, cielo) { const t = deCasa(casa).ventana, [w, h, f] = V[t], m = marcoVentana(t, D * e); x.save(); x.translate(cx, cy); x.scale(e, e); x.save(); x.beginPath(); f(x); x.clip(); const s = Math.max(w, h); x.drawImage(cielo, -s / 2, -s / 2, s, s); x.restore(); x.drawImage(m, -w / 2 - 10, -h / 2 - 10, w + 20, h + 20); x.restore(); }
/** Los cristales de las dos ventanas dibujadas, en tanto por uno, para poner detrás el cielo de verdad. */
export const CRISTAL = {
  'i-ventana-sol': (x, w, h) => { for (const p of [[.303, .148, .482, .148, .482, .462, .236, .462, .275, .32], [.518, .148, .694, .148, .722, .32, .757, .462, .518, .462], [.232, .497, .482, .497, .482, .8, .236, .8], [.518, .497, .77, .497, .766, .8, .518, .8]]) { x.moveTo(p[0] * w, p[1] * h); for (let i = 2; i < p.length; i += 2) x.lineTo(p[i] * w, p[i + 1] * h); x.closePath(); } },
  'i-ventana-noche': (x, w, h) => { const r = .374; for (const [sx, sy, a] of [[1, 1, 0], [-1, 1, Math.PI / 2], [-1, -1, Math.PI], [1, -1, Math.PI * 1.5]]) { const cx = .5 * w, cy = .5 * h, d = .028; x.moveTo(cx + sx * d * w, cy + sy * d * h); x.arc(cx, cy, r * w, a + .075, a + Math.PI / 2 - .075); x.closePath(); } },
};
// ───────── lo que se ve por la ventana
const rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
/** Cielo, tiempo y, a lo lejos, el planeta de la clase. Si el conjunto trae el suyo (cieloEnVentana), se usa ese. */
export function vistas(c, luz, tiempo, t, planeta) {
  const x = c.getContext('2d'), w = c.width, h = c.height; x.setTransform(1, 0, 0, 1, 0, 0); if (CIELO.cieloEnVentana) { try { CIELO.cieloEnVentana(x, w, h, luz, tiempo, t); return; } catch { /* la de aquí */ } }
  const q = luz.cielo, g = x.createLinearGradient(0, 0, 0, h), que = tiempo?.que ?? 'sol', f = tiempo?.fuerza ?? .5, gris = que === 'lluvia' || que === 'niebla' ? .35 + .3 * f : 0; g.addColorStop(0, rgb(q[1])); g.addColorStop(.55, rgb(q[2])); g.addColorStop(1, rgb(q[3])); x.fillStyle = g; x.fillRect(0, 0, w, h); const s = w / 160;
  if (luz.estrellas > .1) { const r = azarDe('estrellas'); for (let i = 0; i < 34; i++) { x.globalAlpha = luz.estrellas * (.4 + .6 * Math.abs(Math.sin(t * .8 + i))); x.fillStyle = '#fff'; x.beginPath(); x.arc(r() * w, r() * h * .8, (.5 + r() * 1.1) * s, 0, TAU); x.fill(); } x.globalAlpha = 1; } else { const px = w * .24, py = h * .24, b = x.createRadialGradient(px, py, 0, px, py, 46 * s); b.addColorStop(0, 'rgba(255,250,214,.95)'); b.addColorStop(.3, 'rgba(255,230,140,.8)'); b.addColorStop(1, 'rgba(255,230,140,0)'); x.fillStyle = b; x.fillRect(0, 0, w, h); }
  // el planeta de la clase
  const a = w * .68, b = h * .46, R = 25 * s; x.save(); x.translate(a, b); let z = x.createRadialGradient(0, 0, R * .8, 0, 0, R * 1.7); z.addColorStop(0, 'rgba(170,240,255,.6)'); z.addColorStop(1, 'rgba(170,240,255,0)'); x.fillStyle = z; x.fillRect(-R * 2, -R * 2, R * 4, R * 4); z = x.createRadialGradient(-R * .3, -R * .4, 1, 0, 0, R); z.addColorStop(0, '#8FE08A'); z.addColorStop(.6, '#4FA0D8'); z.addColorStop(1, '#3A5AA8'); x.fillStyle = z; x.beginPath(); x.arc(0, 0, R, 0, TAU); x.fill(); x.save(); x.clip(); x.rotate(t * .04); x.fillStyle = '#7CC86B'; for (const [p, o, e] of [[-.4, -.3, .5], [.45, .1, .42], [-.1, .6, .4], [.2, -.7, .34]]) { x.beginPath(); x.ellipse(p * R, o * R, e * R, e * R * .7, p, 0, TAU); x.fill(); } x.restore(); for (let i = 0; i < 9; i++) { const k = i * TAU / 9 + t * .04; x.fillStyle = ['#E46D4C', '#FFD166', '#fff', '#B98AFF'][i % 4]; x.beginPath(); x.arc(Math.cos(k) * R * 1.04, Math.sin(k) * R * 1.04, 2.2 * s, 0, TAU); x.fill(); } x.restore();
  // nubes, y el tiempo que haga
  const nubes = { sol: 2, nubes: 5, lluvia: 5, niebla: 3, viento: 4 }[que] ?? 3; for (let i = 0; i < nubes; i++) { const v = que === 'viento' ? 16 : 4, p = ((i * 71 + t * v) % 250 - 45) * s; x.save(); x.translate(p, (22 + (i * 37) % 66) * s); DIBUJITO.nube(x, (15 + i * 3) * s, gris ? 'rgba(188,198,222,.92)' : luz.estrellas > .5 ? 'rgba(130,134,206,.6)' : 'rgba(255,255,255,.92)'); x.restore(); }
  if (gris) { x.fillStyle = `rgba(110,124,160,${gris * .55})`; x.fillRect(0, 0, w, h); } if (que === 'lluvia') { x.strokeStyle = 'rgba(214,234,255,.85)'; x.lineWidth = 1.5 * s; x.beginPath(); for (let i = 0; i < 34; i++) { const p = (i * 47 % 170) * s, o = ((i * 61 + t * 210) % 190 - 12) * s; x.moveTo(p, o); x.lineTo(p - 3 * s, o + 11 * s); } x.stroke(); }
  // el prado de la luna
  x.fillStyle = luz.estrellas > .5 ? '#57508F' : '#BFD98A'; x.beginPath(); x.moveTo(0, h); x.lineTo(0, h * .84); x.quadraticCurveTo(w * .3, h * .74, w * .56, h * .84); x.quadraticCurveTo(w * .8, h * .9, w, h * .8); x.lineTo(w, h); x.fill();
}
/** El rayo de sol que cruza el suelo desde una ventana en (cx, cy). */
export function rayoDeSol(x, cx, cy, w, h, a) { if (a < .02) return; x.save(); const g = x.createLinearGradient(cx, cy, cx + 260, 600); g.addColorStop(0, `rgba(255,236,176,${.44 * a})`); g.addColorStop(.6, `rgba(255,226,150,${.3 * a})`); g.addColorStop(1, 'rgba(255,220,140,0)'); x.fillStyle = g; quad(x, [[cx - w * .4, cy - h * .4], [cx + w * .4, cy - h * .4], [cx + w * .4 + 330, 610], [cx - w * .4 + 170, 610]]); x.fill(); x.fillStyle = `rgba(255,238,180,${.32 * a})`; for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const px = cx + 160 + u * w * .52 + v * 46, py = 452 + v * 66; quad(x, [[px, py], [px + w * .46, py], [px + w * .46 + 40, py + 58], [px + 40, py + 58]]); x.fill(); } x.restore(); }
