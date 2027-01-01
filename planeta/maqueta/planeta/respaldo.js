// Si un dibujo no llega (sin red, bloqueado, roto), se pinta esto: sencillo, pero con los colores de su zona y en su sitio. Nada se queda vacío ni en gris.
import { zona } from './zonas.js';
import { TAM } from './datos.js';
const L = (w, h) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.lineJoin = x.lineCap = 'round'; return [c, x];
};
const azar = (s) => { let n = 0; for (const l of s) n = (n * 31 + l.charCodeAt(0)) % 2147483647 || 7; return () => (n = (n * 16807) % 2147483647) / 2147483647; };
const mezcla = (a, b, t) => {
  const v = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), p = v(a), q = v(b);
  return `rgb(${p.map((z, i) => Math.round(z + (q[i] - z) * t))})`;
};
const LINEA = '#4A3350', elipse = (x, a, b, c, d, f) => {
  x.beginPath(); x.ellipse(a, b, c, d, 0, 0, 7); x.fillStyle = f; x.fill();
}, trazo = (x, g = 6, c = LINEA) => { x.lineWidth = g; x.strokeStyle = c; x.stroke(); };
/** Rectángulo redondeado (a mano: no todos los iPad del cole tienen roundRect). */
export function redondo(x, a, b, w, h, r, r2 = r) {
  x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r2); x.arcTo(a, b + h, a, b, r2); x.arcTo(a, b, a + w, b, r);
  x.closePath();
}
function suelo(id) {                                                           // misma geometría que las tiras: 1160 × 505, hierba hasta 360
  const [c, x] = L(664, 289), q = zona(id).col, r = azar(id); x.scale(664 / 1160, 289 / 505);
  const onda = (y, a, f, k = 0) => {
    x.beginPath(); x.moveTo(0, 505);
    for (let i = 0; i <= 1160; i += 20) x.lineTo(i, y + a * Math.sin(i / 1000 * Math.PI * 2 * 2 + k) + a * .4 * Math.sin(i / 1000 * Math.PI * 2 * 5 + k));
    x.lineTo(1160, 505); x.closePath(); x.fillStyle = f; x.fill();
  };
  onda(232, 22, mezcla(q.fondo, '#ffffff', .18), 1); onda(262, 14, q.fondo, 3); onda(296, 6, mezcla(q.hierba, '#ffffff', .12)); onda(330, 3, q.hierba);
  onda(360, 3, mezcla(q.hierba, '#000000', .22)); onda(368, 3, q.tierra); onda(405, 6, mezcla(q.tierra, '#ffffff', .1), 2);
  onda(448, 6, mezcla(q.tierra, '#000000', .16), 1); onda(478, 4, mezcla('#5B4C78', q.tierra, .15), 2);
  for (let i = 0; i < 16; i++) elipse(x, r() * 1160, 392 + r() * 70, 6 + r() * 9, 4 + r() * 5, mezcla(q.tierra, '#ffffff', .3));
  if (/^(luna|nubes|mar|futuro|volcan|cristal|desierto)/.test(id)) for (const a of [190, 320, 860, 990]) {   // ahí no crecen árboles: unas lomas
    const g = 40 + r() * 34; x.beginPath(); x.ellipse(a, 316, g * 1.25, g, 0, Math.PI, 0); x.fillStyle = mezcla(q.fondo, q.hierba, .5); x.fill();
    trazo(x, 5, mezcla(q.hierba, '#000000', .3));
  } else for (const a of [205, 330, 850, 985]) {
    const y = 300 + r() * 14, t = 46 + r() * 26; x.fillStyle = mezcla(q.tierra, '#000000', .1); x.fillRect(a - 7, y - t, 14, t);
    elipse(x, a, y - t - 30, 48, 44, mezcla(q.fondo, q.hierba, .7)); trazo(x, 5, mezcla(q.hierba, '#000000', .45));
  }
  for (let i = 0; i < 18; i++) elipse(x, r() * 1160, 318 + r() * 28, 6, 4, q.brillo); return c;
}
function edificio(id, etapa) {
  const w = 480, h = [0, 330, 400, 470][etapa] ?? 400, [c, x] = L(w, h), q = zona(id).col, m = mezcla('#F4EEE2', q.fondo, .25), t = mezcla(q.tierra, '#D9484F', .45);
  elipse(x, 240, h - 22, 226, 20, mezcla(q.hierba, '#000000', .16));
  const casa = (a, y, an, al) => {
    x.beginPath(); redondo(x, a, y, an, al, 12); x.fillStyle = m; x.fill(); trazo(x); x.beginPath(); x.moveTo(a - 16, y + 6);
    x.lineTo(a + an / 2, y - an * .5); x.lineTo(a + an + 16, y + 6); x.closePath(); x.fillStyle = t; x.fill(); trazo(x);
    for (const d of [.27, .73]) { x.beginPath(); redondo(x, a + an * d - 14, y + al * .22, 28, 34, 14); x.fillStyle = '#FFE08A'; x.fill(); trazo(x, 5); }
  };
  if (etapa > 2) { casa(56, h - 220, 110, 200); casa(316, h - 220, 110, 200); } if (etapa > 1) casa(150, h - 290, 180, 270); else casa(130, h - 200, 220, 180);
  x.beginPath(); redondo(x, 212, h - 92, 56, 72, 28, 0); x.fillStyle = t; x.fill(); trazo(x); return c;
}
function adorno(clave, w, h) {
  const [c, x] = L(w, h), r = azar(clave), col = ['#FF7B9C', '#FFD166', '#5AC8FA', '#8BD450', '#B28DFF'][Math.floor(r() * 5)], n = h;
  elipse(x, w / 2, n - 9, w * .4, 9, 'rgba(60,90,40,.35)'); x.beginPath(); x.moveTo(w / 2, n - 8); x.lineTo(w / 2, h * .42); trazo(x, 9, '#5C9C46');
  for (let i = 0; i < 6; i++) elipse(x, w / 2 + Math.cos(i * 1.047) * w * .2, h * .32 + Math.sin(i * 1.047) * w * .2, w * .15, w * .15, col);
  elipse(x, w / 2, h * .32, w * .13, w * .13, '#FFF3C4'); return c;
}
function bicho(clave, w, h) {
  const [c, x] = L(w, h), r = azar(clave), col = ['#F3A65A', '#9AD0F5', '#B9E27C', '#F6B7D2', '#CFC3F5'][Math.floor(r() * 5)];
  elipse(x, w / 2, h * .62, w * .4, h * .35, col); trazo(x);
  for (const d of [-1, 1]) { elipse(x, w / 2 + d * w * .22, h * .22, w * .1, h * .14, col); trazo(x, 5); elipse(x, w / 2 + d * w * .14, h * .52, 6, 8, '#33203A'); }
  return c;
}
/** Un mueble que no ha llegado: una caja de madera redondeada con su cojín, del tamaño del de verdad. Se puede colocar igual. */
function mueble(n) {
  const [a, b] = TAM.i[n.replace(/--.*/, '')] ?? [360, 360], [c, x] = L(a, b), r = azar(n + 'x'), col = ['#D98C5F', '#C98B57', '#B9754A'][Math.floor(r() * 3)], tela = ['#8FB9E8', '#F2A7B5', '#A8D08D', '#C9B2F0'][Math.floor(r() * 4)];
  x.beginPath(); redondo(x, 8, 8, a - 16, b - 16, Math.min(a, b) * .16); x.fillStyle = col; x.fill(); trazo(x, 7, '#5B3524'); x.beginPath(); redondo(x, a * .16, b * .2, a * .68, b * .42, Math.min(a, b) * .12); x.fillStyle = tela; x.fill(); trazo(x, 5, '#5B3524'); return c;
}
function nucleo() {
  const [c, x] = L(680, 680);
  for (const [r, f] of [
    [340, '#5B4C78'], [305, '#4A3226'], [255, '#7A4A2A'], [205, '#8A3E28'], [150, '#B4512B'], [105, '#F08A3C'], [74, '#FFD76E']
  ]) elipse(x, 340, 340, r, r, f);
  return c;
}
function astro(n) {
  const [c, x] = L(240, 240), f = { luna: '#F1E9CF', 'luna-hielo': '#A8ECF2', 'planeta-anillo': '#C08FD8', cometa: '#FFC46B' }[n] ?? '#A9B7E8';
  elipse(x, 120, 120, 92, 92, f); trazo(x, 6); elipse(x, 90, 95, 16, 13, 'rgba(0,0,0,.10)'); elipse(x, 150, 140, 22, 18, 'rgba(0,0,0,.10)'); return c;
}
/** El dibujo que sustituye a `clave`. */
export function respaldo(clave) {
  const [k, n = ''] = clave.replace(/-m$/, '').split('/'); if (k === 't') return suelo(n); if (k === 'nucleo') return nucleo(); if (k === 's') return astro(n);
  if (k === 'ed') { const i = n.lastIndexOf('-'); return edificio(n.slice(0, i), Number(n.slice(i + 1))); } if (k === 'casa') return edificio('barrio', 1);
  if (k === 'm') return bicho(clave, 150, 150); if (k === 'd') return adorno(clave, 150, 190); if (k === 'i') return mueble(n);
  if (k === 'casas') { const [c, x] = L(17 * 72, 72); for (let i = 0; i < 17; i++) x.drawImage(edificio('barrio', 1), i * 72 + 2, 14, 68, 56); return c; }
  const [c, x] = L(120, 56); for (const [a, b, r] of [[34, 34, 20], [60, 26, 25], [88, 35, 18]]) elipse(x, a, b, r, r * .8, 'rgba(255,255,255,.9)'); return c;   // nubes
}
