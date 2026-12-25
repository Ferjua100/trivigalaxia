// Letra de un solo trazo para los dibujos con mucho texto (horarios, tiques, carteles): parecida a la de _letras.mjs, pero cada
// letra pesa unos 40 bytes en vez de 600. Cuerpo 100, línea de base en 0, trazo de 13: [ancho, trazado]. Cada trazado empieza en M
// (absoluto) y sigue en relativo, para poder ponerlo en cualquier sitio y a cualquier tamaño sin <use> ni transform.
import { C, P, entero, mover, n, pinta, rect } from './_trazo.mjs';
import { TILDES } from './datos.mjs';

const O = 'a17 18 0 1 0 34 0a17 18 0 1 0-34 0'; // el redondel de a, b, d, g, o, p, q
const agudo = (x, y) => `M${x - 3} ${y}l9-10`;
export const LETRAS1 = {
  0: [54, 'M9-35a18 29 0 1 0 36 0a18 29 0 1 0-36 0'], 1: [38, 'M9-51l15-13v58'], 2: [52, 'M10-49a16.5 16 0 1 1 28 12l-28 31h33'], 3: [52, 'M10-58q6-6 15-6a14 14 0 0 1 0 28h-5M25-36a15 15 0 0 1 0 30q-10 0-17-8'],
  4: [54, 'M36-6v-58l-28 41h39'], 5: [52, 'M41-64h-27l-3 27q6-5 14-5a18 18 0 0 1 0 36q-10 0-16-8'], 6: [53, 'M38-64q-29 10-29 40a17.5 18 0 1 0 35 0a17.5 18 0 1 0-35 0'], 7: [48, 'M8-64h33l-20 58'],
  8: [53, 'M12.500-50a14 14 0 1 0 28 0a14 14 0 1 0-28 0M9-21.500a17.500 15.500 0 1 0 35 0a17.500 15.500 0 1 0-35 0'], 9: [53, 'M15-6q29-10 29-40a17.500 18 0 1 0-35 0a17.500 18 0 1 0 35 0'],
  ' ': [26, ''],
  A: [62, 'M7-6l24-58l24 58M16-26h30'], B: [56, 'M10-6v-58h18a14 14 0 0 1 0 28h-18M28-36h3a15 15 0 0 1 0 30h-21'], C: [60, 'M52-55q-8-9-20-9a23 29 0 0 0 0 58q12 0 20-9'],
  D: [62, 'M10-6v-58h14a29 29 0 0 1 0 58z'], E: [52, 'M44-64h-34v58h34M10-35h29'], F: [50, 'M44-64h-34v58M10-34h28'], G: [66, 'M54-55q-8-9-21-9a24 29 0 0 0 0 58q13 0 22-9v-17h-18'],
  H: [62, 'M10-64v58M52-64v58M10-35h42'], I: [22, 'M11-64v58'], J: [46, 'M36-64v42a14 16 0 0 1-28 5'], K: [55, 'M10-64v58M47-64l-37 36M23-40l25 34'], L: [48, 'M10-64v58h32'],
  M: [74, 'M10-6v-58l27 38l27-38v58'], N: [64, 'M10-6v-58l44 58v-58'], O: [68, 'M8-35a26 29 0 1 0 52 0a26 29 0 1 0-52 0'], P: [54, 'M10-6v-58h19a16 16 0 0 1 0 32h-19'],
  Q: [68, 'M8-35a26 29 0 1 0 52 0a26 29 0 1 0-52 0M42-22l17 17'], R: [57, 'M10-6v-58h19a16 16 0 0 1 0 32h-19M30-32l18 26'], S: [54, 'M45-56q-7-8-18-8q-17 0-17 14q0 12 17 15q19 3 19 15q0 14-19 14q-13 0-19-9'],
  T: [54, 'M6-64h42M27-64v58'], U: [62, 'M10-64v37a21 21 0 0 0 42 0v-37'], V: [60, 'M7-64l23 58l23-58'], W: [84, 'M7-64l17 58l18-48l18 48l17-58'], X: [58, 'M8-64l42 58M50-64l-42 58'], Y: [58, 'M7-64l22 31l22-31M29-33v27'], Z: [56, 'M9-64h38l-39 58h40'],
  a: [53, `M43-42v36M9-24${O}`], b: [53, `M10-66v60M10-24${O}`], c: [46, 'M39-37q-5-5-13-5a17 18 0 0 0 0 36q8 0 13-5'], d: [53, `M43-66v60M9-24${O}`], e: [51, 'M9-25h33q0-17-16-17a17 18 0 0 0 0 36q10 0 15-6'],
  f: [36, 'M33-65q-17-3-17 14v45M6-42h23'], g: [53, `M43-42v38q0 18-17 18q-9 0-15-5M9-24${O}`], h: [52, 'M10-66v60M10-24q0-18 17-18q15 0 15 17v19'], i: [22, 'M11-42v36M11-61v.5'], j: [23, 'M13-42v42q0 14-13 14M13-61v.5'],
  k: [46, 'M10-66v60M38-42l-28 24M20-27l20 21'], l: [23, 'M11-66v60'], m: [78, 'M10-42v36M10-26q0-16 14.500-16t14.500 16v20M39-26q0-16 14.500-16t14.500 16v20'], n: [52, 'M10-42v36M10-24q0-18 16-18t16 17v19'],
  o: [52, `M9-24${O}`], p: [53, `M10-42v56M10-24${O}`], q: [53, `M43-42v56M9-24${O}`], r: [37, 'M10-42v36M10-24q2-19 21-18'], s: [45, 'M37-38q-6-4-14-4q-14 0-14 9q0 8 14 9q14 1 14 9q0 9-14 9q-10 0-15-5'],
  t: [36, 'M16-59v42q0 11 10 11h5M6-42h24'], u: [52, 'M10-42v20q0 16 16 16t16-16v-20M42-24v18'], v: [46, 'M7-42l16 36l16-36'], w: [66, 'M7-42l13 36l13-30l13 30l13-36'], x: [46, 'M8-42l30 36M38-42l-30 36'], y: [47, 'M8-42l16 35M40-42l-21 52q-3 5-11 4'], z: [45, 'M8-42h29l-29 36h30'],
  '.': [20, 'M10-7v.5'], ',': [20, 'M11-8l-4 13'], ':': [21, 'M10.500-35v.5M10.500-9v.5'], '−': [44, 'M8-28h28'], '-': [36, 'M8-27h20'], '+': [52, 'M26-46v36M8-28h36'], '×': [46, 'M10-40l26 26M36-40l-26 26'], '=': [50, 'M9-37h32M9-18h32'],
  '/': [42, 'M34-66l-26 62'], '%': [76, 'M58-64l-40 58M9-50a9 11 0 1 0 18 0a9 11 0 1 0-18 0M49-19a9 11 0 1 0 18 0a9 11 0 1 0-18 0'], '€': [62, 'M54-55q-8-9-19-9a21 29 0 0 0 0 58q11 0 19-9M6-43h33M6-27h31'],
  '?': [48, 'M9-52a15 13 0 1 1 22 12q-8 5-8 15M23-7v.5'], '¿': [48, 'M39-4a15 13 0 1 1-22-12q8-5 8-15M25-49v.5'], '!': [22, 'M11-64v36M11-7v.5'], '¡': [22, 'M11-28v36M11-49v.5'], '(': [30, 'M23-72q-28 36 0 72'], ')': [30, 'M7-72q28 36 0 72'],
  'º': [42, 'M8-52a12 13 0 1 0 24 0a12 13 0 1 0-24 0M9-24h22'], 'ª': [44, 'M33-65v27M8-52a12.4 13 0 1 0 25 0a12.4 13 0 1 0-25 0M9-22h24'],
};
const L = LETRAS1; const pon = (c, base, x, y) => { L[c] = [L[base][0], L[base][1] + agudo(x, y)]; };
pon('á', 'a', 27, -56); pon('é', 'e', 26, -56); pon('ó', 'o', 26, -56); pon('ú', 'u', 26, -56); pon('Á', 'A', 31, -77); pon('É', 'E', 27, -77); pon('Ó', 'O', 34, -77); pon('Ú', 'U', 31, -77);
L['í'] = [24, `M11-42v36${agudo(11, -56)}`]; L['Í'] = [24, `M11-64v58${agudo(11, -77)}`]; L['ü'] = [52, `${L.u[1]}M17-61v.5M35-61v.5`];
L['ñ'] = [52, `${L.n[1]}M15-57q5-7 11-3t11-3`]; L['Ñ'] = [64, `${L.N[1]}M20-78q6-7 12-3t12-3`];
export function ancho(t, cuerpo) {
  let w = 0; for (const c of String(t)) { if (!L[c]) throw new Error(`No tengo la letra «${c}»`); w += L[c][0]; }
  return (w * cuerpo) / 100;
}
const num = (v) => { const r = Math.round(v * 10) / 10; return Object.is(r, -0) ? 0 : r; };
/** Escala un trazado hecho de M absoluta y órdenes relativas (m, l, h, v, q, t, a, z) y lo lleva a (x, y). */
function lleva(d, x, y, k) {
  return d.replace(/([MlhvqtazZ])([^MlhvqtazZ]*)/g, (_, c, r) => {
    const v = (r.match(/-?\d*\.?\d+/g) ?? []).map(Number);
    if (c === 'M') return `M${num(x + v[0] * k)} ${num(y + v[1] * k)}`;
    if (c === 'a') return `a${v.map((q, i) => (i % 7 > 1 && i % 7 < 5 ? q : num(q * k))).join(' ')}`;
    return c + v.map((q) => (Math.abs(q) === 0.5 ? 0.1 : num(q * k))).join(' ');
  });
}
let menor = Infinity; // la letra más pequeña del dibujo que se está haciendo
/** Texto de un trazo, centrado por la altura de las mayúsculas. `ancla`: c, i o d. `peso`: grosor (13 = normal). `max`: ancho en el que tiene que caber (encoge la letra). */
export function letra(t, x, y, cuerpo, { color = C.tinta, ancla = 'c', peso = 13, max, borde } = {}) {
  const s = String(t); if (max && ancho(s, cuerpo) > max) cuerpo *= max / ancho(s, cuerpo);
  if (s.trim()) menor = Math.min(menor, cuerpo);
  const k = cuerpo / 100; let cur = x - (ancla === 'c' ? ancho(s, cuerpo) / 2 : ancla === 'd' ? ancho(s, cuerpo) : 0); let d = '';
  for (const c of s) { if (L[c][1]) d += lleva(L[c][1], cur, y + 35 * k, k); cur += L[c][0] * k; }
  const o = (stroke, w) => ({ fill: 'none', stroke, strokeWidth: Math.round(w * 10) / 10, strokeLinecap: 'round', strokeLinejoin: 'round' });
  return (borde ? P(d, o(borde, peso * k + 8)) : '') + P(d, o(color, peso * k));
}

// ---------- Palabras ----------
/** Tildes de lo que sale en horarios, tiques y carteles (además de las de datos.mjs). También vale escribirlas, con «/» detrás de la letra: `camio/n` → «camión», `cumplean/os` → «cumpleaños». */
const MAS = {
  cafe: 'café', te: 'té', limon: 'limón', jamon: 'jamón', melocoton: 'melocotón', salchichon: 'salchichón', atun: 'atún', maiz: 'maíz', champinones: 'champiñones', pina: 'piña', lapiz: 'lápiz', lapices: 'lápices', compas: 'compás', balon: 'balón', camion: 'camión', munequito: 'muñequito', muneco: 'muñeco', muneca: 'muñeca', cancion: 'canción',
  sabado: 'sábado', miercoles: 'miércoles', matematicas: 'matemáticas', ingles: 'inglés', plastica: 'plástica', musica: 'música', gimnasia: 'gimnasia', educacion: 'educación', fisica: 'física', robotica: 'robótica', natacion: 'natación', futbol: 'fútbol', ajedrez: 'ajedrez', tutoria: 'tutoría', lectura: 'lectura', excursion: 'excursión', funcion: 'función', sesion: 'sesión', pelicula: 'película', autobus: 'autobús', estacion: 'estación', jardin: 'jardín', biblioteca: 'biblioteca', castano: 'castaño', montana: 'montaña', manana: 'mañana', nino: 'niño', ninos: 'niños', nina: 'niña',
  cumpleanos: 'cumpleaños', pinata: 'piñata', ano: 'año', anos: 'años', dia: 'día', dias: 'días', facil: 'fácil', dragon: 'dragón', avion: 'avión', raton: 'ratón', leon: 'león', tucan: 'tucán', delfin: 'delfín', oceano: 'océano', galaxia: 'galaxia', fantasma: 'fantasma', arbol: 'árbol', tio: 'tío', tia: 'tía', japon: 'Japón', paris: 'París', panama: 'Panamá', peru: 'Perú', mexico: 'México', londres: 'Londres', canarias: 'Canarias', madrid: 'Madrid', tokio: 'Tokio', york: 'York', aires: 'Aires', pekin: 'Pekín', sidney: 'Sídney', roma: 'Roma', lisboa: 'Lisboa', cadiz: 'Cádiz', malaga: 'Málaga', leida: 'leída',
  articulo: 'artículo', articulos: 'artículos', credito: 'crédito', metalico: 'metálico', deposito: 'depósito', ultimo: 'último', ultima: 'última', numero: 'número', kilometro: 'kilómetro', segun: 'según', despues: 'después', mas: 'más', aqui: 'aquí', adios: 'adiós', comic: 'cómic', puzle: 'puzle', yoyo: 'yoyó', atraccion: 'atracción', tiovivo: 'tiovivo', bano: 'baño', siesta: 'siesta', panales: 'pañales', jabon: 'jabón', champu: 'champú', cordon: 'cordón', carton: 'cartón', bombon: 'bombón', bombones: 'bombones', turron: 'turrón', polvoron: 'polvorón', lechon: 'lechón', salmon: 'salmón', bufalo: 'búfalo', patin: 'patín', ines: 'Inés', martin: 'Martín', lucia: 'Lucía', sofia: 'Sofía', oscar: 'Óscar', raul: 'Raúl', andres: 'Andrés', ruben: 'Rubén', nicolas: 'Nicolás', maria: 'María', dario: 'Darío', aitor: 'Aitor', begona: 'Begoña', inigo: 'Íñigo', noe: 'Noé', sebastian: 'Sebastián',
};
/** Terminaciones que llevan tilde siempre: panaderia, heladeria, excursion, atraccion… */
const SIN = new Set(['feria', 'materia', 'bacteria']);
const regla = (w) => (SIN.has(w) ? w : w.replace(/er(i)(as?)$/, 'erí$2').replace(/([cst])ion$/, '$1ión'));
const AG = { a: 'á', e: 'é', i: 'í', o: 'ó', u: 'ú', n: 'ñ' };
export const palabra = (t) => { const s = String(t).split('_').map((w) => (/\//.test(w) ? w.replace(/([aeioun])\//g, (_, c) => AG[c]) : MAS[w] ?? TILDES[w] ?? regla(w))).join(' ').replace(/ [a-z]$/, (c) => c.toUpperCase()); return s[0].toUpperCase() + s.slice(1); };
/** ¿Es un rótulo? Letras, cifras y «_». */
export const esRotulo = (t) => /^[a-z0-9][a-z0-9_/.]{0,23}$/.test(t ?? '');

// ---------- Precios ----------
/** Céntimos de `4.50`, `3`, `80c`, `0.05`. NaN si no es un precio. */
export function centimos(t) {
  if (/^\d{1,2}c$/.test(t ?? '')) return Number(t.slice(0, -1));
  const m = /^(\d{1,4})(?:\.(\d\d))?$/.exec(t ?? ''); return m ? Number(m[1]) * 100 + Number(m[2] ?? 0) : NaN;
}
/** 450 → «4,50 €»; 300 → «3 €» (o «3,00 €» con `dos`). */
export const euros = (c, dos = false) => `${Math.floor(c / 100)}${c % 100 || dos ? `,${String(c % 100).padStart(2, '0')}` : ''} €`;
/** Lo escrito en la referencia, como se lee en una etiqueta: `80c` → «80 cént.», `_` → «?». */
export const precio = (t, dos) => (t === '_' ? '?' : /c$/.test(t) ? `${t.slice(0, -1)} cént.` : euros(centimos(t), dos));

// ---------- Horas ----------
/** `9:05` → { h, m, t } (t = minutos desde las 0:00) o null. */
export function hora(t, max = 23) { const m = /^(\d{1,2}):([0-5]\d)$/.exec(t ?? ''); const h = Number(m?.[1]); return m && h <= max ? { h, m: Number(m[2]), t: h * 60 + Number(m[2]) } : null; }
export const hhmm = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;

/** Un hueco con interrogación. */
export const hueco = (x, y, w, h, cuerpo = h * 0.7) => [rect(x - w / 2, y - h / 2, w, h, { ...pinta('#FFE4EE', 4, C.senal), strokeDasharray: '9 9' }, 9), letra('?', x, y, cuerpo, { color: C.senal, peso: 15 })];

// ---------- Lienzo ----------
const piezas = new Map();
/** Algo que se repite en el dibujo (una moneda, un huevo): se define una vez y se pone con <use>. */
export function usa(clave, dibuja, x, y, escala = 1, giro = 0) {
  if (!piezas.has(clave)) piezas.set(clave, [dibuja()].flat(9).join(''));
  return `<use href="#@${clave}@" transform="translate(${n(x)} ${n(y)})${giro ? ` rotate(${n(giro)})` : ''}${escala !== 1 ? ` scale(${Math.round(escala * 1000) / 1000})` : ''}"/>`;
}
/** Hueco en el que se ve un dibujo en un móvil de 360 px (docs/IMAGENES.md §5): con él se calcula cómo de grande queda la letra. */
export const MOVIL = { w: 320, h: 190 };
/** El SVG final: junta las piezas repetidas y pone una sola vez el trazo de tinta que llevan casi todas las formas. `letra` = píxeles de la letra más pequeña en un móvil (sin contar si la pieza va encogida o ampliada). */
export function lamina(w, h, cuerpo) {
  let dentro = [cuerpo].flat(9).join(''); const ids = new Map(); let defs = '';
  const cambia = (t) => t.replace(/#@([^@]+)@/g, (_, k) => { if (!ids.has(k)) { ids.set(k, `p${ids.size}`); defs += `<g id="${ids.get(k)}">${cambia(piezas.get(k))}</g>`; } return `#${ids.get(k)}`; });
  dentro = cambia(dentro); piezas.clear();
  const limpia = (t) => t.replaceAll(' stroke-linejoin="round" stroke-linecap="round"', '').replaceAll(' stroke-linecap="round" stroke-linejoin="round"', '').replaceAll(` stroke="${C.tinta}"`, '');
  const letraMin = menor * Math.min(MOVIL.w / w, MOVIL.h / h); menor = Infinity;
  return { w: Math.round(w), h: Math.round(h), letra: letraMin,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n(w)} ${n(h)}" width="${n(w)}" height="${n(h)}">${defs ? `<defs>${limpia(defs)}</defs>` : ''}<g stroke="${C.tinta}" stroke-width="0" stroke-linejoin="round" stroke-linecap="round">${limpia(dentro)}</g></svg>` };
}
export { C, entero, mover, n };
