// Planeta Tictac: relojes de todas clases con la hora que se pida, cronómetros, la línea del día y relojes antiguos.
import { C, P, circ, elip, entero, fallo, linea, lista, mover, n, pinta, polar, poli, rect } from './_trazo.mjs';
import { ancho, esRotulo, hhmm, hora, hueco, lamina, letra, palabra, usa } from './_fino.mjs';
import { cifra } from './reloj.mjs';

const ROMANOS = ['I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const COLOR = { rojo: C.rojo, azul: C.azul, verde: C.verde, morado: C.morado, naranja: C.naranja, rosa: C.rosa, amarillo: C.amarillo, gris: C.gris, marron: C.marron };
const linea0 = (d, w, c, o) => P(d, { ...pinta('none', w, c), ...o });
/** Las rayas de los minutos o de las horas: un solo círculo a trozos. */
const rayas = (r, largo, cuantas, grosor, color) => { const c = 2 * Math.PI * r; return circ(0, 0, r, { fill: 'none', stroke: color, strokeWidth: largo, strokeLinecap: 'butt', strokeDasharray: `${grosor} ${Math.round((c / cuantas - grosor) * 1000) / 1000}`, strokeDashoffset: grosor / 2 }); };
const aguja = (giro, largo, w, color) => mover([linea0(`M0 14V${-largo}`, w + 7, C.tinta), linea0(`M0 14V${-largo}`, w, color)], 0, 0, 1, giro);

const NUMEROS = ['romanos', 'rayas', 'cuatro', 'vacio']; const OPC = 'romanos, rayas (sin números), cuatro (solo 12, 3, 6 y 9), vacio (ni números ni rayas), sin-corta o sin-larga (falta una aguja), sin-agujas, negras (las dos agujas del mismo color), seg=20 (segundero), tapa=3 o tapa=3-7 (números tapados con «?»)';
/** Lee `rayas+negras+seg=20+rosa`. */
function opciones(id, params, t) {
  const o = { num: 'numeros', tapa: [] };
  for (const x of t ? t.split('+') : []) {
    if (NUMEROS.includes(x)) o.num = x; else if (['sin-corta', 'sin-larga', 'sin-agujas', 'negras'].includes(x)) o[x] = true; else if (Object.hasOwn(COLOR, x)) o.color = COLOR[x];
    else if (/^seg=[0-5]?\d$/.test(x)) o.seg = Number(x.slice(4)); else if (/^tapa=\d+(-\d+){0,2}$/.test(x) && x.slice(5).split('-').every((v) => v >= 1 && v <= 12)) o.tapa = x.slice(5).split('-').map(Number);
    else fallo(id, params, `no existe la opción «${x}»; hay: ${OPC} y un color (${lista(COLOR)})`);
  }
  return o;
}
/** Esfera de radio 150 centrada en (0, 0), sin caja. La aguja corta, roja; la larga, azul; la corta avanza con los minutos. */
export const esfera = (h, m, o = {}) => [cara(o), agujas(h, m, o)];
function cara(o) {
  const s = [circ(0, 0, 150, pinta('#fff', 6))]; const num = o.num ?? 'numeros'; const sin = num === 'rayas' || num === 'vacio';
  if (num !== 'vacio') s.push(rayas(139, 10, 60, 2.5, C.grisOsc), rayas(num === 'rayas' ? 130 : 136, num === 'rayas' ? 28 : 16, 12, num === 'rayas' ? 9 : 6, C.tinta));
  if (!sin) for (let i = 1; i <= 12; i++) {
    if (num === 'cuatro' && i % 3) continue; const [x, y] = polar(0, 0, num === 'romanos' ? 106 : num === 'cuatro' ? 112 : 109, i * 30);
    if (o.tapa?.includes(i)) s.push(circ(x, y, 21, pinta('#FFE4EE', 3, C.senal)), letra('?', x, y, 32, { color: C.senal, peso: 15 }));
    else if (num === 'romanos') s.push(mover(letra(ROMANOS[i - 1], 0, 0, 31), x, y, 1, i > 3 && i < 9 ? i * 30 + 180 : i * 30));
    else s.push(letra(String(i), x, y, num === 'cuatro' ? 42 : 38, { peso: 15 }));
  }
  return s;
}
function agujas(h, m, o) {
  const s = []; const sin = o.num === 'rayas' || o.num === 'vacio'; const lar = sin ? 108 : 86; const cor = sin ? 66 : 52;
  if (!o['sin-agujas'] && !o['sin-larga']) s.push(aguja(m * 6 + (o.seg ? o.seg / 10 : 0), lar, 8, o.negras ? '#4A4672' : C.azul));
  if (!o['sin-agujas'] && !o['sin-corta']) s.push(aguja((h % 12) * 30 + m / 2, cor, 14, o.negras ? '#4A4672' : C.rojo));
  if (o.seg !== undefined) s.push(mover(linea0('M0 26V-124', 4, C.verdeOsc), 0, 0, 1, o.seg * 6), circ(0, 0, 12, { fill: C.verdeOsc })); else if (!o['sin-agujas']) s.push(circ(0, 0, 12, { fill: C.tinta })); else s.push(circ(0, 0, 8, { fill: C.tinta }));
  return s;
}

// ---------- Relojes de agujas ----------
const CAJAS = {
  pared: ['Reloj de pared', C.amarillo, (c, e) => [376, 376, [circ(188, 188, 180, pinta(c, 7)), mover(e, 188, 188, 1.02)]]],
  cocina: ['Reloj de cocina', C.verde, (c, e) => [400, 400, [rect(8, 8, 384, 384, pinta(c, 7), 70), mover(e, 200, 200, 1.12), linea0('M34 40v30M46 40v30M40 70v26M34 60q6 12 12 0M354 40q-12 16 0 30v26', 5, '#fff')]]],
  pulsera: ['Reloj de pulsera', C.azul, (c, e) => [372, 430, [P('M84 110L104 4H258L278 110V320L258 426H104L84 320Z', pinta(c, 7)), linea0('M110 30H252M110 400H252', 5, '#fff'), rect(346, 193, 20, 44, pinta(C.gris, 6), 7), circ(181, 215, 172, pinta(C.gris, 7)), mover(e, 181, 215, 0.98)]]],
  estacion: ['Reloj de estación', C.azulOsc, (c, e) => [470, 372, [rect(6, 40, 24, 292, pinta(c, 6), 6), P('M30 78H130V104H30ZM30 268H130V294H30Z', pinta(c, 6)), circ(288, 186, 176, pinta(c, 7)), mover(e, 288, 186, 1.02)]]],
  despertador: ['Despertador', C.rojo, (c, e) => [400, 410, [linea0('M92 340L62 392M308 340L338 392', 20), P('M40 118A74 74 0 0 1 150 38ZM360 118A74 74 0 0 0 250 38Z', pinta(C.amarillo, 7)), linea0('M200 50V24', 12), rect(172, 8, 56, 18, pinta(C.gris, 6), 8), circ(200, 218, 172, pinta(c, 7)), mover(e, 200, 218, 0.97)]]],
  torre: ['Reloj de torre', '#E9B384', (c, e) => [470, 410, [P('M75 118L235 6L395 118Z', pinta(C.rojoOsc, 7)), rect(92, 118, 286, 286, pinta(c, 7)), linea0('M92 180h34M92 250h22M92 330h34M378 160h-30M378 240h-20M378 340h-34M92 372H378', 5, '#B97F50'), rect(70, 108, 330, 22, pinta('#F6D7B4', 6), 4), mover(e, 235, 262, 0.86)]]],
  bolsillo: ['Reloj de bolsillo', C.dorado, (c, e) => [380, 430, [linea0('M214 18C270-10 330 30 372 14', 9, C.dorado), circ(190, 32, 22, pinta('none', 10, C.dorado)), rect(168, 44, 44, 34, pinta(c, 6), 6), circ(190, 246, 176, pinta(c, 7)), mover(e, 190, 246, 1.02)]]],
  cuco: ['Reloj de cuco', C.marron, (c, e) => [500, 440, [linea0('M208 360V404M292 360V392', 5), elip(208, 410, 13, 22, pinta(C.marronOsc, 5)), elip(292, 398, 13, 22, pinta(C.marronOsc, 5)), P('M96 150H404V370H96Z', pinta(c, 7)), P('M250 6L484 178L462 204L250 52L38 204L16 178Z', pinta(C.verdeOsc, 7)), mover(e, 250, 236, 0.86), P('M222 112V82Q250 54 278 82V112Z', pinta(C.negro, 5)), P('M234 108q-4-24 17-24q18 0 16 24Z', pinta(C.amarillo, 4)), P('M264 92l18 5l-17 6Z', pinta(C.naranja, 3)), circ(254, 95, 3.5, { fill: C.tinta })]]],
  pendulo: ['Reloj de péndulo', C.marron, (c, e) => [470, 430, [P('M136 6Q235-20 334 6L350 424H120Z', pinta(c, 7)), rect(182, 296, 106, 112, pinta('#FCEFD9', 6), 8), linea0('M235 296L258 366', 7, C.dorado), circ(261, 376, 19, pinta(C.dorado, 5)), mover(e, 235, 152, 0.84)]]],
};
const relojEn = {
  id: 'reloj-en',
  help: `\`reloj-en:<caja>:H:MM\` (de 1:00 a 12:59) y, si hace falta, \`:opciones\` unidas con \`+\`. Cajas: ${lista(CAJAS)}. Opciones: ${OPC}, y el color de la caja (${lista(COLOR)}). Ej.: \`reloj-en:pulsera:8:20:romanos+rosa\`, \`reloj-en:pared:4:45:rayas+negras\`. La aguja corta (roja) avanza con los minutos, como en un reloj de verdad.`,
  list: () => ['pared:3:00', 'pared:4:45', 'pared:8:20:rayas', 'pared:6:30:cuatro+azul', 'pared:7:10:romanos+rojo', 'pared:2:35:vacio+verde', 'pared:9:40:negras+rayas+morado', 'pared:5:00:sin-corta', 'pared:10:00:sin-larga', 'pared:12:00:tapa=4', 'pared:12:00:sin-agujas+tapa=3-8', 'pared:1:15:seg=40+naranja', 'cocina:1:30', 'cocina:11:50:rayas+naranja', 'pulsera:8:20', 'pulsera:12:55:romanos+rosa', 'estacion:9:05', 'estacion:7:42:rayas', 'despertador:7:30', 'despertador:6:45:verde', 'torre:12:00:romanos', 'torre:5:15', 'bolsillo:10:10:romanos', 'cuco:4:00', 'cuco:8:30:romanos', 'pendulo:2:50'],
  names: (p) => CAJAS[p.split(':')[0]]?.[0],
  render(params) {
    const [caja, hh, mm, op, sobra] = String(params).split(':'); const t = hora(`${hh}:${mm}`, 12);
    if (!Object.hasOwn(CAJAS, caja)) fallo('reloj-en', params, `cajas: ${lista(CAJAS)}`); if (!t || t.h < 1 || sobra !== undefined) fallo('reloj-en', params, 'es caja:H:MM[:opciones], de 1:00 a 12:59');
    const o = opciones('reloj-en', params, op); const [, color, dibuja] = CAJAS[caja];
    return lamina(...dibuja(o.color ?? color, esfera(t.h, t.m, o)));
  },
};

// ---------- Relojes digitales ----------
const VERDE = '#38E2B0';
/** Cifras de siete segmentos, centradas en (x, y). `_` es un hueco. `alto` 120 = tamaño natural. */
function segmentos(t, x, y, k = 1, color = VERDE) {
  const W = { ':': 42, '.': 26, _: 76, ' ': 30 }; const w = [...t].reduce((q, c) => q + (W[c] ?? 80), 0) - 23; let cur = -w / 2; const s = [];
  for (const c of t) { if (c === ':') s.push(circ(cur + 9, -22, 8, { fill: color }), circ(cur + 9, 22, 8, { fill: color })); else if (c === '.') s.push(circ(cur + 1, 58, 9, { fill: color })); else if (c === '_') s.push(rect(cur - 6, -66, 66, 132, { ...pinta('none', 4, '#FF82B2'), strokeDasharray: '8 10' }, 8), letra('?', cur + 27, 0, 80, { color: '#FF82B2' })); else if (c !== ' ') s.push(cifra(Number(c), cur, -60, color)); cur += W[c] ?? 80; }
  return mover(s, x, y, k);
}
const anchoSeg = (t) => [...t].reduce((q, c) => q + ({ ':': 42, '.': 26, _: 76, ' ': 30 }[c] ?? 80), 0) - 23;
const icono = { sol: (x, y) => [circ(x, y, 13, { fill: C.amarillo }), rayasSol(x, y, 19, 27)], luna: (x, y) => P(`M${x + 6} ${y - 20}a21 21 0 1 0 14 30a18 18 0 0 1-14-30Z`, { fill: '#FFF1B8' }) };
const rayasSol = (x, y, a, b, w = 5, c = C.amarillo) => linea0(Array.from({ length: 8 }, (_, i) => { const [x1, y1] = polar(x, y, a, i * 45); const [x2, y2] = polar(x, y, b, i * 45); return `M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}`; }).join(''), w, c);
const PANTALLAS = {
  mesilla: ['Reloj digital de mesilla', (t, extra) => [470, 270, [linea0('M110 240l-16 20M360 240l16 20', 14), rect(12, 12, 446, 235, pinta(C.morado, 7), 42), rect(40, 40, 390, 179, pinta('#1C2344', 5), 22), segmentos(t, 235, extra ? 150 : 130, Math.min(extra ? 0.82 : 1, 350 / anchoSeg(t))), extra?.(235, 66)]]],
  movil: ['Hora en un móvil', (t, extra) => [360, 380, [rect(20, -60, 320, 520, pinta(C.negro, 7), 40), rect(36, -20, 288, 460, { fill: '#5B7BF0' }, 10), rect(130, 0, 100, 16, { fill: C.negro }, 8), P('M36 380V300Q110 250 180 300T324 280V380Z', { fill: '#3C57C9' }), t.includes('_') ? segmentos(t, 180, 150, 250 / anchoSeg(t), '#fff') : letra(t, 180, 150, 104, { color: '#fff', peso: 11 }), extra?.(180, 62)]]],
  horno: ['Reloj del microondas', (t, extra) => [520, 300, [rect(8, 8, 504, 270, pinta('#DDE2EE', 7), 22), rect(30, 36, 250, 214, pinta('#59607F', 6), 14), linea0('M60 84l40-30M60 120l84-64', 6, '#8C93B4'), rect(300, 36, 192, 96, pinta('#1C2344', 5), 10), segmentos(t, 396, 84, Math.min(0.56, 172 / anchoSeg(t)), '#FFB23E'), [0, 1, 2].map((i) => [0, 1].map((j) => circ(332 + i * 64, 172 + j * 52, 17, pinta('#fff', 5)))), linea0('M50 280v12M470 280v12', 14), extra?.(396, 0)]]],
  coche: ['Reloj del coche', (t) => [520, 280, [P('M10 270V110Q10 20 110 20H410Q510 20 510 110V270Z', pinta('#5A6080', 7)), rect(140, 52, 240, 116, pinta('#1C2344', 6), 16), segmentos(t, 260, 110, Math.min(0.66, 214 / anchoSeg(t)), '#8FD3FF'), circ(74, 116, 34, pinta('#7D84A6', 6)), circ(446, 116, 34, pinta('#7D84A6', 6)), linea0('M74 116v-20M446 116l16-12', 6, '#fff'), linea0('M170 210H350M170 234H350', 10, '#7D84A6')]]],
  pulsera: ['Reloj digital de pulsera', (t, extra) => [420, 330, [P('M120 90L136-10H284L300 90V240L284 340H136L120 240Z', pinta(C.naranja, 7)), rect(26, 60, 368, 210, pinta('#3C4168', 7), 44), rect(52, 86, 316, 158, pinta('#D7E6C9', 5), 16), segmentos(t, 210, extra ? 178 : 165, Math.min(0.9, 286 / anchoSeg(t)) * (extra ? 0.72 : 1), C.tinta), extra?.(210, 110, C.tinta)]]],
  parada: ['Panel de la estación', (t) => [520, 260, [linea0('M120 0V40M400 0V40', 12, C.grisOsc), rect(10, 40, 500, 200, pinta('#20264A', 7), 16), segmentos(t, 260, 140, 0.98, '#FFD03A')]]],
};
const relojDigital = {
  id: 'digital-en',
  help: `\`digital-en:<aparato>:HH:MM\` de 0:00 a 23:59 (\`07:05\` pinta el cero de delante; \`_\` tapa una cifra: \`15:_5\`). Aparatos: ${lista(PANTALLAS)}. Con \`:sol\`, \`:luna\`, \`:am\` o \`:pm\` al final sale esa señal (en mesilla, movil y pulsera), y con \`:seg=SS\`, los segundos (en mesilla, pulsera y parada).`,
  list: () => ['mesilla:7:15', 'mesilla:21:40:luna', 'mesilla:8:05:am', 'movil:16:30', 'movil:9:41:sol', 'movil:1_:20', 'horno:12:45', 'horno:20:05', 'coche:18:10', 'pulsera:10:08', 'pulsera:6:50:pm', 'pulsera:14:59:seg=58', 'parada:23:55', 'parada:0:10', 'parada:15:_5'],
  names: (p) => PANTALLAS[p.split(':')[0]]?.[0],
  render(params) {
    const [ap, hh, mm, op, sobra] = String(params).split(':'); const seg = /^seg=([0-5]\d)$/.exec(op ?? '')?.[1];
    if (!Object.hasOwn(PANTALLAS, ap)) fallo('digital-en', params, `aparatos: ${lista(PANTALLAS)}`);
    if (!/^[\d_]{1,2}$/.test(hh ?? '') || !/^[\d_]{2}$/.test(mm ?? '') || !hora(`${hh.replace(/_/g, '0')}:${mm.replace(/_/g, '0')}`) || sobra !== undefined) fallo('digital-en', params, 'es aparato:HH:MM, de 0:00 a 23:59');
    if (op !== undefined && !(['sol', 'luna', 'am', 'pm'].includes(op) && ['mesilla', 'movil', 'pulsera'].includes(ap)) && !(seg && ['mesilla', 'pulsera', 'parada'].includes(ap))) fallo('digital-en', params, 'ese aparato no tiene esa señal');
    const extra = seg || op === undefined ? undefined : (x, y, c) => (icono[op] ? (c ? [circ(x, y, 26, { fill: '#7C93D6' }), mover(icono[op](0, 0), x, y, 0.8)] : icono[op](x, y + 4)) : letra(op.toUpperCase(), x, y + 4, 34, { color: c ?? '#fff' }));
    const t = `${hh}:${mm}${seg ? `:${seg}` : ''}`; if (seg && ap !== 'pulsera') { const [w, h] = PANTALLAS[ap][1](t); const k = ap === 'parada' ? 460 : 360; return lamina(w, h, PANTALLAS[ap][1]('').at(-1).concat(segmentos(t, w / 2, ap === 'parada' ? 140 : 130, Math.min(1, k / anchoSeg(t)), ap === 'parada' ? '#FFD03A' : VERDE))); }
    return lamina(...PANTALLAS[ap][1](t, extra));
  },
};

// ---------- Varios relojes ----------
const uno = (t, estilo) => {
  if (t === '_') return [circ(0, 0, 150, { ...pinta('#FFE4EE', 6, C.senal), strokeDasharray: '20 18' }), letra('?', 0, 0, 170, { color: C.senal, peso: 14 })];
  if (t.startsWith('d')) return [rect(-150, -82, 300, 164, pinta('#1C2344', 14, C.morado), 26), segmentos(t.slice(1), 0, 0, Math.min(0.82, 260 / anchoSeg(t.slice(1))))];
  const h = hora(t, 23); return [usa('cara', () => cara(estilo), 0, 0), agujas(h.h, h.m, estilo)];
};
const varios = {
  id: 'relojes',
  help: 'De 2 a 4 relojes en fila (4 van de dos en dos): `relojes:H:MM=rotulo,H:MM=rotulo`. Con `d` delante, digital (`d15:30`); `_` es un reloj por descubrir. Delante pueden ir opciones: `relojes:flecha:9:15=empieza,10:00=acaba` (con una flecha entre los dos primeros), y las de `reloj-en` (`flecha+rayas:`). El rótulo es opcional; `_` es un espacio y las tildes corrientes se ponen solas. Ej.: `relojes:d15:00=madrid,d14:00=canarias`, `relojes:flecha:4:30=sale,_=llega`.',
  list: () => ['flecha:9:15=empieza,10:00=acaba', 'flecha:4:30=sale,_=llega', 'flecha+rayas:7:50=antes,8:25=despues', 'd15:00=madrid,d14:00=canarias', '12:00=madrid,11:00=lisboa,6:00=nueva_york', '3:00=a,3:15=b,3:30=c,3:45=d', 'flecha:d17:40=entra,d18:25=sale', '6:30,d18:30', 'd21:00=madrid,_=canarias'],
  names: () => 'Relojes',
  render(params) {
    const m = /^((?!d\d)[a-z][a-z0-9=+-]*):(?=d?\d|_)(.*)$/.exec(params); const op = (m?.[1] ?? '').split('+').filter(Boolean); const flecha = op.includes('flecha'); const o = opciones('relojes', params, op.filter((x) => x !== 'flecha').join('+'));
    const cosas = (m?.[2] ?? String(params)).split(',').map((x) => { const [t, r, sobra] = x.split('='); if (sobra !== undefined || (r !== undefined && !esRotulo(r)) || !(t === '_' || hora(t.replace(/^d/, ''), t.startsWith('d') ? 23 : 12)) || t.startsWith('0:')) fallo('relojes', params, `no entiendo «${x}»: es H:MM=rotulo (con agujas, de 1:00 a 12:59)`); return [t, r]; });
    const K = cosas.length; if (K < 2 || K > 4 || (flecha && K !== 2)) fallo('relojes', params, 'de 2 a 4 relojes; con flecha, 2');
    const hay = cosas.some((c) => c[1]?.length > 1); const digi = cosas.every((c) => c[0].startsWith('d') || c[0] === '_'); const cols = K === 4 ? 2 : K; const R = 158; const A = (digi ? 180 : R * 2 + 8) + (hay ? 62 : 0); const T = R * 2 + (flecha ? 96 : 26); const s = [];
    cosas.forEach(([t, r], i) => { const x = R + 6 + (i % cols) * T; const y = Math.floor(i / cols) * (A + 12); const cy = y + (hay ? 60 : 0) + (digi ? 90 : R); s.push(mover(digi && t === '_' ? hueco(0, 0, 300, 164, 120) : uno(t, o), x, cy)); if (r?.length === 1) s.push(circ(x - R + 32, cy - (digi ? 90 : R) + 32, 34, pinta(C.senal, 5, '#fff')), letra(r.toUpperCase(), x - R + 32, cy - (digi ? 90 : R) + 32, 48, { color: '#fff' })); else if (r) s.push(letra(palabra(r), x, y + 28, 50, { max: T - 16 })); });
    if (flecha) { const y = (hay ? 60 : 0) + (digi ? 90 : R); s.push(P(`M${R * 2 + 24} ${y}h50m-22-24l26 24l-26 24`, pinta('none', 13, C.senal))); }
    return lamina(cols * T - (T - R * 2) + 12, Math.ceil(K / cols) * (A + 12) - 8, s);
  },
};

// ---------- Cronómetro y temporizador ----------
const crono = {
  id: 'cronometro',
  help: '`cronometro:M:SS` y, si hace falta, décimas o centésimas: `cronometro:0:12.4`, `cronometro:1:05.38`; `cronometro:agujas:37` es uno de aguja que da la vuelta en 60 segundos.',
  list: () => ['0:09', '0:12.4', '1:05', '1:05.38', '12:40', 'agujas:15', 'agujas:37'],
  names: () => 'Cronómetro',
  render(params) {
    const a = /^agujas:([0-5]?\d)$/.exec(params); const m = /^(\d{1,2}):([0-5]\d)(\.\d{1,2})?$/.exec(params); if (!a && !m) fallo('cronometro', params, 'es M:SS, M:SS.d o agujas:SS');
    const w = a ? 400 : 480; const cx = w / 2; const cy = 232; const s = [rect(cx - 22, 28, 44, 44, pinta(C.gris, 6)), rect(cx - 36, 8, 72, 28, pinta(C.rojo, 6), 8), mover(rect(-15, -204, 30, 36, pinta(C.rojo, 6), 7), cx, cy, 1, 42)];
    if (a) s.push(circ(cx, cy, 170, pinta(C.naranja, 7)), mover([circ(0, 0, 150, pinta('#fff', 6)), rayas(139, 12, 60, 3, C.grisOsc), rayas(136, 18, 12, 7, C.tinta), Array.from({ length: 12 }, (_, i) => letra(String(i * 5 || 60), ...polar(0, 0, 104, i * 30), 32)), aguja(Number(a[1]) * 6, 80, 9, C.rojo), circ(0, 0, 12, { fill: C.tinta })], cx, cy));
    else { const t = params; s.push(circ(cx, cy, 170, pinta(C.naranja, 7)), rect(8, cy - 84, w - 16, 168, pinta(C.naranja, 7), 40), rect(34, cy - 58, w - 68, 116, pinta('#D7E6C9', 6), 14), segmentos(t, cx, cy, Math.min(0.78, (w - 100) / anchoSeg(t)), C.tinta)) }
    return lamina(w, 410, s);
  },
};
const temporizador = {
  id: 'temporizador',
  help: '`temporizador:MIN` (de 1 a 60): de cocina, de aguja; la parte roja es lo que falta para que suene. `temporizador:pantalla:M:SS`, digital, con cuenta atrás.',
  list: () => ['10', '25', '45', '60', 'pantalla:4:30', 'pantalla:15:00'], names: () => 'Temporizador',
  render(params) {
    const m = /^pantalla:(\d{1,2}:[0-5]\d)$/.exec(params); const v = entero(params);
    if (m) return lamina(420, 300, [rect(10, 10, 400, 280, pinta(C.agua, 7), 44), rect(42, 40, 336, 146, pinta('#D7E6C9', 6), 14), segmentos(m[1], 210, 113, Math.min(0.86, 300 / anchoSeg(m[1])), C.tinta), [C.verde, C.rojo, '#fff'].map((c, i) => rect(66 + i * 104, 212, 80, 46, pinta(c, 6), 16)), P('M98 224l22 11l-22 11Z', { fill: '#fff' }), rect(200, 225, 20, 20, { fill: '#fff' })]);
    if (!(v >= 1 && v <= 60)) fallo('temporizador', params, 'de 1 a 60 minutos, o pantalla:M:SS'); const [x, y] = polar(0, 0, 112, v * 6);
    return lamina(400, 400, [rect(8, 8, 384, 384, pinta(C.agua, 7), 60), mover([circ(0, 0, 172, pinta('#fff', 6)), rayas(121, 10, 60, 3, C.grisOsc), rayas(119, 16, 12, 6, C.tinta), v === 60 ? circ(0, 0, 112, { fill: C.rojo }) : P(`M0 0V-112A112 112 0 ${v > 30 ? 1 : 0} 1 ${n(x)} ${n(y)}Z`, { fill: C.rojo }), Array.from({ length: 12 }, (_, i) => letra(String(i * 5), ...polar(0, 0, 148, i * 30), 32)), linea(0, 0, x, y, 8), circ(0, 0, 26, pinta('#fff', 6))], 200, 200)]);
  },
};

// ---------- Líneas del tiempo del día ----------
const lineaDia = {
  id: 'linea-dia',
  help: 'El día entero, de 0 a 24 horas, con la noche oscura, el sol y la luna: `linea-dia:8:00=a,14:00=b,21:30=c` (hasta 4 marcas; el rótulo, una letra o una palabra corta; `linea-dia:17:00=_` pone una interrogación). Con `doce:` delante, las horas van de 12 en 12 (`linea-dia:doce:9:00=a`).',
  list: () => ['8:00=a,14:00=b,21:30=c', '7:30=desayuno,14:00=comida,21:00=cena', '17:00=_', 'doce:10:00=a,22:00=b', '0:00=a,12:00=b', '3:00=a,9:00=b,15:00=c,20:00=d'],
  names: () => 'El día, de 0 a 24 horas',
  render(params) {
    const doce = String(params).startsWith('doce:'); const X = (t) => 24 + (t / 1440) * 592; const Y = 200; const s = []; const sup = [];
    const marcas = String(params).replace(/^doce:/, '').split(',').map((x) => { const [t, r, sobra] = x.split('='); const h = t === '24:00' ? { t: 1440 } : hora(t); if (!h || sobra !== undefined || !(r === '_' || (esRotulo(r) && r.length < 12))) fallo('linea-dia', params, `no entiendo «${x}»: es H:MM=rotulo`); return [h.t, r === '_' ? '?' : r.length === 1 ? r.toUpperCase() : palabra(r)]; }).sort((a, b) => a[0] - b[0]);
    if (marcas.length > 4) fallo('linea-dia', params, 'hasta 4 marcas');
    s.push(rect(24, 96, 592, 104, { fill: '#A9DCFF' }), rect(24, 96, 170, 104, { fill: '#2A2F66' }), rect(532, 96, 84, 104, { fill: '#2A2F66' }), rect(172, 96, 26, 104, { fill: '#FFC48A' }), rect(506, 96, 28, 104, { fill: '#FFB08A' }), circ(344, 146, 19, { fill: C.amarillo }), rayasSol(344, 146, 27, 37, 6), mover(P('M4-24a25 25 0 1 0 18 36a21 21 0 0 1-18-36Z', { fill: '#FFF1B8' }), 92, 148), circ(142, 126, 3.5, { fill: '#fff' }), circ(48, 124, 3.5, { fill: '#fff' }), circ(138, 172, 3.5, { fill: '#fff' }), circ(580, 124, 3.5, { fill: '#fff' }), circ(558, 164, 3.5, { fill: '#fff' }), circ(598, 160, 3.5, { fill: '#fff' }));
    s.push(P(Array.from({ length: 25 }, (_, i) => `M${n(X(i * 60))} ${Y}v${i % 3 ? 10 : 20}`).join(''), pinta('none', 4)), linea(20, Y, 620, Y, 7)); for (let i = 0; i <= 24; i += 3) s.push(letra(String(doce ? (i % 12 || 12) : i), X(i * 60), Y + 44, 36));
    let fin = [-99, -99];
    for (const [t, r] of marcas) { const w = Math.max(52, ancho(r, 34) + 26); const x = Math.min(640 - w / 2 - 3, Math.max(w / 2 + 3, X(t))); const f = x - w / 2 > fin[0] + 4 ? 0 : 1; if (x - w / 2 <= fin[f] + 4) fallo('linea-dia', params, 'los rótulos se pisan: usa letras o palabras más cortas'); fin[f] = x + w / 2; const y = f ? 26 : 70;
      sup.push(linea(X(t), y + 18, X(t), Y - 4, 7, C.senal), circ(X(t), Y - 2, 9, { fill: C.senal }), rect(x - w / 2, y - 23, w, 46, pinta(C.senal, 4, '#fff'), 14), letra(r, x, y, 34, { color: '#fff' })); }
    const dos = fin[1] > 0; return lamina(640, dos ? 270 : 226, mover([s, sup], 0, dos ? 0 : -44));
  },
};
const franja = {
  id: 'franja',
  help: 'Un trozo del día con lo que dura cada cosa: `franja:16..19:16:30-17:15=partido,17:45-18:30=merienda` (de 1 a 6 horas; rayas cada cuarto de hora, o cada 10 minutos con `franja:10m:9..11:…`; hasta 4 bloques). Rótulo de una letra o una palabra; si no cabe en su bloque, da error.',
  list: () => ['16..19:16:30-17:15=a,17:45-18:30=b', '9..12:9:00-10:30=mates,10:45-11:30=recreo', '10m:10..11:10:10-10:40=ducha', '17..21:17:00-18:30=cine,19:00-20:15=cena'], names: () => 'Un trozo del día',
  render(params) {
    const m = /^(10m:)?(\d{1,2})\.\.(\d{1,2}):(.+)$/.exec(params); const a = Number(m?.[2]) * 60; const b = Number(m?.[3]) * 60; if (!m || !(b > a) || b - a > 360 || b > 1440) fallo('franja', params, 'es DESDE..HASTA:H:MM-H:MM=rotulo, de 1 a 6 horas');
    const X = (t) => 34 + ((t - a) / (b - a)) * 572; const paso = m[1] ? 10 : 15; const col = [C.agua, C.amarillo, C.rosa, C.lima]; const s = []; let ult = a;
    m[4].split(',').forEach((x, i) => { const q = /^(\d{1,2}:\d\d)-(\d{1,2}:\d\d)=(\w+)$/.exec(x); const [d, h] = [hora(q?.[1])?.t, hora(q?.[2])?.t]; if (!q || !(d >= ult && h > d && h <= b) || i > 3 || !esRotulo(q[3])) fallo('franja', params, `«${x}» no vale: bloques seguidos, sin pisarse y dentro del tramo`); ult = h; const r = q[3].length === 1 ? q[3].toUpperCase() : palabra(q[3]); if (ancho(r, 32) > X(h) - X(d) - 10) fallo('franja', params, `«${r}» no cabe en su bloque: usa una letra`);
      s.push(rect(X(d), 20, X(h) - X(d), 84, pinta(col[i], 5), 8), letra(r, (X(d) + X(h)) / 2, 62, r.length === 1 ? 46 : Math.min(42, (32 * (X(h) - X(d) - 14)) / ancho(r, 32)))); });
    let menores = ''; let mayores = ''; for (let t = a; t <= b; t += paso) if (t % 60) menores += `M${n(X(t))} 116v${t % 30 ? 14 : 20}`; else mayores += `M${n(X(t))} 116v28`;
    s.push(linea(24, 116, 616, 116, 7), P(menores, pinta('none', 4)), P(mayores, pinta('none', 6))); const cada = (b - a) / 60 > 4 ? 2 : 1; for (let t = a, i = 0; t <= b; t += 60, i++) if (i % cada === 0) s.push(letra(hhmm(t), Math.min(596, Math.max(44, X(t))), 172, 36));
    return lamina(640, 198, s);
  },
};
const saltos = {
  id: 'saltos',
  help: 'La recta de los saltos, para sumar tiempo o dinero: `saltos:9:40:20m+1h+15m` (minutos `m`, horas `h`, segundos `s`) o `saltos:3.60e:40c+1e+5e` (del precio a lo que se paga). De 1 a 4 saltos; acaba en «?». Con `:todo` se escriben todos los números; con `:atras`, los saltos van hacia atrás (se resta).',
  list: () => ['9:40:20m+1h', '9:40:20m+1h+15m:todo', '11:10:10m+30m:atras', '3.60e:40c+1e', '3.60e:40c+1e+5e:todo'], names: () => 'Recta de saltos',
  render(params) {
    const m = /^(?:(\d{1,2}:\d\d)|(\d{1,3}(?:\.\d\d)?)e):([\dhmsec+]+)((?::(?:todo|atras))*)$/.exec(params); const din = m?.[2] !== undefined; const ini = din ? Math.round(Number(m[2]) * 100) : hora(m?.[1])?.t; const atras = m?.[4].includes('atras'); const todo = m?.[4].includes('todo');
    if (!m || ini === undefined) fallo('saltos', params, 'es H:MM:20m+1h o 3.60e:40c+1e');
    const js = m[3].split('+').map((x) => { const q = /^(\d{1,3})([hmec])$/.exec(x); if (!q || 'ec'.includes(q[2]) !== din) fallo('saltos', params, `no entiendo el salto «${x}»`); return [Number(q[1]) * ({ h: 60, m: 1, e: 100, c: 1 })[q[2]], `${atras ? '−' : '+'}${q[1]} ${({ h: 'h', m: 'min', e: '€', c: 'cént.' })[q[2]]}`]; });
    const K = js.length; if (K > 4) fallo('saltos', params, 'hasta 4 saltos'); const T = K === 1 ? 300 : Math.max(152, 480 / K); const W = K * T + 130; const x = (i) => (atras ? W - 65 - i * T : 65 + i * T); const pinto = (v) => (din ? `${Math.floor(v / 100)},${String(v % 100).padStart(2, '0')}` : hhmm(((v % 1440) + 1440) % 1440));
    let v = ini; const s = [linea(14, 150, W - 14, 150, 7), letra(pinto(ini), x(0), 196, 42)];
    js.forEach(([d, r], i) => { v += atras ? -d : d; if (v < 0) fallo('saltos', params, 'baja de cero'); const [p, q] = [x(i), x(i + 1)]; const dir = atras ? -1 : 1; s.push(P(`M${n(p)} 138Q${n((p + q) / 2)} 26 ${n(q)} 136m${-dir * 20}-14l${dir * 20} 14l${dir * 3}-26`, pinta('none', 6, C.senal)), letra(r, (p + q) / 2, 40, 38, { max: T - 10, color: C.senal })); if (todo) s.push(letra(pinto(v), q, 196, 42)); else if (i === K - 1) s.push(hueco(q, 200, 58, 54, 44)); });
    for (let i = 0; i <= K; i++) s.push(circ(x(i), 150, 11, pinta(C.amarillo, 5))); return lamina(W, 232, s);
  },
};

// ---------- Relojes de antes ----------
const ANTIGUOS = {
  sol: ['Reloj de sol', 'hora de 7 a 17 (`sol:10`, `sol:15`)', (v, params) => {
    const H = entero(v); if (!(H >= 7 && H <= 17)) fallo('reloj-antiguo', params, 'el de sol, de 7 a 17'); const ang = (h) => 180 - Math.atan2(Math.sin((h - 12) * Math.PI / 12) * 0.766, Math.cos((h - 12) * Math.PI / 12)) * 180 / Math.PI; const [cx, cy] = [235, 100]; const s = [rect(18, 40, 434, 330, pinta('#F6DDB8', 7), 18), linea0('M44 100H426', 5)];
    const punta = polar(cx, cy, 196, ang(H)); s.push(poli([[cx - 9, cy], [cx + 9, cy], punta], { fill: '#6B5B7B', stroke: '#6B5B7B', strokeWidth: 6 })); for (let h = 7; h <= 17; h++) { const a = ang(h); const k = Math.min(1, 178 / Math.max(Math.abs(Math.sin(a * Math.PI / 180)) * 0 + 178, 1)); const [x1, y1] = polar(cx, cy, 150 * k, a); const [x2, y2] = polar(cx, cy, 170 * k, a); s.push(linea(x1, y1, x2, y2, 5), letra(String(h > 12 ? h - 12 : h), ...polar(cx, cy, 206, a), 38)); }
    s.push(P(`M${cx - 10} 48L${cx + 10} 48L${cx} 132Z`, pinta(C.dorado, 5))); const lado = H < 11 ? 560 : H > 13 ? 40 : 300 + (12 - H) * 110; const alto = lado > 100 && lado < 500 ? 46 : 0;
    return [600, 380 + alto, [mover(s, 65, alto), circ(lado, 44, 26, pinta(C.amarillo, 5)), rayasSol(lado, 44, 34, 42, 6, C.dorado)]]; }],
  arena: ['Reloj de arena', 'la arena que queda arriba (`arena:3/4`, `arena:0/4`)', (v, params) => {
    const q = /^(\d)\/(\d)$/.exec(v ?? ''); const f = Number(q?.[1]) / Number(q?.[2]); if (!(f >= 0 && f <= 1)) fallo('reloj-antiguo', params, 'es arena:3/4, lo que queda arriba'); const B = 130; const arr = B * Math.sqrt(f); const aba = B - B * Math.sqrt(f); const semi = (y) => 14 + (y / B) * 92;
    return [330, 390, [P('M59 44H271C271 130 190 160 179 195C190 230 271 260 271 346H59C59 260 140 230 151 195C140 160 59 130 59 44Z', pinta('#E6F5FF', 7)), f ? P(`M${n(165 - semi(arr))} ${n(188 - arr)}H${n(165 + semi(arr))}L171 188H159Z`, { fill: C.dorado }) : '', f < 1 ? P(`M66 344H264${`L${n(165 + semi(B - aba) * 0.93)} ${n(344 - aba)}`}H${n(165 - semi(B - aba) * 0.93)}Z`, { fill: C.dorado }) : '', f && f < 1 ? linea(165, 184, 165, 338, 5, C.dorado) : '', rect(30, 12, 270, 32, pinta(C.marron, 7), 8), rect(30, 346, 270, 32, pinta(C.marron, 7), 8), linea0('M46 44V346M284 44V346', 9, C.marronOsc)]]; }],
  agua: ['Reloj de agua', 'rayas a las que llega el agua del cuenco de abajo y rayas que tiene (`agua:3/6`)', (v, params) => {
    const q = /^(\d)\/([4-8])$/.exec(v ?? ''); const [a, b] = [Number(q?.[1]), Number(q?.[2])]; if (!q || a > b) fallo('reloj-antiguo', params, 'es agua:3/6 (de 4 a 8 rayas)'); const H = 190; const Y = (i) => 372 - 14 - (i * (H - 20)) / b;
    return [440, 390, [P('M70 14H210L190 110H90Z', pinta('#D9774B', 7)), rect(74, 40, 132, 12, { fill: C.agua }), P('M130 110H150V130H130Z', pinta('#D9774B', 5)), P('M140 142q12 18 0 26q-12-8 0-26Z', { fill: C.agua }), rect(60, 180, 220, 196, pinta('#EFF8FF', 7), 10), rect(66, Y(a), 208, 370 - Y(a), { fill: C.agua }, 5), Array.from({ length: b }, (_, i) => [linea(238, Y(i + 1), 272, Y(i + 1), 5), letra(String(i + 1), 312, Y(i + 1), b > 6 ? 30 : 36)])]]; }],
  vela: ['Vela con marcas', 'marcas que quedan y marcas que tenía (`vela:4/6`)', (v, params) => {
    const q = /^(\d)\/([3-8])$/.exec(v ?? ''); const [a, b] = [Number(q?.[1]), Number(q?.[2])]; if (!q || a > b || a < 1) fallo('reloj-antiguo', params, 'es vela:4/6'); const T = 264 / b; const y = 350 - a * T;
    return [420, 390, [P(`M130 ${n(350 - 264)}H230V350H130Z`, { ...pinta('none', 4, C.gris), strokeDasharray: '10 10' }), rect(130, y, 100, a * T, pinta('#FFF0C9', 7), 4), linea(180, y, 180, y - 14, 6), P(`M180 ${n(y - 62)}q24 30 0 46q-24-16 0-46Z`, pinta(C.amarillo, 5, C.naranja)), Array.from({ length: a - 1 }, (_, i) => linea(133, 350 - (i + 1) * T, 227, 350 - (i + 1) * T, 5, C.rojo)), P('M90 350H270L250 380H110Z', pinta(C.dorado, 7)), P('M270 360a22 22 0 1 0 22-22', pinta('none', 8))]]; }],
};
const antiguo = {
  id: 'reloj-antiguo',
  help: `Relojes de antes: ${Object.entries(ANTIGUOS).map(([k, x]) => `\`${k}\` (${x[1]})`).join('; ')}. En el de sol, la sombra cae a la izquierda por la mañana y a la derecha por la tarde. El de cuco y el de péndulo están en \`reloj-en\`.`,
  list: () => ['sol:9', 'sol:12', 'sol:16', 'arena:4/4', 'arena:3/4', 'arena:1/4', 'agua:3/6', 'agua:5/5', 'vela:6/6', 'vela:4/6'], names: (p) => ANTIGUOS[p.split(':')[0]]?.[0],
  render(params) { const [k, v, sobra] = String(params).split(':'); if (!Object.hasOwn(ANTIGUOS, k) || sobra !== undefined) fallo('reloj-antiguo', params, `hay: ${lista(ANTIGUOS)}`); return lamina(...ANTIGUOS[k][2](v, params)); },
};
export const familias = [relojEn, relojDigital, varios, crono, temporizador, lineaDia, franja, saltos, antiguo];
