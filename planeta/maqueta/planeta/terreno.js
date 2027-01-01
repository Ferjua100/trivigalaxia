// El suelo redondo. Cada zona es una tira recta que se curva pegándola en rebanadas finas. Eso cuesta, así que se hace UNA vez por zona y se guarda
// («horneado»); luego girar el planeta es pegar tres o cuatro lienzos ya hechos. Solo durante el vuelo y al crecer se dibuja en rebanadas, y más gruesas.
import { ANCHO, MARGEN, CRECE, ALTO, ALTO_DIBUJO, SUELO, FRANJA, FRANJA_BARRIO, TAU, alturaDe, suave } from './geometria.js';
import { ficha, lienzo, gasta, guardar, pintaYa } from './arte.js';
/** La tira más corta, para ver el planeta de lejos: sin su centro (lo tapa el edificio) y con las dos mitades fundidas en plano, antes de curvarla. Así no quedan rayas. */
function junta(img, W) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, f = iw / (ANCHO + 2 * MARGEN), medio = (MARGEN + W / 2) * f, sobra = (ANCHO - W) * f, F = Math.min(110, ANCHO - W, W / 3) * f, c = lienzo((W + 2 * MARGEN) * f, ih), x = c.getContext('2d');
  x.drawImage(img, medio + sobra, 0, medio, ih, medio, 0, medio, ih); x.globalCompositeOperation = 'destination-out'; const g = x.createLinearGradient(medio, 0, medio + F, 0); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(medio, 0, F, ih);
  const e = lienzo(medio + F, ih), y = e.getContext('2d'); y.drawImage(img, 0, 0, medio + F, ih, 0, 0, medio + F, ih); y.globalCompositeOperation = 'destination-in'; const q = y.createLinearGradient(medio, 0, medio + F, 0); q.addColorStop(0, '#000'); q.addColorStop(1, 'rgba(0,0,0,0)'); y.fillStyle = q; y.fillRect(0, 0, medio + F, ih);
  x.globalCompositeOperation = 'lighter'; x.drawImage(e, 0, 0); e.width = 0; return c;
}

/**
 * El suelo hondo. Lo de arriba (con sus piedras y sus matas) y lo de abajo se quedan como están; en medio se abre un trozo de suelo nuevo hecho con el color de esa misma tierra
 * y con retazos lisos de ella, de borde perdido: ni juntas, ni cactus repetidos, ni conchas alargadas. Los suelos de losas y de camino, que son rectos, solo se estiran.
 */
const LISAS = { nubes: '#8FA6E8' }, LOSAS = new Set(['feria', 'futuro']), CORTE = { nubes: 34, dulces: 40, cristal: 30, nieve: 34, barrio: 6, desierto: 57, mar: 57, volcan: 58, playa: 48, jungla: 46, otono: 46, jardin: 43 },
  /** Lo que cae justo en el corte: va entero abajo, y arriba se tapa con el suelo de al lado. [desde, hasta] a lo ancho (0-1) y a lo alto (del dibujo), y de dónde se copia. */
  ENTERAS = { mar: [[.283, .35, 328, 374, .375], [.7, .757, 326, 364, .635]], desierto: [[.355, .388, 344, 364, .395]] };
export const hondo = (id, f, chica) => guardar(`tira|${f.clave}|${f.desde}`, () => {
  const img = f.img, w = img.naturalWidth || img.width, h = img.naturalHeight || img.height, e = h / ALTO_DIBUJO, F = id === 'barrio' ? FRANJA_BARRIO : FRANJA, c = lienzo(w, ALTO * e), x = c.getContext('2d'), a = F.y0 * e, b = (F.y1 - F.y0) * e, B = b * F.veces; x.imageSmoothingQuality = 'high';
  x.drawImage(img, 0, a, w, b, 0, a, w, B); x.globalCompositeOperation = 'source-atop';
  if (!LOSAS.has(id)) {
    const q = Math.min(1, 1160 / w), W = Math.round(w * q), H = Math.max(8, Math.round(b * q)), v = lienzo(W, H), z = v.getContext('2d', { willReadFrequently: true }); z.drawImage(img, 0, a, w, b, 0, 0, W, H); let P = null; try { P = z.getImageData(0, 0, W, H).data; } catch { /* sin retazos */ }
    // el color del suelo por columnas: el del medio de cada una, que no se entera de una piedra ni de una concha
    const nc = 22, nf = 3, tinta = lienzo(nc, nf), t = tinta.getContext('2d'), medio = [];
    if (P) for (let i = 0; i < nc; i++) for (let j = 0; j < nf; j++) {
      const l = [], x0 = Math.floor(i / nc * W - W * .02), x1 = Math.ceil((i + 1) / nc * W + W * .02), y0 = Math.floor(H * [.5, .62, .7][j]), y1 = Math.ceil(H * [.72, .86, .93][j]);
      for (let y = y0; y < y1; y++) for (let u = Math.max(0, x0); u < Math.min(W, x1); u += 3) { const k = (y * W + u) * 4; if (P[k + 3] > 200) l.push([P[k] + P[k + 1] + P[k + 2], P[k], P[k + 1], P[k + 2]]); }
      l.sort((m, n) => m[0] - n[0]); const m = l[Math.floor(l.length * .58)]; medio[j * nc + i] = m;
    }
    if (P) for (let j = 0; j < nf; j++) {                                      // donde la columna es toda roca o toda seto, el color del resto
      const l = medio.slice(j * nc, (j + 1) * nc).filter(Boolean).sort((m, n) => m[0] - n[0]), o = l[l.length >> 1]; if (o) for (let i = 0; i < nc; i++) { const m = medio[j * nc + i] ?? o, d = Math.abs(m[1] - o[1]) + Math.abs(m[2] - o[2]) + Math.abs(m[3] - o[3]), k = Math.max(0, Math.min(1, (d - 24) / 60)), v = [0, 1, 2, 3].map((n) => Math.round(m[n] + (o[n] - m[n]) * k)); medio[j * nc + i] = v; t.fillStyle = `rgb(${v[1]},${v[2]},${v[3]})`; t.fillRect(i, j, 1, 1); }
    }
    const corta = (CORTE[id] ?? 40) * F.veces / FRANJA.veces * e * (id === 'barrio' ? 2 : 1), pie = b - corta, nuevo = lienzo(w, B), y = nuevo.getContext('2d'); y.imageSmoothingQuality = 'high'; y.drawImage(tinta, 0, 0, nc, nf, 0, 0, w, B);
    if (P && !chica) {                                                         // retazos lisos: los trozos de la tira que menos se apartan del color de su columna
      const L = [], tw = 74, th = Math.min(H - 6, 34); for (let u = 6; u < W - tw - 6; u += 13) for (let r = 4; r + th <= H - 2; r += 6) {
        const m = medio[nc + Math.min(nc - 1, Math.floor((u + tw / 2) / W * nc))]; if (!m) continue; let d = 0, n = 0, mal = 0; for (let i = r; i < r + th; i += 3) for (let j = u; j < u + tw; j += 4) { const k = (i * W + j) * 4, g = Math.abs(P[k] - m[1]) + Math.abs(P[k + 1] - m[2]) + Math.abs(P[k + 2] - m[3]) + (255 - P[k + 3]) * 3; d += g; n++; if (g > 150) mal++; }
        L.push([mal / n * 700 + d / n, u, r]);
      }
      L.sort((m, n) => m[0] - n[0]); const buenos = L.slice(0, Math.max(24, L.length * .22 | 0)), S = lienzo(tw / q * 1.3, th / q * 1.3), s = S.getContext('2d'); let n = 0; const azar = () => (Math.sin(++n * 127.1 + 311.7) * 43758.5453 % 1 + 1) % 1, G = (Sx) => { s.globalCompositeOperation = 'destination-in'; s.save(); s.scale(S.width, S.height); const g = s.createRadialGradient(.5, .5, .16, .5, .5, .5); g.addColorStop(0, '#000'); g.addColorStop(.55, 'rgba(0,0,0,.75)'); g.addColorStop(1, 'rgba(0,0,0,0)'); s.fillStyle = g; s.fillRect(0, 0, 1, 1); s.restore(); };
      if (buenos.length > 8) for (let k = 0; k < 190; k++) {
        const px = azar() * w, py = (.04 + .92 * azar()) * B, u = px * q; let mejor = null, d = 1e9; for (let i = 0; i < 26; i++) { const o = buenos[azar() * buenos.length | 0], z2 = Math.abs(o[1] + tw / 2 - u) + azar() * 60; if (z2 < d) { d = z2; mejor = o; } } if (!mejor) continue;
        s.globalCompositeOperation = 'copy'; s.save(); if (azar() < .5) { s.translate(S.width, 0); s.scale(-1, 1); } s.drawImage(v, mejor[1], mejor[2], tw, th, 0, 0, S.width, S.height); s.restore(); G(); y.globalAlpha = .85; y.drawImage(S, px - S.width / 2, py - S.height / 2);
      } S.width = 0; y.globalAlpha = 1;
    }
    y.globalCompositeOperation = 'destination-in'; const g = y.createLinearGradient(0, 0, 0, B), sin = 'rgba(0,0,0,0)', p1 = corta / B, p2 = 1 - pie / B, f1 = Math.min(.09, p1 * .5); g.addColorStop(0, sin); g.addColorStop(Math.max(0, p1 - f1), sin); g.addColorStop(p1, '#000'); g.addColorStop(p2, '#000'); g.addColorStop(Math.min(1, p2 + Math.min(.06, (1 - p2) * .6)), sin); g.addColorStop(1, sin); y.fillStyle = g; y.fillRect(0, 0, w, B);
    x.drawImage(img, 0, a, w, corta, 0, a, w, corta); x.drawImage(img, 0, a + b - pie, w, pie, 0, a + B - pie, w, pie); x.drawImage(nuevo, 0, a);
    for (const [u0, u1, y0, y1, us] of ENTERAS[id] ?? []) for (const abajo of [0, 1]) {
      const an = (u1 - u0) * w, al = ((abajo ? y1 : F.y1) - y0) * e, r = lienzo(an, al), o = r.getContext('2d'); o.drawImage(img, (abajo ? u0 : us) * w, y0 * e, an, al, 0, 0, an, al); o.globalCompositeOperation = 'destination-in';
      for (const [X, Y] of [[an, 0], [0, al]]) { const g = o.createLinearGradient(0, 0, X, Y), b = abajo || X ? .16 : .3; g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(b, '#000'); g.addColorStop(1 - b, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); o.fillStyle = g; o.fillRect(0, 0, an, al); } x.drawImage(r, u0 * w, abajo ? (y0 + CRECE) * e : y0 * e); r.width = 0;
    }
    v.width = nuevo.width = tinta.width = 0;
  }
  const g = x.createLinearGradient(0, a, 0, a + B), t = LISAS[id]; g.addColorStop(0, t ? t + '00' : 'rgba(20,24,60,0)'); g.addColorStop(.22, t ? t + '30' : 'rgba(20,24,60,.1)'); g.addColorStop(.45, t ? t + '18' : 'rgba(20,24,60,.02)'); g.addColorStop(.66, 'rgba(255,250,214,.1)'); g.addColorStop(1, t ? t + '30' : 'rgba(255,250,214,0)'); x.fillStyle = g; x.fillRect(0, a, w, B);
  x.globalCompositeOperation = 'source-over'; x.drawImage(img, 0, 0, w, a + .6, 0, 0, w, a + .6); x.drawImage(img, 0, a + b - .6, w, h - a - b + .6, 0, a + B - .6, w, h - a - b + .6); return c;
});
/** El dibujo de una tira: el grande si ya está (o si hace falta por tamaño), si no el pequeño. `px` = px de lienzo por px de tira. */
export function tira(id, px, prisa = 1) {
  const de = (f) => ({ img: hondo(id, f, f.clave.endsWith('-m')), clave: f.clave + (f.antes === 'mal' ? '~' : ''), desde: f.desde }), g = px > .43 ? ficha('t/' + id, prisa) : null;
  if (g?.img) return de(g);   // ~ = el de repuesto
  const p = ficha(`t/${id}-m`, prisa); return p.img ? de(p) : null;
}
/**
 * Pega un trozo de tira curvado. x ya está en px de lienzo (D por px de pantalla); m, medidas; ang, ángulo del centro del sector; w, cuánto ha crecido (0-1).
 * `grosor` = ancho de cada rebanada en px de lienzo. u0/u1 = desde y hasta dónde (px de tira contando desde el borde izquierdo del sector).
 * Una rebanada es recta, y a la altura de las copas el arco es más largo que en la hierba. Deprisa (en un vuelo) se repite un poquito de dibujo en cada una; con
 * `salto` (px de lienzo que se admiten de desajuste) se hace por pisos, cada uno con el ancho que toca a su altura, y los filos salen limpios.
 * `solo` = en el lienzo no hay nada más que esta tira: cada pedazo sustituye a lo que pisa, y lo medio transparente (el mar que se pierde) no sale a rayas.
 */
export function pegar(x, D, img, m, cx, cy, ang, { grosor = 2.5, w = 1, u0 = -MARGEN, u1 = m.W + MARGEN, tope = Math.PI, salto = 0, solo = false, junta = false } = {}) {
  const A = junta ? m.W : ANCHO, LARGO = A + 2 * MARGEN, iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, fx = iw / LARGO, s = m.s, W = m.W, L = W / 2, R = m.R * D, alto = ALTO * s * D,
    sube = (m.R + SUELO * s) * D, px = s * D * w, X = cx * D, Y = cy * D, porU = m.alfa * w / W, n = Math.max(2, Math.ceil((u1 - u0) * px / grosor)), du = (u1 - u0) / n, pisa = salto + .8;
  const rebanada = (t, d, a) => {
    if (a < -tope || a > tope) return; const c = Math.cos(a), q = Math.sin(a), pisos = salto ? Math.max(1, Math.min(9, Math.ceil(alto * d * px / (2 * salto * R)))) : 1;
    x.setTransform(c, q, -q, c, X, Y);
    for (let k = 0; k < pisos; k++) {
      const y = alto * k / pisos, h = alto / pisos + (k < pisos - 1 ? 1.2 : 0), e = salto ? (sube - y - alto / pisos / 2) / R : 1 + (SUELO - 40) * s / m.R * .92;
      let sw = salto ? d + pisa / (px * e) : d * e + pisa / px, an = d * px * e + pisa; const x0 = -d * px * (salto ? e : 1) / 2;
      if (t + sw > LARGO) { an *= (LARGO - t) / sw; sw = LARGO - t; } if (sw <= 0) return;
      if (solo) { x.globalCompositeOperation = 'destination-out'; x.fillRect(x0, y - sube, an, h); x.globalCompositeOperation = 'lighter'; }
      x.drawImage(img, t * fx, y / alto * ih, sw * fx, h / alto * ih, x0, y - sube, an, h);
    }
  };
  for (let i = 0; i < n; i++) { const u = u0 + i * du; rebanada((u < L ? u : u + A - W) + MARGEN, du, ang + (u + du / 2 - L) * porU); }
  if (W < A - 2 && u0 < L && u1 > L) {                                     // de lejos falta el centro de la tira: las dos mitades se funden una en otra
    const F = Math.min(90, A - W, L * .5), k = Math.max(3, Math.ceil(F * px / Math.max(grosor, 1.6))), d = F / k, base = x.globalAlpha;
    for (let i = 0; i < k; i++) { const u = L + i * d; x.globalAlpha = base * (1 - (i + .5) / k); rebanada(u + MARGEN, d, ang + (u + d / 2 - L) * porU); }
    x.globalAlpha = base;
  }
  if (solo) x.globalCompositeOperation = 'source-over';
}
/** Lo que mide el suelo curvado de una zona: w × h px de pantalla, con el centro del planeta en (ox, oy). */
export function cajaDeSuelo(m) {
  const medio = Math.min(Math.PI / 2, m.alfa * (.5 + MARGEN / ANCHO)), fuera = m.R + SUELO * m.s, dentro = m.R - (ALTO - SUELO) * m.s,
    w = 2 * fuera * Math.sin(medio) + 4;
  return { w, h: fuera - dentro * Math.cos(medio) + 4, ox: w / 2, oy: fuera + 2 };
}
// Los suelos ya curvados: pocos y grandes, así que van en su propio estante. Curvar uno se hace por tramos, para no parar el giro.
const suelos = new Map(), TRAMO = 145, MAS = 5; let vez = 0;
/** Cuánto puede medir una rebanada (px de lienzo) sin que se note que es recta: depende de lo curvo que sea el planeta. */
const fino = (m) => Math.max(4, Math.min(14, m.R / 45));
/** El suelo de una zona de cerca, curvado, en su lienzo (lleva dentro ox y oy), o null si aún no está. `ya`: terminarlo ahora mismo. */
export function hornear(id, m, D, ya = false) {
  const t = tira(id, m.s * D, 6); if (!t) return null; const clave = `${t.clave}|${m.R.toFixed(1)}|${m.alfa.toFixed(3)}|${D}`; let s = suelos.get(clave);
  if (!s) {
    const { w, h, ox, oy } = cajaDeSuelo(m), c = lienzo(w * D, h * D), x = c.getContext('2d'); x.imageSmoothingQuality = 'medium'; c.ox = ox; c.oy = oy;
    suelos.set(clave, s = { c, x, u: -MARGEN });
    if (suelos.size > MAS) {
      const [vieja] = [...suelos].sort((a, b) => a[1].vez - b[1].vez).find(([k]) => k !== clave); suelos.get(vieja).c.width = 0; suelos.delete(vieja);
    }
  }
  s.vez = ++vez; const fin = ANCHO + MARGEN;
  while (s.u < fin && (ya || gasta())) {
    const u1 = Math.min(fin, s.u + TRAMO); pegar(s.x, D, t.img, m, s.c.ox, s.c.oy, 0, { u0: s.u, u1, grosor: fino(m), salto: .8, solo: true }); s.u = u1; pintaYa(s.c);
  }
  return s.u >= fin ? s.c : null;
}
/** El aro de suelos del planeta entero. Cada zona se pega según llega su tira; lo que falte se queda en hueco. `ids`: qué zona hay en cada sector. */
let elAro = null;
export function aro(ids, m, D) {
  const clave = `${ids}|${m.R.toFixed(1)}|${D}`;
  if (elAro?.clave !== clave) {
    const r = m.R + SUELO * m.s + 2, c = lienzo(2 * r * D, 2 * r * D); if (elAro) elAro.c.width = 0;
    elAro = { clave, c, x: c.getContext('2d'), hechas: new Map() }; elAro.x.imageSmoothingQuality = 'medium'; c.r = r; c.filo = false; c.hechas = elAro.hechas;
  }
  const { c, x, hechas } = elAro, r = c.r, n = ids.length;
  if ([...hechas].some(([i, k]) => k.endsWith('~') && tira(ids[i], m.s * D, 6)?.clave !== k)) {
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); hechas.clear(); c.filo = false;
  }   // ha llegado un suelo que estaba de repuesto
  // Cada tira se curva sola en un lienzo de paso (así sus bordes, que se van perdiendo, no salen a rayas) y luego se pega. La tierra dormida, además, se recorta en redondo:
  // por fuera es una bola lisa de luna, no un cerro detrás de otro.
  let paso = null; const DORMIDA = /^luna/, LISO = m.R + alturaDe(214) * m.s, pon = (i, mas) => {
    const t = tira(ids[i], m.s * D, 6); if (!t) return; if (!paso) paso = lienzo(c.width, c.height); const y = paso.getContext('2d'), a = i * m.alfa, duerme = DORMIDA.test(ids[i]);
    y.setTransform(1, 0, 0, 1, 0, 0); y.clearRect(0, 0, c.width, c.height); y.imageSmoothingQuality = 'medium'; const corta = m.W < ANCHO - 2, img = corta ? junta(t.img, m.W) : t.img; pegar(y, D, img, m, r, r, a, { grosor: 3.4, tope: 99, salto: .8, solo: true, junta: corta, ...mas }); if (corta) img.width = 0;
    x.save(); if (duerme) { x.setTransform(D, 0, 0, D, r * D, r * D); bola(LISO, 0); x.clip(); } x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(paso, 0, 0); x.restore();
  };
  // La bola de lo dormido: redonda y, junto a la primera y la última tierra despierta, baja poco a poco y se mete por detrás de su loma.
  const una = ids.findIndex((id) => DORMIDA.test(id)), de = (una - .5) * m.alfa, a = (n - .5) * m.alfa, CAE = una > 0 ? Math.min(.34, m.alfa * .4) : 0;
  const borde = (hasta) => { x.beginPath(); for (let k = 0; k <= 160; k++) { const u = de - CAE + (a - de + 2 * CAE) * k / 160, f = CAE ? Math.min(suave((u - de + CAE) / CAE), suave((a + CAE - u) / CAE)) : 1, q = m.R * .96 + (hasta - m.R * .96) * f; x.lineTo(Math.sin(u) * q, -Math.cos(u) * q); } }, bola = (hasta, dentro = .7) => { borde(hasta); for (let k = 160; k >= 0; k--) { const u = de - CAE + (a - de + 2 * CAE) * k / 160; x.lineTo(Math.sin(u) * m.R * dentro, -Math.cos(u) * m.R * dentro); } x.closePath(); };
  if (una >= 0 && !hechas.size && gasta()) {
    const g = x.createRadialGradient(0, 0, m.R * .8, 0, 0, LISO); g.addColorStop(0, '#CFC8DB'); g.addColorStop(.75, '#A9ACBC'); g.addColorStop(1, '#C2C6D4'); x.setTransform(D, 0, 0, D, r * D, r * D); bola(LISO); x.fillStyle = g; x.fill(); c.filo = false;
  }
  ids.forEach((id, i) => {
    const t = tira(id, m.s * D, 6); if (!t || hechas.get(i) === t.clave || !gasta()) return; pon(i); hechas.set(i, t.clave);
    const j = (i + 1) % n; if (hechas.has(j)) pon(j, { u0: -MARGEN, u1: MARGEN + 8 }); pintaYa(c);   // la de la derecha siempre queda encima de esta
  }); if (paso) paso.width = 0;
  if (una >= 0 && hechas.size === n && !c.filo) {                              // un filo de luz por fuera, para que la bola tenga volumen
    c.filo = true; x.save(); x.setTransform(D, 0, 0, D, r * D, r * D); const va = CAE ? m.alfa * .3 : 0, arco = (q, o, u, v) => { x.globalAlpha = o; x.beginPath(); x.arc(0, 0, q, u - Math.PI / 2, v - Math.PI / 2); x.stroke(); };
    for (const [w, o, q, col] of [[16, .16, 8, '#F6F4FF'], [9, .2, 4.5, '#F6F4FF'], [2, .75, .6, '#77769A']]) {      // hacia las tierras despiertas se va perdiendo
      x.lineWidth = w * m.k; x.strokeStyle = col; arco(LISO - q * m.k, o, de + va, a - va); for (let k = 0; k < 14 && va; k++) { const u = va * k / 14, v = va * (k + 1) / 14; arco(LISO - q * m.k, o * suave((k + .5) / 14), de + u, de + v); arco(LISO - q * m.k, o * suave((k + .5) / 14), a - v, a - u); }
    } x.restore();
  }
  return c;
}
export const olvidaSuelos = (aroTambien = true, cercaTambien = true) => {
  if (cercaTambien) { for (const s of suelos.values()) s.c.width = 0; suelos.clear(); } if (aroTambien && elAro) { elAro.c.width = 0; elAro = null; }
};
export const pesoSuelos = () => [...suelos.values()].reduce((a, s) => a + s.c.width * s.c.height * 4, 0) + (elAro ? elAro.c.width * elAro.c.height * 4 : 0);
export { TAU };
