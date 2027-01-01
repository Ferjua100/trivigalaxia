// Qué es cada cosa de dentro (sitio, tamaño, qué hace) y su dibujo ya preparado: reducido al tamaño de pantalla y, si toca, de otro color.
import { MUEBLES, DENTRO } from './muebles-datos.js';
import { COPAS_SVG } from './copas-dibujos.js';
import { ficha, lienzo, ruta, sinColor } from '../planeta/arte.js';
import { TAM } from '../planeta/datos.js';
import { NOMBRES } from '../planeta/nombres.js';
const PLANO = new Map(MUEBLES.map((m) => [m.id, m]));
/** La balda vacía, por código: es donde lucen las copas. La tiene todo el mundo desde el primer día. */
PLANO.set('i-balda', { id: 'i-balda', nombre: 'La balda vacía', donde: 'pared', w: 210, h: 44, apoyos: [{ tipo: 'mesa', x0: .02, x1: .98, y: .16 }], como: { tipo: 'inicio' }, de: 'Desde el primer día', texto: 'Está desde el primer día.' });
for (const [id, d] of Object.entries(DENTRO)) { const [w, h] = TAM.d[id.slice(2)] ?? [360, 360]; PLANO.set(id, { id, nombre: NOMBRES[id] ?? id, donde: d.donde, w: d.w, h: Math.round(d.w * h / w), hace: HACE_D(id) }); }
function HACE_D(id) { return { 'd-antorcha': 'luz', 'd-farol-piedra': 'luz', 'd-setas-luz': 'luz', 'd-bombilla': 'luz', 'd-luces': 'luz', 'd-calabaza': 'luz', 'd-piano': 'musica', 'd-tambor': 'musica', 'd-telescopio': 'deseo', 'd-caballito': 'mece', 'd-mecedora': 'mece', 'd-globo-atado': 'mece', 'd-baul': 'tesoro', 'd-cofre-loro': 'tesoro', 'd-tetera': 'humo', 'd-reloj-cuco': 'cuco', 'd-sistema-solar': 'gira', 'd-copa': 'brilla', 'd-bola-nieve': 'nieve', 'd-tulipanes': 'hojas', 'd-lavanda': 'hojas', 'd-girasol': 'hojas', 'd-pensamientos': 'hojas', 'd-dino': 'bota', 'd-robot': 'brilla' }[id] ?? 'bota'; }
/** Añade asientos a tres que se han hecho para sentarse. */
Object.assign(PLANO.get('d-trono') ?? {}, { apoyos: [{ tipo: 'asiento', x0: .34, x1: .66, y: .6 }] }); Object.assign(PLANO.get('d-mecedora') ?? {}, { apoyos: [{ tipo: 'asiento', x0: .34, x1: .66, y: .6 }] });
export const COPA = { cometa: ['La Copa Cometa', '#17CFC0'], estrella: ['La Copa Estrella', '#FF6B8B'], luna: ['La Copa Luna', '#9A7BFF'], galaxia: ['La Copa Galaxia', '#6E7BF0'], ajedrez: ['La Copa de Ajedrez', '#2FBF71'], plata: ['La medalla de plata', '#AFC0E0'], bronce: ['La medalla de bronce', '#E79A5B'] };
export const esCopa = (id) => /^(copa|medalla):/.test(id);
/** Todo lo de una cosa. Las copas traen cuál son desde fuera (`copaDe`). */
export function info(id, copaDe) {
  if (esCopa(id)) { const c = copaDe?.(id)?.copa ?? 'cometa', m = c === 'plata' || c === 'bronce'; return { id, copa: c, nombre: COPA[c][0], donde: 'encima', w: m ? 52 : 66, h: m ? 68 : 79, hace: 'copa' }; }
  return PLANO.get(id);
}
/** Todo lo que cabe en casa. Si algo del jardín se llama igual que un mueble (el reloj de cuco), aquí solo sale el mueble. */
export const todos = () => { const l = [...PLANO.values()], de = new Set(l.filter((m) => m.id[0] === 'i').map((m) => m.nombre)); return l.filter((m) => m.id[0] === 'i' || !de.has(m.nombre)); };
export const asiento = (d) => d?.apoyos?.find((a) => a.tipo === 'asiento');
export const mesas = (d) => d?.apoyos ?? [];

// ───────── de otro color: se cambia solo el tono de lo que se pinta (la tela del sofá, la madera de la mesa); lo demás se queda
export const COLORES = [['rojo', '#E5534B', 3, 1.05, 0], ['rosa', '#F59AB8', 340, .95, .16], ['naranja', '#F39A45', 26, 1.15, .04], ['amarillo', '#F5CB4E', 45, 1.15, .1], ['verde', '#6CB65A', 105, .85, 0], ['celeste', '#6CC7E0', 192, .95, .1], ['azul', '#4F7FD6', 218, .95, 0], ['morado', '#9A6FD0', 268, .85, .02], ['blanco', '#F6F1E8', 38, .14, .42]].map(([id, muestra, h, s, l]) => ({ id, muestra, h, s, l }));
const MADERA = [16, 44], TONO = { 'i-sofa': [240, 330], 'i-butaca': [75, 165], 'i-puf': [4, 46], 'i-cama': MADERA, 'i-mesa': MADERA, 'i-silla': MADERA, 'i-armario': MADERA, 'i-escritorio': MADERA, 'i-libreria': MADERA, 'i-tocador': MADERA, 'i-litera': MADERA, 'i-baul': MADERA, 'i-acuario': MADERA, 'i-tren': MADERA, 'i-laboratorio': MADERA, 'i-cama-barco': MADERA, 'i-guitarra': MADERA, 'i-caballito': MADERA, 'i-reloj-cuco': MADERA, 'i-gramofono': [8, 30], 'i-columpio-huevo': MADERA, 'i-balda': MADERA, 'i-balda-libros': MADERA, 'i-balda-plantas': MADERA, 'i-balda-copas': [14, 30], 'i-cuadro-monte': MADERA, 'i-cuadro-cohete': [20, 40], 'i-ventana-noche': MADERA, 'i-ventana-sol': [36, 56], 'i-lampara-techo': [4, 48], 'i-radio': [140, 195], 'i-bateria': [342, 380], 'i-palomitas': [342, 378], 'i-oso': MADERA, 'i-cama-castillo': [14, 40], 'i-caramelos': null };
export const sePinta = (id) => !!TONO[id];
function repinta(img, id, color) {
  const [a, b] = TONO[id], q = COLORES.find((c) => c.id === color); if (!q) return img; const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, c = lienzo(w, h), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0); let D; try { D = x.getImageData(0, 0, w, h); } catch { return img; } const p = D.data, medio = (a + b) / 2;
  for (let i = 0; i < p.length; i += 4) {
    if (!p[i + 3]) continue; const R = p[i] / 255, G = p[i + 1] / 255, B = p[i + 2] / 255, M = Math.max(R, G, B), m = Math.min(R, G, B), d = M - m; if (d < .045) continue; const l = (M + m) / 2, s = d / (1 - Math.abs(2 * l - 1) || 1);
    let t = (M === R ? ((G - B) / d + 6) % 6 : M === G ? (B - R) / d + 2 : (R - G) / d + 4) * 60; if (b > 360 && t < b - 360) t += 360; const dentro = t >= a && t <= b ? 1 : Math.max(0, 1 - Math.min(Math.abs(t - a), Math.abs(t - b)) / 7); if (!dentro || s < .1) continue;
    const nt = ((q.h + (t - medio) * .35) % 360 + 360) % 360 / 360, ns = Math.min(1, s * q.s * (q.id === 'blanco' ? 1 : 1.02)), nl = Math.min(.985, l + (q.l > .3 ? Math.max(0, l - .12) ** .8 * q.l * 1.25 : q.l * l)), k = nl < .5 ? nl * (1 + ns) : nl + ns - nl * ns, j = 2 * nl - k, f = (u) => { u = (u + 1) % 1; return u < 1 / 6 ? j + (k - j) * 6 * u : u < .5 ? k : u < 2 / 3 ? j + (k - j) * (2 / 3 - u) * 6 : j; };
    p[i] += (f(nt + 1 / 3) * 255 - p[i]) * dentro; p[i + 1] += (f(nt) * 255 - p[i + 1]) * dentro; p[i + 2] += (f(nt - 1 / 3) * 255 - p[i + 2]) * dentro;
  }
  x.putImageData(D, 0, 0); return c;
}
// ───────── dibujos
const copas = new Map(), pintados = new Map(), hechos = new Map(), mascaras = new Map(); let peso = 0, vez = 0; const avisan = new Set();
export const alPreparar = (f) => { avisan.add(f); return () => avisan.delete(f); };
export const direccionCopa = (c) => 'data:image/svg+xml,' + encodeURIComponent(COPAS_SVG[c]);
function baldaVacia() { const c = lienzo(420, 88), x = c.getContext('2d'); x.scale(2, 2); x.lineJoin = 'round'; const T = '#5B3524'; for (const a of [34, 162]) { x.beginPath(); x.moveTo(a, 18); x.lineTo(a + 14, 18); x.lineTo(a + 14, 40); x.quadraticCurveTo(a + 4, 34, a, 18); x.fillStyle = '#A9683C'; x.fill(); x.lineWidth = 2.4; x.strokeStyle = T; x.stroke(); } const g = x.createLinearGradient(0, 2, 0, 20); g.addColorStop(0, '#E2AE74'); g.addColorStop(.45, '#CF9459'); g.addColorStop(1, '#A9683C'); x.beginPath(); x.moveTo(8, 3); x.lineTo(202, 3); x.lineTo(208, 11); x.lineTo(208, 20); x.lineTo(2, 20); x.lineTo(2, 11); x.closePath(); x.fillStyle = g; x.fill(); x.stroke(); x.beginPath(); x.moveTo(2, 11); x.lineTo(208, 11); x.lineWidth = 1.6; x.stroke(); x.strokeStyle = 'rgba(110,60,30,.4)'; x.lineWidth = 1; for (const [a, b, l] of [[20, 6, 60], [96, 8, 70], [40, 15, 90], [150, 16, 40]]) { x.beginPath(); x.moveTo(a, b); x.quadraticCurveTo(a + l / 2, b + 1.6, a + l, b); x.stroke(); } return c; }
let balda = null;
export const claveDe = (id, c) => (id[0] === 'i' ? 'i/' : 'd/') + id.slice(2) + (id[0] === 'd' && c ? '--' + c : '');
/** El dibujo original (ya de su color), o null si aún no ha llegado. */
export function original(id, color, copa, prisa = 6) {
  if (copa) { let i = copas.get(copa); if (!i) { copas.set(copa, i = new Image()); i.onload = () => { for (const f of avisan) f(); }; i.src = direccionCopa(copa); } return i.complete && i.naturalWidth ? i : null; }
  if (id === 'i-balda') balda ??= baldaVacia(); const img = id === 'i-balda' ? balda : ficha(claveDe(id, color), prisa).img; if (!img) return null; if (!color || !TONO[id]) return img;
  const k = id + color, y = pintados.get(k); if (y?.de === img) return y.c; const c = repinta(img, id, color); pintados.set(k, { de: img, c }); return c;
}
/** Listo para pegar, a `w` px de ancho. */
export function dibujo(id, color, copa, w, h) {
  w = Math.max(3, Math.round(w)); h = Math.max(3, Math.round(h)); const k = `${copa ?? id}|${color ?? ''}|${w}`; let s = hechos.get(k); if (s) { s.vez = ++vez; return s.c; } const o = original(id, color, copa); if (!o) return null;
  let a = o, aw = o.naturalWidth || o.width, ah = o.naturalHeight || o.height; while (aw > w * 2.05) { const c = lienzo(aw / 2, ah / 2), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(a, 0, 0, c.width, c.height); a = c; aw = c.width; ah = c.height; }
  const c = lienzo(w, h), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(a, 0, 0, w, h); hechos.set(k, s = { c, vez: ++vez }); peso += w * h * 4; if (peso > 40e6) for (const [q, v] of [...hechos].sort((p, r) => p[1].vez - r[1].vez)) { if (peso < 30e6) break; peso -= v.c.width * v.c.height * 4; hechos.delete(q); } return c;
}
/** ¿Hay dibujo en ese punto (0-1, 0-1)? Con un poco de margen, para que acertar sea fácil. */
export function hay(id, color, copa, u, v) {
  if (u < 0 || v < 0 || u > 1 || v > 1) return false; const k = copa ?? id; let m = mascaras.get(k); if (!m) { const o = original(id, null, copa); if (!o) return true; const c = lienzo(48, 48), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(o, 0, 0, 48, 48); try { m = x.getImageData(0, 0, 48, 48).data; } catch { m = 'todo'; } mascaras.set(k, m); }
  if (m === 'todo') return true; const a = Math.min(47, u * 48 | 0), b = Math.min(47, v * 48 | 0); for (const [i, j] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (m[(Math.min(47, Math.max(0, b + j)) * 48 + Math.min(47, Math.max(0, a + i))) * 4 + 3] > 60) return true; return false;
}
export const soltarDibujos = () => { hechos.clear(); pintados.clear(); peso = 0; };
/** La foto pequeña para la bandeja. */
export function fotoPieza(id, color, copa) {
  if (copa) { const i = new Image(); i.src = direccionCopa(copa); i.alt = ''; i.className = 'de-foto'; i.draggable = false; return i; } if (id !== 'i-balda' && !(color && TONO[id])) return id[0] === 'd' && color ? id + ':' + color : id;
  const c = lienzo(112, 112); c.className = 'de-foto'; const pinta = () => { const o = original(id, color, null, 1); if (!o) return false; const x = c.getContext('2d'), a = o.naturalWidth || o.width, b = o.naturalHeight || o.height, k = 108 / Math.max(a, b); x.clearRect(0, 0, 112, 112); x.imageSmoothingQuality = 'high'; x.drawImage(o, 56 - a * k / 2, 56 - b * k / 2, a * k, b * k); return true; }; if (!pinta()) { const q = setInterval(() => { if (pinta()) clearInterval(q); }, 150); setTimeout(() => clearInterval(q), 9000); } return c;
}
export { ruta, sinColor };
