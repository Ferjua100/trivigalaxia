// Torneo de ajedrez · MUESTRA: la clase, las rondas y las partidas. Nombres inventados.
// Las 19 personas, los emparejamientos y los puntos son de un torneo de mentira con las reglas del encargo: tres rondas, cada cual con quien va parecido y sin
// repetir pareja; luego las semifinales (1.ª con 4.ª y 2.ª con 3.ª) y la Gran Final. El resto juega a la vez, y descansa a suertes quien no haya descansado. Las partidas son legales de la primera jugada a la última:
// las comprueba el motor del juego (shared/clasicos/ajedrez) al abrir la página. La de la final es una muy famosa: París, 1858.
import { movesOf, replay } from '/shared/clasicos/ajedrez/partida.js';
import { inCheck } from '/shared/clasicos/ajedrez/reglas.js';

const GENTE = [['Brisa', 'nube', 'cielo', 'cadete', 'lumi'], ['Lirio', 'unicornio', 'arcoiris', 'saltalunas', 'suspiro'], ['Copito', 'pingu', 'fugaz', 'curioso', 'lumi'], ['Rulo', 'pompa', 'bosque', 'cadete', 'olmo'],
  ['Marea', 'gota', 'hielo', 'trotaplanetas', 'tinta'], ['Zumbo', 'tuerca', 'engranajes', 'capitan', 'tuerca'], ['Canela', 'capi', 'huellas', 'cadete', 'lumi'], ['Saeta', 'rayo', 'fuego', 'piloto', 'brasa'],
  ['Tornillo', 'bolt', 'pixel', 'comandante', 'tuerca'], ['Fósil', 'dino', 'basico', 'cadete', 'olmo'], ['Trébol', 'lolo', 'esmeralda', 'trotaplanetas', 'olmo'], ['Yuca', 'michi', 'primavera', 'cadete', 'suspiro'],
  ['Truco', 'mago', 'vialactea', 'estrellafugaz', 'tinta'], ['Mochuelo', 'buho', 'cielo', 'curioso', 'lumi'], ['Chispi', 'chispa', 'racha', 'saltalunas', 'brasa'], ['Tango', 'panda', 'bosque', 'piloto', 'brasa'],
  ['Koala_Veloz', 'koko', 'planetario', 'cadete', 'tuerca'], ['Nebu', 'zip', 'estrellas', 'trotaplanetas', 'suspiro'], ['Quasar', 'astro', 'cosmico', 'capitan', 'cometa']];
export const gente = GENTE.map(([name, avatar, frame, title, guide], i) => ({ id: `p${i}`, i, name, equipped: { avatar, frame, title, guide } }));
export const quien = (i) => gente[i];

/** Cada ronda: quién descansa y las mesas [blancas, negras, puntos de las blancas]. El número de mesa es a suertes: no dice quién va mejor. */
export const RONDAS = [
  { descansa: 8, mesas: [[12, 15, 1], [17, 4, 0], [13, 0, 0], [18, 16, 0.5], [2, 3, 1], [5, 9, 0.5], [10, 1, 1], [7, 11, 1], [6, 14, 1]] },
  { descansa: 11, mesas: [[0, 2, 1], [10, 7, 1], [4, 6, 1], [15, 8, 0], [18, 5, 1], [9, 16, 1], [17, 12, 1], [14, 3, 1], [1, 13, 0]] },
  { descansa: 1, mesas: [[11, 14, 1], [8, 4, 0.5], [5, 13, 1], [0, 10, 0.5], [16, 2, 1], [6, 17, 1], [3, 12, 0], [9, 18, 0], [15, 7, 0]] },
  // con las semifinales: los tableros 2 y 5
  { descansa: 3, mesas: [[2, 14, 1], [4, 0, 1], [17, 15, 0.5], [7, 6, 0], [18, 10, 1], [8, 1, 1], [11, 9, 1], [16, 5, 0], [12, 13, 1]] },
];
/** Lo normal en una clase: tras la ronda 3 hay empate por entrar. Marea, Trébol, Brisa, Quasar y Tornillo tienen 2½. Los rivales de Brisa suman 4½ puntos y los de Tornillo, 4: Tornillo se queda fuera.
 * Está comprobado con las reglas: pruebas/cuadro-reglas.mjs. */
export const FUERA = quien(8);
export const SEMIS = [[quien(4), quien(0)], [quien(18), quien(10)]], TABLEROS = [2, 5];
export const FINALISTAS = [quien(4), quien(18)];
export function puntos(i, rondas = 4) {
  let n = 0;
  for (const { descansa, mesas } of RONDAS.slice(0, rondas)) { if (descansa === i) n += 1; for (const [w, b, r] of mesas) { if (w === i) n += r; if (b === i) n += 1 - r; } }
  return n;
}
/** Cuántas ha ganado jugando. Desde que hay cuadro, en pantalla se dice esto y no los puntos: ya no deciden nada. */
export const ganadas = (i, rondas = 4) => camino(i, rondas).filter((x) => !x.descansa && x.saca === 1).length;
/** Lo de una persona, ronda a ronda: con quién, con qué color y qué se llevó. */
export const camino = (i, rondas = 4) => RONDAS.slice(0, rondas).map(({ descansa, mesas }, r) => { if (descansa === i) return { ronda: r + 1, descansa: true, saca: 1 }; const [w, b, x] = mesas.find((m) => m[0] === i || m[1] === i); return { ronda: r + 1, rival: quien(w === i ? b : w), color: w === i ? 'w' : 'b', saca: w === i ? x : 1 - x }; });

const JUEGOS = {
  23: 'g1f3b8c6b1c3g8f6d2d3e7e6c1f4f8e7e2e3e8g8f1e2a7a6e1g1e7b4c3a4d8e8a1c1e8e7f4c7e7e8g1h1c6a7b2b3a7c6a4b6a8a7c1a1b4d6c7d6a6a5d6f8g8f8h2h3h7h6c2c4c6b4b6c8e8c8f3d4b7b6h1g1e6e5d4f5c8b7a2a3b4c6d1d2a7a8f1b1b6b5c4b5b7b5f2f4a8b8f4e5c6e5f5d4b5d5d4f5d7d6d2c1d5a8f5d6f6d5g2g3f7f6g1h1d5e3e2f3a8f3h1h2f3g2',
  31: 'g1f3g8h6b1c3h6g4f3d4a7a6a2a4d7d6f2f3g4h6d2d3h6g8c1f4b8d7h1g1a8a7c3e4c7c5d4f5d8a5b2b4a5b4e4c3b4c3e1f2b7b5a1b1b5a4h2h3a7c7e2e4g7g5f4g5a4a3g5h4c5c4d3c4c3a5f5d4f7f5e4f5e8d8d4e6d8e8e6c7a5c7f1d3c7c5f2f1c5d4g1h1d4h4b1c1g8f6g2g4h7h5g4h5f6h5c1b1d7e5d3e2h5g3f1f2g3h1f2g1h4h3d1e1e8d7c4c5d6c5f3f4h8g8e2g4e5f3',
  26: 'g2g3b8c6a2a3g8f6f1h3f6d5h3g4g7g6d2d3f8g7b1d2e8g8e2e3b7b5a1a2g6g5d1e2g7f6g4f3d5e3f2e3d7d5f3h5c8e6a2a1a7a5c2c3f6e5d2f1f7f6e1d1a8a7e3e4d5e4e2e1d8d3c1d2e6b3d1c1d3c2',
  47: 'g1f3c7c6h1g1d8b6b1c3f7f6c3e4d7d5e4c3c8e6g2g4b6a6b2b4c6c5b4c5b8c6c1a3a6a3g1g2a8d8c3d5d8d5c2c3d5c5a1b1b7b6e2e3a7a5b1b6c5d5b6c6e6f7e3e4d5d7f1e2a3a2c6c8d7d8e2b5',
  34: 'c2c3g8f6a2a4b8c6g1h3f6d5c3c4d5b4b1c3a7a5h3f4b7b6g2g4c8b7c3b5e7e5f4h3f8c5f1g2d7d5e1g1g7g5c4d5c6e7h3g5e8g8g1h1b7a6b5a3c5d4f1g1a8c8g2e4d8d6e4h7g8g7h7e4c8d8e4g2c7c5d5c6f7f6g5e4d6c6g2h3c6e4h3g2e4g4a1b1d4f2g2c6f2g1d1b3b4c6h2h4a6e2d2d4g1d4c1d2g4h4h1g2h4g4g2h2g4h5h2g2h5g4g2h1f8h8d2h6h8h6b3h3g4h3',
  33: 'b1c3g7g6g1f3f8g7c3e4c7c6c2c4a7a5d2d3a8a6h2h3e7e6e4d6e8e7d6c8d8c8c1g5e7e8g5f4f7f6d1a4d7d6f4d6a6a8e1d1b8d7f3d4a8a6d4e6g7h6e2e4b7b6f1e2a6a8d6g3g6g5g3d6g5g4h3g4h6c1d1c1c8a6h1h2a8a7e6g7e8d8g7e6d8c8a4c6a7c7c6c7',
  27: 'b1c3g7g5g1f3c7c6f3g5g8h6e2e4e7e5g5f3a7a6f3e5f7f5d1h5e8e7h5h4e7e8h4h5e8e7h5g5e7d6g5d8d6e5d8c8f5e4c8b7f8a3b7a8e5f5b2a3e4e3d2e3h8g8f1d3f5g5f2f4g5f6c3e4f6f5c2c4g8g2a8b8h6f7e4d6f5g4d6f7h7h5f7e5g4h3d3f5g2g4f5g4h5g4e1g1d7d5b8h8',
  32: 'd2d4g8f6c1f4b8c6e2e4f6e4d4d5c6b4b1a3f7f5f1c4g7g6a3b5f8g7h2h3g7b2a1b1b4c2d1c2e4f2c2f2b2f6f4g3e8g8b1b4c7c6d5c6e7e6e1e2b7c6b5a3d8a5c4e6d7e6b4b3c8a6e2d1a5d5d1c1f6g5c1c2d5e4c2d1e4d5d1c2d5e4c2d1e4d5d1e1d5a5e1d1a5d5',
  42: 'g1h3b8c6b1c3g7g5f2f3g8f6h3g5h7h6g5f7e8f7d2d3h6h5c1f4f8g7f4e3a7a5b2b3e7e5c3a4f7e7e3g5c6d4d1b1d4f3e2f3e7d6g5h4c7c5h4f2d6e7f2c5e7e8g2g3f6d5f1h3d8g5h1f1h5h4c5g1h4g3h3g2g3h2g1h2h8h2a2a3h2g2b1d1d5f4a4b2g5f5a3a4d7d5a1c1a8a6c1b1c8e6d3d4e5d4f1h1f5e5e1f1b7b6b1c1g7f6c1a1e5f5b3b4a5b4d1c1a6a5f1e1f5e5c1e3e5e3e1f1e3e2',
  10: 'd2d4b8c6e2e4g8f6c2c3f6e4b1a3d7d5d1f3e4d6c3c4c6d4f3d5c8d7d5d4d6c4f1c4e7e5d4e5f8e7c1e3e8g8a3c2e7h4e5c5f8e8c5b4a8b8c4f7g8f7b4b3f7f8b3b4c7c5b4c5f8f7c5d5f7g6d5d3g6h5d3h7h5g4h2h3',
  43: 'h2h4e7e5h4h5b8c6b1c3g8f6g1f3g7g6h5g6f8c5g6f7e8f7f3g5f7g8f2f3a7a6d2d3c6b8c1d2b7b5b2b3c8b7a1c1c5e7f3f4g8f8f4e5f6e8g5h3h7h6h1h2f8f7g2g3e8g7h2f2f7g6h3f4g6f5d3d4h8e8f4d5f5g6d5e7d8e7d2f4b8c6d1d3g6h5f2h2h5g4f1h3g4h5h3d7e7h4h2h4',
  15: 'g1f3g8f6b1c3h8g8d2d3b8c6c1e3a7a5d1c1d7d6a1b1c8f5c1d2c6b8e1d1d8d7d1c1b7b6h2h4e7e6d3d4g8h8b1a1e8d8d4d5d7e8d5e6f7e6e3d4f6d7f3g5b8c6d4e3e8h5g5e6f5e6c3e4d7b8c1d1b8d7f2f4a8a6e4g3h5f7c2c4f7g8d2c1e6g4h1h2g4e6g3e4e6f7c1b1f7e6b2b4h7h5b4a5e6c4a5b6g8d5d1c1d5f5b6c7d8c7e3d2d6d5d2e1d5e4e1c3f5f4e2e3f4f1c3e1f1e1c1c2e1e3b1b2f8e7b2g7c4d3c2c3e7b4c3b3a6a3b3b2e3d2',
};
export const FINAL = 'e2e4e7e5g1f3d7d6d2d4c8g4d4e5g4f3d1f3d6e5f1c4g8f6f3b3d8e7b1c3c7c6c1g5b7b5c3b5c6b5c4b5b8d7e1c1a8d8d1d7d8d7h1d1e7e6b5d7f6d7b3b8d7b8d1d8';
export function posicion(moves, plies = Infinity) { const g = replay(moves, { plies }); return { pos: g.pos, last: movesOf(g.moves).at(-1) ?? null, end: g.end, jaque: inCheck(g.pos), jugadas: Math.ceil(movesOf(g.moves).length / 2) }; }

/** La ronda 3, a los ocho minutos, con siete por persona. En el mismo orden que RONDAS[2].mesas: la partida, por dónde va y lo que le queda a cada reloj (segundos). */
const VIVO = [[47, 39, 262, 301], [23, 48, 190, 150], [32, 31, 234, 106], [31, 45, 147, 193], [27, 38, 130, 210], [33, 34, 171, 169], [42, 52, 84, 256], [26, 40, 160, 180], [34, 49, 302, 38]];
/** Y las semifinales con las demás partidas, a los nueve minutos. */
const VIVO_SEMIS = [[47, 25, 201, 233], [43, 36, 152, 118], [32, 40, 176, 95], [31, 56, 122, 164], [33, 36, 141, 97], [15, 49, 240, 171], [27, 55, 130, 210], [42, 33, 188, 143], [10, 28, 214, 160]];
export const mesas = (r = 2) => RONDAS[r].mesas.map(([w, b, res], k) => {
  const [juego, plies, sw, sb] = (r === 3 ? VIVO_SEMIS : VIVO)[k % VIVO.length], p = posicion(JUEGOS[juego], plies);
  return { mesa: k + 1, blancas: quien(w), negras: quien(b), res, reloj: { w: sw * 1000, b: sb * 1000 }, ...p, gana: p.end?.winner === 'w' ? quien(w) : p.end?.winner === 'b' ? quien(b) : null };
});
/** Partidas enteras, para lo que ha hecho cada persona en las rondas que ya no se ven. */
export const partida = (n) => JUEGOS[n];
export const VIVAS = VIVO.map(([n]) => n);
/** Los días de clase del torneo «Por jornadas»: martes y jueves. */
export const DIAS = [{ que: 'Rondas 1 y 2', dia: 'jueves', n: 14 }, { que: 'Ronda 3 y semifinales', dia: 'martes', n: 19, semis: true }, { que: 'Gran Final', dia: 'jueves', n: 21, final: true }].map((d) => ({ ...d, mes: 'enero', texto: `${d.dia} ${d.n}` }));
