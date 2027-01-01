// Multiplica Birds en la web · LAS FORMAS REDONDAS, CON LOS PUNTOS JUSTOS (docs/BIRDS.md §5). Los paneles y botones del juego se dibujan con arcos, y Phaser
// parte cada arco en 101 trozos y vuelve a trocear la figura en triángulos en CADA fotograma: en el mapa de mundos era casi todo el trabajo del procesador.
// Aquí cada arco se cambia una vez por las rectas que hacen falta para que no se note (menos de 1/25 de punto de diferencia) y se guarda mientras no cambie.
const ARCO = 0, RECTA = 4;
/** Cuántos números lleva cada orden de Phaser.GameObjects.Graphics (gameobjects/graphics/Commands.js). Si aparece otra, la figura se queda como está. */
const LARGO = { 0: 7, 1: 0, 2: 0, 3: 4, 4: 2, 5: 2, 6: 3, 7: 2, 8: 0, 9: 0, 10: 6, 11: 6, 14: 0, 15: 0, 16: 2, 17: 2, 18: 1, 21: 8, 22: 6 };
const VUELTA = 2 * Math.PI, ERROR = 0.04;

export function aligera(ordenes) {
  const nueva = [];
  for (let i = 0; i < ordenes.length;) {
    const orden = ordenes[i], largo = LARGO[orden];
    if (largo === undefined) return ordenes;
    if (orden !== ARCO) { for (let j = 0; j <= largo; j++) nueva.push(ordenes[i + j]); i += largo + 1; continue; }
    const [x, y, radio, desde, hasta, alReves, pasado] = ordenes.slice(i + 1, i + 8);
    let giro = hasta - desde;      // las mismas cuentas que GraphicsWebGLRenderer
    if (alReves) giro = giro < -VUELTA ? -VUELTA : giro > 0 ? giro % VUELTA - VUELTA : giro;
    else giro = giro > VUELTA ? VUELTA : giro < 0 ? VUELTA + giro % VUELTA : giro;
    const paso = 2 * Math.acos(1 - Math.min(1, ERROR / Math.max(ERROR, Math.abs(radio)))), total = giro * (1 + (pasado || 0));
    const n = Math.max(1, Math.min(100, Math.ceil(Math.abs(total) / paso)));
    for (let k = 0; k <= n; k++) { const a = desde + total * k / n; nueva.push(RECTA, x + Math.cos(a) * radio, y + Math.sin(a) * radio); }
    if (pasado) nueva.push(RECTA, x + Math.cos(desde + giro) * radio, y + Math.sin(desde + giro) * radio);
    i += 8;
  }
  return nueva;
}

const iguales = (a, b) => { if (a.length !== b.length) return false; for (let i = a.length - 1; i >= 0; i--) if (a[i] !== b[i]) return false; return true; };

export function trazos() {
  const G = Phaser.GameObjects.Graphics.prototype, { renderWebGL } = G, hechas = new WeakMap();
  G.renderWebGL = function (renderer, src, ...mas) {
    const suyas = src.commandBuffer;
    if (!suyas.length) return;
    let h = hechas.get(src);
    if (!h || !iguales(h.de, suyas)) hechas.set(src, h = { de: suyas.slice(), son: aligera(suyas) });
    src.commandBuffer = h.son;
    try { renderWebGL.call(this, renderer, src, ...mas); } finally { src.commandBuffer = suyas; }
  };
}
