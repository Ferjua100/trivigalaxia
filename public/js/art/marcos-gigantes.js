// TriviGalaxia · Arte — los marcos de los crucigramas gigantes (docs/CRUCIGRAMAS.md §13), uno por mapa. Aquí, los de los doce primeros; los
// otros ocho, en marcos-ilustrados.js. Los usa avatars.js.
//
// Cada estilo recibe { cs, d, anim, tw } y devuelve nodos en el lienzo de los marcos: el avatar es un disco de radio 47 con centro
// en (50, 50) y se ve de −15 a 115. Reglas: nada entra más de 5 unidades en el disco por encima de y = 72 (la cara vive ahí), las piezas
// que dan nombre al marco miden 13 unidades o más (5 px en un avatar de 48) y los colores salen de shared/catalog.js.
import { g, P, C, E, R, f, stroke, tint, shade, ink, starD, spark, polar, use } from './core.js';

export const around = (n, make, off = 0) => Array.from({ length: n }, (_, i) => make(i, off + i * 360 / n));
/** Lleva unos nodos a un punto del anillo. Dentro, −y mira hacia fuera. a en grados: 0 derecha, 90 abajo, 270 arriba. */
export const at = (a, r, nodes, { s = 1, giro = 0, cls } = {}) => { const [x, y] = polar(50, 50, r, a); return g({ transform: `translate(${x} ${y}) rotate(${f(a + 90 + giro)})${s === 1 ? '' : ` scale(${s})`}` }, cls ? [g({ class: cls }, nodes)] : nodes); };
/** Lo mismo, pero sin girar: siempre derecho. */
export const recto = (a, r, nodes, { s = 1, giro = 0, cls } = {}) => { const [x, y] = polar(50, 50, r, a); return g({ transform: `translate(${x} ${y})${giro ? ` rotate(${giro})` : ''}${s === 1 ? '' : ` scale(${s})`}` }, cls ? [g({ class: cls }, nodes)] : nodes); };
export const arco = (r, a0, a1) => `M${polar(50, 50, r, a0).join(' ')}A${r} ${r} 0 ${Math.abs(a1 - a0) > 180 ? 1 : 0} ${a1 > a0 ? 1 : 0} ${polar(50, 50, r, a1).join(' ')}`;
/** Trozo de anillo entre dos radios y dos ángulos. */
export const teja = (r0, r1, a0, a1) => `${arco(r1, a0, a1)}L${polar(50, 50, r0, a1).join(' ')}A${r0} ${r0} 0 0 0 ${polar(50, 50, r0, a0).join(' ')}Z`;
export const brillo = (r, w = 1.8, op = 0.65) => P(arco(r, 196, 282), null, stroke('#FFFFFF', w, { opacity: op }));
export const banda = (r, w, relleno, tinta, luz = true) => [C(50, 50, r, null, { stroke: tinta, 'stroke-width': w + 2.8 }), C(50, 50, r, null, { stroke: relleno, 'stroke-width': w }), luz ? brillo(r + w * 0.18, w * 0.26) : null];

export const GIANT_FRAMES = {
  /* El barrio: guirnalda de banderines de tela con sus pespuntes. */
  bunting({ cs, d, anim, tw }) {
    const [rojo, oro, agua, blanco] = cs, cuerda = '#8A5A3C';
    const paño = (c, i) => [
      P('M-12.2 1.5H12.2L1.3 -15Q0-16.6-1.3-15Z', d.lin([[0, tint(c, 0.32)], [1, c]], 0, 1, 0, 0), stroke(ink(c, 0.5), 1.7)),
      i % 2 ? P(starD(0, -4.4, 3.9, 1.95, 5, 90), blanco) : P('M-7-3.2H7M-3.6-7.9H3.6', null, stroke(blanco, 2.1, { opacity: 0.95 })),
    ];
    const lazo = g({ transform: 'translate(50 103)' }, [
      P('M-2 1L-9 11L-4.6 10.6L-3.4 14.4L2 3ZM2 1L9 11L4.6 10.6L3.4 14.4L-2 3Z', shade(rojo, 0.12), stroke(ink(rojo, 0.5), 1.4)),
      P('M0 0C-6-9-17-9-16.4-1C-16 7-6 6 0 0C6-9 17-9 16.4-1C16 7 6 6 0 0Z', d.lin([[0, tint(rojo, 0.3)], [1, rojo]]), stroke(ink(rojo, 0.5), 1.7)),
      C(0, -0.4, 4, tint(rojo, 0.15), stroke(ink(rojo, 0.5), 1.6)), P('M-12.4-3.6Q-9.6-5.4-6.8-3.4', null, stroke('#FFFFFF', 1.4, { opacity: 0.75 })),
    ]);
    return [
      around(12, (i, a) => at(a, 48.4, paño([rojo, oro, agua][i % 3], i), { cls: anim ? `tga-flick tga-d${(i % 5) + 1}` : null }), -75),
      banda(47.6, 3.6, d.lin([[0, '#FFFFFF'], [1, '#F3DDB6']]), ink(cuerda, 0.8), false),
      P(around(20, (i, a) => arco(47.6, a, a + 7)).join(''), null, stroke(cuerda, 1.2)),
      lazo, g({ fill: '#FFFFFF', stroke: ink(rojo, 0.5), 'stroke-width': 0.6 }, [spark(...polar(50, 50, 66, 225), 4.4, false, { class: tw(0) }), spark(...polar(50, 50, 68, 315), 3.8, false, { class: tw(2) })]),
    ];
  },

  /* El campamento: noche estrellada, pinos y una fogata abajo. */
  campfire({ cs, d, anim, tw }) {
    const [naranja, oro, pino, noche] = cs, ip = ink(pino, 0.55);
    const abeto = d.sym(g(null, [P('M-1.8 2V-3H1.8V2Z', '#8A5A3C', stroke('#4E2F1E', 1.2)), P('M0-17L5.6-9.6H3.4L8.4-1.6H-8.4L-3.4-9.6H-5.6Z', d.lin([[0, tint(pino, 0.5)], [1, tint(pino, 0.12)]]), stroke(ip, 1.7)), P('M-1.4-13L-3-10.6M-3.2-7.4L-5.4-3.8', null, stroke(tint(pino, 0.6), 1.2))]));
    const fuego = g({ transform: 'translate(50 109)' }, [
      C(0, -9, 21, d.rad([[0, oro, 0.75], [1, oro, 0]], 0.5, 0.5, 0.5)),
      P('M-14 4L13-3M14 4L-13-3', null, stroke('#4E2F1E', 7)), P('M-14 4L13-3M14 4L-13-3', null, stroke('#A9683C', 4.2)), C(-14, 4, 1.4, '#F2CC9A'), C(14, 4, 1.4, '#F2CC9A'),
      g({ class: anim ? 'tga-flick' : null }, [P('M-10.6-3C-13-13-4.4-14-5-24C2-20 3.4-14 3-10.6C5-12 5.6-14.4 5.4-16.4C12-10 12.4-3 8-.6Q0 3-7.6-.6Q-10-1.6-10.6-3Z', d.lin([[0, naranja], [1, '#E5452F']]), stroke(ink('#E5452F', 0.55), 1.8)), P('M-5-2C-6.4-8-.8-9-.8-14.4C4.4-10 6-4.6 4-1.6Q0 .8-5-2Z', oro), P('M-1.8-2C-2-5 1-6 1.2-8C3.4-5 3-2.6 1.6-1.6Z', '#FFF8DC')]),
    ]);
    return [
      [198, 222, 246, 294, 318, 342].map((a, i) => at(a, 52.4, [use(abeto)], { s: [0.86, 1.3, 0.94, 0.94, 1.3, 0.86][i] })),
      banda(49.6, 7.6, d.lin([[0, tint(noche, 0.26)], [0.6, noche], [1, '#12203A']]), '#0E1830', false),
      P(arco(49.6, 18, 162), null, stroke(ip, 7.6, { 'stroke-linecap': 'butt' })), P(arco(49.8, 18, 162), null, stroke(d.lin([[0, tint(pino, 0.3)], [1, pino]]), 5.6, { 'stroke-linecap': 'butt' })),
      g({ fill: '#FFF6D0' }, [[186, 1.9], [210, 1.3], [234, 2], [256, 1.3], [285, 1.4], [307, 2], [331, 1.3], [354, 1.9]].map(([a, r], i) => P(starD(...polar(50, 50, 49.6, a), r * 1.5, r * 0.7), false, { class: tw(i) }))),
      recto(270, 55, [C(0, 0, 14, d.rad([[0, '#FFF6D0', 0.55], [1, '#FFF6D0', 0]], 0.5, 0.5, 0.5)), P('M3.4-8.6A9 9 0 1 0 8.6 3.8A7.4 7.4 0 0 1 3.4-8.6Z', d.lin([[0, '#FFFBE6'], [1, oro]]), stroke(ink(oro, 0.5), 1.7))]),
      fuego,
    ];
  },

  /* El parque: una noria de bombillas con ocho cabinas que cuelgan siempre derechas. */
  ferris({ cs, d, anim, tw }) {
    const [rosa, oro, azul, blanco] = cs, i1 = ink(rosa, 0.42), colores = [azul, oro, '#7ED957', '#FF9B4A', azul, oro, '#7ED957', '#FF9B4A'];
    const cabina = (c) => [
      P('M0-8.4V-4', null, stroke(i1, 2)), P('M-6.6-2.4V2.6M6.6-2.4V2.6', null, stroke(i1, 1.6)),
      P('M-8-2.2Q-7.6-9.4 0-9.4Q7.6-9.4 8-2.2Z', d.lin([[0, tint(c, 0.4)], [1, c]]), stroke(ink(c, 0.48), 1.7)), P('M-7.6 1.4H7.6L6.2 7.2Q6 8.6 4.6 8.6H-4.6Q-6 8.6-6.2 7.2Z', d.lin([[0, tint(c, 0.25)], [1, shade(c, 0.14)]]), stroke(ink(c, 0.48), 1.7)),
      P('M-4.8-5.4Q-3.6-7.4-1.4-7.6', null, stroke(blanco, 1.4, { opacity: 0.8 })),
    ];
    return [
      P('M31 91L18 113M69 91L82 113', null, stroke(i1, 8)), P('M31 91L18 113M69 91L82 113', null, stroke('#8E63E8', 4.6)), P('M9 113.4H29M71 113.4H91', null, stroke(i1, 3.4)),
      banda(49.8, 7.4, d.lin([[0, tint(rosa, 0.4)], [0.55, rosa], [1, shade(rosa, 0.2)]], 0.15, 0, 0.85, 1), i1, false),
      g({ fill: '#FFF3B8', stroke: ink(oro, 0.55), 'stroke-width': 0.9 }, around(24, (i, a) => C(...polar(50, 50, 49.8, a), i % 2 ? 1.6 : 2.3, false, { class: i % 2 ? null : tw(i >> 1) }), 7.5)),
      around(8, (i, a) => recto(a, 55.6, cabina(colores[i]), { s: 0.98, cls: anim ? `tga-sway tga-d${(i % 5) + 1}` : null }), -90),
    ];
  },

  /* La isla pirata: la rueda del timón, con sus ocho cabillas y el latón brillante. */
  helm({ cs, d }) {
    const [madera, osc, oro] = cs, im = ink(osc, 0.8), io = ink(oro, 0.5);
    const cabilla = d.sym(g(null, [P('M-3 3V-4.6Q-3-6-4-7.4Q-5.6-10.4-3.4-13.6Q-2-15.8 0-15.8Q2-15.8 3.4-13.6Q5.6-10.4 4-7.4Q3-6 3-4.6V3Z', d.lin([[0, shade(madera, 0.1)], [0.35, tint(madera, 0.45)], [1, osc]], 0, 0, 1, 0), stroke(im, 1.8)), P('M-4.4-3.6H4.4', null, stroke(io, 3.8)), P('M-4.2-3.6H4.2', null, stroke(oro, 2)), P('M-1.6-8.4Q-2.4-11-1.2-12.8', null, stroke('#FFFFFF', 1.3, { opacity: 0.7 }))]));
    return [
      around(8, (i, a) => at(a, i % 2 ? 53.4 : 50.6, [use(cabilla)], { s: i % 2 ? 1.18 : 0.96 }), -90),
      banda(50, 9.6, d.lin([[0, tint(madera, 0.42)], [0.5, madera], [1, osc]], 0.15, 0, 0.85, 1), im, false),
      P(around(8, (i, a) => `M${polar(50, 50, 45.6, a).join(' ')}L${polar(50, 50, 54.4, a).join(' ')}`, 22.5 - 90).join(''), null, stroke(im, 1.2, { opacity: 0.7 })),
      P(around(8, (i, a) => arco(51.6, a + 6, a + 24)).join(''), null, stroke(osc, 1, { opacity: 0.55 })), brillo(52.4, 1.9, 0.6),
      C(50, 50, 45.2, null, { stroke: io, 'stroke-width': 3.6 }), C(50, 50, 45.2, null, { stroke: d.lin([[0, tint(oro, 0.6)], [0.5, oro], [1, shade(oro, 0.25)]], 0.15, 0, 0.85, 1), 'stroke-width': 1.9 }),
      g({ fill: d.rad([[0, tint(oro, 0.6)], [1, shade(oro, 0.18)]]), stroke: io, 'stroke-width': 1.1 }, around(8, (i, a) => C(...polar(50, 50, 50.4, a), 2.7, false), -90)),
      recto(90, 51.5, [P('M0-11.6V9M-6.4-5.6H6.4M-11 1.4Q-9 11.4 0 11.4Q9 11.4 11 1.4', null, stroke(im, 7)), C(0, -13, 3.6, null, stroke(im, 5.6)), P('M0-11.6V9M-6.4-5.6H6.4M-11 1.4Q-9 11.4 0 11.4Q9 11.4 11 1.4', null, stroke(oro, 3.8)), C(0, -13, 3.6, null, stroke(oro, 2.4)), P('M-1-8V6', null, stroke('#FFFFFF', 1.1, { opacity: 0.8 }))], { s: 0.86 }),
    ];
  },

  /* La casa de la abuela: tapete de ganchillo con su cinta y unos botones cosidos. */
  doily({ cs, d, anim }) {
    const [crema, rosa, vino] = cs, ic = ink('#C9A46B', 0.55);
    const boton = (c, a, s, giro) => at(a, 51.4, [C(0.6, 1.2, 8.4, ink(c, 0.4), { opacity: 0.4 }), C(0, 0, 8, d.rad([[0, tint(c, 0.45)], [0.7, c], [1, shade(c, 0.15)]]), stroke(ink(c, 0.48), 1.7)), C(0, 0, 5.4, null, { stroke: shade(c, 0.22), 'stroke-width': 1.1 }), P('M-1.9-1.9L1.9 1.9M1.9-1.9L-1.9 1.9', null, stroke('#FFFFFF', 1.4)), g({ fill: ink(c, 0.4) }, [[-1.9, -1.9], [1.9, -1.9], [-1.9, 1.9], [1.9, 1.9]].map(([x, y]) => C(x, y, 1.15, false)))], { s, giro, cls: anim ? 'tga-wob' : null });
    return [
      P(around(16, (i, a) => { const [x, y] = polar(50, 50, 54.6, a); return `M${f(x - 9)} ${y}a9 9 0 1 0 18 0a9 9 0 1 0-18 0Z`; }).join(''), crema, stroke(ic, 2.6)),
      P(around(16, (i, a) => { const [x, y] = polar(50, 50, 54.6, a); return `M${f(x - 9)} ${y}a9 9 0 1 0 18 0a9 9 0 1 0-18 0Z`; }).join(''), crema),
      g({ fill: rosa, stroke: shade(rosa, 0.2), 'stroke-width': 0.9 }, around(16, (i, a) => C(...polar(50, 50, 58, a), 2.5, false))),
      P(around(16, (i, a) => { const p = (r, b) => polar(50, 50, r, b).join(' '); return `M${p(55.4, a - 6)}A9 9 0 0 1 ${p(55.4, a + 6)}`; }).join(''), null, stroke('#E8C99A', 1.3)),
      C(50, 50, 49, null, { stroke: ic, 'stroke-width': 9 }), C(50, 50, 49, null, { stroke: crema, 'stroke-width': 7 }),
      P(around(32, (i, a) => teja(47, 51.2, a, a + 6)).join(''), i2(d, rosa, vino), { stroke: '#FFFFFF', 'stroke-width': 0.5, 'stroke-opacity': 0.6 }),
      boton(vino, 128, 1.18, 12), boton('#5BB8B0', 90, 0.94, 30), boton('#F2B84B', 60, 0.8, -14), boton(rosa, 304, 0.94, 20),
    ];
  },

  /* El Gran Hotel: el llavero dorado, con su llave, la chapa de la habitación y el timbre. */
  keys({ cs, d, anim }) {
    const [oro, osc, rojo] = cs, io = ink(oro, 0.42), lg = d.lin([[0, tint(oro, 0.65)], [0.45, oro], [1, osc]], 0.15, 0, 0.85, 1);
    const llave = [
      P('M-3.2-10H3.2V-34Q3.2-37 0-37Q-3.2-37-3.2-34ZM3-33H11V-28.4H7.6V-26H3ZM3-22.6H9V-18H3Z', lg, stroke(io, 2)), P('M-1-14V-33', null, stroke('#FFFFFF', 1.4, { opacity: 0.75 })),
      P('M0-13.4C-5-13.4-6.6-9-5-6.4C-10-8-14-4-12.6.8C-11.6 5-6 6 0 4.6C6 6 11.6 5 12.6.8C14-4 10-8 5-6.4C6.6-9 5-13.4 0-13.4Z', lg, stroke(io, 2)), C(-6.8, -1, 2.3, io), C(6.8, -1, 2.3, io), C(0, -8, 2, io), P('M-9.6-3.4Q-8.6-5-6.8-5', null, stroke('#FFFFFF', 1.4, { opacity: 0.8 })),
    ];
    const chapa = [
      P('M0 2V-7', null, stroke(io, 3.6)), P('M0 2V-7', null, stroke(tint(oro, 0.3), 1.6)),
      P('M0-6L11.6-15V-31.6Q11.6-36 7.2-36H-7.2Q-11.6-36-11.6-31.6V-15Z', d.lin([[0, rojo], [1, tint(rojo, 0.22)]]), stroke(ink(rojo, 0.5), 2)), P('M0-9.6L8.6-16.6V-31Q8.6-33 6.6-33H-6.6Q-8.6-33-8.6-31V-16.6Z', null, stroke(tint(oro, 0.35), 1.2)),
      C(0, -11.4, 1.7, tint(oro, 0.4), stroke(io, 1)), g({ transform: 'rotate(180 0 -24)' }, [P(starD(0, -23.6, 6.2, 3), '#FFE9A8', stroke(io, 1.1))]),
    ];
    return [
      banda(50, 5.6, lg, io), C(50, 50, 55, null, { stroke: io, 'stroke-width': 4.4 }), C(50, 50, 55, null, { stroke: lg, 'stroke-width': 2.2 }), P(arco(52.6, 60, 150), null, stroke(io, 1, { opacity: 0.6 })),
      at(43, 53, llave, { s: 0.84, cls: anim ? 'tga-wob' : null }), at(137, 52, chapa, { s: 0.86 }),
      recto(270, 52.6, [P('M-15 5.6H15', null, stroke(ink(rojo, 0.5), 7.4)), P('M-15 5.6H15', null, stroke(rojo, 4)), P('M-12.6 2.4Q-12.6-9.4 0-9.4Q12.6-9.4 12.6 2.4Z', lg, stroke(io, 2)), C(0, -11.6, 2.5, tint(oro, 0.3), stroke(io, 1.5)), P('M-8.6-.6Q-8-5.6-3.4-6.6', null, stroke('#FFFFFF', 1.8, { opacity: 0.85 }))], { s: 0.95 }),
    ];
  },

  /* El teatro: el telón abierto, con flecos y borlas doradas, y el entarimado del escenario. */
  curtain({ cs, d }) {
    const [rojo, osc, oro] = cs, ir = '#3E0508', io = ink(oro, 0.5), tela = d.lin([[0, osc], [0.2, tint(rojo, 0.12)], [0.42, shade(rojo, 0.2)], [0.62, tint(rojo, 0.2)], [0.82, rojo], [1, osc]], 0, 0, 1, 0);
    // cada paño baja por fuera del disco, se recoge a media altura y vuelve a abrirse
    const paño = 'M-13-9H36C20 0 7.4 13 3.6 34Q1.4 48 3 57.4Q-3 62-11 60Q-14 24-13-9Z', bajo = 'M-10.6 62Q-3 64 3.4 60.6C7 78 15 91 27 100.6L25 112H-13Q-14 84-10.6 62Z';
    const lado = [
      P(bajo, tela, stroke(ir, 2.2)), P('M-6 70Q-8 90-7 108M0 72Q2 92 6 108M7 82Q12 96 17 106', null, stroke(ir, 1.3, { opacity: 0.45 })),
      P(paño, tela, stroke(ir, 2.2)), P('M-7-3Q-8 28-6.6 55M2-4Q-4 24-2.4 55M13-4Q1 16 .6 44M24-5Q12 4 6 20', null, stroke(ir, 1.3, { opacity: 0.45 })), P('M-10-2Q-11 26-9.4 52', null, stroke('#FFFFFF', 1.6, { opacity: 0.35 })),
      P('M-12 61Q-3 65.6 4.4 59', null, stroke(io, 6.4)), P('M-12 61Q-3 65.6 4.4 59', null, stroke(oro, 3.8)), P('M-9 64L-12 78H-3.4L-6 64Z', d.lin([[0, tint(oro, 0.5)], [1, shade(oro, 0.15)]]), stroke(io, 1.6)), C(-7.4, 63.4, 3.4, tint(oro, 0.35), stroke(io, 1.6)),
    ];
    const onda = (y, r, n = 5) => { const w = 128 / n; return `M-14-14H114V${y}` + Array.from({ length: n }, () => `a${f(w / 2)} ${r} 0 0 1 ${f(-w)} 0`).join('') + 'Z'; };
    return [
      banda(48.8, 3.4, d.lin([[0, tint(oro, 0.5)], [1, shade(oro, 0.2)]]), io, false),
      g(null, lado), g({ transform: 'matrix(-1 0 0 1 100 0)' }, lado.map((n) => n.cloneNode(true))),
      // caídas del techo
      P(onda(-4.6, 8), oro, stroke(io, 2)), P(onda(-6.4, 7.4), d.lin([[0, osc], [0.5, rojo], [1, tint(rojo, 0.2)]]), stroke(ir, 1.6)), P('M-11-11.4H111', null, stroke(oro, 2.4)),
      // tablas y candilejas
      P('M-3 104.6H103L111 114.4H-11Z', d.lin([[0, '#D99A5B'], [1, '#8E5426']]), stroke('#4E2A12', 2)), P('M22 105L16 114M42 105L40 114M60 105L62 114M80 105L86 114', null, stroke('#4E2A12', 1.1, { opacity: 0.6 })),
      [22, 50, 78].map((x) => [E(x, 101, 9, 5, d.rad([[0, '#FFF3B8', 0.9], [1, '#FFF3B8', 0]], 0.5, 0.5, 0.5)), P(`M${x - 5.4} 105.4A5.4 5.4 0 0 1 ${x + 5.4} 105.4Z`, tint(oro, 0.35), stroke(io, 1.5))]),
    ];
  },

  /* La agencia: una lupa con mango de madera; el cristal brilla y por el aro van unas huellas. */
  magnifier({ cs, d, anim, tw }) {
    const [madera, laton, cristal] = cs, il = ink(laton, 0.42), im = ink(madera, 0.5), lg = d.lin([[0, tint(laton, 0.62)], [0.45, laton], [1, shade(laton, 0.34)]], 0.15, 0, 0.85, 1);
    const mango = [
      P('M-5.4 0H5.4V-9H-5.4Z', lg, stroke(il, 2)), P('M-8-8.6H8Q9.6-8.6 9.4-6.8Q11.4-24 8.6-36Q7.6-41.4 0-41.4Q-7.6-41.4-8.6-36Q-11.4-24-9.4-6.8Q-9.6-8.6-8-8.6Z', d.lin([[0, tint(madera, 0.4)], [0.5, madera], [1, shade(madera, 0.35)]], 0, 0, 1, 0), stroke(im, 2.2)),
      P('M-9-13H9M-9.4-34H9.4', null, stroke(il, 5.4)), P('M-8.6-13H8.6M-8.8-34H8.8', null, stroke(tint(laton, 0.25), 2.8)), P('M-4.6-17.6Q-5.6-24-4.6-30', null, stroke('#FFFFFF', 2.2, { opacity: 0.6 })),
    ];
    const huella = d.sym(g(null, [P('M0 5C-4 5-5.4 2.6-4.4.6C-3.6-1.4-1.6-2.2 0-2.2C1.6-2.2 3.6-1.4 4.4.6C5.4 2.6 4 5 0 5Z', false), E(-4.6, -2.8, 1.5, 2, false), E(-1.7, -5, 1.5, 2, false), E(1.7, -5, 1.5, 2, false), E(4.6, -2.8, 1.5, 2, false)]));
    return [
      at(45, 52, mango, { s: 0.87 }),
      banda(51.4, 10, lg, il, false), C(50, 50, 46.6, null, { stroke: shade(laton, 0.42), 'stroke-width': 1.6 }), C(50, 50, 55.6, null, { stroke: tint(laton, 0.55), 'stroke-width': 1.1, opacity: 0.8 }),
      P(arco(43.4, 197, 250), null, stroke(cristal, 4.4, { opacity: 0.9 })), P(arco(43.4, 257, 266), null, stroke(cristal, 4.4, { opacity: 0.9 })), P(arco(44, 18, 34), null, stroke('#FFFFFF', 2.4, { opacity: 0.7 })),
      g({ fill: ink(madera, 0.62) }, [100, 128, 156, 184, 212, 240, 268, 296, 324, 352].map((a, i) => at(a, 51.2, [g({ class: anim ? tw(i) : null }, [use(huella)])], { s: 0.78, giro: 90 + (i % 2 ? 14 : -14) }))),
      g({ fill: '#FFFFFF', stroke: il, 'stroke-width': 0.7 }, [spark(...polar(50, 50, 57, 226), 7, false, { class: tw(1) }), spark(...polar(50, 50, 58, 300), 4.4, false, { class: tw(3) })]),
    ];
  },

  /* El puerto: soga gruesa trenzada, con su nudo y el ancla. */
  rope({ cs, d }) {
    const [soga, osc] = cs, azul = tint(cs[2], 0.3), is = ink(osc, 0.55), lg = d.lin([[0, tint(soga, 0.5)], [0.55, soga], [1, osc]]);
    const cabo = d.sym(P('M-6.2-6Q-2.6-7.4 1-5.2Q5.4-2 6.2 6Q2.6 7.4-1 5.2Q-5.4 2-6.2-6Z', false));
    const cuerda = (D, w) => [P(D, null, stroke(is, w + 3)), P(D, null, stroke(osc, w)), P(D, null, stroke(soga, w - 2.2)), P(D, null, stroke(tint(soga, 0.45), w * 0.36, { 'stroke-dasharray': '3.4 4.2', 'stroke-linecap': 'butt' }))];
    const ancla = 'M0-12V12M-7-5.4H7M-13 3Q-11 14 0 14Q11 14 13 3';
    return [
      C(50, 50, 51, null, { stroke: is, 'stroke-width': 13.4 }), C(50, 50, 51, null, { stroke: osc, 'stroke-width': 10 }),
      g({ fill: lg, stroke: is, 'stroke-width': 1.3 }, around(26, (i, a) => at(a, 51, [use(cabo)], { giro: 90 }))),
      // nudo llano
      cuerda('M36 101Q27 103 21 109M64 101Q73 103 79 109', 7), cuerda('M34 97C44 88 58 96 57 103C56 110 42 109 41 103', 7), cuerda('M66 97C56 88 42 96 43 103C44 110 58 109 59 103', 7),
      recto(318, 60, [P(ancla, null, stroke(ink(azul, 0.45), 8.6)), C(0, -14, 3.8, null, stroke(ink(azul, 0.45), 6.6)), P(ancla, null, stroke(azul, 5)), C(0, -14, 3.8, null, stroke(azul, 3)), P('M-15.6 6.4L-13.4.6L-9 5.4ZM15.6 6.4L13.4.6L9 5.4Z', azul, stroke(ink(azul, 0.45), 1.4)), P('M-1.2-8V8', null, stroke('#FFFFFF', 1.5, { opacity: 0.75 }))], { s: 0.86, giro: 14 }),
    ];
  },

  /* El jardín secreto: dos tallos que se enroscan, hojas de hiedra, capullos y una mariquita. */
  vine({ cs, d, anim }) {
    const [verde, osc, rosa, sol] = cs, io = ink(osc, 0.7);
    const tallo = (fase) => { let D = ''; for (let i = 0; i <= 72; i++) D += `${i ? 'L' : 'M'}${polar(50, 50, 50.4 + 3.5 * Math.sin((i / 72 * 9 + fase) * Math.PI * 2), i * 5).join(' ')}`; return `${D}Z`; };
    const hiedra = d.sym(g(null, [P('M0 1.4Q-6 1.6-9.6-3Q-6.4-5-7.2-9.4Q-3-8.6 0-16Q3-8.6 7.2-9.4Q6.4-5 9.6-3Q6 1.6 0 1.4Z', d.lin([[0, tint(verde, 0.4)], [1, shade(verde, 0.12)]]), stroke(io, 1.6)), P('M0 0V-10M0-3L-5-4.6M0-3L5-4.6', null, stroke(tint(verde, 0.65), 1.1))]));
    const capullo = [C(0, 0, 3), g({ fill: d.rad([[0, tint(rosa, 0.55)], [1, rosa]]), ...stroke(ink(rosa, 0.52), 1.2) }, Array.from({ length: 5 }, (_, i) => E(0, -5.6, 4, 5, false, { transform: `rotate(${i * 72})` }))), C(0, 0, 3.4, sol, stroke(ink(sol, 0.5), 1.1))];
    const mariquita = [P('M-3-7.4L-5.4-10.4M3-7.4L5.4-10.4', null, stroke('#2B1F2B', 1.3)), C(0, -5.6, 4.4, '#2B1F2B'), C(0, 1, 7.4, '#EF4444', stroke('#7F1D1D', 1.7)), P('M0-6V8', null, stroke('#7F1D1D', 1.5)), g({ fill: '#2B1F2B' }, [C(-3.4, -1, 1.6, false), C(3.4, -1, 1.6, false), C(-2.8, 4, 1.4, false), C(2.8, 4, 1.4, false)]), C(-1.8, -6.6, 1, '#FFFFFF'), C(1.8, -6.6, 1, '#FFFFFF')];
    const caracolillo = (a, s) => at(a, 53, [P('M0 0C-1-8 7-10 8-5C8.6-1.6 4.4-1.6 4.6-4.4', null, stroke(io, 3.4)), P('M0 0C-1-8 7-10 8-5C8.6-1.6 4.4-1.6 4.6-4.4', null, stroke(tint(verde, 0.2), 1.7))], { s });
    return [
      caracolillo(252, 1.3), caracolillo(20, 1.2), caracolillo(160, 1.3),
      P(tallo(0), null, stroke(io, 5.8)), P(tallo(0), null, stroke(osc, 3.2)), P(tallo(0.5), null, stroke(io, 6.2)), P(tallo(0.5), null, stroke(verde, 3.6)), P(tallo(0.5), null, stroke(tint(verde, 0.5), 1, { opacity: 0.8 })),
      [198, 222, 276, 298, 342, 4, 44, 66, 112, 136].map((a, i) => at(a, 52, [use(hiedra)], { s: i % 2 ? 0.94 : 1.14, giro: i % 2 ? 26 : -22, cls: anim ? `tga-sway tga-d${(i % 5) + 1}` : null })),
      at(238, 53.6, capullo, { s: 1.08 }), at(322, 53.6, capullo.map((n) => n.cloneNode(true)), { s: 0.94 }), at(90, 53.2, capullo.map((n) => n.cloneNode(true)), { s: 1.18 }), at(178, 53, capullo.map((n) => n.cloneNode(true)), { s: 0.8 }),
      at(24, 55, mariquita, { giro: -50, s: 0.92 }),
    ];
  },

  /* La juguetería: piezas de construcción con sus tetones, encajadas en rueda. */
  blocks({ cs, d, anim }) {
    const n = 12, paso = 360 / n;
    return [
      around(n, (i, a) => { const c = cs[i % cs.length], io = ink(c, 0.46);
        return g({ class: anim ? `tga-wob tga-d${(i % 5) + 1}` : null }, [
          [-7, 7].map((b) => at(a + b, 55, [P('M-4.4 0V-6.6Q-4.4-8 -3-8H3Q4.4-8 4.4-6.6V0Z', d.lin([[0, tint(c, 0.4)], [1, c]]), stroke(io, 1.8))])),
          P(teja(45.4, 56.6, a - paso / 2 + 0.7, a + paso / 2 - 0.7), c, stroke(io, 2)), P(arco(54.2, a - paso / 2 + 4, a + paso / 2 - 4), null, stroke(tint(c, 0.6), 2.2)), P(arco(47.4, a - paso / 2 + 4, a + paso / 2 - 4), null, stroke(shade(c, 0.24), 1.8, { opacity: 0.8 })),
        ]); }, -90),
      recto(90, 51.5, [P('M-12-7.4L0-12.6L12-7.4V7L0 13L-12 7Z', '#F2C983', stroke('#7A4A1E', 2.2)), P('M-12-7.4L0-2.4L12-7.4L0-12.6Z', '#FFEBC4', stroke('#7A4A1E', 1.4)), P('M0-2.4V13', null, stroke('#7A4A1E', 1.4)), P('M0-2.4L12-7.4V7L0 13Z', '#DDA455', stroke('#7A4A1E', 1.4)), P(starD(-6, 2.6, 4.4, 2.1, 5, -78), cs[0]), C(6, 1.8, 3.1, cs[3])], { s: 1.02 }),
    ];
  },

  /* Los robots: casco de chapa con pistas de circuito, luces, antena y tuercas en las orejas. */
  circuit({ cs, d, anim, tw }) {
    const [cian, acero, led] = cs, ia = '#1C2333', chapa = d.lin([[0, tint(acero, 0.5)], [0.5, acero], [1, shade(acero, 0.3)]], 0.15, 0, 0.85, 1);
    const pista = (a, l, h, s) => { const p = (r, b) => polar(50, 50, r, b).join(' '); return `M${p(51, a)}A51 51 0 0 ${s > 0 ? 1 : 0} ${p(51, a + s * l)}L${p(51 + h, a + s * (l + 4))}`; };
    const oreja = (a) => at(a, 50.6, [P('M-13 2V-5.4Q-13-8.6-9.8-8.6H9.8Q13-8.6 13-5.4V2Z', chapa, stroke(ia, 2)), P('M-8-8.6V-11.4Q-8-13-6.4-13H6.4Q8-13 8-11.4V-8.6Z', cian, stroke(ink(cian, 0.45), 1.8)), P('M-7.6-3.4H7.6', null, stroke(ia, 1.6, { opacity: 0.6 })), P('M-9.6-6H-4', null, stroke('#FFFFFF', 1.5, { opacity: 0.6 }))]);
    const engranaje = (c, r) => { let D = ''; for (let i = 0; i < 8; i++) { const a = i * 45; D += `${i ? 'L' : 'M'}${polar(0, 0, r * 0.74, a - 14).join(' ')}L${polar(0, 0, r, a - 8.6).join(' ')}L${polar(0, 0, r, a + 8.6).join(' ')}L${polar(0, 0, r * 0.74, a + 14).join(' ')}`; } return g({ class: anim ? 'tga-spin-self' : null }, [P(`${D}Z`, c, stroke(ink(c, 0.45), 1.8)), C(0, 0, r * 0.34, tint(c, 0.6), stroke(ink(c, 0.45), 1.5))]); };
    return [
      P('M50 0V-6', null, stroke(ia, 5)), P('M50 0V-6', null, stroke('#C9D3E6', 2.4)), C(50, -8, 5.2, d.rad([[0, '#FFB3B8'], [0.6, '#FF5A5F'], [1, '#C9252B']]), stroke('#6E1216', 1.7)), C(48.4, -9.6, 1.4, '#FFFFFF', { opacity: 0.85 }),
      g({ class: anim ? 'tga-neon' : null }, [P('M41.4-11.4Q39.4-8 41.4-4.6M37-12.6Q33-8 37-3.4M58.6-11.4Q60.6-8 58.6-4.6M63-12.6Q67-8 63-3.4', null, stroke(ink(cian, 0.4), 3.8)), P('M41.4-11.4Q39.4-8 41.4-4.6M37-12.6Q33-8 37-3.4M58.6-11.4Q60.6-8 58.6-4.6M63-12.6Q67-8 63-3.4', null, stroke(cian, 2))]),
      oreja(180), oreja(0),
      C(50, 50, 51.6, null, { stroke: ia, 'stroke-width': 13 }), C(50, 50, 51.6, null, { stroke: chapa, 'stroke-width': 10.2 }), C(50, 50, 47.2, null, { stroke: ia, 'stroke-width': 1.4, opacity: 0.6 }),
      P([[206, 34, 2.6, 1], [334, 34, 2.6, -1], [28, 30, 2.6, 1], [152, 30, 2.6, -1]].map((p) => pista(...p)).join(''), null, stroke(ia, 5, { opacity: 0.8 })), P([[206, 34, 2.6, 1], [334, 34, 2.6, -1], [28, 30, 2.6, 1], [152, 30, 2.6, -1]].map((p) => pista(...p)).join(''), null, stroke(cian, 2.4)),
      g({ stroke: ia, 'stroke-width': 1.5 }, [[206, led], [334, led], [28, led], [152, led]].map(([a, c], i) => C(...polar(50, 50, 51, a), 3.8, c, { class: anim ? `tga-neon tga-d${i + 1}` : null }))),
      g({ fill: '#E6ECF7', stroke: ia, 'stroke-width': 1.1 }, [192, 262, 278, 348, 12, 168].map((a) => C(...polar(50, 50, 51.8, a), 1.7, false))),
      recto(82, 54, [engranaje('#FFB53D', 10.6)]), recto(104, 56, [engranaje(cian, 7.4)]),
      g({ fill: '#FFFFFF', stroke: ia, 'stroke-width': 0.7 }, [spark(...polar(50, 50, 57, 226), 4.6, false, { class: tw(1) })]),
    ];
  },
};
/** Cinta que pasa por los ojales del tapete: dos rosas. */
function i2(d, a, b) { return d.lin([[0, a], [1, b]], 0.15, 0, 0.85, 1); }

/** Los estilos de los doce primeros mapas, en su orden. Los de los ocho últimos, en marcos-ilustrados.js. */
export const GIANT_FRAME_STYLES = Object.keys(GIANT_FRAMES);
