// TriviGalaxia · Arte — LAS RONDAS SORPRESA DEL TORNEO (docs/TORNEO.md §4.7).
//
//   import { rondaEl, puenteEl } from '/js/art/torneo/rondas.js';
//   rondaEl('eclipse' | 'dos-rumbos' | 'manos' | 'puente', { size, title, animated })   el dibujo de cada ronda, cuadrado
//   puenteEl({ planks, goal, faces })       el puente del marcador: `goal` huecos y `planks` tablas; las de más, estrellas. `faces`, los <svg> de los
//                                           avatares, que cruzan juntos al llegar a la meta
//   planetaTapadoEl({ size, title })        el planeta de un duelo en Eclipse: está ahí, pero no se ve cómo va
//   silencioEl({ size, title })            «Silencio en la nave»: Lumi con el dedo en la boca
// Con `animated` se mueven con las clases tga-* de art.css: quietas si se ha pedido menos movimiento.
import { g, P, C, R, stroke, root, defs, starD, spark, polar } from '../core.js';
import { planetEl } from '../planets.js';
import { lumiEl } from '../mascot.js';

const I = '#1A1450';
/** Los dos planetas de Dos rumbos: de adorno, no son los del torneo. */
const LEFT = { id: 'rumbo-a', colors: ['#7ED957', '#2FA84F', '#FFD65C'], style: 'continents' }, RIGHT = { id: 'rumbo-b', colors: ['#6EC1FF', '#3A6BE8', '#FFD65C'], style: 'rings' };
const nido = (n, x, y, w) => { for (const [k, v] of Object.entries({ x, y, width: w, height: w })) n.setAttribute(k, v); return n; };

export function rondaEl(id, { size = null, title, animated = false } = {}) {
  const d = defs(), s = root('0 0 120 120', { size, title, cls: 'tor-ronda' });
  s.append(d.el);
  const oro = d.lin([[0, '#FFF6C9'], [0.5, '#FFD34D'], [1, '#E8920C']]);
  const dib = {
    eclipse: () => { let r = ''; for (let i = 0; i < 12; i++) { const a = i * 30, p = polar(60, 60, 43, a - 7), q = polar(60, 60, i % 2 ? 52 : 57, a), z = polar(60, 60, 43, a + 7); r += `M${p.join(' ')}L${q.join(' ')}L${z.join(' ')}Z`; }
      return [P(r, oro, stroke('#7A4600', 2.4)), C(60, 60, 41, oro, stroke('#7A4600', 3)), C(66, 57, 34, d.rad([[0, '#5A55B8'], [0.7, '#2A2677'], [1, '#17134E']]), stroke(I, 3)), C(56, 44, 5, '#6E69CC', { opacity: 0.6 }), C(80, 64, 7, '#17134E', { opacity: 0.5 }), C(60, 74, 4, '#17134E', { opacity: 0.5 }), spark(33, 31, 8, '#FFFFFF'), spark(25, 66, 4, '#FFFFFF')]; },
    'dos-rumbos': () => { const cohete = [P('M0 -21C10 -12 11 2 7 12H-7C-11 2 -10 -12 0 -21Z', d.lin([[0, '#FFFFFF'], [1, '#C9CFFF']]), stroke(I, 3)), P('M-7 3L-15 14L-6 12ZM7 3L15 14L6 12Z', '#FF6B8B', stroke(I, 2.6)), C(0, -5, 4.2, '#3FA9FF', stroke(I, 2.2)), P('M-4.500 13Q0 27 4.500 13Z', '#FFC93C', stroke('#B9560A', 2))];
      return [P('M52 88C46 66 34 60 29 49', null, stroke('#3FA9FF', 6, { 'stroke-dasharray': '0.1 11' })), P('M68 88C74 66 86 60 91 49', null, stroke('#FF9F43', 6, { 'stroke-dasharray': '0.1 11' })), nido(planetEl(LEFT, { size: null, animated: false }), 0, 0, 54), nido(planetEl(RIGHT, { size: null, animated: false }), 66, 0, 54), g({ transform: 'translate(60 91)' }, cohete), spark(60, 46, 8, '#FFF6C9', stroke('#7A4600', 1.6))]; },
    manos: () => { const pz = (x, y, a, b, t, giro) => g({ transform: `translate(${x} ${y}) rotate(${giro})` }, [P('M-22 -22H-7C-12 -36 12 -36 7 -22H22V-7C36 -12 36 12 22 7V22H-22Z', d.lin([[0, a], [1, b]]), stroke(t, 3.4))]);
      return [pz(36, 82, '#7BE0FF', '#2A86E0', '#0F3F80', -8), g({ transform: 'translate(84 82)' }, [C(0, 0, 25, '#FFFFFF', stroke('#7A2350', 4.500)), ...[0, 3, 6, 9].map((k) => { const p = polar(0, 0, 18, k * 30); return C(p[0], p[1], 2, '#7A2350'); }), P('M0 0V-14M0 0L10 6', null, stroke('#D0306B', 4.500)), C(0, 0, 3, '#7A2350')]), g({ transform: 'translate(62 32)' }, [C(9, 5, 21, '#C97A12', stroke('#7A4600', 3)), C(0, 0, 21, oro, stroke('#7A4600', 3)), P(starD(0, 1, 11, 5.600), '#FFFFFF', stroke('#B9760A', 2))]), spark(22, 40, 7, '#FFF6C9', stroke('#7A4600', 1.4)), spark(102, 44, 6, '#FFFFFF')]; },
    puente: () => { const t = []; for (let i = 0; i < 6; i++) t.push(R(14 + i * 16, 63 - Math.sin((i + 0.5) / 6 * Math.PI) * 14, 13, 13, 3, i < 4 ? oro : 'none', { ...stroke(i < 4 ? '#7A4600' : '#FFFFFF', 2.6), 'stroke-dasharray': i < 4 ? null : '3 4', transform: `rotate(${[-16, -10, -3, 3, 10, 16][i]} ${20 + i * 16} 66)` })); return [P('M4 70H20L26 114H2Q0 114 0 110V74Q0 70 4 70ZM116 70H100L94 114H118Q120 114 120 110V74Q120 70 116 70Z', d.lin([[0, '#A99BFF'], [1, '#4B36B8']]), stroke(I, 3.2)), P('M14 46Q60 12 106 46', null, stroke('#FFFFFF', 3, { opacity: 0.7, 'stroke-dasharray': '0.1 7' })), t, spark(60, 20, 11, '#FFF6C9', stroke('#7A4600', 1.8)), P('M30 100Q60 88 90 100', null, stroke('#6FD6FF', 4, { opacity: 0.6 })), P('M36 110Q60 100 84 110', null, stroke('#6FD6FF', 3.4, { opacity: 0.4 }))]; },
  };
  s.append(g({ class: animated ? 'tga-pulse-soft' : null }, (dib[id] ?? dib.eclipse)()));
  return s;
}

export function puenteEl({ planks, goal, faces = [], size = null }) {
  const n = planks, meta = goal, caras = faces;
  const d = defs(), s = root('0 0 360 118', { size, title: `Lleváis ${n} ${n === 1 ? 'tabla' : 'tablas'} de ${meta}`, cls: 'tor-puente' }), oro = d.lin([[0, '#FFF6C9'], [0.5, '#FFD34D'], [1, '#E8920C']]), W = 196, w = W / meta, x0 = 82, y = (t) => 78 - Math.sin(t * Math.PI) * 13;
  s.append(d.el, P('M0 118V84Q0 76 10 76H72Q84 76 82 88L74 118ZM360 118V84Q360 76 350 76H288Q276 76 278 88L286 118Z', d.lin([[0, '#A99BFF'], [1, '#4B36B8']]), stroke('#1A1450', 3)), P(`M${x0 - 6} 52Q180 14 ${x0 + W + 6} 52`, null, stroke('#FFFFFF', 3, { opacity: 0.6, 'stroke-dasharray': '0.1 8' })));
  for (let i = 0; i < meta; i++) { const t = (i + 0.5) / meta, si = i < n; s.append(R(x0 + w * i + 2, y(t), w - 4, 14, 4, si ? oro : 'none', { ...stroke(si ? '#7A4600' : '#FFFFFF', 2.6), 'stroke-dasharray': si ? null : '4 5' })); }
  for (let i = 0; i < n - meta; i++) s.append(spark(150 + i * 34, 34, 11, '#FFF6C9', stroke('#7A4600', 1.8)));
  // de tres en tres, más pequeñas: tienen que caber en su orilla, que mide 82
  const cruza = n >= meta, many = caras.length > 2, lado = many ? 40 : 48, paso = many ? 20 : cruza ? 26 : 34, largo = lado + paso * (caras.length - 1);
  caras.forEach((c, i) => { const x = (cruza ? 319 - largo / 2 : many ? 1 : 4) + i * paso; for (const [k, v] of Object.entries({ x, y: 78 - lado, width: lado, height: lado })) c.setAttribute(k, v); s.append(c); });
  return s;
}

export function planetaTapadoEl({ size = null, title } = {}) {
  const d = defs(), s = root('0 0 120 120', { size, title, cls: 'tor-tapado' });
  s.append(d.el, C(60, 60, 58, d.rad([[0.72, '#FFD34D', 0.55], [1, '#FFD34D', 0]], 0.5, 0.5, 0.5)), C(60, 60, 42, d.rad([[0, '#4A45A6'], [0.7, '#262173'], [1, '#14104A']], 0.4, 0.36, 0.7), stroke('#FFE9A3', 3)),
    C(46, 44, 6, '#6E69CC', { opacity: 0.55 }), C(76, 72, 8, '#14104A', { opacity: 0.5 }), C(50, 76, 4.5, '#14104A', { opacity: 0.5 }), P('M88 30A41 41 0 0 1 98 74', null, stroke('#FFF6C9', 4.5)), spark(92, 36, 9, '#FFFFFF'));
  return s;
}

export function silencioEl({ size = null, title } = {}) {
  const s = lumiEl({ size, title, mood: 'idle' }), d = defs(), piel = d.lin([[0, '#A9FFDB'], [1, '#4FDDB4']], 0, 0, 0, 1), borde = '#14806F', brazo = 'M171 160Q184 190 150 200Q136 203 127 197', dedo = 'M124 194L121 161';
  // el brazo derecho de siempre se cambia por uno que llega a la boca
  s.querySelector('.lm-armR-pose').replaceWith(g(null, [P(brazo, null, stroke(borde, 21.5)), P(dedo, null, stroke(borde, 16)), C(125, 194, 13.5, borde), P(brazo, null, stroke('#5BE6BB', 15.5)), C(125, 194, 10.5, piel), P(dedo, null, stroke('#A9FFDB', 10)), P('M133 189Q138 194 134 200', null, stroke(borde, 2.6))]));
  s.prepend(d.el);
  return s;
}
