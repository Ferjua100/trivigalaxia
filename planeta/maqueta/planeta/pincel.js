// El pincel: pinta el planeta en el lienzo que se le diga. No sabe de capas, de dedos ni de relojes; recibe la escena S que lleva motor.js:
//   est (el estado) · secs, M (los sectores) · v, giro, m, W, H, margen (la vista) · luz · nivel (energía que se ve) · t (segundos) · quieto (menos movimiento)
//   decorando · permisos, mirada (de quién es cada tierra y cuál se está mirando) · fiesta, energia, crece · toques (lo que está dando un saltito)
//   Lo de encima de una tierra se pinta de atrás adelante por su fondo f, el edificio y el buzón incluidos. Lo que da un saltito sale de la lámina: lo pinta frente(),
//   con lo que tiene por delante, y así la lámina no se rehace en cada fotograma.
import { ANCHO, BUZON, FONDO_EDIFICIO, SUELO, TAU, alturaDe, alturaDeFondo, angulo, cabe, entre, lerp, medida, medidas, mod, suave } from './geometria.js';
import { zona } from './zonas.js';
import { LUZ, FX } from './datos.js';
import { clavePieza, pintaYa, esRepuesto, ficha, sprite, lista, mide, lienzo, guardar, sinColor } from './arte.js';
import { hornear, aro, tira, pegar, hondo } from './terreno.js';
import { respaldo } from './respaldo.js';
import { resplandor, halo, volumen, HALO } from './cielo.js';
import { corazon, latido } from './corazon.js';
import { bandas, anillo } from './anillo.js';
import * as vida from './vida.js';
import { chispas, elastico, onda } from './fiesta.js';
import { queHace, meneo, reaccion, DURA } from './reacciones.js';
import { visitaLejana, detras as pasaDetras, delante as pasaDelante, sombraDeRoca } from './paisaje.js';

const PISA = alturaDeFondo(FONDO_EDIFICIO), LUMI = { x: 58, f: 34 };                // el edificio pisa al fondo; delante queda todo el suelo

export const CASAS = 'arbol barco calabaza capsula caracol caravana colina iglu invernadero libro magdalena nube playa roca seta tejado torre'.split(' ');   // orden de img/casas-m.webp
export { clavePieza };
/** El dibujo de una cosa puesta: { id: 'd-dado', c: 'azul' }. */
export const claveCosa = (c) => clavePieza(c.c ? `${c.id}:${c.c}` : c.id);
/** A qué tamaños se prepara un adorno: de escalón en escalón. Con cuarenta cosas, cada una a su distancia, no hay que guardar cuarenta tamaños. */
export const escalon = (px) => Math.round(24 * 1.17 ** Math.ceil(Math.log(Math.max(24, px) / 24) / .157));
export const claveEdificio = (s, etapa = s.etapa) => (s.casa ? clavePieza(s.casa, 'casa') : `ed/${s.id}-${etapa}`);

export function crearPincel(S) {
  let x = null, D = 1, m = null, directo = false, enVuelo = false, apunta = null; const desde = performance.now();
  const luces = [], nacidos = new Map();
  const tarda = () => performance.now() - desde > 900;                        // si las imágenes no llegan, se pinta el dibujo de respaldo

  /** Desde aquí se pinta en `ctx`: `d` px de lienzo por px de pantalla; `med`, medidas con el centro del planeta donde caiga en ese lienzo. */
  function en(ctx, d, med, finura = 'medium') {
    x = ctx; D = d; m = med; luces.length = 0;
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = finura;
  }
  const limpia = () => { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, x.canvas.width, x.canvas.height); };
  const llano = () => x.setTransform(D, 0, 0, D, 0, 0);
  /** Pone el origen a `r` px del centro del planeta y en el ángulo `a`, con el eje hacia fuera. */
  function poner(r, a) {
    const c = Math.cos(a), s = Math.sin(a), X = (m.cx + s * r) * D, Y = (m.cy - c * r) * D, recto = Math.abs(a) < 1e-4;
    x.setTransform(c * D, s * D, -s * D, c * D, recto ? Math.round(X) : X, recto ? Math.round(Y) : Y);
  }
  /** Lo que llega a mitad de un vuelo aparece poco a poco. Las láminas no: esperan a tenerlo todo y aparecen enteras. */
  function nace(clave) {
    if (S.quieto || !enVuelo) { if (!nacidos.has(clave)) nacidos.set(clave, -1e6); return 1; }
    const ms = performance.now(); let t = nacidos.get(clave); if (t === undefined) { nacidos.set(clave, t = ms); S.naciendo = ms + 320; }
    return entre((ms - t) / 260, 0, 1);
  }
  function salto(clave) {                                                     // el saltito de lo que se toca
    const t = S.toques.get(clave); if (t === undefined) return null; const p = (S.ahora() - t) / 900; if (p >= 1) return null;
    const q = Math.exp(-p * 4.5) * Math.sin(p * 19); return { y: Math.sin(Math.min(1, p * 2.6) * Math.PI) * 13 * m.k * (1 - p), sx: 1 + .10 * q, sy: 1 - .12 * q };
  }

  /** Lo suyo de cada cosa, cuando la tocan: el dragón echa una llamarada, la fuente salpica… */
  function hace(clave, donde) {
    const t0 = S.toques.get(donde), que = t0 === undefined || S.quieto || S.decorando ? null : queHace(sinColor(clave)), t = que ? (S.ahora() - t0) / 1000 : 9; return t < DURA ? { que, t } : null;
  }

  // ───────── una pieza de pie en el suelo
  /** Los edificios tienen versión pequeña: vale de lejos y mientras llega la grande. En el vuelo y en la foto del planeta (directo) se pega el original, sin prepararlo. */
  function dibujo(clave, px) {
    const ed = clave.startsWith('ed/'), prisa = ed || clave[0] === 'c' ? 5 : 3, basta = (ed && px <= 190) || (chica(clave, px) && !lista(clave));
    if (directo) return (basta ? ficha(clave + '-m', 5).img ?? lista(clave) : ficha(clave, prisa).img ?? (ed ? ficha(clave + '-m', 5).img : null));
    if (clave[0] === 'd') px = escalon(px); if (basta && !ed) return sprite(clave + '-m', px, prisa); return sprite(clave, px, prisa) ?? (ed && !lista(clave) ? sprite(clave + '-m', Math.min(px, 176), 5) : null);
  }
  /** Adornos y mascotas también tienen versión pequeña: la vista entera los pinta diminutos. */
  const chica = (clave, px) => /^[dm]\//.test(clave) && px <= 122;
  const anchoEdificio = (s) => mide(claveEdificio(s))[0] * m.b * (s.casa ? 1.02 : 1) * s.w;
  const anchoCosa = (c) => medida(c).w * m.d;
  const anchoBuzon = (s) => { const [w, h] = mide(clavePieza(s.buzon)); return Math.min(BUZON.w / w, BUZON.h / h) * w * m.d; };
  /** Lo que hay de pie en una tierra, de atrás adelante. De lejos, solo tres, a los lados: la más grande de cada uno y otra más. Manda el edificio. */
  const filas = new WeakMap();
  function enOrden(s) {
    let o = filas.get(s.cosas); if (o && o.casa === s.casa) return o; o = [{ que: 'ed', f: FONDO_EDIFICIO }, { que: 'lumi', f: LUMI.f }, { que: 'bz', f: BUZON.f }, ...s.cosas.map((c) => ({ que: c.n, f: c.f, c }))].sort((a, b) => a.f - b.f);
    const g = s.cosas.map((c) => ({ c, a: ((z) => z.w * z.h)(medida(c)) })).filter(({ c }) => Math.abs(c.x) > 92 && Math.abs(c.x) < 172).sort((a, b) => b.a - a.a), una = (d) => g.find(({ c }) => c.x * d > 0), L = [una(-1), una(1)].filter(Boolean), otra = g.find(({ c }) => L.every((z) => Math.abs(z.c.x - c.x) > 46)); if (otra) L.push(otra); o.lejos = new Set(L.map(({ c }) => c.n)); o.casa = s.casa; filas.set(s.cosas, o); return o;
  }
  /** En la primera vista de cerca, de las zonas de los lados solo se pide lo que asoma en la pantalla. Lo demás llega después, cuando ya se ve todo (S.asoman). */
  function asoma(i, a, w) {
    const g = m.v < 1 ? undefined : S.asoman?.get(i); if (g === undefined) return true; const X = S.m.cx + Math.sin(g + (a ?? 0)) * (S.m.R + 30 * S.m.k);
    return X > -w * .6 - 6 && X < S.W + w * .6 + 6;
  }
  /** Prepara lo que lleva una zona, sin pintarla y hasta donde llegue el saldo de este fotograma. Devuelve cuántas piezas faltan por llegar o por preparar. */
  function faltan(s, med, d) {
    const antes = [m, D]; m = med; D = d; let n = 0; const ya = (c, a, w, prisa) => { if (asoma(s.i, a, w) && !sprite(chica(c, w * D) && !lista(c) ? c + '-m' : c, c[0] === 'd' ? escalon(w * D) : w * D, prisa)) n++; };
    if (s.abierta) {
      ya(claveEdificio(s), 0, anchoEdificio(s), 5); if (s.buzon) ya(clavePieza(s.buzon), angulo(m, BUZON.x), anchoBuzon(s), 3);
      for (const c of s.cosas) ya(claveCosa(c), angulo(m, c.x), anchoCosa(c), 3);
    } else if (espera(s)) { const [c, w] = deSilueta(s); ya(c, 0, w / D, 1); }
    if (S.est.lumi === s.i && m.v > .6 && !S.decorando && !sprite('g/lumi', 58 * m.k * D, 2)) n++;
    [m, D] = antes; return n;
  }
  /** r = distancia al centro del planeta · a = ángulo · w = ancho en px de pantalla. */
  function pieza(clave, w, r, a, { ax = 0, sx = 1, sy = 1, sube = 0, alfa = 1, sombra = 0, blanco = 0, gira = 0, hace: h2 = null } = {}) {
    const [w0, h0] = mide(clave), h = w * h0 / w0, s = dibujo(clave, w * D); if (!s) return; const al = alfa * nace(clave); if (al <= .004) return;
    const mu = h2 && meneo(h2.que, h2.t); if (mu) { ax += (mu.ax ?? 0) * m.k; sube += (mu.sube ?? 0) * m.k; gira += mu.gira ?? 0; sx *= mu.sx ?? 1; }
    poner(r, a); if (ax) x.translate(ax, 0);
    if (sombra) {                                                             // la sombra de apoyo: ancha y corrida hacia delante, y más oscura justo donde pisa
      const casa = clave[0] === 'e' || clave[0] === 'c', l = Math.min(1, 1.15 - sube / (60 * m.k)), a2 = al * sombra, W = w * (casa ? 1.04 : 1.36) * l, H = Math.min(w * (casa ? .17 : .30), h * .36);
      if (m.v > .5) { x.globalAlpha = .46 * a2; x.drawImage(resplandor('#1C1030'), -W / 2 + w * .07, -H * .74, W, H); }
      x.globalAlpha = .6 * a2; x.drawImage(resplandor('#150A22'), -w * .53 * l, -H * .52, w * 1.06 * l, H * .7);
    }
    if (sube) x.translate(0, -sube); if (gira) x.rotate(gira); if (sx !== 1 || sy !== 1) x.scale(sx, sy);
    x.globalAlpha = al; if (clave[0] === 'd' && !directo) { const f = filo(clave, s), e = 2 * w / (s.width || w); x.drawImage(f, -w / 2 - e, -h - e, w + 2 * e, h + 2 * e); } else x.drawImage(s, -w / 2, -h, w, h);
    if (blanco > .01) { x.globalAlpha = al * blanco; x.drawImage(tenido(`blanco|${clave}`, s, '#FFF9E2', '#FFF9E2'), -w / 2, -h, w, h); }
    x.globalAlpha = 1; if (esRepuesto(clave)) return; const e = w / w0, foto = clave; clave = sinColor(clave);   // el de repuesto no tiene ventanas ni chimenea en su sitio
    if (FX[clave] && m.v > .55 && al > .5) {
      x.save(); x.translate(-w / 2, -h); x.scale(e, e); const o = al * suave((m.v - .55) / .3);
      if (apunta) apunta.efectos.push({ clave, T: x.getTransform(), o }); else vida.efectos(x, FX[clave], S.t, S.luz.luces, o); x.restore();
    }
    if (LUZ[clave] && S.luz.luces > .02 && blanco < .5) luces.push({ clave, foto, w, h, e, T: x.getTransform(), al: al * (1 - blanco) });
    if (h2) { poner(r, a); reaccion(x, h2.que, h2.t, w, h, m.k); }
  }
  /** Un filo claro alrededor de los adornos: así el elefante verde no se pierde contra el seto. */
  const filo = (clave, s) => guardar(`filo|${clave}|${s.width}|${ficha(clave).desde}`, () => {
    const c = lienzo(s.width + 4, s.height + 4), z = c.getContext('2d'), t = tenido(`claro|${clave}|${s.width}`, s, '#FFFBEA', '#FFF3CF', 9999); z.globalAlpha = .26;
    for (let i = 0; i < 8; i++) z.drawImage(t, 2 + Math.cos(i * TAU / 8) * 1.25, 2 + Math.sin(i * TAU / 8) * 1.25, s.width, s.height);
    z.globalAlpha = 1; z.globalCompositeOperation = 'destination-out'; z.drawImage(t, 2, 2, s.width, s.height); z.globalCompositeOperation = 'source-over'; z.drawImage(s, 2, 2); return c;
  });
  /** La silueta de un dibujo, de un color (o de dos, de arriba abajo). */
  const tenido = (id, s, arriba, abajo, tope = 420) => guardar(id, () => {
    const w = Math.min(tope, s.naturalWidth || s.width), c = lienzo(w, w * (s.naturalHeight || s.height) / (s.naturalWidth || s.width)),
      z = c.getContext('2d'), g = z.createLinearGradient(0, 0, 0, c.height);
    z.drawImage(s, 0, 0, c.width, c.height); z.globalCompositeOperation = 'source-in'; g.addColorStop(0, arriba); g.addColorStop(1, abajo);
    z.fillStyle = g; z.fillRect(0, 0, c.width, c.height); return c;
  });

  // ───────── de quién es: lo que no toca se queda en penumbra
  const permiso = (i) => S.permisos?.(i) ?? null, propia = (p) => p === 'mia' || p === 'hecha' || p === 'libre';
  /** De cerca, ¿se queda en penumbra la tierra i? La que se está mirando, nunca. */
  const apagada = (i) => !!S.permisos && S.decorando && i !== S.mirada && !propia(permiso(i));
  /** Oscurece lo ya pintado en el lienzo, sin tocar lo transparente. */
  /** Si la tierra i es la de la derecha (1) o la de la izquierda (-1) de la que se mira. */
  const lado = (i) => { const n = S.secs.length, d = mod(i - S.mirada, n); return d === 1 ? 1 : d === n - 1 ? -1 : 0; };
  function penumbra(o = 1, l = 0) { x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'source-atop'; for (const c of [`rgba(120,122,160,${.42 * o})`, `rgba(24,20,72,${.5 * o})`]) { if (l) { const W = x.canvas.width / 2, u = m.k * D, g = x.createLinearGradient(W - l * 236 * u, 0, W - l * 168 * u, 0); g.addColorStop(0, c.replace(/[\d.]+\)$/, '0)')); g.addColorStop(1, c); x.fillStyle = g; } else x.fillStyle = c; x.fillRect(0, 0, x.canvas.width, x.canvas.height); } x.globalCompositeOperation = 'source-over'; }
  /** El candado que flota encima de las que no tocan. Se dibuja una vez. */
  const elCandado = () => guardar('candado|' + D, () => {
    const l = 56, c = lienzo(l * D, l * D), z = c.getContext('2d'); z.scale(D * l / 56, D * l / 56); z.lineJoin = z.lineCap = 'round'; const g = z.createRadialGradient(28, 24, 4, 28, 28, 27); g.addColorStop(0, 'rgba(72,62,150,.95)'); g.addColorStop(1, 'rgba(34,28,96,.92)'); z.fillStyle = g; z.beginPath(); z.arc(28, 28, 26, 0, TAU); z.fill(); z.lineWidth = 2.5; z.strokeStyle = 'rgba(255,255,255,.8)'; z.stroke();
    z.lineWidth = 8.5; z.strokeStyle = '#3A2A78'; z.beginPath(); z.arc(28, 23.5, 7.5, Math.PI, 0); z.lineTo(35.5, 28); z.moveTo(20.5, 23.5); z.lineTo(20.5, 28); z.stroke(); z.lineWidth = 4.6; z.strokeStyle = '#E3E6FF'; z.stroke();
    const o = z.createLinearGradient(0, 26, 0, 43); o.addColorStop(0, '#FFE28A'); o.addColorStop(1, '#F2A92C'); z.fillStyle = o; z.strokeStyle = '#7A4A10'; z.lineWidth = 2.4; z.beginPath(); z.roundRect(16.5, 26.5, 23, 17, 4.5); z.fill(); z.stroke(); z.fillStyle = '#7A4A10'; z.beginPath(); z.arc(28, 33.4, 2.6, 0, TAU); z.fill(); z.fillRect(26.8, 34, 2.4, 5); return c;
  });
  /** En el corte de la tierra, justo debajo de la hierba, donde no tapa nada; si la tierra solo asoma por un lado, en lo que se ve de ella. */
  const dondeCandado = (q) => {
    const r = m.R - Math.min(27 * m.k, Math.max(18, (S.H - S.margen.aba - m.suelo) * .5)), x0 = 34, x1 = S.W - S.margen.der - 34, X = m.cx + Math.sin(q.a) * r; if (Math.abs(q.a) < m.alfa * .5) return { x: entre(X, x0, x1), y: m.cy - Math.cos(q.a) * r };
    const lado = Math.sign(q.a), g = q.a - lado * m.alfa * .5, borde = m.cx + Math.sin(g) * r, x = entre(lado > 0 ? Math.max(borde + 40, X) : Math.min(borde - 40, X), borde > S.W || borde < 0 ? -999 : x0, borde > S.W || borde < 0 ? S.W + 999 : x1), r2 = m.R + 54 * m.k; if (S.W < 600 && (lado > 0 ? x < borde + 24 : x > borde - 24)) return { x: -999, y: 0 };      // en el móvil la vecina asoma tan poco que el candado caería encima de la propia
    return { x, y: m.cy - Math.sqrt(Math.max(0, r2 * r2 - (x - m.cx) ** 2)) };
  };
  function candados(vis) {
    if (!S.permisos || !S.decorando) return; llano(); for (const q of vis) { const p = permiso(q.s.i); if (!p || propia(p)) continue; const { x: a, y: b } = dondeCandado(q); if (a < -30 || a > S.W + 30) continue; const t = S.toques.get(q.s.i + '|cd'), u = t === undefined ? 1 : (S.ahora() - t) / 600, g = u < 1 ? Math.sin(u * 19) * .32 * (1 - u) : 0, e = (S.mirada === q.s.i ? .82 : .74) * (u < 1 ? 1 + .18 * (1 - u) : 1);
      x.save(); x.translate(a, b + (S.quieto ? 0 : Math.sin(S.t * 1.7 + q.s.i) * 3)); x.rotate(g); x.scale(e, e); x.drawImage(elCandado(), -28, -28, 56, 56); x.restore(); }
  }
  /** Desde el espacio, un rayo de luz dorada sube de la tierra propia. Con todo hecho, se queda en una estrella. */
  function elRayo(vis) {
    if (!S.permisos || S.esLuna) return; const q = vis.find((z) => enCirculo(z) && ['mia', 'hecha'].includes(permiso(z.s.i))); if (!q) return; const hecha = permiso(q.s.i) === 'hecha', al = suave((.55 - m.v) / .3); if (al <= .01) return;
    const pu = S.quieto ? .5 : .5 + .5 * Math.sin(S.t * 2.2), alto = Math.max(S.W, S.H) * .62, w = Math.max(m.arco * 1.15, 46 * m.q); poner(m.R + 40 * m.s, q.a); x.globalCompositeOperation = 'lighter';
    if (!hecha) { x.globalAlpha = al * (.7 + .2 * pu); x.drawImage(haz(), -w * 1.05, -alto, w * 2.1, alto); x.globalAlpha = al * (.75 + .25 * pu); x.drawImage(haz(), -w * .42, -alto * .8, w * .84, alto * .8); x.globalAlpha = al * .8; x.drawImage(resplandor('#FFC24A'), -w * 1.3, -w * .8, w * 2.6, w * 1.6); }
    for (let n = 0; n < (hecha ? 3 : 9); n++) { const u = S.quieto ? (n + .5) / 9 : mod(S.t * .16 + n / 9, 1), l = (hecha ? 26 : 9 + 13 * vida.azarDe(n, 3)) * m.q * (hecha ? .7 + .3 * pu : 1); x.globalAlpha = al * (hecha ? .9 : Math.sin(u * Math.PI)); x.drawImage(vida.ESTRELLA('#FFE58A'), (hecha ? (n - 1) * 20 * m.q : (vida.azarDe(n, 4) - .5) * w * 1.1) - l / 2, -(hecha ? 660 * m.b + (n % 2 ? 0 : 14) * m.q : u * alto * .62) - l / 2, l, l); }
    x.globalAlpha = 1; x.globalCompositeOperation = 'source-over';
  }
  const haz = () => guardar('haz', () => { const c = lienzo(128, 256), z = c.getContext('2d'); for (let i = 0; i < 128; i++) { const u = Math.abs(i / 127 * 2 - 1); z.fillStyle = `rgba(255,222,130,${(.95 * (1 - suave(u)) ** 1.6).toFixed(3)})`; z.fillRect(i, 0, 1, 256); } z.globalCompositeOperation = 'destination-in'; const g = z.createLinearGradient(0, 256, 0, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(.05, 'rgba(0,0,0,.35)'); g.addColorStop(.15, '#000'); g.addColorStop(.36, 'rgba(0,0,0,.72)'); g.addColorStop(1, 'rgba(0,0,0,0)'); z.fillStyle = g; z.fillRect(0, 0, 128, 256); return c; });

  /** La luz del suelo al decorar: el filo de la tierra, los puntos donde cabe lo que se lleva y el redondel de lo elegido. Se pinta una vez, no en cada fotograma. */
  function luzDelSuelo({ mano, otras, casa, elegida }) {
    limpia(); llano(); const punto = (u, f) => { const a = angulo(m, u), r = m.R + alturaDeFondo(f) * m.s; return [m.cx + Math.sin(a) * r, m.cy - Math.cos(a) * r, a]; };
    // el filo: por delante de punta a punta, y las cuatro esquinas redondas. Repartido por igual a lo ancho: así no sale a tramos
    const RX = 30, RF = 44, F0 = -5, F1 = 106, L = 198, borde = []; const esquina = (cx, cf, a0) => { for (let k = 0; k <= 14; k++) { const t = a0 + k / 14 * Math.PI / 2; borde.push(punto(cx + Math.cos(t) * RX, cf + Math.sin(t) * RF)); } }, recta = (u0, u1, f) => { for (let k = 1; k < 48; k++) borde.push(punto(lerp(u0, u1, k / 48), f)); };
    esquina(L - RX, F1 - RF, 0); const i0 = 5; recta(L - RX, RX - L, F1); esquina(RX - L, F1 - RF, Math.PI / 2); const i1 = borde.length - 6; esquina(RX - L, F0 + RF, Math.PI); recta(RX - L, L - RX, F0); esquina(L - RX, F0 + RF, Math.PI * 1.5);
    const traza = (l) => { x.beginPath(); l.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); };
    x.lineJoin = x.lineCap = 'round'; const e = Math.min(1.3, m.k * .75); traza(borde); x.closePath(); x.fillStyle = mano ? 'rgba(255,246,190,.16)' : 'rgba(255,246,190,.06)'; x.fill(); x.strokeStyle = 'rgba(255,236,160,.3)'; x.lineWidth = 2.4 * e; x.stroke();
    const izq = punto(-L, 50)[0], der = punto(L, 50)[0]; for (const [w, o] of [[20, .13], [11, .24], [4.4, 1]]) { const g = x.createLinearGradient(izq, 0, der, 0); for (const [p, q] of [[0, .1], [.1, 1], [.9, 1], [1, .1]]) g.addColorStop(p, `rgba(255,224,120,${o * q})`); x.strokeStyle = g; x.lineWidth = w * e; traza(borde.slice(i0, i1)); x.stroke(); }
    if (mano) {                                                                // una luz en cada sitio donde de verdad cabe. Con cerco oscuro, para que se vean también en la nieve, la arena y las nubes
      const c = lienzo(40 * D, 20 * D), z = c.getContext('2d'); z.scale(D, D * .5); const g = z.createRadialGradient(20, 20, 0, 20, 20, 20); for (const [p, q] of [[0, '#fff'], [.3, '#FFFDEB'], [.4, '#FFD84A'], [.47, 'rgba(120,70,0,.55)'], [.62, 'rgba(120,70,0,.16)'], [1, 'rgba(120,70,0,0)']]) g.addColorStop(p, q); z.fillStyle = g; z.fillRect(0, 0, 40, 40);
      for (let f = 8, i = 0; f <= 98; f += 10, i++) for (let u = -180 + (i % 2) * 9; u <= 180; u += 18) { if (cabe({ id: mano.id, t: mano.t, x: u, f }, otras, { casa })) continue; const [a, b, t] = punto(u, f), e = (.6 + .4 * f / 100) * entre(m.k * .6, .55, 1.15); x.save(); x.translate(a, b); x.rotate(t); x.drawImage(c, -20 * e, -10 * e, 40 * e, 20 * e); x.restore(); }
    }
    if (elegida) { const { w } = medida(elegida), [a, b, t] = punto(elegida.x, elegida.f), l = Math.max(20, w * .62) * m.k; x.save(); x.translate(a, b); x.rotate(t); x.translate(0, -l * .1); for (const [g, o] of [[9, .3], [3.4, 1]]) { x.strokeStyle = `rgba(255,201,60,${o})`; x.lineWidth = g; x.beginPath(); x.ellipse(0, 0, l, l * .32, 0, 0, TAU); x.stroke(); } x.restore(); }
  }
  /** Al caer algo: unas nubecillas de polvo a los lados (o gotas, o hojas, según lo que sea). */
  const POLVO = { nubes: ['#FFFFFF', '#E3EBFF'], playa: ['#FFE9B5', '#F6D38B'], desierto: ['#FBDDA6', '#EDBE7C'], volcan: ['#8C6A78', '#FF9A5A'], cristal: ['#D9F2FF', '#B7A4FF'], mar: ['#D7F6FF', '#9FE3F5'], dulces: ['#FFE0EF', '#FFC1DE'] };
  function polvo(vis) {
    for (const c of S.caidas ?? []) {
      const q = vis.find((v) => v.s.i === c.zona), u = (S.ahora() - c.t0) / 1000 - .3; if (!q || u < 0 || u > .75) continue; const p = u / .75, agua = c.de === 'agua', [c1, c2] = agua ? ['#E4FAFF', '#8FDCF5'] : c.de === 'planta' ? ['#CFF2A0', '#8CCB5E'] : POLVO[q.s.id] ?? ['#F6E7C4', '#D9C08F'];
      poner(m.R + alturaDeFondo(c.f) * m.s, q.a + angulo(m, c.x)); for (let n = 0; n < 9; n++) { const l = n % 2 ? 1 : -1, az = vida.azarDe(n, 91), g = 1 - (1 - p) ** 2.4, X = l * (c.w * .3 + (10 + 26 * az) * g) * m.k, Y = (agua ? -(26 + 20 * az) * 4 * p * (1 - p) : -(3 + 10 * az) * g) * m.k, r = (agua ? 2.4 : 3 + 5 * az) * m.k * (agua ? 1 : .55 + g * .8); x.globalAlpha = (1 - p) ** 1.3 * .85; x.fillStyle = n % 3 ? c1 : c2; x.beginPath(); x.arc(X, Y, r, 0, TAU); x.fill(); }
      const b = suave(Math.min(1, u * 5)) * (1 - p); x.globalAlpha = b; for (let n = 0; n < 5; n++) { const a = -Math.PI * (.12 + .19 * n), d = (c.w * .5 + 14 + 16 * p) * m.k, l = (9 + 5 * (n % 2)) * m.k; x.drawImage(vida.ESTRELLA('#FFF3B0'), Math.cos(a) * d - l / 2, Math.sin(a) * d * .9 - 14 * m.k - l / 2, l, l); } x.globalAlpha = 1;
    }
  }

  // ───────── una zona
  /** El suelo, curvado. Al abrirse una zona se ven dos: la tierra dormida y, dentro de un círculo que crece, la nueva. */
  function suelo(q) {
    const f = S.fiesta?.i === q.s.i ? S.fiesta : null, despierta = f?.duerme ? f.guion.onda(f.t) : 0;
    unSuelo(f?.duerme ?? q.s.id, q); if (!(despierta > 0)) return; const r = despierta * m.arco * .74;
    x.save(); if (despierta < 1) { poner(m.R - 20 * m.k, q.a); x.beginPath(); x.arc(0, 0, r, 0, TAU); x.clip(); } unSuelo(q.s.id, q); x.restore();
    if (despierta >= 1) return;
    poner(m.R - 20 * m.k, q.a); x.globalCompositeOperation = 'lighter'; x.strokeStyle = f.guion.color; x.beginPath(); x.arc(0, 0, r, 0, TAU);
    for (const [g, o] of [[26, .16], [13, .30], [4, .95]]) { x.lineWidth = g * m.k * (1 - despierta * .7); x.globalAlpha = o * (1 - despierta); x.stroke(); }
    for (let i = 0; i < 26; i++) {
      const an = Math.PI + i / 25 * Math.PI, l = (10 + 12 * vida.azarDe(i, 5)) * m.k;
      x.drawImage(vida.ESTRELLA('#FFF3C4'), Math.cos(an) * r - l / 2, Math.sin(an) * r * .8 - l / 2, l, l);
    }
    x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  }
  function unSuelo(id, q, c = m.v >= 1 && q.s.w >= 1 ? hornear(id, m, D) : null) {
    if (c) { const co = Math.cos(q.a), si = Math.sin(q.a), dx = q.a ? 0 : Math.round((m.cx - c.ox) * D) + c.ox * D,
      dy = q.a ? 0 : Math.round((m.cy - c.oy) * D) + c.oy * D;
      x.setTransform(co, si, -si, co, dx || m.cx * D, dy || m.cy * D); x.drawImage(c, -c.ox * D, -c.oy * D); return; }
    const img = tira(id, m.s * D, 6)?.img ?? (performance.now() - desde > 150 ? guardar('repuesto|' + id, () => hondo(id, { img: respaldo('t/' + id), clave: 'r/' + id, desde: 0 })) : null);
    if (img) pegar(x, D, img, m, m.cx, m.cy, q.a, { grosor: 8 * D, w: q.s.w });   // mientras no esté listo, en rebanadas gruesas
  }
  /** Una decoración, donde la han puesto. k: qué número hace, para que al abrirse la tierra salgan de una en una. */
  function cosa(q, c, k, f) {
    const s = q.s, a = angulo(m, c.x, s.w), cerca = m.v >= 1, lejos = enOrden(s).lejos.has(c.n), ve = (cerca ? 1 : suave((m.arco - 14) / 16) * (lejos ? 1 : suave((m.v - .45) / .35))) * s.w; if (ve <= .06) return;
    const r = m.R + alturaDeFondo(c.f) * m.s, sale = f ? f.guion.cosa?.(f.t, k, s.cosas.length) ?? f.guion.sitio?.(f.t, Math.min(k, 8)) ?? 1 : 1; if (sale > 0 && sale < 1) { poner(r, q.a + a); onda(x, sale, 34 * m.d); }
    const w = anchoCosa(c); if (sale <= .3 || !asoma(s.i, a, w)) return; const clave = claveCosa(c), donde = `${s.i}|${c.n}`, h = salto(donde), alfa = ve * entre((sale - .3) * 3, 0, 1), sx = (h?.sx ?? 1) * (c.v ? -1 : 1);
    if (clave[0] === 'm') { if (apunta && !h && !S.decorando && !S.quieto) apunta.bichos.push([c, clave, w, r, a]); else bicho(q, c, clave, w, r, a, alfa, h); return; }
    pieza(clave, w, r, q.a + a, { sombra: 1, alfa, sx, sy: h?.sy ?? 1, sube: h?.y ?? 0, hace: hace(clave, donde) });
  }
  function bicho(q, c, clave, w, r, a, alfa = 1, h = salto(`${q.s.i}|${c.n}`)) {   // respira, se mece y de vez en cuando da unos brincos
    const viva = !S.quieto && !S.decorando, u = S.t + q.s.i * 2 + c.n, b = viva ? Math.sin(u * 2.3) : 0, brinca = viva ? Math.max(0, Math.sin(u * .7) - .93) * 72 * Math.abs(Math.sin(S.t * 9)) * m.d : 0;
    pieza(clave, w, r, q.a + a, {
      sombra: 1, alfa, sx: (h?.sx ?? 1) * (1 - .012 * b) * (c.v ? -1 : 1), sy: (h?.sy ?? 1) * (1 + .018 * b), sube: (h?.y ?? 0) + brinca, gira: viva ? .025 * Math.sin(u * 1.7) : 0, hace: hace(clave, `${q.s.i}|${c.n}`)
    });
  }
  /** Una de las cosas que hay de pie en una tierra: el edificio, Lumi, el buzón o algo puesto. */
  function unaDe(q, o, k, f, F) {
    const s = q.s; if (o.c) { cosa(q, o.c, k, f); return; }
    if (o.que === 'lumi') { if (S.est.lumi === s.i && m.v > .6 && !S.decorando) escondido(q); return; }
    if (o.que === 'bz') {
      if (!s.buzon || m.v <= .6 || !asoma(s.i, angulo(m, BUZON.x), anchoBuzon(s))) return; const t = salto(s.i + '|bz');
      pieza(clavePieza(s.buzon), anchoBuzon(s), m.R + alturaDeFondo(BUZON.f) * m.s, q.a + angulo(m, BUZON.x, s.w), { sombra: 1, alfa: suave((m.v - .6) / .3), ...t && { sx: t.sx, sy: t.sy, sube: t.y } }); return;
    }
    const c = claveEdificio(s, F?.etapa), h = salto(s.i + '|ed'), b = apunta || m.v < .5 || S.decorando ? 0 : respira(s), sale = F?.sale ?? 1;
    if (sale > .01 && asoma(s.i, 0, anchoEdificio(s))) pieza(c, mide(c)[0] / mide(claveEdificio(s))[0] * anchoEdificio(s), m.R + PISA * m.s, q.a, {
      sombra: m.v > .5 ? .8 : 0, sx: (h?.sx ?? 1) * (1 - b) * sale, sy: (h?.sy ?? 1) * (1 + b) * sale * (F?.alto ?? 1), ax: F?.baila ?? 0, sube: h ? h.y * .35 : 0, blanco: F?.blanco ?? 0, hace: hace(c, s.i + '|ed')
    });
  }
  /** Todo lo que hay encima del suelo de una zona. `sin`: lo que no va aquí, porque se está moviendo. */
  function cosas(q, sin = null) {
    const s = q.s, f = S.fiesta?.i === s.i ? S.fiesta : null; if (!s.abierta) { if (espera(s) && !f) silueta(q); return; } const F = f?.guion.edificio(f.t) ?? null;
    if (f) { poner(m.R + PISA * m.s, q.a); f.guion.detras(x, f.t, m.k); } let k = 0; for (const o of enOrden(s)) { if (o.c) k++; if (!sin?.has(o.que)) unaDe(q, o, k - 1, f, F); }
    if (s.mascota && m.v > .6 && !apunta && !S.decorando) mascota(q);
  }
  /** Lo que está dando un saltito, y lo que lo tapa por delante. */
  function sueltas(q, sin) {
    const cajas = [], L = [], caja = (o) => { if (o.c) { const { w, h } = medida(o.c), y = -alturaDeFondo(o.f) * .4; return [o.c.x - w / 2, y - h, o.c.x + w / 2, y + 2]; } if (o.que === 'ed') return [-96, -44 - 190, 96, -40]; if (o.que === 'lumi') return [LUMI.x - 23, -82, LUMI.x + 23, -36]; return [BUZON.x - 14, -80, BUZON.x + 14, -30]; };
    for (const o of enOrden(q.s)) { const b = caja(o); if (S.mano?.zona === q.s.i && S.mano.n === o.que) continue; if (sin.has(o.que)) cajas.push([b[0] - 8, b[1] - 22, b[2] + 8, b[3]]); else if (!cajas.some((z) => z[0] < b[2] && z[2] > b[0] && z[1] < b[3] && z[3] > b[1])) continue; L.push(o); }
    const f = S.toques.size && L.length > 26 ? L.filter((o) => sin.has(o.que)) : L; for (const o of f) unaDe(q, o, 0, null, null);
  }
  /** Lumi, que cada día de clase se esconde en una tierra: asoma en la hierba, junto a la casa, y si la tocas, sale a saludar. */
  function escondido(q) {
    const t0 = S.toques.get(q.s.i + '|lumi'), t = t0 === undefined ? 9 : (S.ahora() - t0) / 1000, sale = t < DURA ? suave(t * 4) * suave((DURA - t) * 3) : 0, i = sprite('g/lumi', 58 * m.k * D, 2); if (!i) return;
    const w = 46 * m.k, h = w * i.height / i.width, X = angulo(m, LUMI.x); poner(m.R + alturaDeFondo(LUMI.f) * m.s, q.a + X);
    x.globalAlpha = suave((m.v - .6) / .3); x.save(); x.beginPath(); x.rect(-w, -h * 1.6, 2 * w, h * (1.6 - .06)); x.clip(); x.translate(0, h * (.24 - .24 * sale) - Math.abs(Math.sin(t * 7)) * 9 * m.k * sale); x.rotate(.12 * (1 - sale) + (sale ? .12 * Math.sin(t * 9) : 0));
    x.drawImage(i, -w / 2, -h, w, h); x.restore(); if (sale > 0) reaccion(x, 'deseo', t, w, h, m.k); x.globalAlpha = 1;
  }
  /** Cuánto se estira un edificio al respirar. Los de los lados, nada: mover una lámina cuesta y ahí no se mira. */
  const respira = (s, a = 0) => (S.quieto ? 0 : Math.sin(S.t * 1.25 + s.i * 1.7) * .0055 * Math.max(0, 1 - Math.abs(a) / m.alfa * 1.6));
  function mascota(q) {                                                       // se da paseos por delante del edificio
    const u = mod(S.t / 26 + q.s.i * .37, 1), va = (a, b) => suave((u - a) / (b - a)), pos = S.quieto ? -.55 : -1 + 2 * (va(.05, .4) - va(.55, .9)),
      anda = !S.quieto && ((u > .05 && u < .4) || (u > .55 && u < .9));
    const c = clavePieza(q.s.mascota, 'm'), [w0, h0] = mide(c), h = 41 * m.k * Math.min(1, h0 / w0), t = salto(q.s.i + '|m'), px = pos * 140;
    q.s.pasea = px; if (!asoma(q.s.i, angulo(m, px), h)) return;
    pieza(c, h * w0 / h0, m.R + 3 * m.s, q.a + angulo(m, px), { sombra: 1, sube: (anda ? Math.abs(Math.sin(S.t * 6.5)) * 5 * m.k : 0) + (t?.y ?? 0) * 1.5,
      gira: anda ? .06 * Math.sin(S.t * 6.5) : 0, sx: (t?.sx ?? 1) * (u > .5 && !S.quieto ? -1 : 1),
      sy: (t?.sy ?? 1) * (1 + (S.quieto ? 0 : .015 * Math.sin(S.t * 2.4))), alfa: suave((m.v - .6) / .3), hace: hace(c, q.s.i + '|m') });
  }
  // la primera tierra dormida enseña lo que se abrirá después, como un dibujo de estrellas
  const GRANDE = 1.16, espera = (s) => S.est.siguiente && s.i === S.est.zonas.length;
  /** Qué dibujo hace de silueta y a cuántos px de lienzo. */
  const deSilueta = (s) => {
    const c = `ed/${S.est.siguiente}-1`, px = Math.round(entre(mide(c)[0] * m.b * s.w * D, 40, 440)); return [px > 176 ? c : c + '-m', px];
  };
  /** Azul y clara como un dibujo de estrellas, pero con sus rayas y sus sombras: plana parecía un recorte cortado por la mitad. */
  const deEstrellas = (c, i) => guardar(`silueta|${c}`, () => {
    const w = Math.min(420, i.naturalWidth || i.width), l = lienzo(w, w * (i.naturalHeight || i.height) / (i.naturalWidth || i.width)), z = l.getContext('2d'); z.drawImage(i, 0, 0, l.width, l.height); z.globalCompositeOperation = 'source-atop'; const g = z.createLinearGradient(0, 0, 0, l.height); g.addColorStop(0, 'rgba(226,240,255,.8)'); g.addColorStop(1, 'rgba(132,150,236,.8)'); z.fillStyle = g; z.fillRect(0, 0, l.width, l.height); return l;
  });
  function silueta(q, conGuinos = true) {
    const [w0, h0] = mide(`ed/${S.est.siguiente}-1`), w = w0 * m.b * q.s.w * GRANDE, h = w * h0 / w0, [c, px] = deSilueta(q.s); if (!asoma(q.s.i, 0, w)) return;
    const i = directo ? ficha(c, 1).img : sprite(c, px, 1); if (!i) return; if (apunta) { apunta.guinos = [w, h]; conGuinos = false; }
    poner(m.R + PISA * m.s, q.a); const l = Math.max(w, h) * 1.5; x.globalAlpha = .5; x.drawImage(resplandor('#9FC4FF'), -l / 2, -h * .5 - l / 2, l, l);
    x.globalAlpha = .8 + (S.quieto || !conGuinos ? .06 : .10 * Math.sin(S.t * 1.6)); x.drawImage(deEstrellas(c, i), -w / 2, -h, w, h); x.globalAlpha = 1; if (conGuinos) guinos(w, h);
  }
  function guinos(w, h) {
    for (let k = 0; k < 7; k++) {
      const u = S.quieto ? .7 : entre(Math.sin(S.t * 1.3 + k * 2.2) * 1.3, 0, 1), l = w * .11 * (.6 + .6 * u); x.globalAlpha = u;
      x.drawImage(vida.ESTRELLA('#E6F1FF'), (vida.azarDe(k, 7) - .5) * w * .8 - l / 2, -h * (.15 + .8 * vida.azarDe(k, 8)) - l / 2, l, l);
    }
    x.globalAlpha = 1;
  }

  // ───────── luz
  /** El color de la hora sobre lo ya pintado, sin tocar el cielo. */
  function tinte(deprisa = false) {
    const L = S.luz; if (L.fuerza <= .01) return; x.setTransform(1, 0, 0, 1, 0, 0); const c = x.canvas;
    if (!deprisa) {                                                            // multiplicar deja la noche profunda y los colores vivos; un velo los lavaba. Multiplicar pinta también lo vacío: después se recorta con lo que había
      const f = lerp(.7, 1, m.v), col = L.noche.map((n) => Math.round(255 - (255 - n) * f)), t = (tinte.c ??= lienzo(1, 1)); if (t.width !== c.width || t.height !== c.height) { t.width = c.width; t.height = c.height; } const z = t.getContext('2d');
      z.globalCompositeOperation = 'copy'; z.drawImage(c, 0, 0); x.globalCompositeOperation = 'destination-over'; for (let i = 0; i < (enVuelo ? 1 : 3); i++) x.drawImage(c, 0, 0);   // lo medio transparente se rellena con su mismo color: así no coge el del tinte
      x.globalCompositeOperation = 'multiply'; x.fillStyle = `rgb(${col})`; x.fillRect(0, 0, c.width, c.height);
      x.globalCompositeOperation = 'destination-in'; x.drawImage(t, 0, 0); x.globalCompositeOperation = 'source-over'; if (c.width * c.height > 4e6) t.width = t.height = 1; return;
    }
    x.globalCompositeOperation = 'source-atop';
    x.fillStyle = `rgba(${L.tinte},${(L.fuerza * lerp(.62, 1, m.v)).toFixed(3)})`; x.fillRect(0, 0, x.canvas.width, x.canvas.height);
    x.globalCompositeOperation = 'source-over';
  }
  /** Ventanas y faroles encendidos: el trozo de dibujo con luz, sin el tinte de la noche, y su resplandor. */
  function encender() {
    const G = 80;
    for (const { clave, foto, w, h, e, T, al } of luces) {
      const W0 = w / e, H0 = h / e, q = Math.min(1, e * D * S.m1.b / m.b), c = guardar(`luz|${foto}|${q.toFixed(3)}`, () => {
        const i = lista(foto) ?? lista(clave + '-m'); if (!i) return null;
        const o = lienzo((W0 + 2 * G) * q, (H0 + 2 * G) * q), z = o.getContext('2d'),
          col = /cristal/.test(clave) ? '#D79CFF' : /mar-/.test(clave) ? '#8CEBFF' : '#FFA63C';
        z.scale(q, q); z.translate(G, G); for (const [a, b, r] of LUZ[clave]) z.drawImage(resplandor('#FFFFFF'), a - r * 2.3, b - r * 2.3, r * 4.6, r * 4.6);
        z.globalCompositeOperation = 'source-in'; z.drawImage(i, 0, 0, W0, H0); z.globalCompositeOperation = 'source-over'; z.globalAlpha = .42;
        for (const [a, b, r] of LUZ[clave]) { const l = Math.min(G, r * 3 + 14); z.drawImage(resplandor(col), a - l, b - l, 2 * l, 2 * l); } return o;
      }); if (!c) continue;
      const lado = [-w / 2 - G * e, -h - G * e, w + 2 * G * e, h + 2 * G * e]; x.setTransform(T); x.globalAlpha = al * S.luz.luces; x.drawImage(c, ...lado);
      x.globalCompositeOperation = 'lighter'; x.globalAlpha *= .38; x.drawImage(c, ...lado); x.globalCompositeOperation = 'source-over';
    }
    x.globalCompositeOperation = 'lighter';                                    // y el charco de luz que dejan en el suelo
    for (const { clave, w, h, T, al } of luces) {
      const l = w * (clave[0] === 'd' ? 1.9 : 1.25), a = l * .34, col = /cristal/.test(clave) ? '#8C5AD8' : /mar-/.test(clave) ? '#3E9BC8' : '#C87A2A'; x.setTransform(T); x.globalAlpha = al * S.luz.luces * (clave[0] === 'd' ? .55 : .42);
      x.drawImage(resplandor(col), -l / 2, -a * .42, l, a);
    }
    x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; luces.length = 0;
  }
  /** Las bolas de luz de la valla, en el jardín de las casitas. */
  function farolillos(q) {
    if (q.s.id !== 'barrio' || S.luz.luces < .03) return; x.globalCompositeOperation = 'lighter';
    for (const u of [372, 632]) for (const [c, l, o] of [['#FFE7A6', 26, 1], ['#FFB74D', 92, .6]]) { poner(m.R + alturaDe(217) * m.s, q.a + (u / ANCHO - .5) * m.alfa); x.globalAlpha = o * S.luz.luces * suave((m.v - .4) / .4); x.drawImage(resplandor(c), -l * m.s / 2, -l * m.s / 2, l * m.s, l * m.s); }
    x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  }

  // ───────── el planeta por dentro
  /** La roca del centro va encima de los suelos: su borde, difuminado, tapa el filo de abajo de las tiras (468 de 505). */
  const radioNucleo = (med) => med.R + alturaDe(468) * med.s;
  function nucleo(ang = -S.giro * m.alfa) {
    const r = radioNucleo(m); if (m.cy - r > x.canvas.height / D) return; if (S.esLuna) { centroDeLuna(r, ang); return; } const i = ficha('nucleo', m.v < .5 ? 5 : 2).img;
    if (i) {
      const c = Math.cos(ang), s = Math.sin(ang); x.setTransform(c * D, s * D, -s * D, c * D, m.cx * D, m.cy * D); x.drawImage(i, -r, -r, 2 * r, 2 * r);
      const g = m.v > .85 && !S.asoman && S.finura >= .8 && r * D > 420 ? ficha('nucleo-g', 1).img : null;   // de cerca, el borde con más detalle (llega el último)
      if (g && !esRepuesto('nucleo-g')) x.drawImage(g, -r, -r, 2 * r, 2 * r);
    } else { llano(); x.fillStyle = '#3B2A4E'; x.beginPath(); x.arc(m.cx, m.cy, r + 2, 0, TAU); x.fill(); }
  }
  /** Por dentro, la luna de las casitas es la misma bola de color crema con cráteres que se ve en el cielo. Hecha por código: vale para cualquier tamaño. */
  function centroDeLuna(r, ang) {
    const c = Math.cos(ang), s = Math.sin(ang); x.setTransform(c * D, s * D, -s * D, c * D, m.cx * D, m.cy * D); const R = r + 6 * m.s, g = x.createRadialGradient(0, 0, 0, 0, 0, R);
    for (const [p, o] of [[0, '#FFF6DC'], [.55, '#F6E7C2'], [.86, '#E2CDA6'], [.97, '#BFA98E'], [1, '#8E7C78']]) g.addColorStop(p, o); x.fillStyle = g; x.beginPath(); x.arc(0, 0, R, 0, TAU); x.fill();
    const lejos = m.v < .6, n = lejos ? 26 : 150, A = m.alfa * .75;             // de cerca solo se ve el borde: allí, cráteres pequeños
    for (let i = 0; i < n; i++) {
      const u = vida.azarDe(i, 71), z = vida.azarDe(i, 72), an = lejos ? i * 2.4 : i / n * TAU, d = lejos ? Math.sqrt((i + .6) / n) * .86 : 1 - (12 + 150 * z) * m.k / R, t = (lejos ? R * (.035 + .085 * u * u) : (7 + 24 * u * u) * m.k);
      if (!lejos && m.v >= 1 && Math.abs(mod(an + ang + Math.PI, TAU) - Math.PI) > A * 2 + S.W / R) continue;
      const px = Math.sin(an) * d * R, py = -Math.cos(an) * d * R, ap = lejos ? 1 - .35 * d : .42; x.save(); x.translate(px, py); x.rotate(an); x.scale(1, ap);
      x.lineWidth = Math.max(1, t * .13); x.fillStyle = '#D6BE93'; x.strokeStyle = 'rgba(122,96,84,.72)'; x.beginPath(); x.arc(0, 0, t, 0, TAU); x.fill(); x.stroke();
      x.fillStyle = '#C2A67E'; x.beginPath(); x.arc(-t * .12, -t * .14, t * .74, 0, TAU); x.fill(); x.strokeStyle = 'rgba(255,250,230,.8)'; x.beginPath(); x.arc(0, 0, t * 1.02, .3, 1.9); x.stroke(); x.restore();
    }
  }
  function sombreado() {
    const a = suave((1 - m.v) * 1.4 - .03) * .92, r = m.R * 1.045; if (a <= .01) return; llano(); x.globalAlpha = a;
    x.drawImage(volumen(), m.cx - r, m.cy - r, 2 * r, 2 * r); x.globalAlpha = 1;
  }
  /** El corazón, en el centro del planeta entero. */
  function elCorazon() {
    if (S.esLuna) return;
    const al = suave((.75 - m.v) / .35), late = S.quieto ? 0 : latido(S.t, S.nivel); if (al <= .01) return;
    const rN = radioNucleo(m), l = rN * (.86 + .16 * S.nivel) * (1 + late * 1.6), tam = Math.min(rN * .66, 112 * m.q);
    llano(); const f = al * (.5 + .45 * S.nivel) * (1 + late * 2);   // sin sumar luces: así se ve igual en su capa que en el lienzo del vuelo
    for (const [c, r, o] of [['#FF9438', 1, 1], ['#FFD98A', .62, .8]]) {
      x.globalAlpha = Math.min(1, f * o); x.drawImage(resplandor(c), m.cx - l * r, m.cy - l * r, 2 * l * r, 2 * l * r);
    }
    x.globalAlpha = al; corazon(x, m.cx, m.cy, tam, S.nivel, S.t, D, { quieto: S.quieto, brillo: S.energia ? .35 * suave(S.energia.t) : 0 }); x.globalAlpha = 1;
  }
  /** De cerca el corazón no se ve, pero su luz sube por la tierra. */
  function brilloDeAbajo() {
    const late = S.quieto ? 0 : latido(S.t, S.nivel), F = S.fiesta ? S.fiesta.guion.late(S.fiesta.t) : 0, l = (170 + 120 * F) * m.k;
    return {
      x: m.cx - l * 1.7, y: S.H - S.margen.aba - l * .62, w: l * 3.4, h: l * 1.5,
      alfa: suave((m.v - .4) / .5) * entre(.22 + .40 * S.nivel * (1 + late * 5) + F * .7, 0, 1)
    };
  }
  function resplandorDeAbajo() {
    if (m.v <= .4 || S.esLuna) return; const b = brilloDeAbajo(); llano(); x.globalAlpha = b.alfa; x.drawImage(resplandor('#FF9A45'), b.x, b.y, b.w, b.h);
    x.globalAlpha = 1;
  }
  const sombraDeAbajo = () => ({ y: m.suelo + 34 * m.k, alfa: .62 * suave((m.v - .3) / .5) });
  function oscurecer() {
    const { y, alfa } = sombraDeAbajo(); if (alfa < .01) return; llano(); const fin = Math.max(y + 60, S.H), g = x.createLinearGradient(0, y, 0, fin);
    g.addColorStop(0, 'rgba(18,10,48,0)'); g.addColorStop(1, `rgba(18,10,48,${alfa.toFixed(3)})`); x.fillStyle = g; x.fillRect(0, y, S.W, S.H - y);
  }

  // ───────── el cielo. Se pinta al final y por detrás (destination-over), así no le llega el tinte de la noche: lo que se pinta antes queda delante
  let aros = null;
  /** Las dos mitades del anillo, hechas una vez para el tamaño que tiene en la vista entera (R). */
  function elAro(R) {
    const A = Math.min((S.W - S.margen.izq - S.margen.der) / 2 - 3, R * 1.72), d = Math.min(2, S.D);
    if (!aros || Math.abs(aros.A - A) > .5 || aros.d !== d) { aros = bandas(A, d); aros.d = d; pintaYa(aros.atras); pintaYa(aros.delante); } return aros;
  }
  function elAnillo(delante) {
    if (!S.est.cielo.includes('anillo') || m.v >= .6) return;
    const { R } = medidas(0, S.M, S.W, S.H, S.margen), hecho = elAro(R), p = llegando('anillo'), e = m.R / R * (p < 1 ? .35 + .65 * elastico(p) : 1); llano(); x.translate(m.cx, m.cy);
    x.scale(e, e); anillo(x, hecho, S.quieto ? 0 : S.t, delante, suave((.6 - m.v) / .4) * suave(p * 2.5)); llano();
  }
  function elHalo() {
    const lejos = 1 - m.v; if (lejos < .02) return; const l = m.R / HALO, late = S.quieto ? 0 : latido(S.t, S.nivel); llano();
    x.globalAlpha = suave(lejos * 1.6) * Math.min(1, .85 + late); x.drawImage(halo(S.luz.halo), m.cx - l, m.cy - l, 2 * l, 2 * l); x.globalAlpha = 1;
  }
  /** La luna de las casitas: un solo dibujo que gira entero. */
  function luna(px, py, l, alfa) {
    const fl = ficha('s/luna', 2), fc = ficha('casas-m', 1), i = fl.img, h = fc.img, casas = S.est.casas.slice(0, 11), n = casas.length,
      z = l * (n > 8 ? .30 : .36), q = Math.round(l * 2 * D);
    if (!i || alfa <= .01) return;
    const c = guardar(`lunita|${q}|${casas}|${fl.desde}|${fc.desde}`, () => {
      const a = lienzo(q, q), o = a.getContext('2d'); o.imageSmoothingQuality = 'high'; o.scale(q / (2 * l), q / (2 * l)); o.translate(l, l);
      o.drawImage(i, -l * .625, -l * .625, l * 1.25, l * 1.25);
      if (h) casas.forEach((d, k) => {
        const w = h.width / CASAS.length; o.save(); o.rotate(k * TAU / n);
        o.drawImage(h, Math.max(0, CASAS.indexOf(sinColor(clavePieza(d, 'casa')).slice(5))) * w, 0, w, h.height, -z / 2, -l * .485 - z * .94, z, z);
        o.restore();
      });
      return a;
    }); llano(); x.translate(px, py); x.rotate((S.quieto ? 0 : S.t) * .045); x.globalAlpha = alfa; x.drawImage(c, -l, -l, 2 * l, 2 * l); x.globalAlpha = 1; llano();
  }
  /** El hueco número f (0-1) de los que rodean al planeta entero. */
  function orbita(f, med = m) {
    const g = S.margen, w = S.W - g.izq - g.der, h = S.H - g.arr - g.aba - g.pie, a = f * TAU, o = 37 * Math.min(1.5, med.q),
      p = (n) => Math.sign(n) * Math.abs(n) ** .32;
    return [g.izq + w / 2 + (w / 2 - o) * p(Math.cos(a)), g.arr + h / 2 + (h / 2 - o) * p(Math.sin(a))];
  }
  /** Y la luna, que es más grande, sin salirse por ningún lado: [x, y, medio lado]. */
  function lunaLejos(f, med = m) {
    const [a, b] = orbita(f, med), l = lerp(60, 52, (S.M - 4) / 11) * Math.min(1.7, med.q), g = S.margen, o = l * .96;
    return [entre(a, g.izq + o, S.W - g.der - o), entre(b, g.arr + o, S.H - g.aba - g.pie - o), l];
  }
  /** Las cosas del cielo rodean el botón de la esquina, para que se vean enteras. */
  function rodea([a, b], r) {
    if (!S.conMandos) return [a, b]; const cx = S.margen.izq + 32, cy = S.margen.arr + 32, d = Math.hypot(a - cx, b - cy) || 1, R = Math.max(d, 30 + r);
    return [cx + (a - cx) / d * R, cy + (b - cy) / d * R];
  }
  /** Dónde está la luna de las casitas: { x, y, r }. */
  function dondeLuna(med = m) {
    if (!S.est.casas.length) return null; if (med.v < .5) { const [a, b, l] = lunaLejos(-.125, med); return { x: a, y: b, r: l * .77 }; }
    return { x: S.W - S.margen.der - 66 * med.k, y: S.margen.arr + 62 * med.k, r: 46 * med.k };
  }
  /** Algo que acaba de llegar al cielo sale de detrás del planeta, da una voltereta y se queda en su sitio. 0-1; 1 = ya está. */
  const llegando = (c) => (S.llega?.c === c ? entre((S.ahora() - S.llega.t0) / 1700, 0, 1) : 1);
  function estela(px, py, p) {
    for (let k = 0; k < 16; k++) {
      const u = p * 1.5 - k * .035, g = suave(u * 1.4), a = entre(u * 4, 0, 1) * (1 - p), l = (9 + 13 * vida.azarDe(k, 31)) * m.q; if (a <= .02) continue;
      x.globalAlpha = a; x.drawImage(vida.ESTRELLA('#FFE39A'), lerp(m.cx, px, g) + (vida.azarDe(k, 32) - .5) * 34 * m.q - l / 2, lerp(m.cy, py, g) - Math.sin(g * Math.PI) * 26 * m.q + (vida.azarDe(k, 33) - .5) * 34 * m.q - l / 2, l, l);
    }
    if (p > .5) { const l = 120 * m.q * suave((p - .5) * 3) * (1.3 - p * .3); x.globalAlpha = (1 - p) * 1.1; x.drawImage(resplandor('#FFE79A'), px - l / 2, py - l / 2, l, l); } x.globalAlpha = 1;
  }
  function cielo() {
    S.enCielo = []; S.apuntaCielo = true;
    const lejos = 1 - suave(m.v * 2.2), cerca = suave((m.v - .55) / .4), sueltas = S.est.cielo.filter((c) => c !== 'anillo'), q = S.quieto ? 0 : S.t;
    if (lejos > .01) {
      if (!S.quieto) vida.fugaz(x, S.t, S.W, S.H, m.q, lejos); const n = sueltas.length + 1;
      for (let j = 0; j < n; j++) {
        const b = Math.sin(q * .5 + j * 2) * 4 * m.q;
        if (!j) { if (S.est.casas.length) { const [lx, ly, l] = lunaLejos(-.125); luna(lx, ly + b * .5, l, lejos); } continue; }
        const L = lugares(), hay = L.length; if (!hay) break; const turno = hay < sueltas.length ? Math.floor(q / 24) : 0, k = mod(j - 1 - turno, sueltas.length); if (k >= hay && S.llega?.c !== sueltas[j - 1]) continue;   // si no caben todas, se turnan
        const sale = hay < sueltas.length && !S.llega && !S.quieto ? suave(mod(q, 24) * 1.2) * suave((24 - mod(q, 24)) * 1.2) : 1, c = 's/' + sueltas[j - 1], [w0, h0] = mide(c), w = L.w * Math.min(1, w0 / h0), s = sprite(c, w * D, 1);
        if (!s) continue; const [px, py] = L[k % hay], p = llegando(sueltas[j - 1]), g = suave(p * 1.4), e = p < 1 ? .3 + .7 * elastico(entre((p - .3) / .7, 0, 1)) : 1;
        llano(); if (p < 1) estela(px, py, p); x.translate(lerp(m.cx, px, g), lerp(m.cy, py + b, g) - Math.sin(g * Math.PI) * 26 * m.q);
        x.rotate(.06 * Math.sin(q * .35 + j) + (1 - g) * 2.4); if (p < 1) x.scale(e, e); x.globalAlpha = lejos * sale;
        flota(c, s, w, w * h0 / w0, px, py, lejos * sale);
      }
    }
    if (cerca <= .01) return; const k = m.k, corre = S.giro * m.arco; llano(); if (sueltas.length) cruza(sueltas, q, cerca); llano();
    if (!S.esLuna) vida.nubes(x, q, { W: S.W, suelo: m.suelo, k, corre, alfa: cerca, luz: lerp(.95, .4, S.luz.fuerza / .52) }); llano();
    if (S.est.casas.length) { const l = dondeLuna({ ...m, v: 1 }); luna(l.x - 5 * Math.sin(corre / m.arco) * k, l.y, 62 * k, cerca); } llano();
    if (!S.quieto) vida.fugaz(x, S.t, S.W, m.suelo, k, cerca * S.luz.estrellas);
  }
  /** Un dibujo suelto del cielo, con la luz de la hora. */
  const deNoche = (c, s) => { const n = Math.round(entre(S.luz.fuerza / .52, 0, 1) * 4); return !n ? s : guardar(`noche|${c}|${s.width}|${n}`, () => { const l = lienzo(s.width, s.height), z = l.getContext('2d'); z.drawImage(s, 0, 0); z.globalCompositeOperation = 'source-atop'; z.fillStyle = `rgba(${S.luz.tinte},${.13 * n})`; z.fillRect(0, 0, l.width, l.height); return l; }); };
  /** Una cosa del cielo, que también hace lo suyo si la tocan. El origen ya está puesto en su centro. */
  function flota(c, s, w, h, px, py, alfa) {
    const u = hace(c, 'cielo|' + c), t = salto('cielo|' + c), mu = u && meneo(u.que, u.t); if (S.apuntaCielo) S.enCielo.push({ c: c.slice(2), x: px, y: py, r: Math.max(w, h) * .5 });
    if (t) x.translate(0, -t.y); if (mu?.sx) x.scale(mu.sx, 1); x.globalAlpha = alfa; x.drawImage(deNoche(c, s), -w / 2, -h / 2, w, h); x.globalAlpha = 1; if (mu?.sx) x.scale(1 / (mu.sx || 1e-3), 1); if (u) { x.translate(0, h / 2); reaccion(x, u.que, u.t, w, h, Math.max(m.q ?? 1, .9)); }
  }
  /** Los sitios del cielo para el planeta entero: ni encima de una tierra, ni de la luna, ni de un letrero, ni unos sobre otros. En una caja pequeña, menos y más pequeñas. */
  let sitiosCielo = null;
  function lugares() {
    const g = S.margen, W = S.W - g.der, H = S.H - g.aba - g.pie, tapado = S.tapado?.() ?? [], clave = `${W}|${H}|${g.izq}|${g.arr}|${S.M.toFixed(1)}|${tapado}`; if (sitiosCielo?.clave === clave) return sitiosCielo;
    const med = medidas(0, S.M, S.W, S.H, g), Rp = med.R + 620 * med.b, [lx, ly, ll] = lunaLejos(-.125, med), chica = Math.min(W - g.izq, H - g.arr) < 340; let mejor = [];
    for (const w of chica ? [58, 46] : [104, 86, 70, 56]) {
      const r = w * .52, L = []; L.w = w; const puntos = [];
      for (let py = g.arr + r + 6; py <= H - r - 6; py += 14) for (let px = g.izq + r + 6; px <= W - r - 6; px += 14) {
        const d = Math.hypot(px - med.cx, py - med.cy) - Rp - r * .86; if (d < 0 || S.est.casas.length && Math.hypot(px - lx, py - ly) < ll * .95 + r) continue;
        if (S.conMandos && Math.hypot(px - g.izq - 32, py - g.arr - 32) < 34 + r) continue; if (tapado.some(([x0, y0, w0, h0]) => px > x0 - r - 4 && px < x0 + w0 + r + 4 && py > y0 - r - 4 && py < y0 + h0 + r + 4)) continue;
        puntos.push([px, py]);
      }
      const tope = chica ? 3 : 8; while (L.length < tope && puntos.length) {   // cada una, lo más lejos posible de las demás; la primera, abajo a la izquierda, enfrente de la luna
        let b = null, n = -1; for (const p of puntos) { const l = L.length ? Math.min(...L.map((z) => Math.hypot(p[0] - z[0], p[1] - z[1]))) : p[1] - p[0]; if (l > n) { n = l; b = p; } }
        if (L.length && n < r * 2.3) break; L.push(b);
      }
      if (L.length > mejor.length + 1) mejor = L; if (mejor.length >= (chica ? 3 : 5)) break;
    }
    mejor.clave = clave; return sitiosCielo = mejor;
  }
  function cruza(sueltas, q, alfa) {                                          // de cerca, las cosas del cielo pasan de una en una
    const T = 21, n = Math.floor(q / T), c = 's/' + sueltas[mod(n, sueltas.length)], p = S.quieto ? .3 : (q - n * T) / (T - 3), [w0, h0] = mide(c), k = m.k,
      w = 92 * k * Math.min(1, w0 / h0), h = w * h0 / w0, s = p < 1 && sprite(c, w * D, 1);
    if (!s) return;
    const d = n % 2 ? -1 : 1, X = d > 0 ? lerp(-w, S.W + w, p) : lerp(S.W + w, -w, p),
      Y = S.margen.arr + (m.suelo - S.margen.arr) * (S.est.casas.length ? .42 : .22) * (1 + .1 * Math.sin(n * 3)) + Math.sin(q * .9) * 7 * k,
      vuelta = /ballena/.test(c) ? d < 0 : /cometa/.test(c) && d > 0;
    x.translate(...rodea([X, Y], Math.max(w, h) * .44)); x.rotate(.05 * Math.sin(q * .7)); if (vuelta) x.scale(-1, 1); flota(c, s, w, h, ...rodea([X, Y], Math.max(w, h) * .44), alfa);
  }
  /** Anillo de atrás, halo y cielo, en ese orden: por detrás de lo que ya haya en el lienzo. */
  function detras() {
    x.globalCompositeOperation = 'destination-over'; if (S.hay || m.v > 0) { elAnillo(false); elHalo(); } cielo();
    x.globalCompositeOperation = 'source-over';
  }

  // ───────── lo de delante
  /** Lo que se ha puesto hoy brilla, también de lejos: S.est.hoy = ['tierra|sitio', …]. */
  function nuevas(vis) {
    for (const k of S.est.hoy) {
      const [i, j] = k.split('|').map(Number), q = vis.find((z) => z.s.i === i && enCirculo(z)), c = q?.s.cosas.find((z) => z.n === j); if (!c) continue; const a = angulo(m, c.x); poner(m.R + alturaDeFondo(c.f) * m.s + 26 * m.d, q.a + a);
      for (let n = 0; n < 3; n++) { const u = S.quieto ? .8 : entre(Math.sin(S.t * 2.1 + n * 2.1 + i + j) * 1.3, 0, 1), l = 34 * m.d * (.5 + .5 * u); x.globalAlpha = u; x.drawImage(vida.ESTRELLA('#FFE58A'), (n - 1) * 17 * m.d - l / 2, (n % 2 ? -20 : 4) * m.d - l / 2, l, l); }
    }
    x.globalAlpha = 1;
  }
  function aireDe(vis) {
    if (m.v <= .7) return;
    for (const q of vis) {
      const f = S.fiesta?.i === q.s.i && S.fiesta.duerme ? S.fiesta : null, c = 1 - Math.abs(q.a) / m.alfa,
        a = suave((c - .28) / .5) * suave((m.v - .7) / .3) * (f ? f.guion.onda(f.t) : 1);
      if (a <= .02) continue; llano();
      const que = q.s.abierta ? q.s.vida ?? zona(q.s.id).vida : 'polvo', t = S.quieto ? 40 + q.s.i : S.t,
        e = { W: S.W, suelo: m.suelo, k: m.k, corre: S.giro * m.arco, alfa: a, noche: S.luz.luces, cuanto: S.ligero ? .35 : S.finura < .9 ? .6 : 1, D };
      vida.ambiente(x, que, t, e); if (S.est.aire && S.est.aire !== que) vida.ambiente(x, S.est.aire, t + 9, { ...e, cuanto: e.cuanto * .6 });   // el de la temporada, además
    }
  }
  function llegaEnergia() {
    if (!S.energia) return; const lejos = m.v < .5, y = lejos ? m.cy : S.H - S.margen.aba; llano(); x.translate(m.cx, y);
    chispas(x, S.energia.t * 2.2, m.k, { x: 0, y: -y });
  }
  function nubesDeVuelo() {
    const p = entre((m.v - .12) / .76, 0, 1), a = Math.sin(p * Math.PI) ** 1.4 * .62; if (a < .02) return; llano(); x.globalAlpha = a;
    for (let i = 0; i < 6; i++) {
      const f = lista('nube-' + (i % 3 + 1)), an = i * TAU / 6 + .5, r = (.25 + p * .95) * Math.max(S.W, S.H) * .62, l = (110 + 330 * p) * m.k;
      if (f) x.drawImage(f, S.W / 2 + Math.cos(an) * r - l / 2, S.H / 2 + Math.sin(an) * r - l * .2, l, l * f.height / f.width);
    }
    x.globalAlpha = 1;
  }

  // ───────── qué se pinta en cada lienzo
  /** Cada zona, una sola vez: en el vuelo los sectores se ensanchan y dan más de una vuelta. */
  const enCirculo = (q) => { const l = S.M * m.alfa / 2; return q.a >= -l - 1e-6 && q.a < l - 1e-6; }, porOrden = (a, b) => a.s.i - b.s.i;
  return {
    en, limpia, tarda, orbita, dondeLuna, sombraDeAbajo, brilloDeAbajo, respira, radioNucleo, faltan,
    /** Todo en un solo lienzo: el vuelo entre las dos vistas, abrir y mejorar, y el planeta cuando crece. */
    todo(vis) {
      directo = enVuelo = true; limpia(); for (const q of vis) suelo(q); nucleo();
      for (const q of m.v <= 0 ? [...vis].sort(porOrden) : vis) if (enCirculo(q)) cosas(q); directo = enVuelo = false;
      tinte(); encender(); sombreado(); elCorazon(); detras(); oscurecer(); if (!S.fiesta && !S.crece) { llano(); pasaDelante(x, S, m, vis); llano(); } elAnillo(true); resplandorDeAbajo(); aireDe(vis);
      if (S.fiesta) { const q = vis.find((z) => z.s.i === S.fiesta.i); if (q) { poner(m.R + PISA * m.s, q.a); S.fiesta.guion.encima(x, S.fiesta.t, m.k); } }
      llegaEnergia(); if (S.vuelo && !S.quieto) nubesDeVuelo();
    },
    /** El suelo de una zona (de cerca) en su propio lienzo. `hecho`: ya curvado, o null para salir del paso. */
    sueloSolo(s, hecho) { limpia(); unSuelo(s.id, { s, a: 0 }, hecho); tinte(); farolillos({ s, a: 0 }); if (apagada(s.i)) penumbra(1, lado(s.i)); },
    luces: luzDelSuelo, lado, apagada, permiso, dondeCandado, anchoCosa, dibujo, enOrden,
    /** Lo de encima de ese suelo, en el suyo: solo lo que está quieto. Devuelve lo que se mueve, para que lo pinte frente(). */
    cosasSolas(s, sin = null) { const a = apunta = { efectos: [], bichos: [], guinos: null, sin }, no = apagada(s.i); limpia(); cosas({ s, a: 0 }, sin); tinte(); encender(); if (no) { penumbra(); a.efectos.length = a.bichos.length = 0; a.guinos = null; } a.no = no; apunta = null; return a; },
    /** ¿Han llegado los suelos y los edificios del planeta entero? (y los pide) */
    listoDeLejos(med, d, prisa = 6) {
      let si = true;
      for (const s of S.secs) {
        if (!tira(s.id, med.s * d, prisa)) si = false; if (s.abierta && !ficha(s.casa ? claveEdificio(s) : claveEdificio(s) + '-m', prisa - 1).img) si = false;
      }
      return si;
    },
    /** Con todo tranquilo, deja hecho lo más caro que estrena la vista entera. */
    calienta(med) { if (S.est.cielo.includes('anillo')) elAro(med.R); },
    /** Prepara el aro de suelos del planeta entero, sin pintar nada. */
    preparaLejos() { aro(S.secs.map((s) => s.id), m, D); },
    /** El planeta entero, sin lo que no gira con él. */
    planeta() {
      directo = true; limpia(); const c = aro(S.secs.map((s) => s.id), m, D), todos = S.secs.map((s) => ({ s, a: mod(m.alfa * s.pos + Math.PI, TAU) - Math.PI }));
      for (const q of todos) if (!c.hechas.has(q.s.i)) unSuelo(q.s.id, q, null); x.setTransform(1, 0, 0, 1, m.cx * D, m.cy * D);
      x.drawImage(c, -c.r * D, -c.r * D); nucleo(0); if (!S.esLuna) { const r = radioNucleo(m) * 1.03; llano(); x.drawImage(sombraDeRoca(), m.cx - r, m.cy - r, 2 * r, 2 * r); }   // el aro se prepara por partes; mientras, el suelo que falte va en rebanadas gruesas
      for (const q of todos) if (q.s.abierta) cosas(q); else if (espera(q.s)) silueta(q, false); directo = false; tinte(); encender();
    },
    /** El planeta entero con su corazón, sin cielo ni anillo: para verlo desde la luna o en pequeño. */
    foto() { this.planeta(); sombreado(); elCorazon(); },
    /** De cerca, la roca del centro del planeta, que asoma por debajo de los suelos. */
    roca() { limpia(); nucleo(); tinte(); },
    /** Cambia cuando llega un dibujo mejor de esa roca. */
    rocaLista: () => `${ficha('nucleo', 2).desde}|${S.asoman ? '' : lista('nucleo-g') ? 'fina' : 'pide'}`,
    /** El cielo; de lejos, además, el halo y la mitad de atrás del anillo. */
    fondo() { limpia(); detras(); llano(); visitaLejana(x, S, m); if (m.v >= 1) { x.globalCompositeOperation = 'destination-over'; llano(); pasaDetras(x, S, m, null); x.globalCompositeOperation = 'source-over'; } },
    /** Delante de todo, y lo único que se repinta siempre: bichos, humo, copos, el corazón. `de(s)`: lo que apuntó cosasSolas de esa zona. */
    frente(vis, de) {
      if (m.v >= 1) {
        limpia(); let hay = false;
        for (const q of vis) {
          const a = de(q.s); if (!a) continue;
          const { ox, oy } = a.en, c = Math.cos(q.a), s = Math.sin(q.a), X = m.cx - (c * ox - s * oy), Y = m.cy - (s * ox + c * oy);
          for (const b of a.bichos) bicho(q, ...b); if (q.s.mascota && q.s.abierta && !S.decorando && !a.no) mascota(q); if (a.sin?.size && !a.no) { sueltas(q, a.sin); hay = true; }
          if (!S.quieto) for (const f of a.efectos) {
            x.setTransform(c, s, -s, c, X * D, Y * D); x.transform(f.T.a, f.T.b, f.T.c, f.T.d, f.T.e, f.T.f);
            vida.efectos(x, FX[f.clave], S.t, S.luz.luces, f.o);
          }
        } tinte(true); if (hay) encender(); luces.length = 0; for (const q of vis) { const g = de(q.s)?.guinos; if (g) { poner(m.R + PISA * m.s, q.a); guinos(...g); } } aireDe(vis); polvo(vis); llano(); pasaDelante(x, S, m, vis); candados(vis);
      } else if (S.hay) {
        limpia(); llano(); pasaDelante(x, S, m, vis); llano(); elCorazon(); elAnillo(true); const q = S.est.siguiente && vis.find((z) => espera(z.s) && enCirculo(z));
        if (q) { const [w0, h0] = mide(`ed/${S.est.siguiente}-1`), w = w0 * m.b * GRANDE; poner(m.R + PISA * m.s, q.a); guinos(w, w * h0 / w0); }
        elRayo(vis); nuevas(vis);
        if (S.est.aire) {
          llano();
          vida.ambiente(x, S.est.aire, S.quieto ? 40 : S.t, { W: S.W, suelo: S.H, k: m.k * .85, corre: 0, alfa: .85, noche: S.luz.luces, cuanto: .5, D });
        }
      } llegaEnergia();
    },
  };
}
