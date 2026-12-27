// Clásicos · DIBUJA Y ADIVINA: de la mano a la tinta. Quita el temblor y se queda con los puntos justos, según se va dibujando (docs/DIBUJA.md).
//
// Sin DOM: recibe posiciones en medidas de la lámina (con decimales) y la hora de cada una, y devuelve los puntos que hay que escribir en el registro.
//
//   const pulse = createPulse({ perPixel, mouse })   cuántas medidas de la lámina son un punto de pantalla · si es un ratón, que tiembla más y deja la hoja a la vista
//   pulse.down(x, y, ms)                             apoya
//   pulse.move(x, y, ms) → [[x, y]…]                 los puntos que ya son seguros (muchas veces, ninguno)
//   pulse.now() → [[x, y]…]                          lo que quede por escribir, ya: toca mandar un lote
//   pulse.up() → [[x, y]…]                           lo que quede, hasta donde está el dedo de verdad
//   pulse.tail → [[x, y]…]                           de lo último escrito a donde está el dedo: se pinta por encima, para que la punta no se quede atrás

/** Lo que puede apartarse la mano de la raya que la sustituye, en medidas de la lámina. */
const NEAR = 1.2;
/** Más allá, un punto cuesta cinco letras en vez de dos (tinta.js). */
const FAR = 31;
/** Al mandar un lote, lo que tiene que haber avanzado para que merezca un punto más. Con puntos muy juntos, la curva sale a trompicones. */
const WORTH = 14;
/**
 * El temblor son 8 o 10 sacudidas por segundo; dibujar despacio, una o dos. Se deja pasar lo lento y se aplana lo rápido, pero solo con la mano despacio:
 * deprisa no se nota, y las esquinas se quedarían cortas. STEADY: sacudidas por segundo que pasan con la mano quieta. HASTE: a esa velocidad, en puntos de
 * pantalla por segundo, pasa una más; al doble, cuatro más; al triple, nueve. Con el ratón se va el doble de deprisa sobre una hoja el doble de grande.
 */
const STEADY = 2, HASTE = 110, MOUSE_HASTE = 200;
/**
 * En un panel táctil se dibuja a pasadas, y entre una y otra el dedo se para. Los avisos llegan cada 8 o 16 ms: un hueco de tres (BEAT) es que estaba quieto, y
 * entonces la raya va hasta donde se paró antes de seguir. Sin esto, las esquinas se quedan cortas. SETTLE: lo deprisa que se acerca, en veces por segundo.
 */
const BEAT = 16, SETTLE = 30;

export function createPulse({ perPixel = 1, mouse = false } = {}) {
  const haste = mouse ? MOUSE_HASTE : HASTE;
  let x = 0, y = 0, rawX = 0, rawY = 0, at = 0, speed = 0, anchor = [0, 0], wait = [];

  /** ¿Se puede ir recto de `anchor` a (px, py) sin apartarse de lo que hay en medio? */
  function straight(px, py) {
    const dx = px - anchor[0], dy = py - anchor[1], long = dx * dx + dy * dy;
    if (Math.abs(dx) > FAR || Math.abs(dy) > FAR) return false;
    return wait.every(([qx, qy]) => {
      const t = long ? Math.max(0, Math.min(1, ((qx - anchor[0]) * dx + (qy - anchor[1]) * dy) / long)) : 0, ex = anchor[0] + t * dx - qx, ey = anchor[1] + t * dy - qy;
      return ex * ex + ey * ey <= NEAR * NEAR;
    });
  }
  const keep = (point) => { anchor = point; wait = []; return point; };
  function add(px, py) {
    const out = [];
    if (wait.length && !straight(px, py)) out.push(keep(wait[wait.length - 1]));
    wait.push([px, py]);
    return out;
  }
  return {
    down(px, py, ms) { x = rawX = px; y = rawY = py; at = ms; speed = 0; keep([px, py]); },
    move(px, py, ms) {
      const still = ms - at - BEAT, out = [];
      if (still > BEAT * 2) {
        const near = 1 - 1 / (1 + (SETTLE * still) / 1000);
        x += (rawX - x) * near; y += (rawY - y) * near; speed = 0; at = ms - BEAT;
        out.push(...add(x, y));
      }
      const dt = Math.max(1, Math.min(100, ms - at)) / 1000, gone = Math.sqrt((px - rawX) * (px - rawX) + (py - rawY) * (py - rawY)) / perPixel / dt;
      at = ms; rawX = px; rawY = py;
      speed += (gone - speed) * 0.4;
      const pass = 1 / (1 + 1 / (2 * Math.PI * (STEADY + (speed / haste) * (speed / haste)) * dt));
      x += (px - x) * pass; y += (py - y) * pass;
      out.push(...add(x, y));
      return out;
    },
    now() {
      const last = wait[wait.length - 1];
      return last && Math.abs(last[0] - anchor[0]) + Math.abs(last[1] - anchor[1]) >= WORTH ? [keep(last)] : [];
    },
    up() {
      const out = rawX === anchor[0] && rawY === anchor[1] ? [] : add(rawX, rawY), last = wait[wait.length - 1];
      return last ? [...out, keep(last)] : out;
    },
    get tail() { return [...wait, [rawX, rawY]]; },
  };
}
