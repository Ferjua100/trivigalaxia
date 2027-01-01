// Medidas del planeta. Todo sale de dos vistas (v = 0, entero desde el espacio; v = 1, de cerca) y de lo que hay entre las dos (el vuelo).
//
// Unidades. «px de tira»: la tira de cada zona mide 1000 (más 80 de margen a cada lado) × 505 en su dibujo; el borde delantero de la hierba está en y = 360.
// EL SUELO HONDO: la franja lisa del dibujo (292-352) se estira en vertical al preparar la tira (terreno.js), y la tira pasa a medir 583 de alto. Las alturas del
// dibujo se pasan a la tira ya estirada con yDe(y), y lo que levanta algo sobre el radio R, con alturaDe(y). El fondo de una cosa es f: 4 atrás del todo, 100 al borde.
//   Colocar (no usa pantalla: sirve igual en el servidor). Una cosa: { n, id, x: -190…190, f: 4…100, t: 0|1|2, v: 0|1, c: color|null, reciente }
//   cabe(p, otras, op) null o el motivo · cerca(p, otras, op) la misma en el hueco bueno más cercano, o null · hueco(p, otras, op) el mejor sitio sin decir dónde
//   iman(p, otras) la ajusta a su fila o a su pareja · medida(p) { w, h } · deSitios(sitios, casa) lo viejo, en lo nuevo. op: { casa }. `otras` no se cambia por dentro: una lista nueva cada vez
// Un sector es el trozo de planeta de una zona. El planeta tiene siempre 4 sectores como poco: los que aún no se han abierto son tierra dormida.
import { ALTOS } from './altos.js';
/** De qué a qué altura del dibujo se estira, y cuántas veces. En el barrio, solo la hierba de debajo del camino. */
export const FRANJA = { y0: 292, y1: 352, veces: 2.3 }, FRANJA_BARRIO = { y0: 322, y1: 352, veces: 3.6 }, CRECE = 78, HONDO = 138;
export const ANCHO = 1000, MARGEN = 80, ALTO_DIBUJO = 505, ALTO = ALTO_DIBUJO + CRECE, SUELO = 360 + CRECE, TAU = Math.PI * 2, TOPE = 15;
export const lerp = (a, b, t) => a + (b - a) * t, entre = (v, a, b) => (v < a ? a : v > b ? b : v), mod = (a, n) => ((a % n) + n) % n;
export const loga = (a, b, t) => a * (b / a) ** t, suave = (t) => { t = entre(t, 0, 1); return t * t * (3 - 2 * t); };
/** Una altura del dibujo, en la tira ya estirada · cuánto queda por encima de R · a qué altura pisa lo que está a `f` de fondo · y al revés. Todo en px de tira. */
export const yDe = (y) => (y <= FRANJA.y0 ? y : y >= FRANJA.y1 ? y + CRECE : FRANJA.y0 + (y - FRANJA.y0) * FRANJA.veces), alturaDe = (y) => SUELO - yDe(y);
export const alturaDeFondo = (f) => 8 + (1 - f / 100) * HONDO, fondoDeAltura = (h) => 100 * (1 - (h - 8) / HONDO);
/** El edificio se va al fondo; delante queda sitio y se ve entero. */
export const FONDO_EDIFICIO = 26;
/** Cuántos sectores se ven con `n` zonas abiertas: siempre queda uno dormido (el siguiente), hasta que están todas. */
export const sectores = (n, tope = TOPE) => (n >= tope ? n : Math.max(4, n + 1));

/**
 * Medidas para un momento de la vista. M puede tener decimales: así el planeta crece poco a poco cuando sale un sector nuevo.
 *   R radio hasta el borde de la hierba · alfa ángulo de un sector · s px de pantalla por px de tira · b por px de edificio · d por px de decoración
 *   W cuántos px de tira se ven de cada zona: de lejos solo sus dos extremos (el centro lo tapa el edificio) · cx, cy centro del planeta
 * De cerca, g.zoom (menos de 1) aleja un poco para que quepan más zonas, y g.curva es el ángulo de cada una: cuanto menor, más llano. Los usa la luna de las casitas.
 * g.llano: aunque haya pocas tierras, no se curva más (al decorar) · g.bajo: cuántos px se dejan por debajo del filo de la hierba.
 * Entero, g.techo deja un poco de cielo libre por arriba, para un letrero.
 */
export function medidas(v, M, W, H, g) {
  const ancho = W - g.izq - g.der, alto = H - g.arr - g.aba, cx = g.izq + ancho / 2, f = Math.max(0, (M - 4) / 11) ** .72;
  let Re = 50 + 30 * f, he = (98 - 22 * f) / 600, se = .222 - .034 * f; const PISA = alturaDeFondo(FONDO_EDIFICIO);
  const techo = g.techo ?? 0, q = Math.min(ancho / 2 - 3, (alto - techo) / 2 - 3) / Math.max(180, Re + PISA * se + he * 600 + 1); Re *= q; he *= q; se *= q;   // siempre cabe entero, y con pocas zonas es una bolita
  const ae = TAU / M, cye = g.arr + (alto + techo) / 2;
  const k = entre(Math.min(ancho / 428, alto / 430), .62, 1.75) * (g.zoom ?? 1), ac = g.llano ? g.curva ?? TAU / 9 : Math.max(g.curva ?? TAU / 9, ae), Rc = 400 * k / ac, yc = g.arr + alto - (g.bajo ?? Math.max(82 * k, alto * .2));
  const R = loga(Re, Rc, v), alfa = lerp(ae, ac, v), s = loga(se, .4 * k, v), y = lerp(cye - Re, yc, v);
  return {
    v, M, k, R, alfa, s, b: loga(he, .312 * k, v), d: loga(se / .4 * .74, k, v), W: Math.min(ANCHO, R * alfa / s), cx, cy: y + R, arco: R * alfa, suelo: y,
    q
  };
}

/** El buzón de una casita: junto a la puerta, y no se cambia por otra cosa. */
export const BUZON = { x: 62, f: 44, w: 27, h: 37 };
/** En qué ángulo (respecto al centro del sector) cae lo que está a `x` unidades: la tierra mide 400 siempre, de cerca y de lejos. */
export const angulo = (m, x, w = 1) => x / 400 * m.alfa * w;

// ───────── colocar
export const TALLAS = [.8, 1, 1.25], LADO = 190, FONDO = [4, 100], UNIDADES = HONDO * .4;   // UNIDADES: lo hondo que es el suelo, en unidades de la tierra
export const escalaDe = (f) => .74 + .34 * f / 100;
const deLa = (id) => { const k = String(id).replace(/^d-/, '').replace(/:.*/, ''); return Object.hasOwn(ALTOS, k) ? ALTOS[k] : [41, 1]; };
export const medida = (p) => { const [alto, forma] = deLa(p.id), h = alto * TALLAS[p.t ?? 1] * escalaDe(p.f ?? 60); return { h, w: h * forma }; };
/** De qué está hecha: 'madera', 'piedra', 'agua', 'planta', 'metal' o 'tela'. Suena a eso al caer. */
export const materia = (id) => deLa(id)[2] ?? 'madera';
/** La huella: un óvalo en el suelo. */
const huella = (w) => { const a = Math.min(30, Math.max(6, w * .32)); return { a, b: Math.max(7, Math.min(22, a * .4 / UNIDADES * 100)) }; };
const fichas = new WeakMap(), vistas = (otras) => { let l = fichas.get(otras); if (!l) fichas.set(otras, l = otras.map((o) => { const m = medida(o); return { x: o.x, f: o.f, id: o.id, r: o.reciente, ...m, ...huella(m.w) }; })); return l; };
/** null si cabe. Si no, por qué: 'fuera' de la tierra · dentro del 'edificio' · 'tapa' la puerta, o algo puesto hace poco · 'choca' con otra. */
export function cabe(p, otras, { casa = false } = {}) {
  const { w, h } = medida(p), e = huella(w); if (Math.abs(p.x) + e.a > LADO || p.f < FONDO[0] || p.f > FONDO[1]) return 'fuera';
  if ((p.x / ((casa ? 42 : 62) + e.a * .6)) ** 2 + ((p.f - FONDO_EDIFICIO) / (12 + e.b * .6)) ** 2 < 1) return 'edificio';
  if (p.f <= FONDO_EDIFICIO && Math.abs(p.x) < (casa ? 56 : 76)) return 'edificio';                                // detrás no se vería
  if (p.f > FONDO_EDIFICIO && Math.abs(p.x) < (casa ? 34 : 50) + w * .2 && h - (p.f - FONDO_EDIFICIO) * UNIDADES / 100 > (casa ? 42 : 58)) return 'tapa';      // delante de la puerta, lo que no la tape: cuanto más cerca del borde, más alto puede ser
  if (casa && ((p.x - BUZON.x) / (12 + e.a)) ** 2 + ((p.f - BUZON.f) / (9 + e.b)) ** 2 < .6) return 'choca';
  for (const o of vistas(otras)) {
    if (((p.x - o.x) / (e.a + o.a)) ** 2 + ((p.f - o.f) / (e.b + o.b)) ** 2 < (o.r ? .5 : .26)) return 'choca';      // se pueden juntar y tapar bastante; con lo recién puesto de otra persona, menos
    if (o.r && p.f > o.f) {                                                     // lo de los demás, recién puesto, no se tapa a más de la mitad
      const X = Math.min(p.x + w / 2, o.x + o.w / 2) - Math.max(p.x - w / 2, o.x - o.w / 2), a = -p.f * UNIDADES / 100, b = -o.f * UNIDADES / 100, Y = Math.min(a + h, b + o.h) - Math.max(a, b);
      if (X > 0 && Y > 0 && X * Y > .5 * o.w * o.h) return 'tapa';
    }
  }
  return null;
}
const dentro = (p) => ({ ...p, x: Math.round(entre(p.x, -LADO, LADO)), f: Math.round(entre(p.f, ...FONDO)) });
/** La misma cosa donde se pide o, si no cabe, en el hueco bueno más cercano, buscando en anillos. null si no hay ninguno. */
export function cerca(p, otras, op) {
  p = dentro(p); if (!cabe(p, otras, op)) return p;
  for (let r = 4; r < 390; r += r < 60 ? 4 : 8) {
    const n = Math.ceil(r / (r < 60 ? 2.6 : 1.8)); let mejor = null, menos = Infinity;
    for (let k = 0; k < n; k++) {
      const t = k / n * TAU, q = { ...p, x: Math.round(p.x + Math.cos(t) * r), f: Math.round(p.f + Math.sin(t) * r / UNIDADES * 100) }; if (Math.abs(q.x) > LADO || q.f < FONDO[0] - 9 || q.f > FONDO[1] + 9) continue; q.f = entre(q.f, ...FONDO);
      const d = Math.abs(Math.sin(t)); if (d < menos && !cabe(q, otras, op)) { mejor = q; menos = d; }        // entre dos igual de cerca, el que está más al lado
    } if (mejor) return mejor;
  } return null;
}
/** Un paso con las flechas: al primer sitio donde cabe siguiendo en esa dirección, saltando lo que haya en medio. Si no hay, se queda. */
export function paso(p, dx, df, otras, op) {
  for (let k = 1; k < 40; k++) for (const lado of [0, 5, -5, 10, -10]) {
    const q = { ...p, x: Math.round(p.x + dx * k + (df ? lado : 0)), f: Math.round(p.f + df * k + (dx ? lado * 1.2 : 0)) }; if (!cabe(q, otras, op)) return q;
    if (Math.abs(p.x + dx * k) > LADO + 40 || p.f + df * k < -30 || p.f + df * k > 130) break;
  }
  const borde = dentro({ ...p, x: p.x + dx * 3, f: p.f + df * 3 }), q = cerca(borde, otras, op); return q && (q.x - p.x) * dx + (q.f - p.f) * df > 0 ? q : p;
}
/** El mejor sitio cuando no se dice dónde (con el dedo o con el teclado): el que tiene más aire alrededor, mejor delante que detrás. */
export function hueco(p, otras, op) {
  const l = vistas(otras); let mejor = null, nota = -Infinity;
  for (let f = 16; f <= 92; f += 12) for (let x = -165; x <= 165; x += 15) {
    const q = { ...p, x, f }; if (cabe(q, otras, op)) continue; let aire = 80; for (const o of l) aire = Math.min(aire, Math.hypot(x - o.x, (f - o.f) * UNIDADES / 60));
    const n = aire - Math.abs(f - 62) * .35 - Math.abs(Math.abs(x) - 85) * .18; if (n > nota) { nota = n; mejor = q; }
  } return mejor ?? cerca({ ...p, x: 110, f: 60 }, otras, op);
}
/** Un empujoncito: a la misma altura que la de al lado o, si es otra igual (vallas, setos, luces), pegada a ella. Devuelve la cosa y con cuál se ha alineado. */
export function iman(p, otras) {
  const { w } = medida(p); let con = null, x = p.x, f = p.f, cerca2 = Infinity;
  for (const o of vistas(otras)) {
    const d = Math.abs(p.x - o.x), df = Math.abs(p.f - o.f); if (d > 90 || df > 7) continue; const pega = o.id === p.id ? Math.abs(d - (w + o.w) * .47) : 99;
    if (pega < 9 && df <= 7 && pega < cerca2) { cerca2 = pega; con = o; x = Math.round(o.x + Math.sign(p.x - o.x || 1) * (w + o.w) * .47); f = o.f; } else if (cerca2 === Infinity && df <= 3 && (!con || d < Math.abs(p.x - con.x))) { con = o; f = o.f; }
  } return con ? { p: { ...p, x, f }, con } : { p, con: null };
}
// Lo de antes eran ocho sitios fijos: x y fondo de cada uno, para que lo que venga así siga valiendo. En el jardín, los dos últimos iban a los lados.
const VIEJOS = [[-128, 44], [128, 44], [-96, 88], [168, 12], [96, 88], [-168, 12], [-44, 96], [44, 96]], VIEJOS_JARDIN = [...VIEJOS.slice(0, 6), [-150, 90], [150, 90]];
/** Una lista de sitios (con huecos) o de cosas, en el formato de ahora. El número de cada cosa es el del sitio que tenía. */
export const deSitios = (sitios, casa) => (sitios ?? []).map((p, j) => {
  if (!p || typeof p === 'object') return p; const [id, c] = p.split(':'), [x, f] = (casa ? VIEJOS_JARDIN : VIEJOS)[j % 8], o = { n: j, id, x, f, t: 1, v: 0, c: c ?? null }, cabeA = LADO - 1 - huella(medida(o).w).a;
  o.x = Math.round(entre(x, -cabeA, cabeA)); return o;
}).filter(Boolean);
/** Una cosa puede venir a medias: aquí se completa. */
export const cosaEntera = (c) => ({ n: c.n, id: c.id, x: c.x ?? 0, f: c.f ?? 60, t: c.t ?? 1, v: c.v ? 1 : 0, c: c.c || null, ...c.reciente && { reciente: 1 } });

/** Los sectores que asoman ahora, de izquierda a derecha: [{ s, a }], a = ángulo del centro del sector (0 = arriba). */
export function visibles(secs, M, giro, m, v, W) {
  const lim = v < 1 ? Math.PI : Math.min(Math.PI, Math.asin(Math.min(1, (W / 2 + 12) / (m.R * .92))) + m.alfa * .62), out = [];
  const desde = Math.floor((giro - lim / m.alfa) / M) - 1, hasta = Math.ceil((giro + lim / m.alfa) / M) + 1;
  for (let q = desde; q <= hasta; q++) {
    for (const s of secs) {
      const a = m.alfa * (s.pos + q * M - giro);
      if (Math.abs(a) <= lim + (v < 1 ? m.alfa * .55 * s.w : 0)) out.push({ s, a });
    }
  }
  return out.sort((p, q) => p.a - q.a);
}

/** Lo que ocupa una zona vista de cerca con todo puesto (edificio, humo, adornos, saltitos), en px desde el centro del planeta. */
export function cajaDeZona(m) {
  let lado = 0, arr = 0, aba = -Infinity;
  const mira = (a, r, w, h0, h1) => {
    for (const X of [-w / 2, w / 2]) {
      for (const Y of [r + h0, r + h1]) {
        const px = Math.sin(a) * Y + Math.cos(a) * X, py = -Math.cos(a) * Y + Math.sin(a) * X;
        lado = Math.max(lado, Math.abs(px)); arr = Math.min(arr, py); aba = Math.max(aba, py);
      }
    }
  };
  mira(0, m.R + alturaDeFondo(FONDO_EDIFICIO) * m.s, 640 * m.b, -10 * m.k, 620 * m.b + 26 * m.k);
  for (const x of [-LADO + 12, 0, LADO - 12]) { mira(x * m.k / m.R, m.R + alturaDeFondo(4) * m.s, 78 * m.k, 0, 112 * m.k); mira(x * m.k / m.R, m.R + alturaDeFondo(100) * m.s, 104 * m.k, -10 * m.k, 100 * m.k); }
  return { lado: Math.ceil(lado + 4), arr: Math.floor(arr - 4), aba: Math.ceil(aba + 4) };
}
