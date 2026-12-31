// Torres · elegir una carta y colocarla: con dos clics cortos, arrastrando o solo con el teclado.
//
// Pensado para un panel táctil, donde un clic mueve el dedo: pulsar una carta la elige SIEMPRE, y soltarla fuera del campo no la suelta. Se coloca al
// levantar el dedo en el campo, donde se ve la silueta. Un punto malo por poco (el borde de una torre) se corrige solo.
// Teclas: 1 a 4, carta · flechas, mover el sitio · Intro o espacio, colocar · Escape, soltar la carta.

const LARGO = 48;            // px que hay que mover una carta para que soltarla en el campo la coloque: un clic con temblor no llega
const CASA = { x: 14.5, y: 21.5 };      // junto al puente de la derecha: donde empieza el teclado
const ANCHO = 18, ALTO = 32, r2 = (n) => Math.round(n * 100) / 100, entre = (n, a, b) => Math.min(b, Math.max(a, n));

/** `mano()`: las 4 defs · `libre()`: ¿se puede tocar? · `echar(hueco, x, y)` · `decir(clave)`: lo que hay que avisar · `cambio(hueco)` */
export function crearColocar({ canvas, cartas, dibujo, mano, libre, echar, decir, cambio }) {
  const quita = new AbortController(), oye = (el, tipo, fn) => el.addEventListener(tipo, fn, { signal: quita.signal });
  let elegida = null, sitio = CASA, llevando = null, apuntando = null;
  const def = () => (elegida == null ? null : mano()[elegida]);

  /** El punto donde de verdad caería, o null. */
  function legal(d, x, y) {
    x = entre(x, 0.6, ANCHO - 0.6); y = entre(y, 0.6, ALTO - 0.6);
    const vale = (px, py) => { px = r2(px); py = r2(py); return dibujo().isValidDrop(d, px, py) ? { x: px, y: py } : null; };
    const ya = vale(x, y); if (ya) return ya;
    const atras = dibujo().snapDrop(d, x, y); if (atras) return vale(atras.x, atras.y) ?? atras;
    for (const r of [0.4, 0.8, 1.2, 1.6]) for (let i = 0; i < 12; i++) { const p = vale(x + r * Math.sin(i * Math.PI / 6), y + r * Math.cos(i * Math.PI / 6)); if (p) return p; }
    return null;
  }
  function silueta(x = null, y = null) {
    const d = def(); if (!d) return dibujo().setPreview(null);
    const p = x == null ? null : legal(d, x, y);
    dibujo().setPreview({ def: d, x: p?.x ?? x, y: p?.y ?? y, valid: !!p });
  }
  function elegir(i, { teclado = false } = {}) {
    elegida = i; cambio(i);
    if (i == null) return dibujo().setPreview(null);
    if (teclado) { sitio = legal(def(), sitio.x, sitio.y) ?? legal(def(), CASA.x, CASA.y) ?? CASA; silueta(sitio.x, sitio.y); } else silueta();
  }
  function colocar(x, y) {
    const d = def(); if (!d) return;
    const p = legal(d, x, y);
    if (!p) { decir('fuera'); return silueta(); }
    sitio = p; echar(elegida, p.x, p.y);
  }
  const punto = (e) => { const p = dibujo().screenToField(e.clientX, e.clientY); return { ...p, dentro: p.x > -0.5 && p.x < ANCHO + 0.5 && p.y > -0.5 && p.y < ALTO + 0.5 }; };

  cartas.forEach((boton, i) => {
    oye(boton, 'pointerdown', (e) => {
      if (e.button || !libre() || !mano()[i]) return;
      elegir(i); llevando = { id: e.pointerId, x: e.clientX, y: e.clientY, lejos: false };
      try { boton.setPointerCapture(e.pointerId); } catch { /* ya se ha soltado */ }
    });
    oye(boton, 'pointermove', (e) => {
      if (llevando?.id !== e.pointerId) return;
      llevando.lejos ||= Math.hypot(e.clientX - llevando.x, e.clientY - llevando.y) > LARGO;
      const p = punto(e); if (llevando.lejos && p.dentro) silueta(p.x, p.y); else silueta();
    });
    oye(boton, 'pointerup', (e) => {
      if (llevando?.id !== e.pointerId) return;
      const { lejos } = llevando, p = punto(e); llevando = null;
      if (lejos && p.dentro && libre()) colocar(p.x, p.y); else silueta();
    });
    oye(boton, 'pointercancel', () => { llevando = null; silueta(); });
    // con el teclado o un lector de pantalla no hay puntero
    oye(boton, 'click', (e) => { if (e.detail === 0 && libre() && mano()[i]) elegir(i, { teclado: true }); });
  });
  oye(canvas, 'pointerdown', (e) => {
    if (e.button || !libre()) return;
    if (elegida == null) return decir('elige');
    e.preventDefault(); apuntando = e.pointerId; try { canvas.setPointerCapture(e.pointerId); } catch { /* nada */ }
    const p = punto(e); silueta(p.x, p.y);
  });
  oye(canvas, 'pointermove', (e) => { if (elegida == null || !libre() || (apuntando == null && e.pointerType === 'touch')) return; const p = punto(e); if (p.dentro) silueta(p.x, p.y); else silueta(); });
  oye(canvas, 'pointerup', (e) => { if (apuntando !== e.pointerId) return; apuntando = null; const p = punto(e); if (libre() && p.dentro) colocar(p.x, p.y); else silueta(); });
  oye(canvas, 'pointercancel', () => { apuntando = null; silueta(); });
  oye(canvas, 'pointerleave', () => { if (apuntando == null) silueta(); });

  const FLECHAS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  return {
    elegir, get elegida() { return elegida; },
    /** @returns {boolean} si la tecla era suya */
    tecla(e) {
      if (/^[1-4]$/.test(e.key)) { if (!e.repeat && libre() && mano()[e.key - 1]) { elegir(e.key - 1, { teclado: true }); canvas.focus({ preventScroll: true }); } return true; }      // el foco, al campo: si no, Intro sería del último botón pulsado
      if (e.key === 'Escape') { if (elegida == null) return false; elegir(null); return true; }
      const f = FLECHAS[e.key];
      if (f) {
        if (!libre()) return true;
        if (elegida == null) { decir('elige'); return true; }
        // se salta lo que está prohibido por medio (una torre, el río); si no hay más allá, se queda
        for (let n = 1; n <= 6; n++) {
          const x = sitio.x + f[0] * n, y = sitio.y + f[1] * n; if (x < 0.5 || x > ANCHO - 0.5 || y < 0.5 || y > ALTO - 0.5) break;
          if (dibujo().isValidDrop(def(), x, y)) { sitio = { x, y }; break; }
        }
        silueta(sitio.x, sitio.y); return true;
      }
      if (e.key !== 'Enter' && e.key !== ' ') return false;
      const boton = document.activeElement?.closest?.('button');
      if (boton && boton !== cartas[elegida]) return false;      // Intro sobre otro botón es de ese botón
      if (!e.repeat && libre()) { if (elegida == null) decir('elige'); else colocar(sitio.x, sitio.y); }
      return true;
    },
    soltar() { quita.abort(); },
  };
}
