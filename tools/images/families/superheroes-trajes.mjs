// Planeta Súper, disfraces: maniquíes con capa, antifaz, botas, guantes o cinturón, y capas, cortinas, percheros y telas para contar y pensar.
import { C, L, LETRAS, MANIQUI, P, PIEZAS, TELA, antifaz, botaSuelta, capaSuelta, chapa, circ, dicho, elip, espalda, fallo, figura, globo, letra, leeTraje, linea, lista, mover, n, p, parche, poli, rect, tubo, vacio } from './_superheroes.mjs';
import { duda, gota, recta } from './_laboratorio.mjs';
import { lamina, usa } from './_fino.mjs';

const num = (q, fam, t, a, b, que) => { if (!/^\d{1,3}$/.test(t ?? '') || +t < a || +t > b) fallo(fam, q, `${que}: de ${a} a ${b}`); return +t; };
const ANCHO = 184, ALTO = 250;

const traje = {
  id: 'traje',
  help: `Un maniquí disfrazado: \`traje:capa+botas\`. Piezas: ${lista(PIEZAS)}, y también \`capa-rayas\` y \`capa-lunares\`; \`traje:liso\`, sin nada. Quien no lleva botas va con zapatillas, y quien no lleva guantes, con los dedos al aire. \`traje:cinturon-sobre-capa\`: una capa cerrada por delante con el cinturón encima.`,
  list: () => ['cinturon', 'antifaz', 'botas', 'guantes', 'capa', 'capa+botas+antifaz', 'botas+antifaz', 'capa+antifaz', 'capa+botas', 'capa+botas+guantes', 'antifaz+guantes+botas', 'capa+guantes', 'capa-rayas', 'capa-lunares', 'liso', 'cinturon-sobre-capa'],
  names: (q) => (q === 'cinturon-sobre-capa' ? 'Cinturón abrochado encima de una capa' : `Disfraz con ${dicho(leeTraje(q, 'traje', q))}`),
  render(q) {
    if (q === 'cinturon-sobre-capa') {
      const c = p(TELA);
      return lamina(230, 262, mover([figura({}), P('M-40-150Q0-166 40-150C64-110 74-70 80-34Q60-46 42-32Q20-46 0-32Q-20-46-42-32Q-60-46-80-34C-74-70-64-110-40-150Z', c), L('M0-134V-108M0-70V-42M-30-66L-40-46M30-66L40-46M-26-118L-34-102M26-118L34-102', '#5F38B8', 5), P('M-63-102Q0-84 63-102L68-80Q0-60-68-80Z', p('#EE7A0E')), circ(0, -81, 17, p(C.amarillo)), circ(0, -81, 6, p('#fff', 3)), P('M-34-152Q0-134 34-152Q0-170-34-152Z', p('#6E43D6')), circ(0, -141, 8, p(C.dorado, 4)), elip(0, -190, 37, 41, p(MANIQUI)), L('M0-182v9', '#A9B0CB', 5)], 115, 254));
    }
    return lamina(ANCHO, ALTO, mover(figura(leeTraje(q, 'traje', q)), ANCHO / 2, 244));
  },
};

const fila = (xs, { letras, alto = 0, puesto = 0, u = 184 } = {}) => xs.map((s, i) => { const x = u * (i + 0.5) + 4; return [s ? usa(s.clave ?? `sup-${dicho(s)}`, () => (s.dibujo ?? figura(s)).flat(9).filter(Boolean).join(''), x, 240 + alto) : vacio(x - 72, 14 + alto, 144, 224), letras ? chapa(LETRAS[i + puesto], x, 272 + alto, 25) : '']; });
const trajes = {
  id: 'trajes',
  help: 'Varios maniquíes en fila (de 2 a 6), separados por comas: `trajes:capa,botas,capa,capa+botas`; `_` es un hueco. Detrás: `:letras` (A, B, C…) o `:puntos=capa-1+antifaz-2+botas-4` (arriba, lo que vale cada pieza). `trajes:12:capa=2+7+9`: 12 (o 6), y llevan capa los de esos sitios. `trajes:botones=4:3`: 3 disfraces con 4 botones. `trajes:parche`: uno de frente con un parche y tres de espaldas, A, B y C.',
  list: () => ['capa,botas,capa,capa+botas', 'capa+antifaz,botas+antifaz,capa+antifaz,capa+guantes:letras', 'capa,botas,capa,botas,capa,_', 'capa+botas+cinturon,capa+botas', 'capa+guantes+botas,capa+guantes+botas,capa+botas,capa+guantes+botas:letras', 'capa+antifaz,capa,capa+antifaz,antifaz,capa', 'capa-lisa,capa-rayas,capa-lunares:letras', 'capa+antifaz,antifaz+botas,capa+botas,botas:puntos=capa-1+antifaz-2+botas-4', '6:capa=2+5', '12:capa=2+7+9', 'botones=4:3', 'parche'],
  names: (q) => (q === 'parche' ? 'Uno de frente con un parche y tres de espaldas' : /^\d/.test(q) ? `${q.split(':')[0]} disfraces y algunos con capa` : q.startsWith('botones') ? 'Disfraces con botones' : `${q.split(':')[0].split(',').length} disfraces en fila`),
  render(q) {
    const [a, b, ...z] = q.split(':'); if (z.length) fallo('trajes', q, 'sobra algo');
    if (q === 'parche') {
      const m = 230; return lamina(m + 3 * 176 + 12, 296, [mover([figura({}), parche(-20, -122)], 108, 240), recta(204, 130, 244, 130, C.senal, 9, 22), ['izq', 'der', ''].map((l, i) => { const x = m + 104 + 176 * i; return [mover(espalda(l), x, 240), chapa(LETRAS[i], x, 270, 24)]; })]);
    }
    if (a.startsWith('botones=')) {
      const k = num(q, 'trajes', a.slice(8), 1, 6, 'los botones'), t = num(q, 'trajes', b, 2, 5, 'los disfraces'), bot = Array.from({ length: k }, (_, i) => { const y = -130 + (i * 54) / Math.max(1, k - 1); return circ(0, y, 8.5, p(C.senal, 4)); });
      return lamina(170 * t + 8, 252, fila(Array.from({ length: t }, () => ({ clave: `sup-botones-${k}`, dibujo: figura({}, { extra: [P('M-32-138Q-30-150 0-150T32-138L28-94Q36-76 34-58H-34Q-36-76-28-94Z', p('#A9DDF2')), L('M-34-62H34', C.tinta, 4), bot] }) })), { u: 170 }));
    }
    if (/^\d+$/.test(a)) {
      const t = num(q, 'trajes', a, 6, 12, 'cuántos'), si = new Set((/^capa=([\d+]+)$/.exec(b ?? '')?.[1] ?? '').split('+').map(Number)); if (![6, 12].includes(t) || [...si].some((i) => i < 1 || i > t)) fallo('trajes', q, 'son 6 o 12, y `capa=` lleva sitios que existan');
      const col = t === 6 ? 6 : 4, u = 178, h = 240; return lamina(col * u + 6, (t / col) * h + 6, Array.from({ length: t }, (_, i) => usa(si.has(i + 1) ? 'sup-capa' : 'sup-nada', () => figura(si.has(i + 1) ? { capa: 'lisa' } : {}).flat(9).filter(Boolean).join(''), 3 + u * ((i % col) + 0.5), h * (Math.floor(i / col) + 1) - 2, 0.97)));
    }
    const xs = a.split(',').map((t) => (t === '_' ? null : leeTraje(t, 'trajes', q))); if (xs.length < 2 || xs.length > 6) fallo('trajes', q, 'de 2 a 6 disfraces');
    const pts = /^puntos=((?:[a-z]+-\d)(?:\+[a-z]+-\d)*)$/.exec(b ?? ''); if (b && b !== 'letras' && !pts) fallo('trajes', q, 'detrás solo va `:letras` o `:puntos=`');
    if (!pts) return lamina(xs.length * 184 + 8, b ? 302 : 250, fila(xs, { letras: b === 'letras' }));
    const W = xs.length * 184 + 8, ley = pts[1].split('+').map((t) => t.split('-')), u = W / ley.length, IC = { capa: () => mover(capaSuelta('lisa', 74), 0, -34, 0.86), antifaz: () => antifaz(0, 2, 1.1), botas: () => [botaSuelta(-20, 28, 0.82), botaSuelta(24, 28, 0.82)], guantes: () => '', cinturon: () => '' };
    return lamina(W, 432, [rect(4, 4, W - 8, 112, p('#FFF6DA', 4), 18), ley.map(([k, v], i) => { if (!Object.hasOwn(IC, k)) fallo('trajes', q, `no hay ninguna pieza «${k}»`); const x = u * (i + 0.5); return [mover(IC[k](), x - 58, 60), letra('=', x + 14, 62, 62), letra(v, x + 72, 60, 84, { color: C.senal, peso: 16 })]; }), fila(xs, { letras: true, alto: 130 })]);
  },
};

const cambio = {
  id: 'antes-despues',
  help: 'La misma persona disfrazada, antes y después, con una flecha en medio: `antes-despues:capa+guantes+botas,capa+botas`. Mismas piezas que `traje:`.',
  list: () => ['capa+guantes+botas,capa+botas', 'capa-rayas+guantes+botas,capa-lunares+botas+antifaz'], names: () => 'El mismo disfraz, antes y después',
  render(q) { const xs = q.split(','); if (xs.length !== 2) fallo('antes-despues', q, 'son dos disfraces separados por una coma'); return lamina(530, 292, [xs.map((t, i) => { const x = 108 + 314 * i; return [mover(figura(leeTraje(t, 'antes-despues', q)), x, 240), letra(i ? 'Después' : 'Antes', x, 271, 38)]; }), recta(226, 126, 300, 126, C.senal, 11, 28)]); },
};

const SOMBRA = '#3A3358';
const SOMBRAS = {
  // de perfil, hacia la derecha, para que lo de la espalda se vea
  capa: ['capa', P('M-6-156C-40-140-62-90-84-34Q-68-40-62-22Q-46-34-36-16Q-24-26-12-20L4-100Z', { fill: SOMBRA })], mochila: ['mochila', [rect(-58, -148, 48, 72, { fill: SOMBRA }, 16), rect(-68, -112, 18, 32, { fill: SOMBRA }, 7)]],
  paraguas: ['paraguas', [L('M44-104V-250', SOMBRA, 7), P('M-44-214C-36-276 124-276 132-214Q110-228 88-214Q66-228 44-214Q22-228 0-214Q-22-228-44-214Z', { fill: SOMBRA })]], globo: ['globo', [L('M44-104Q58-150 52-196', SOMBRA, 4), elip(52, -230, 29, 35, { fill: SOMBRA }), P('M44-198H60L52-206Z', { fill: SOMBRA })]],
};
const sombraTraje = {
  id: 'sombra-traje', help: `La sombra de una persona de lado con una cosa: \`sombra-traje:capa\`. Hay: ${lista(SOMBRAS)}.`, list: () => Object.keys(SOMBRAS), names: (k) => `Sombra de alguien con ${SOMBRAS[k]?.[0] ?? k}`,
  render(k) {
    if (!Object.hasOwn(SOMBRAS, k)) fallo('sombra-traje', k, `solo hay ${lista(SOMBRAS)}`); const alto = k === 'paraguas' || k === 'globo', o = { fill: SOMBRA };
    return lamina(230, 282, mover([elip(6, 0, 74, 9, { fill: '#DAD6EA' }), SOMBRAS[k][1], elip(6, -186, 34, 36, o), P('M36-190L50-180L36-174Z', o), P('M-12-190C-14-226 34-232 40-204L20-204Z', o), P('M-16-146Q4-158 24-146L22-66H-14Z', o), L('M-4-74L-12-10M12-74L26-10', SOMBRA, 24), L('M-14-6H4M24-6H42', SOMBRA, 13), alto ? L('M8-136L44-108', SOMBRA, 17) : L('M8-136L30-92', SOMBRA, 17)], k === 'capa' ? 124 : 96, 272, alto ? 0.98 : 1.14));
  },
};

// ---------- Capas sueltas ----------
const ESTRELLA = 'M0-40L11.500-15L39-12L18.600 6L24 33L0 19.500L-24 33L-18.600 6L-39-12L-11.500-15Z';
const cuadros = (x, y, c, f, l, o = {}) => [Array.from({ length: c * f }, (_, i) => rect(x + (i % c) * l, y + Math.floor(i / c) * l, l, l, p(o.fill ?? '#F3EEFF', 3, '#8A7FC0'))), rect(x, y, c * l, f * l, p('none', 6))];
const tijeras = (x, y, giro = 0, k = 1) => mover([P('M0 0L-8-50L6-6ZM0 0L8-50L-6-6Z', p('#C9CEE2', 4)), circ(-13, 19, 11, p('none', 14)), circ(-13, 19, 11, p('none', 6, C.rojo)), circ(13, 19, 11, p('none', 14)), circ(13, 19, 11, p('none', 6, C.rojo))], x, y, k, giro);
const capa = {
  id: 'capa-suelta',
  help: 'Una capa sola: `capa-suelta:lisa`, `:rayas`, `:lunares`; `capa-suelta:agujero` (con forma de estrella), `capa-suelta:mitad=5` (la mitad izquierda, con 5 lunares), `capa-suelta:doblada` (con un corte de tres lados en el doblez), `capa-suelta:trozos=3` (cuatro cuadrados de 3 cm), `capa-suelta:cuadricula=6x4` (el lado corto de arriba es el cuello).',
  list: () => ['lisa', 'rayas', 'lunares', 'agujero', 'mitad=5', 'doblada', 'trozos=3', 'cuadricula=6x4'], names: (q) => ({ agujero: 'Capa con un agujero', doblada: 'Tela doblada con un corte' })[q] ?? 'Capa',
  render(q) {
    if (['lisa', 'rayas', 'lunares'].includes(q)) return lamina(150, 170, mover(capaSuelta(q, 136), 75, 18));
    const GRANDE = 'M143 20C104 24 82 40 74 74C58 146 36 214 14 268q22 20 50 2t50 2t51 0', CUELLO = 'M130 8Q148 22 165 22T200 8L214 44Q188 62 165 62T116 44Z';
    if (q === 'agujero') return lamina(330, 296, [P(`${GRANDE}t51-2t50-2t50-2C294 214 272 146 256 74C248 40 226 24 187 20Z`, p(TELA, 7)), L('M82 128Q68 188 56 236M248 128Q262 188 274 236', '#6E43D6', 6), P(CUELLO, p(C.dorado, 6)), mover(P(ESTRELLA, p('#fff', 6)), 165, 166, 1.6)]);
    let m = /^mitad=(\d)$/.exec(q);
    if (m) {
      const k = num(q, 'capa-suelta', m[1], 2, 8, 'los lunares'), pts = [[128, 88], [96, 134], [138, 160], [74, 196], [122, 222], [142, 122], [52, 244], [146, 240]].slice(0, k);
      return lamina(330, 300, [P(`${GRANDE}V20Z`, p('#D6417B', 7)), pts.map(([x, y]) => circ(x, y, 13, { fill: '#FFE27A' })), P('M187 20C226 24 248 40 256 74C272 146 294 214 316 268q-22 20-50 2t-50 2t-51 0V20Z', { ...p('#FBEAF1', 5, '#C9A3B5'), strokeDasharray: '12 13' }), letra('?', 214, 164, 96, { color: C.senal, peso: 14 }), P('M165 22T200 8L214 44Q188 62 165 62Z'.replace('T200 8', 'Q182 22 200 8'), { ...p('#FFF3D6', 5, '#C9A3B5'), strokeDasharray: '12 13' }), P('M130 8Q148 22 165 22V62Q140 62 116 44Z', p(C.dorado, 6)), P('M165 4V296', { ...p('none', 6, C.senal), strokeDasharray: '3 14' })]);
    }
    if (q === 'doblada') return lamina(400, 270, [P('M60 34H300V96L240 134L300 172V236H60Z', p(TELA, 7)), L('M76 236V252H300V236', C.tinta, 6), P('M76 238H300V250H76Z', { fill: '#B79AF7' }), P('M300 14V96M300 172V260', { ...p('none', 6, C.senal), strokeDasharray: '4 13' }), P('M300 96L240 134L300 172', { ...p('none', 6), strokeDasharray: '14 10' }), tijeras(352, 134, -90, 1), L('M96 70H150M96 96H128', '#CDB8FF', 7)]);
    m = /^trozos=(\d)$/.exec(q);
    if (m) {
      const l = 122, T = [['#0E8F8A', 0, 0], ['#D6417B', 1, 0], ['#EE7A0E', 0, 1], ['#8A5CF0', 1, 1]];
      return lamina(400, 330, [T.map(([c, i, j]) => rect(120 + i * l, 60 + j * l, l, l, p(c, 6))), P(`M${120 + l} 66V${54 + 2 * l}M126 ${60 + l}H${114 + 2 * l}`, { ...p('none', 5, '#fff'), strokeDasharray: '2 12' }), [0, 1].map((i) => [L(`M${126 + i * l} 42H${114 + (i + 1) * l}M${126 + i * l} 34v16M${114 + (i + 1) * l} 34v16`, C.tinta, 4), letra(`${m[1]} cm`, 120 + l * (i + 0.5), 20, 34)]), [0, 1].map((j) => [L(`M102 ${66 + j * l}V${54 + (j + 1) * l}M94 ${66 + j * l}h16M94 ${54 + (j + 1) * l}h16`, C.tinta, 4), letra(`${m[1]} cm`, 48, 60 + l * (j + 0.5), 34)])]);
    }
    m = /^cuadricula=(\d)x(\d)$/.exec(q);
    if (m) {
      const f = num(q, 'capa-suelta', m[1], 3, 8, 'el largo'), c = num(q, 'capa-suelta', m[2], 3, 6, 'el ancho'), l = 46, x = 90, y = 60, W = c * l, H = f * l;
      return lamina(W + 180, H + 84, [cuadros(x, y, c, f, l, { fill: '#E4D8FF' }), P(`M${x} ${y}H${x + W}`, p('none', 14, C.dorado)), P(`M${x} ${y - 7}H${x + W}M${x} ${y + 7}H${x + W}`, p('none', 4)), letra('cuello', x + W / 2, 26, 42)]);
    }
    fallo('capa-suelta', q, 'no lo conozco');
  },
};

const PUNTOS = { 1: [[0, 0]], 2: [[-14, -14], [14, 14]], 3: [[0, -20], [-18, 12], [18, 12]], 4: [[-16, -16], [16, -16], [-16, 16], [16, 16]], 5: [[-18, -18], [18, -18], [0, 0], [-18, 18], [18, 18]], 6: [[0, -30], [-13, -8], [13, -8], [-26, 14], [0, 14], [26, 14]], 7: [[0, -30], [-13, -8], [13, -8], [-26, 14], [0, 14], [26, 14], [0, 36]], 10: [[0, -36], [-13, -14], [13, -14], [-26, 8], [0, 8], [26, 8], [-39, 30], [-13, 30], [13, 30], [39, 30]] };
const conLunares = (k, largo = 128) => capaSuelta('lunares', largo, { puntos: PUNTOS[k].map(([x, y]) => [x * 1.08, y * 1.08 + largo * 0.56]) });
const CLASES = { rayas: 'a rayas', lunares: 'de lunares', lisa: 'lisa' };
const capasFila = {
  id: 'capas-fila',
  help: 'Capas en fila: `capas-fila:rayas,lunares,lisa,_` (`_` = hueco), o con ese número de lunares: `capas-fila:1,3,6,10,_` (vale 1 a 7 y 10). En tabla, por filas separadas con `/`: `capas-fila:1,2,3/2,3,5/4,3,_`, o con la tela y el largo (`l` larga, `m` media, `c` corta): `capas-fila:lunares.l,rayas.l,lisa.l/…`.',
  list: () => ['rayas,lunares,lisa,rayas,lunares,_', '1,3,6,10,_', '1,2,3/2,3,5/4,3,_', 'lunares.l,rayas.l,lisa.l/lunares.m,rayas.m,lisa.m/lunares.c,rayas.c,_'], names: (q) => (q.includes('/') ? 'Tabla de capas con un hueco' : 'Fila de capas con un hueco'),
  render(q) {
    const F = q.split('/').map((f) => f.split(',')), k = F[0].length; if (k < 2 || k > 6 || F.length > 3 || F.some((f) => f.length !== k)) fallo('capas-fila', q, 'de 2 a 6 capas por fila, y todas las filas iguales');
    const tabla = F.length > 1, u = tabla ? 140 : 130, h = tabla ? 164 : 182, una = (t) => {
      if (Object.hasOwn(PUNTOS, t)) return conLunares(t); const [c, l] = t.split('.'); if (!Object.hasOwn(CLASES, c) || (l && !'lmc'.includes(l))) fallo('capas-fila', q, `«${t}» no vale`); return capaSuelta(c, { l: 128, m: 88, c: 48 }[l] ?? 128);
    };
    return lamina(k * u + 8, F.length * h + 6, [tabla ? F.map((f, j) => f.map((_, i) => rect(4 + i * u, 3 + j * h, u, h, p('#F6F3FF', 3, '#B9B0DA')))) : '', F.map((f, j) => f.map((t, i) => { const x = 4 + u * (i + 0.5), y = 3 + h * j; return t === '_' ? vacio(x - 52, y + 14, 104, h - 28) : mover(una(t), x, y + 20); }))]);
  },
};

// ---------- Cortina ----------
const TELON = '#C9365B', PIESC = [C.naranja, '#0FA391', '#8A5CF0', '#FFC93C', '#3D83F5'];
const cortina = {
  id: 'cortina',
  help: 'Una cortina con gente detrás: `cortina:pies=6` (botas que asoman, de dos en dos; si son impares, uno va a la pata coja); `cortina:cabezas=5:pies=7`; `cortina:cabezas=5:patas=14` (cabezas con capucha y un cartel); `cortina:voces` (tres bocadillos, A, B y C).',
  list: () => ['pies=6', 'pies=7', 'cabezas=5:pies=7', 'cabezas=5:patas=14', 'voces'], names: () => 'Gente escondida detrás de una cortina',
  render(q) {
    const tela = (y, h, W) => [rect(18, y, W - 36, h, p(TELON, 7)), L(Array.from({ length: Math.round((W - 60) / 46) }, (_, i) => `M${44 + i * 46} ${y + 12}q${i % 2 ? 8 : -8} ${h / 2} 0 ${h - 26}`).join(''), '#8E1F40', 6), P(`M18 ${y + h - 20}H${W - 18}V${y + h}H18Z`, p('#FFC93C', 5))];
    const barra = (y, W) => [rect(6, y, W - 12, 15, p(C.dorado, 5), 7), Array.from({ length: Math.round((W - 40) / 60) }, (_, i) => circ(40 + i * 60, y + 14, 9, p('none', 4)))];
    const pies = (x, y, c, dos) => [dos ? botaSuelta(x - 28, y, 1, c) : '', botaSuelta(x + (dos ? 22 : -4), y, 1, c)];
    if (q === 'voces') {
      const T = [['Lo tengo yo'], ['Yo no', 'lo tengo'], ['A no lo', 'tiene']], u = 236, W = 3 * u + 16;
      return lamina(W, 420, [T.map((ls, i) => { const x = 8 + u * (i + 0.5); return [globo(x, 62, 220, 104, [[x, 148]], { cuerpo: ls.map((t, j) => letra(t, x, ls.length === 1 ? 62 : 40 + j * 44, 40, { max: 200 })) }), mover([P('M-52 60V-6C-52-62 52-62 52-6V60Z', p(PIESC[i])), elip(0, 2, 32, 34, p(MANIQUI)), [-12, 12].map((k) => circ(k, -2, 5, { fill: C.tinta }))], x, 208)]; }), rect(6, 240, W - 12, 15, p(C.dorado, 5), 7), rect(18, 250, W - 36, 104, p(TELON, 7)), L(Array.from({ length: 15 }, (_, i) => `M${44 + i * 46} 262v82`).join(''), '#8E1F40', 6), T.map((_, i) => chapa(LETRAS[i], 8 + u * (i + 0.5), 384, 30))]);
    }
    const o = Object.fromEntries(q.split(':').map((t) => t.split('='))); if (Object.keys(o).some((k) => !['pies', 'cabezas', 'patas'].includes(k)) || !(o.pies || o.patas)) fallo('cortina', q, 'mira la ayuda');
    const cab = o.cabezas ? num(q, 'cortina', o.cabezas, 2, 5, 'las cabezas') : 0, f = o.pies ? num(q, 'cortina', o.pies, 2, 10, 'los pies') : 0, N = cab || Math.ceil(f / 2), coja = o.pies ? N * 2 - f : 0; if (o.pies && (coja < 0 || coja > N)) fallo('cortina', q, 'no cuadran las cabezas y los pies');
    const u = cab ? 132 : 170, W = N * u + 60, y0 = cab ? 118 : 14, h = cab ? 150 : 190, base = y0 + h + 54;
    // quién va a la pata coja: repartidos
    const cojos = new Set({ 0: [], 1: [2], 2: [1, 3], 3: [0, 2, 3] }[coja] ?? []), xs = Array.from({ length: N }, (_, i) => 30 + u * (i + 0.5));
    return lamina(W, base + (o.patas ? 4 : 14), [
      cab ? xs.map((x, i) => mover([P('M-46 80V-4C-46-56 46-56 46-4V80Z', p(PIESC[i])), o.patas ? [P('M-29 2C-29-34 29-34 29 2V70H-29Z', p('#FFF3D6', 4)), [-11, 11].map((k) => circ(k, 4, 5.5, { fill: C.tinta }))] : [elip(0, 6, 29, 31, p(MANIQUI)), [-11, 11].map((k) => circ(k, 4, 5, { fill: C.tinta })), L('M-8 18q8 6 16 0', C.tinta, 4)]], x, 62)) : '',
      o.pies ? [L(`M10 ${base + 6}H${W - 10}`, C.grisOsc, 6), xs.map((x, i) => pies(x, base, PIESC[i], !cojos.has(i)))] : '', tela(y0, o.patas ? h + 40 : h, W), barra(y0 - 8, W),
      o.patas ? [rect(W / 2 - 150, y0 + 48, 300, 90, p('#fff', 6), 12), letra(`${num(q, 'cortina', o.patas, 2, 30, 'las patas')} patas`, W / 2, y0 + 93, 64)] : '',
    ]);
  },
};

// ---------- Percheros ----------
const barraP = (x0, x1, y = 30) => [tubo(`M${x0} ${y}H${x1}`, C.marron, 10, 4)];
const percha = (x, y) => L(`M${x} ${y}v14`, C.tinta, 6);
const ANTIFACES = [['#8A5CF0', 0], ['#EE7A0E', 1], ['#0FA391', 2], ['#D6417B', 3]];
const perchero = {
  id: 'perchero',
  help: 'Cosas colgadas: `perchero:capas=5` (de 2 a 7, iguales); `perchero:regla=40+60+80+50` (capas A, B, C, D junto a una regla de 100 cm); `perchero:ganchos=4:rayas=4` (ganchos numerados y una capa de rayas en ese). Varios, para combinar: `perchero:capas=3,antifaces=4` o `perchero:capas=3,antifaces=2,botas=4` (todas distintas).',
  list: () => ['capas=5', 'regla=40+60+80+50', 'ganchos=4:rayas=4', 'capas=3,antifaces=4', 'capas=3,antifaces=2,botas=4'], names: (q) => (q.includes(',') ? 'Percheros con piezas de disfraz' : 'Capas colgadas'),
  render(q) {
    let m = /^capas=(\d)$/.exec(q);
    if (m) { const k = num(q, 'perchero', m[1], 2, 7, 'las capas'), u = 124, W = k * u + 40; return lamina(W, 196, [barraP(12, W - 12, 20), Array.from({ length: k }, (_, i) => { const x = 20 + u * (i + 0.5); return [percha(x, 24), mover(capaSuelta('lisa', 128, { color: ['#8A5CF0', '#EE7A0E', '#0FA391', '#D6417B', '#E9A92C', '#3D83F5', '#8BC34A'][i] }), x, 46)]; })]); }
    m = /^regla=(\d+(?:\+\d+){1,3})$/.exec(q);
    if (m) {
      const xs = m[1].split('+').map((t) => num(q, 'perchero', t, 20, 90, 'el largo')), e = 4, u = 130, x0 = 124, W = x0 + xs.length * u + 10, y0 = 78;
      return lamina(W, y0 + 90 * e + 24, [
        [20, 40, 60, 80].map((v) => P(`M${x0 - 24} ${y0 + v * e}H${W - 8}`, { ...p('none', 4, '#9AA3C4'), strokeDasharray: '4 11' })),
        xs.map((v, i) => { const x = x0 + u * (i + 0.5), b = 46, H = v * e; return [P(`M${x - 12} ${y0}C${x - 30} ${y0} ${x - 34} ${y0 + 12} ${x - 36} ${y0 + 26}L${x - b - 6} ${y0 + H}H${x + b + 6}L${x + 36} ${y0 + 26}C${x + 34} ${y0 + 12} ${x + 30} ${y0} ${x + 12} ${y0}Z`, p(PIESC[i], 6)), P(`M${x - 17} ${y0 - 14}Q${x} ${y0 - 4} ${x + 17} ${y0 - 14}L${x + 22} ${y0 + 6}Q${x} ${y0 + 18} ${x - 22} ${y0 + 6}Z`, p(C.dorado, 4)), chapa(LETRAS[i], x, 30, 25)]; }),
        rect(8, y0 - 6, 84, 90 * e + 22, p('#FFF0C2', 6), 6), Array.from({ length: 10 }, (_, i) => L(`M92 ${y0 + i * 10 * e}h${i % 2 ? -14 : -26}`, C.tinta, 5)), [20, 40, 60, 80].map((v) => letra(v, 38, y0 + v * e, 38))]);
    }
    m = /^ganchos=(\d):rayas=(\d)$/.exec(q);
    if (m) { const k = num(q, 'perchero', m[1], 3, 6, 'los ganchos'), r = num(q, 'perchero', m[2], 1, k, 'el gancho'), u = 140, W = k * u + 30; return lamina(W, 250, [rect(8, 8, W - 16, 58, p('#E8B878', 6), 10), Array.from({ length: k }, (_, i) => { const x = 15 + u * (i + 0.5); return [letra(i + 1, x, 36, 46), L(`M${x} 66V92q0 14 14 12`, C.tinta, 13), L(`M${x} 66V92q0 14 14 12`, C.dorado, 5), r === i + 1 ? mover(capaSuelta('rayas', 132), x, 104) : '']; })]); }
    const G = q.split(',').map((t) => /^(capas|antifaces|botas)=(\d)$/.exec(t)); if (G.length < 2 || G.length > 3 || G.some((t) => !t)) fallo('perchero', q, 'mira la ayuda');
    const u = 116, W = Math.max(...G.map(([, , k]) => +k)) * u + 50; let y = 0;
    const cuerpo = G.map(([, que, t]) => {
      const k = num(q, 'perchero', t, 2, 4, 'de cada cosa'), alto = { capas: 172, antifaces: 98, botas: 104 }[que], y0 = y; y += alto; const xs = Array.from({ length: k }, (_, i) => W / 2 + (i - (k - 1) / 2) * u), a = xs[0] - 58, b = xs[k - 1] + 58;
      if (que === 'capas') return [barraP(a, b, y0 + 16), xs.map((x, i) => [percha(x, y0 + 20), mover(capaSuelta(['lisa', 'rayas', 'lunares', 'lisa'][i], 112, i === 3 ? { color: C.naranja } : {}), x, y0 + 42)])];
      if (que === 'antifaces') return [barraP(a, b, y0 + 16), xs.map((x, i) => [L(`M${x - 34} ${y0 + 56}Q${x} ${y0 - 4} ${x + 34} ${y0 + 56}`, C.tinta, 4), antifaz(x, y0 + 62, 1.12, ...ANTIFACES[i])])];
      return [xs.map((x, i) => mover([botaSuelta(-20, 0, 0.92, PIESC[i]), botaSuelta(16, 0, 0.92, PIESC[i])], x, y0 + 74)), tubo(`M${a} ${y0 + 88}H${b}`, C.marron, 10, 4)];
    });
    return lamina(W, y + 4, cuerpo);
  },
};

const tela = {
  id: 'tela', help: '`tela:6x4:2x2`: una tela en cuadrícula de 6 × 4 cuadros y, al lado, una pieza de 2 × 2.', list: () => ['6x4:2x2', '8x3:2x1'], names: () => 'Tela en cuadrícula y una pieza',
  render(q) {
    const m = /^(\d)x(\d):(\d)x(\d)$/.exec(q); if (!m) fallo('tela', q, 'es como `6x4:2x2`'); const [c, f, a, b] = m.slice(1).map(Number); if (c > 9 || f > 6 || a > c || b > f || !a || !b) fallo('tela', q, 'la pieza cabe en la tela'); const l = 46, H = Math.max(f, b) * l;
    return lamina((c + a) * l + 96, H + 24, [cuadros(12, 12, c, f, l, { fill: '#CFF3EC' }), cuadros((c * l) + 84, 12 + (H - b * l) / 2, a, b, l, { fill: '#CDB8FF' }), P(`M${c * l + 84 + a * l * 0.2} ${10 + (H - b * l) / 2}h${a * l * 0.6}`, p('none', 13, C.dorado))]);
  },
};
const platillo = (x, y, cosas) => [L(`M${x} ${y - 100}L${x - 62} ${y}M${x} ${y - 100}L${x + 62} ${y}`, C.tinta, 4), cosas, P(`M${x - 72} ${y}H${x + 72}Q${x + 52} ${y + 26} ${x} ${y + 26}T${x - 72} ${y}Z`, p(C.dorado))];
const balanzas = {
  id: 'balanzas-traje', help: 'Dos balanzas en equilibrio, una al lado de otra: `balanzas-traje:3:2` (una capa pesa 3 antifaces y unas botas, 2 capas). De 1 a 3.', list: () => ['3:2'], names: () => 'Dos balanzas con piezas de disfraz',
  render(q) {
    const m = /^([1-3]):([1-3])$/.exec(q); if (!m) fallo('balanzas-traje', q, 'son dos números de 1 a 3');
    const una = (x, izq, der) => [tubo(`M${x} 74V226`, '#C9CEE2', 8), tubo(`M${x - 84} 70H${x + 84}`, '#C9CEE2', 8), circ(x, 68, 11, p(C.rosa)), rect(x - 48, 222, 96, 16, p(C.morado), 5), platillo(x - 84, 172, izq(x - 84, 172)), platillo(x + 84, 172, der(x + 84, 172))];
    const c = (x, y, k = 0.86) => mover(capaSuelta('lisa', 92), x, y - 94 * k, k), a = (k) => (x, y) => Array.from({ length: k }, (_, i) => antifaz(x, y - 16 - i * 29, 0.95, '#EE7A0E')), b = (x, y) => [botaSuelta(x - 25, y - 6, 0.9), botaSuelta(x + 19, y - 6, 0.9)];
    return lamina(664, 246, [una(166, (x, y) => c(x, y), a(+m[1])), una(498, b, (x, y) => (m[2] === '1' ? c(x, y) : Array.from({ length: +m[2] }, (_, i) => c(x + (i - (m[2] - 1) / 2) * 60, y, 0.62)))), linea(332, 20, 332, 230, 4, '#C9CEE2')]);
  },
};

export const familias = [traje, trajes, cambio, sombraTraje, capa, capasFila, cortina, perchero, tela, balanzas];
