// TriviGalaxia · Arte — Planeta Hechizo y su guardián.
// Un mundo de noche con un gorro de pico torcido, calderos en vez de cráteres y una estela de chispas en vez de anillo. Su guardián es un mago
// redondo de mangas enormes: si le das, se le caen las cartas de la manga; si le ganas, la varita echa flores y del gorro sale un conejo.
// Lo llaman planetEl y bossEl (planets.js); aquí no se decide nada del juego.
import { g, P, C, E, R, f, stroke, tint, shade, ink, mix, starD, spark, polar } from './core.js';

export const withHat = (pack) => pack.id === 'magia';
const GOLD = '#FFD34D', NIGHT = '#4A3CB4';
const star = (x, y, r, color = GOLD, more) => P(starD(x, y, r, r * 0.5), color, more);

/** Gorro de pico doblado, de pie en (0, 0): 100 de ancho y unos 84 de alto. `brim: false`, sin ala. */
function pointyHat(cloth, band, edge, { w = 3, stars = GOLD } = {}) {
  const o = stroke(edge, w), cone = 'M-31 1C-25-20-19-42-4-58C8-71 28-78 42-70C50-65 45-56 37-55C26-55 21-49 23-40C27-24 30-12 33 1Q0 12-31 1Z';
  return [
    E(1, 4, 51, 10.5, cloth, o), P('M-41 5.5Q-26 11-6 12', null, stroke(tint(cloth, 0.55), 2.8, { opacity: 0.8 })),
    P(cone, cloth, o), P('M-23-17Q-15-38-1-50', null, stroke(tint(cloth, 0.55), 4, { opacity: 0.8 })), P('M22-41Q14-37 5-40', null, stroke(shade(cloth, 0.3), 2.6)),
    star(-3, -30, 8.4, stars), star(14, -54, 5, stars), star(17, -24, 5, stars),
    P('M-31 1Q-29.500-6-28-12Q1-2 28.500-13Q30.800-7 33 1Q0 12-31 1Z', band, o), star(41, -70, 6.6, stars, stroke(edge, w * 0.7)),
  ];
}
/** Caldero hundido en el suelo y visto desde arriba, con la poción burbujeando y un churrete. */
function cauldron(x, y, r, potion, iron, k = 0) {
  const ry = r * 0.72;
  return g({ transform: `translate(${f(x)} ${f(y)})` }, [
    E(0, r * 0.2, r * 1.16, ry * 1.2, iron, stroke(shade(iron, 0.4), 1.6)), E(0, 0, r * 1.06, ry * 1.06, tint(iron, 0.3)), E(0, r * 0.07, r * 0.86, ry * 0.82, shade(iron, 0.45)),
    E(0, r * 0.13, r * 0.8, ry * 0.72, potion), E(0, r * 0.17, r * 0.5, ry * 0.36, tint(potion, 0.45)),
    P(`M${f(-r * 0.6)} ${f(r * 0.45)}q0 ${f(r * 0.7)} ${f(r * 0.17)} ${f(r * 0.7)}t${f(r * 0.17)}${f(-r * 0.5)}Z`, potion),
    [[-0.42, -0.02, 0.2], [0.36, -0.12, 0.26], [0.08, -0.36, 0.16], [k % 2 ? 0.5 : -0.2, -0.62, 0.12]].map(([a, b, c]) => [C(a * r, b * r, c * r, tint(potion, 0.3), stroke(tint(potion, 0.8), Math.max(0.9, r * 0.07))), C((a - 0.06) * r, (b - 0.07) * r, c * r * 0.3, '#FFFFFF')]),
  ]);
}

/** Lo que se mueve por la bola: calderos, estrellas y remolinos de noche. `tile` es el ancho del mosaico. */
export function magicTexture(H, tile, { c0, c1 }) {
  const iron = mix(c1, '#7C74E0', 0.35), swirl = mix(c1, '#6C63E0', 0.62);
  return [
    P(`M0 ${H * 0.2}Q30 ${H * 0.1} 66 ${H * 0.2}T132 ${H * 0.2}T198 ${H * 0.2}T${tile} ${H * 0.2}M0 ${H * 0.84}Q30 ${H * 0.76} 66 ${H * 0.84}T132 ${H * 0.84}T198 ${H * 0.84}T${tile} ${H * 0.84}`, null, stroke(swirl, 6, { opacity: 0.55 })),
    [[34, 0.5, 17], [80, 0.74, 13], [104, 0.4, 12], [146, 0.6, 18], [188, 0.8, 11], [206, 0.42, 15], [246, 0.7, 11.5]].map(([x, y, r], i) => cauldron(x, H * y, r, c0, iron, i)),
    [[12, 0.7, 3.4], [64, 0.24, 3.8], [84, 0.48, 2.8], [118, 0.86, 3.4], [178, 0.26, 3.2], [182, 0.54, 2.6], [234, 0.12, 3.4], [228, 0.68, 3]].map(([x, y, r], i) => star(x, H * y, r, i % 3 ? GOLD : '#FFFFFF')),
  ];
}
/** Lo de fuera de la bola: el gorro y la estela de chispas, por detrás y por delante. */
export function magicPlanet({ cx, cy, rad, c0, c2, tone, anim, locked }) {
  const rx = rad * 1.62, ry = rad * 0.42, tr = { transform: `rotate(-14 ${cx} ${cy})` }, at = (a) => [cx + Math.cos(a * Math.PI / 180) * rx, cy + 10 + Math.sin(a * Math.PI / 180) * ry], gold = tone(GOLD);
  // una cinta que se afila: empieza ancha delante, a la derecha, y se pierde por detrás
  const ribbon = (a0, a1, w0, w1) => { const N = 26, up = [], dn = []; for (let i = 0; i <= N; i++) { const t = i / N, [x, y] = at(a0 + (a1 - a0) * t), w = (w0 + (w1 - w0) * t) / 2; up.push(`${f(x)} ${f(y - w)}`); dn.unshift(`${f(x)} ${f(y + w)}`); } return `M${up.join('L')}L${dn.join('L')}Z`; };
  const [hx, hy] = at(8), chispa = (a, r, col, k, dy = 0) => { const [x, y] = at(a); return spark(x, y + dy, r, col, { class: anim ? `tga-twinkle${k ? ` tga-d${k}` : ''}` : null }); };
  const [px, py] = polar(cx, cy, rad - 7, -104);
  return {
    back: g(tr, [P(ribbon(182, 330, 6, 1), c2, { opacity: locked ? 0.4 : 0.7 }), locked ? null : [chispa(205, 5, gold, 2, -4), chispa(238, 4, '#FFFFFF', 0, -5)]]),
    front: g(tr, [P(ribbon(8, 182, 11, 6), c2, stroke(ink(c2, 0.5), 2)), P(ribbon(14, 178, 4, 2), tint(c2, 0.65)), star(hx, hy, 12, gold, stroke(ink(gold, 0.45), 2.2)), C(hx - 2.5, hy - 3, 2.2, '#FFFFFF', { opacity: 0.85 }),
      locked ? null : [chispa(48, 7, '#FFFFFF', 2, -8), chispa(82, 5.5, gold, 0, 9), chispa(118, 7, tint(c0, 0.3), 3, -9), chispa(150, 5.5, gold, 2, 9)]]),
    hat: g({ transform: `translate(${px} ${py}) rotate(-13) scale(.98)` }, [g({ class: anim ? 'tga-wob' : null }, pointyHat(c0, c2, ink(c0, 0.34), { w: 2.6, stars: gold }))]),
  };
}

// ───────────────────────── el guardián ─────────────────────────
export const MAGIC_BODY = 'M100 56C138 56 159 80 159 113C159 150 136 172 100 172C64 172 41 150 41 113C41 80 62 56 100 56Z';
/** Una carta, con la esquina doblada de tanto usarla. */
const card = (x, y, rot, suit, edge) => g({ transform: `translate(${x} ${y}) rotate(${rot})` }, [R(-8.5, -12, 17, 24, 3, '#FFFFFF', stroke(edge, 2.2)), suit === 'star' ? star(0, 0.4, 6.4, '#FF5FA8') : suit === 'moon' ? P('M2.500-6A6.200 6.200 0 1 0 5.500 3.500A5 5 0 0 1 2.500-6Z', '#5A49D6') : P('M0 6C-8 1-6.500-5-2.900-5C-1-5 0-3.700 0-2.700C0-3.700 1-5 2.900-5C6.500-5 8 1 0 6Z', '#E0263C')]);
/** Varita de h de largo, de pie en (0, 0): negra, con las dos puntas blancas. */
const wand = (h) => [P(`M0 0V${-h}`, null, stroke('#15103A', 9.4)), P(`M0 0V${-h}`, null, stroke('#4B3FA8', 5)), P(`M0 0V-6M0 ${-h + 7}V${-h}`, null, stroke('#FFFFFF', 5)), P(`M-1.400-10V${-h + 12}`, null, stroke('#8C82E6', 1.4))];
const flower = (x, y, r, color, edge) => g({ transform: `translate(${x} ${y})` }, [Array.from({ length: 5 }, (_, i) => C(...polar(0, 0, r * 0.72, i * 72 - 90), r * 0.56, color, stroke(edge, 1.8))), C(0, 0, r * 0.48, GOLD, stroke(edge, 1.4))]);
function rabbit(edge) {      // asoma del gorro, de medio cuerpo; (0, 0) es el borde del gorro
  const o = stroke(edge, 2.6), ear = (sg, a) => g({ transform: `translate(${sg * 6.5} -21) rotate(${sg * a})` }, [E(0, -13, 5.4, 14.5, '#FFFFFF', o), E(0, -12, 2.4, 9.4, '#FF9EC4')]);
  return [ear(-1, 9), ear(1, 24), C(0, -13, 14, '#FFFFFF', o), g({ fill: '#FF9EC4', opacity: 0.7 }, [C(-9, -8, 2.6), C(9, -8, 2.6)]), C(-5, -14.5, 2.4, '#2A2350'), C(5, -14.5, 2.4, '#2A2350'), C(-5.7, -15.4, 0.8, '#FFFFFF'), C(4.3, -15.4, 0.8, '#FFFFFF'), P('M-2.200-9.500H2.200L0-7.200Z', '#FF6FA3', stroke('#FF6FA3', 1)), P('M0-7.200V-5.400M-3.600-4.400Q-1.500-3 0-5.400Q1.500-3 3.600-4.400', null, stroke('#2A2350', 1.6)), [-8, 8].map((x) => E(x, 0, 4.6, 3.6, '#FFFFFF', o))];
}
/** Brazo levantado de S a W con una manga enorme: estrecha en el hombro, muy ancha en la muñeca y con el forro a la vista. La mano sale de dentro. */
function sleeve([sx, sy], [x, y], b, c0, lining, edge) {
  const L = Math.hypot(x - sx, y - sy), a = f(Math.atan2(y - sy, x - sx) * 180 / Math.PI), low = x > sx ? 1 : -1;      // low: hacia dónde cuelga la tela
  return g({ transform: `translate(${sx} ${sy}) rotate(${a})` }, [
    P(`M0 -12Q${f(L * 0.5)} ${low > 0 ? -12 : -26} ${f(L)} ${-b}Q${f(L + 5)} 0 ${f(L)} ${b}Q${f(L * 0.5)} ${low > 0 ? 26 : 12} 0 12Z`, NIGHT, stroke(edge, 3)), E(L, 0, 6.6, b, lining, stroke(edge, 2.8)), E(L + 0.6, 0, 3, b * 0.62, shade(lining, 0.35)),
    star(L * 0.62, 0, 4.6), C(L + 9, 0, 10, c0, stroke(edge, 2.8)), P(`M${f(L + 5)}-5.500Q${f(L + 9)}-8 ${f(L + 13)}-4.500`, null, stroke(tint(c0, 0.6), 2.2)),
  ]);
}

/** Todo lo del guardián según cómo le vaya: `back` (capa, brazos y varita, por detrás del cuerpo), `cards` y `hat`, por delante, y `floor`, lo que acaba en el suelo. */
export function magicBoss({ c0, c2, mood, animated }) {
  const ko = mood === 'vencido', hurt = mood === 'danado', edge = '#17103F', twinkle = (k) => ({ class: animated ? `tga-twinkle${k ? ` tga-d${k}` : ''}` : null }), arm = (S, W, b = 15) => sleeve(S, W, b, c0, c2, edge);
  const back = [
    P(ko ? 'M64 74Q22 112 30 172Q43 180 56 173Q71 181 86 174H114Q128 181 142 173Q156 180 170 172Q178 112 136 74Z' : 'M62 72Q22 106 23 176Q35 184 48 176Q60 185 74 177H126Q140 185 152 176Q165 184 177 176Q178 106 138 72Z', NIGHT, stroke(edge, 3.2)),
    [[35, 158, 5], [165, 156, 5], [48, 172, 3.6], [154, 173, 3.4]].map(([x, y, r]) => star(x, y, r)),
  ];
  if (ko) back.push(arm([56, 116], [31, 140], 13), g({ transform: 'translate(177 88) rotate(5)' }, [wand(32), g({ transform: 'translate(0 -36) scale(.86)' }, [
    P('M0 8Q-10 2-13-6M0 8Q8 2 12-6M0 8V-10', null, stroke('#2E9E5B', 4)), P('M-4 3q-10 2-13-5q9-3 13 5ZM5 3q10 1 12-6q-9-2-12 6Z', '#5BD37E', stroke('#1E6B3E', 1.6)), flower(-13, -11, 9, '#FF7FB8', edge), flower(13, -10, 9, '#8FD8FF', edge), flower(0, -21, 10.5, '#FFFFFF', edge)])]), arm([146, 112], [171, 95], 13));
  else if (hurt) back.push(arm([56, 112], [35, 94]), g({ transform: 'translate(172 84)' }, [      // la varita, blanda como un espagueti, y una nubecilla de humo
    [['#15103A', 9.4], ['#4B3FA8', 5]].map(([c, w]) => P('M0 0V-18C0-36 8-42 15-34', null, stroke(c, w))), P('M12.500-36.500Q14-36 15-34', null, stroke('#FFFFFF', 5)), g({ fill: '#C9C3F2', opacity: 0.9 }, [C(19, -44, 4.4), C(14, -52, 3.4), C(20, -59, 2.4)])]), arm([144, 112], [166, 94]));
  else back.push(arm([56, 110], [33, 84], 16), g({ transform: 'translate(174 74) rotate(6)' }, [wand(42), g({ transform: 'translate(0 -49)' }, [
    star(0, 0, 11, GOLD, { ...stroke('#8A5A00', 2), ...twinkle(0) }), spark(-15, -8, 5.4, '#FFFFFF', twinkle(2)), spark(13, 11, 4.6, c2, twinkle(3)), spark(-11, 13, 4, '#FFFFFF', twinkle(3)), spark(8, -16, 4.6, '#FFFFFF', twinkle(2))])]), arm([144, 110], [168, 84], 16));
  return {
    back,
    cards: hurt ? [card(165, 126, 24, 'heart', edge), card(182, 146, -24, 'star', edge), card(164, 166, 62, 'moon', edge)] : null,
    hat: ko ? null : g({ transform: hurt ? 'translate(109 65) rotate(9) scale(.84 .7)' : 'translate(99 63) rotate(-4) scale(.84 .72)' }, [g({ class: animated ? 'tga-wob' : null }, pointyHat(NIGHT, c2, edge, { w: 3.6 }))]),
    floor: ko ? g({ transform: 'translate(156 151)' }, [      // el gorro boca arriba y el conejo dentro
      P('M-24 0C-20 16-14 31 3 36C15 39 31 35 33 27C34 21 27 21 23 23C18 24 20 12 24 0Z', NIGHT, stroke(edge, 3)), P('M-24 4Q-22 11-20 16Q0 22 21 15L23 4Q0 11-24 4Z', c2, stroke(edge, 2.2)), star(4, 26, 5), E(0, 0, 38, 8, NIGHT, stroke(edge, 3)), E(0, -0.6, 25, 4.6, shade(NIGHT, 0.5)),
      g({ class: animated ? 'tga-wob' : null }, rabbit(edge)), P('M-25-0.600Q-20 4 0 4T25-0.600L36 0Q30 7 0 7T-36 0Z', NIGHT),
    ]) : null,
  };
}
