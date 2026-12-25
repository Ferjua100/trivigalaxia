// TriviGalaxia · «El Gran Viaje» · EL RITMO: si el aparato va lento de forma sostenida, se paran solos los adornos del mapa.
//   Rhythm({ resting, onSlow }) → { stop() }     resting(): ahora no se mide (pregunta encima, pestaña escondida…)
//
// Mira un segundo de cada cinco. Con tres miradas lentas SEGUIDAS avisa, una sola vez: un tirón suelto no cuenta.
// Lo que se para lo decide el CSS (.is-tranquilo, en viaje-tallas.css): solo adornos. Sigue moviéndose todo lo que dice algo: a quién
// le toca, el dado, los números que hacen falta, la puerta abierta y las sorpresas. Se recuerda para la revancha, hasta cerrar la página.

const LOOK = 1000, EVERY = 5000, TIMES = 3;
let slowHere = false;

/** ¿Va lento un tramo? gaps: los ms entre un fotograma y el siguiente. A 30 por segundo justos (ahorro de batería) no es ir lento. */
export function isSlow(gaps) {
  const sum = gaps.reduce((a, b) => a + b, 0);
  if (sum < LOOK * 0.8) return false;
  return gaps.length / sum * 1000 < 27 || gaps.filter((g) => g > 50).length / gaps.length > 1 / 6;
}

export function Rhythm({ resting = () => false, onSlow }) {
  let timer = 0, raf = 0, run = 0, dead = false;
  if (slowHere) { onSlow(); return { stop() {} }; }
  const later = () => { if (!dead) timer = setTimeout(look, EVERY - LOOK); };
  function look() {
    if (resting()) { later(); return; }
    const gaps = []; let last = 0, first = 0;
    const tick = (now) => {
      if (dead) return;
      if (resting()) { later(); return; } // a medias no vale: ni suma ni resta
      if (last) gaps.push(now - last); else first = now;
      last = now;
      if (now - first < LOOK) { raf = requestAnimationFrame(tick); return; }
      run = isSlow(gaps) ? run + 1 : 0;
      if (run >= TIMES) { slowHere = true; onSlow(); } else later();
    };
    raf = requestAnimationFrame(tick);
  }
  later();
  return { stop() { dead = true; clearTimeout(timer); cancelAnimationFrame(raf); } };
}
