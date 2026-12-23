// Señales de tráfico de España (versión sencilla), semáforos y música en pentagrama.
import { C, P, circ, fallo, g, linea, lista, mover, pinta, poli, rect, svg, texto } from './_trazo.mjs';
import { MUSICA } from './_letras.mjs';

const R = '#E0252F'; const A = '#1F5FBF'; const N = '#1B1A2B';
const disco = (dentro) => [circ(200, 200, 188, { fill: R }), circ(200, 200, 146, { fill: '#fff' }), dentro];
const azul = (dentro) => [circ(200, 200, 188, { fill: A }), circ(200, 200, 178, pinta('none', 5, '#fff')), dentro];
const cuadro = (dentro) => [rect(14, 14, 372, 372, { fill: A }, 34), rect(26, 26, 348, 348, pinta('none', 5, '#fff'), 26), dentro];
const triangulo = (dentro) => [poli([[200, 34], [382, 350], [18, 350]], pinta(R, 30, R)), poli([[200, 98], [326, 316], [74, 316]], pinta('#fff', 10, '#fff')), dentro];
const barra = P('M96 96L304 304', pinta('none', 30, R));
/** Persona andando: cabeza en (0,-70), pies en y = 70. */
const persona = (x, y, k, col = N) => mover([circ(6, -66, 15, { fill: col }), P('M2-40L-6 6', pinta('none', 26, col)), P('M-4 6L-26 68M-2 6L16 30L26 68M0-38L-28-14L-34 10M4-38L22-14L36-6', pinta('none', 13, col))], x, y, k);
const bici = (x, y, k, col = N) => mover([circ(-56, 22, 36, pinta('none', 10, col)), circ(56, 22, 36, pinta('none', 10, col)), P('M-56 22L-24-26H34L56 22M-24-26L4 22H-56M4 22L34-26M-30-40H-12M28-46L34-26M28-46H46', pinta('none', 9, col))], x, y, k);
const flecha = (d, x, y, a, col = '#fff', ancho = 32) => [P(d, { ...pinta('none', ancho, col), strokeLinecap: 'butt', strokeLinejoin: 'miter' }), mover(poli([[-46, 6], [0, -50], [46, 6]], { fill: col }), x, y, 1, a)];
const coche = (x, y, col) => mover([P('M-34 34V-2L-24-34H24L34-2V34Z', pinta(col, 6, col)), P('M-20-4L-15-24H15L20-4Z', { fill: '#fff' }), rect(-32, 30, 16, 16, { fill: col }), rect(16, 30, 16, 16, { fill: col }), circ(-20, 14, 6, { fill: '#fff' }), circ(20, 14, 6, { fill: '#fff' })], x, y);
const semaforo = (i) => [rect(118, 16, 164, 368, pinta('#2B2E45', 8), 34), [R, '#FFB91F', '#33B249'].map((c, j) => [circ(200, 80 + j * 120, 48, { fill: j === i ? c : '#4A4E6B' }), j === i ? P(`M${172} ${74 + j * 120}q4-22 24-26`, pinta('none', 8, '#fff')) : ''])];
const quieto = (y) => mover([circ(0, -34, 11, { fill: R }), rect(-12, -20, 24, 34, { fill: R }, 6), P('M-6 12V40M6 12V40', pinta('none', 10, R))], 200, y, 1.35);

const S = {
  stop: ['Stop (detención obligatoria)', () => [poli(Array.from({ length: 8 }, (_, i) => [200 + 190 * Math.sin((i * 45 + 22.5) * Math.PI / 180), 200 - 190 * Math.cos((i * 45 + 22.5) * Math.PI / 180)]), { fill: R }), poli(Array.from({ length: 8 }, (_, i) => [200 + 176 * Math.sin((i * 45 + 22.5) * Math.PI / 180), 200 - 176 * Math.cos((i * 45 + 22.5) * Math.PI / 180)]), pinta('none', 9, '#fff')), texto('STOP', 200, 200, 118, { color: '#fff' })]],
  'ceda-el-paso': ['Ceda el paso', () => [poli([[200, 366], [382, 50], [18, 50]], pinta(R, 30, R)), poli([[200, 286], [310, 94], [90, 94]], pinta('#fff', 12, '#fff'))]],
  'entrada-prohibida': ['Entrada prohibida', () => [circ(200, 200, 188, { fill: R }), rect(66, 168, 268, 64, { fill: '#fff' }, 6)]],
  'circulacion-prohibida': ['Circulación prohibida', () => disco('')],
  'velocidad-30': ['Velocidad máxima 30', () => disco(texto('30', 200, 200, 170, { color: N }))], 'velocidad-50': ['Velocidad máxima 50', () => disco(texto('50', 200, 200, 170, { color: N }))], 'velocidad-120': ['Velocidad máxima 120', () => disco(texto('120', 200, 200, 138, { color: N }))],
  'prohibido-adelantar': ['Adelantamiento prohibido', () => disco([coche(144, 200, R), coche(256, 200, N)])],
  'prohibido-peatones': ['Prohibido el paso a peatones', () => disco([persona(200, 200, 1.35), barra])], 'prohibido-bicis': ['Prohibidas las bicicletas', () => disco([bici(200, 200, 1.05), barra])],
  'prohibido-girar-derecha': ['Prohibido girar a la derecha', () => disco([flecha('M160 300V196A26 26 0 0 1 186 170H240', 246, 170, 90, N), barra])], 'prohibido-girar-izquierda': ['Prohibido girar a la izquierda', () => disco([flecha('M240 300V196A26 26 0 0 0 214 170H160', 154, 170, -90, N), P('M304 96L96 304', pinta('none', 30, R))])],
  'prohibido-aparcar': ['Prohibido aparcar', () => [circ(200, 200, 188, { fill: R }), circ(200, 200, 146, { fill: A }), barra]],
  'peligro-ninos': ['Peligro: niños', () => triangulo([persona(166, 238, 0.9), persona(234, 252, 0.72)])], 'peligro-peatones': ['Peligro: paso de peatones', () => triangulo([P('M112 306L136 268M148 306L163 268M184 306L189 268M217 306L212 268M253 306L238 268M289 306L264 268', pinta('none', 14, N)), persona(200, 206, 0.85)])],
  'peligro-curva': ['Peligro: curva a la derecha', () => triangulo(flecha('M180 306V232L216 196', 220, 192, 45, N, 26))], 'peligro-semaforo': ['Peligro: semáforo', () => triangulo([rect(172, 146, 56, 152, { fill: N }, 14), circ(200, 174, 18, { fill: R }), circ(200, 222, 18, { fill: '#FFB91F' }), circ(200, 270, 18, { fill: '#33B249' })])],
  'peligro-animales': ['Peligro: animales sueltos', () => triangulo(mover([P('M118 214C118 202 126 196 138 196H226C236 196 240 188 246 180L238 170L252 174H268L282 170L274 180L288 202C290 212 280 216 270 212L262 218C258 236 254 246 252 254L252 304H238L234 260H170L166 268L166 304H152L148 262C136 252 126 236 126 222Z', { fill: N }), P('M122 206Q108 218 112 250', pinta('none', 7, N)), P('M206 256q10 14 20 0Z', { fill: N })], 34, 52, 0.82))],
  'peligro-obras': ['Peligro: obras', () => triangulo([circ(182, 176, 17, { fill: N }), P('M176 202L152 240L176 262L160 304M152 240L130 264L128 304M178 206L206 240L226 222', pinta('none', 17, N)), P('M196 214L250 286', pinta('none', 8, N)), P('M222 306Q258 246 296 306Z', { fill: N })])],
  'peligro-otros': ['Otros peligros', () => triangulo([rect(182, 146, 36, 96, { fill: N }, 14), circ(200, 278, 20, { fill: N })])],
  'peligro-nieve': ['Peligro: nieve o hielo', () => triangulo(mover([0, 60, 120].map((a) => g(P('M0-72V72M-20-58L0-40L20-58M-20 58L0 40L20 58', pinta('none', 10, N)), { transform: `rotate(${a})` })), 200, 234, 1))],
  'obligatorio-recto': ['Obligatorio seguir recto', () => azul(flecha('M200 320V140', 200, 134, 0, '#fff', 44))], 'obligatorio-derecha': ['Obligatorio girar a la derecha', () => azul(flecha('M156 318V204A28 28 0 0 1 184 176H246', 252, 176, 90, '#fff', 40))],
  // En España se rodea por la derecha: las flechas giran al revés que el reloj.
  rotonda: ['Rotonda (sentido giratorio)', () => azul(g([0, 120, 240].map((a) => mover([P('M9.3-88.500A89 89 0 0 1 86-23', { ...pinta('none', 34, '#fff'), strokeLinecap: 'butt' }), mover(poli([[-42, 4], [0, -58], [42, 4]], { fill: '#fff' }), 86, -23, 1, 174)], 200, 200, 1, a)), { transform: 'translate(400 0) scale(-1 1)' }))],
  'carril-bici': ['Vía para bicicletas', () => azul(bici(200, 200, 1.35, '#fff'))], 'via-peatonal': ['Camino para peatones', () => azul([persona(200, 200, 1.75, '#fff')])],
  'paso-de-peatones': ['Paso de peatones', () => cuadro([poli([[200, 70], [336, 318], [64, 318]], pinta('#fff', 10, '#fff')), P('M106 306L134 264M146 306L162 264M184 306L189 264M217 306L212 264M255 306L239 264M295 306L267 264', pinta('none', 15, N)), persona(200, 200, 0.95)])],
  aparcamiento: ['Aparcamiento', () => cuadro(texto('P', 200, 200, 330, { color: '#fff' }))], hospital: ['Hospital', () => cuadro([texto('H', 200, 200, 330, { color: '#fff' })])],
  'calle-sin-salida': ['Calle sin salida', () => cuadro([rect(182, 130, 36, 210, { fill: '#fff' }), rect(116, 84, 168, 52, pinta(R, 8, '#fff'))])],
  autopista: ['Autopista', () => cuadro([P('M130 340L176 70H190L166 340ZM270 340L224 70H210L234 340Z', { fill: '#fff' }), rect(84, 150, 232, 26, { fill: '#fff' }), rect(98, 176, 18, 40, { fill: '#fff' }), rect(284, 176, 18, 40, { fill: '#fff' })])],
  'semaforo-rojo': ['Semáforo en rojo', () => semaforo(0)], 'semaforo-ambar': ['Semáforo en ámbar', () => semaforo(1)], 'semaforo-verde': ['Semáforo en verde', () => semaforo(2)],
  'peatones-rojo': ['Semáforo de peatones en rojo', () => [rect(102, 20, 196, 360, pinta('#2B2E45', 8), 30), rect(122, 40, 156, 152, { fill: '#171930' }, 14), rect(122, 208, 156, 152, { fill: '#171930' }, 14), quieto(114)]],
  'peatones-verde': ['Semáforo de peatones en verde', () => [rect(102, 20, 196, 360, pinta('#2B2E45', 8), 30), rect(122, 40, 156, 152, { fill: '#171930' }, 14), rect(122, 208, 156, 152, { fill: '#171930' }, 14), persona(200, 284, 0.85, '#3ED860')]],
};
const senal = {
  id: 'senal', help: `\`senal:<cual>\`: ${lista(S)}.`, list: () => Object.keys(S), names: (p) => S[p]?.[0],
  render(p) { if (!Object.hasOwn(S, p)) fallo('senal', p, `hay: ${lista(S)}`); return svg(400, 400, S[p][1]()); },
};

// ---------- Música ----------
// Bravura: 100 unidades = 4 espacios del pentagrama; la nota va centrada en su línea.
const glifo = (k, x, y, esp, col = C.tinta) => mover(P(MUSICA[k][1], { fill: col }), x, y, esp / 25);
const NOTAS = { do: ['Do', -2], re: ['Re', -1], mi: ['Mi', 0], fa: ['Fa', 1], sol: ['Sol', 2], la: ['La', 3], si: ['Si', 4], 'do-agudo': ['Do agudo', 5], 're-agudo': ['Re agudo', 6], 'mi-agudo': ['Mi agudo', 7], 'fa-agudo': ['Fa agudo', 8] };
const E = 36; const Y0 = 236; // Y0: primera línea (mi)
const pentagrama = (w) => Array.from({ length: 5 }, (_, i) => linea(10, Y0 - i * E, w - 10, Y0 - i * E, 5));
/** Nota con su plica; `grado` cuenta desde la primera línea (0 = mi), de medio en medio espacio. */
function nota(grado, tipo, x, col = C.tinta) {
  const y = Y0 - (grado * E) / 2; const s = []; const ancho = (MUSICA[tipo === 'redonda' ? 'redonda' : tipo === 'blanca' ? 'blanca' : 'negra'][0] * E) / 25; const sube = grado < 4;
  if (grado === -2) s.push(linea(x - ancho * 0.8, y, x + ancho * 0.8, y, 5));
  if (tipo !== 'redonda') { const px = x + (sube ? 1 : -1) * (ancho / 2 - 2.5); const py = y + (sube ? -1 : 1) * E * 3.5; s.push(linea(px, y + (sube ? -5 : 5), px, py, 5, col)); if (tipo === 'corchea' || tipo === 'semicorchea') s.push(sube ? glifo(tipo === 'corchea' ? 'gancho' : 'gancho2', px - 2.5, py, E, col) : g(glifo(tipo === 'corchea' ? 'gancho' : 'gancho2', 0, 0, E, col), { transform: `translate(${px - 2.5} ${py}) scale(1 -1)` })); }
  s.push(glifo(tipo === 'redonda' || tipo === 'blanca' ? tipo : 'negra', x - ancho / 2, y, E, col)); return s;
}
const notas = {
  id: 'nota', help: `\`nota:<nota>\` en clave de sol: ${lista(NOTAS)} (el \`do\` es el de la línea adicional de abajo). Varias seguidas con \`+\` (hasta 5): \`nota:do+mi+sol\`.`, list: () => [...Object.keys(NOTAS), 'do+mi+sol'], names: (p) => (p.includes('+') ? 'Notas en el pentagrama' : NOTAS[p]?.[0]),
  render(p) { const ks = String(p).split('+'); if (ks.length > 5 || ks.some((k) => !Object.hasOwn(NOTAS, k))) fallo('nota', p, `notas: ${lista(NOTAS)}`); const w = 270 + ks.length * 90; return svg(w, 344, [pentagrama(w), glifo('sol', 28, Y0 - E, E), ks.map((k, i) => nota(NOTAS[k][1], 'negra', 214 + i * 90, ks.length === 1 ? C.senal : C.tinta))]); },
};
const FIG = { redonda: 'Redonda', blanca: 'Blanca', negra: 'Negra', corchea: 'Corchea', semicorchea: 'Semicorchea', 'dos-corcheas': 'Dos corcheas', 'silencio-redonda': 'Silencio de redonda', 'silencio-blanca': 'Silencio de blanca', 'silencio-negra': 'Silencio de negra', 'silencio-corchea': 'Silencio de corchea', 'silencio-semicorchea': 'Silencio de semicorchea', 'clave-de-sol': 'Clave de sol', 'clave-de-fa': 'Clave de fa', pentagrama: 'Pentagrama', sostenido: 'Sostenido', bemol: 'Bemol', becuadro: 'Becuadro' };
const musica = {
  id: 'musica', help: `Figuras y signos sueltos: \`musica:<cual>\`: ${lista(FIG)}.`, list: () => Object.keys(FIG), names: (p) => FIG[p],
  render(p) {
    if (!Object.hasOwn(FIG, p)) fallo('musica', p, `hay: ${lista(FIG)}`);
    const lineas = (w) => mover(pentagrama(w), 0, 36);
    if (p === 'pentagrama') return svg(480, 236, mover(pentagrama(480), 0, -46));
    if (p === 'clave-de-sol') return svg(300, 360, [lineas(300), glifo('sol', 100, Y0 + 36 - E, E)]);
    if (p === 'clave-de-fa') return svg(300, 360, [lineas(300), glifo('fa', 96, Y0 + 36 - 3 * E, E)]);
    if (p.startsWith('silencio')) { const t = p.slice(9); const y = Y0 + 36 - (t === 'redonda' ? 3 : 2) * E; return svg(200, 200, mover([lineas(200), glifo(`s${t}`, 100 - (MUSICA[`s${t}`][0] * E) / 50, y, E)], 0, -100)); }
    if (p === 'dos-corcheas') return svg(400, 400, [glifo('negra', 82, 310, 84), glifo('negra', 236, 310, 84), linea(176, 300, 176, 96, 12), linea(330, 300, 330, 96, 12), P('M170 84H336V122H170Z', { fill: C.tinta })]);
    const e = 84; const an = (k) => (MUSICA[k][0] * e) / 25;
    if (['sostenido', 'bemol', 'becuadro'].includes(p)) return svg(300, 360, glifo(p, 150 - an(p) / 2, p === 'bemol' ? 230 : 180, e));
    const cab = p === 'redonda' || p === 'blanca' ? p : 'negra'; const x = p.includes('corchea') ? 100 : 200 - an(cab) / 2; const px = x + an(cab) - 6;
    return svg(400, 400, [glifo(cab, x, p === 'redonda' ? 200 : 326, e), p === 'redonda' ? '' : linea(px, 318, px, 60, 12), p.includes('corchea') ? glifo(p === 'corchea' ? 'gancho' : 'gancho2', px - 6, 56, e) : '']);
  },
};
export const familias = [senal, notas, musica];
