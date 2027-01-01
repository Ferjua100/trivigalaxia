// Las capas del planeta, de atrás adelante. Cada zona tiene dos lienzos suyos (el suelo y lo de encima): girar es solo moverlos con transform, sin repintar.
//   espacio y aire (quietos) · fondo (nubes, luna) · suelos · roca del centro · luz del suelo al decorar · cosas · lo elegido y lo que se lleva · planeta entero y su volumen · sombra y brillo de abajo · frente (bichos, copos, corazón) · botones · mandos
import { volumen } from './cielo.js';
export const crea = (t, c, a = {}) => {
  const e = document.createElement(t); if (c) e.className = c; for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); return e;
};
/** Escribe un estilo solo si cambia. */
export const pon = (e, k, v) => { const g = (e._e ??= {}); if (g[k] !== v) { g[k] = v; e.style[k] = v; } };

export function crearCapas(caja) {
  const capa = (c, t = 'canvas') => { const e = crea(t, 'pl-capa ' + c, { 'aria-hidden': 'true' }); caja.append(e); return e; };
  const C = {
    espacio: capa('pl-espacio'), aire: capa('pl-aire'), fondo: capa('pl-fondo'), suelos: capa('pl-suelos', 'div'), roca: capa('pl-roca'), encima: capa('pl-luces', 'div'),
    cosas: capa('pl-cosas', 'div'), enMano: capa('pl-en-mano', 'div'), mundo: capa('pl-mundo', 'div'), planeta: crea('canvas', 'pl-lamina'), volumen: crea('canvas', 'pl-volumen')
  };
  { const v = volumen(); C.volumen.width = v.width; C.volumen.height = v.height; C.volumen.getContext('2d').drawImage(v, 0, 0); }
  C.luces = crea('canvas', 'pl-lamina'); C.sombraMano = crea('i', 'pl-sombra-mano'); C.encima.append(C.luces, C.sombraMano); C.oro = crea('canvas', 'pl-suelta-cosa pl-oro'); C.hilo = crea('i', 'pl-hilo'); C.mano = crea('canvas', 'pl-suelta-cosa pl-mano'); C.tapa = crea('canvas', 'pl-suelta-cosa pl-tapa'); C.enMano.append(C.oro, C.mano, C.tapa, C.hilo);
  for (const e of [C.luces, C.sombraMano, C.oro, C.hilo, C.mano, C.tapa]) pon(e, 'visibility', 'hidden');
  C.mundo.append(C.planeta, C.volumen); C.sombra = capa('pl-sombra', 'div'); C.brillo = capa('pl-brillo', 'div'); C.frente = capa('pl-frente');
  C.botones = crea('div', 'pl-botones'); C.mandos = crea('div', 'pl-mandos'); C.voz = crea('p', 'pl-voz', { 'aria-live': 'polite' });
  caja.append(C.botones, C.mandos, C.voz);

  // ───────── las láminas de cada zona. Se reutilizan: nunca hay más de las que caben en pantalla y un par
  const huecos = new Map(), libres = [];
  const lamina = (dentro) => { const c = crea('canvas', 'pl-lamina'); pon(c, 'visibility', 'hidden'); dentro.append(c); return c; };   // no se ve hasta que se coloca
  function hueco(i) {
    let h = huecos.get(i);
    if (!h) {
      h = libres.pop() ?? { suelo: lamina(C.suelos), cosas: lamina(C.cosas) }; h.claveSuelo = h.claveCosas = h.base = h.medio = '';
      h.pintada = performance.now(); h.nueva = true; h.vivo = null; huecos.set(i, h);
    }
    return h;
  }
  /** Coloca un lienzo cuyo punto (ox, oy) es el centro del planeta. De frente (a = 0) cae en píxeles enteros, para que se vea nítido. `b`: cuánto respira, desde el suelo (a R del centro). */
  function coloca(c, cx, cy, a, orden = 0, b = 0, R = 0) {
    if (!c._p) return; const { ox, oy, fino: f } = c._p; let X = cx, Y = cy;
    if (Math.abs(a) < 1e-4) { X = Math.round((cx - ox) * f) / f + ox; Y = Math.round((cy - oy) * f) / f + oy; a = 0; }
    pon(c, 'transform', `translate(${X.toFixed(2)}px,${Y.toFixed(2)}px) rotate(${a.toFixed(5)}rad) ` + (b ? `translate(0,${-R.toFixed(1)}px) scale(${(1 - b).toFixed(4)},${(1 + b).toFixed(4)}) translate(${-ox}px,${(R - oy).toFixed(1)}px)` : `translate(${-ox}px,${-oy}px)`));
    pon(c, 'zIndex', String(orden)); pon(c, 'visibility', 'visible');
  }
  /** Lo recién pintado aparece poco a poco. */
  const aparece = (e) => { e.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: 300, easing: 'ease-out' }); };
  /** Prepara un lienzo de w × h px de pantalla, con el centro del planeta en (ox, oy). */
  function prepara(c, w, h, ox, oy, D) {
    const a = Math.max(1, Math.round(w * D)), b = Math.max(1, Math.round(h * D)); if (c.width !== a) c.width = a; if (c.height !== b) c.height = b;
    c._p = { ox, oy, fino: devicePixelRatio || 1 }; pon(c, 'width', a / D + 'px'); pon(c, 'height', b / D + 'px'); return c.getContext('2d');
  }
  /** Quita de la vista las zonas que no están en `vivos` y suelta las que quedan lejos, para que sus lienzos sirvan a las que van a asomar. */
  function recoge(vivos, lejos) {
    for (const [i, h] of huecos) {
      if (vivos.has(i)) continue; pon(h.suelo, 'visibility', 'hidden'); pon(h.cosas, 'visibility', 'hidden');
      if (lejos(i)) { huecos.delete(i); libres.push(h); }
    }
    while (libres.length > 2) { const h = libres.pop(); h.suelo.remove(); h.cosas.remove(); h.suelo.width = h.cosas.width = 0; }
  }
  /** `que`: 'cerca' (láminas de zonas), 'entero' (lámina del planeta) o 'todo' (un solo lienzo: el fondo). */
  let puesta = '';
  function muestra(que) {
    if (que === puesta) return; puesta = que; const v = (si) => (si ? 'visible' : 'hidden'); pon(C.suelos, 'display', que === 'cerca' ? 'block' : 'none');
    for (const e of [C.cosas, C.encima, C.enMano]) pon(e, 'display', que === 'cerca' ? 'block' : 'none'); for (const e of [C.sombra, C.brillo, C.roca]) pon(e, 'visibility', v(que === 'cerca'));
    pon(C.mundo, 'display', que === 'entero' ? 'block' : 'none'); pon(C.frente, 'visibility', v(que !== 'todo'));
  }
  const olvida = () => {
    for (const h of [...huecos.values(), ...libres]) { h.suelo.remove(); h.cosas.remove(); h.suelo.width = h.cosas.width = 0; } huecos.clear();
    libres.length = 0;
  };
  const pesa = () => { let s = 0, n = 0; for (const c of caja.querySelectorAll('canvas')) { s += c.width * c.height * 4; n++; } return { lienzos: n, bytes: s }; };
  return { ...C, hueco, huecos, coloca, aparece, prepara, recoge, muestra, olvida, pesa };
}
