// Lápiz común de las familias de matemáticas y de los diagramas: colores, formas, letras y flechas. Sin paquetes.
import { LETRAS } from './_letras.mjs';

export const C = {
  tinta: '#1D1747', blanco: '#FFFFFF', papel: '#F4F6FF', crema: '#FFF3D6', gris: '#C5CADF', grisOsc: '#7C82A3', negro: '#1E1B3A',
  rojo: '#F0524B', rojoOsc: '#C22F3A', naranja: '#FB8C3A', amarillo: '#FFD03A', dorado: '#E9A92C', verde: '#4DBB5A', verdeOsc: '#2B8A46',
  lima: '#B4E06A', azul: '#3D83F5', azulOsc: '#2457B8', celeste: '#9BD8FF', agua: '#5CC3F2', morado: '#8A5CF0', lila: '#CDB8FF',
  rosa: '#FF82B2', rosaClaro: '#FFC4D8', marron: '#A3683C', marronOsc: '#74452A', piel: '#F7C79C', pielOsc: '#E09E6D', hueso: '#FFF6E2', senal: '#E3145B',
};
export const VIVOS = [C.azul, C.naranja, C.verde, C.rosa, C.morado, C.amarillo, C.rojo, C.agua];

export const n = (v) => String(Math.round(v * 10) / 10);
export const RAD = Math.PI / 180;
/** Punto a `r` de (cx, cy) con el ángulo contado como en un reloj: 0 arriba, 90 a la derecha. */
export const polar = (cx, cy, r, grados) => [cx + r * Math.sin(grados * RAD), cy - r * Math.cos(grados * RAD)];

const attrs = (o = {}) => Object.entries(o).filter(([, v]) => v !== undefined && v !== null)
  .map(([k, v]) => ` ${k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}="${typeof v === 'number' ? Math.round(v * 100) / 100 : v}"`).join('');
/** Relleno y borde: el trazo de tinta redondeado que llevan todos los dibujos. */
export const pinta = (fill = 'none', ancho = 5, stroke = C.tinta) => (ancho
  ? { fill, stroke, strokeWidth: ancho, strokeLinejoin: 'round', strokeLinecap: 'round' } : { fill });

const ORDEN = Object.keys(LETRAS);
export function svg(w, h, cuerpo) {
  const dentro = [cuerpo].flat(9).join('');
  // Cada letra se define una vez y se repite con <use>: un calendario baja a la tercera parte.
  const letras = [...new Set([...dentro.matchAll(/href="#t(\d+)"/g)].map((m) => Number(m[1])))].sort((a, b) => a - b);
  const defs = letras.length ? `<defs>${letras.map((i) => `<path id="t${i}" d="${LETRAS[ORDEN[i]][1]}"/>`).join('')}</defs>` : '';
  return { w: Math.round(w), h: Math.round(h), svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(w)} ${n(h)}" width="${n(w)}" height="${n(h)}">${defs}${dentro}</svg>` };
}
export const P = (d, o) => `<path d="${d}"${attrs(o)}/>`;
export const circ = (x, y, r, o) => `<circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}"${attrs(o)}/>`;
export const elip = (x, y, rx, ry, o) => `<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}"${attrs(o)}/>`;
export const rect = (x, y, w, h, o, r = 0) => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"${r ? ` rx="${n(r)}"` : ''}${attrs(o)}/>`;
export const linea = (x1, y1, x2, y2, ancho = 5, color = C.tinta, o = {}) => P(`M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}`, { ...pinta('none', ancho, color), ...o });
export const camino = (pts, cerrado = true) => `M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}${cerrado ? 'Z' : ''}`;
export const poli = (pts, o) => P(camino(pts), o);
export const g = (cuerpo, o) => `<g${attrs(o)}>${[cuerpo].flat(9).join('')}</g>`;
export const mover = (cuerpo, x, y, escala = 1, giro = 0) => g(cuerpo, { transform: `translate(${n(x)} ${n(y)})${giro ? ` rotate(${n(giro)})` : ''}${escala !== 1 ? ` scale(${Math.round(escala * 1000) / 1000})` : ''}` });
/** Sector circular entre dos ángulos de reloj. La vuelta entera es un círculo. */
export function sector(cx, cy, r, a0, a1, o) {
  if (a1 - a0 >= 359.99) return circ(cx, cy, r, o);
  const [x0, y0] = polar(cx, cy, r, a0); const [x1, y1] = polar(cx, cy, r, a1);
  return P(`M${n(cx)} ${n(cy)}L${n(x0)} ${n(y0)}A${n(r)} ${n(r)} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${n(x1)} ${n(y1)}Z`, o);
}

export function anchoTexto(t, cuerpo) {
  let w = 0;
  for (const c of t) { if (!LETRAS[c]) throw new Error(`No tengo la letra «${c}»`); w += LETRAS[c][0]; }
  return (w * cuerpo) / 100;
}
/** Texto en contornos, centrado en (x, y) por la altura de las mayúsculas. `ancla`: 'c' centro, 'i' izquierda, 'd' derecha. */
export function texto(t, x, y, cuerpo, { color = C.tinta, ancla = 'c', borde, anchoBorde = 8 } = {}) {
  const s = String(t).replace(/-(?=\d)/g, '−');
  let cur = 0; let d = '';
  for (const c of s) {
    if (!LETRAS[c]) throw new Error(`No tengo la letra «${c}»`);
    if (LETRAS[c][1]) d += `<use href="#t${ORDEN.indexOf(c)}"${cur ? ` x="${n(cur)}"` : ''}/>`;
    cur += LETRAS[c][0];
  }
  const k = cuerpo / 100;
  const x0 = x - (ancla === 'c' ? (cur * k) / 2 : ancla === 'd' ? cur * k : 0);
  const tr = `translate(${n(x0)} ${n(y + 35 * k)}) scale(${Math.round(k * 1000) / 1000})`;
  return (borde ? g(d, { transform: tr, fill: borde, stroke: borde, strokeWidth: (anchoBorde * 2) / k, strokeLinejoin: 'round' }) : '') + g(d, { transform: tr, fill: color });
}

/** Flecha que señala un punto. `desde`: ángulo de reloj por el que llega (0 = viene de arriba). Con `letra`, lleva una chapa en la cola. */
export function flecha(x, y, desde = 45, largo = 90, letra = '') {
  const pts = [[0, 0], [21, -30], [8, -27], [8, -largo], [-8, -largo], [-8, -27], [-21, -30]];
  const d = camino(pts);
  const o = { strokeLinejoin: 'round', strokeLinecap: 'round' };
  const [lx, ly] = polar(x, y, largo + (letra ? 14 : 0), desde);
  return mover([P(d, { ...o, fill: '#fff', stroke: '#fff', strokeWidth: 16 }), P(d, { ...o, fill: C.senal, stroke: C.senal, strokeWidth: 5 })], x, y, 1, desde)
    + (letra ? circ(lx, ly, 27, { fill: C.senal, stroke: '#fff', strokeWidth: 5 }) + texto(letra, lx, ly, 38, { color: '#fff' }) : '');
}

export const azar = (semilla) => { // siempre la misma serie para la misma semilla
  let s = (semilla * 2654435761 + 1013904223) >>> 0;
  return () => { s = (Math.imul(s ^ (s >>> 15), 2246822519) + 0x9E3779B9) >>> 0; return ((s ^ (s >>> 13)) >>> 0) / 4294967296; };
};

export const fallo = (familia, params, motivo) => { throw new Error(`${familia}:${params} no vale: ${motivo}`); };
export const entero = (t) => (/^-?\d{1,6}$/.test(t ?? '') ? Number(t) : NaN);
export const lista = (o) => Object.keys(o).join(', ');

const cola = (x, y, a, largo, letra) => polar(x, y, largo + (letra ? 14 : 0), a);
/** Distancia de un punto a la flecha que va de `a` a `b`. */
const aFlecha = ([px, py], [ax, ay], [bx, by]) => {
  const t = Math.min(1, Math.max(0, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
  return Math.hypot(px - ax - t * (bx - ax), py - ay - t * (by - ay));
};
/** Alarga o gira un poco las flechas para que ninguna letra tape otra flecha ni otra letra. Null si no hay manera. */
function separa(partes, puestas = []) {
  if (puestas.length === partes.length) return puestas;
  const [, x, y, a, l = 90] = partes[puestas.length];
  for (const g of [0, 14, -14, 28, -28, 42, -42]) for (const e of [0, 45, 90, -15]) {
    const f = [x, y, a + g, l + e], c = cola(...f, true);
    if (partes.some((p) => p[1] !== x && Math.hypot(c[0] - p[1], c[1] - p[2]) < 44)) continue;
    if (puestas.some((p) => { const d = cola(...p, true); return aFlecha(c, d, p) < 42 || aFlecha(d, c, f) < 42 || Math.hypot(c[0] - d[0], c[1] - d[1]) < 58; })) continue;
    const todas = separa(partes, [...puestas, f]);
    if (todas) return todas;
  }
  return null;
}

/**
 * Diagrama con partes señaladas. `partes` = { raiz: ['raíz', x, y, desde, largo?] }: punta de la flecha y ángulo por el que llega.
 * `familia:parte` pone una flecha; `familia:una+otra+…` pone flechas con las letras A, B, C… en ese orden; `familia:entero` no señala nada.
 */
export function diagrama({ id, w = 480, h = 400, partes, dibuja, nombre, extra = '' }) {
  return {
    id,
    help: `\`${id}:<parte>\` con una flecha, \`${id}:<parte>+<parte>…\` (2 a 5) con flechas A, B, C… en ese orden, o \`${id}:entero\` sin flechas. Partes: ${lista(partes)}.${extra ? ` ${extra}` : ''}`,
    list: () => ['entero', ...Object.keys(partes)],
    names: (p) => (p === 'entero' ? nombre : p.split('+').map((k) => partes[k]?.[0]).join(', ')),
    render(params) {
      if (params === 'entero') return svg(w, h, dibuja([]));
      const ks = String(params).split('+');
      for (const k of ks) if (!Object.hasOwn(partes, k)) fallo(id, params, `no hay ninguna parte «${k}». Hay: ${lista(partes)}`);
      if (ks.length > 5 || new Set(ks).size !== ks.length) fallo(id, params, 'de 1 a 5 partes, sin repetir');
      const letra = ks.length > 1; const fl = letra ? separa(ks.map((k) => partes[k])) : [partes[ks[0]].slice(1)];
      if (!fl) fallo(id, params, 'esas partes están tan juntas que las letras se pisan; elige otras');
      // Si una flecha se sale del dibujo, el lienzo crece por ese lado.
      const colas = fl.map(([x, y, a, l = 90]) => cola(x, y, a, l, letra)); const m = letra ? 33 : 17;
      const [iz, ar] = [0, 1].map((e) => Math.max(0, ...colas.map((c) => m - c[e]))); const [de, ab] = [w, h].map((t, e) => Math.max(0, ...colas.map((c) => c[e] + m - t)));
      return svg(w + iz + de, h + ar + ab, mover([dibuja(ks), fl.map(([x, y, a, l], i) => flecha(x, y, a, l, letra ? 'ABCDE'[i] : ''))], iz, ar));
    },
  };
}
