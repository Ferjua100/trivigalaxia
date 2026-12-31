// TriviGalaxia · Arte — los mundos del mapa de juegos (docs/MAPA-JUEGOS.md §6): el color y la frase de cada juego. El dibujo es un archivo aparte,
// /img/mapa/<id>.svg (260 × 240, con el juego centrado y el suelo hacia el 90 % del alto), y se baja cuando ya se ve la pantalla.
//
// PARA AÑADIR UN JUEGO: su dibujo en /img/mapa/<id>.svg y una línea aquí. El sitio en el mapa sale solo (views/juegos/sitios.js).
//
//   worldOf('trivia')            { line, edge, fill, lip }: frase corta, borde del rótulo, su fondo (con letra blanca encima) y su canto
//   await drawing('trivia')      una copia nueva del dibujo, lista para poner. Falla si no hay red: quien lo pide deja el hueco
//
// Dentro de un dibujo, lo que lleve la clase `mj-late`, `mj-mece` o `mj-flota` se mueve cuando se mira ese mundo (css/views/juegos.css).
const WORLDS = {
  trivia: { line: 'Preguntas de todo y planetas', edge: '#B79BFF', fill: '#3B2A96', lip: '#1F1460' },
  crosswords: { line: 'Palabras escondidas en mapas', edge: '#FFC25C', fill: '#17606A', lip: '#0A343B' },
  classics: { line: 'Dibujo, cartas y ajedrez', edge: '#FFAA98', fill: '#8A2148', lip: '#4A0C26' },
  torres: { line: 'Cartas, torres y cálculo', edge: '#7FE3D0', fill: '#14528A', lip: '#0A2F54' },
  birds: { line: 'Tablas a golpe de tirachinas', edge: '#A9E86A', fill: '#7A3312', lip: '#421803' },
  /* más mundos */
};
export const worldOf = (id) => WORLDS[id] ?? { line: '', edge: '#C3C9F5', fill: '#2B2F8C', lip: '#15174E' };

const files = new Map();
function read(name) {
  if (!files.has(name)) {
    files.set(name, fetch(`/img/mapa/${name}.svg`).then((res) => { if (!res.ok) throw new Error(`${name}.svg: ${res.status}`); return res.text(); })
      .catch((e) => { files.delete(name); throw e; }));      // un corte: la próxima vez se vuelve a pedir
  }
  return files.get(name);
}
/** Lo va bajando, sin ponerlo en ninguna parte. */
export const warm = (name) => read(name);
let copies = 0;
/** Cada copia lleva sus propios degradados: con los de otra, al ocultarse esa se quedaría sin color. */
export async function drawing(name) {
  const text = await read(name), n = ++copies;
  const svg = new DOMParser().parseFromString(text.replace(/(\bid="|url\(#|href="#)(\w+)/g, `$1$2-${n}`), 'image/svg+xml').documentElement;
  svg.setAttribute('aria-hidden', 'true');
  return document.importNode(svg, true);
}
/** Pone el dibujo en `host` cuando llegue. Sin red se queda el hueco: el rótulo y el clic valen igual. */
export const draw = (host, name) => drawing(name).then((svg) => { host.replaceChildren(svg); return true; }, () => false);
