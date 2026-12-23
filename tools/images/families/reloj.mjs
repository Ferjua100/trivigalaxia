// Reloj de agujas y reloj digital.
import { C, P, circ, entero, fallo, linea, mover, n, pinta, polar, rect, svg, texto } from './_trazo.mjs';

const ROMANOS = ['I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
/** Grados desde las 12: la aguja de las horas avanza con los minutos. */
export const angulos = (h, m) => ({ horas: (h % 12) * 30 + m / 2, minutos: m * 6 });

function leer(id, params, maxHora, minHora) {
  const [hh, mm, estilo] = String(params).split(':');
  const h = entero(hh); const m = entero(mm);
  if (!(h >= minHora && h <= maxHora)) fallo(id, params, `la hora va de ${minHora} a ${maxHora}`);
  if (!/^\d\d$/.test(mm) || !(m >= 0 && m <= 59)) fallo(id, params, 'los minutos van de 00 a 59, con dos cifras');
  return { h, m, estilo };
}
const aguja = (ang, largo, ancho, color) => mover([
  P(`M${-ancho / 2} 18L${-ancho / 2} ${-largo + ancho}L0 ${-largo - ancho / 3}L${ancho / 2} ${-largo + ancho}L${ancho / 2} 18Z`, { ...pinta(color, 6, color) }),
], 200, 200, 1, ang);

const CUARTOS = ['00', '15', '30', '45'];
const reloj = {
  id: 'reloj',
  help: '`reloj:H:MM` (hora de 1 a 12, minutos de 00 a 59; vale cualquiera, no solo las de la lista). Estilos: `reloj:3:30:romanos`, `reloj:3:30:rayas` (sin números). La aguja corta y roja marca la hora; la larga y azul, los minutos.',
  list: () => Array.from({ length: 12 }, (_, i) => CUARTOS.map((m) => `${i + 1}:${m}`)).flat().concat('10:10:romanos', '4:00:rayas'),
  names: (p) => { const { h, m } = leer('reloj', p, 12, 1); return `Reloj a las ${h}:${String(m).padStart(2, '0')}`; },
  render(params) {
    const { h, m, estilo } = leer('reloj', params, 12, 1);
    if (estilo !== undefined && !['romanos', 'rayas'].includes(estilo)) fallo('reloj', params, 'el estilo puede ser romanos o rayas');
    const a = angulos(h, m); const cosas = [];
    for (let i = 0; i < 60; i++) {
      const [x1, y1] = polar(200, 200, 165, i * 6); const largo = i % 5 ? 156 : estilo === 'rayas' ? 134 : 150;
      const [x2, y2] = polar(200, 200, largo, i * 6);
      cosas.push(linea(x1, y1, x2, y2, i % 5 ? 2.5 : estilo === 'rayas' ? 9 : 6, i % 5 ? C.grisOsc : C.tinta));
    }
    if (estilo !== 'rayas') {
      for (let i = 1; i <= 12; i++) {
        if (estilo === 'romanos') cosas.push(mover(texto(ROMANOS[i - 1], 0, 0, 34), ...polar(200, 200, 126, i * 30), 1, i > 3 && i < 9 ? i * 30 + 180 : i * 30));
        else cosas.push(texto(String(i), ...polar(200, 200, 127, i * 30), 41));
      }
    }
    return svg(400, 400, [
      circ(200, 200, 186, { fill: C.amarillo, stroke: C.tinta, strokeWidth: 7 }), circ(200, 200, 169, { fill: '#fff', stroke: C.tinta, strokeWidth: 5 }), cosas,
      aguja(a.minutos, estilo === 'rayas' ? 118 : 95, 14, C.azul), aguja(a.horas, estilo === 'rayas' ? 72 : 58, 21, C.rojo), circ(200, 200, 14, { fill: C.tinta }),
    ]);
  },
};

// Siete segmentos: a arriba, b y c derecha, d abajo, e y f izquierda, g centro.
const SEG = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
const LUGAR = { a: [0, 0, 0], g: [0, 60, 0], d: [0, 120, 0], f: [-3, 3, 1], b: [57, 3, 1], e: [-3, 63, 1], c: [57, 63, 1] };
export function cifra(d, x, y, color) {
  const palo = (k) => { const [px, py, v] = LUGAR[k]; return v ? P(`M${n(px)} ${py + 3}l7 7v37l-7 7l-7-7v-37z`, { fill: color }) : P(`M${px + 3} ${py}l7-7h37l7 7l-7 7h-37z`, { fill: color }); };
  return mover([...SEG[d]].map(palo), x, y);
}
const digital = {
  id: 'reloj-digital',
  help: '`reloj-digital:HH:MM` de 0:00 a 23:59 (vale cualquiera). Con `reloj-digital:07:05` se ve el cero delante.',
  list: () => ['7:00', '8:15', '9:30', '10:45', '12:00', '13:00', '15:30', '17:45', '20:15', '21:05', '0:00', '23:59'],
  names: (p) => `Reloj digital: ${p}`,
  render(params) {
    const { h, m, estilo } = leer('reloj-digital', params, 23, 0);
    if (estilo !== undefined) fallo('reloj-digital', params, 'no tiene estilos');
    const hh = String(params).split(':')[0].padStart(1, '0'); const mm = String(m).padStart(2, '0'); const on = '#38E2B0';
    if (hh.length > 2 || Number(hh) !== h) fallo('reloj-digital', params, 'la hora lleva una o dos cifras');
    const x = (i) => 74 + i * 80 + (i > 1 ? 34 : 0);
    return svg(480, 280, [
      P('M110 250l-16 20M370 250l16 20', pinta('none', 14)), rect(20, 20, 440, 235, pinta(C.morado, 7), 42), rect(48, 48, 384, 179, pinta('#1C2344', 5), 22),
      hh.length === 2 ? cifra(Number(hh[0]), x(0), 78, on) : '', cifra(Number(hh.at(-1)), x(1), 78, on),
      circ(235, 118, 8, { fill: on }), circ(235, 162, 8, { fill: on }), cifra(Number(mm[0]), x(2), 78, on), cifra(Number(mm[1]), x(3), 78, on),
    ]);
  },
};
export const familias = [reloj, digital];
