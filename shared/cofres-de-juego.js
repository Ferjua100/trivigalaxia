// COFRES DE JUEGO: lo que comparten los cofres que se ganan jugando (docs/COFRES-DE-JUEGO.md). Los usan Torres (cartas) y Birds (adornos).
// Tres candados por cofre, uno de cada tres es un Gran cofre y lo nuevo nunca sale repetido. Aquí NO se sabe qué hay dentro: cada juego
// pone su tabla de premios, sus trozos y sus palabras. No son los cofres de la web (madera, plata y oro), que van por otro camino.
//
// Funciones puras, sin imports, para el servidor y el navegador. No cambian lo que reciben: devuelven un estado nuevo que sobrevive a JSON.
// El azar entra siempre como `rnd()`, de 0 a 1 sin llegar a 1: con el mismo azar sale lo mismo.
//
// Estado de una persona en UN juego: { candados: 0-2, calculo: 0-2, cuenta: cofres ganados con candados }. Los de dos juegos no se suman.

export const COFRES = Object.freeze({ candados: 3, operaciones: 3, granCada: 3, sueltoCada: 10 });
export const NORMAL = 'normal', GRAN = 'gran';
/** En el orden en que se dibujan. */
export const CANDADOS = Object.freeze(['acabar', 'ganar', 'calcular']);
export const SIN_COFRES = Object.freeze({ candados: 0, calculo: 0, cuenta: 0 });

const entero = (n) => Math.max(0, Math.floor(Number(n) || 0));

/**
 * Apunta una partida. `acabar` y `ganar` los decide cada juego; `bien` son las operaciones acertadas en ella.
 * `sigueContando`: las que falten para el candado de calcular valen en la partida siguiente (Birds sí, Torres no).
 * @returns {{ estado, abiertos: string[], cofre: null | 'normal' | 'gran' }} como mucho un cofre; los candados que sobran se quedan en `estado`
 */
export function apuntarPartida(estado, { acabar = false, ganar = false, bien = 0 }, { sigueContando = false } = {}) {
  const antes = { ...SIN_COFRES, ...estado }, llevo = (sigueContando ? antes.calculo : 0) + entero(bien), calcular = llevo >= COFRES.operaciones;
  const abiertos = CANDADOS.filter((c) => ({ acabar, ganar, calcular })[c] === true);
  let candados = antes.candados + abiertos.length, cuenta = antes.cuenta, cofre = null;
  if (candados >= COFRES.candados) { candados -= COFRES.candados; cuenta++; cofre = cuenta % COFRES.granCada === 0 ? GRAN : NORMAL; }
  return { estado: { candados, calculo: sigueContando && !calcular ? llevo : 0, cuenta }, abiertos, cofre };
}

/** Dentro de cuántos cofres toca el Gran cofre: 1 es el próximo. Los que se dan por otra cosa (bienvenida, un mundo…) no pasan por aquí y no lo mueven. */
export const faltanParaGran = (estado) => COFRES.granCada - (entero(estado?.cuenta) % COFRES.granCada);

/**
 * Qué cosa nueva puede salir y con qué probabilidad. La usan el sorteo y el «¿Qué puede salir?»: por eso no pueden decir cosas distintas.
 * `faltan`: lo que aún no tiene y ya puede salir · `antes`: si de esto queda algo, sale de aquí · `seguro`: si aún no lo tiene, es este.
 * @returns {{ probabilidad: number, entre: string[] }} todas las de `entre`, igual de probables
 */
export function queNuevo(clase, { faltan = [], antes = [], seguro = null }) {
  const quedan = [...new Set(faltan)], primero = quedan.filter((id) => antes.includes(id));
  const entre = clase === GRAN && quedan.includes(seguro) ? [seguro] : clase === GRAN && primero.length ? primero : quedan;
  return { probabilidad: !entre.length ? 0 : clase === GRAN ? 1 : 1 / COFRES.sueltoCada, entre };
}

/** Uno cualquiera de la lista, todos con la misma probabilidad; null si está vacía. */
export const unoDe = (lista, rnd) => (lista.length ? lista[Math.min(lista.length - 1, Math.floor(rnd() * lista.length))] : null);

/** Lo nuevo que trae el cofre, o null. Se llama al ABRIRLO, con lo que falta en ese momento: así dos cofres guardados no dan lo mismo. */
export function sortearNuevo(clase, opciones, rnd) {
  const { probabilidad, entre } = queNuevo(clase, opciones);
  return probabilidad === 1 || (probabilidad > 0 && rnd() < probabilidad) ? unoDe(entre, rnd) : null;
}
