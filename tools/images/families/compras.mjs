// Planeta Hucha: precios, tiques, escaparates, monederos, huchas, ofertas y dinero de otros tiempos.
import { C, P, circ, elip, entero, fallo, linea, lista, mover, n, pinta, polar, rect } from './_trazo.mjs';
import { ancho, centimos, esRotulo, euros, hueco, lamina, letra, palabra, precio, usa } from './_fino.mjs';
import { BILLETES, MONEDAS, dineroDe } from './medida.mjs';
import { PRODUCTOS, listaProductos, nombreDe, producto } from './_productos.mjs';

// ---------- Piezas ----------
const linea0 = (d, w, c, o) => P(d, { ...pinta('none', w, c), ...o });
const MON = '`1c` a `50c`, `1e`, `2e`, `5e`… `200e`, unidas con `+` y con `3x` delante para repetir';
/** Moneda centrada en (0, 0): mismos colores que `dinero:`, con la letra ligera. */
const moneda = (k) => { const [v, r] = MONEDAS[k]; const cobre = v <= 5; const dor = v >= 10 && v <= 50;
  const fuera = cobre ? '#D98A5B' : dor || v === 100 ? '#F2C94C' : '#D3D8E6'; const dentro = cobre ? '#E9A67C' : dor ? '#FBE08A' : v === 100 ? '#E3E7F1' : '#F7D66B';
  return [circ(0, 0, r, pinta(fuera, 5)), circ(0, 0, r * (v >= 100 ? 0.74 : 0.82), { fill: dentro }), v >= 100 ? [letra(String(v / 100), -r * 0.22, 0, r, { peso: 15 }), letra('€', r * 0.36, 0, r * 0.66, { peso: 15 })] : [letra(String(v), 0, -r * 0.18, r * 0.9, { peso: 15 }), letra('cént.', 0, r * 0.46, r * 0.42)]]; };
/** Billete de 176 × 92 centrado en (0, 0). */
const billete = (k) => { const [v, c, o] = BILLETES[k]; const t = String(v / 100); return [rect(-88, -46, 176, 92, pinta(c, 5), 6), rect(-78, -36, 156, 72, { fill: 'none', stroke: o, strokeWidth: 3 }, 3), P('M26 30V-8A21 21 0 0 1 68-8V30', pinta('#fff', 5, o)), letra(`${t} €`, -24, 0, t.length > 2 ? 36 : 46, { color: o, peso: 15 })]; };
const esB = (k) => Object.hasOwn(BILLETES, k); const pon = (k, x, y, e = 1, giro = 0) => usa(k, () => (esB(k) ? billete(k) : moneda(k)), x, y, e, giro);
/** Piezas de '2e+3x10c' y su total en céntimos, con un tope. */
const piezas = (id, params, t, max) => { let l; try { l = dineroDe(t ?? ''); } catch { fallo(id, params, `«${t}» no se entiende: ${MON}`); } if (l.length > max) fallo(id, params, `caben ${max} piezas`); return { ks: l.map((x) => x[0]), total: l.reduce((s, x) => s + x[1], 0) }; };
/** Reparte monedas y billetes en filas dentro de un ancho. Devuelve { s, w, h } con el origen arriba a la izquierda. */
function filas(ks, W, e = 1) {
  const f = []; let fila = []; let w = 0; const an = (k) => (esB(k) ? 176 : MONEDAS[k][1] * 2) * e; const al = (k) => (esB(k) ? 92 : MONEDAS[k][1] * 2) * e; const G = 12 * e;
  for (const k of ks) { if (fila.length && (w + G + an(k) > W || esB(k) !== esB(fila[0]))) { f.push([fila, w]); fila = []; w = 0; } w += an(k) + (fila.length ? G : 0); fila.push(k); } if (fila.length) f.push([fila, w]);
  const M = Math.max(...f.map((x) => x[1])); let y = 0; const s = []; for (const [l, lw] of f) { const h = Math.max(...l.map(al)); let x = (M - lw) / 2; for (const k of l) { s.push(pon(k, x + an(k) / 2, y + h / 2, e)); x += an(k) + G; } y += h + G; }
  return { s, w: M, h: y - G };
}
/** Las reparte lo más grandes que quepan en W × H, centradas en (cx, cy). */
function encaja(ks, cx, cy, W, H, tope = ks.length < 4 ? 1.7 : 1.4) { for (let e = tope; e > 0.3; e -= 0.05) { const f = filas(ks, W, e); if (f.w <= W && f.h <= H) return mover(f.s, cx - f.w / 2, cy - f.h / 2); } throw new Error('no caben tantas piezas'); }

const mirar = (id, params, x, conPrecio = true) => {
  const m = /^(?:(\d{1,2})x)?([a-z_]+)(?:=([\d.c_]+))?$/.exec(x); if (!m || !Object.hasOwn(PRODUCTOS, m[2])) fallo(id, params, `no hay dibujo para «${x}». Hay: ${listaProductos()}`);
  if (conPrecio && !(m[3] === '_' || centimos(m[3]) > 0)) fallo(id, params, `«${x}» necesita un precio: \`pan=1.20\`, \`pan=3\`, \`pan=80c\` o \`pan=_\``); return { n: Number(m[1] ?? 1), k: m[2], p: m[3] };
};
/** Etiqueta con agujero: centrada en (x, y). */
const chapa = (t, x, y, alto = 56, { fondo = C.amarillo, color = C.tinta, max = 400 } = {}) => { let q = alto * 0.68; if (ancho(t, q) > max - alto * 0.5) q *= (max - alto * 0.5) / ancho(t, q); const w = Math.max(alto * 1.3, ancho(t, q) + alto * 0.5); return [rect(x - w / 2, y - alto / 2, w, alto, pinta(fondo, 5), alto * 0.24), letra(t, x, y, q, { color })]; };

// ---------- Etiqueta, escaparate, carta ----------
const etiqueta = {
  id: 'etiqueta',
  help: `Un producto con su etiqueta: \`etiqueta:pelota=4.50\`. Precios: \`3\` («3 €»), \`4.50\` («4,50 €»), \`80c\` («80 cént.»), \`_\` («?»). Detrás: \`:antes=6\` (precio viejo tachado), \`:menos=20\` (chapa «−20 %»), \`:kg\` («el kilo»). Productos: ${listaProductos()}.`,
  list: () => ['pelota=4.50', 'pan=80c', 'cometa=12', 'mochila=_', 'camiseta=9:antes=12', 'zapatillas=30:menos=20', 'manzana=1.80:kg', 'bici=_:antes=120:menos=25'], names: (p) => { const k = p.split('=')[0]; return Object.hasOwn(PRODUCTOS, k) ? `${palabra(k)} con su precio` : undefined; },
  render(params) {
    const [x, ...ops] = String(params).split(':'); const a = mirar('etiqueta', params, x); const o = {}; for (const q of ops) { const m = /^(antes|menos)=([\d.]+)$/.exec(q); if (q === 'kg') o.kg = true; else if (m && (m[1] === 'antes' ? centimos(m[2]) > 0 : entero(m[2]) > 0 && entero(m[2]) < 100)) o[m[1]] = m[2]; else fallo('etiqueta', params, `no entiendo «${q}»: antes=6, menos=20 o kg`); }
    const t = precio(a.p, a.p !== '_' && centimos(a.p) % 100 > 0); const Y = o.antes ? 114 : o.kg ? 128 : 150; const s = [producto(a.k, 130, 150, 230), linea(236, 60, 300, 84, 5, C.grisOsc), P('M306 50H566A20 20 0 0 1 586 70V230A20 20 0 0 1 566 250H306L262 210V90Z', pinta(C.amarillo, 7)), circ(290, 92, 11, pinta('#fff', 5)), a.p === '_' ? hueco(434, Y, 130, 110, 92) : letra(t, 436, Y, o.antes ? 82 : 88, { max: 250, peso: 14 })];
    if (o.antes) { const v = precio(o.antes, centimos(o.antes) % 100 > 0); const T = Math.min(68, Math.floor(68 * 230 / Math.max(230, ancho(v, 68)))); const w = ancho(v, T); s.push(letra(v, 434, 203, T, { color: C.rojoOsc }), linea(434 - w / 2 - 6, 217, 434 + w / 2 + 6, 189, 5, C.rojoOsc)); } else if (o.kg) s.push(letra('el kilo', 434, 208, 48));
    if (o.menos) s.push(circ(560, 58, 53, pinta(C.rojo, 6)), letra(`−${o.menos} %`, 560, 58, 36, { color: '#fff', max: 86 })); return lamina(618, 284, s);
  },
};
const escaparate = {
  id: 'escaparate',
  help: 'Una tienda con 2 a 6 productos y sus precios: `escaparate:pelota=4.50,cometa=7,libro=9.95,puzle=12` (con `_`, un precio por descubrir; `3xlapiz=1` pinta tres lápices juntos y el precio es el del grupo). Los mismos productos que `etiqueta:`.',
  list: () => ['pelota=4.50,cometa=7,libro=9.95', 'pan=1,leche=80c,queso=3,manzana=50c', 'lapiz=60c,goma=40c,cuaderno=2,regla=1,mochila=20', 'helado=2,zumo=1,agua=1,bocadillo=3,galleta=50c,platano=30c'], names: () => 'Escaparate con precios',
  render(params) {
    const l = String(params).split(',').map((x) => mirar('escaparate', params, x)); const K = l.length; if (K < 2 || K > 6 || l.some((x) => x.n > 3)) fallo('escaparate', params, 'de 2 a 6 productos (repetidos, hasta 3)'); const dos = K > 3; const cols = dos ? Math.ceil(K / 2) : K; const W = 640; const T = (W - 40) / cols; const e = dos ? 96 : 150; const A = dos ? 162 : 220; const s = [rect(14, 50, W - 28, 24 + (dos ? 2 : 1) * A + 6, pinta('#FDF4E3', 7), 6)];
    l.forEach((x, i) => { const f = Math.floor(i / cols); const enFila = f ? K - cols : cols; const cx = W / 2 + ((i % cols) - (enFila - 1) / 2) * T; const y = 78 + f * A; const z = Math.min(e, (T - 6) / (1 + (x.n - 1) * 0.6)); for (let j = 0; j < x.n; j++) s.push(usa(`P${x.k}`, () => PRODUCTOS[x.k][2](), cx + (j - (x.n - 1) / 2) * z * 0.6, y + e / 2 + 4, z / 100)); s.push(chapa(precio(x.p, x.p !== '_' && centimos(x.p) % 100 > 0), cx, y + e + 30, 48, { max: T - 14 })); });
    if (dos) s.push(linea(18, 74 + A, W - 18, 74 + A, 7, C.marron)); const u = (W - 8) / 8; s.push(Array.from({ length: 8 }, (_, i) => P(`M${n(4 + i * u)} 6h${n(u)}v42a${n(u / 2)} 20 0 0 1${n(-u)} 0Z`, pinta(i % 2 ? '#fff' : C.rojo, 5)))); return lamina(W, 78 + (dos ? 2 : 1) * A + 6, s);
  },
};
const carta = {
  id: 'carta',
  help: 'Pizarra de precios, solo con letras: `carta:titulo:cosa=precio,cosa=precio` (de 2 a 6): `carta:bar:bocadillo=3.50,zumo=1.80`. El título y las cosas son palabras (`_` es un espacio): `carta:zoo:nino=6,adulto=10.50`. Precio `_`: interrogación.',
  list: () => ['bar:bocadillo=3.50,zumo=1.80,agua=1.20', 'zoo:nino=6,adulto=10.50,familia=28', 'feria:noria=2.50,tiovivo=2,coches=3,castillo=_', 'heladeria:una_bola=1.70,dos_bolas=2.60,granizado=2'], names: () => 'Lista de precios',
  render(params) {
    const [t, r, sobra] = String(params).split(':'); const l = (r ?? '').split(',').map((x) => { const [a, p, q] = x.split('='); if (!esRotulo(a) || q !== undefined || !(p === '_' || centimos(p) >= 0)) fallo('carta', params, `no entiendo «${x}»: es cosa=3.50`); return [palabra(a), p]; }); if (!esRotulo(t) || sobra !== undefined || l.length < 2 || l.length > 6) fallo('carta', params, 'es titulo:cosa=precio,cosa=precio (de 2 a 6)');
    const dos = l.some(([, p]) => p !== '_' && centimos(p) % 100); const A = 54; const w = Math.max(...l.map(([a, p]) => ancho(a, 40) + 60 + ancho(precio(p, dos), 40)), 400); if (w > 580) fallo('carta', params, 'nombres más cortos'); const W = w + 60; const H = 92 + l.length * A + 16; const s = [rect(5, 5, W - 10, H - 10, pinta('#2F4A43', 10, C.marron), 14), letra(palabra(t), W / 2, 48, 46, { color: '#FFE38A' }), linea(W / 2 - 60, 80, W / 2 + 60, 80, 4, '#FFE38A')];
    l.forEach(([a, p], i) => { const y = 116 + i * A; s.push(letra(a, 30, y, 40, { ancla: 'i', color: '#fff' }), p === '_' ? hueco(W - 62, y, 58, 44, 36) : letra(precio(p, dos && !/c$/.test(p)), W - 30, y, 40, { ancla: 'd', color: '#fff' })); const [a0, a1] = [42 + ancho(a, 40), p === '_' ? W - 104 : W - 42 - ancho(precio(p, dos && !/c$/.test(p)), 40)]; if (a1 - a0 > 24) s.push(linea(a0, y + 12, a1, y + 12, 4, '#8FB3A8', { strokeDasharray: '0.1 14' })); }); return lamina(W, H, s);
  },
};

// ---------- Tique y listas ----------
/** Los bordes en pico del papel del tique. */
const picos = (x, y, w, k, s) => { let d = ''; const p = w / k; for (let i = 0; i < k; i++) d += `l${n(s * p / 2)} 10l${n(s * p / 2)}-10`; return d; };
const tique = {
  id: 'tique',
  help: 'Tique de compra: `tique:pan=1.20,3xyogur=0.60,leche=0.95` (de 1 a 6 líneas; el precio es el de UNA unidad y en el tique sale lo que cuestan todas; con `:unidad` se escribe también «3 × 0,60»). Vale cualquier palabra, no solo las que tienen dibujo. El total se suma solo; `:total=_` lo tapa y `:total=no` lo quita. `:entrega=5` añade lo entregado y el cambio (`:cambio=_` lo tapa). Un precio `_` se tapa si se escribe el total (`pan=_,leche=0.95:total=2.15`). Un total que no cuadra da error, salvo con `:mal` (para buscar el fallo).',
  list: () => ['pan=1.20,leche=0.95', 'pan=1.20,3xyogur=0.60,leche=0.95:total=_', 'libro=7.50,lapiz=0.80:entrega=10', 'libro=7.50,lapiz=0.80:entrega=10:cambio=_', '4xzumo=0.50,queso=3.25:unidad', 'pan=_,leche=0.95:total=2.15', 'pan=1.20,queso=3:total=5.20:mal'], names: () => 'Tique de compra',
  render(params) {
    const [c, ...ops] = String(params).split(':'); const o = {}; for (const q of ops) { const m = /^(total|entrega|cambio)=([\d.]+|_|no)$/.exec(q); if (['mal', 'unidad'].includes(q)) o[q] = true; else if (m && (m[2] === '_' ? m[1] !== 'entrega' : m[2] === 'no' ? m[1] === 'total' : centimos(m[2]) >= 0)) o[m[1]] = m[2]; else fallo('tique', params, `no entiendo «${q}»`); }
    const l = c.split(',').map((x) => { const m = /^(?:(\d{1,2})x)?([a-z][a-z0-9_/]{0,19})=([\d.]+c?|_)$/.exec(x); if (!m || !(m[3] === '_' || centimos(m[3]) > 0)) fallo('tique', params, `no entiendo la línea «${x}»: es pan=1.20 o 3xyogur=0.60`); return { n: Number(m[1] ?? 1), k: m[2], p: m[3] === '_' ? null : centimos(m[3]) }; });
    if (l.length > 6) fallo('tique', params, 'hasta 6 líneas'); const tapadas = l.filter((x) => x.p === null).length; const suma = l.reduce((s, x) => s + (x.p ?? 0) * x.n, 0); const total = o.total && !['_', 'no'].includes(o.total) ? centimos(o.total) : suma;
    if (tapadas && (tapadas > 1 || !(total > suma))) fallo('tique', params, 'solo se tapa un precio, y hace falta el total'); if (!tapadas && total !== suma && !o.mal) fallo('tique', params, `la suma es ${euros(suma, true)} y pone ${euros(total, true)}: arréglalo o añade :mal`); if (o.mal && total === suma) fallo('tique', params, 'con :mal el total tiene que estar mal');
    const ent = o.entrega && centimos(o.entrega); if (ent && ent < total) fallo('tique', params, 'lo entregado no llega al total'); if (o.cambio && !ent) fallo('tique', params, 'para el cambio hace falta entrega='); if (o.cambio && o.cambio !== '_' && centimos(o.cambio) !== ent - total && !o.mal) fallo('tique', params, 'el cambio no cuadra');
    const W = 500; const A = 46; const s = []; let y = 86; const F = 38; const eu = (v) => euros(v, true);
    for (const x of l) { const nom = x.n > 1 ? `${x.n} ${nombreDe(x.k, x.n) === x.k ? palabra(x.k).toLowerCase() : nombreDe(x.k, x.n)}` : palabra(x.k); s.push(letra(nom, 32, y, F, { ancla: 'i', max: 280 }), x.p === null ? hueco(W - 80, y, 70, 38, 32) : letra(eu(x.p * x.n), W - 32, y, F, { ancla: 'd' })); y += A; if (o.unidad && x.n > 1) { s.push(letra(x.p === null ? `${x.n} × ?` : `${x.n} × ${eu(x.p)}`, 60, y - 6, 31, { ancla: 'i', color: '#5A6080' })); y += 38; } }
    if (o.total !== 'no') { s.push(linea(30, y - 18, W - 30, y - 18, 4, C.grisOsc, { strokeDasharray: '12 10' })); y += 12; s.push(letra('TOTAL', 32, y, 44, { ancla: 'i', peso: 16 }), o.total === '_' ? hueco(W - 88, y, 104, 46, 40) : letra(eu(total), W - 32, y, 44, { ancla: 'd', peso: 16 })); y += 52; }
    if (ent) { s.push(letra('Entregado', 32, y, F, { ancla: 'i' }), letra(eu(ent), W - 32, y, F, { ancla: 'd' })); y += A; s.push(letra('Cambio', 32, y, F, { ancla: 'i' }), o.cambio === '_' ? hueco(W - 88, y, 104, 42, 36) : letra(eu(o.cambio ? centimos(o.cambio) : ent - total), W - 32, y, F, { ancla: 'd' })); y += A; }
    const H = y - 6; return lamina(W, H + 14, [P(`M8 8${picos(8, 8, W - 16, 14, 1)}V${H}${picos(0, 0, W - 16, 14, -1)}Z`, pinta('#fff', 6)), letra('TIQUE', W / 2, 46, 32, { color: '#5A6080' }), s]);
  },
};
const listaCompra = {
  id: 'lista-compra',
  help: 'Papel con la lista: `lista-compra:pan,2xleche,6xhuevo` (de 2 a 6 cosas con dibujo; las de `etiqueta:`). Con precios (`pan=1.20,leche=0.95`; el precio es el de cada uno: «2 cuadernos, a 1,50 €») y, al final, `:tengo=5` («Tengo 5 €») o `:hecho=pan+leche` (ya marcadas).',
  list: () => ['pan,2xleche,6xhuevo', 'pan=1.20,leche=0.95,queso=3.50', 'manzana,yogur,zumo,pan:hecho=manzana+pan', '2xcuaderno=1.50,goma=60c,regla=1:tengo=5'], names: () => 'Lista de la compra',
  render(params) {
    const [c, ...ops] = String(params).split(':'); const l = c.split(',').map((x) => mirar('lista-compra', params, x, x.includes('='))); let hecho = []; let tengo; for (const q of ops) { if (/^hecho=/.test(q)) { hecho = q.slice(6).split('+'); if (hecho.some((h) => !l.some((x) => x.k === h))) fallo('lista-compra', params, 'en «hecho» va algo que no está en la lista'); } else if (/^tengo=/.test(q) && centimos(q.slice(6)) > 0) tengo = q.slice(6); else fallo('lista-compra', params, `no entiendo «${q}»`); }
    if (l.length < 2 || l.length > 6) fallo('lista-compra', params, 'de 2 a 6 cosas'); const dos = l.some((x) => x.p && x.p !== '_' && centimos(x.p) % 100); const con = l.some((x) => x.p); const A = 56; const W = con ? 560 : 460; const H = 74 + l.length * A + (tengo ? 62 : 8); const s = [rect(5, 5, W - 10, H - 10, pinta('#FFFBE6', 7), 12), linea(78, 8, 78, H - 8, 4, '#F6A6A0'), letra('Lista de la compra', W / 2 + 34, 40, 36, { color: C.azulOsc })];
    l.forEach((x, i) => { const y = 74 + (i + 0.5) * A; s.push(rect(26, y - 16, 32, 32, pinta('#fff', 5), 6)); if (hecho.includes(x.k)) s.push(P(`M31 ${y}l10 11l20-27`, pinta('none', 7, C.verdeOsc))); s.push(producto(x.k, 116, y, 50), letra(x.n > 1 ? `${x.n} ${nombreDe(x.k, x.n)}` : palabra(nombreDe(x.k)).replace(/^./, (q) => q.toUpperCase()), 156, y, 38, { ancla: 'i', max: con ? 220 : 280 })); if (x.p) s.push(x.p === '_' ? hueco(W - 66, y, 62, 44, 36) : letra(`${x.n > 1 ? 'a ' : ''}${precio(x.p, dos && !/c$/.test(x.p))}`, W - 26, y, 38, { ancla: 'd' })); });
    if (tengo) s.push(rect(100, H - 66, W - 130, 50, { fill: '#D9F2C9' }, 12), letra(`Tengo ${precio(tengo, centimos(tengo) % 100 > 0)}`, W / 2 + 34, H - 41, 38, { color: C.verdeOsc })); return lamina(W, H, s);
  },
};

// ---------- Dinero en sitios ----------
const SITIOS = {
  monedero: ['Monedero abierto', 12, (ks) => [540, 370, [P('M50 126Q2 226 30 306Q48 362 118 362H422Q492 362 510 306Q538 226 490 126Z', pinta(C.rosa, 7)), P('M46 132Q60 20 270 20T494 132Q470 154 270 154T46 132Z', pinta('#C2366F', 7)), linea(246, 20, 262, 8, 12, C.dorado), linea(294, 20, 278, 8, 12, C.dorado), rect(44, 78, 452, 264, pinta('#FFE9F1', 5), 40), encaja(ks, 270, 210, 424, 244)]]],
  bandeja: ['Bandeja del cambio', 10, (ks) => [600, 330, [rect(8, 30, 584, 270, pinta(C.agua, 7), 60), rect(40, 54, 520, 222, pinta('#EAF7FF', 5), 40), encaja(ks, 300, 165, 480, 196)]]],
  bolsillo: ['Dinero que sale de un bolsillo', 8, (ks) => [560, 370, [P('M30 126H530V286Q530 316 502 326L296 360Q280 363 264 360L58 326Q30 316 30 286Z', pinta('#4F7FD9', 7)), linea0('M48 150H512M48 166H512M50 180V282Q50 300 66 306L280 342L494 306Q510 300 510 282V180', 4, '#FFC86B', { strokeDasharray: '11 9' }), P('M30 126V100H530V126Z', pinta('#3A66BD', 7)), rect(54, 24, 452, 244, pinta('#EDF4FF', 6), 30), encaja(ks, 280, 146, 426, 224)]]],
  suelto: ['Monedas y billetes sueltos', 15, (ks, id, params) => { // desordenadas: cada una en su casilla, un poco girada y movida
    let r = [...params].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7); const az = () => { r = (Math.imul(r ^ (r >>> 13), 2246822519) + 1013904223) >>> 0; return (r >>> 8) / 16777216; }; const hayB = ks.some(esB); const K = ks.length; const cols = hayB ? Math.min(3, K) : Math.min(5, Math.ceil(Math.sqrt(K * 1.7))); const [w, h] = hayB ? [212, 134] : [122, 118]; const orden = ks.map((k) => [az(), k]).sort((a, b) => a[0] - b[0]).map((x) => x[1]); const f = Math.ceil(K / cols);
    return [cols * w + 10, f * h + 10, orden.map((k, i) => { const y = Math.floor(i / cols); const en = y === f - 1 ? K - y * cols : cols; return pon(k, 5 + (cols * w) / 2 + ((i % cols) - (en - 1) / 2) * w + (az() - 0.5) * 14, 5 + (y + 0.5) * h + (az() - 0.5) * 12, 1, esB(k) ? (az() - 0.5) * 16 : (az() - 0.5) * 50); })]; }],
  cerdito: ['Hucha transparente', 12, (ks) => [600, 400, [P('M150 330V384H200V350M390 350V384H440V320', pinta('#FFC4D8', 7)), P('M540 180Q584 170 576 134', pinta('none', 9, C.rosa)), P('M400 66L456 18L470 96Z', pinta('#FFC4D8', 7)), rect(8, 170, 60, 92, pinta('#FFC4D8', 7), 24), circ(30, 200, 6, { fill: C.tinta }), circ(30, 232, 6, { fill: C.tinta }), elip(300, 206, 250, 164, pinta('#FFF1F6', 8, C.rosa)), circ(104, 156, 8, { fill: C.tinta }), P('M150 66L96 20L86 104Z', pinta('#FFC4D8', 7)), rect(262, 34, 90, 14, { fill: C.tinta }, 7), encaja(ks, 318, 222, 356, 232)]]],
  bote: ['Bote de cristal con dinero', 14, (ks) => [480, 400, [rect(20, 66, 440, 326, pinta('#F1FAFF', 8, '#7FB6D9'), 44), rect(40, 10, 400, 58, pinta(C.verde, 7), 14), rect(190, 32, 100, 14, { fill: C.tinta }, 7), P('M48 130V260', pinta('none', 10, '#fff')), encaja(ks, 240, 232, 396, 288)]]],
};
const dineroEn = {
  id: 'dinero-en',
  help: `Dinero en un sitio: \`dinero-en:<sitio>:2e+50c+3x10c\`. Sitios (y piezas que caben): ${Object.entries(SITIOS).map(([k, x]) => `${k} (${x[1]})`).join(', ')}. \`suelto\` las pinta giradas y desordenadas, para tener que buscarlas. Piezas: ${MON}.`,
  list: () => ['monedero:2e+1e+50c', 'monedero:10e+5e+2e+20c', 'monedero:1e+50c+2x20c+10c+3x5c', 'bandeja:50c+20c+10c', 'bandeja:5e+2e+50c+5c', 'bolsillo:1e+20c+20c', 'bolsillo:5e+2e+10c', 'suelto:3x20c+2x10c+50c+5c', 'suelto:2e+2e+1e+50c+50c+20c', 'suelto:20e+10e+5e+2e', 'cerdito:2e+1e+1e+50c+20c', 'cerdito:5e+2e+2e+1e', 'bote:4x1e+3x50c+2x20c', 'bote:10e+10e+5e'],
  names: (p) => SITIOS[p.split(':')[0]]?.[0],
  render(params) { const [k, t, sobra] = String(params).split(':'); if (!Object.hasOwn(SITIOS, k) || sobra !== undefined) fallo('dinero-en', params, `sitios: ${lista(SITIOS)}`); return lamina(...SITIOS[k][2](piezas('dinero-en', params, t, SITIOS[k][1]).ks, 'dinero-en', params)); },
};
const pilas = {
  id: 'pilas',
  help: 'Montones ordenados para contar: `pilas:10e=2,1e=5,20c=3` (de 1 a 4 montones; hasta 10 monedas o 6 billetes en cada uno). Las monedas se ven de canto, una a una, y debajo pone de cuánto son.',
  list: () => ['1e=5,50c=4', '10e=2,1e=5,20c=3', '2e=10', '5e=3,2e=4,1e=1,50c=6'], names: () => 'Montones de monedas y billetes',
  render(params) {
    const l = String(params).split(',').map((x) => { const m = /^(\d+[ce])=(\d{1,2})$/.exec(x); const v = m && (MONEDAS[m[1]] || BILLETES[m[1]]); const c = Number(m?.[2]); if (!v || c < 1 || c > (esB(m[1]) ? 6 : 10)) fallo('pilas', params, `no entiendo «${x}»: es 1e=5 (hasta 10 monedas o 6 billetes)`); return [m[1], c]; }); if (l.length > 4) fallo('pilas', params, 'hasta 4 montones');
    const an = ([k]) => (esB(k) ? 200 : 146); const W = Math.max(300, l.reduce((s, x) => s + an(x), 20)); const alto = Math.max(...l.map(([k, c]) => (esB(k) ? 92 + (c - 1) * 18 : c * 22 + 30)), 90); const Y = alto + 10; let x = (W - l.reduce((s, q) => s + an(q), 0)) / 2; const s = [linea(8, Y, W - 8, Y, 7, C.marron)];
    for (const [k, c] of l) { const w = an([k]); const cx = x + w / 2; const v = parseInt(k, 10); const t = /c$/.test(k) ? `${v} cént.` : `${v} €`; if (esB(k)) for (let i = c - 1; i >= 0; i--) s.push(pon(k, cx - 6 + i * 2.5, Y - 50 - i * 18)); else { const col = v <= 5 && /c$/.test(k) ? ['#D98A5B', '#E9A67C'] : k === '2e' ? ['#D3D8E6', '#F7D66B'] : ['#F2C94C', k === '1e' ? '#E3E7F1' : '#FBE08A']; for (let i = 0; i < c; i++) s.push(rect(cx - 52 + (i % 2 ? 3 : -2), Y - 5 - (i + 1) * 22, 104, 22, pinta(col[0], 5), 7)); s.push(elip(cx + ((c - 1) % 2 ? 3 : -2), Y - 5 - c * 22, 52, 15, pinta(col[1], 5))); } s.push(letra(t, cx, Y + 38, 40)); x += w; }
    return lamina(W, Y + 66, s);
  },
};
const pago = {
  id: 'pago',
  help: 'Lo que se compra y con qué se paga: `pago:pelota=4.50:5e+2e` (hasta 6 piezas). Los mismos productos y precios que `etiqueta:`. Si el dinero no llega, vale (para preguntar cuánto falta).',
  list: () => ['pelota=4.50:5e', 'libro=12:10e+5e', 'helado=2.20:1e+1e+50c', 'mochila=18:10e+5e'], names: () => 'Un producto y el dinero para pagarlo',
  render(params) { const [x, d, sobra] = String(params).split(':'); const a = mirar('pago', params, x); if (sobra !== undefined) fallo('pago', params, 'es producto=precio:dinero'); const { ks } = piezas('pago', params, d, 6); return lamina(640, 330, [producto(a.k, 124, 116, 190), chapa(precio(a.p, a.p !== '_' && centimos(a.p) % 100 > 0), 124, 262, 66, { max: 232 }), rect(262, 20, 370, 288, pinta('#E3F6E4', 6), 28), encaja(ks, 447, 164, 336, 256)]); },
};
const cajero = {
  id: 'cajero',
  help: 'Un cajero automático con lo que pone en la pantalla: `cajero:saldo=85,sacar=20` (de 1 a 3 líneas palabra=euros; `_` es una interrogación). Con `:20e+10e` al final, los billetes que salen (hasta 4).',
  list: () => ['saldo=85', 'saldo=85,sacar=20,queda=_', 'sacar=70:50e+20e', 'sacar=_:20e+20e+10e'], names: () => 'Cajero automático',
  render(params) {
    const [t, d, sobra] = String(params).split(':'); const l = t.split(',').map((x) => { const [a, p, q] = x.split('='); if (!esRotulo(a) || q !== undefined || !(p === '_' || centimos(p) >= 0)) fallo('cajero', params, `no entiendo «${x}»: es saldo=85`); return [palabra(a), p]; }); if (l.length > 3 || sobra !== undefined) fallo('cajero', params, 'hasta 3 líneas'); const ks = d === undefined ? [] : piezas('cajero', params, d, 4).ks; if (ks.some((k) => !esB(k))) fallo('cajero', params, 'de un cajero salen billetes'); const s = [rect(8, 8, 544, d ? 224 : 300, pinta('#7B8BD0', 7), 26), rect(38, 36, 330, 176, pinta('#17264F', 6), 12), Array.from({ length: 9 }, (_, i) => rect(400 + (i % 3) * 44, 44 + Math.floor(i / 3) * 44, 34, 34, pinta('#fff', 4), 7)), rect(400, 184, 122, 18, { fill: C.tinta }, 6)];
    l.forEach(([a, p], i) => { const y = 124 + (i - (l.length - 1) / 2) * 54; s.push(letra(`${a}:`, 58, y, 40, { ancla: 'i', color: '#BFE3FF', max: 150 }), p === '_' ? hueco(312, y, 80, 46, 38) : letra(euros(centimos(p)), 350, y, 42, { ancla: 'd', color: '#fff' })); }); if (d) s.push(rect(38, 226, 484, 20, { fill: C.tinta }, 8), ks.length ? encaja(ks, 280, 246 + (ks.length > 2 ? 78 : 62), 500, ks.length > 2 ? 150 : 116, 1.2) : ''); else s.push(rect(90, 242, 380, 22, { fill: C.tinta }, 8), rect(60, 280, 440, 8, { fill: '#5C6BB4' }, 4)); return lamina(560, d ? (ks.length > 2 ? 408 : 372) : 316, s);
  },
};

// ---------- Ofertas y comparaciones ----------
const estallido = (x, y, r, c, puntas = 14) => P(`M${Array.from({ length: puntas * 2 }, (_, i) => polar(x, y, i % 2 ? r * 0.84 : r, (i * 180) / puntas).map(n).join(' ')).join('L')}Z`, pinta(c, 7));
const oferta = {
  id: 'oferta',
  help: 'Cartel de oferta: `oferta:2x1:yogur=1.20`, `oferta:3x2:zumo=2` (precio de uno), `oferta:20:zapatillas=40` («−20 %» y el precio de antes), `oferta:mitad:cuaderno=3` («La 2 a mitad de precio»: la segunda unidad), `oferta:lote-3:calcetines=5` («3 por 5 €»).',
  list: () => ['2x1:yogur=1.20', '3x2:zumo=2', '20:zapatillas=40', 'mitad:cuaderno=3', 'lote-3:calcetines=5'], names: () => 'Cartel de oferta',
  render(params) {
    const [t, x, sobra] = String(params).split(':'); const a = mirar('oferta', params, x ?? ''); const lote = /^lote-(\d{1,2})$/.exec(t)?.[1]; const pc = entero(t); const mn = /^([2-9])x([1-8])$/.exec(t); if (sobra !== undefined || !(lote > 1 || (pc >= 5 && pc <= 90) || t === 'mitad' || (mn && mn[1] > mn[2]))) fallo('oferta', params, 'ofertas: 2x1, 3x2, 20 (por ciento), mitad, lote-3'); const p = precio(a.p, a.p !== '_' && centimos(a.p) % 100 > 0);
    const s = [rect(6, 6, 628, 330, pinta('#FFF3D6', 7), 24), producto(a.k, 150, 128, 190), lote ? '' : [chapa(p, 150, 278, 62, { fondo: '#fff', max: 260 })], estallido(446, 172, 164, C.rojo)]; const T = (u, y, z, max = 250) => letra(u, 446, y, z, { color: '#fff', max, peso: 14 });
    if (mn) s.push(T(`${mn[1]} × ${mn[2]}`, 172, 118)); else if (lote) s.push(T(`${lote} por`, 122, 76), T(p, 204, 94, 236)); else if (t === 'mitad') s.push(T('Segunda', 116, 58, 210), T('a mitad', 172, 62, 240), T('de precio', 228, 58, 210)); else s.push(T(`−${pc} %`, 172, 106)); return lamina(640, 342, s);
  },
};
const comparar = {
  id: 'comparar',
  help: 'Dos o tres paquetes de lo mismo (o de cosas distintas) con su precio y una letra: `comparar:6xhuevo=1.80,12xhuevo=3` (hasta 12 en cada uno). Para «¿Cuál sale mejor?».',
  list: () => ['6xhuevo=1.80,12xhuevo=3', '2xyogur=1,4xyogur=1.80,8xyogur=3.20', '1xcuaderno=2,3xcuaderno=5'], names: () => 'Paquetes para comparar',
  render(params) {
    const l = String(params).split(',').map((x) => mirar('comparar', params, x)); const K = l.length; if (K < 2 || K > 3 || l.some((x) => x.n > 12)) fallo('comparar', params, '2 o 3 paquetes, de 1 a 12 cosas'); const T = K === 2 ? 312 : 214; const D = 214; const s = [];
    l.forEach((x, i) => { const cx = 6 + i * (T + 12) + T / 2; s.push(rect(cx - T / 2, 26, T, D, pinta(['#E8F3FF', '#FFF0E0', '#ECFBE8'][i], 6), 20)); let c = 1; let e = 0; for (let q = 1; q <= Math.min(6, x.n); q++) { const f = Math.ceil(x.n / q); const z = Math.min((T - 30) / q, (D - 54) / f); if (z > e) { e = z; c = q; } } e = Math.min(e, 130); const f = Math.ceil(x.n / c); for (let j = 0; j < x.n; j++) { const r = Math.floor(j / c); const en = r === f - 1 ? x.n - r * c : c; s.push(usa(`P${x.k}`, () => PRODUCTOS[x.k][2](), cx + ((j % c) - (en - 1) / 2) * e, 132 + (r - (f - 1) / 2) * e, (e * 0.88) / 100)); } s.push(chapa(precio(x.p, x.p !== '_' && centimos(x.p) % 100 > 0), cx, 262, 62, { max: T - 8 }), circ(cx, 30, 26, pinta(C.senal, 5, '#fff')), letra('ABC'[i], cx, 30, 38, { color: '#fff' })); }); return lamina(K * (T + 12), 300, s);
  },
};
const trueque = {
  id: 'trueque',
  help: 'Un cambio sin dinero: `trueque:3xmanzana:1xpan` (hasta 6 cosas a cada lado; con las de `etiqueta:`). `trueque:2xhuevo:_` deja el otro lado por descubrir.',
  list: () => ['3xmanzana:1xpan', '1xqueso:4xpera', '2xhuevo:_'], names: () => 'Un trueque',
  render(params) {
    const [a, b, sobra] = String(params).split(':'); if (!b || sobra !== undefined) fallo('trueque', params, 'es 3xmanzana:1xpan'); const s = []; [a, b].forEach((x, i) => { const cx = i ? 498 : 142; s.push(elip(cx, 212, 136, 26, { fill: '#EADFC8' })); if (x === '_') { s.push(hueco(cx, 120, 150, 150, 110)); return; } const q = mirar('trueque', params, x, false); if (q.n > 6 || q.p) fallo('trueque', params, 'hasta 6 cosas a cada lado, sin precio'); const c = q.n > 4 ? 3 : q.n > 1 ? 2 : 1; const e = q.n === 1 ? 170 : q.n === 2 ? 128 : q.n > 4 ? 90 : 104; const f = Math.ceil(q.n / c); for (let j = 0; j < q.n; j++) { const r = Math.floor(j / c); const en = r === f - 1 ? q.n - r * c : c; s.push(usa(`P${q.k}`, () => PRODUCTOS[q.k][2](), cx + ((j % c) - (en - 1) / 2) * e, 214 - (r + 0.5) * e, (e * 0.94) / 100)); } });
    s.push(P('M290 104h60m-20-20l22 20l-22 20M350 160h-60m20-20l-22 20l22 20', pinta('none', 11, C.senal))); return lamina(640, 244, s);
  },
};

// ---------- Ahorro y presupuesto ----------
const ahorro = {
  id: 'ahorro',
  help: 'Gráfica de lo que hay en la hucha cada semana: `ahorro:5,10,15,20:meta=40` (de 2 a 8 cantidades en euros, hasta 200; `_` es una barra por descubrir). Detrás: `:meta=40` (raya roja), `:para=patinete` (lo que se quiere comprar, con dibujo) y `:mes` o `:dia` en vez de semana. La escala se elige sola.',
  list: () => ['5,10,15,20:meta=40', '3,6,9,12,_', '10,20,25,40:mes:meta=50:para=patinete', '2,4,3,7,9:dia'], names: () => 'Gráfica de ahorro',
  render(params) {
    const [d, ...ops] = String(params).split(':'); const v = d.split(',').map((x) => (x === '_' ? null : entero(x))); let meta; let para; let uni = 'Semana'; for (const q of ops) { const [a, b] = q.split('='); if (a === 'meta' && entero(b) > 0) meta = entero(b); else if (a === 'para' && Object.hasOwn(PRODUCTOS, b)) para = b; else if (q === 'mes') uni = 'Mes'; else if (q === 'dia') uni = 'Día'; else fallo('ahorro', params, `no entiendo «${q}»: meta=40, para=patinete, mes o dia`); }
    const K = v.length; const max = Math.max(...v.filter((x) => x !== null), meta ?? 0); if (K < 2 || K > 8 || v.some((x) => x !== null && !(x >= 0 && x <= 200)) || !(max > 0 && max <= 200)) fallo('ahorro', params, 'de 2 a 8 cantidades, de 0 a 200'); const paso = [1, 2, 5, 10, 20, 25, 50].find((p) => max / p <= 6); const top = Math.ceil(max / paso) * paso; const H = 230; const x0 = 92; const W = para ? 440 : 536; const T = W / K; const Y = (q) => 22 + H - (q / top) * H; const s = [];
    for (let q = 0; q <= top; q += paso) s.push(linea(x0, Y(q), x0 + W, Y(q), 3, '#C9CEE6'), letra(`${q} €`, x0 - 12, Y(q), 30, { ancla: 'd' })); v.forEach((q, i) => { const x = x0 + (i + 0.5) * T; const b = Math.min(62, T * 0.62); s.push(q === null ? hueco(x, Y(0) - 48, b, 84, 44) : q ? rect(x - b / 2, Y(q), b, Y(0) - Y(q), pinta(C.verde, 5), 3) : '', letra(String(i + 1), x, Y(0) + 28, 34)); });
    if (meta) s.push(linea(x0, Y(meta), x0 + W + (para ? 16 : 0), Y(meta), 6, C.rojo, { strokeDasharray: '14 12' })); if (para) s.push(producto(para, x0 + W + 62, Math.max(58, Y(meta ?? top)), 100)); s.push(P(`M${x0} 12V${n(Y(0))}H${x0 + W}`, pinta('none', 6)), letra(uni, x0 + W / 2, Y(0) + 66, 34)); return lamina(640, H + 112, s);
  },
};
const presupuesto = {
  id: 'presupuesto',
  help: 'Cuentas de un plan: `presupuesto:fiesta=50:globo=8,tarta=15,regalo=12` (título y dinero que hay; de 2 a 5 gastos con dibujo o con palabras). La última línea dice lo que queda, calculado solo; `:queda=_` lo tapa y `:queda=no` lo quita. Si se gasta más de lo que hay, solo vale con `:queda=_` o `:queda=no`.',
  list: () => ['fiesta=50:globo=8,tarta=15,regalo=12', 'excursion=30:autobus=12,entrada=6,bocadillo=4:queda=_', 'huerto=20:planta=9,pala=7.50,semillas=2:queda=no'], names: () => 'Presupuesto',
  render(params) {
    const [t, g, q, sobra] = String(params).split(':'); const [nom, hay, z] = t.split('='); const l = (g ?? '').split(',').map((x) => { const [a, p, y] = x.split('='); if (!esRotulo(a) || y !== undefined || !(p === '_' || centimos(p) > 0)) fallo('presupuesto', params, `no entiendo «${x}»: es tarta=15`); return [a, p]; }); const tiene = centimos(hay); if (!esRotulo(nom) || !(tiene > 0) || z !== undefined || sobra !== undefined || l.length < 2 || l.length > 5 || (q !== undefined && !['queda=_', 'queda=no'].includes(q))) fallo('presupuesto', params, 'es titulo=50:gasto=8,gasto=15[:queda=_|no]');
    const gasto = l.reduce((s, x) => s + (x[1] === '_' ? 0 : centimos(x[1])), 0); if (q === undefined && (gasto > tiene || l.some((x) => x[1] === '_'))) fallo('presupuesto', params, 'no se puede calcular lo que queda: usa :queda=_ o :queda=no'); const dos = [hay, ...l.map((x) => x[1])].some((x) => x !== '_' && centimos(x) % 100); const A = 54; const W = 560; const H = 88 + l.length * A + (q === 'queda=no' ? 10 : 68); const s = [rect(5, 5, W - 10, H - 10, pinta('#fff', 7), 18), P(`M5 72V23A18 18 0 0 1 23 5H${W - 23}A18 18 0 0 1 ${W - 5} 23V72Z`, pinta(C.verdeOsc, 7)), letra(palabra(nom), 28, 40, 40, { ancla: 'i', color: '#fff', max: 250 }), letra(`Hay ${euros(tiene, dos)}`, W - 28, 40, 40, { ancla: 'd', color: '#fff' })];
    l.forEach(([a, p], i) => { const y = 80 + (i + 0.5) * A; const d = Object.hasOwn(PRODUCTOS, a); if (d) s.push(producto(a, 52, y, 46)); else s.push(circ(52, y, 8, { fill: C.verdeOsc })); s.push(letra(d ? palabra(nombreDe(a)) : palabra(a), 90, y, 38, { ancla: 'i', max: 270 }), p === '_' ? hueco(W - 70, y, 70, 44, 36) : letra(euros(centimos(p), dos), W - 28, y, 38, { ancla: 'd' })); });
    if (q !== 'queda=no') { const y = 84 + l.length * A + 30; s.push(linea(26, y - 28, W - 26, y - 28, 4, C.grisOsc), letra('Queda', 28, y, 42, { ancla: 'i', peso: 16 }), q ? hueco(W - 82, y, 106, 46, 38) : letra(euros(tiene - gasto, dos), W - 28, y, 42, { ancla: 'd', peso: 16 })); } return lamina(W, H, s);
  },
};
const bascula = {
  id: 'bascula',
  help: 'La báscula de la frutería: `bascula:manzana=1.80:2` (producto, precio del kilo y kilos: 1, 1.5, 0.5…). El importe se calcula solo; con `:_` detrás, se tapa.',
  list: () => ['manzana=1.80:2', 'naranja=1.20:1.5:_', 'queso=12:0.5'], names: () => 'Báscula con el precio del kilo',
  render(params) {
    const [x, k, t, sobra] = String(params).split(':'); const a = mirar('bascula', params, x); if (a.p === '_' || !/^\d{1,2}(\.\d{1,3})?$/.test(k ?? '') || !(Number(k) > 0) || (t !== undefined && t !== '_') || sobra !== undefined) fallo('bascula', params, 'es producto=precio:kilos[:_]'); const imp = Math.round(centimos(a.p) * Number(k) * 1000) / 1000; if (!Number.isInteger(imp)) fallo('bascula', params, 'el importe no sale en céntimos justos'); const c = [['Kilos', k.replace('.', ',')], ['€ el kilo', euros(centimos(a.p), true).replace(' €', '')], ['Total', t ? '_' : euros(imp, true)]];
    return lamina(600, 372, [[-1, 0, 1].map((i) => producto(a.k, 300 + i * 94, 64, 104)), rect(110, 112, 380, 24, pinta(C.gris, 6), 10), P('M270 136H330V168H270Z', pinta(C.gris, 6)), P('M40 168H560L592 362H8Z', pinta('#4E6FD0', 7)), c.map(([r, v], i) => { const cx = 122 + i * 178; return [letra(r, cx, 200, 34, { color: '#fff' }), rect(cx - 82, 226, 164, 92, pinta('#17264F', 5), 10), v === '_' ? hueco(cx, 272, 100, 62, 52) : letra(v, cx, 272, 52, { color: '#9CF5C9', max: 134 })]; })]);
  },
};

// ---------- Dinero de otros tiempos ----------
const disco = (r, a, b) => [circ(0, 0, r, pinta(a, 7)), circ(0, 0, r - 18, pinta(b, 4))];
const ANTES = {
  concha: ['Conchas', () => [[120, 200, -20], [260, 140, 12], [300, 270, 30], [150, 320, 8]].map(([x, y, g]) => mover([P('M0-56C40-56 52-16 44 20C36 50 16 58 0 58C-16 58-36 50-44 20C-52-16-40-56 0-56Z', pinta('#F8E3C4', 6)), P('M0-38C10-10 10 14 0 42C-10 14-10-10 0-38Z', pinta(C.marronOsc, 4)), P('M-12-20h8M-13-4h7M-12 12h8M4-20h8M6-4h7M4 12h8', pinta('none', 4))], x, y, 1.1, g))],
  sal: ['Sal', () => [P('M40 330C60 240 150 90 210 90C270 90 350 240 380 330Q210 366 40 330Z', pinta('#fff', 7)), P('M130 250l14 8M200 160l12 10M260 240l-14 10M180 300l14-6M300 300l-12-8M160 200l10-8M230 290l6 12', pinta('none', 6, '#AEB9D8')), mover([P('M-14-66H14V60Q0 76-14 60Z', pinta(C.marron, 6))], 336, 176, 1.1, 38)]],
  cacao: ['Granos de cacao', () => [[110, 140, 20], [220, 110, -30], [320, 160, 50], [150, 250, -10], [262, 240, 70], [340, 290, 0], [210, 330, 30]].map(([x, y, g]) => mover([elip(0, 0, 34, 50, pinta('#8A5230', 6)), P('M4-34Q-12 0 4 34', pinta('none', 5, '#5B321B'))], x, y, 1, g))],
  plata: ['Moneda antigua de plata', () => mover([P('M-8-160C70-166 156-110 160-10C166 84 90 164-4 160C-100 158-164 92-160-6C-156-96-90-156-8-160Z', pinta('#D3D8E6', 7)), circ(-2, 0, 128, { ...pinta('none', 6, '#8F97B5'), strokeDasharray: '1 15' }), P('M-34 92C-34 60-54 50-54 4C-54-50-20-74 14-74C44-74 60-50 60-24L78 10L60 16C62 44 50 52 24 50V92Z', pinta('#F1F3FA', 6)), [[-66, 4, 0], [-62, -24, 20], [-48, -49, 42], [-26, -68, 62], [2, -77, 84], [30, -72, 108]].map(([x, y, a]) => mover(elip(0, 0, 8, 16, pinta(C.verde, 4)), x, y, 1, a))], 210, 210)],
  buho: ['Moneda griega antigua', () => mover([P('M0-158C90-162 160-90 158 6C156 100 84 160-8 158C-100 154-160 84-158-8C-154-100-90-154 0-158Z', pinta('#D3D8E6', 7)), P('M-56-60Q-60-96-30-86H34Q62-96 58-60C74 10 40 100 0 104C-40 100-74 10-56-60Z', pinta('#F1F3FA', 6)), circ(-26, -40, 24, pinta('#fff', 6)), circ(26, -40, 24, pinta('#fff', 6)), circ(-26, -40, 8, { fill: C.tinta }), circ(26, -40, 8, { fill: C.tinta }), P('M-8-18H8L0 0Z', pinta(C.dorado, 5)), P('M-28 24q9 12 18 0M10 24q9 12 18 0M-9 48q9 12 18 0M-14 104v14M14 104v14', pinta('none', 6))], 210, 210)],
  agujero: ['Moneda con un agujero cuadrado', () => mover([circ(0, 0, 156, pinta('#C98B4E', 7)), circ(0, 0, 132, pinta('#DBA368', 5)), rect(-42, -42, 84, 84, pinta('#fff', 7)), P('M-22-104H22M0-120V-66M-22-72H22M-22 72H22M-18 92H18M0 72V118M-26 116H26M-108-20V20M-88-20V20M-108 0H-66M72-20H112V20H72ZM72 0H112', pinta('none', 8, '#74452A'))], 210, 210)],
  peseta: ['Una moneda de peseta', () => mover([disco(152, '#D9A441', '#EFC46A'), letra('1', 0, -34, 150, { peso: 15 }), letra('PESETA', 0, 74, 52, { peso: 15 })], 210, 210)],
  duro: ['Una moneda de cinco pesetas', () => mover([disco(152, '#C9CFDF', '#E6E9F3'), letra('5', 0, -34, 150, { peso: 15 }), letra('PTAS', 0, 74, 56, { peso: 15 })], 210, 210)],
  'veinticinco': ['Una moneda de 25 pesetas', () => mover([disco(152, '#D9A441', '#EFC46A'), circ(0, 0, 36, pinta('#fff', 7)), letra('25', 0, -84, 62, { peso: 15 }), letra('PESETAS', 0, 84, 42, { peso: 15 })], 210, 210)],
  oro: ['Una moneda de oro', () => mover([disco(152, '#E9A92C', '#FFD55C'), P('M-70 40L-84-44L-40-8L0-70L40-8L84-44L70 40Z', pinta('#FFF0B8', 6)), rect(-70, 48, 140, 22, pinta('#FFF0B8', 6), 5)], 210, 210)],
};
const antiguo = {
  id: 'dinero-antiguo',
  help: `Con qué se ha pagado en otros tiempos: \`dinero-antiguo:<cual>\`. Hay: ${lista(ANTES)}. \`agujero\` es una moneda china; \`plata\`, un denario romano; \`buho\`, de la antigua Atenas. Dibujos sencillos, no copias. En el \`alt\`, lo que se ve («Una moneda con un búho»), sin decir de dónde es si se pregunta.`,
  list: () => Object.keys(ANTES), names: (p) => ANTES[p]?.[0],
  render(params) { if (!Object.hasOwn(ANTES, params)) fallo('dinero-antiguo', params, `hay: ${lista(ANTES)}`); return lamina(420, 420, ANTES[params][1]()); },
};
export const familias = [etiqueta, escaparate, carta, tique, listaCompra, dineroEn, pilas, pago, cajero, oferta, comparar, trueque, ahorro, presupuesto, bascula, antiguo];
