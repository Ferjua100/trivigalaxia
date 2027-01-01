// El cielo y la luz de cada hora. De cerca se ve el aire del planeta (azul de día, naranja al atardecer, noche con estrellas); de lejos, el espacio.
import { lienzo } from './arte.js';
import { lerp, entre, suave, TAU } from './geometria.js';
// hora: [cielo arriba, medio, bajo, horizonte] · tinte del mundo y cuánto · luces encendidas · estrellas · halo del planeta · por qué color se multiplica el mundo
const H = [
  [0, ['#070A2C', '#121850', '#27297A', '#47458F'], [18, 22, 92], .52, 1, 1, [138, 164, 255], [104, 122, 226]],
  [5.6, ['#0A0F36', '#1B2260', '#3C3B88', '#7A5F9C'], [22, 24, 92], .44, 1, .8, [130, 140, 255], [128, 138, 224]],
  [7.2, ['#1B2F7A', '#5A74C8', '#F2A9A6', '#FFDDA6'], [255, 176, 130], .13, .45, .12, [255, 206, 170], [255, 226, 214]],
  [9, ['#1A3F9C', '#3A86DE', '#86D2F7', '#E2F7FF'], [255, 255, 255], 0, 0, .34, [150, 226, 255], [255, 255, 255]],
  [17, ['#1B3F98', '#3D86DB', '#8DD3F4', '#E8F6F8'], [255, 240, 214], .03, 0, .34, [150, 226, 255], [255, 250, 238]],
  [19.4, ['#2C2270', '#8E428F', '#FF8E60', '#FFD681'], [255, 122, 62], .2, .6, .14, [255, 178, 126], [255, 196, 168]],
  [21, ['#0B0E3A', '#1D1E62', '#43358A', '#8A5593'], [34, 24, 100], .42, 1, .75, [150, 140, 255], [146, 138, 222]],
  [24, ['#070A2C', '#121850', '#27297A', '#47458F'], [18, 22, 92], .52, 1, 1, [138, 164, 255], [104, 122, 226]],
];
const v = (c) => (Array.isArray(c) ? c : [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))),
  mez = (a, b, t) => v(a).map((q, i) => Math.round(lerp(q, v(b)[i], t))), rgb = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
/** El planeta tiene su propio día y no mira el reloj: en clase siempre es por la mañana, y lo más bonito son el atardecer y la noche. Doce minutos, seguidos y a pasitos, que no se notan. */
const DIA_MS = 720000, PASITOS = 48, TRAMOS = [[0, 16], [.15, 18.3], [.29, 19.6], [.42, 21], [.55, 24], [.62, 29.6], [.72, 32], [1, 40]];
export const TRAMO_MS = DIA_MS / PASITOS, DIA = [16, 19, 20.7, 23, 8.3, 13];
export function horaPropia(ms) {
  const p = Math.floor(Math.max(0, ms) / TRAMO_MS) % PASITOS / PASITOS; let i = 1; while (TRAMOS[i][0] < p) i++; const [a, h] = TRAMOS[i - 1], [b, k] = TRAMOS[i]; return Math.round(lerp(h, k, (p - a) / (b - a)) * 20) / 20 % 24;
}
/** Cuánto se está viendo el planeta entero (1) o de cerca (0). Entero no lleva el color de la hora: tiene su lado de día y su lado de noche (paisaje.js), y las luces se encienden al pasar por el oscuro. */
export const vista = { lejos: 0 };
/** La luz de una hora: colores del cielo, tinte, luces, estrellas y halo. */
export function luzDe(h) {
  h = ((h % 24) + 24) % 24; let i = 1; while (H[i][0] < h) i++; const a = H[i - 1], b = H[i], t = (h - a[0]) / (b[0] - a[0]), fuerza = lerp(a[3], b[3], t), luces = lerp(a[4], b[4], t);
  return {
    hora: h, cielo: a[1].map((c, k) => mez(c, b[1][k], t)), tinte: mez(a[2], b[2], t), noche: mez(a[7], b[7], t), lleno: fuerza, estrellas: lerp(a[5], b[5], t), halo: mez(a[6], b[6], t),
    get fuerza() { return fuerza * (1 - .3 * vista.lejos); }, get luces() { return luces * (1 - .1 * vista.lejos); }
  };
}

// ───────── el tiempo que hace. Sale del día y de la clase: el mismo para todos, y también en las ventanas de las casas
/** { que: 'sol' | 'nubes' | 'lluvia' | 'niebla' | 'viento', fuerza: 0-1 }. Siempre lo mismo para el mismo día. */
export function tiempoDe(dia, clase = '') {
  let n = 2166136261; for (const c of `${clase}|${dia}`) n = Math.imul(n ^ c.charCodeAt(0), 16777619); n = Math.imul(n ^ n >>> 15, 2246822519); n ^= n >>> 13; const u = (n >>> 0) / 4294967296, f = ((n >>> 9) % 1000) / 1000;
  const que = u < .40 ? 'sol' : u < .62 ? 'nubes' : u < .78 ? 'lluvia' : u < .88 ? 'viento' : 'niebla'; return { que, fuerza: Math.round((.45 + .55 * f) * 100) / 100 };
}
/** El de ahora. Lo pone la página; el paisaje lo pinta. */
export const tiempo = { que: 'sol', fuerza: .6 };
export const ponTiempo = (t) => { Object.assign(tiempo, t); };

const azar = (n) => () => (n = (n * 16807) % 2147483647) / 2147483647;
function estrellas(x, W, H, n, a, semilla, suelo = 1) {
  const r = azar(semilla);
  for (let i = 0; i < n; i++) {
    const px = r() * W, py = r() * H * suelo, g = r() ** 3 * 1.5 + .35, b = .3 + .7 * r();
    x.globalAlpha = a * b * (suelo < 1 ? 1 - py / (H * suelo) * .8 : 1); x.fillStyle = r() < .18 ? '#CFE0FF' : r() < .12 ? '#FFE9C4' : '#fff';
    x.beginPath(); x.arc(px, py, g, 0, 7); x.fill(); if (g > 1.45) { x.globalAlpha *= .22; x.beginPath(); x.arc(px, py, g * 3, 0, 7); x.fill(); }
  }
  x.globalAlpha = 1;
}
const mancha = (x, a, b, r, c) => {
  const g = x.createRadialGradient(a, b, 0, a, b, r); g.addColorStop(0, c); g.addColorStop(1, c.replace(/[\d.]+\)$/, '0)')); x.fillStyle = g;
  x.fillRect(a - r, b - r, 2 * r, 2 * r);
};
/** De dónde viene el sol cuando se ve el planeta entero: de arriba a la izquierda. Lo usan el halo, el bulto y el lado de noche. */
export const SOL = -2.42;
/** Nebulosas: manchas de color a poca resolución, estiradas después. Así son suaves y cuestan poco. */
function nebulosa(W, Hh, n) {
  const e = 5, w = Math.ceil(W / e), h = Math.ceil(Hh / e), c = lienzo(w, h), x = c.getContext('2d'), r = azar(77), T = Math.max(w, h); x.globalCompositeOperation = 'lighter';
  const COL = [[64, 120, 255], [186, 70, 230], [255, 86, 170], [60, 214, 240], [118, 92, 255], [255, 150, 110]];
  for (let i = 0; i < 96; i++) {                                              // una franja en diagonal, como la Vía Láctea
    const u = r(), k = (r() + r() + r() - 1.5) * .30, px = w * lerp(-.1, 1.1, u), py = h * lerp(1.02, -.08, u) + k * T, q = T * lerp(.05, .19, r()), col = COL[Math.floor(u * 3.2 + r() * 2.6) % 6], a = lerp(.05, .15, r()) * (1 - Math.abs(k) * 1.6);
    const g = x.createRadialGradient(px, py, 0, px, py, q); g.addColorStop(0, `rgba(${col},${a.toFixed(3)})`); g.addColorStop(.5, `rgba(${col},${(a * .42).toFixed(3)})`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(px - q, py - q, 2 * q, 2 * q);
  }
  x.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 26; i++) {                                              // y polvo oscuro por dentro, que es lo que le da fondo
    const u = r(), px = w * u, py = h * lerp(1, 0, u) + (r() - .5) * T * .2, q = T * lerp(.03, .10, r()), g = x.createRadialGradient(px, py, 0, px, py, q); g.addColorStop(0, `rgba(10,8,46,${.16 + .1 * n})`); g.addColorStop(1, 'rgba(10,8,46,0)'); x.fillStyle = g; x.fillRect(px - q, py - q, 2 * q, 2 * q);
  }
  return c;
}
/** El espacio, para el planeta entero: nebulosas, estrellas de tres tamaños y el sol que asoma por la esquina y lo alumbra todo. */
export function espacio(c, W, Hh, D, luz) {
  c.width = W * D; c.height = Hh * D; const x = c.getContext('2d'); x.scale(D, D); x.imageSmoothingQuality = 'high';
  const n = entre(luz.lleno / .5, 0, 1), /* de noche el sol se esconde y salen más estrellas */ g = x.createLinearGradient(0, 0, W * .8, Hh), T = Math.max(W, Hh);
  g.addColorStop(0, rgb(mez('#2647C4', '#0E1350', n))); g.addColorStop(.42, rgb(mez('#2A2A92', '#0E0F46', n))); g.addColorStop(1, rgb(mez('#5B2496', '#1C0E4C', n))); x.fillStyle = g; x.fillRect(0, 0, W, Hh);
  x.drawImage(nebulosa(W, Hh, n), 0, 0, W, Hh); estrellas(x, W, Hh, Math.round(W * Hh / lerp(900, 420, n)), .95, 11);
  const r = azar(41); x.save(); x.beginPath();                                // las de la franja, muchas y diminutas
  for (let i = 0; i < W * Hh / 1100; i++) { const u = r(), k = (r() + r() - 1) * .17; x.rect(W * u, Hh * (1 - u) + k * T, .9, .9); } x.globalAlpha = .5; x.fillStyle = '#E9E6FF'; x.fill(); x.restore();
  for (let i = 0; i < 9; i++) {                                               // y unas pocas grandes, con sus destellos
    const px = W * (.06 + .9 * r()), py = Hh * (.05 + .9 * r()), l = lerp(5, 13, r()), col = ['#FFFFFF', '#CFE4FF', '#FFE3BC', '#F4CBFF'][i % 4]; mancha(x, px, py, l * 1.5, rgb(v(col), .5)); x.strokeStyle = col; x.lineCap = 'round';
    for (const [dx, dy] of [[1, 0], [0, 1]]) { x.lineWidth = 1.1; x.globalAlpha = .85; x.beginPath(); x.moveTo(px - dx * l, py - dy * l); x.lineTo(px + dx * l, py + dy * l); x.stroke(); } x.globalAlpha = 1;
  }
  const sR = Math.min(W, Hh) * .085, sx = sR * .15 - n * sR * 2.6, sy = Hh * (W > Hh ? .24 : .17); for (const [r, c] of [[.80, '92,84,214,.34'], [.52, '255,150,110,.26'], [.30, '255,206,120,.42'], [.15, '255,240,190,.75']]) mancha(x, sx, sy, T * r, `rgba(${c})`);
  x.save(); x.globalAlpha = 1 - .85 * n; x.globalCompositeOperation = 'lighter'; x.translate(sx, sy);      // sus rayos, muy suaves, y el sol que asoma
  for (let i = 0; i < 9; i++) { const a = -1.3 + i * .32 + r() * .16, b = .02 + .06 * r(), l = T * lerp(.35, .7, r()), q = x.createRadialGradient(0, 0, sR, 0, 0, l); q.addColorStop(0, 'rgba(255,210,130,.16)'); q.addColorStop(1, 'rgba(255,170,130,0)'); x.fillStyle = q; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, l, a - b, a + b); x.fill(); }
  x.restore(); x.save(); sol(x, sx, sy, sR, .12);
  x.restore();
}
/** El sol, dibujado como lo demás: con su contorno, su brillo y unos rayos cortos. */
function sol(x, cx, cy, r, bajo) {
  const tinta = rgb(mez('#E08A2E', '#C2503A', bajo)); x.save(); x.translate(cx, cy); x.lineJoin = 'round'; x.lineWidth = r * .1; x.strokeStyle = tinta;
  for (let i = 0; i < 12; i++) {
    x.save(); x.rotate(i * TAU / 12 + .13); const l = i % 2 ? 1.62 : 1.9; x.beginPath(); x.moveTo(-r * .17, -r * 1.24); x.quadraticCurveTo(0, -r * l * 1.05, r * .17, -r * 1.24); x.closePath();
    x.fillStyle = rgb(mez('#FFD75E', '#FF9A4A', bajo)); x.fill(); x.stroke(); x.restore();
  }
  const g = x.createRadialGradient(-r * .3, -r * .35, r * .1, 0, 0, r); g.addColorStop(0, rgb(mez('#FFFBE0', '#FFE9A8', bajo))); g.addColorStop(.65, rgb(mez('#FFE27A', '#FFB750', bajo)));
  g.addColorStop(1, rgb(mez('#FFC648', '#FF8A3C', bajo))); x.fillStyle = g; x.beginPath(); x.arc(0, 0, r, 0, TAU); x.fill(); x.stroke();
  x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = r * .13; x.lineCap = 'round'; x.beginPath(); x.arc(0, 0, r * .72, 3.5, 4.4); x.stroke(); x.restore();
}
/** El cielo de una zona. `suelo` = y del borde de la hierba. */
export function aire(c, W, Hh, D, luz, suelo) {
  c.width = W * D; c.height = Hh * D; const x = c.getContext('2d'); x.scale(D, D); const q = luz.cielo, g = x.createLinearGradient(0, 0, 0, suelo);
  g.addColorStop(0, rgb(q[0])); g.addColorStop(.36, rgb(q[1])); g.addColorStop(.76, rgb(q[2])); g.addColorStop(1, rgb(q[3])); x.fillStyle = g;
  x.fillRect(0, 0, W, Hh);
  if (luz.estrellas > .02) estrellas(x, W, Hh, Math.round(W * suelo / 900), luz.estrellas, 29, suelo / Hh * .92);
  const h = luz.hora, dia = entre((h - 6.4) / 13.4, -.2, 1.2), sx = W * lerp(.06, .94, dia),
    sy = suelo * lerp(.98, .24, Math.sin(entre(dia, 0, 1) * Math.PI) ** .7), T = Math.min(W, 620);
  if (dia > -.1 && dia < 1.1) {
    const bajo = entre((sy / suelo - .5) / .4, 0, 1);
    mancha(x, sx, sy, T * lerp(.5, .95, bajo), rgb(mez('#FFF6CF', '#FF9E5E', bajo), lerp(.45, .62, bajo).toFixed(2)));
    mancha(x, sx, sy, T * .13, rgb(mez('#FFFDF0', '#FFE0A0', bajo), .95)); sol(x, sx, sy, T * .046, bajo);
  }
  horizonte(x, W, suelo, luz, sx, sy, dia > -.1 && dia < 1.1); mancha(x, W / 2, suelo + 40, W * .75, rgb(q[3], .35));
}
/** Lo que hace grande el cielo: la Vía Láctea de noche, rayos que salen del sol y bancos de nubes pintados sobre el horizonte. */
function horizonte(x, W, suelo, luz, sx, sy, haySol) {
  const q = luz.cielo, n = luz.estrellas, r = azar(63); x.save(); x.beginPath(); x.rect(0, 0, W, suelo + 60); x.clip();
  if (n > .45) { x.globalAlpha = (n - .45) * 1.5; x.save(); x.beginPath(); x.rect(0, 0, W, suelo); x.clip(); x.globalCompositeOperation = 'lighter'; x.drawImage(nebulosa(W, suelo, 0), 0, 0, W, suelo); x.restore(); x.globalAlpha = 1; }
  if (haySol) {
    x.save(); x.globalCompositeOperation = 'lighter'; x.translate(sx, sy); const l = W * .9;
    for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + r() * .2, b = .03 + .06 * r(), g = x.createRadialGradient(0, 0, 20, 0, 0, l); g.addColorStop(0, rgb(mez('#FFF2C8', q[2], .3), .085)); g.addColorStop(1, rgb(q[2], 0)); x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, l, a - b, a + b); x.fill(); } x.restore();
  }
  for (const [y, a, e, claro] of [[.60, .16, 1.25, .2], [.74, .26, 1, .42], [.87, .36, .8, .62]]) {   // de lejos a cerca, cada banco un poco más claro y más bajo
    const col = mez(q[3], '#FFFFFF', claro * (1 - n * .8)), bajo = mez(q[2], q[3], .5); let px = -80 * r();
    while (px < W + 60) { const w = lerp(120, 330, r()) * e, h = w * lerp(.16, .26, r()); banco(x, px, suelo * y, w, h, col, bajo, a * lerp(.55, 1, r()), r); px += w * lerp(.7, 1.7, r()); }
  } x.restore();
}
/** Una nube de fondo: bolas juntas con la barriga plana, clara por arriba. */
function banco(x, px, py, w, h, claro, bajo, a, r) {
  const g = x.createLinearGradient(0, py - h * 1.5, 0, py + 2); g.addColorStop(0, rgb(claro, a)); g.addColorStop(.7, rgb(mez(claro, bajo, .5), a * .8)); g.addColorStop(1, rgb(bajo, 0)); x.fillStyle = g; x.beginPath(); const n = 7;
  for (let i = 0; i < n; i++) { const u = (i + .5) / n, q = h * (.32 + .5 * Math.sin(u * Math.PI)) * lerp(.8, 1.25, r()), X = px + u * w, Y = py - q * .55; x.moveTo(X + q, Y); x.arc(X, Y, q, 0, TAU); } x.fill();
}
/** Lo que se ve por la ventana de una casa: el mismo cielo y el mismo tiempo que fuera. */
export function cieloEnVentana(x, w, h, luz, tie = tiempo, t = 0) {
  const q = luz.cielo, g = x.createLinearGradient(0, 0, 0, h), n = luz.estrellas, r = azar(17), gris = { nubes: .25, lluvia: .5, niebla: .45 }[tie.que] ?? 0, c = (k) => rgb(mez(q[k], mez('#8FA0B8', '#20264C', n), gris * tie.fuerza)); x.save(); x.beginPath(); x.rect(0, 0, w, h); x.clip();
  g.addColorStop(0, c(0)); g.addColorStop(.35, c(1)); g.addColorStop(.72, c(2)); g.addColorStop(1, c(3)); x.fillStyle = g; x.fillRect(0, 0, w, h); if (n > .1) estrellas(x, w, h, Math.round(w * h / 260), n, 23, .8);
  if (!gris) { const [a, b] = n > .5 ? ['#FFFDF0', '#D9DCFF'] : ['#FFF8D8', '#FFD25E'], R = Math.min(w, h) * .12; mancha(x, w * .74, h * .26, R * 3, rgb(v(b), .5)); if (n <= .5) { x.save(); x.translate(w * .74, h * .26); x.fillStyle = '#F7A928'; for (let i = 0; i < 10; i++) { x.rotate(TAU / 10); x.beginPath(); x.moveTo(-R * .3, -R * 1.2); x.lineTo(0, -R * 1.75); x.lineTo(R * .3, -R * 1.2); x.fill(); } x.restore(); } x.fillStyle = a; x.beginPath(); x.arc(w * .74, h * .26, R, 0, TAU); x.fill(); if (n <= .5) { x.lineWidth = R * .16; x.strokeStyle = '#F2A52C'; x.stroke(); } }
  const claro = mez(mez(q[3], '#FFFFFF', .5 * (1 - n)), '#6B7898', gris * .5); for (let i = 0; i < (gris ? 5 : 2); i++) { const nw = w * lerp(.4, .7, r()), v0 = (2 + 3 * r()) * (tie.que === 'viento' ? 4 : 1); banco(x, ((r() * (w + nw) + t * v0) % (w + nw)) - nw, h * lerp(.3, .62, r()), nw, nw * .2, claro, q[2], .75, r); }
  for (const [y, k, o] of [[.80, .35, .45], [.90, .7, .12]]) { x.fillStyle = rgb(mez(mez('#6FB25A', '#3E8A54', k), [18, 22, 80], entre(luz.lleno * 1.5, 0, .8) + gris * .15)); x.globalAlpha = 1 - o * .4; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= 12; i++) x.lineTo(w * i / 12, h * y - Math.sin(i * .9 + k * 5) * h * .05); x.lineTo(w, h); x.fill(); } x.globalAlpha = 1;
  if (tie.que === 'lluvia') { x.strokeStyle = 'rgba(214,232,255,.6)'; x.lineWidth = Math.max(1, w * .008); x.beginPath(); for (let i = 0; i < 26 * tie.fuerza; i++) { const l = h * .11, y = (r() * 1.3 + t * (1.4 + r() * .5)) % 1.3 * h - l, X = r() * w * 1.1 - (y / h) * w * .06; x.moveTo(X, y); x.lineTo(X - l * .16, y + l); } x.stroke(); }
  if (tie.que === 'niebla') { x.globalAlpha = .5 * tie.fuerza; x.fillStyle = rgb(claro); x.fillRect(0, h * .35, w, h); } x.restore();
}

/** Resplandor redondo de un color: se hace una vez y se estira. */
const luces = new Map();
export function resplandor(color, n = 64) {
  const id = color + n; let c = luces.get(id); if (c) return c; c = lienzo(n * 2, n * 2);
  const x = c.getContext('2d'), g = x.createRadialGradient(n, n, 0, n, n, n), [r, a, b] = v(color);
  for (const [p, o] of [[0, 1], [.18, .72], [.42, .3], [.7, .08], [1, 0]]) g.addColorStop(p, `rgba(${r},${a},${b},${o})`); x.fillStyle = g;
  x.fillRect(0, 0, 2 * n, 2 * n); luces.set(id, c); return c;
}
/** El aire alrededor del planeta entero: un filo de luz que nace en la hierba y se apaga hacia fuera. Por el lado del sol es ancho y claro; por el otro, un hilo violeta. Se hace una vez por color y se estira; HALO = radio del suelo / lado. */
export const HALO = .38;
const halos = new Map();
export function halo(color) {
  const id = color.join(); let c = halos.get(id); if (c) return c;
  const n = 170, N = 2 * n; c = lienzo(N, N); const x = c.getContext('2d'), I = x.createImageData(N, N), d = I.data, dia = mez(color, [92, 204, 255], .85), puesta = [255, 140, 150], noche = [132, 96, 255];
  for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k += 4) {
    const X = i + .5 - n, Y = j + .5 - n, r = Math.hypot(X, Y) / n; if (r < HALO - .12 || r > 1) continue; const s = Math.cos(Math.atan2(Y, X) - SOL), L = suave((s + .55) / 1.35), b = Math.exp(-(((s + .28) / .26) ** 2)), u = (r - HALO) / (1 - HALO);
const e = u * (1 - HALO) / HALO, o = u < 0 ? suave(1 + u / .16) : (.55 * Math.exp(-e / .16) + .70 * Math.exp(-((e / lerp(.72, 1.04, L)) ** 2))) * suave((1 - u) * 3); for (let q = 0; q < 3; q++) d[k + q] = lerp(lerp(noche[q], dia[q], L), puesta[q], b * .7);
    d[k + 3] = 255 * entre(o * lerp(.8, 1.3, L), 0, .96);
  }
  x.putImageData(I, 0, 0); if (halos.size > 6) halos.clear(); halos.set(id, c); return c;
}
/** Luz de un lado y sombra del otro: lo que hace que el planeta entero se vea redondo y no un recorte. Es fija: no gira con él. */
let bola = null;
export function volumen() {
  if (bola) return bola; const n = 170; bola = lienzo(2 * n, 2 * n); const x = bola.getContext('2d'), a = Math.cos(SOL) * n, b = Math.sin(SOL) * n;
  let g = x.createRadialGradient(n + a * .62, n + b * .62, 0, n + a * .4, n + b * .4, n * 1.5);
  for (const [p, c] of [[0, '255,250,222,.20'], [.3, '255,246,214,.05'], [.5, '30,20,80,0'], [.78, '40,20,110,.08'], [1, '30,14,90,.20']]) g.addColorStop(p, `rgba(${c})`);
  x.fillStyle = g; x.fillRect(0, 0, 2 * n, 2 * n); g = x.createRadialGradient(n, n, n * .93, n, n, n); g.addColorStop(0, '#000'); g.addColorStop(1, 'transparent');
  x.globalCompositeOperation = 'destination-in'; x.fillStyle = g; x.fillRect(0, 0, 2 * n, 2 * n);
  return bola;
}
export { rgb, mez, TAU };
