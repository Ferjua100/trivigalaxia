// El escenario: el planeta y la luna de las casitas (el mismo motor, dos veces) y, encima, los letreros de la página que siguen a cada cosa: nombres, la burbuja de una pieza, la mano que señala.
//   escena.donde(i, que) dónde está en la página una cosa por su número, el 'buzon', la 'casa' o la 'mascota' · escena.marca(mundo, i, elemento, { sitio: n | 'buzon' }) un letrero que la sigue
//   escena.acerca(si) más cerca, para decorar (la tierra o la casita) · escena.oye(f) avisa cada vez que se cambia de tierra o de vista: f({ vista, zona }, mundo). Devuelve cómo dejar de oír
//   escena.laMia(i, { cara, texto: '¡La tuya!', alPulsar }) el globo con la cara encima de la tierra propia. Desde el espacio flota sobre el rayo; de cerca, una flecha en el borde dice por dónde cae. Devuelve cómo quitarlo.
//     El rayo lo pinta el motor con escena.P.permisos(fn): los dos van juntos. Mejor escena.permisos(fn), que lo recuerda al salir de decorar.
import { crearPlaneta } from '../planeta/motor.js';
import { FONDO_EDIFICIO, TAU, alturaDeFondo, angulo, entre, medida, medidas, mod } from '../planeta/geometria.js';
import { mide, pendientes, faltaAlgo } from '../planeta/arte.js';
import { claveEdificio } from '../planeta/pincel.js';
import { NOMBRES } from '../planeta/nombres.js';
import { h, cara, trazo, dedo } from './dibujos.js';

export const espera = (ms) => new Promise((f) => setTimeout(f, ms));
const pon = (e, k, v) => { const g = (e._e ??= {}); if (g[k] !== v) { g[k] = v; e.style[k] = v; } };
export const nombre = (p) => NOMBRES[p.replace(/:.*/, '')] ?? p;

export function crearEscena(raiz, { estado, alTocar, alCambiar, alVolver, op = {} }) {
  const ancho = matchMedia('(min-width: 900px), (min-width: 600px) and (max-height: 560px)'), cajas = {}, motores = {}; let cual = 'planeta';
  const encima = h('div', 'lu-encima'), lejos = h('button', 'lu-lejos', { type: 'button', 'aria-label': 'Volver al planeta', hidden: true, onclick: () => alVolver() });
  for (const n of ['planeta', 'luna']) raiz.append(cajas[n] = h('div', 'lu-mundo', { id: n, tabindex: '0', role: 'group', 'aria-label': n === 'planeta' ? 'El planeta de la clase' : 'La luna de las casas', hidden: n === 'luna' }));
  raiz.append(encima); encima.append(lejos);
  // En el ordenador caben tres casas; al decorar la propia, se acerca. En el móvil, siempre una y lo que asoma de las de al lado.
  // En un monitor o un panel grande crece todo a la vez: las casas con el alto y los letreros con la letra.
  const grande = () => (ancho.matches ? entre(raiz.clientHeight / 768, 1, 1.4) : 1), letra = () => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
  const deCerca = { planeta: false, luna: false }, zoom = (n) => (n === 'luna' ? (!ancho.matches ? (deCerca.luna ? 1.12 : .94) : (deCerca.luna ? 1.2 : .56) * grande()) : (deCerca.planeta ? (ancho.matches ? 1.24 : 1.17) : 1) * grande());
  const margen = (n) => ({ arr: 0, techo: n === 'luna' ? (ancho.matches ? 46 * letra() : Math.max(66, entre(raiz.clientHeight - 22 - raiz.clientWidth, 0, 66))) : ancho.matches || raiz.closest('.es-pizarra') ? 0 : entre(raiz.clientHeight - 22 - raiz.clientWidth, 28, 44), izq: 0, pie: 0, ...(raiz.closest('.con-bandeja') ? { aba: 250 * letra(), der: 0 } : raiz.closest('.es-pizarra') ? { aba: ancho.matches ? 86 * letra() : 132, der: 0 } : ancho.matches ? { aba: 0, der: 22 } : { aba: 22, der: 0 }), zoom: zoom(n), llano: deCerca[n], bajo: deCerca[n] ? (ancho.matches ? 104 : 96) * letra() : null, curva: n === 'luna' || deCerca[n] ? TAU / (ancho.matches ? 12 : deCerca[n] ? 11 : 10) : undefined });
  const oyen = new Set(), crea = (n, e, vista, zona) => {
    const m = motores[n] = crearPlaneta(cajas[n], {
      estado: e, vista, zona, margen: margen(n), nombrePieza: nombre, alTocar: (q) => cual === n && alTocar(q, n), alCambiar: (c) => { if (cual !== n) return; for (const f of oyen) f(c, n); alCambiar(c, n); }, alPintar: (S, vis) => cual === n && letreros(S, vis, n), ...op,
      ...n === 'luna' && { huecos: e.huecos, nombreZona: (i) => (i < 0 ? 'La luna de las casas, entera.' : !gente[i] ? 'Un trozo de luna sin casas.' : gente[i].yo && !raiz.closest('[data-modo=profe]') ? 'Tu casa.' : `La casa de ${gente[i].apodo}.`), textos: { atras: 'Ir a la casa de la izquierda', alante: 'Ir a la casa de la derecha', entero: 'Ver toda la luna', cerca: 'Acercarse a una casita' } }
    }); if (new URLSearchParams(location.search).has('t')) m.prueba.reloj(1000 * new URLSearchParams(location.search).get('t')); return m;
  };
  crea('planeta', estado.planeta, estado.vista ?? 'entero', estado.zona ?? 0); ancho.addEventListener('change', () => { for (const n in motores) motores[n].margen(margen(n)); });

  // ───────── letreros que siguen a las cosas
  const rotulos = new Map(), marcas = new Set(); let gente = [];
  /** El letrero de una casa: la cara y el apodo. El de la propia, dorado y con una flecha. */
  const rotulo = (i) => {
    let r = rotulos.get(i); const g = gente[i]; if (r || !g) return r; r = h('span', 'lu-rotulo' + (g.yo && !raiz.closest('[data-modo=profe]') ? ' es-mia' : '') + (g.guia ? ' es-guia' : ''), { 'aria-hidden': 'true' }, cara(g.cara), h('b', '', {}, g.yo && !raiz.closest('[data-modo=profe]') ? 'Tu casa' : g.apodo));
    rotulos.set(i, r); encima.append(r); return r;
  };
  function letreros(S, vis, n) {
    const m = S.m, dy = cajas[n].offsetTop, der = S.W - 6 - (ancho.matches ? 22 : 0); if (n === 'luna') {
      const o = entre(S.v * 4 - 3, 0, 1); pon(lejos, 'opacity', o.toFixed(2)); pon(lejos, 'visibility', o ? 'visible' : 'hidden');
      const usados = new Set(), cerca = S.v > .92 && !raiz.classList.contains('sin-letreros');
      for (const q of vis) {
        const g = gente[q.s.i]; if (!g || (!cerca && !(g.yo && S.v < .08))) continue; const r = rotulo(q.s.i), alto = alturaDeFondo(FONDO_EDIFICIO) * m.s + mide(claveEdificio(q.s))[1] * m.b * 1.02 + (cerca ? 6 : 2) * m.k, R = m.R + alto, x = m.cx + Math.sin(q.a) * R, y = m.cy - Math.cos(q.a) * R;
        if (x < -90 || x > S.W + 90) continue; usados.add(q.s.i); const e = cerca ? entre(1.06 - Math.abs(q.a) / m.alfa * .2, .8, 1) : ancho.matches ? .92 : .82, w = (r.offsetWidth / 2) * e, cabe = x > -w * .4 && x < der + w * .4;
        pon(r, 'transform', `translate(${Math.round((cabe ? entre(x, w + 6, der - w) : x) * 2) / 2}px,${Math.round((y + dy) * 2) / 2}px) translate(-50%,-100%) scale(${e.toFixed(3)})`); pon(r, 'visibility', 'visible'); pon(r, 'zIndex', String(20 - Math.round(Math.abs(q.a) * 10)));
      }
      for (const [i, r] of rotulos) if (!usados.has(i)) pon(r, 'visibility', 'hidden');
    } else for (const r of rotulos.values()) pon(r, 'visibility', 'hidden');
    ponMia(S, n); if (mia && n === 'planeta') mia.e.querySelector('.trazo').style.transform = mia.e.classList.contains('es-derecha') ? 'scaleX(-1)' : '';
    for (const x of marcas) {
      if (x.n !== n || S.v < (x.lejos ? -1 : .97)) { pon(x.e, 'visibility', 'hidden'); continue; }
      const l = x.sitio === undefined ? alEdificio(S, x.zona) : alSitio(S, x.zona, x.sitio, x.encima); if (!l) { pon(x.e, 'visibility', 'hidden'); continue; }
      const w = x.e.offsetWidth / 2 + 6, X = x.sujeta ? entre(l.x, w, S.W - w - (ancho.matches && !raiz.closest('.es-pizarra') ? 22 : 0)) : l.x, Y = x.sujeta ? Math.max(l.y, x.e.offsetHeight + 58) : l.y;
      pon(x.e, 'visibility', Math.abs(l.a) > S.m.alfa * .75 && S.v > .5 ? 'hidden' : 'visible'); pon(x.e, 'transform', `translate(${X.toFixed(1)}px,${(Y + dy).toFixed(1)}px) translate(-50%,${x.debajo ? '0' : '-100%'})`); if (x.sujeta) x.e.style.setProperty('--pico', (l.x - X).toFixed(1) + 'px');
    }
  }
  const giroDe = (S, i) => { const s = S.secs[i]; return S.m.alfa * (s.pos + S.M * Math.round((S.giro - s.pos) / S.M) - S.giro); };
  const alEdificio = (S, i) => { const s = S.secs[i], m = S.m; if (!s) return null; const R = m.R + alturaDeFondo(FONDO_EDIFICIO) * m.s + mide(claveEdificio(s))[1] * m.b + 8 * Math.max(.5, m.k * S.v), a = giroDe(S, i); return { x: m.cx + Math.sin(a) * R, y: m.cy - Math.cos(a) * R, a }; };
  /** Encima de una cosa (o a su pie). j: su número, o 'buzon'. */
  function alSitio(S, i, j, encimaDe = true) {
    const m = S.m, s = S.secs[i]; if (!s) return null; let x = 62, f = 44, alto = 38; if (j !== 'buzon') { const c = s.cosas.find((p) => p.n === j); if (!c) return null; ({ x, f } = c); alto = medida(c).h; }
    const a = giroDe(S, i) + angulo(m, x), R = m.R + alturaDeFondo(f) * m.s + (encimaDe ? alto + 5 : 4) * m.d; return { x: m.cx + Math.sin(a) * R, y: m.cy - Math.cos(a) * R, a };
  }
  /** «La tuya»: el globo con la cara. */
  let siempre = null, mia = null; function ponMia(S, n) {
    if (!mia) return; const { e, zona } = mia, s = n === 'planeta' && S.secs[zona]; if (!s?.abierta || S.fiesta || S.crece) { pon(e, 'visibility', 'hidden'); return; } const m = S.m, a = giroDe(S, zona), cerca = S.v > .97, der = S.W - (ancho.matches ? 22 : 0), dy = cajas.planeta.offsetTop;
    if (S.v > .3 && !cerca || cerca && Math.abs(a) < m.alfa * .6 || cerca && raiz.closest('.es-pizarra, [data-modo=profe]')) { pon(e, 'visibility', 'hidden'); return; } e.classList.toggle('es-lado', cerca); e.classList.toggle('es-derecha', cerca && a > 0);
    const w = e.offsetWidth, h2 = e.offsetHeight; let x, y; if (cerca) { x = a > 0 ? der - w - 10 : 10; y = S.H * .36; } else { const R = m.R + 620 * m.b + 46 * m.q; x = m.cx + Math.sin(a) * R - w / 2; y = m.cy - Math.cos(a) * R - h2 * .62; x = entre(x, 6, der - w - 6); y = entre(y, raiz.closest('.es-pizarra') ? 6 : 64, S.H - h2 - 26); }      // por debajo de los botones de arriba
    pon(e, 'visibility', 'visible'); pon(e, 'transform', `translate(${x.toFixed(1)}px,${(y + dy).toFixed(1)}px)`);
  }
  function laMia(zona, { cara: c, texto = '¡La tuya!', alPulsar = () => {} }) {
    mia?.e.remove(); const e = h('button', 'de-mia', { type: 'button', 'aria-label': texto + ' Ir a tu tierra', onclick: alPulsar }, trazo('atras'), h('span', 'de-mia-cara', {}, cara(c)), h('b', '', {}, texto)); pon(e, 'visibility', 'hidden'); encima.append(e); mia = { e, zona }; motores.planeta.prueba.escena.sucio = true;
    const esta = mia; return () => { esta.e.remove(); if (mia === esta) mia = null; };
  }
  /** Un letrero suelto que sigue a un edificio (sin `sitio`) o a un sitio. Devuelve cómo quitarlo. */
  function marca(n, zona, e, mas = {}) {
    e.classList.add('lu-marca'); pon(e, 'visibility', 'hidden'); encima.append(e); const x = { n, zona, e, ...mas }; marcas.add(x); motores[n].prueba.escena.sucio = true;
    return () => { marcas.delete(x); e.remove(); };
  }

  // ───────── ir de un mundo a otro
  function muestra(n) { cual = n; for (const k in cajas) { cajas[k].hidden = k !== n; if (motores[k]) motores[k][k === n ? 'sigue' : 'pausa'](); } raiz.dataset.mundo = n; lejos.hidden = n !== 'luna'; for (const x of marcas) if (x.n !== n) pon(x.e, 'visibility', 'hidden'); if (n !== 'luna') for (const r of rotulos.values()) pon(r, 'visibility', 'hidden'); }
  /** El planeta de la clase, visto desde la luna: una foto del de verdad. */
  let retrato = 0; function fotografia(vez = 0) {
    const c = motores.planeta.foto(ancho.matches ? 304 : 132); c.className = 'lu-foto'; lejos.replaceChildren(c); clearTimeout(retrato);
    if ((faltaAlgo() || pendientes()) && vez < 24) retrato = setTimeout(() => cual === 'luna' && fotografia(vez + 1), 350);      // con dibujos por llegar, se repite cuando estén
  }
  const mueve = (e, de, a, ms = 430) => (motores.planeta.prueba.escena.quieto || !e.animate ? Promise.resolve() : e.animate([de, a], { duration: ms, easing: 'cubic-bezier(.4,.1,.3,1)', fill: 'both' }).finished.catch(() => {}));
  /** A la luna: el planeta se acerca a la luna pequeña que hay en su cielo, y al otro lado está la de verdad. */
  async function aLaLuna(e, personas, zona = 0, deGolpe = false) {
    gente = personas; for (const r of rotulos.values()) r.remove(); rotulos.clear(); const P = motores.planeta;
    if (!deGolpe && P.esCerca) await P.vista('entero'); const l = P.dondeLuna(), o = l ? `${l.x}px ${l.y}px` : '80% 20%', c = cajas.planeta;
    if (!deGolpe) { c.style.transformOrigin = o; await mueve(c, { transform: 'none', opacity: 1 }, { transform: 'scale(4.5)', opacity: 0 }); } fotografia();
    muestra('luna'); if (motores.luna) { motores.luna.ponEstado(e); motores.luna.prueba.vista(deGolpe ? 1 : 0, zona); } else crea('luna', e, deGolpe ? 'cerca' : 'entero', zona); for (const a of c.getAnimations?.() ?? []) a.cancel();
    if (!deGolpe) { cajas.luna.style.transformOrigin = '50% 50%'; await mueve(cajas.luna, { transform: 'scale(.35)', opacity: 0 }, { transform: 'none', opacity: 1 }, 620); for (const a of cajas.luna.getAnimations?.() ?? []) a.cancel(); await espera(650); await motores.luna.vista('cerca', zona); }
  }
  /** Acercarse para decorar, o alejarse para ver también lo de al lado: se estiran las láminas y al final se cambia de tamaño de verdad. */
  async function acerca(si, deGolpe = false, n = cual) {
    if (deCerca[n] === si) return; deCerca[n] = si; const L = motores[n]; if (!L) return; const S = L.prueba.escena, g = margen(n); if (Math.abs((S.margen.zoom ?? 1) - g.zoom) < .01) { L.margen(g); return; }
    let capas = []; if (!deGolpe && !S.quieto && S.v === 1) {
      const de = medidas(1, S.M, S.W, S.H, S.margen), a = medidas(1, S.M, S.W, S.H, { ...S.margen, ...g }), f = a.k / de.k, caja = cajas[n]; caja.classList.add('se-acerca');
      capas = [...caja.querySelectorAll('.pl-suelos, .pl-cosas, .pl-roca, .pl-frente')].map((c) => { c.style.transformOrigin = `${de.cx}px ${de.suelo - c.offsetTop}px`; return c.animate([{ transform: 'none' }, { transform: `translateY(${a.suelo - de.suelo}px) scale(${f})` }], { duration: 420, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }); });
      await Promise.all(capas.map((c) => c.finished.catch(() => {}))); caja.classList.remove('se-acerca');
    }
    L.margen(margen(n)); if (capas.length) { await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); for (const c of capas) c.cancel(); }
  }
  async function alPlaneta(deGolpe = false) {
    if (cual === 'planeta') return; const L = motores.luna, P = motores.planeta; if (!deGolpe) { if (L.esCerca) await L.vista('entero'); await mueve(cajas.luna, { transform: 'none', opacity: 1 }, { transform: 'scale(.3)', opacity: 0 }); }
    muestra('planeta'); if (P.esCerca && !deGolpe) P.prueba.vista(0); for (const a of cajas.luna.getAnimations?.() ?? []) a.cancel();
    if (!deGolpe) { cajas.planeta.style.transformOrigin = '50% 50%'; await mueve(cajas.planeta, { transform: 'scale(1.6)', opacity: 0 }, { transform: 'none', opacity: 1 }, 560); for (const a of cajas.planeta.getAnimations?.() ?? []) a.cancel(); }
  }
  return {
    get P() { return motores.planeta; }, get L() { return motores.luna; }, get M() { return motores[cual]; }, get mundo() { return cual; }, encima, cajas, marca, muestra, aLaLuna, alPlaneta, acerca, fotografia, pendientes,
    /** Ir de cerca a una tierra del planeta y esperar a que esté parada. Con el reloj parado (capturas), de golpe. */
    async lleva(i) {
      const P = motores.planeta; if (P.esCerca && P.zona === i && !P.ocupado) return; if (new URLSearchParams(location.search).has('t')) { P.prueba.vista(1, i); return; }
      if (P.esCerca) P.ir(i); else await P.vista('cerca', i); while (P.ocupado) await espera(50);
    },
    margenes() { for (const n in motores) motores[n].margen(margen(n)); },
    /** Dónde está algo en la pantalla, para que otra cosa vuele hasta ello: { x, y, w, h }. En una cosa o el buzón, x e y son su parte de arriba. */
    donde(zona, que) { const m = motores[cual], d = m.donde(zona, que), l = que === 'casa' || que === 'mascota' ? null : alSitio(m.prueba.escena, zona, que), r = cajas[cual].getBoundingClientRect(); return l ? { ...d, x: r.left + l.x, y: r.top + l.y } : d; },
    /** De quién es cada tierra, siempre que no se esté decorando (el rayo desde el espacio). Mientras se decora manda el decorador, y al acabar vuelve esto. */
    permisos(f) { siempre = f; if (!motores.planeta.prueba.escena.decorando) motores.planeta.permisos(f); }, permisosDeSiempre() { motores.planeta.permisos(siempre); motores.luna?.permisos(null); },
    laMia, oye(f) { oyen.add(f); return () => oyen.delete(f); },
    mano(n, zona, sitio) { return marca(n, zona, dedo(), { sitio, encima: false, debajo: true }); }, flecha: (n, zona, e) => marca(n, zona, e, { lejos: true }), trazo,
  };
}
