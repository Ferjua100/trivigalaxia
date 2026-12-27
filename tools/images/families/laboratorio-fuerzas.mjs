// Planeta Probeta, electricidad, imanes y fuerzas: circuitos, imanes, engranajes, poleas, palancas, rampas, torres, caídas y muelles.
// Lo que pasa en cada montaje lo calcula _fisica.mjs; aquí solo se dibuja. Sin `:resuelto` (o `:luz`) el dibujo no enseña la respuesta.
import { COSAS, LETRAS, PIEZAS_CIRCUITO, RODANTES, SUELOS, y } from './_fisica.mjs';
import { C, L, MADERA, METAL, P, cable, chapa, circ, duda, familia, giro, letra, linea, mano, mesa, mover, p, polar, poli, pon, recta, rect } from './_laboratorio.mjs';
import { usa } from './_fino.mjs';
import { n } from './_trazo.mjs';

// ---------- Circuitos ----------
const RAYOS = (r0, r1) => L([0, 45, 90, 135, 225, 270, 315].map((a) => { const [x0, y0] = polar(0, -66, r0, a), [x1, y1] = polar(0, -66, r1, a); return `M${n(x0)} ${n(y0)}L${n(x1)} ${n(y1)}`; }).join(''), C.naranja, 6);
/** Bombilla con su portalámparas, apoyada en el cable (0, 0). `luz`: null (sin decir), 0 (apagada) o el brillo. */
function bombilla(q, luz) {
  const on = luz > 0, floja = on && luz < 0.6, mal = q.k === 'fundida';
  return [on && RAYOS(42, floja ? 50 : luz > 1.5 ? 64 : 58), circ(0, -66, 34, p(mal ? '#8B90AE' : luz === null ? VIDRIO_B : on ? (floja ? '#FFF0A3' : C.amarillo) : '#B9BED4')),
    q.letra ? letra(q.letra, 0, -68, 40, { peso: 16, color: mal ? '#fff' : C.tinta }) : L(mal ? 'M-10-40V-60L-3-66M10-40V-58L6-70' : 'M-10-40V-62L-4-54L0-64L4-54L10-62V-40', C.tinta, 4),
    rect(-13, -36, 26, 20, p(METAL)), rect(-27, -16, 54, 28, p(C.grisOsc), 6)];
}
const VIDRIO_B = '#F3FBFF';
const PIEZA = {
  bombilla: { hw: 27, up: 108, pinta: bombilla }, fundida: { hw: 27, up: 108, pinta: bombilla },
  motor: { hw: 32, up: 100, pinta: (q, luz) => [luz > 0 && [giro(0, -64, 44, 'h', { a0: 25, a1: 80, w: 6, punta: 15 }), giro(0, -64, 44, 'h', { a0: 205, a1: 260, w: 6, punta: 15 })], [20, 140, 260].map((a) => mover(P('M0 0C14-10 12-34 0-40C-12-34-14-10 0 0Z', p(C.verde, 4)), 0, -64, 1, a)), L('M0-64V-40', C.tinta, 7), circ(0, -64, 7, p(C.tinta, 2)), rect(-32, -40, 64, 50, p(C.rosa), 10), q.letra ? letra(q.letra, 0, -15, 32, { peso: 16 }) : L('M-12-26v22M0-26v22M12-26v22', C.tinta, 4)] },
  timbre: { hw: 28, up: 92, pinta: (q, luz) => [luz > 0 && L('M-44-62q-12 18 0 36M44-62q12 18 0 36M-58-70q-18 26 0 52M58-70q18 26 0 52', C.naranja, 6), P('M-34-22C-26-30-28-74 0-74S26-30 34-22Z', p(C.amarillo)), circ(0, -78, 6, p(C.amarillo, 4)), q.letra ? letra(q.letra, 0, -42, 30, { peso: 16 }) : '', rect(-28, -22, 56, 32, p(C.grisOsc), 6), circ(0, -14, 6, p(METAL, 4))] },
  interruptor: { hw: 36, up: 50, pinta: (q) => [q.k === 'cerrado' ? cable('M-30 0H32', C.azul, 8, 4) : cable('M-30 0L18-38', C.azul, 8, 4), circ(-30, 0, 9, p(METAL)), circ(32, 0, 9, p(METAL)), q.num ? chapa(q.num, 0, 30, 17, C.azulOsc) : ''] },
  corte: { hw: 24, up: 20, pinta: () => L('M-24 0l12-9M-24 0h14M-24 0l12 9M24 0l-12-9M24 0h-14M24 0l-12 9', C.naranja, 4) },
  hueco: { hw: 38, up: 34, pinta: () => [duda(0, 0, 26)] },
  objeto: { hw: 50, up: 52, pinta: (q) => [pon(q.k, 0, 0, 92, q.k === 'goma' ? 18 : q.k === 'regla' ? 20 : 0), [-1, 1].map((s) => P(`M${s * 60}-9L${s * 38}-13L${s * 42}-3L${s * 38} 0L${s * 42} 3L${s * 38} 13L${s * 60} 9Z`, p(s < 0 ? C.tinta : C.rojo, 4)))] },
  pila: { hw: 52, up: 26, pinta: (q, luz, lado) => PILA(lado) }, 'pila-al-reves': { hw: 52, up: 26, pinta: (q, luz, lado) => PILA(-lado) },
};
/** Pila tumbada, con el + a la derecha (o a la izquierda si está al revés). */
const PILA = (s = 1, w = 52) => [rect(s * w - (s > 0 ? 8 : 4), -11, 12, 22, p(METAL), 3), rect(-w + 4, -25, w * 2 - 12 + (s < 0 ? 4 : 0), 50, p(C.negro), 7), rect(s > 0 ? w * 0.12 : -w + 4, -25, w * 0.88 - (s > 0 ? 8 : 4), 50, p(C.naranja), 7), L(`M${n(s * w * 0.5 - 9)} 0h18m-9-9v18`, '#fff', 6), L(`M${n(-s * w * 0.45 - 8)} 0h16`, '#fff', 6)];
const pieza = (k) => PIEZA[k === 'abierto' || k === 'cerrado' ? 'interruptor' : Object.hasOwn(PIEZA, k) ? k : 'objeto'];
/** Un cable horizontal de x0 a x1 con sus piezas repartidas. `lado`: hacia dónde mira el + de una segunda pila que ayuda a la primera; en el cable de arriba, al revés que en el de abajo, porque la corriente da la vuelta. */
function tramo(qs, x0, x1, yy, luz, lado = -1) {
  const paso = (x1 - x0) / qs.length, xs = qs.map((_, i) => x0 + paso * (i + 0.5)); let d = '', x = x0;
  qs.forEach((q, i) => { const { hw } = pieza(q.k); d += `M${n(x)} ${yy}H${n(xs[i] - hw)}`; x = xs[i] + hw; }); d += `M${n(x)} ${yy}H${n(x1)}`;
  return [d, qs.map((q, i) => mover(pieza(q.k).pinta(q, luz ? q.brillo : null, lado), xs[i], yy))];
}
const diPieza = (q) => (Object.hasOwn(PIEZAS_CIRCUITO, q.k) ? PIEZAS_CIRCUITO[q.k] : COSAS[q.k].nombre);
const electrico = familia({
  id: 'electrico',
  help: 'Circuitos con su pila. **En serie**: `electrico:pieza+pieza…` (1 a 4, en el orden del cable, de izquierda a derecha). **En paralelo**: `electrico:paralelo:rama,rama[,rama][:principal]`, con 1 o 2 piezas por rama y una más en la parte común (dos interruptores en paralelo: `electrico:paralelo:abierto,cerrado:bombilla`). Piezas: `bombilla`, `motor`, `timbre`, `fundida` (bombilla rota), `abierto` y `cerrado` (interruptor), `corte` (cable cortado), `hueco` (con «?»), `pila` y `pila-al-reves` (una segunda pila) o una cosa que cierra el circuito: `clavo`, `clip`, `tuerca`, `tornillo`, `llave`, `moneda`, `cuchara`, `anillo`, `aluminio`, `cobre`, `palo`, `corcho`, `goma`, `regla`, `boton`, `tapon`, `canica`, `vaso`, `piedra`, `pluma`, `papel`, `cuerda`, `lana`. Con varias bombillas llevan A, B, C (de arriba abajo y de izquierda a derecha) y con varios interruptores, 1, 2, 3. Las bombillas salen sin decir si lucen; con `:luz` al final se ven encendidas, flojas o apagadas de verdad.',
  ejemplos: ['bombilla+cerrado', 'bombilla+abierto', 'abierto+bombilla+bombilla', 'bombilla+corte', 'bombilla+hueco', 'bombilla+clavo', 'bombilla+goma', 'motor+cerrado', 'timbre+abierto', 'bombilla+pila', 'bombilla+pila-al-reves', 'bombilla+bombilla:luz', 'bombilla+fundida', 'paralelo:bombilla,bombilla', 'paralelo:bombilla,bombilla+abierto', 'paralelo:bombilla+abierto,bombilla+cerrado:cerrado', 'paralelo:bombilla,fundida,bombilla', 'paralelo:abierto,cerrado:bombilla', 'paralelo:bombilla,bombilla+bombilla:luz'],
  di: (d) => `Circuito con una pila y ${d.paralelo ? `${d.ramas.length} ramas: ${d.ramas.map((r) => r.map(diPieza).join(' y ')).join(' / ')}${d.principal.length ? `; en la parte común, ${d.principal.map(diPieza).join(' y ')}` : ''}` : d.ramas[0].map(diPieza).join(', ')}`,
  pinta(d) {
    const W = !d.paralelo && d.ramas[0].length < 3 ? 380 : 460, x0 = 34, x1 = W - 34, ws = [], ps = [], ys = []; let yy = 0;
    const pon1 = (qs, a, b, h, lado) => { const [w, c] = tramo(qs, a, b, h, d.luz, lado); ws.push(w); ps.push(c); };
    if (d.paralelo) d.ramas.forEach((r, i) => { yy += Math.max(...r.map((q) => pieza(q.k).up)) + (i ? 22 : 12) + (i && d.ramas[i - 1].some((q) => q.num) ? 28 : 0); ys.push(yy); pon1(r, x0, x1, yy); });
    else { const [arriba, abajo] = [d.ramas[0].slice(0, 3), d.ramas[0].slice(3)]; yy = Math.max(62, ...arriba.map((q) => pieza(q.k).up)) + 14; ys.push(yy); pon1(arriba, x0, x1, yy); if (abajo.length) d.principal.push(...abajo); }
    const pr = d.principal, yb = yy + Math.max(96, ...pr.map((q) => pieza(q.k).up + 26)); // la pila, abajo
    const xp = pr.length ? W - 132 : W / 2; if (pr.length) pon1(pr, x0, xp - 52, yb, 1); else ws.push(`M${x0} ${yb}H${xp - 52}`); ws.push(`M${xp + 52} ${yb}H${x1}`); ps.push(mover(PILA(), xp, yb));
    ws.push(`M${x0} ${ys[0]}V${yb}M${x1} ${ys[0]}V${yb}`);
    const nudos = ys.slice(1).flatMap((v) => [circ(x0, v, 8, { fill: C.tinta }), circ(x1, v, 8, { fill: C.tinta })]);
    return [W, yb + (pr.some((q) => q.num) ? 56 : 36), [cable(ws.join(''), C.rojo, 5, 4), nudos, ps]];
  },
});

// ---------- Imanes ----------
const POLO = { n: [C.rojo, 'N'], s: [C.azul, 'S'], x: ['#D9D3EE', '?'] };
/** Imán de barra de w × h centrado en (0, 0): el primer polo a la izquierda (o arriba, si es vertical). */
const barra = (par, w = 150, h = 58, tam = 40) => { const v = h > w, m = v ? [w, h / 2] : [w / 2, h]; return [...par].map((q, i) => { const [x, yy] = v ? [-w / 2, i ? 0 : -h / 2] : [i ? 0 : -w / 2, -h / 2]; return [rect(x, yy, ...m, p(POLO[q][0])), letra(POLO[q][1], x + m[0] / 2, yy + m[1] / 2, tam, { color: q === 'x' ? C.tinta : '#fff', peso: 17 })]; }); };
const clips = (x, yy, k, paso = 27) => Array.from({ length: k }, (_, i) => usa('clip', () => L('M-9-8V13a9 9 0 0 0 18 0V-14a6 6 0 0 0-12 0V10', C.tinta, 9) + L('M-9-8V13a9 9 0 0 0 18 0V-14a6 6 0 0 0-12 0V10', METAL, 4), x, yy + 16 + i * paso));
const FUERZA = (q, x, yy, k = 1) => (q === 'atraen' ? [recta(x - 42 * k, yy, x - 5, yy), recta(x + 42 * k, yy, x + 5, yy)] : [recta(x - 5, yy, x - 42 * k, yy), recta(x + 5, yy, x + 42 * k, yy)]);
const herradura = (x, yy, k = 1) => mover([P('M-62 74V0A62 62 0 0 1 62 0V74H26V0A26 26 0 0 0-26 0V74Z', p(C.rojo)), P('M-62 46H-26V74H-62Z', p(METAL)), P('M26 46H62V74H26Z', p(METAL)), L('M-46-4A46 46 0 0 1-22-40', '#FF9A92', 6)], x, yy, k);
const imanes = familia({
  id: 'imanes',
  help: 'Imanes, con el norte (N) rojo y el sur (S) azul. **Fila**: `imanes:ns-sn` (2 a 4 imanes de izquierda a derecha; en cada hueco, «?»). Un imán tapado se escribe `xx` y entonces hay que decir qué pasa en cada hueco: `imanes:ns-xx:atraen`, `imanes:ns-xx-xx:atraen+repelen`; el dibujo lo enseña con flechas y se pregunta por los polos. **Anillos** en un palo, de arriba abajo: `imanes:anillos:ns+sn` (la primera letra es la cara de arriba); con tapados, `imanes:anillos:ns+xx:flota` o `:pega`. **Cosas** debajo de un imán: `imanes:cerca:clavo+corcho+clip` (1 a 5; no valen `llave`, `moneda` ni `cuchara`, que según el metal se pegan o no). **Clips** colgados: `imanes:clips:3+5+2`. **Zonas** de un imán: `imanes:zonas` (A y C en las puntas, B en medio). **Brújula** junto a un polo: `imanes:brujula:n` o `:s` (aguja tapada); `imanes:brujula:xx:n` (imán tapado y la punta roja mirándolo). Con `:resuelto`, el resultado.',
  ejemplos: ['ns-sn', 'ns-ns', 'sn-ns:resuelto', 'ns-xx:atraen', 'ns-sn-sn', 'ns-xx-xx:atraen+repelen', 'anillos:ns+sn', 'anillos:ns+ns', 'anillos:ns+xx+xx:flota+pega', 'cerca:clavo', 'cerca:clavo+corcho+clip', 'cerca:anillo+tuerca+canica+tornillo', 'cerca:clavo+corcho+clip:resuelto', 'clips:3+5+2', 'zonas', 'zonas:resuelto', 'brujula:n', 'brujula:xx:n'],
  di: (d) => (d.modo === 'fila' ? `${d.pares.length} imanes en fila: ${d.pares.map((k) => (k === 'xx' ? 'tapado' : [...k.toUpperCase()].join('-'))).join(', ')}` : d.modo === 'anillos' ? `${d.pares.length} imanes de anillo en un palo` : d.modo === 'cerca' ? `Un imán y ${y(d.cosas.map((c) => c.nombre))}` : d.modo === 'clips' ? `${d.clips.length > 1 ? 'Imanes' : 'Imán'} con ${y(d.clips.map(String))} clips colgados` : d.modo === 'zonas' ? 'Imán de barra con tres zonas señaladas' : `Una brújula junto a ${d.tapado ? 'un imán tapado' : `el polo ${d.polo === 'n' ? 'norte' : 'sur'} de un imán`}`),
  pinta(d) {
    if (d.modo === 'fila') { const k = d.pares.length, ancho = k > 3 ? 124 : 146, hueco = 92, W = k * ancho + (k - 1) * hueco + 24, yy = 62; return [W, 124, d.pares.map((q, i) => { const x = 12 + ancho / 2 + i * (ancho + hueco), xh = x + ancho / 2 + hueco / 2; return [mover(barra(q, ancho, 70, 44), x, yy), i < k - 1 && (d.resuelto ? FUERZA(d.pasa[i], xh, yy, 0.9) : duda(xh, yy, 27))]; })]; }
    if (d.modo === 'anillos') {
      const k = d.pares.length, alto = 50, aire = 40, H = k * alto + d.pasa.filter((q) => q === 'repelen').length * aire + 92, xs = []; let yy = H - 42; for (let i = k - 1; i >= 0; i--) { yy -= alto + (i < k - 1 && d.pasa[i] === 'repelen' ? aire : 0); xs[i] = yy; }
      return [260, H, [rect(24, H - 40, 212, 28, p(MADERA), 6), rect(120, 12, 20, H - 50, p(C.marron), 8), d.pares.map((q, i) => mover([...q].map((c, j) => [rect(-78, j * (alto / 2), 156, alto / 2, p(POLO[c][0]), 5), letra(POLO[c][1], -50, j * (alto / 2) + alto / 4, 24, { color: c === 'x' ? C.tinta : '#fff', peso: 18 }), letra(POLO[c][1], 50, j * (alto / 2) + alto / 4, 24, { color: c === 'x' ? C.tinta : '#fff', peso: 18 })]), 130, xs[i]))]];
    }
    if (d.modo === 'cerca') {
      const k = d.cosas.length, W = Math.max(300, k * 112 + 40), H = 300, x = (i) => W / 2 + (i - (k - 1) / 2) * 112; let pegadas = 0; const si = d.cosas.filter((c) => c.iman).length;
      return [W, H, [mesa(10, H - 24, W - 20), herradura(W / 2, 74, 0.86), d.cosas.map((c, i) => { const pega = d.resuelto && c.iman, xi = pega ? W / 2 + (si === 1 ? -38 : -38 + (76 * pegadas++) / (si - 1)) : x(i); return [pon(c.k, xi, pega ? 176 : H - (c.k === 'corcho' ? 62 : 66), pega ? 66 : 80, pega ? 80 : 0), k > 1 && !d.resuelto ? chapa(LETRAS[i], xi, H - 134, 17) : '']; }), !d.resuelto && k === 1 ? duda(W / 2, 168, 24) : '']];
    }
    if (d.modo === 'clips') { const k = d.clips.length, W = k * 130 + 10, m = Math.max(...d.clips), H = 142 + 28 * m + 14; return [W, Math.max(H, 190), d.clips.map((c, i) => { const x = 70 + i * 130; return [clips(x, 136, c), mover(barra('ns', 62, 128, 40), x, 74), k > 1 && chapa(LETRAS[i], x + 46, 28, 18)]; })]; }
    if (d.modo === 'zonas') return [420, 190, [d.resuelto && [40, 66, 354, 380].map((x) => clips(x, 98, 3, 24)), d.resuelto && clips(210, 98, 0), mover(barra('ns', 380, 84, 56), 210, 58), [['A', 34], ['B', 210], ['C', 386]].map(([t, x]) => (d.resuelto ? '' : [recta(x, 150, x, 108, C.senal, 8, 18), chapa(t, x, 164, 20)]))]];
    // brújula: la aguja se tumba a lo largo de la línea que la une con el imán
    const a = d.aguja === 'n' ? -90 : 90; // la punta N (roja) mira al imán, que está a la izquierda
    return [430, 220, [mover(barra(d.tapado ? 'xx' : d.polo === 'n' ? 'sn' : 'ns', 190, 84, 52), 107, 110), circ(320, 110, 92, p(C.dorado)), circ(320, 110, 74, p('#fff')), [0, 90, 180, 270].map((q) => { const [x0, y0] = polar(320, 110, 60, q), [x1, y1] = polar(320, 110, 70, q); return linea(x0, y0, x1, y1, 5); }), d.resuelto || d.tapado ? mover([P('M0-56L15 0H-15Z', p(C.rojo)), P('M0 56L15 0H-15Z', p(C.azul)), circ(0, 0, 6, p('#fff', 3))], 320, 110, 1, a) : duda(320, 110, 34)]];
  },
});
const electroiman = familia({
  id: 'electroiman',
  help: '`electroiman:10x1+20x1+20x2`: clavos con un cable enrollado, de 1 a 3 montajes A, B, C. Cada uno es vueltas×pilas: de 5 a 40 vueltas y de 0 a 2 pilas (0 = cable suelto, sin pila). Con `:resuelto` se ven los clips que levanta cada uno.',
  ejemplos: ['10x1', '10x1+20x1', '20x1+20x2', '20x0+20x1', '10x1+20x1+30x1', '10x1+20x1+20x2:resuelto'],
  di: (d) => `${d.xs.length > 1 ? 'Electroimanes' : 'Electroimán'} hecho${d.xs.length > 1 ? 's' : ''} con un clavo: ${d.xs.map((x) => `${x.vueltas} vueltas de cable y ${x.pilas ? `${x.pilas} pila${x.pilas > 1 ? 's' : ''}` : 'sin pila'}`).join(' / ')}`,
  pinta(d) {
    const k = d.xs.length, W = k * 170 + 10, m = Math.max(...d.clips), H = d.resuelto ? 250 + m * 24 : 262;
    return [W, H, d.xs.map((q, i) => {
      const x = 80 + i * 170, v = Math.round(q.vueltas / 2.5), y0 = 74, paso = 108 / v; // cada raya dibujada son 2 o 3 vueltas: importa cuál lleva más
      return [d.resuelto && clips(x, 222, d.clips[i], 24), cable(`M${x} ${y0}H${x + 62}V${q.pilas ? 112 : 96}M${x} ${y0 + 108}H${x + 62}V${q.pilas ? 150 : 166}`, C.naranja, 4, 4), P(`M${x - 24} 40H${x + 24}V54H${x - 24}Z`, p(METAL)), P(`M${x - 11} 54H${x + 11}V202L${x} 220L${x - 11} 202Z`, p(METAL)),
        Array.from({ length: v }, (_, j) => usa(`v${v}`, () => L('M-14 3L14-3', C.tinta, 9) + L('M-14 3L14-3', C.naranja, Math.max(3, 5 - v / 8)), x, y0 + 4 + j * paso)), Array.from({ length: q.pilas }, (_, j) => mover([rect(-17, -24, 34, 48, p(C.negro), 5), rect(-17, -24, 34, 20, p(C.naranja), 5), rect(-6, -31, 12, 8, p(METAL, 4))], x + 62 + j * 0, q.pilas > 1 ? 110 + j * 48 : 134, q.pilas > 1 ? 0.92 : 1)),
        k > 1 ? chapa(LETRAS[i], x - 44, 34, 19) : ''];
    })];
  },
});

// ---------- Engranajes y correas ----------
const TONOS = [C.amarillo, C.agua, C.rosa, C.lima, C.lila];
/** Perfil de un engranaje de `d` dientes con módulo `m`, un diente en el ángulo 0 (arriba). */
function perfil(d, m) { const r = (d * m) / 2, e = r + m * 0.9, b = r - m * 1.05, u = 360 / d, pts = []; for (let i = 0; i < d; i++) { const a = i * u; for (const [rr, f] of [[b, -0.31], [e, -0.15], [e, 0.15], [b, 0.31]]) pts.push(polar(0, 0, rr, a + f * u)); } return pts; }
/** Dónde va cada rueda y cuánto se gira para que los dientes de una entren en los huecos de la otra. */
export function monta({ ruedas, cerrado }) {
  const k = ruedas.length, m = Math.min(11, 520 / (ruedas.reduce((a, b) => a + b, 0) + 6)), r = ruedas.map((d) => (d * m) / 2), cs = [[0, 0]], ang = [];
  if (cerrado) { const R = r[0] / Math.sin(Math.PI / k); cs.length = 0; for (let i = 0; i < k; i++) cs.push(polar(0, 0, R, (360 / k) * (i - (k % 2 ? 0 : 0.5)))); } else for (let i = 1; i < k; i++) { const a = k < 4 ? 90 : i % 2 ? 62 : 118; ang.push(a); cs.push(polar(...cs[i - 1], r[i - 1] + r[i], a)); }
  const hacia = (a, b) => (Math.atan2(cs[b][0] - cs[a][0], cs[a][1] - cs[b][1]) * 180) / Math.PI, mod = (v) => ((v % 1) + 1) % 1, fases = [0];
  const engrana = (a, b) => { const pa = 360 / ruedas[a], pb = 360 / ruedas[b], sa = mod((hacia(a, b) - fases[a]) / pa); return hacia(b, a) - mod(0.5 - sa) * pb; };
  const encadena = (f0) => { fases[0] = f0; for (let i = 1; i < k; i++) fases[i] = engrana(i - 1, i); };
  encadena(0); if (cerrado) { let mejor = [1, 0]; for (let q = 0; q < 300; q++) { encadena((q / 300) * 30); const e = mod((engrana(k - 1, 0) - fases[0]) / 30), er = Math.min(e, 1 - e); if (er < mejor[0]) mejor = [er, (q / 300) * 30]; } encadena(mejor[1]); }
  return { cs, r, m, fases };
}
const engranes = familia({
  id: 'engranes',
  help: '`engranes:16-10-12:h`: de 2 a 5 ruedas dentadas en fila, con los dientes de cada una (8 a 30) y hacia dónde gira la primera: `h` como las agujas del reloj, `a` al revés. La primera lleva la flecha y la última, «?»; con tres o más, letras A, B, C… Detrás: `:dientes` escribe cuántos dientes tiene cada una, `:cerrado` pone 3, 4 o 5 ruedas de 12 dientes en corro (con un número impar no se pueden mover) y `:resuelto` pone la flecha de todas.',
  ejemplos: ['12-12:h', '18-10:a', '12-12-12:h', '10-20-10:a', '12-9-12-9:h', '10-10-10-10-10:h', '20-10:h:dientes', '24-12-8:h:dientes', '12-12-12:h:cerrado', '12-12-12-12:h:cerrado', '12-16-12:h:resuelto'],
  di: (d) => `${d.ruedas.length} ruedas dentadas ${d.cerrado ? 'en corro, cada una tocando a sus dos vecinas' : 'en fila'}${d.dientes ? ` de ${y(d.ruedas.map(String))} dientes` : ''}; la primera gira ${d.sentido === 'h' ? 'como las agujas del reloj' : 'al revés que el reloj'}`,
  pinta(d) {
    const { cs, r, m, fases } = monta(d), e = r.map((v) => v + m), x0 = Math.min(...cs.map((c, i) => c[0] - e[i])) - 10, y0 = Math.min(...cs.map((c, i) => c[1] - e[i])) - 10, W = Math.max(...cs.map((c, i) => c[0] + e[i])) + 10 - x0, H = Math.max(...cs.map((c, i) => c[1] + e[i])) + 10 - y0, k = d.ruedas.length;
    return [W, H, d.ruedas.map((z, i) => {
      const [x, yy] = [cs[i][0] - x0, cs[i][1] - y0], ri = r[i] - m * 1.1, ra = Math.max(ri * 0.64, 24), ult = i === k - 1, f = d.resuelto ? d.giran[i] : i ? null : d.sentido, rot = d.dientes ? String(z) : k > 2 ? LETRAS[i] : '';
      const cubo = Math.min(20, ri * (d.dientes ? 0.52 : 0.4)), signo = ult && !d.resuelto && !d.dientes;
      return [usa(`e${z}${i}`, () => poli(perfil(z, m), p(TONOS[i], 4)), x, yy, 1, fases[i]), circ(x, yy, ri * 0.82, { fill: '#fff', fillOpacity: 0.35 }), signo && !rot ? duda(x, yy, Math.min(30, ri * 0.62)) : [circ(x, yy, cubo, p('#fff', 4)), rot ? letra(rot, x, yy, cubo * (rot.length > 1 ? 1.25 : 1.5), { peso: rot.length > 1 ? 14 : 16 }) : ''], f ? giro(x, yy, ra, f, { a0: -140, a1: 95, w: Math.min(9, ri * 0.16), punta: Math.min(20, ri * 0.4) }) : signo && rot ? letra('?', x + ra * 0.86, yy - ra * 0.5, Math.min(40, ri * 0.7), { color: C.senal, peso: 18, borde: '#fff' }) : ''];
    })];
  },
});
const correa = familia({
  id: 'correa',
  help: '`correa:50-30:h`: dos ruedas unidas por una correa (como la cadena de una bici), con el tamaño de cada una (20 a 60) y hacia dónde gira la A: `h` como el reloj, `a` al revés. `:cruzada` cruza la correa en forma de 8. La B lleva «?»; `:resuelto` pone su flecha.',
  ejemplos: ['40-40:h', '55-30:h', '30-55:a', '40-40:h:cruzada', '50-30:a:cruzada', '50-30:h:resuelto'],
  di: (d) => `Dos ruedas, ${d.r1 === d.r2 ? 'iguales' : d.r1 > d.r2 ? 'la A más grande que la B' : 'la A más pequeña que la B'}, unidas por una correa${d.cruzada ? ' cruzada' : ''}; la A gira ${d.sentido === 'h' ? 'como las agujas del reloj' : 'al revés que el reloj'}`,
  pinta(d) {
    const W = 460, a = d.r1 * 1.5, b = d.r2 * 1.5, xa = 14 + 90, xb = W - 14 - 90, D = xb - xa, H = Math.max(a, b) * 2 + 40, yy = H / 2, s = d.cruzada ? (a + b) / D : (a - b) / D, t = (Math.asin(s) * 180) / Math.PI; // rectas tangentes a las dos ruedas
    const [p1, p2] = [polar(xa, yy, a, t), polar(xb, yy, b, d.cruzada ? 180 + t : t)], [q1, q2] = [polar(xa, yy, a, 180 - t), polar(xb, yy, b, d.cruzada ? -t : 180 - t)], co = `M${n(p1[0])} ${n(p1[1])}L${n(p2[0])} ${n(p2[1])}M${n(q1[0])} ${n(q1[1])}L${n(q2[0])} ${n(q2[1])}`;
    const rueda = (x, r, c, q, f) => [circ(x, yy, r, p(c)), [0, 60, 120].map((u) => { const [i0, j0] = polar(x, yy, r * 0.8, u), [i1, j1] = polar(x, yy, r * 0.8, u + 180); return linea(i0, j0, i1, j1, 5, '#fff'); }), circ(x, yy, 19, p('#fff', 4)), letra(q, x, yy, 28, { peso: 16 }), f ? giro(x, yy, Math.max(31, r * 0.66), f, { a0: -140, a1: 90, w: 8, punta: 18 }) : letra('?', x + Math.max(28, r * 0.5), yy - Math.max(20, r * 0.42), 40, { color: C.senal, peso: 18, borde: '#fff' })];
    return [W, H, [cable(co, C.grisOsc, 6, 4), circ(xa, yy, a + 3, p('none', 14)), circ(xb, yy, b + 3, p('none', 14)), rueda(xa, a - 2, C.amarillo, 'A', d.sentido), rueda(xb, b - 2, C.agua, 'B', d.resuelto ? d.gira : null)]];
  },
});

// ---------- Poleas ----------
const techo = (x, w) => [rect(x, 6, w, 16, p(MADERA), 4), L(Array.from({ length: Math.floor(w / 26) }, (_, i) => `M${x + 12 + i * 26} 6l-8-0`).join(''), C.marron, 3)];
const radio = (k) => (k === 1 ? 38 : 23);
/** Un montaje con `k` tramos de cuerda sosteniendo la carga. x = el tramo de la izquierda; devuelve también su ancho. */
function montajePoleas(k, x, kg, fuerza, letraM, cabe) {
  const r = radio(k), alto = k === 1 ? 104 : 92, bajo = 208, cuerdas = [], fijas = [], moviles = []; let lado = x, d = k % 2 ? `M${x} ${bajo + 26}V${alto}` : `M${x} 22V${bajo}`, arriba = k % 2 === 1;
  const total = k; // la cuerda pasa por k poleas: alternan una de abajo (móvil) y una de arriba (fija), y la última es siempre de arriba
  for (let i = 0; i < total; i++) { const s = arriba ? 1 : 0; d += `A${r} ${r} 0 0 ${s} ${lado + 2 * r} ${arriba ? alto : bajo}`; (arriba ? fijas : moviles).push(lado + r); lado += 2 * r; d += `V${arriba ? (i === total - 1 ? 236 : bajo) : alto}`; arriba = !arriba; }
  cuerdas.push(cable(d, C.naranja, 4, 3));
  const x1 = x, x2 = x + 2 * r * Math.max(0, k - 1), cx = k === 1 ? x : (x1 + x2) / 2, barraY = bajo + 34;
  return [fijas.map((f) => [L(`M${f} 22V${alto}`, C.tinta, 6), circ(f, alto, r - 1, p(C.agua)), circ(f, alto, 6, p('#fff', 4))]), cuerdas, k > 1 && [moviles.map((f) => [L(`M${f} ${bajo}V${barraY}`, C.tinta, 6), circ(f, bajo, r - 1, p(C.amarillo)), circ(f, bajo, 6, p('#fff', 4))]), moviles.length > 1 || k % 2 ? rect(x1 - 8, barraY - 5, x2 - x1 + 16, 12, p(METAL), 4) : ''],
    L(`M${cx} ${k === 1 ? bajo + 20 : barraY}V${barraY + 18}`, C.tinta, 6), P(`M${cx - 26} ${barraY + 18}H${cx + 26}L${cx + 37} ${barraY + 82}H${cx - 37}Z`, p(C.gris)), letra(String(kg), cx, barraY + 41, 28, { peso: 16 }), letra('kg', cx, barraY + 65, 23, { peso: 15 }),
    usa('tira', () => [mano(0, 0, 0.92), recta(28, -36, 28, 30, C.senal, 8, 18)], lado, 262), fuerza ? letra(fuerza, lado + 6, 324, 25, { color: C.senal, peso: 16 }) : '', cabe && letraM ? chapa(letraM, x - 34, 58, 18) : ''];
}
const poleas = familia({
  id: 'poleas',
  help: '`poleas:1:12`, `poleas:1+2+4:12`: de 1 a 3 montajes A, B, C que suben la misma carga (kilos detrás). El número es cuántos tramos de cuerda sostienen la carga: 1 = una polea fija, 2 = una fija y una móvil, 3 y 4 = más poleas. Se tira con una fuerza de la carga entre los tramos. Tres juntos se ven pequeños: mejor uno o dos. `:resuelto` escribe la fuerza.',
  ejemplos: ['1:12', '2:12', '3:30', '4:20', '1+2:10', '1+2+4:12', '2+4:40', '1+2+4:12:resuelto'],
  di: (d) => `${d.ns.length > 1 ? 'Montajes' : 'Montaje'} de poleas para subir ${d.kg} kilos: ${d.ns.map((k) => (k === 1 ? 'una polea sujeta al techo' : `${k} poleas, unas arriba y otras que suben con la carga`)).join(' / ')}`,
  pinta(d) {
    const w = d.ns.map((k) => 2 * radio(k) * k + 112), W = Math.max(250, w.reduce((a, b) => a + b, 0) + 12); let x = 6 + (W - 12 - w.reduce((a, b) => a + b, 0)) / 2;
    return [W, d.resuelto ? 344 : 332, [techo(6, W - 12), d.ns.map((k, i) => { const c = montajePoleas(k, x + 58, d.kg, d.resuelto ? `${d.fuerza[i]} kg` : '', LETRAS[i], d.ns.length > 1); x += w[i]; return c; })]];
  },
});

// ---------- Balancín y palanca ----------
const cubo = (x, yy, t = 38, c = C.naranja) => [rect(x - t / 2, yy - t, t, t, p(c), 4), L(`M${n(x - t / 2 + 8)} ${n(yy - t + 9)}h${n(t - 16)}`, '#fff', 4)];
const pesa = (x, yy, kg) => [circ(x, yy - 58, 9, p('none', 6)), P(`M${x - 17} ${yy - 50}H${x + 17}L${x + 27} ${yy}H${x - 27}Z`, p(C.grisOsc)), letra(`${kg}`, x, yy - 29, 25, { color: '#fff', peso: 16 }), letra('kg', x, yy - 10, 16, { color: '#fff', peso: 16 })];
const balancin = familia({
  id: 'balancin',
  help: '`balancin:2x3:3x2`: un balancín con peso×distancia al centro a cada lado (distancia de 1 a 5). Un peso de 1 a 4 se dibuja con ese número de cubos iguales; de 5 en adelante, como una pesa con sus kilos. Varios en un lado: `balancin:2x3+1x1:3x3`. Está sujeto con dos tacos, sin decir qué lado baja; con `:resuelto`, inclinado de verdad.',
  ejemplos: ['1x3:1x3', '2x2:1x2', '1x4:1x2', '2x2:1x4', '2x3:3x2', '3x1:1x3', '2x3+1x1:3x3', '10x2:5x4', '20x1:5x3', '2x2:1x2:resuelto'],
  di: (d) => { const f = (l) => l.map((q) => `${q.peso > 4 ? `una pesa de ${q.peso} kilos` : `${q.peso} ${q.peso > 1 ? 'cubos' : 'cubo'}`} en la marca ${q.d}`).join(' y '); return `Balancín: a la izquierda, ${f(d.izq)}; a la derecha, ${f(d.der)}`; },
  pinta(d) {
    const M = Math.max(3, ...[...d.izq, ...d.der].map((q) => q.d)), u = 52, W = M * u * 2 + 66, cx = W / 2, alto = Math.max(...[...d.izq, ...d.der].map((q) => (q.peso > 4 ? 70 : q.peso * 38))), yv = alto + 22, H = yv + 108, tabla = [rect(8 - cx, 0, W - 16, 28, p(MADERA), 8), Array.from({ length: M }, (_, i) => [-1, 1].map((s) => letra(String(i + 1), s * (i + 1) * u, 14, 22, { peso: 14 }))), [[d.izq, -1], [d.der, 1]].map(([l, s]) => l.map((q) => (q.peso > 4 ? pesa(s * q.d * u, -2, q.peso) : Array.from({ length: q.peso }, (_, i) => cubo(s * q.d * u, -2 - i * 38, 38, s < 0 ? C.naranja : C.agua)))))];
    const a = d.resuelto ? (d.baja === 'izquierda' ? -8 : d.baja === 'derecha' ? 8 : 0) : 0, m = d.resuelto ? 46 : 0;
    return [W, H + m, [P(`M${cx} ${yv + 30 + m / 2}L${cx + 34} ${H - 14 + m}H${cx - 34}Z`, p(C.morado)), linea(8, H - 11 + m, W - 8, H - 11 + m, 7), !d.resuelto && [16, W - 50].map((x) => rect(x, yv + 30, 34, H - yv - 43, p(C.gris), 4)), mover(tabla, cx, yv + m / 2, 1, a)]];
  },
});
const roca = (x, yy, k = 1) => mover([P('M-46 0C-56-34-34-62-2-64C32-66 54-36 46 0Z', p('#9EA5BF')), L('M-26-36q8-14 22-15M12-20h16', '#C9CEE2', 5)], x, yy, k);
const palanca = familia({
  id: 'palanca',
  help: '`palanca:2:4+5+6`: una barra con una piedra en la punta (marca 0), el apoyo en la marca 2 y manos A, B, C empujando en esas marcas (hasta la 6). `palanca:apoyos:1+3+5`: se empuja en la punta y las letras son sitios donde poner el apoyo. Cuanto más lejos del apoyo se empuja, y más cerca de la piedra está el apoyo, menos cuesta.',
  ejemplos: ['1:6', '2:4+6', '1:2+4+6', '3:4+5+6', 'apoyos:1+3+5', 'apoyos:2+4'],
  di: (d) => (d.modo === 'manos' ? `Una barra con una piedra en la punta, un apoyo debajo y ${d.manos.length > 1 ? `${d.manos.length} sitios donde empujar` : 'una mano que empuja en la otra punta'}` : `Una barra con una piedra en una punta, una mano que empuja en la otra y ${d.apoyos.length} sitios donde poner el apoyo`),
  pinta(d) {
    const W = 520, u = 68, x = (q) => 56 + q * u, yv = 176, H = 262, punto = (q, dash, t) => [P(`M${x(q)} ${yv + 24}L${x(q) + 28} ${H - 16}H${x(q) - 28}Z`, { ...p(dash ? '#fff' : C.morado, 5), ...(dash ? { strokeDasharray: '10 9' } : {}) }), t && letra(t, x(q), H - 36, 27, { peso: 17 })];
    const empuja = (q, t) => [recta(x(q), yv - 86, x(q), yv - 8, C.senal, 11, 24), t && chapa(t, x(q), yv - 108, 20)];
    return [W, H, [linea(8, H - 12, W - 8, H - 12, 7), d.modo === 'manos' ? punto(d.apoyo) : d.apoyos.map((q, i) => punto(q, true, LETRAS[i])), rect(18, yv, W - 44, 22, p(MADERA), 7), roca(x(0) + 8, yv - 2, 0.98), d.modo === 'manos' ? (d.manos.length > 1 ? d.manos.map((q, i) => empuja(q, LETRAS[i])) : [mano(x(d.manos[0]), yv - 26, 1.05), recta(x(d.manos[0]) - 42, yv - 86, x(d.manos[0]) - 42, yv - 16, C.senal, 10, 22)]) : [mano(x(6), yv - 26, 1.05), recta(x(6) - 42, yv - 86, x(6) - 42, yv - 16, C.senal, 10, 22)]]];
  },
});

// ---------- Rampas ----------
const RELIEVE = { // el suelo visto de lado: color y lo que asoma
  hielo: ['#D9F3FF', (x0, x1, yy) => L(`M${x0 + 20} ${yy + 9}h34M${x0 + 90} ${yy + 9}h20M${x1 - 70} ${yy + 9}h34`, '#fff', 5)], madera: [MADERA, (x0, x1, yy) => L(`M${x0 + 60} ${yy}v18M${x0 + 140} ${yy}v18M${x0 + 220} ${yy}v18`, C.marron, 4)], carton: ['#D9B48A', (x0, x1, yy) => L(`M${x0 + 8} ${yy + 14}${'l9-9l9 9'.repeat(Math.floor((x1 - x0 - 12) / 18))}`, C.marron, 3)],
  alfombra: [C.rosa, (x0, x1, yy) => L(Array.from({ length: Math.floor((x1 - x0) / 11) }, (_, i) => `M${x0 + 6 + i * 11} ${yy}v-7`).join(''), '#C93F78', 5)], hierba: [C.verde, (x0, x1, yy) => L(Array.from({ length: Math.floor((x1 - x0) / 15) }, (_, i) => `M${x0 + 8 + i * 15} ${yy}l-5-15M${x0 + 8 + i * 15} ${yy}l5-13`).join(''), C.verdeOsc, 4)], arena: ['#F6D98C', (x0, x1, yy) => [P(`M${x0} ${yy}${'q10-13 20 0'.repeat(Math.floor((x1 - x0) / 20))}V${yy + 6}H${x0}Z`, { fill: '#F6D98C' }), L(Array.from({ length: Math.floor((x1 - x0) / 20) }, (_, i) => `M${x0 + 10 + i * 20} ${yy + 9}v.5`).join(''), C.dorado, 6)]],
};
const COCHE = () => [P('M-30 0V-15L-17-19L-10-33H12L20-19L30-13V0Z', p(C.rojo, 4)), P('M-10-19L-5-28H9L14-19Z', p('#C8ECFF', 3)), circ(-16, 1, 8.5, p(C.grisOsc, 4)), circ(16, 1, 8.5, p(C.grisOsc, 4))], CAMION = () => [rect(-36, -40, 44, 38, p(C.azul, 4), 3), P('M8-28H24L34-14V0H8Z', p(C.amarillo, 4)), circ(-22, 1, 9, p(C.grisOsc, 4)), circ(20, 1, 9, p(C.grisOsc, 4))], PELOTA = () => [circ(0, -13, 21, p(C.verde, 4)), L('M-18-22Q0-10 18-22', '#fff', 5)];
const MOVIL = { coche: COCHE, camion: CAMION, pelota: PELOTA };
const rampa = familia({
  id: 'rampa',
  help: '`rampa:alta-hielo,alta-arena`: de 1 a 3 rampas A, B, C; cada una es altura-suelo o altura-suelo-juguete. Alturas: `baja`, `media`, `alta`. Suelos: `hielo`, `madera`, `carton`, `alfombra`, `hierba`, `arena` (de menos a más roce). Juguetes: `coche` (si no se dice), `camion`, `pelota`. Se usa para predecir cuál llega más lejos y para el **experimento justo** (¿qué dos rampas comparas para saber si importa el suelo?). `:resuelto` enseña dónde para cada una (solo si cambia una cosa y la diferencia es clara) y `:resuelto:tapado` esconde los suelos para deducirlos. `rampa:subir:3+6`: la misma altura con rampas más cortas o más largas para subir una caja.',
  ejemplos: ['media-madera', 'alta-hielo,alta-arena', 'alta-madera,baja-madera', 'alta-madera,media-madera,baja-madera', 'media-hielo,media-alfombra,media-arena', 'alta-hielo,baja-hielo,alta-arena', 'alta-madera,baja-arena', 'media-hielo,media-hierba:resuelto', 'media-madera,media-hielo,media-arena:resuelto:tapado', 'subir:3+6', 'subir:2+4+8'],
  di: (d) => (d.modo === 'subir' ? `${d.largos.length} rampas igual de altas y de distinto largo, con la misma caja` : `${d.rampas.length > 1 ? `${d.rampas.length} rampas` : 'Una rampa'}: ${d.rampas.map((q) => `${q.altura} con ${RODANTES[q.movil]} y suelo de ${d.tapado ? 'algo tapado' : SUELOS[q.suelo][0]}`).join(' / ')}`),
  pinta(d) {
    if (d.modo === 'subir') { const k = d.largos.length, esc = 34, w = d.largos.map((l) => l * esc), W = Math.max(...w) + 198, alto = 112, H = k * alto + 8; return [W, H, d.largos.map((l, i) => { const yy = (i + 1) * alto - 6, x0 = 70, x1 = x0 + w[i], a = (Math.atan2(64, w[i]) * 180) / Math.PI; return [P(`M${x0} ${yy}L${x1} ${yy - 64}H${x1 + 66}V${yy}Z`, p(C.amarillo)), mover([rect(-18, -36, 36, 34, p(C.marron), 3), L('M-18-19h36', C.tinta, 4)], x0 + w[i] * 0.3, yy - 64 * 0.3, 1, -a), P(`M${x1 + 38} ${yy - 66}V${yy - 100}L${x1 + 62} ${yy - 91}L${x1 + 38} ${yy - 82}`, p(C.verde, 4)), chapa(LETRAS[i], 26, yy - 26, 20)]; })]; }
    const k = d.rampas.length, W = 480, ALTO = { baja: 34, media: 62, alta: 92 }, m = Math.max(...d.rampas.map((q) => ALTO[q.altura])), alto = m + 52, H = k * alto + 8, top = Math.max(...d.distancia);
    return [W, H, d.rampas.map((q, i) => {
      const yy = (i + 1) * alto - 20, h = ALTO[q.altura], x0 = k > 1 ? 58 : 14, xr = x0 + 128, x1 = W - 10, a = (Math.atan2(h, 116) * 180) / Math.PI, [color, relieve] = d.tapado ? ['#EDE8FA', () => letra('?', (xr + x1) / 2, yy + 9, 20, { color: C.senal, peso: 17 })] : RELIEVE[q.suelo];
      const lejos = xr + 34 + (x1 - xr - 70) * (0.12 + 0.88 * Math.sqrt(q.h / q.roce / top)); // sin escala: solo importa el orden
      return [rect(xr, yy, x1 - xr, 18, p(color, 4), 3), relieve(xr, x1, yy), P(`M${x0} ${yy + 18}V${yy - h}H${x0 + 12}L${xr} ${yy}V${yy + 18}Z`, p(C.amarillo)), d.resuelto ? mover(MOVIL[q.movil](), lejos, yy - 8) : mover(MOVIL[q.movil](), x0 + 40, yy - h * (1 - 28 / 116) - 7, 0.92, a), k > 1 ? chapa(LETRAS[i], 26, yy - 14, 20) : ''];
    })];
  },
});

// ---------- Torres, caídas y muelles ----------
const equilibrio = familia({
  id: 'equilibrio',
  help: '`equilibrio:20+20,60`: de 1 a 3 torres A, B, C de bloques iguales; cada número es cuánto asoma ese bloque sobre el de debajo, en % de su ancho (negativo = hacia la izquierda, hasta 90). Se cae si el centro de lo que hay encima queda fuera del bloque que lo sostiene. `:resuelto` marca esa línea.',
  ejemplos: ['0+0+0', '30', '70', '20+20,60', '0+30+0,65,30+-30', '20+20+20,40+40+40', '-20+40+-20,45+45', '60+-60'],
  di: (d) => `${d.torres.length > 1 ? `${d.torres.length} torres` : 'Una torre'} de bloques: ${d.torres.map((t) => (t.asoma.every((v) => v === 0) ? `${t.xs.length} bloques bien alineados` : `${t.xs.length} bloques, algunos asoman`)).join(' / ')}`,
  pinta(d) {
    const w = 96, h = 34, ex = d.torres.map((t) => [Math.min(...t.xs), Math.max(...t.xs)]), anchos = ex.map(([a, b]) => ((b - a) / 100) * w + w + 34), W = Math.max(210, anchos.reduce((a, b) => a + b, 0) + 10), m = Math.max(...d.torres.map((t) => t.xs.length)), H = m * h + 62; let x = 5 + (W - 10 - anchos.reduce((a, b) => a + b, 0)) / 2;
    return [W, H, [mesa(6, H - 18, W - 12, 13), d.torres.map((t, i) => { const x0 = x + 17 - (ex[i][0] / 100) * w; x += anchos[i]; const bl = t.xs.map((v, j) => rect(x0 + (v / 100) * w, H - 20 - (j + 1) * h, w, h, p(TONOS[(i * 2 + j) % 5]), 4)); const medio = x0 + ((ex[i][0] + ex[i][1]) / 200) * w + w / 2; return [bl, d.torres.length > 1 ? chapa(LETRAS[i], medio, H - 20 - t.xs.length * h - 22, 17) : '', d.resuelto && t.cae ? L(`M${n(x0 + (t.xs[t.cae - 1] / 100) * w + w / 2 + (((t.xs.slice(t.cae).reduce((a, b) => a + b, 0) / (t.xs.length - t.cae)) - t.xs[t.cae - 1]) / 100) * w)} ${H - 22 - t.xs.length * h}V${H - 22}`, C.senal, 5, { strokeDasharray: '9 9' }) : '']; })]];
  },
});
const CAE = {
  'hoja-lisa': () => [P('M-52-8L22-24L52 4L-22 22Z', p('#fff')), L('M-30-4L16-14M-22 6L28-5', C.celeste, 4)], 'hoja-doblada': () => [P('M-30-6L12-15L30 1L-13 12Z', p('#fff')), L('M-13 12V18L30 7V1M-9-11L9 6', C.tinta, 4)], 'hoja-bola': () => [P('M-20-12L-8-24L12-22L23-8L20 12L6 24L-14 20L-25 4Z', p('#fff')), L('M-20-12L-2-4L12-22M-2-4L20 12M-2-4L-14 20', C.gris, 3)],
};
const MUNECO = (r) => [r && [L(`M${-r} ${-r * 0.5 - 40}L-6-8M${r} ${-r * 0.5 - 40}L6-8M0 ${-r * 0.5 - 40}V-8`, C.tinta, 3), P(`M${-r} ${-r * 0.5 - 40}C${-r} ${-r * 1.5 - 42} ${r} ${-r * 1.5 - 42} ${r} ${-r * 0.5 - 40}Q${r * 0.66} ${-r * 0.5 - 52} ${r * 0.33} ${-r * 0.5 - 40}Q0 ${-r * 0.5 - 52} ${-r * 0.33} ${-r * 0.5 - 40}Q${-r * 0.66} ${-r * 0.5 - 52} ${-r} ${-r * 0.5 - 40}Z`, p(C.naranja))], circ(0, -6, 12, p(C.piel, 4)), P('M-12 6H12L15 34H-15Z', p(C.verde, 4)), L('M-12 10L-26-2M12 10L26-2M-7 34V46M7 34V46', C.tinta, 6)];
Object.assign(CAE, { 'paracaidas-grande': () => MUNECO(58), 'paracaidas-pequeno': () => MUNECO(28), 'sin-paracaidas': () => MUNECO(0) });
const cae = familia({
  id: 'cae',
  help: '`cae:hoja-lisa+hoja-bola`: 2 o 3 cosas A, B, C que se sueltan a la vez desde la misma altura. Hojas de papel iguales: `hoja-lisa`, `hoja-doblada`, `hoja-bola`. Muñecos iguales: `paracaidas-grande`, `paracaidas-pequeno`, `sin-paracaidas`. No se mezclan hojas con muñecos.',
  ejemplos: ['hoja-lisa+hoja-bola', 'hoja-bola+hoja-lisa+hoja-doblada', 'paracaidas-grande+paracaidas-pequeno', 'sin-paracaidas+paracaidas-grande', 'paracaidas-pequeno+sin-paracaidas+paracaidas-grande', 'hoja-lisa+hoja-bola:resuelto'],
  di: (d) => `Se sueltan a la vez desde la misma altura: ${y(d.xs.map((q) => q.nombre))}`,
  pinta(d) {
    const u = 142, k = d.xs.length, W = k * u + 16, alto = d.xs[0].k.startsWith('hoja') ? 0 : 88, y0 = 40 + alto, H = y0 + 176, vs = d.xs.map((q) => q.v), m = Math.max(...vs);
    return [W, H + 40, [linea(8, y0 + 6 + (alto ? 46 : 28), W - 8, y0 + 6 + (alto ? 46 : 28), 4, C.gris, { strokeDasharray: '10 10' }), mesa(8, H - 18, W - 16, 13), d.xs.map((q, i) => { const x = 8 + u * (i + 0.5), yy = d.resuelto ? y0 + (H - y0 - 46) * (q.v / m) : y0; return [d.resuelto ? mover(CAE[q.k](), x, yy) : [mover(CAE[q.k](), x, y0), recta(x, y0 + (alto ? 66 : 48), x, y0 + (alto ? 112 : 100), C.senal, 7, 18)], chapa(LETRAS[i], x, H + 20, 18)]; })]];
  },
});
const muelle = familia({
  id: 'muelle',
  help: '`muelle:1+2+4`: de 2 a 4 muelles iguales A, B, C, D con esas pesas iguales colgadas (0 a 5), junto a una escala de rayas. `x` = el que hay que adivinar: sale con «?». Cada pesa estira el muelle 2 rayas.',
  ejemplos: ['0+1+2', '1+2+3', '1+2+x', '0+2+x', '2+4', '1+3+5'],
  di: (d) => `Muelles iguales con pesas colgadas: ${d.pesas.map((q, i) => `${LETRAS[i]}, ${q === null ? '¿cuántas?' : q}`).join('; ')}`,
  pinta(d) {
    const u = 98, k = d.pesas.length, W = 74 + k * u, raya = 17, y0 = 74, m = Math.max(...d.pesas.map((q) => q ?? 0)), H = y0 + m * 2 * raya + 30 + Math.max(...d.pesas.map((q) => (q ?? 0) * 24)) + 22;
    return [W, Math.max(H, 210), [techo(6, W - 12), Array.from({ length: Math.max(m * 2 + 1, 5) }, (_, i) => [linea(20, y0 + i * raya, 38, y0 + i * raya, 4), linea(44, y0 + i * raya, W - 10, y0 + i * raya, 2, C.gris)]), d.pesas.map((q, i) => { const x = 60 + u * (i + 0.5), fin = q === null ? y0 + 2 * raya : y0 + q * 2 * raya, z = 8, paso = (fin - 34) / z; return [q === null ? [L(`M${x} 22V48`, C.grisOsc, 5), duda(x, 84, 27)] : [L(`M${x} 22V30${Array.from({ length: z }, (_, j) => `L${x + (j % 2 ? -15 : 15)} ${n(30 + paso * (j + 0.5))}`).join('')}L${x} ${n(fin - 4)}`, C.grisOsc, 5), linea(x - 22, fin, x + 22, fin, 7), Array.from({ length: q }, (_, j) => rect(x - 21, fin + 5 + j * 24, 42, 23, p(C.naranja, 4), 4))], chapa(LETRAS[i], x + 34, 42, 16)]; })]];
  },
});

const pendulo = familia({
  id: 'pendulo',
  help: '`pendulo:3+6+9`: de 1 a 3 péndulos A, B, C con cuerdas de ese largo (2 a 9) y la misma pesa; `pendulo:6x1+6x3`: con el mismo largo y 1, 2 o 3 pesas. Se sueltan desde el mismo lado. ¿Cuál va y viene más deprisa? (El centro de las pesas queda siempre a la misma distancia.)',
  ejemplos: ['6', '3+8', '3+6+9', '9+4+6', '6x1+6x3', '7x3+7x1+7x2'],
  di: (d) => `${d.xs.length > 1 ? `${d.xs.length} péndulos` : 'Un péndulo'}${d.xs.length < 2 ? '' : new Set(d.xs.map((q) => q.largo)).size > 1 ? ' con cuerdas de distinto largo' : ' igual de largos, con distintas pesas'}`,
  pinta(d) {
    const k = d.xs.length, u = 168, W = Math.max(k * u + 12, 230), m = (W - k * u) / 2, H = 292;
    return [W, H, [mesa(6, 8, W - 12, 14), d.xs.map((q, i) => {
      const x = m + u * (i + 0.5) + 26, l = 26 + q.largo * 17, [bx, by] = polar(x, 26, l, 205), [cx, cy] = polar(x, 26, l, 155);
      return [L(`M${n(bx)} ${n(by)}A${l} ${l} 0 0 0 ${n(cx)} ${n(cy)}`, C.gris, 4, { strokeDasharray: '4 10' }), L(`M${x} 26L${n(cx)} ${n(cy)}`, C.gris, 4, { strokeDasharray: '4 10' }), L(`M${x} 26L${n(bx)} ${n(by)}`, C.tinta, 6), circ(x, 24, 7, p(C.rojo, 4)),
        mover(Array.from({ length: q.pesas }, (_, j) => rect(-21, (j - q.pesas / 2) * 23, 42, 23, p(C.naranja, 4), 4)), bx, by, 1, 25), k > 1 ? chapa(LETRAS[i], x - 26, H - 20, 18) : ''];
    })]];
  },
});

export const familias = [electrico, imanes, electroiman, engranes, correa, poleas, balancin, palanca, rampa, equilibrio, cae, muelle, pendulo];
