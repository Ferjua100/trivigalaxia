// TriviGalaxia · Arte — Camino de niveles: insignias de rango y dibujo del premio de cada nivel (docs/NIVELES.md §4.5).
//   rankEl(levelOrRankId, { size = 48, level = false, animated = false, title })  → <svg> cuadrado, o null si no hay rango
//   prizeEl(prize, { size = 96, animated = false, title })                         → <svg> cuadrado con el premio
//   RANK_EMBLEMS                                                                   → motivos de insignia que sabe dibujar
// Los rangos (nombre, niveles, colores y motivo) y los premios están en /shared/levels.js: aquí solo se dibujan.
// Cada insignia cambia de SILUETA además de color, para reconocerla a 20 px sin leer nada (y sin distinguir colores).
import { RANKS, rankFor, rankById } from '/shared/levels.js';
import { THEMES, RARITIES, findItem } from '/shared/catalog.js';
import { el, g, P, C, E, R, f, stroke, root, defs, use, tint, shade, ink, mix, starD, sparkD, spark, polar } from './core.js';
import { avatarEl, frameEl } from './avatars.js';
import { planetEl } from './planets.js';
import { icon, hasIcon } from './icons.js';
import { chestEl } from './chest.js';

const FONT = "Fredoka, 'Nunito', system-ui, sans-serif";
const NAVY = '#14183F', GOLD = ['#FFF3B0', '#FFD23F', '#F08A00'], GOLD_INK = '#8A5A00';
const MIRROR = { transform: 'matrix(-1 0 0 1 100 0)' };
const both = (make) => [make(), g(MIRROR, make())];

/** Coloca un <svg> de arte dentro de otro (créalo con size: null). */
function nest(node, x, y, w, h) {
  node.setAttribute('x', f(x)); node.setAttribute('y', f(y)); node.setAttribute('width', f(w)); node.setAttribute('height', f(h));
  return node;
}
const label = (text, x, y, fs, more) => el('text', { x, y: f(y + fs * 0.35), 'text-anchor': 'middle', 'font-family': FONT, 'font-weight': 700, 'font-size': fs, fill: '#FFFFFF', ...more }, text);
const twk = (anim, extra = '') => (anim ? `tga-twinkle ${extra}`.trim() : null);

// ═════════════════════════ Insignias de rango ═════════════════════════
// Paleta de una insignia a partir de RANKS[i].colors = [principal, sombra, brillo].
function kit(rank, d, anim) {
  const [c, lo, hi] = rank.colors, I = ink(lo, 0.55);
  const G = d.lin([[0, tint(c, 0.5)], [0.45, c], [1, mix(c, lo, 0.75)]], 0.15, 0, 0.85, 1);   // metal del rango
  const Gd = d.lin([[0, mix(c, lo, 0.5)], [1, mix(lo, I, 0.3)]], 0.2, 0, 0.8, 1);             // cara interior, más honda
  const Gh = d.lin([[0, '#FFFFFF'], [1, hi]]);                                                // motivo claro
  return {
    c, lo, hi, I, d, anim, G, Gd, Gh,
    /** silueta con volumen y contorno */
    body: (dd, w = 3.4) => P(dd, G, stroke(I, w)),
    /** la misma silueta, encogida hacia el centro: la cara interior */
    face: (dd, k, cy = 50) => P(dd, Gd, { ...stroke(mix(lo, I, 0.4), 1.6), transform: `translate(${f(50 * (1 - k))} ${f(cy * (1 - k))}) scale(${k})` }),
    /** motivo relleno (claro, con contorno) */
    mark: (dd, w = 2) => P(dd, Gh, stroke(I, w)),
    /** motivo de trazo (claro, con contorno) */
    line: (dd, w) => [P(dd, null, stroke(I, w + 3.4)), P(dd, null, stroke(hi, w))],
    glint: (dd, w = 3) => P(dd, null, stroke('#FFFFFF', w, { opacity: 0.75 })),
  };
}
const hexD = (cx, cy, r) => { let p = ''; for (let i = 0; i < 6; i++) p += `${i ? 'L' : 'M'}${polar(cx, cy, r, i * 60 - 90).join(' ')}`; return `${p}Z`; };
const SHIELD_S = 'M50 11C57 17 64 19.5 71 19.5V50C71 68 62 80 50 89C38 80 29 68 29 50V19.5C36 19.5 43 17 50 11Z';

const EMBLEMS = {
  // Cadete: chapa redonda sencilla con una estrella pequeña
  estrella: (K) => [
    C(50, 50, 39, K.G, stroke(K.I, 3.4)),
    C(50, 50, 29.5, K.Gd, stroke(mix(K.lo, K.I, 0.4), 1.6)),
    K.mark(starD(50, 51, 16, 7.4)),
    K.glint('M20.5 37.5A32 32 0 0 1 37.5 20.5'),
  ],
  // Explorador: rombo de puntas redondeadas con la aguja de una brújula
  brujula: (K) => {
    const D = 'M43 9.5Q50 2.5 57 9.5L90.5 43Q97.5 50 90.5 57L57 90.5Q50 97.5 43 90.5L9.5 57Q2.5 50 9.5 43Z';
    return [
      K.body(D), K.face(D, 0.72),
      g({ fill: K.hi, opacity: 0.9 }, [C(50, 24.5, 2), C(75.5, 50, 2), C(50, 75.5, 2), C(24.5, 50, 2)]),
      g({ transform: 'rotate(38 50 50)' }, [
        P('M50 20.5L59 50H41Z', '#FFFFFF', stroke(K.I, 2.2)), P('M41 50H59L50 79.5Z', tint(K.c, 0.1), stroke(K.I, 2.2)),
        C(50, 50, 4.2, K.I), C(50, 50, 1.7, K.hi),
      ]),
      K.glint('M17.5 40.5L40.5 17.5'),
    ];
  },
  // Piloto: escudo con dos alas tendidas a los lados
  alas: (K) => {
    const wing = K.d.lin([[0, '#FFFFFF'], [1, tint(K.c, 0.35)]]);
    return [
      both(() => [
        P('M32 31C22 24 11 22 2 25.5C5 29 6.6 32 7 35.6C4.6 35.6 3 36.6 2 38.6C6 41.6 8.6 44.4 9.6 48C7.6 48 6 49 5 51C11 55.6 20 59.6 32 61Z', wing, stroke(K.I, 2.8)),
        P('M9 35.5C16 35.5 23 38 30 42M11 48C17 47.6 23.6 49.4 30 52.5', null, stroke(K.lo, 1.8, { opacity: 0.6 })),
      ]),
      K.body(SHIELD_S), K.face(SHIELD_S, 0.72),
      K.mark(sparkD(50, 49, 13.5, 0.26)),
      K.glint('M34 25.5C38.5 24.6 42.5 23 46 20.6', 2.4),
    ];
  },
  // Navegante: rueda de timón, un círculo con ocho cabillas
  timon: (K) => {
    const rays = (r0, r1) => Array.from({ length: 8 }, (_, i) => `M${polar(50, 50, r0, i * 45).join(' ')}L${polar(50, 50, r1, i * 45).join(' ')}`).join('');
    return [
      P(rays(12, 43.4), null, stroke(K.I, 11)),
      C(50, 50, 29.5, null, { stroke: K.I, 'stroke-width': 15 }),
      C(50, 50, 25, K.Gd),
      P(rays(12, 43.4), null, stroke(mix(K.c, K.lo, 0.3), 5.6)),
      P(rays(38.5, 43.4), null, stroke(tint(K.c, 0.45), 5.6)),
      C(50, 50, 29.5, null, { stroke: K.G, 'stroke-width': 9 }),
      C(50, 50, 10, K.Gh, stroke(K.I, 2.4)), C(50, 50, 3.6, K.I),
      K.glint('M24.5 39.5A27.5 27.5 0 0 1 39.5 24.5', 2.4),
    ];
  },
  // Capitán: escudo ancho con un galón arriba y un ancla
  ancla: (K) => {
    const D = 'M15 15H38L50 7L62 15H85Q91 15 91 21V47C91 70 73 85 50 95C27 85 9 70 9 47V21Q9 15 15 15Z';
    return [
      K.body(D), K.face(D, 0.8),
      K.line('M27.5 24.5L50 33L72.5 24.5', 4),
      K.line('M50 49.5V78M41.5 55H58.5M31.5 63Q33 78 50 78Q67 78 68.5 63M27.5 67.5L31.5 62L37 66.5M72.5 67.5L68.5 62L63 66.5', 3.8),
      C(50, 45, 3.6, null, { stroke: K.I, 'stroke-width': 6.6 }), C(50, 45, 3.6, null, { stroke: K.hi, 'stroke-width': 3 }),
      K.glint('M15.5 44V23Q15.5 21 17.5 21H30', 2.4),
    ];
  },
  // Comandante: hexágono con dos galones y una estrella
  galones: (K) => {
    const D = hexD(50, 50, 46);
    return [
      K.body(D), K.face(D, 0.76),
      K.line('M31 58L50 46.5L69 58M31 71L50 59.5L69 71', 5.4),
      K.mark(starD(50, 30, 10, 4.7)),
      K.glint('M14.5 44V31.5L32 21.4', 2.6),
    ];
  },
  // Almirante: escudo abrazado por dos ramas de laurel, con una estrella grande
  laurel: (K) => {
    const D = 'M50 16C56.5 21.5 63.5 24 70 24V50C70 66 61.5 76.5 50 84.5C38.5 76.5 30 66 30 50V24C36.5 24 43.5 21.5 50 16Z';
    const leaf = K.d.sym(g(null, [P('M0 0C-5.6-3.4-6.6-10 0-16.5C6.6-10 5.6-3.4 0 0Z', false), P('M0-2.6V-12', null, stroke(K.I, 1, { opacity: 0.45 }))]));
    const branch = () => [
      P('M46 93.5C22 90 7.5 70 9.5 45C10.5 34 15 24 22 16.5', null, stroke(K.I, 3.2)),
      Array.from({ length: 6 }, (_, i) => {
        const a = 108 + i * 26, [x, y] = polar(50, 50, 41, a);
        return [1, 0].map((j) => use(leaf, { transform: `translate(${x} ${y}) rotate(${f(a + 180 + (j ? 58 : -40))}) scale(${f((j ? 0.92 : 1.16) - i * 0.03)})`, fill: j ? tint(K.c, 0.5) : K.hi, ...stroke(K.I, 1.9) }));
      }),
    ];
    return [
      both(branch),
      K.body(D), K.face(D, 0.72),
      K.mark(starD(50, 48.5, 14.5, 6.8)),
      C(50, 93, 4.6, K.G, stroke(K.I, 2.2)),
      K.glint('M35 31C39.5 30 43.5 28.4 47 25.6', 2.2),
    ];
  },
  // Guardián: escudo grande de pico con una gema en el centro
  escudo: (K) => {
    const D = 'M50 2.5L63 12.5L88 6.5Q90.5 6 90.5 8.5V44C90.5 68 72.5 86 50 97.5C27.5 86 9.5 68 9.5 44V8.5Q9.5 6 12 6.5L37 12.5Z', GI = '#12589C';
    return [
      K.body(D), K.face(D, 0.8),
      P(D, null, { stroke: tint(K.c, 0.6), 'stroke-width': 1.4, opacity: 0.8, 'stroke-linejoin': 'round', transform: 'translate(5 5) scale(0.9)' }),
      P('M38 35.5H62L73 48.5L50 76L27 48.5Z', '#3AA9F5', stroke(GI, 6.2)),
      P('M38 35.5L43 48.5H27Z', '#8CE4FF'), P('M38 35.5H50L43 48.5Z', '#C9F6FF'), P('M50 35.5L57 48.5H43Z', '#9BEAFF'), P('M50 35.5H62L57 48.5Z', '#63CFFF'), P('M62 35.5L73 48.5H57Z', '#3AA9F5'),
      P('M27 48.5H43L50 76Z', '#4FC3FF'), P('M43 48.5H57L50 76Z', '#2E9BEF'), P('M57 48.5H73L50 76Z', '#1F78D6'),
      P('M27 48.5H73M38 35.5L43 48.5L50 35.5L57 48.5L62 35.5M43 48.5L50 76L57 48.5', null, { stroke: '#E9FBFF', 'stroke-width': 1, opacity: 0.75, 'stroke-linejoin': 'round' }),
      P('M38 35.5H62L73 48.5L50 76L27 48.5Z', null, stroke(GI, 2.2)),
      P('M39.6 38.4H47L44.4 44.4H35.4Z', '#FFFFFF', { opacity: 0.8 }),
      K.glint('M16.5 42V15.5L33 19.5', 2.6),
    ];
  },
  // Supernova: estrella de ocho puntas con rayos; núcleo blanco, halo celeste y rosa
  supernova: (K) => {
    const pink = K.hi, sky = K.lo, IS = ink(sky, 0.5);
    return [
      C(50, 50, 46, K.d.rad([[0, pink, 0.5], [0.7, pink, 0.2], [1, pink, 0]], 0.5, 0.5, 0.5)),
      P(starD(50, 50, 47, 19, 8, -67.5), K.d.lin([[0, tint(pink, 0.35)], [1, pink]]), stroke(ink(pink, 0.5), 2.8)),
      P(starD(50, 50, 43, 20.5, 8), K.d.lin([[0, tint(sky, 0.55)], [1, sky]], 0.15, 0, 0.85, 1), stroke(IS, 3)),
      P(starD(50, 50, 32, 11.5, 4), K.c, stroke(mix(sky, IS, 0.35), 1.8)),
      C(50, 50, 9.5, K.d.rad([[0, '#FFFFFF'], [0.6, '#FFFFFF'], [1, tint(sky, 0.6)]], 0.5, 0.5, 0.5)),
      spark(63.5, 36.5, 4.2, '#FFFFFF', { class: twk(K.anim) }),
    ];
  },
  // Leyenda: estrella con alas y corona, de oro con un toque de arcoíris
  corona: (K) => {
    const wing = K.d.lin([[0, '#FFFFFF'], [1, tint(K.c, 0.45)]]), S = starD(50, 56, 35, 16);
    const iris = K.d.lin([[0, '#FF9ECD'], [0.25, '#FFE66D'], [0.5, '#7CF5C4'], [0.75, '#7FD8FF'], [1, '#B79CFF']], 0, 0, 1, 1);
    const glint = (x, y, r, fill, cls) => spark(x, y, r, fill, { stroke: '#E0A100', 'stroke-width': 0.8, 'stroke-opacity': 0.6, class: cls });
    return [
      both(() => [
        P('M34 62C20 59.6 7.6 49.6 2.6 34.6C8.8 39.6 15 40.8 20 39.6C15 34.6 12.6 28.4 12.6 22C18.8 30.8 27.6 34.6 36 36Z', wing, stroke(K.I, 2.8)),
        P('M29.6 55C22 52.4 14.6 46.2 9.6 38.6M31 46C26 43.6 21 38.6 17.4 32.4', null, stroke(K.lo, 1.7, { opacity: 0.55 })),
      ]),
      K.body(S, 3.2),
      P(starD(50, 56, 22.5, 10.3), iris, { stroke: '#FFFFFF', 'stroke-width': 1.6, 'stroke-linejoin': 'round' }),
      P('M41.5 50.5L46 47.2', null, stroke('#FFFFFF', 2.4, { opacity: 0.85 })),
      g({ transform: 'translate(50 15.5) scale(0.74)' }, [
        P('M-17 12L-21-9L-8.5 1L0-14L8.5 1L21-9L17 12Z', K.d.lin(GOLD), stroke(GOLD_INK, 3)),
        P('M-15 6.4H15', null, stroke('#FFF8D6', 2, { opacity: 0.85 })),
        C(0, 3.4, 3.2, '#FF5D73', stroke('#8E0F37', 1.2)), C(-21, -9, 2.7, '#FFF3B0', stroke(GOLD_INK, 1.4)), C(21, -9, 2.7, '#FFF3B0', stroke(GOLD_INK, 1.4)), C(0, -14, 2.9, '#FFF3B0', stroke(GOLD_INK, 1.4)),
      ]),
      glint(86.5, 13.5, 6, '#FFFFFF', twk(K.anim)), glint(12, 76, 4.6, '#FFE66D', twk(K.anim, 'tga-d3')), glint(89, 71, 3.6, '#FFFFFF', twk(K.anim, 'tga-d2')),
    ];
  },
};

/** Motivos de insignia que sabe dibujar (los `emblem` de RANKS), para pruebas y galería. */
export const RANK_EMBLEMS = Object.keys(EMBLEMS);

/** Chapa oscura con el número de nivel, abajo. */
function levelPlate(n, K) {
  const txt = String(n), w = txt.length >= 3 ? 56 : txt.length === 2 ? 43 : 32, h = 29, y = 69.5;
  return [
    R(50 - w / 2, y, w, h, 11, NAVY, stroke(K.I, 5.6)),
    R(50 - w / 2, y, w, h, 11, NAVY, { stroke: tint(K.c, 0.25), 'stroke-width': 2.4 }),
    label(txt, 50, y + h / 2, txt.length >= 3 ? 22 : 23.5),
  ];
}

/**
 * Insignia de rango. Devuelve un <svg> cuadrado, como el resto del arte.
 * @param {number|string} levelOrRankId  nivel (1-100: su rango es rankFor) o id de rango ('piloto')
 * @param {{ size?: number|string|null, level?: boolean|number, animated?: boolean, title?: string|null }} o
 *   size = lado (por defecto 48; null = lo decide el CSS)
 *   level: true → lleva el número del nivel dado (solo si el primer parámetro es un nivel); un número → ese número;
 *          false o sin poner → sin número. Con un `size` en px menor de 28 no se pone: no se leería.
 *   animated: solo se nota en Supernova y Leyenda (destellos)
 *   title: texto accesible; por defecto «Nivel 23 · Piloto» (si se dio un nivel o un número) o «Rango Piloto».
 *          Con '' o null la insignia es decorativa (aria-hidden).
 * Con un nivel no numérico o un id desconocido devuelve null (invitados: sin insignia).
 */
export function rankEl(levelOrRankId, { size = 48, level = false, animated = false, title } = {}) {
  const asLevel = typeof levelOrRankId === 'number' ? levelOrRankId : typeof levelOrRankId === 'string' && /^\d+$/.test(levelOrRankId) ? Number(levelOrRankId) : null;
  const rank = asLevel != null ? rankFor(asLevel) : typeof levelOrRankId === 'string' ? rankById(levelOrRankId) : null;
  if (!rank) return null;
  const known = typeof level === 'number' && Number.isFinite(level) ? Math.floor(level) : asLevel != null ? Math.max(1, Math.min(RANKS[RANKS.length - 1].to, Math.floor(asLevel))) : null;
  const shown = level !== false && level != null && known != null && !(typeof size === 'number' && size < 28) && (level === true ? asLevel != null : true) ? known : null;
  const d = defs();
  const s = root('0 0 100 100', { size, title: title === undefined ? (known != null ? `Nivel ${known} · ${rank.name}` : `Rango ${rank.name}`) : title, cls: `tga-rank tga-rank--${rank.id}` });
  s.appendChild(d.el);
  const K = kit(rank, d, animated);
  const draw = (EMBLEMS[rank.emblem] ?? EMBLEMS.estrella)(K);
  s.appendChild(g(null, shown != null ? [g({ transform: 'translate(6 -1.5) scale(0.88)' }, draw), levelPlate(shown, K)] : draw));
  return s;
}

// ═════════════════════════ Premio de un nivel ═════════════════════════
const MYSTERY = { id: 'misterio', colors: ['#8B5CF6', '#4361EE', '#FFD166'], style: 'gas' };
const coinTier = (n) => (n >= 1000 ? 4 : n >= 400 ? 3 : n >= 250 ? 2 : n >= 150 ? 1 : 0);

/** Muestra de un tema: una pantallita con sus cinco colores (fondo, medio, dos nebulosas y acento). */
function themeNodes(colors, d) {
  const [t0, t1, t2, t3, t4] = colors, x = 8, y = 15, w = 84, h = 70, r = 13;
  return [
    R(x, y + 3.4, w, h, r, '#030519', { opacity: 0.45 }),
    R(x, y, w, h, r, d.lin([[0, t1], [1, t0]])),
    g({ 'clip-path': d.clip(R(x, y, w, h, r)) }, [
      C(90, 88, 50, d.rad([[0, t2, 0.9], [0.62, t2, 0]], 0.5, 0.5, 0.5)),
      C(8, 14, 42, d.rad([[0, t3, 0.85], [0.6, t3, 0]], 0.5, 0.5, 0.5)),
      g({ fill: '#FFFFFF' }, [C(24, 26, 0.9), C(43, 21.5, 0.7), C(58, 46, 0.8), C(86, 56, 0.9), C(64, 23, 0.6), spark(51, 33, 2.4, false)]),
      C(73.5, 35, 11, d.rad([[0, '#FFFFFF'], [0.14, '#FFFFFF'], [0.36, t3], [1, t2]], 0.32, 0.3, 0.85)),
      P('M64.6 41.5A11 11 0 0 0 82 42', null, { stroke: '#030519', 'stroke-width': 2.2, opacity: 0.22, 'stroke-linecap': 'round' }),
      R(15, 28.5, 39, 24, 6.5, '#FFFFFF', { 'fill-opacity': 0.16, stroke: '#FFFFFF', 'stroke-opacity': 0.32, 'stroke-width': 1.3 }),
      R(19.5, 35.6, 27, 3.6, 1.8, '#FFFFFF', { opacity: 0.88 }), R(19.5, 42.8, 17, 3.6, 1.8, '#FFFFFF', { opacity: 0.5 }),
      R(15, 64.6, 70, 14, 7, '#030519', { opacity: 0.42 }),
      R(15, 62, 70, 14, 7, t4), P('M21 65.6H79', null, stroke('#FFFFFF', 1.8, { opacity: 0.5 })),
    ]),
    R(x, y, w, h, r, null, { stroke: '#FFFFFF', 'stroke-width': 2, 'stroke-opacity': 0.34 }),
  ];
}

/** Título: una cinta del color de su rareza con «letras» y la corona de los títulos encima. */
function titleNodes(rarity, d, anim) {
  const c = (RARITIES[rarity] ?? RARITIES.comun).color, I = ink(c, 0.5);
  const band = d.lin([[0, tint(c, 0.45)], [0.5, c], [1, shade(c, 0.18)]]);
  return [
    both(() => P('M18 50L2.5 53.5L9.5 63L3.5 73L25 70.5L26 58Z', shade(c, 0.3), stroke(I, 2.8))),
    both(() => P('M11.4 66.4L25 70.5L24.4 62.6Z', ink(c, 0.62), { opacity: 0.6 })),
    P('M12 42Q50 31 88 42L90 66.5Q50 55.5 10 66.5Z', band, stroke(I, 3)),
    P('M16.5 45.6Q50 35.5 83.5 45.6', null, stroke('#FFFFFF', 1.6, { opacity: 0.6 })),
    P('M25 52.5Q50 46 75 52.5', null, stroke(NAVY, 4.6, { opacity: 0.9 })),
    P('M34 60Q50 56.6 66 60', null, stroke(NAVY, 3, { opacity: 0.55 })),
    nest(icon('corona', { size: null }), 32, 3, 36, 36),
    spark(84, 22, 4.6, '#FFFFFF', { class: twk(anim) }), spark(14, 27, 3.2, '#FFE66D', { class: twk(anim, 'tga-d3') }),
  ];
}

/** Bolsa de monedas: más llena (y con más monedas alrededor) cuanto mayor es la cantidad. */
function coinNodes(amount, d, anim) {
  const t = coinTier(amount), I = '#9A5B00', sack = '#C98A4B', SI = ink('#8A5428', 0.5);
  const rim = d.lin([[0, '#FFF3B0'], [0.45, '#FFD23F'], [1, '#F08A00']], 0.2, 0, 0.8, 1), face = d.rad([[0, '#FFF8C9'], [0.55, '#FFD84A'], [1, '#FFB21A']], 0.36, 0.3, 0.8);
  const gSack = d.rad([[0, tint(sack, 0.4)], [0.5, sack], [1, '#8A5428']], 0.34, 0.26, 0.85);
  const coin = (x, y, r = 9) => [C(x, y + r * 0.2, r, '#C97700', stroke(I, 1.6)), C(x, y, r, rim, stroke(I, 1.6)), C(x, y, r * 0.72, face, { stroke: '#E89A00', 'stroke-width': 1 }), P(starD(x, y + 0.2, r * 0.46, r * 0.22), '#F0A000')];
  const flat = (x, y, w = 11) => [E(x, y + 2.6, w, 4.2, '#C97700', stroke(I, 1.5)), E(x, y, w, 4.2, rim, stroke(I, 1.5)), E(x, y - 0.2, w * 0.66, 2.2, '#FFF3B0', { opacity: 0.7 })];
  const sc = [0.8, 0.86, 0.92, 0.97, 1][t];
  return [
    E(50, 92.5, 34, 4.6, '#030519', { opacity: 0.22 }),
    t >= 2 ? [flat(20, 88), flat(20, 83.4), t >= 3 ? flat(20, 78.8) : null] : null,
    t >= 4 ? [flat(81, 88), flat(81, 83.4), flat(81, 78.8), flat(81, 74.2)] : null,
    g({ transform: `translate(${f(50 * (1 - sc))} ${f(92 * (1 - sc))}) scale(${sc})` }, [
      // monedas que asoman por la boca cuando va muy llena
      t >= 3 ? [coin(40.5, 20, 8.6), coin(59.5, 19.5, 8.6), coin(50, 14.5, 9.4)] : null,
      P('M37.5 31Q32 19.5 40.5 16Q45.5 21.5 50 17Q54.5 21.5 59.5 16Q68 19.5 62.5 31Z', gSack, stroke(SI, 2.6)),
      P('M50 33C68 33 84 52 84 70.5C84 84.5 71 91.5 50 91.5C29 91.5 16 84.5 16 70.5C16 52 32 33 50 33Z', gSack, stroke(SI, 3)),
      P('M27 60C29.5 52 34.5 45.5 40.5 42', null, stroke('#FFFFFF', 3, { opacity: 0.4 })),
      R(37.5, 28.4, 25, 7.2, 3.6, '#E5484D', stroke(ink('#E5484D', 0.55), 2)), C(50, 32, 3.4, '#FFD23F', stroke(I, 1.4)),
      C(50, 65.5, 14, '#8A5428', { opacity: 0.35 }), coin(50, 64.5, 13),
    ]),
    coin(80, 85, 8.6), t >= 1 ? coin(t >= 2 ? 36 : 22, 87.5, 7.6) : null, t >= 3 ? coin(66.5, 89, 6.6) : null,
    t >= 2 ? spark(84, 30, t >= 4 ? 7 : 5, '#FFFFFF', { stroke: '#E0A100', 'stroke-width': 0.8, class: twk(anim) }) : null,
    t >= 4 ? [spark(14, 40, 5.4, '#FFE66D', { stroke: '#E0A100', 'stroke-width': 0.8, class: twk(anim, 'tga-d3') }), spark(73, 12, 4, '#FFFFFF', { class: twk(anim, 'tga-d2') })] : null,
  ];
}

/** Montón de gemas: una por gema hasta diez, apiladas en pirámide. */
function gemNodes(amount, d, anim) {
  const n = Math.max(1, Math.min(10, Math.floor(amount) || 1)), I = '#12589C';
  const sym = d.sym(g(null, [
    P('M27 14H73L94 39L50 92L6 39Z', '#3AA9F5', stroke(I, 5.4)),
    P('M27 14L36 39H6Z', '#8CE4FF'), P('M27 14H50L36 39Z', '#C9F6FF'), P('M50 14L64 39H36Z', '#9BEAFF'), P('M50 14H73L64 39Z', '#63CFFF'), P('M73 14L94 39H64Z', '#3AA9F5'),
    P('M6 39H36L50 92Z', '#4FC3FF'), P('M36 39H64L50 92Z', '#2E9BEF'), P('M64 39H94L50 92Z', '#1F78D6'),
    P('M6 39H94M27 14L36 39L50 14L64 39L73 14M36 39L50 92L64 39', null, { stroke: '#E9FBFF', 'stroke-width': 2, opacity: 0.75, 'stroke-linejoin': 'round' }),
    P('M30 19H46L40 31H22Z', '#FFFFFF', { opacity: 0.75 }),
  ]));
  const base = n <= 1 ? 1 : n <= 3 ? 2 : n <= 6 ? 3 : 4, rows = [];
  for (let left = n, i = 0; left > 0; i++) { const k = Math.min(left, base - i); rows.push(k); left -= k; }
  const s = [0.74, 0.5, 0.335, 0.255][base - 1], w = 100 * s, step = w * 0.94, rise = w * 0.56;
  const total = w * 0.84 + (rows.length - 1) * rise, y0 = 50 + total / 2 - w * 0.92 + 2;
  const out = [E(50, y0 + w * 0.92 + 1, base * step * 0.5 + 4, 4, '#030519', { opacity: 0.22 })];
  rows.forEach((k, i) => { for (let j = 0; j < k; j++) out.push(use(sym, { transform: `translate(${f(50 + (j - (k - 1) / 2) * step - w / 2)} ${f(y0 - i * rise)}) scale(${s})` })); });
  out.push(spark(80, 18, n >= 5 ? 6 : 4.6, '#FFFFFF', { stroke: I, 'stroke-width': 0.8, class: twk(anim) }));
  if (n >= 5) out.push(spark(15, 30, 4, '#FFFFFF', { stroke: I, 'stroke-width': 0.8, class: twk(anim, 'tga-d3') }));
  return out;
}

/** Comodines: una carta con su icono si son de una clase; un abanico de cartas si es un lote. Con «×N» si son varios. */
function powerupNodes(prize, d) {
  const ids = Object.keys(prize.powerups ?? {}).filter((id) => hasIcon(id)).slice(0, 5), n = Math.max(1, ids.length);
  const count = Number.isFinite(prize.count) ? prize.count : ids.reduce((sum, id) => sum + (prize.powerups[id] || 0), 0);
  const paper = d.lin([[0, '#FFFFFF'], [1, '#D9E0FF']]), CI = '#2B2F6B';
  const card = (id) => [
    R(-17, -23, 34, 46, 7.5, '#030519', { opacity: 0.28, transform: 'translate(1.6 2.6)' }),
    R(-17, -23, 34, 46, 7.5, paper, stroke(CI, 2.4)),
    R(-13.6, -19.6, 27.2, 39.2, 5, null, { stroke: '#B9C4EE', 'stroke-width': 1 }),
    nest(icon(id ?? 'regalo', { size: null }), -12.5, -12.5, 25, 25),
  ];
  const spread = [0, 15, 22, 25, 27][n - 1], sc = [1.5, 1.1, 1, 0.9, 0.84][n - 1];
  const cards = n === 1
    ? g({ transform: `translate(50 ${count > 1 ? 46 : 50}) rotate(-6) scale(${sc})` }, card(ids[0]))
    : ids.map((id, i) => g({ transform: `rotate(${f(-spread + (2 * spread * i) / (n - 1))} 50 122) translate(50 ${n <= 3 ? 46 : 44}) scale(${sc})` }, card(id)));
  const chip = count > 1 ? (() => { const txt = `×${count}`, w = txt.length >= 3 ? 40 : 32; return [R(96 - w, 70, w, 25, 12.5, NAVY, stroke('#FFFFFF', 2.2)), label(txt, 96 - w / 2, 82.5, 17.5)]; })() : null;
  return [cards, chip];
}

/**
 * Dibujo del premio principal de un nivel (o de un acompañamiento): recibe un premio de levelPrizes / nextPrize
 * (/shared/levels.js). Siempre devuelve un <svg> cuadrado.
 *   avatar → su avatar · frame → el marco, con una silueta dentro · theme → una pantallita con sus cinco colores ·
 *   title → cinta del color de su rareza con la corona de los títulos · coins → bolsa de monedas (más llena cuanto
 *   mayor `amount`) · gems → montón de gemas (una por gema, hasta diez) · powerups → una carta con su icono (abanico
 *   si es un lote) y «×N» · chest → su cofre · planet → el planeta de `prize.pack`, o uno con interrogación si no lo trae.
 * @param {{ type: string }} prize
 * @param {{ size?: number|string|null, animated?: boolean, title?: string|null }} o
 *   title: texto accesible; por defecto prize.text. Con '' o null el dibujo es decorativo (aria-hidden).
 */
export function prizeEl(prize, { size = 96, animated = false, title } = {}) {
  const type = prize?.type ?? 'regalo';
  const d = defs();
  const s = root('0 0 100 100', { size, title: title === undefined ? prize?.text : title, cls: `tga-prize tga-prize--${type}` });
  s.appendChild(d.el);
  let nodes;
  switch (type) {
    case 'avatar': nodes = nest(avatarEl(prize.id, { size: null, animated }), 0, 0, 100, 100); break;
    case 'frame': nodes = [
      C(50, 50, 35.6, d.rad([[0, '#39407F'], [1, '#161A47']], 0.4, 0.3, 0.85)),
      g({ fill: '#FFFFFF', opacity: 0.2, 'clip-path': d.clip(C(50, 50, 35.6)) }, [C(50, 44, 10.5), P('M27 86C27 68 36 59.5 50 59.5C64 59.5 73 68 73 86Z')]),
      nest(frameEl(prize.id, { size: null, animated }), 0, 0, 100, 100),
    ]; break;
    case 'theme': nodes = themeNodes((findItem('theme', prize.id) ?? THEMES[0]).colors, d); break;
    case 'title': nodes = titleNodes(prize.rarity ?? findItem('title', prize.id)?.rarity, d, animated); break;
    case 'coins': nodes = coinNodes(prize.amount ?? 0, d, animated); break;
    case 'gems': nodes = gemNodes(prize.amount ?? 1, d, animated); break;
    case 'powerups': nodes = powerupNodes(prize, d); break;
    case 'chest': nodes = nest(chestEl(prize.chest, { size: null, animated }), 3, 7.7, 94, 84.6); break;
    case 'planet': nodes = prize.pack
      ? nest(planetEl(prize.pack, { size: null, animated }), 0, 0, 100, 100)
      : [nest(planetEl(MYSTERY, { size: null, animated: false }), 0, 0, 100, 100), g({ transform: 'translate(49.6 52.5) scale(2.5)' }, [
        P('M-5-7Q-5-14 .5-14Q7-14 7-8Q7-3.5 .5-1V2M.5 9V9.5', null, stroke(NAVY, 5.4)), P('M-5-7Q-5-14 .5-14Q7-14 7-8Q7-3.5 .5-1V2M.5 9V9.5', null, stroke('#FFFFFF', 3)),
      ])];
      break;
    default: nodes = nest(icon('regalo', { size: null }), 8, 8, 84, 84);
  }
  s.appendChild(g(null, nodes));
  return s;
}
