// El corazón del planeta: un corazón de cristal que se va llenando de energía, late y brilla. Lo usan el planeta entero y el panel de debajo.
import { lienzo } from './arte.js';
import { entre } from './geometria.js';
const FORMA = 'M50 91C23 69 5 52 5 31C5 15 17 5 30 5C39 5 46 10 50 18C54 10 61 5 70 5C83 5 95 15 95 31C95 52 77 69 50 91Z', LADO = 112, X0 = 6, Y0 = 8;
let partes = null, tamano = 0;
function pintar(px) {
  const k = px / LADO, P = new Path2D(FORMA), capa = (f) => {
    const c = lienzo(px, px), x = c.getContext('2d'); x.scale(k, k); x.translate(X0, Y0); f(x); return c;
  }, grad = (x, ...p) => { const g = x.createLinearGradient(0, 4, 0, 92); p.forEach(([a, c]) => g.addColorStop(a, c)); return g; };
  const vacio = capa((x) => {
    x.fillStyle = grad(x, [0, '#8E3048'], [.5, '#641C38'], [1, '#44122C']); x.fill(P); x.save(); x.clip(P); x.lineWidth = 9;
    x.strokeStyle = 'rgba(30,4,24,.45)'; x.stroke(P); const g = x.createRadialGradient(50, 60, 4, 50, 52, 50); g.addColorStop(0, 'rgba(255,150,120,.30)');
    g.addColorStop(1, 'rgba(255,150,120,0)'); x.fillStyle = g; x.fillRect(0, 0, 100, 96); x.restore();
  });
  const lleno = capa((x) => {
    x.fillStyle = grad(x, [0, '#FFC27A'], [.28, '#FF7E62'], [.66, '#F43F63'], [1, '#C3204F']); x.fill(P); x.save(); x.clip(P);
    const g = x.createRadialGradient(36, 30, 2, 40, 36, 46); g.addColorStop(0, 'rgba(255,244,190,.80)'); g.addColorStop(1, 'rgba(255,220,150,0)');
    x.fillStyle = g; x.fillRect(0, 0, 100, 96); x.fillStyle = 'rgba(255,255,255,.55)';
    for (const [a, b, r] of [[34, 62, 2.4], [58, 70, 3], [68, 48, 2], [46, 44, 1.8], [52, 80, 1.8], [24, 44, 2]]) { x.beginPath(); x.arc(a, b, r, 0, 7); x.fill(); }
    x.restore();
  });
  const cristal = capa((x) => {
    x.lineJoin = 'round'; x.lineWidth = 9; x.strokeStyle = 'rgba(255,226,150,.95)'; x.stroke(P); x.lineWidth = 5; x.strokeStyle = '#7A2036'; x.stroke(P);
    x.save(); x.clip(P); x.lineWidth = 7; x.strokeStyle = 'rgba(255,255,255,.18)'; x.stroke(P); x.lineCap = 'round'; x.lineWidth = 6.5;
    x.strokeStyle = 'rgba(255,255,255,.82)'; x.beginPath(); x.moveTo(17, 34); x.bezierCurveTo(16, 23, 22, 16, 31, 15); x.stroke(); x.beginPath();
    x.moveTo(20, 45); x.lineTo(20.2, 45.2); x.stroke(); x.restore();
  });
  partes = { vacio, lleno, cristal, px }; tamano = px;
}
/** Cuánto se hincha en el momento t (s). Con más energía late un poco más deprisa y más fuerte. */
export function latido(t, nivel = 0) {
  const T = 1.75 - .55 * nivel, p = ((t / T) % 1 + 1) % 1, g = (a, b) => Math.exp(-(((p - a) / b) ** 2));
  return (.055 + .045 * nivel) * (g(.12, .055) + .55 * g(.32, .06));
}
/** Dibuja el corazón centrado en (cx, cy). x tiene ya su escala D puesta; tam = ancho en px de pantalla. */
export function corazon(x, cx, cy, tam, nivel, t, D = 1, { quieto = false, brillo = 0 } = {}) {
  const px = Math.min(420, Math.ceil(tam * LADO / 100 * D * 1.1)); if (!partes || Math.abs(px - tamano) > 14) pintar(px); nivel = entre(nivel, 0, 1);
  const e = 1 + (quieto ? 0 : latido(t, nivel)), l = tam * LADO / 100 * e, a = cx - l * (X0 + 50) / LADO, b = cy - l * (Y0 + 47) / LADO, u = l / LADO;
  x.drawImage(partes.vacio, a, b, l, l);
  if (nivel > .004) {
    x.save(); const y = b + (Y0 + 92 - nivel * 87.5) * u, ola = nivel > .985 || quieto ? 0 : 2.1 * u; x.beginPath(); x.moveTo(a, b + l); x.lineTo(a, y);
    for (let i = 0; i <= 14; i++) x.lineTo(a + l * i / 14, y + ola * Math.sin(i * .95 + t * 3.1) + ola * .5 * Math.sin(i * 1.7 - t * 2.3));
    x.lineTo(a + l, b + l); x.closePath(); x.clip(); x.drawImage(partes.lleno, a, b, l, l); x.restore();
    if (nivel < .985) {
      x.save(); x.globalAlpha = .75; x.lineWidth = 1.6 * u; x.strokeStyle = '#FFE7A8';
      const q = Math.abs(y - (b + (Y0 + 40) * u)) / u, m = nivel > .9 ? 26 : nivel < .3 ? entre(14 + nivel * 100, 8, 44) : 43 - q * .12; x.beginPath();
      for (let i = 0; i <= 10; i++) {
        const h = a + (X0 + 50 - m + 2 * m * i / 10) * u;
        x[i ? 'lineTo' : 'moveTo'](h, y + ola * Math.sin((h - a) / l * 14 * .95 + t * 3.1) + ola * .5 * Math.sin((h - a) / l * 14 * 1.7 - t * 2.3));
      }
      x.stroke(); x.restore();
    }
  }
  x.drawImage(partes.cristal, a, b, l, l);
  if (brillo > 0) { x.save(); x.globalCompositeOperation = 'lighter'; x.globalAlpha = brillo; x.drawImage(partes.lleno, a, b, l, l); x.restore(); }
}
/** El corazón suelto en un <canvas> del panel: devuelve con qué cambiar el nivel y cómo pararlo. */
export function corazonEn(canvas, { nivel = 0, quieto = false } = {}) {
  let n = nivel, meta = nivel, id = 0, antes = 0; const D = Math.min(2, devicePixelRatio || 1), tam = canvas.clientWidth || 64;
  canvas.width = canvas.height = tam * D; const x = canvas.getContext('2d');
  const pinta = (ms) => {
    if (ms - antes > 30 || quieto) {
      antes = ms; n += (meta - n) * (quieto ? 1 : .09); if (Math.abs(meta - n) < .002) n = meta; x.setTransform(D, 0, 0, D, 0, 0);
      x.clearRect(0, 0, tam, tam); corazon(x, tam / 2, tam / 2, tam * .8, n, ms / 1000, D, { quieto });
    }
    if (!quieto) id = requestAnimationFrame(pinta);
  };
  pinta(1000); return { nivel(v) { meta = v; if (quieto) pinta(performance.now()); }, parar() { cancelAnimationFrame(id); } };
}
