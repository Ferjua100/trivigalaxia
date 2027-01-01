// Lo que se queda del juego de origen: las 30 cartas de sus tres primeros campos, lo que sale de ellas y nada más.
export const CAMPOS = ['reino_aprendices', 'bosque_encantado', 'volcan_dragones'];
/** Criaturas que salen de otra carta: el Roble, la cría de dragón, el Bellotín y el erizo. */
export const CRIATURAS = ['roble_ancestral', 'dragoncito_cria', 'bellotin_lanzador', 'erizo_pinchito'];
export const TROPA_DE_TORRE = 'arquera_vigia';
/** Lo que da acertar, y el ÚNICO sitio donde está (viaja en reglas.json, `rules.mathBonus`): vida y daño de la carta por `statMult` (el motor no deja pasar de 1,5),
 *  y `elixir` de energía de regalo cada `every` aciertos. Fallar no quita nada: la carta sale como es. */
export const ACERTAR = { statMult: 1.5, elixir: 2, every: 3 };

/** Dónde se ve cada dibujo desde el navegador. Si cambia uno, cambia la carpeta (docs/TORRES.md §6). */
export const DIBUJOS = '/torres/dibujos/v1/';
export const cartel = (id) => `${DIBUJOS}cartas/${id}.webp`;
export const tropa = (id, atras = false) => `${DIBUJOS}tropas/${id}${atras ? '_atras' : ''}.webp`;
export const torre = (id, central) => `${DIBUJOS}torres/${id}_${central ? 'central' : 'lateral'}.webp`;
export const campo = (id) => `${DIBUJOS}campos/${id}.webp`;
