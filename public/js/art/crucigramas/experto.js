// TriviGalaxia · Arte — CRUCIGRAMAS: el nivel experto (docs/CRUCIGRAMAS.md §13 y «Arte de los gigantes y del nivel experto»).
// La corona (ganada, su hueco y la grande de las veinte), el momento de ganarla y la noche que cae sobre el mapa. Sin estado ni servidor.
// Estilos: ./experto.css (CRU_EXPERT_CSS). Muestra: /dev/gigantes.html?ver=corona · ?ver=experto&id=pirata
//
//   crownEl(true)                   la corona, 100 × 84; crownEl(false), su hueco. Como `crown` de mapArt
//   grandCrownEl('pirata')          la de las veinte: con el terciopelo del color del mapa, laurel y su estrella
//   crownWonArt({ map, count })     la corona que se acaba de ganar y las veinte en fila → { el, play() }
//   putNight(mapaEl, 'pirata')      viste de noche un mapa ya montado (el `el` de mapArt)
import { h, animate, reducedMotion } from '../../core/dom.js';
import { root, defs, P, C, E, R, g, starD, spark, stroke, tint, shade, ink, polar, rng, f, use } from '../core.js';
import { MAP_SIZE, mapInfo, mapStampEl } from './mapas.js';

export const CRU_EXPERT_CSS = '/js/art/crucigramas/experto.css';
const TOTAL = MAP_SIZE.levels, TINTA = '#7A3E00';

/* ───────── la corona ───────── */

const ARO = 'M15 62Q50 72 85 62L83 76Q50 86 17 76Z', PICOS = 'M8 25L29 41L50 9L71 41L92 25L85 64Q50 74 15 64Z';
/**
 * La corona de experto. Ganada: de oro, con tres gemas. Sin ganar: el hueco, oscuro y con el borde a trazos (se distingue por la forma, no solo por el color).
 * @param {boolean} [ganada]  @param {{ size?: number|string|null, title?: string, gema?: string, animated?: boolean }} [o]
 */
export function crownEl(ganada = true, { size = null, title, gema = '#E8364F', animated = false } = {}) {
  const d = defs(), s = root('0 0 100 90', { size, title, cls: `cru-corona cruc-corona ${ganada ? 'es-ganada' : 'es-hueco'}` });
  if (!ganada) {
    s.append(P(`${PICOS}${ARO}`, '#1B1240', stroke('#1B1240', 12, { opacity: 0.8 })), P(PICOS, '#2E2163', stroke('#D9CCFF', 4.4, { 'stroke-dasharray': '8.5 7' })), P(ARO, '#2E2163', stroke('#D9CCFF', 4.4, { 'stroke-dasharray': '8.5 7' })));
    return s;
  }
  const oro = d.lin([[0, '#FFF6BE'], [0.45, '#FFD23F'], [1, '#EE9A12']]), aro = d.lin([[0, '#F6B021'], [0.35, '#FFF0A6'], [0.7, '#FFCB38'], [1, '#E08E0C']], 0, 0, 1, 0), bola = d.rad([[0, '#FFFBE0'], [0.6, '#FFD84F'], [1, '#EE9A12']]);
  s.append(...[d.el, P(`${PICOS}${ARO}`, TINTA, stroke(TINTA, 12)), g(stroke(TINTA, 5), [C(8, 22, 7, bola), C(92, 22, 7, bola), C(50, 9, 8, bola)]),
    P(PICOS, oro), P('M15 34L27 46L27 60M50 22L42 40', null, stroke('#FFFFFF', 4, { opacity: 0.85 })), P('M88 34L73 47L72 63Q79 62 84 61Z', '#E08E0C', { opacity: 0.55 }),
    P('M50 32L60 46L50 60L40 46Z', gema, stroke(ink(gema, 0.5), 3.4)), P('M50 36L43 46L50 47Z', '#FFFFFF', { opacity: 0.6 }), P(ARO, aro, stroke(TINTA, 4)),
    C(31, 72, 4.2, '#4CC9F0', stroke('#0E5E80', 2.4)), C(69, 72, 4.2, '#4CC9F0', stroke('#0E5E80', 2.4)), C(50, 74.4, 4.6, '#7CF5C4', stroke('#0C6B4C', 2.4)), C(5.8, 19.6, 2, '#FFFFFF'), C(47.4, 6, 2.4, '#FFFFFF'), C(89.6, 19.6, 2, '#FFFFFF'),
    animated ? g({ fill: '#FFFFFF' }, [spark(24, 12, 7, false, { class: 'tga-twinkle tga-d1' }), spark(78, 8, 5.5, false, { class: 'tga-twinkle tga-d3' })]) : null].filter(Boolean));
  return s;
}

/** El remate de las veinte: una corona cerrada, con terciopelo del color del mapa, gemas, la estrella arriba y laurel. 240 × 220. */
export function grandCrownEl(map, { size = null, title, animated = false } = {}) {
  const tono = mapInfo(map)?.c.tono ?? '#A3225C', d = defs(), s = root('0 0 240 220', { size, title, cls: 'cru-corona-grande' }), io = TINTA;
  const oro = d.lin([[0, '#FFF6BE'], [0.45, '#FFD23F'], [1, '#EE9A12']]), aro = d.lin([[0, '#E59A14'], [0.3, '#FFF3B0'], [0.65, '#FFCB38'], [1, '#D98608']], 0, 0, 1, 0), bola = d.rad([[0, '#FFFBE0'], [0.6, '#FFD84F'], [1, '#EE9A12']]);
  const hoja = d.sym(g(null, [P('M0 0C-8-5-9-15 0-26C9-15 8-5 0 0Z', d.lin([[0, '#9BE08A'], [1, '#2F9E5B']]), stroke('#0F5A38', 3)), P('M0-4V-19', null, stroke('#E3FFD6', 1.8, { opacity: 0.8 }))]));
  const rama = (sg) => Array.from({ length: 7 }, (_, i) => { const a = 90 + sg * (14 + i * 14.5), [x, y] = polar(120, 104, 98, a); return [0, 1].map((j) => use(hoja, { transform: `translate(${x} ${y}) rotate(${f(a + (sg > 0 ? 180 : 0) + sg * (j ? 58 : -34))}) scale(${f(j ? 0.8 : 1)})` })); });
  const arcoD = 'M62 122Q42 58 120 48Q198 58 178 122', gemas = [['#4CC9F0', 76], ['#7CF5C4', 98], ['#FF6B8A', 120], ['#7CF5C4', 142], ['#4CC9F0', 164]];
  s.append(...[d.el, C(120, 104, 100, d.rad([[0, '#FFF3B0', 0.75], [0.6, '#FFE27A', 0.25], [1, '#FFE27A', 0]], 0.5, 0.5, 0.5)), P(`M${polar(120, 104, 98, 172).join(' ')}A98 98 0 0 0 ${polar(120, 104, 98, 8).join(' ')}`, null, stroke('#0F5A38', 5)), ...rama(1).flat(), ...rama(-1).flat(),
    // terciopelo
    P('M58 134Q34 62 92 58Q120 34 148 58Q206 62 182 134Z', d.lin([[0, tint(tono, 0.3)], [0.5, tono], [1, shade(tono, 0.35)]]), stroke(io, 9)), P('M84 122Q78 84 104 66M156 122Q162 84 136 66', null, stroke(shade(tono, 0.42), 5, { opacity: 0.6 })), P('M70 108Q64 80 84 70', null, stroke('#FFFFFF', 6, { opacity: 0.55 })),
    // picos y arcos
    P('M120 48V126', null, stroke(io, 17)), P(arcoD, null, stroke(io, 17)), P('M120 48V126', null, stroke(oro, 9)), P('M120.4 48V126', null, stroke('#FFD23F', 9)), P(arcoD, null, stroke('#FFD23F', 9)), P('M60 106Q56 66 108 54', null, stroke('#FFF6BE', 3.4)),
    P('M42 88L66 118L84 92L104 120L120 86L136 120L156 92L174 118L198 88L184 146Q120 160 56 146Z', oro, stroke(io, 7)), [[42, 86, 8], [84, 90, 6.5], [156, 90, 6.5], [198, 86, 8]].map(([x, y, r]) => C(x, y, r, bola, stroke(io, 4.4))), P('M56 104L68 128M120 100L114 118', null, stroke('#FFFFFF', 4, { opacity: 0.8 })),
    // aro
    P('M52 134Q120 152 188 134L184 162Q120 180 56 162Z', aro, stroke(io, 7)), ...gemas.map(([c, x], i) => { const y = 157 - ((x - 120) / 68) ** 2 * 8.5, r = i === 2 ? 9 : 7; return P(`M${x} ${f(y - r - 2)}L${x + r} ${f(y)}L${x} ${f(y + r + 2)}L${x - r} ${f(y)}Z`, c, stroke(ink(c, 0.42), 3.4)); }),
    // estrella y cinta
    P(starD(120, 28, 24, 11.5), d.lin([[0, '#FFFBE0'], [1, '#FFC22E']]), stroke(io, 6)), C(113, 22, 3.4, '#FFFFFF'),
    P('M66 190L40 184L50 198L42 212L76 210ZM174 190L200 184L190 198L198 212L164 210Z', shade(tono, 0.3), stroke(io, 5)), P('M62 184Q120 200 178 184L180 206Q120 222 60 206Z', d.lin([[0, tint(tono, 0.18)], [1, tono]]), stroke(io, 6)), P([-2, -1, 0, 1, 2].map((i) => starD(120 + i * 21, 203.5 - i * i * 1.5, i ? 6.4 : 8, i ? 3.1 : 3.9)).join(''), '#FFE27A'),
    animated ? g({ fill: '#FFFFFF' }, [spark(36, 52, 10, false, { class: 'tga-twinkle tga-d1' }), spark(206, 46, 12, false, { class: 'tga-twinkle tga-d2' }), spark(164, 20, 8, false, { class: 'tga-twinkle tga-d4' })]) : null].flat().filter(Boolean));
  return s;
}

/**
 * La corona recién ganada: cae sobre el sello del mapa, y debajo se enciende la suya de las veinte. Con las veinte, la grande con su laurel.
 * @param {{ map: string, count: number, isNew?: boolean, level?: number }} o   count: las que lleva ya, con esta · isNew: false al repetir uno que ya la tenía
 * @returns {{ el: HTMLElement, play(): Promise<void> }}   sin play() (o con «menos movimiento») se ve ya terminada
 */
export function crownWonArt({ map, count, isNew = true }) {
  const todas = count >= TOTAL, { c } = mapInfo(map);
  const foto = h('span.cru-gana__foto'), corona = h('span.cru-gana__corona', todas ? grandCrownEl(map, { animated: true }) : crownEl(true, { animated: true }));
  mapStampEl(map).then((x) => foto.append(x)).catch(() => {});
  const cuentas = Array.from({ length: TOTAL }, (_, i) => h('i', { class: { 'es-tuya': i < count, 'es-esta': isNew && i === count - 1 } }, crownEl(i < count)));
  const luz = h('span.cru-gana__luz'), destellos = h('span.cru-gana__destellos', [[8, 22, 15], [90, 14, 19], [98, 58, 12], [2, 64, 12]].map(([x, y, r]) => { const s = root('0 0 24 24'); s.append(spark(12, 12, 11, '#FFF3B0', stroke('#9A5A00', 1.2))); return h('i', { style: { left: `${x}%`, top: `${y}%`, width: `${r}%` } }, s); }));
  const el = h('div.cru-gana', { class: { 'es-todas': todas }, role: 'img', aria: { label: todas ? `¡Las ${TOTAL} coronas de ${mapInfo(map).name}!` : `${count} de ${TOTAL} coronas` } }, h('div.cru-gana__escena', luz, h('span.cru-gana__sello', foto), corona, destellos), h('div.cru-gana__fila', cuentas), h('b.cru-gana__cuenta', String(count), h('small', ` de ${TOTAL}`)));
  el.style.setProperty('--cru-tono', c.tono);
  return { el, async play() {
    if (reducedMotion()) return;
    const sello = el.querySelector('.cru-gana__sello'), esta = el.querySelector('.es-esta');
    animate(luz, [{ transform: 'scale(.3)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 520, delay: 480, easing: 'ease-out', fill: 'backwards' });
    animate(destellos, [{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1)', opacity: 1 }], { duration: 480, delay: 640, easing: 'ease-out', fill: 'backwards' });
    animate(sello, [{ transform: 'none' }, { transform: 'scale(1.05, .93)' }, { transform: 'none' }], { duration: 300, delay: 520, easing: 'ease-out' });
    if (esta) animate(esta, [{ transform: 'scale(0)' }, { transform: 'scale(1.7)', offset: 0.6 }, { transform: 'none' }], { duration: 520, delay: 820, easing: 'ease-out', fill: 'backwards' });
    await animate(corona, [{ transform: 'translateY(-130%) rotate(-14deg)', opacity: 0 }, { transform: 'translateY(6%) scale(1.1, .88)', opacity: 1, offset: 0.7 }, { transform: 'translateY(-4%) scale(.97, 1.04)', offset: 0.86 }, { transform: 'none' }], { duration: 760, easing: 'cubic-bezier(.45, 0, .6, 1)', fill: 'backwards' })?.finished?.catch?.(() => {});
  } };
}

/* ───────── la noche ───────── */

// Por mapa: `luna` [x, y, radio], `cielo` hasta qué altura hay estrellas (0: por dentro), y las luces encendidas [x, y, radio, color?], donde el dibujo recupera sus colores de día.
const FRIA = '#CFE0FF';
const NOCHE = {
  barrio: { luna: [1470, 226, 74], cielo: 430, luces: [[392, 690, 210], [640, 636, 200], [1478, 668, 210], [1990, 700, 210], [2130, 426, 120], [800, 690, 170], [1090, 700, 170], [1330, 700, 160], [215, 900, 170, FRIA]] },
  campamento: { cielo: 0, aurora: true, luces: [[1580, 210, 230, FRIA], [884, 900, 420], [190, 790, 210], [470, 640, 170], [2210, 930, 200], [2290, 530, 170], [1000, 830, 170], [1560, 860, 260, FRIA]] },
  atracciones: { luna: [440, 180, 62], cielo: 520, luces: [[1470, 440, 420], [860, 560, 300], [300, 500, 270], [2060, 430, 260], [690, 790, 180], [1590, 830, 180], [2150, 730, 180], [2254, 760, 230]] },
  pirata: { luna: [300, 330, 78], cielo: 470, luces: [[2170, 690, 280], [870, 560, 260], [300, 640, 260, FRIA], [1920, 520, 170, FRIA], [440, 930, 150]] },
  abuela: { cielo: 0, luces: [[1046, 580, 330], [130, 820, 240], [420, 480, 200, FRIA], [1340, 740, 250], [2100, 560, 300, FRIA], [1550, 500, 210, FRIA], [2120, 760, 190]] },
  hotel: { cielo: 0, luces: [[1120, 430, 360], [1745, 430, 360], [500, 640, 280], [60, 650, 180], [1490, 760, 230], [1960, 690, 200], [2286, 800, 200]] },
  teatro: { cielo: 0, luces: [[945, 760, 380], [1530, 700, 330], [1955, 500, 300], [310, 760, 250], [2264, 720, 210]] },
  detectives: { cielo: 0, luces: [[1150, 600, 760], [2020, 780, 330], [420, 1080, 260]] },
  puerto: { luna: [640, 190, 68], cielo: 470, luces: [[2250, 280, 330], [290, 600, 320], [780, 600, 200], [1260, 560, 180], [2110, 580, 150], [640, 860, 200, FRIA]] },
  jardin: { luna: [1010, 200, 66], cielo: 360, luciernagas: true, luces: [[270, 590, 240, FRIA], [566, 330, 230], [1410, 1000, 260, FRIA], [1746, 230, 230], [2210, 640, 230], [330, 1010, 170]] },
  jugueteria: { cielo: 0, luces: [[870, 740, 340], [1480, 740, 340], [2080, 620, 320], [270, 640, 250, FRIA], [1190, 920, 230], [250, 930, 210], [2268, 860, 220]] },
  robots: { luna: [1080, 292, 88], cielo: 470, luces: [[200, 620, 300], [1470, 600, 380], [1150, 790, 180], [1880, 790, 180], [2130, 490, 220], [580, 850, 180], [900, 520, 260], [1956, 860, 200]] },
  castillo: { luna: [560, 250, 70], cielo: 330, luces: [[1618, 830, 330], [1366, 830, 170], [1872, 830, 170], [2010, 270, 240, FRIA], [870, 890, 120], [752, 740, 150, FRIA], [250, 1000, 260, FRIA], [900, 1100, 260, FRIA], [2150, 1100, 260, FRIA]] },
  pasteleria: { cielo: 0, luces: [[966, 560, 470], [2136, 420, 400], [330, 500, 380], [1610, 330, 210, FRIA], [560, 1080, 260, FRIA], [1420, 1120, 260, FRIA]] },
  nieve: { cielo: 330, aurora: true, luces: [[230, 710, 250], [600, 600, 160], [1130, 700, 170], [954, 830, 260, FRIA], [2030, 540, 270], [430, 1070, 270, FRIA], [1500, 1080, 270, FRIA], [2100, 1050, 270, FRIA]] },
  oeste: { luna: [1330, 210, 70], cielo: 300, luces: [[2270, 720, 300], [920, 700, 230], [1290, 700, 230], [530, 640, 200], [190, 780, 200, FRIA], [1690, 650, 200, FRIA]] },
  tren: { cielo: 420, luces: [[330, 740, 270], [890, 730, 330], [1500, 730, 330], [2250, 750, 260], [2060, 700, 200], [1580, 190, 210, FRIA]] },
  aeropuerto: { luna: [1200, 262, 60], cielo: 330, luces: [[330, 730, 420], [2110, 320, 250], [1560, 740, 380], [1010, 780, 180], [2110, 700, 170]] },
  magia: { cielo: 0, luces: [[330, 330, 330], [336, 690, 200], [914, 330, 380], [1510, 460, 430], [2230, 430, 300, FRIA], [2050, 200, 170]] },
  granja: { luna: [1130, 180, 68], cielo: 300, luciernagas: true, luces: [[1960, 640, 260], [2214, 320, 240, FRIA], [870, 640, 230], [250, 560, 210], [1420, 720, 220]] },
};
/** La noche de un mapa: dos láminas quietas que van encima de la escena y debajo del camino. Decorativa. */
export function nightEl(map) {
  const n = NOCHE[map] ?? { cielo: 0, luces: [] }, box = h('div.cru-noche', { aria: { hidden: 'true' } }), { w, h: alto } = MAP_SIZE, vb = `0 0 ${w} ${alto}`;
  // 1 · se multiplica con el dibujo: azul de noche, con claros donde hay una luz
  const d = defs(), tinte = root(vb, { cls: 'cru-noche__tinte' }), charco = (c) => d.rad([[0, c, 0.98], [0.45, c, 0.72], [0.78, c, 0.22], [1, c, 0]], 0.5, 0.5, 0.5), calida = charco('#FFEFC9'), fria = charco(FRIA);
  tinte.append(d.el, R(-300, -300, w + 600, alto + 600, 0, d.lin([[0, '#34348A'], [0.35, '#4F4DA6'], [0.62, '#6560B4'], [1, '#403B8C']])), ...n.luces.map(([x, y, r, c]) => C(x, y, r, c ? fria : calida)));
  // 2 · encima: luna, estrellas y el resplandor de cada luz
  const e = defs(), brillo = root(vb, { cls: 'cru-noche__brillo' }), q = rng(`noche-${map}`), halo = e.rad([[0, '#FFE39A', 0.5], [0.4, '#FFD36B', 0.2], [1, '#FFD36B', 0]], 0.5, 0.5, 0.5), nodos = [e.el];
  if (n.cielo) { const pts = Array.from({ length: 46 }, () => [q.r(20, w - 20), q.r(70, n.cielo), q.r(1.8, 4.4)]); nodos.push(g({ fill: '#FFFDF0' }, pts.map(([x, y, r], i) => (i % 6 ? C(x, y, r, false, { opacity: 0.85 }) : spark(x, y, r * 3.4, false))))); }
  if (n.aurora) nodos.push(...[['#7CF5C4', 0], ['#B388FF', 74], ['#4CC9F0', 140]].map(([c, dy], i) => P(`M-20 ${210 + dy}Q300 ${60 + dy} 640 ${190 + dy}T1300 ${170 + dy}T1900 ${210 + dy}T2420 ${110 + dy}V${300 + dy}Q2100 ${380 + dy} 1860 ${330 + dy}T1260 ${320 + dy}T640 ${330 + dy}T-20 ${340 + dy}Z`, e.lin([[0, c, 0], [0.45, c, 0.42 - i * 0.07], [1, c, 0]]))));
  nodos.push(...n.luces.filter((l) => !l[3]).map(([x, y, r]) => C(x, y, r * 0.62, halo)));
  if (n.luna) nodos.push(luna(e, ...n.luna));
  if (n.luciernagas) nodos.push(...Array.from({ length: 22 }, () => { const x = q.r(60, w - 60), y = q.r(560, 1180); return [C(x, y, 24, halo), C(x, y, 5, '#FFF6B0')]; }).flat());
  nodos.push(R(-300, -300, w + 600, alto + 600, 0, e.lin([[0, '#0B0830', 0.4], [0.25, '#0B0830', 0], [0.72, '#0B0830', 0], [1, '#0B0830', 0.5]])));
  brillo.append(...nodos);
  box.append(tinte, brillo);
  return box;
}
/** La luna del experto lleva corona. */
function luna(d, x, y, r) {
  const s = r / 70;
  return g({ transform: `translate(${x} ${y}) scale(${f(s * 100) / 100})` }, [
    C(0, 0, 210, d.rad([[0, '#DCE6FF', 0.6], [0.4, '#B9C8FF', 0.22], [1, '#B9C8FF', 0]], 0.5, 0.5, 0.5)), C(0, 0, 70, d.rad([[0, '#FFFFFF'], [0.6, '#FFF3C9'], [1, '#EBD08C']]), stroke('#8C7A54', 4)), g({ fill: '#E2C98C', opacity: 0.6 }, [C(-34, 26, 10, false), C(34, 34, 7, false), C(40, -14, 9, false), C(-46, -8, 6, false)]),
    P('M-28-2Q-20-12-12-2M12-2Q20-12 28-2', null, stroke('#4A3A20', 5.4)), P('M-12 18Q0 30 12 18', null, stroke('#4A3A20', 5)), g({ fill: '#FF9E8A', opacity: 0.55 }, [E(-34, 12, 8, 5, false), E(34, 12, 8, 5, false)]),
    g({ transform: 'translate(-33 -116) rotate(-7 33 40) scale(.68)' }, [P(`${PICOS}${ARO}`, TINTA, stroke(TINTA, 11)), P(PICOS, '#FFD23F'), P(ARO, '#FFE27A', stroke(TINTA, 4)), P('M50 32L60 46L50 60L40 46Z', '#E8364F', stroke('#8E0F28', 3)), C(8, 22, 6, '#FFE27A', stroke(TINTA, 4)), C(92, 22, 6, '#FFE27A', stroke(TINTA, 4)), C(50, 9, 7, '#FFE27A', stroke(TINTA, 4))]),
  ]);
}
/** Viste de noche un mapa ya montado. Las figuras de la escena se quedan quietas: de noche todo duerme, y así la luz se pinta una sola vez. */
export function putNight(mapa, map) {
  const lienzo = mapa.querySelector('.cru-mapa__lienzo'), escena = lienzo.querySelector('.cru-escena'), noche = nightEl(map);
  lienzo.querySelector('.cru-mapa__noche, .cru-noche')?.remove();
  if (escena) escena.after(noche); else lienzo.prepend(noche);
  mapa.classList.add('es-noche');
  return noche;
}
