// Más piezas para los planos inventados (docs/MAPAS.md §4, «Los de la segunda tanda»): dibujos propios que no hay en Fluent Emoji, sitios con
// dos renglones de rótulo y adornos de suelo. Cada dibujo, en un cuadro de 64 × 64.
import { INK, art as shared, circulo, el, grupo, line, rect, shape, texto, trazo } from './_planos.mjs';
import { outline, rectPoints } from './_base.mjs';

const ink = { stroke: INK, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, thin = { ...ink, 'stroke-width': 1.4 };
const box = (x, y, w, h, fill, rx = 0, more = ink) => rect(x, y, w, h, { rx, fill, ...more });
const dot = (x, y, r, fill, more) => circulo(x, y, r, { fill, ...more });
const oval = (cx, cy, rx, ry, fill, more = ink) => el('ellipse', { cx, cy, rx, ry, fill, ...more });

const OWN = {
  manzano: () => [box(28, 38, 8, 22, '#8A5A2B', 2), shape('M12 34Q4 24 14 17Q17 5 31 6Q46 3 50 16Q61 22 53 34Q48 46 33 42Q18 46 12 34Z', '#7DBB55'), [[22, 19], [37, 15], [45, 28], [28, 31], [16, 30]].map(([x, y]) => dot(x, y, 4, '#E5383B', thin))],
  trigo: () => [[14, 32, 50].map((x, i) => [line(`M${x} 62V${i === 1 ? 20 : 26}`, '#C98B1E', 2.6), [0, 1, 2].map((k) => { const y = (i === 1 ? 20 : 26) + k * 9; return [oval(x - 5, y, 3.4, 6, '#FFC93C', { ...thin, transform: `rotate(-28 ${x - 5} ${y})` }), oval(x + 5, y, 3.4, 6, '#FFC93C', { ...thin, transform: `rotate(28 ${x + 5} ${y})` })]; }), oval(x, i === 1 ? 11 : 17, 3.4, 6.5, '#FFC93C', thin)])],
  colmena: () => [box(8, 50, 48, 7, '#A9672F', 2), line('M14 57V62M50 57V62', '#7A4B22', 4), shape('M14 50Q9 44 14 39Q10 33 17 28Q15 21 23 18Q26 9 32 9Q38 9 41 18Q49 21 47 28Q54 33 50 39Q55 44 50 50Z', '#FFC93C'), line('M14 39H50M17 28H47M23 18H41', '#C98B1E', 2), dot(32, 43, 5, '#5A3A1C'), [[55, 14, 1], [8, 22, -1]].map(([x, y]) => [oval(x - 2, y - 4, 2.4, 3.6, '#fff', thin), oval(x + 2, y - 4, 2.4, 3.6, '#fff', thin), oval(x, y, 5, 3.6, '#FFC93C', thin), line(`M${x} ${y - 3.4}V${y + 3.4}`, INK, 1.8)])],
  caja: () => [box(8, 34, 48, 24, '#8FA3C4', 4), box(12, 48, 40, 7, '#5C6B84', 2, thin), shape('M14 34L20 18H50L52 34Z', '#DCE4F5'), box(24, 5, 24, 14, '#3A3247', 3), box(27, 8, 18, 8, '#8BE0A8', 1, { stroke: 'none' }), [0, 1, 2, 3].map((i) => [dot(24 + i * 7, 24, 2.2, '#6C4DF6'), dot(23 + i * 7.4, 30, 2.2, i === 3 ? '#E5383B' : '#6C4DF6')]), shape('M8 34V22H18V34Z', '#fff', { 'stroke-width': 1.4 }), line('M10 26H16M10 30H16', '#9AA6BF', 1.6)],
  cereales: () => [shape('M14 10H42V60H14Z', '#EE7A0E'), shape('M42 10L52 15V56L42 60Z', '#C65F08'), box(18, 15, 20, 9, '#fff', 2, thin), dot(28, 42, 10, '#fff', thin), [[24, 39], [30, 38], [33, 44], [26, 46]].map(([x, y]) => dot(x, y, 2.8, '#FFC93C', { stroke: '#B9773B', 'stroke-width': 1.4 }))],
  botella: (color = '#4CBDEB') => [box(27, 3, 10, 7, '#E5383B', 1, thin), shape('M28 10H36V20Q44 24 44 32V58Q44 61 40 61H24Q20 61 20 58V32Q20 24 28 20Z', color), box(20, 36, 24, 13, '#fff', 0, thin)],
  yogur: () => [shape('M12 18H52L46 58H18Z', '#fff'), oval(32, 18, 21, 5, '#FFD5E3'), shape('M14 30H50L48 44H16Z', '#EE3F7F', { 'stroke-width': 1.4 }), dot(32, 37, 4, '#fff')],
  choque: () => [oval(32, 51, 29, 9, '#4A4560'), shape('M8 48Q8 30 24 28H42Q56 30 57 48Q32 58 8 48Z', '#E5383B'), shape('M18 30Q18 20 27 20H31V30Z', '#FFC93C', { 'stroke-width': 1.6 }), line('M42 29L38 21', INK, 2.6), line('M33 22L43 19', INK, 3), line('M48 30V6', '#5C6B84', 2.4), line('M42 6H54', '#5C6B84', 3), line('M48 4l4 -4M48 6l6 2', '#FFC93C', 2), dot(17, 41, 4, '#FFF3AE', thin), dot(48, 41, 4, '#FFF3AE', thin)],
  taza: () => [oval(31, 53, 27, 7, '#fff'), shape('M8 22H50Q50 50 29 51Q8 50 8 22Z', '#FF9EC2'), line('M50 27Q62 25 60 35Q57 43 46 42', INK, 6), line('M50 27Q62 25 60 35Q57 43 46 42', '#FF9EC2', 2.6), oval(29, 22, 21, 6, '#8E1247'), dot(22, 14, 6, '#FFD9B0', thin), dot(36, 14, 6, '#E8B98A', thin), line('M16 12Q22 5 28 12M30 12Q36 5 42 12', '#6B4A2E', 3), [16, 29, 42].map((x) => dot(x, 36, 3.4, '#fff'))],
  encantado: () => [dot(48, 14, 11, '#FFE27A', { stroke: 'none' }), shape('M8 60V24H16V30H24V18H40V30H48V24H56V60Z', '#6C4DF6'), shape('M5 25L12 10L19 25Z', '#3A3247', { 'stroke-width': 1.6 }), shape('M21 19L32 2L43 19Z', '#3A3247', { 'stroke-width': 1.6 }), shape('M45 25L52 10L59 25Z', '#3A3247', { 'stroke-width': 1.6 }), box(28, 22, 8, 9, '#FFE27A', 3, thin), box(12, 32, 6, 8, '#FFE27A', 2, thin), box(46, 32, 6, 8, '#FFE27A', 2, thin), shape('M22 58V45Q22 34 32 34Q42 34 42 45V58L38.7 54L35.4 58L32 54L28.7 58L25.4 54Z', '#fff', { 'stroke-width': 1.6 }), dot(28.5, 44, 2, INK), dot(35.5, 44, 2, INK)],
  tronco: () => [shape('M0 38Q16 32 32 38T64 38V62H0Z', '#4CBDEB', { stroke: 'none' }), shape('M7 28H51V44H7Q3 36 7 28Z', '#A9672F'), oval(52, 36, 6, 8, '#F2C98A'), line('M52 33q3 3 0 6', '#A9672F', 1.6), line('M14 34H34M20 39H40', '#7A4B22', 1.8), dot(18, 20, 6, '#FFD9B0', thin), dot(35, 20, 6, '#E8B98A', thin), line('M12 18Q18 9 24 18M29 18Q35 9 41 18', '#3A3247', 3), line('M2 50q7-6 14 0t14 0t14 0t14 0M56 26q5 -4 7 2M57 20q2 -5 6 -4', '#fff', 2.8)],
  trono: () => [shape('M16 60V18Q16 12 21 14L32 5L43 14Q48 12 48 18V60H40V46H24V60Z', '#FFC93C'), shape('M22 38V22Q32 14 42 22V38Z', '#C22F5B', { 'stroke-width': 1.6 }), box(12, 36, 40, 10, '#C22F5B', 3), line('M10 32H18M46 32H54M14 32V46M50 32V46', INK, 3), dot(32, 10, 2.6, '#4CC9F0', thin), line('M27 27L32 23L37 27L32 32Z', '#FFC93C', 1.8)],
  barrotes: () => [shape('M10 60V26Q10 6 32 6Q54 6 54 26V60Z', '#3A3247'), line('M20 11V60M32 6V60M44 11V60', '#B9B4C2', 4.4), line('M10 34H54', '#8E889B', 4.4), box(27, 30, 11, 11, '#FFC93C', 2, thin), dot(32.5, 35.5, 1.8, INK), line('M10 60V26Q10 6 32 6Q54 6 54 26V60Z', INK, 2.4)],
  tapiz: () => [line('M6 9H58', '#7A4B22', 5), dot(6, 9, 3.4, '#FFC93C', thin), dot(58, 9, 3.4, '#FFC93C', thin), shape('M11 10H53V54L46 60L39 54L32 60L25 54L18 60L11 54Z', '#6C4DF6'), line('M16 14V51M48 14V51', '#FFC93C', 2.6), shape('M32 18L41 23V32Q41 41 32 45Q23 41 23 32V23Z', '#fff', { 'stroke-width': 1.6 }), shape('M32 24L34.4 29L40 29.4L35.8 33L37.2 38.4L32 35.4L26.8 38.4L28.2 33L24 29.4L29.6 29Z', '#E5383B', { 'stroke-width': 1 })],
  caldero: () => [line('M10 60L19 50M54 60L45 50M22 60L42 52M42 60L22 52', '#7A4B22', 4), shape('M24 55Q20 46 28 41Q29 47 32 43Q33 38 38 38Q45 46 40 55Z', '#EE7A0E', { 'stroke-width': 1.4 }), shape('M10 22H54Q58 47 32 48Q6 47 10 22Z', '#4A4560'), oval(32, 22, 23, 6, '#8BC34A'), dot(25, 21, 2.4, '#D7EEAE'), dot(37, 23, 3, '#D7EEAE'), line('M22 12q-4-4 0-8M33 11q-4-4 0-8M44 12q-4-4 0-8', '#9AA6BF', 2.4)],
  telesc: () => [line('M32 38L20 60M32 38L44 60M32 38V60', '#7A4B22', 3), shape('M8 33L45 13L51 24L14 42Z', '#C98B4F'), shape('M45 11L52 8L59 22L52 26Z', '#FFC93C'), shape('M5 35L10 32L14 41L9 43Z', '#FFC93C', { 'stroke-width': 1.6 })],
  bandera: () => [line('M16 62V4', '#7A4B22', 4), shape('M18 7L56 18L18 32Z', '#E5383B'), dot(16, 5, 3.4, '#FFC93C', thin)],
  reloj: () => [dot(32, 32, 27, '#FFC93C', ink), dot(32, 32, 21, '#fff', thin), line('M32 14V18M32 46V50M14 32H18M46 32H50', INK, 2.6), line('M32 33V20M32 33L42 38', INK, 4), dot(32, 33, 3, '#E5383B')],
  piramide: () => [dot(50, 15, 8, '#FFC93C', thin), shape('M2 56L26 14L38 34L44 26L62 56Z', '#F2C56B'), shape('M26 14L50 56H34Z', '#D9A24A', { 'stroke-width': 1.4 }), line('M19 27H31M13 37H37M8 47H42', '#C98B1E', 1.6), line('M2 58H62', '#C98B1E', 3)],
  inventos: () => [shape('M32 4C15 4 12 20 19 30Q24 36 24 42H40Q40 36 45 30C52 20 49 4 32 4Z', '#FFE27A'), line('M27 41V28L32 32L37 28V41', '#C98B1E', 2.4), box(23, 42, 18, 5, '#D5DAE6', 2, thin), box(24, 47, 16, 5, '#B9B4C2', 2, thin), shape('M27 52H37L34 57H30Z', '#5C6B84', { 'stroke-width': 1.4 }), line('M6 20H11M53 20H58M10 5L14 9M54 5L50 9', '#EE7A0E', 3)],
  entrada: () => [shape('M6 18H58V28Q52 32 58 38V48H6V38Q12 32 6 28Z', '#FFC93C'), line('M42 19V47', '#C98B1E', 2).replace('/>', ' stroke-dasharray="3 4"/>'), shape('M24 24L26.4 29.4L32 30L27.8 33.8L29 39.6L24 36.6L19 39.6L20.2 33.8L16 30L21.6 29.4Z', '#fff', { 'stroke-width': 1.2 })],
  lonja: () => [box(5, 24, 54, 36, '#FFF1CF'), [0, 1, 2, 3, 4, 5].map((i) => shape(`M${3 + i * 9.7} 10H${12.7 + i * 9.7}V25Q${7.8 + i * 9.7} 31 ${3 + i * 9.7} 25Z`, i % 2 ? '#fff' : '#3F8FD6', { 'stroke-width': 1.4 })), box(2, 44, 60, 14, '#CDEBFA', 2), [[17, 46], [35, 50], [51, 46]].map(([x, y]) => [shape(`M${x - 8} ${y}Q${x} ${y - 7} ${x + 5} ${y}Q${x} ${y + 7} ${x - 8} ${y}Z`, '#EE7A0E', { 'stroke-width': 1.4 }), shape(`M${x + 4} ${y}l5 -4v8Z`, '#EE7A0E', { 'stroke-width': 1.4 }), dot(x - 4, y - 0.6, 1, INK)])],
  pesquero: () => [line('M28 30V6M28 10L50 26M28 10L8 30', '#6B4A2E', 2.4), box(16, 20, 17, 17, '#fff', 2), box(20, 24, 9, 6, '#8FD0EE', 1, thin), shape('M2 36H58L62 32Q60 52 50 55H13Q4 50 2 36Z', '#3FA66B'), line('M5 43H58', '#fff', 2.4), shape('M40 22L52 26L50 36H42Z', 'none', { stroke: '#5C6B84', 'stroke-width': 1.6 }), line('M42 27L51 31M46 24L45 36', '#5C6B84', 1.4), line('M0 59q5-5 10 0t10 0t10 0t10 0t10 0t10 0', '#fff', 2.6)],
  grua: () => [line('M14 60V18M32 60V18M14 34H32M14 48L32 34M14 34L32 48', '#D97706', 4), shape('M4 12H60V19H4Z', '#FFC93C'), line('M23 12V3L52 12M23 3L6 12', '#D97706', 2.4), box(18, 19, 11, 10, '#8FD0EE', 1, thin), line('M52 19V34', INK, 1.8), box(42, 34, 20, 13, '#E5383B', 1), line('M47 36V45M52 36V45M57 36V45', '#fff', 1.6), line('M8 61H40', INK, 3.4)],
  contenedores: () => [[2, 40, '#3F6DFF'], [32, 40, '#EE7A0E'], [2, 22, '#FFC93C'], [32, 22, '#3FA66B'], [17, 4, '#E5383B']].map(([x, y, fill]) => [box(x, y, 30, 18, fill, 1), line([7, 13, 19, 25].map((d) => `M${x + d} ${y + 4}V${y + 14}`).join(''), '#fff', 1.8)]),
  astillero: () => [line('M6 62V10H58V62', '#5C6B84', 4), line('M6 10L20 24M58 10L44 24', '#5C6B84', 2.4), shape('M12 34H54L50 50H20Q13 46 12 34Z', '#E5383B'), shape('M12 34H54L53 39H13Z', '#fff', { 'stroke-width': 1.4 }), box(28, 22, 14, 12, '#fff', 1, thin), line('M20 51L15 60M44 51L49 60M32 51V60', '#A9672F', 4), line('M2 62H62', INK, 3)],
  transbordador: () => [box(38, 5, 7, 11, '#E5383B', 1, thin), box(20, 14, 32, 10, '#fff', 2), box(12, 23, 44, 11, '#fff', 2), [15, 24, 33, 42].map((x) => box(x + 1, 26, 6, 5, '#8FD0EE', 1, { stroke: 'none' })), [23, 32, 41].map((x) => box(x + 1, 17, 5, 4, '#8FD0EE', 1, { stroke: 'none' })), shape('M3 34H62L55 54H11Z', '#2F6FC0'), line('M5 40H60', '#fff', 2.6), line('M0 58q5-5 10 0t10 0t10 0t10 0t10 0t10 0', '#fff', 2.8)],
  'torre-control': () => [shape('M24 62L27 30H37L40 62Z', '#E6E8F2'), shape('M12 14H52L46 31H18Z', '#8FD0EE'), line('M25 14L27 31M39 14L37 31', INK, 1.6), box(15, 8, 34, 6, '#E5383B', 2), line('M32 8V1', INK, 2.4), line('M26 3q-3 -3 0 -6M38 3q3 -3 0 -6', '#EE7A0E', 2), line('M18 62H46', INK, 3)],
  hangar: () => [shape('M3 58V30Q8 8 32 8Q56 8 61 30V58Z', '#B8C4DA'), shape('M12 58V34Q15 19 32 19Q49 19 52 34V58Z', '#4A5568'), oval(32, 42, 6, 7, '#fff', thin), line('M13 44H51', '#fff', 4), line('M32 35V27', '#E5383B', 3.4), dot(22, 46, 2.6, '#EE7A0E'), dot(42, 46, 2.6, '#EE7A0E'), line('M10 24L16 28M54 24L48 28M32 8V13', '#7F8CA6', 2)],
  escaner: () => [box(2, 40, 60, 10, '#4A4560', 4), [10, 24, 40, 54].map((x) => dot(x, 45, 2.6, '#B9B4C2')), line('M8 50V60M56 50V60', INK, 3.4), shape('M20 40V12Q20 7 25 7H43Q48 7 48 12V40Z', '#8FA3C4'), box(25, 24, 18, 16, '#2B2540', 1, thin), line('M29 25V38M34 25V38M39 25V38', '#7F7887', 2), box(26, 11, 16, 9, '#8BE0A8', 1, thin), shape('M4 40V29H15V40Z', '#EE3F7F', { 'stroke-width': 1.6 }), line('M7 29Q9.5 23 12 29', INK, 1.8)],
  bascula: () => [box(4, 20, 30, 34, '#4F7BE8', 5), line('M12 20V10H26V20', INK, 3), line('M12 26V48M19 26V48M26 26V48', '#fff', 2), box(2, 54, 40, 7, '#5C6B84', 2), line('M48 61V26', '#5C6B84', 4), box(39, 8, 22, 18, '#3A3247', 3), texto('kg', 50, 16.5, 12, { color: '#8BE0A8' })],
  cinta: () => [oval(32, 46, 30, 13, '#5C6B84'), oval(32, 44, 20, 6, '#DCE4F5', thin), box(6, 20, 19, 22, '#E5383B', 4), line('M11 20V13H20V20', INK, 2.6), box(31, 13, 15, 26, '#FFC93C', 4), line('M35 13V6H42V13', INK, 2.6), box(47, 26, 14, 16, '#3FA66B', 3), line('M50 26V21H57V26', INK, 2.4)],
  casillas: () => [[0, 1, 2].map((c) => [0, 1, 2].map((r) => { const open = c === 1 && r === 1; return [box(5 + c * 18, 6 + r * 18, 18, 18, open ? '#3A3247' : ['#FFC93C', '#FFDB94'][(c + r) % 2], 1), open ? '' : dot(19 + c * 18, 15 + r * 18, 1.8, INK)]; })), shape('M26 40V31H38V40Z', '#EE3F7F', { 'stroke-width': 1.4 })],
  tren: (color = '#E5383B') => [shape('M2 48V26Q2 16 14 16H46Q58 18 62 40Q62 48 56 48Z', color), line('M3 40H61', '#fff', 3), [8, 20, 32].map((x) => box(x, 22, 9, 10, '#CDEBFA', 2, thin)), shape('M46 22H50Q55 25 57 33H46Z', '#CDEBFA', { 'stroke-width': 1.4 }), [12, 24, 40, 52].map((x) => dot(x, 50, 4, '#4A4560', thin))],
  bancos: () => [[8, 25, 42].map((x) => [box(x, 14, 14, 18, '#4F7BE8', 3), box(x - 1, 32, 16, 6, '#3F6DFF', 2)]), line('M4 40H60', '#5C6B84', 4), line('M12 42V56M52 42V56M8 56H16M48 56H56', '#5C6B84', 3.4)],
  banco: () => [box(4, 14, 56, 7, '#C98B4F', 2), box(4, 24, 56, 7, '#C98B4F', 2), box(2, 36, 60, 8, '#A9672F', 2), line('M12 16V56M52 16V56M7 56H17M47 56H57', INK, 3.4)],
  cofre: () => [shape('M6 30Q6 11 20 11H44Q58 11 58 30Z', '#A9672F'), box(6, 30, 52, 25, '#C98B4F', 2), line('M17 12V55M47 12V55', '#FFC93C', 5), line('M6 30H58', INK, 2.4), box(26, 25, 12, 14, '#FFC93C', 2), dot(32, 31, 2.2, INK), line('M32 31V35', INK, 2.2)],
  estatua: () => [box(12, 52, 40, 9, '#B9B4C2', 1), box(18, 44, 28, 8, '#D9D5E0', 1), shape('M22 44V36Q22 28 28 27V24H36V27Q42 28 42 36V44Z', '#EDEAF2'), dot(32, 16, 10, '#EDEAF2', ink), line('M22 14Q24 4 32 5Q41 4 42 14', '#B9B4C2', 4), dot(28.5, 16, 1.3, INK), dot(35.5, 16, 1.3, INK), line('M29 21Q32 23 35 21', INK, 1.6), line('M27 30L32 36L37 30', '#B9B4C2', 2.2)],
  buho: () => [shape('M12 10L22 14H42L52 10Q56 26 53 40Q48 58 32 58Q16 58 11 40Q8 26 12 10Z', '#A9774A'), oval(32, 43, 13, 13, '#F2D9B0', thin), line('M26 39l3 3l3-3M32 39l3 3l3-3M28 46l4 3l4-3', '#A9774A', 1.8), dot(22, 26, 9, '#fff', ink), dot(42, 26, 9, '#fff', ink), dot(23, 26, 4.4, INK), dot(41, 26, 4.4, INK), dot(24.4, 24.4, 1.4, '#fff'), dot(42.4, 24.4, 1.4, '#fff'), shape('M28 31H36L32 38Z', '#EE7A0E', { 'stroke-width': 1.6 }), line('M25 58v3M29 58v3M35 58v3M39 58v3', '#EE7A0E', 2.6)],
  rosal: () => [shape('M8 46Q2 34 14 28Q16 14 32 15Q48 14 50 28Q62 34 56 46Q48 58 32 56Q16 58 8 46Z', '#4E9A4E'), [[20, 28], [42, 27], [31, 41], [15, 43], [48, 43]].map(([x, y]) => [dot(x, y, 7.4, '#EE3F7F', thin), line(`M${x - 3} ${y}q3 -4 5 -0q-2 4 -4 1`, '#8E1247', 1.8)])],
  reno: () => [ // cabeza de reno: cuernos largos hacia atrás, hocico ancho y claro
    [1, -1].map((s) => grupo([line('M27 26Q12 24 9 3M13 17Q6 17 3 11M17 21Q18 12 15 6M23 24Q23 17 26 13', INK, 5.6), line('M27 26Q12 24 9 3M13 17Q6 17 3 11M17 21Q18 12 15 6M23 24Q23 17 26 13', '#D9B98C', 3)], s < 0 ? { transform: 'matrix(-1 0 0 1 64 0)' } : {})),
    shape('M21 32L8 28Q10 38 21 38Z', '#8C6A4F'), shape('M43 32L56 28Q54 38 43 38Z', '#8C6A4F'), shape('M20 30Q22 23 32 23Q42 23 44 30Q45 42 41 53Q38 61 32 61Q26 61 23 53Q19 42 20 30Z', '#A5825F'), oval(32, 53, 9.4, 7.6, '#F1E6D6', thin), oval(32, 50, 4.6, 3.2, '#3A3247', { stroke: 'none' }), dot(25.5, 38, 2.3, INK), dot(38.5, 38, 2.3, INK), line('M28 57Q32 59 36 57', INK, 1.6)],
  casita: () => [box(12, 30, 40, 30, '#FFF1CF'), shape('M5 32L32 8L59 32Z', '#D9573F'), box(26, 42, 12, 18, '#8A5A2B', 1, thin), box(16, 37, 8, 8, '#8FD0EE', 1, thin), box(41, 37, 8, 8, '#8FD0EE', 1, thin), box(43, 10, 7, 12, '#B9773B', 0, thin)],
  submarino: () => [line('M34 18V7H42', INK, 3.4), shape('M24 30V18H42V30Z', '#EE9B0E'), shape('M4 30L10 38L4 46V30Z', '#EE9B0E'), oval(35, 38, 27, 13, '#FFC93C'), [22, 35, 48].map((x) => dot(x, 37, 4.4, '#CDEBFA', ink))],
  buzo: () => [line('M36 26L58 14', '#3A3247', 7), shape('M54 8L63 14L60 21L53 17Z', '#EE7A0E', { 'stroke-width': 1.4 }), line('M34 30L52 36', '#3A3247', 7), shape('M50 32L62 34L60 42L50 39Z', '#EE7A0E', { 'stroke-width': 1.4 }), box(20, 14, 20, 9, '#FFC93C', 4, thin), shape('M16 24Q26 18 40 24L38 34Q26 38 17 34Z', '#3A3247'), line('M20 32L12 44L20 50', '#3A3247', 5), dot(12, 27, 8, '#FFD9B0', ink), shape('M4 23H13V31H5Z', '#8FD0EE', { 'stroke-width': 1.6 }), line('M10 35Q16 38 20 22', '#5C6B84', 2)],
};
/** Un dibujo de aquí, o de los que ya había, centrado en (x, y). */
export function art(name, x, y, size, ...more) {
  if (!OWN[name]) return shared(name, x, y, size);
  return grupo(OWN[name](...more), { transform: `translate(${(x - size / 2).toFixed(1)} ${(y - size / 2).toFixed(1)}) scale(${(size / 64).toFixed(3)})` });
}
/** Rótulo de uno o más renglones («Establo|de las vacas»), centrado en (x, y), con un halo claro para que se lea encima de lo que sea. */
export function caption(text, x, y, font = 17.5, { color = INK, halo = null } = {}) {
  const rows = text.split('|');
  return rows.map((row, i) => { const at = y + (i - (rows.length - 1) / 2) * font * 1.08; return [halo ? texto(row, x, at, font, { color: halo, stroke: halo, 'stroke-width': 5, 'stroke-linejoin': 'round' }) : '', texto(row, x, at, font, { color })]; });
}
/** Un redondel que se estira hasta casi llenar su cuadro: estanques, praditos. `n` = 2 es un óvalo; más, más cuadrado. */
export const soft = (x, y, w, h, n = 3.2) => Array.from({ length: 44 }, (_, i) => { const a = (i / 44) * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), p = (v) => Math.sign(v) * Math.abs(v) ** (2 / n); return [x + (w / 2) * (1 + p(c)), y + (h / 2) * (1 + p(s))]; });
/**
 * Sitios con dibujo y rótulo: clave → { box: [x, y, ancho, alto, redondeo], fill, label, icon, size, say, soft }. El dibujo va arriba y el rótulo debajo, los dos centrados.
 * `up` sube o baja el conjunto; `edge` es la valla o la pared.
 */
export function sites(list, { font = 17.5, halo = null, edge = null } = {}) {
  const zones = {}, over = [], labels = [], walls = [];
  for (const [key, place] of Object.entries(list)) {
    const [x, y, w, h, r = 0] = place.box, rows = place.label ? place.label.split('|').length : 0, f = place.font ?? font, tall = rows * f * 1.08, size = place.size ?? Math.min(w * 0.7, h - tall - 22), up = place.up ?? 0;
    const cx = x + w / 2, top = y + (h - size - tall - 5) / 2 + up;
    const ring = place.soft ? soft(x, y, w, h, place.soft) : rectPoints(x, y, w, h, r);
    zones[key] = { polygon: ring, fill: place.fill, say: place.say ?? `pone «${place.label.replaceAll('|', ' ')}»` };
    if (place.icon) over.push(art(place.icon, cx, top + size / 2, size));
    if (rows) labels.push(caption(place.label, cx, place.icon ? top + size + 5 + tall / 2 : y + h / 2 + up, f, { halo: place.halo ?? halo }));
    const line = place.edge ?? edge;
    if (line) walls.push(trazo(outline(ring), { fill: 'none', 'stroke-linejoin': 'round', ...line }));
  }
  return { zones, over, labels, walls };
}
/** Valla de madera: un travesaño y sus postes. */
export function fence(x, y, w, h, gap = 22) {
  const posts = [], nx = Math.round(w / gap), ny = Math.round(h / gap);
  for (let i = 0; i <= nx; i += 1) posts.push([x + (i * w) / nx, y], [x + (i * w) / nx, y + h]);
  for (let i = 1; i < ny; i += 1) posts.push([x, y + (i * h) / ny], [x + w, y + (i * h) / ny]);
  const d = posts.map(([a, b]) => `M${a.toFixed(1)},${(b - 5).toFixed(1)}v10`).join('');
  return [rect(x, y, w, h, { rx: 4, fill: 'none', stroke: '#8A5A2B', 'stroke-width': 3 }), line(d, '#6B4A2E', 6), line(d, '#C98B4F', 3)];
}
export const waterLines = (list, color = '#fff', width = 2.4) => line(list.map(([x, y]) => `M${x},${y}q5,-5 10,0t10,0`).join(''), color, width);
export const parked = (x, y, fill) => [rect(x - 9, y - 17, 18, 34, { rx: 5, fill, stroke: INK, 'stroke-width': 1.6 }), rect(x - 6, y - 8, 12, 7, { rx: 2, fill: '#CDEBFA' }), rect(x - 6, y + 7, 12, 5, { rx: 2, fill: '#CDEBFA' })];
export { INK, circulo, el, grupo, line, rect, shape, texto, trazo };
