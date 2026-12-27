// Monumentos puestos uno al lado del otro con sus alturas a escala, para leer y pensar: «¿cuántas A hacen falta para llegar a la B?». Letras A-D debajo y metros a la izquierda.
import { C, P, circ, linea, n, pinta, serie } from './_piedra.mjs';
import { fallo, lista, svg } from './_trazo.mjs';

/** Trazado en metros (x desde el centro, y hacia arriba) pasado a su sitio. Solo M, L, Q y Z, con parejas de números. */
const lleva = (d, x, y, k) => d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, a, b) => `${n(x + a * k)} ${n(y - b * k)}`);
// Nombre, metros de alto (los de hoy), metros de ancho, piezas [trazado, color] y rayas de dentro. Las torres muy finas van algo más anchas, para que se vean.
const TORRES = {
  'torre-eiffel': ['la torre Eiffel', 330, 125, [['M-62 0L-34 57L-19 115Q-8 190 -6 276L-5 300L0 330L5 300L6 276Q8 190 19 115L34 57L62 0L40 0Q0 72 -40 0Z', '#B98A5E']], 'M-36 60L36 60M-20 118L20 118M-8 278L8 278'],
  'sagrada-familia': ['la Sagrada Familia', 172.5, 100, [['M-48 0L-48 42L-41 48L-35 106L-29 52L-25 56L-19 135L-13 66L-8 150L0 172.5L8 150L13 66L19 135L25 56L29 52L35 106L41 48L48 42L48 0Z', '#D9B47A'], ['M-10 0L-10 24Q0 44 10 24L10 0Z', '#5B4636']], 'M-35 60L-35 80M35 60L35 80M-19 72L-19 100M19 72L19 100M0 84L0 120'],
  piramide: ['la Gran Pirámide', 139, 230, [['M-115 0L0 139L115 0Z', '#F0D08E'], ['M0 139L44 0L115 0Z', '#D9B06A']], ''],
  giralda: ['la Giralda', 104, 26, [['M-10 0L-10 68L-12 68L-12 72L-8 72L-8 86L-5 86L-5 94L0 104L5 94L5 86L8 86L8 72L12 72L12 68L10 68L10 0Z', '#DD9468']], 'M0 14L0 24M0 38L0 48M-3 76L-3 81M3 76L3 81'],
  'big-ben': ['la torre del Big Ben', 96, 26, [['M-9 0L-9 54L-12 54L-12 74L12 74L12 54L9 54L9 0Z', '#E9C780'], ['M-11 74L0 96L11 74Z', '#5B7FA6'], ['M0 71Q7 71 7 64Q7 57 0 57Q-7 57 -7 64Q-7 71 0 71Z', '#fff']], 'M-3 8L-3 46M3 8L3 46M0 68L0 64L3 64'],
  'estatua-de-la-libertad': ['la Estatua de la Libertad, con su pedestal', 93, 44, [['M-20 0L-15 12L15 12L20 0Z', '#AEB3C8'], ['M-12 12L-9 47L9 47L12 12Z', '#E3D6BA'], ['M-3 70L-7 66L-10 84L-6 84L-3 74Z', '#7FCBB0'], ['M-7 47L-7 66Q-7 71 -3 72L3 72Q8 71 7 64L8 47Z', '#7FCBB0'], ['M-3 72L-3 78L-8 83L-3 82L0 88L3 82L8 83L3 78L3 72Z', '#7FCBB0'], ['M-10.500 84Q-10 89 -8 93Q-6 89 -5.500 84Z', '#FFD03A']], ''],
  'taj-mahal': ['el Taj Mahal', 73, 104, [['M-49 6L-49 42L-45 42L-45 6ZM49 6L49 42L45 42L45 6Z', '#fff'], ['M-13 32L-14 44Q-16 58 0 73Q16 58 14 44L13 32Z', '#E9EDF7'], ['M-52 0L-52 7L-30 7L-30 33L30 33L30 7L52 7L52 0Z', '#fff'], ['M-8 7L-8 20Q0 32 8 20L8 7Z', '#B7C6EA']], 'M-22 14L-22 24M22 14L22 24'],
  'torre-de-pisa': ['la torre de Pisa', 56, 28, [['M-8 0L-3 49L0 49L1 56L10 55L9.500 48L12.500 47L8 0Z', '#F7F1E3']], 'M-7 8L9 7.500M-6 16L9.500 15.500M-5 24L10.500 23.500M-4.500 32L11 31.500M-4 40L12 39.500'],
  coliseo: ['el Coliseo', 48, 189, [['M-94 0L-94 48L-20 48L-6 32L94 32L94 0Z', '#EBCB90']], 'M-94 16L94 16M-94 32L-6 32M-78 0L-78 8M-58 0L-58 8M-38 0L-38 8M-18 0L-18 8M2 0L2 8M22 0L22 8M42 0L42 8M62 0L62 8M80 0L80 8M-78 21L-78 27M-58 21L-58 27M-38 21L-38 27M-18 21L-18 27M2 21L2 27M22 21L22 27M42 21L42 27M62 21L62 27M80 21L80 27'],
  'cristo-redentor': ['el Cristo Redentor, con su pedestal', 38, 30, [['M-5 0L-4 8L4 8L5 0Z', '#AEB3C8'], ['M-2 33L-2 36Q0 40 2 36L2 33Z', '#F1EFE8'], ['M-3.500 8L-3 27L-14 30L-14 32.500L-2.500 34L2.500 34L14 32.500L14 30L3 27L3.500 8Z', '#F1EFE8']], 'M-1 10L-1 24M1 10L1 24'],
  casa: ['una casa de tres pisos', 11, 13, [['M-5 0L-5 8L5 8L5 0Z', '#FFE3B0'], ['M-6 8L-4 11L4 11L6 8Z', '#D9713F'], ['M-1 0L-1 2.200L1 2.200L1 0Z', '#A3683C']], 'M-3 5L-3 6.500M0 5L0 6.500M3 5L3 6.500M-3 2L-3 3.500M3 2L3 3.500'],
};
const SUGERIDAS = ['giralda+torre-eiffel', 'torre-eiffel+sagrada-familia+giralda', 'piramide+torre-eiffel', 'big-ben+estatua-de-la-libertad+torre-de-pisa', 'cristo-redentor+casa', 'taj-mahal+giralda+torre-de-pisa', 'sagrada-familia+piramide+big-ben', 'coliseo+torre-de-pisa', 'casa+torre-de-pisa+giralda', 'sagrada-familia+estatua-de-la-libertad+cristo-redentor'];

// Cifras y letras a trazo (caja de 10 × 20): las del resto del catálogo, en contornos, pesan más que el dibujo.
const LETRA = {
  0: 'M5-20Q10-20 10-10T5 0T0-10T5-20Z', 1: 'M1-16L6-20V0', 2: 'M0-15Q0-20 5-20T10-15Q10-10 0 0H10', 3: 'M0-18Q2-20 5-20Q10-20 10-15.500T4-11Q11-11 11-5.500T5 0Q1 0-.5-2.500', 4: 'M7 0V-20L0-7H10',
  5: 'M9-20H1.500L1-12Q3-13 5-13Q10.500-13 10.500-6.500T5 0Q1 0-.5-2.500', 6: 'M9-19Q0-18 0-7Q0 0 5 0T10-6T5-12T0-6', 8: 'M5-11Q0-11 0-5.500T5 0T10-5.500T5-11Q1-11 1-15.500T5-20T9-15.500T5-11Z',
  m: 'M0 0V-12M0-8Q2-12.500 5-12.500T8.500-8V0M8.500-8Q10.500-12.500 13.500-12.500T17-8V0', A: 'M0 0L6-20 12 0M2.500-7H9.500', B: 'M0 0V-20H5Q10-20 10-15.500T5-11H0M5-11Q11-11 11-5.500T5 0H0', C: 'M11-16Q9-20 6-20Q0-20 0-10T6 0Q9 0 11-4', D: 'M0 0V-20H4Q11-20 11-10T4 0Z',
};
const pon = (t, x, y, color, ancho) => `<g transform="translate(${n(x)} ${n(y)})" fill="none" stroke="${color}" stroke-width="${ancho}" stroke-linecap="round" stroke-linejoin="round">${[...t].map((c, i) => `<path d="${LETRA[c]}"${i ? ` transform="translate(${i * 15.5} 0)"` : ''}/>`).join('')}</g>`;

const W = 640; const IZ = 96; const TECHO = 330;
export const familias = [{
  id: 'alturas',
  help: `\`alturas:<uno>+<otro>…\` (de 1 a 4): cada uno con su altura a escala, los metros a la izquierda y una letra debajo (A, B, C, D, en ese orden). Hay: ${Object.entries(TORRES).map(([k, [, alto]]) => `${k} (${n(alto)} m)`).join(', ')}. Los anchos no van a escala: no preguntes por ellos.\n\nPreguntar leyendo la escala: «¿Cuál mide unos 100 metros?», «¿Cuántas torres como la A, una encima de otra, hacen falta para llegar a lo alto de la B?», «¿Cuál mide más o menos la mitad que la C?». Ojo: ya se pregunta cuál es la más alta (records-2-121, records-3-046, historia-2-125) y se ordenan por altura (records-2-209, records-4-216). La Giralda va con su veleta; la Estatua de la Libertad y el Cristo, con su pedestal.`,
  list: () => SUGERIDAS,
  names: (p) => p.split('+').map((k, i, l) => `${l.length > 1 ? `${'ABCD'[i]}, ` : ''}${TORRES[k]?.[0]}`).join('; '),
  render(p) {
    const ks = String(p).split('+');
    for (const k of ks) if (!Object.hasOwn(TORRES, k)) fallo('alturas', p, `no hay «${k}». Hay: ${lista(TORRES)}`);
    if (ks.length > 4 || new Set(ks).size !== ks.length) fallo('alturas', p, 'de 1 a 4, sin repetir');
    const alto = Math.max(...ks.map((k) => TORRES[k][1])); const ancho = ks.reduce((s, k) => s + TORRES[k][2], 0);
    const k = Math.min(TECHO / alto, (W - IZ - 30 * ks.length) / ancho);
    const paso = [2, 5, 10, 20, 50, 100].find((m) => m * k >= 58) ?? 100;   // las rayas, separadas para que se lean los números
    const rayas = Math.max(1, Math.floor(alto / paso) + (alto % paso > paso * 0.6 ? 1 : 0)); const pie = Math.max(alto, rayas * paso) * k + 24;
    const sobra = (W - IZ - 16 - ancho * k) / ks.length; let x = IZ;
    const sitios = ks.map((t) => { const w = TORRES[t][2] * k; const c = x + sobra / 2 + w / 2; x += w + sobra; return [t, c]; });
    return svg(W, pie + 74, [
      P(serie(rayas, (i) => `M${IZ - 4} ${n(pie - (i + 1) * paso * k)}H${W - 10}`).join(''), { ...pinta('none', 4, '#B9C2E4'), strokeDasharray: '4 12' }),
      serie(rayas, (i) => { const t = String((i + 1) * paso); return [pon(t, 56 - t.length * 15.5, pie - (i + 1) * paso * k + 10, C.tinta, 5), pon('m', 64, pie - (i + 1) * paso * k + 10, C.tinta, 4.5)]; }),
      sitios.map(([t, c]) => { const [, , , piezas, fino] = TORRES[t]; return [piezas.map(([d, col]) => P(lleva(d, c, pie, k), pinta(col, 5))), fino && P(lleva(fino, c, pie, k), pinta('none', 4))]; }),
      linea(IZ - 6, pie, W - 8, pie, 9, '#7DBE5F'), ks.length > 1 ? sitios.map(([, c], i) => [circ(c, pie + 42, 24, { fill: C.senal }), pon('ABCD'[i], c - 5.5, pie + 52, '#fff', 5.5)]) : '',
    ]);
  },
}];
