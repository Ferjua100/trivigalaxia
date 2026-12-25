// Planeta Tictac: horarios (cole, autobús, cine…) y hojas de calendario.
import { C, P, circ, entero, fallo, linea, lista, mover, n, pinta, rect } from './_trazo.mjs';
import { ancho, esRotulo, hueco, lamina, letra, palabra } from './_fino.mjs';

// Iconos de la cabecera: caben en un cuadro de 48 × 48 centrado en (0, 0), en blanco.
const B = (d, w = 5) => P(d, pinta('none', w, '#fff')); const R = (d) => P(d, { fill: '#fff' });
const TIPOS = {
  cole: ['Horario del cole', C.verde, () => [R('M0-22L24-10L0 2L-24-10Z'), B('M-13 0V12Q0 20 13 12V0M22-8V10')]],
  bus: ['Horario del autobús', C.azul, () => [P('M-20-20H20Q24-20 24-14V14H-24V-14Q-24-20-20-20Z', { fill: '#fff' }), P('M-18-13H-3V-1H-18ZM3-13H18V-1H3Z', { fill: C.azul }), circ(-13, 15, 7, { fill: '#fff' }), circ(13, 15, 7, { fill: '#fff' })]],
  tren: ['Horario del tren', C.rojoOsc, () => [P('M-17-22H17Q21-22 21-16V8Q21 14 14 14H-14Q-21 14-21 8V-16Q-21-22-17-22Z', { fill: '#fff' }), P('M-14-14H14V-2H-14Z', { fill: C.rojoOsc }), B('M-12 14l-8 9M12 14l8 9')]],
  cine: ['Sesiones de cine', C.morado, () => [R('M-22-6H22V20H-22ZM-23-10L20-22L22-14L-21-3Z')]],
  piscina: ['Horario de la piscina', '#1E9BC4', () => [B('M-22-6q7-9 14 0t14 0t14 0M-22 8q7-9 14 0t14 0t14 0'), circ(8, -17, 5, { fill: '#fff' })]],
  barco: ['Horario del barco', C.azulOsc, () => [R('M-22 4H22L14 18H-14ZM-2-22V0H-18ZM2-16V0H16Z')]],
  museo: ['Horario del museo', C.marron, () => [R('M0-22L22-10V-5H-22V-10ZM-22 14H22V20H-22Z'), B('M-14-2V12M0-2V12M14-2V12', 6)]],
  carrera: ['Tiempos de la carrera', C.naranja, () => [circ(0, 3, 17, pinta('none', 5, '#fff')), B('M0 3V-7M0-20V-14M-6-21H6M13-12l4-4')]],
  tele: ['Programas de la tele', '#C2408F', () => [rect(-22, -12, 44, 30, { fill: '#fff' }, 5), B('M-10-22L0-12L10-22')]],
  excursion: ['Plan de la excursión', C.verdeOsc, () => [R('M-24 18L-6-16L4 2L10-8L24 18Z'), circ(14, -16, 5, { fill: '#fff' })]],
};
/** Una casilla: `9:05`, `12.4` (12,4), `lunes`, `_` (hueco) o `-` (nada). */
const celda = (t) => (t === '-' ? '−' : /^[\d.:]+$/.test(t) ? t.replace('.', ',') : palabra(t));
const horario = {
  id: 'horario',
  help: `Una tabla: \`horario:<tipo>:fila=casilla+casilla,fila=casilla+casilla\` (de 2 a 6 filas y de 1 a 5 casillas). Tipos: ${lista(TIPOS)}. Una casilla es una hora (\`9:05\`), un número (\`12.4\` sale «12,4»), una palabra, \`_\` (una interrogación) o \`-\` (vacía). Con \`+cab\` detrás del tipo, la primera fila es la cabecera: \`horario:cole+cab:hora=lunes+martes,9:00=mates+lengua\`. Con \`_\` en la esquina de la cabecera, se queda en blanco. Para que se lea en un móvil: pocas filas y palabras cortas (si se pasa de ancho, da error). \`_\` dentro de una palabra es un espacio; las tildes corrientes se ponen solas y, si falta alguna, se escribe con «/» detrás de la letra: \`camio/n\` (camión), \`pin/a\` (piña).`,
  list: () => ['bus:plaza=9:05+9:35+10:05,mercado=9:12+9:42+10:12,playa=9:25+9:55+10:25', 'cole+cab:hora=lunes+martes+jueves,9:00=mates+lengua+ingles,9:45=lengua+mates+musica,10:30=recreo+recreo+recreo', 'cine:el_dragon=16:15+18:40,la_isla=17:00+19:20,robots=16:30+_', 'cine+cab:pelicula=empieza+acaba,el_dragon=16:15+17:55,la_isla=17:00+18:35', 'tren+cab:_=sale+llega,tren_a=8:10+9:45,tren_b=8:40+10:00', 'carrera:leo=12.4,ines=11.95,omar=12.05', 'piscina+cab:_=abre+cierra,manana=10:00+13:30,tarde=16:00+20:30', 'excursion:9:15=salida,10:30=granja,13:00=comida,16:45=vuelta', 'barco:ida=9:00+12:30,vuelta=11:15+_', 'tele:17:30=dibujos,18:15=concurso,19:00=noticias', 'museo+cab:dia=abre+cierra,martes=9:30+14:00,sabado=10:00+20:00'],
  names: (p) => TIPOS[p.split(/[:+]/)[0]]?.[0],
  render(params) {
    const m = /^([a-z]+)(\+cab)?:(.+)$/.exec(params); if (!m || !Object.hasOwn(TIPOS, m[1])) fallo('horario', params, `tipos: ${lista(TIPOS)}`);
    const [titulo, color, icono] = TIPOS[m[1]]; const filas = m[3].split(',').map((f) => { const [a, b, sobra] = f.split('='); if (!b || sobra !== undefined) fallo('horario', params, `no entiendo la fila «${f}»: es fila=casilla+casilla`); return [a, ...b.split('+')]; });
    const K = filas[0].length; if (filas.length < 2 || filas.length > 6 || K > 6 || filas.some((f) => f.length !== K)) fallo('horario', params, 'de 2 a 6 filas, todas con las mismas casillas (de 1 a 5)');
    for (const c of filas.flat()) if (!(c === '_' || c === '-' || /^\d{1,3}(:\d\d)?([.]\d{1,2})?$/.test(c) || esRotulo(c))) fallo('horario', params, `no entiendo la casilla «${c}»`);
    const cab = Boolean(m[2]); const Z = 36; const H = 56; const alto = 64;
    let w = Array.from({ length: K }, (_, j) => Math.max(...filas.map((f) => (f[j] === '_' ? 60 : ancho(celda(f[j]), Z)))) + 30); const T0 = w.reduce((a, b) => a + b, 0); if (T0 > 640) fallo('horario', params, `mide ${Math.round(T0)} de ancho y el tope es 640: usa palabras más cortas o menos columnas`);
    const min = Math.max(400, ancho(titulo, 36) + 96); if (T0 < min) w = w.map((x) => x + (min - T0) / K);
    const T = w.reduce((a, b) => a + b, 0); const s = [rect(4, 4, T, alto + filas.length * H, pinta('#fff', 7), 16), P(`M4 ${alto + 4}V20A16 16 0 0 1 20 4H${n(T - 12)}A16 16 0 0 1 ${n(T + 4)} 20V${alto + 4}Z`, pinta(color, 7)), mover(icono(), 44, 36, 0.92), letra(titulo, 82, 36, 36, { ancla: 'i', color: '#fff' })];
    filas.forEach((f, i) => { const y = alto + 4 + i * H; if (cab && i === 0) s.push(rect(7.5, y + 3.5, T - 7, H - 3, { fill: '#E8ECFB' })); else if ((i + (cab ? 1 : 0)) % 2) s.push(rect(7.5, y + (i ? 0 : 3.5), T - 7, H - (i === filas.length - 1 ? 14 : 3), { fill: '#F6F8FF' })); });
    let x = 4; w.forEach((a, j) => { filas.forEach((f, i) => { const y = alto + 4 + (i + 0.5) * H; const c = f[j]; if (c === '_') { if (!(cab && i === 0 && j === 0)) s.push(hueco(x + a / 2, y, 56, 42, 34)); } else s.push(letra(celda(c), j ? x + a / 2 : x + 18, y, Z, { ancla: j ? 'c' : 'i', color: j && !(cab && i === 0) ? C.tinta : '#2B3FA0' })); }); x += a; if (j < K - 1) s.push(linea(x, alto + 8, x, alto + filas.length * H, 3, C.gris)); });
    return lamina(T + 8, alto + filas.length * H + 8, s);
  },
};

const MESES = { enero: 31, febrero: 29, marzo: 31, abril: 30, mayo: 31, junio: 30, julio: 31, agosto: 31, septiembre: 30, octubre: 31, noviembre: 30, diciembre: 31 };
const DIAS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];
const hojaDia = {
  id: 'hoja-dia',
  help: '`hoja-dia:12:junio` u `hoja-dia:12:junio:viernes`: la hoja de un día de un calendario de pared. `_` en el número o en el día de la semana pone una interrogación.',
  list: () => ['12:junio', '31:diciembre:jueves', '1:marzo:_', '_:octubre:lunes'], names: () => 'Hoja de calendario de un día',
  render(params) {
    const [d, m, s, sobra] = String(params).split(':'); if (!Object.hasOwn(MESES, m) || !(d === '_' || (entero(d) >= 1 && entero(d) <= MESES[m])) || (s !== undefined && s !== '_' && !DIAS.includes(s)) || sobra !== undefined) fallo('hoja-dia', params, 'es DIA:mes[:dia-de-la-semana], y ese día tiene que existir');
    return lamina(380, 380, [rect(14, 28, 352, 344, pinta('#fff', 7), 18), P('M14 124V46A18 18 0 0 1 32 28H348A18 18 0 0 1 366 46V124Z', pinta(C.rojo, 7)), [110, 270].map((x) => rect(x - 9, 6, 18, 46, pinta(C.gris, 5), 9)), letra(palabra(m), 190, 86, 52, { color: '#fff', max: 320 }), d === '_' ? hueco(190, s ? 210 : 246, 130, 126, 100) : letra(d, 190, s ? 214 : 248, s ? 170 : 210, { peso: 14 }), s === '_' ? hueco(190, 326, 180, 52, 42) : s ? letra(palabra(s), 190, 326, 48, { color: C.azulOsc }) : '']);
  },
};
const hojaMes = {
  id: 'hoja-mes',
  help: '`hoja-mes:MES:DIAS:EMPIEZA[:MARCAS]`: el mes entero con su nombre (o `_`), de 28 a 31 días, empezando en l, m, x, j, v, s o d. Marcas con `+`: días (`12+15`), un tramo pintado (`8-14`) y días tapados con interrogación (`x20`). Pesa la cuarta parte que `calendario:`.',
  list: () => ['junio:30:l', 'febrero:28:x:14', 'mayo:31:v:4-10', 'octubre:31:j:9+23', '_:30:d:x18'], names: () => 'Hoja de calendario de un mes',
  render(params) {
    const [m, t, e, q, sobra] = String(params).split(':'); const N = entero(t); const ini = e?.length === 1 ? 'lmxjvsd'.indexOf(e) : -1; const max = MESES[m] ?? 31; const min = m === 'febrero' ? 28 : m === '_' ? 28 : max; if ((m !== '_' && !Object.hasOwn(MESES, m)) || !(N >= min && N <= max) || ini < 0 || sobra !== undefined) fallo('hoja-mes', params, 'es mes:DIAS:letra del primer día, con los días que tiene ese mes');
    const una = new Set(); const tramo = new Set(); const tapa = new Set(); for (const x of q ? q.split('+') : []) { const z = /^(x?)(\d{1,2})(?:-(\d{1,2}))?$/.exec(x); const [a, b] = [Number(z?.[2]), Number(z?.[3] ?? z?.[2])]; if (!z || a < 1 || b > N || b < a || (z[1] && z[3])) fallo('hoja-mes', params, `no entiendo la marca «${x}»`); for (let d = a; d <= b; d++) (z[1] ? tapa : z[3] ? tramo : una).add(d); }
    const T = 66; const A = 50; const f = Math.ceil((N + ini) / 7); const W = 7 * T + 30; const H = 112 + f * A + 12; const s = [rect(4, 4, W - 8, H - 8, pinta('#fff', 7), 20), P(`M4 62V24A20 20 0 0 1 24 4H${W - 24}A20 20 0 0 1 ${W - 4} 24V62Z`, pinta(C.azul, 7)), letra(m === '_' ? '?' : palabra(m), W / 2, 34, 42, { color: '#fff' })];
    for (let i = 0; i < 7; i++) s.push(letra('LMXJVSD'[i], 15 + (i + 0.5) * T, 88, 34, { color: i > 4 ? C.rojoOsc : C.azulOsc }));
    for (let d = 1; d <= N; d++) { const p = d - 1 + ini; const x = 15 + ((p % 7) + 0.5) * T; const y = 112 + (Math.floor(p / 7) + 0.5) * A; if (tramo.has(d)) s.push(rect(x - T / 2, y - 21, T, 42, { fill: '#FFE08A' })); if (una.has(d)) s.push(circ(x, y, 24, { fill: C.senal })); s.push(tapa.has(d) ? hueco(x, y, 48, 42, 34) : letra(String(d), x, y, 34, { color: una.has(d) ? '#fff' : p % 7 > 4 ? C.rojoOsc : C.tinta })); }
    return lamina(W, H, s);
  },
};
export const familias = [horario, hojaDia, hojaMes];
