// DUEÑO: A. La bandeja de las cosas, la barra de lo elegido y los gestos de «coger, llevar y soltar». La misma en las tierras, en el jardín y dentro de casa.
//
//   crearBandeja({ grupos: [{ id, texto, icono, cosas: () => [{ id, nombre, foto, nueva, falta, puestas, barra, texto }], dibuja }],
//                  permiso: () => ({ abierta, titulo, frase, dibujo, boton: { texto, icono, alPulsar, suave (sin oro) } }), mas: () => [{ id, texto, icono, alPulsar, apagado }],
//                  alCoger(id, { raton, dedo, tecla, arrastra, x, y }), alDejar(), alFalta(id), alGrupo(id), leerEnAlto })   // → { el, pinta(), enMano(id | null), va(grupo), grupo, llama(), foco(id) }
//     foto: un id de pieza ('d-farol', 'i-cama'), una dirección (.webp, data:…), un elemento o una función que lo dé. Si falta, se usa el id.
//     falta: aún no la tiene (sale en silueta, al final; `barra` 0-1 es lo que lleva) y se avisa con alFalta. dibuja(): un grupo que se pinta a su manera (papeles, copas…).
//     icono: el nombre de un trazo, uno de ICONOS o un elemento. mas: botones pequeños bajo el título (Deshacer, «Lo que hay puesto»…).
//     alCoger: raton = ha sido con ratón o panel táctil (la cosa se pega al cursor) · dedo o tecla = aparece en el mejor hueco · arrastra = ya viene tirando de ella.
//     Clic otra vez en la misma, o en un hueco de la bandeja: alDejar().
//   crearBarra({ acciones: () => [{ id, texto, icono, alPulsar, apagado, oro, puesto }], titulo, foto })   // → { el, pinta(), fuera() }   Se cuelga de una caja con position: relative y se pone sola abajo, en el centro.
//   llevar({ caja, fantasma, raton: { x, y }, arrastra, punta (el número del dedo que ya la lleva), alMover(px, py, { dentro, dedo }), alPaso(dx, dy), alSoltar(), alDejar({ bandeja }) })   // → fuera()
//     px, py: en px de la caja, desde su esquina, en sus medidas de siempre aunque esté ampliada. dentro: el cursor está sobre la caja (fuera de ella se ve el fantasma, un elemento que sigue al cursor).
//     alPaso: ±12, o ±40 con Mayús. Con el dedo, cada toque en la caja es alMover + alSoltar; si arrastra, sigue al dedo y suelta al levantarlo.
//     No se quita solo al soltar: quien llama decide si sigue con otra igual. Mientras se lleva algo, los toques en la caja no llegan a lo que haya debajo.
import { h, ico, foto, trazo } from './dibujos.js';
import { ruta } from '../planeta/arte.js';
import { clavePieza } from '../planeta/pincel.js';

// La hoja de estilos se pone sola, para que quien use la bandeja no tenga que acordarse
if (!document.querySelector('link[href*="decorar.css"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('decorar.css', import.meta.url).href; document.head.append(l); }

const linea = (d) => `<svg viewBox="0 0 24 24">${d}</svg>`;
/** Los iconos propios de decorar. */
export const ICONOS = {
  voltear: '<path d="M12 3v18" stroke-dasharray="2.500 3.200"/><path d="M8.500 7.500L3 17h5.500z" fill="currentColor" fill-opacity=".28"/><path d="M15.500 7.500L21 17h-5.500z" fill="currentColor"/>',
  tamano: '<path d="M4 20h7v-7H4z" fill="currentColor"/><path d="M4 9V4h16v16h-5"/><path d="M11.500 12.500L16 8M12.500 7.700H16.300V11.500"/>',
  color: '<path d="M12 3a9 9 0 1 0 0 18c1.600 0 2-1 1.700-2.100-.5-1.700.6-2.900 2.300-2.900H18a3 3 0 0 0 3-3.200C20.700 7 16.800 3 12 3z"/><g fill="currentColor" stroke="none"><circle cx="7.300" cy="12" r="1.600"/><circle cx="9.700" cy="7.600" r="1.600"/><circle cx="14.600" cy="7.300" r="1.600"/></g>',
  detras: '<path d="M4 4h10v10H4z" fill="currentColor"/><path d="M17.500 10H20v10H10v-2.500"/>', delante: '<path d="M14 6.500V4H4v10h2.500" /><path d="M10 10h10v10H10z" fill="currentColor"/>',
  otra: '<path d="M4 4h10v10H4z" fill="currentColor" fill-opacity=".28"/><path d="M18 11v10M13 16h10" transform="translate(-1 0)"/>',
  quitar: '<path d="M4 8.500l2-4.500h12l2 4.500V20H4z"/><path d="M4 8.500h16M12 11v5.500M9.300 14L12 16.700 14.700 14"/>',
  mover: '<path d="M12 3v18M3 12h18"/><path d="M9 5.500L12 2.500l3 3M9 18.500l3 3 3-3M5.500 9l-3 3 3 3M18.500 9l3 3-3 3"/>',
  mano: '<path d="M8.500 12.500V5.700a1.600 1.600 0 0 1 3.200 0V11l5.200 1.100c1.600.4 2.400 1.600 2.200 3.200l-.6 4.200c-.2 1.300-1 2-2.300 2h-4.700c-1 0-1.800-.4-2.400-1.200l-4-5.300c-1-1.500.9-3 2.200-1.900z" fill="currentColor" fill-opacity=".28"/>',
  llevame: '<path d="M4 19c0-7 4-11 11-11h4"/><path d="M14.500 3.500L19.500 8l-5 4.500"/>', cambiar: '<path d="M4 8h13l-3.500-3.500M20 16H7l3.500 3.500"/>', puesto: '<path d="M4 6h3M4 12h3M4 18h3M10.500 6H20M10.500 12H20M10.500 18H20"/>',
};
const icono = (i) => (!i ? null : typeof i === 'function' ? i() : typeof i !== 'string' ? i : ICONOS[i] ? h('span', 'trazo', { 'aria-hidden': 'true', html: linea(ICONOS[i]) }) : trazo(i));
const direccion = /^(data:|blob:|https?:|\.{0,2}\/)|\.(webp|png|svg|jpg)$/;
/** El dibujo pequeño de una pieza (112 px). Si esa no tiene versión pequeña, la grande. */
export function mini(f, id = f) {
  if (f instanceof Node) return f; if (typeof f === 'function') return f(); f ??= id; const i = h('img', 'de-foto', { alt: '', draggable: 'false', loading: 'lazy', decoding: 'async' });
  if (direccion.test(f)) { i.src = f; return i; } const clave = f.includes('/') ? f : clavePieza(f), pasos = [...clave.startsWith('casa/') ? [] : [ruta(clave + '-m')], ruta(clave), ruta(clave.replace(/--\w+$/, ''))]; let k = 0;
  i.addEventListener('error', () => { if (++k < pasos.length) i.src = pasos[k]; else i.replaceWith(h('span', 'de-foto', { 'aria-hidden': 'true' }, '✦')); }); i.src = pasos[0]; return i;
}
const candado = () => ico('candado', 'de-candado');

export function crearBandeja({ grupos, permiso = () => ({ abierta: true }), mas = () => [], alCoger = () => {}, alDejar, alFalta = () => {}, alGrupo = () => {}, leerEnAlto }) {
  const lista = () => (typeof grupos === 'function' ? grupos() : grupos); let grupo = lista()[0]?.id, mano = null, cogida = 0, toque = 'mouse', baja = null, callaClic = false, estaba = null, firma = '', alBoton = null;
  const alto = h('div', 'de-alto'), extras = h('div', 'de-mas'), barra = h('div', 'de-grupos', { role: 'tablist' }), cosas = h('div', 'de-cosas', { role: 'group', 'aria-label': 'Cosas para poner' }), el = h('div', 'de-bandeja', {}, alto, extras, barra, cosas);

  // ───────── coger: clic en la tarjeta, o bajar en ella y tirar. Con el dedo, un toque (arrastrar mueve la lista)
  cosas.addEventListener('pointerdown', (e) => {
    toque = e.pointerType || 'mouse'; const b = e.target.closest('.de-cosa'); if (!b || e.button || toque === 'touch') return; baja = { id: b.dataset.id, x: e.clientX, y: e.clientY, p: e.pointerId };
  });
  const tira = (e) => {
    if (!baja || e.pointerId !== baja.p || Math.hypot(e.clientX - baja.x, e.clientY - baja.y) < 9) return; const { id } = baja; baja = null; callaClic = true; setTimeout(() => { callaClic = false; }, 600);
    if (permiso().abierta === false) { niega(cosas.querySelector(`[data-id="${CSS.escape(id)}"]`)); return; } const c = busca(id); if (!c || c.falta) return; cogida = performance.now(); alCoger(id, { raton: true, arrastra: true, x: e.clientX, y: e.clientY });
  }, sube = () => { baja = null; };
  addEventListener('pointermove', tira); addEventListener('pointerup', sube); addEventListener('pointercancel', sube);
  const busca = (id) => lista().find((g) => g.id === grupo)?.cosas?.().find((c) => c.id === id);
  function pulsa(c, e, b) {
    if (callaClic) { callaClic = false; return; } if (permiso().abierta === false) { niega(b); return; } if (c.falta) { alFalta(c.id); return; }
    if (mano === c.id) { if (performance.now() - cogida > 480) alDejar?.(); return; }      // el segundo clic de un doble clic no la suelta
    cogida = performance.now(); const tecla = !e.detail, dedo = !tecla && (e.pointerType || toque) === 'touch'; alCoger(c.id, { raton: !tecla && !dedo, dedo, tecla, x: e.clientX, y: e.clientY });
  }
  /** Con candado: el candado se menea y el botón de arriba da un salto. Ni ventanas ni avisos. */
  function niega(b) { menea(b?.querySelector('.de-candado')); llama(); }
  const menea = (e, c = 'es-meneo') => { if (!e) return; e.classList.remove(c); void e.offsetWidth; e.classList.add(c); };
  const llama = () => menea(alto.querySelector('.de-boton'), 'es-salto');
  cosas.addEventListener('click', (e) => { if (e.target === cosas && mano) alDejar?.(); });
  // Con el teclado, la rejilla es una sola parada: dentro se va con las flechas
  cosas.addEventListener('keydown', (e) => {
    const l = [...cosas.querySelectorAll('.de-cosa')], i = l.indexOf(document.activeElement); if (i < 0 || mano) return; const n = Math.max(1, l.findIndex((b) => b.offsetTop > l[0].offsetTop)), a = { ArrowLeft: i - 1, ArrowRight: i + 1, ArrowUp: i - n, ArrowDown: i + n, Home: 0, End: l.length - 1 }[e.key];
    if (a === undefined) return; e.preventDefault(); e.stopPropagation(); const b = l[Math.max(0, Math.min(l.length - 1, a))]; for (const x of l) x.tabIndex = -1; b.tabIndex = 0; b.focus();
  });
  // En fila (la pizarra), la rueda pasa las cosas de lado
  cosas.addEventListener('wheel', (e) => { if (cosas.scrollWidth > cosas.clientWidth + 4 && cosas.scrollHeight <= cosas.clientHeight + 4 && !e.deltaX) { cosas.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });

  function pinta(deArriba = false) {
    const p = permiso() ?? {}, abierta = p.abierta !== false, L = lista(), foco = el.contains(document.activeElement) ? document.activeElement : null, quien = foco?.dataset?.id ?? foco?.dataset?.que, dicho = [p.titulo, p.frase].filter(Boolean).join(' '), firmaAlto = JSON.stringify([p.titulo, p.frase, p.boton?.texto, abierta, p.clave]);
    if (!L.some((g) => g.id === grupo)) grupo = L[0]?.id; el.classList.toggle('es-cerrada', !abierta); el.classList.toggle('con-mano', mano !== null);
    alBoton = p.boton?.alPulsar; if (firmaAlto !== firma) {
      firma = firmaAlto; const b = p.boton && h('button', 'de-boton' + (p.boton.suave ? ' es-suave' : ''), { type: 'button', 'data-que': 'boton', onclick: (e) => alBoton?.(e) }, icono(p.boton.icono), h('span', '', {}, p.boton.texto)), d = p.dibujo && h('span', 'de-dibujo', {}, mini(p.dibujo));
      alto.replaceChildren(...[d, h('div', 'de-letrero', {}, p.titulo && h('h2', '', {}, p.titulo), p.frase && h('p', '', {}, p.frase)), leerEnAlto && dicho && h('button', 'de-voz', { type: 'button', 'data-que': 'voz', 'aria-label': 'Escuchar', onclick: () => leerEnAlto(dicho) }, trazo('voz')), b].filter(Boolean));
      if (estaba === false && abierta) { menea(el, 'se-abre'); } estaba = abierta;
    }
    const X = mas(); extras.hidden = !X.length || !abierta; const fx = JSON.stringify(X); if (fx === firmas.x) for (const [k, x] of X.entries()) extras.children[k]._f = x.alPulsar; else firmas.x = fx, extras.replaceChildren(...X.map((x) => h('button', 'de-chico', { type: 'button', 'data-que': x.id, disabled: !!x.apagado, 'aria-pressed': x.puesto === undefined ? null : String(!!x.puesto), onclick: (e) => (e.currentTarget._f ?? x.alPulsar)(e) }, icono(x.icono), h('span', '', {}, x.texto))));
    barra.hidden = L.length < 2; const fg = JSON.stringify([grupo, L.map((g) => [g.id, g.texto])]); if (fg !== firmas.g) firmas.g = fg, barra.replaceChildren(...L.map((g) => h('button', 'de-grupo', { type: 'button', role: 'tab', 'data-que': 'g-' + g.id, 'aria-selected': String(g.id === grupo), onclick: () => va(g.id) }, icono(g.icono), h('span', '', {}, g.texto))));
    const y = cosas.scrollTop, G = L.find((g) => g.id === grupo); cosas.classList.toggle('es-libre', !!G?.dibuja);
    if (G?.dibuja) cosas.replaceChildren(...[G.dibuja()].flat().filter(Boolean)); else ponTarjetas((G?.cosas?.() ?? []).map((c, i) => tarjeta(c, i, abierta)));
    if (deArriba) cosas.scrollTop = cosas.scrollLeft = 0; else if (y && cosas.scrollTop !== y) cosas.scrollTop = y;
    if (foco && !foco.isConnected) (quien && ([...el.querySelectorAll('button')].find((b) => (b.dataset.id ?? b.dataset.que) === quien && !b.disabled)) || cosas.querySelector('.de-cosa') || el.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true });
  }
  /** Las tarjetas que no cambian se quedan: coger y soltar no rehace cuarenta dibujos. */
  function ponTarjetas(l) { const hay = cosas.children; if (hay.length !== l.length) { cosas.replaceChildren(...l); return; } l.forEach((b, k) => { if (hay[k] !== b) { if (b.parentNode) cosas.insertBefore(b, hay[k] ?? null); else hay[k].replaceWith(b); } }); }
  const hechas = new Map(), firmas = {};
  function tarjeta(c, i, abierta) {
    const quien = grupo + '|' + c.id, f = [c.nombre ?? c.n, typeof c.foto === 'string' ? c.foto : '', !!c.falta, !!c.nueva, c.barra, !!c.elegida, !!c.tope, abierta, !i].join('|'), ya = hechas.get(quien); if (ya?.f === f && !(c.foto instanceof Node)) { ya.b._c = c; ya.b.classList.toggle('en-mano', mano === c.id); return ya.b; }
    const b = haz(c, i, abierta); b._c = c; hechas.set(quien, { f, b }); return b;
  }
  function haz(c, i, abierta) {
    const n = c.nombre ?? c.n ?? c.id, en = mano === c.id, dice = !abierta ? 'Con candado.' : c.falta ? 'Aún no la tienes.' : en ? 'La llevas en la mano.' : c.elegida ? 'Es la que tienes.' : '';
    const b = h('button', 'de-cosa' + (c.falta ? ' es-falta' : '') + (c.nueva && !c.falta ? ' es-nueva' : '') + (en ? ' en-mano' : '') + (c.elegida ? ' es-elegida' : '') + (c.tope ? ' es-tope' : ''), { type: 'button', 'data-id': c.id, tabindex: i ? '-1' : '0', 'aria-label': `${n}. ${dice}`.trim(), 'aria-disabled': !abierta || c.tope ? 'true' : null },
      h('span', 'de-peana', {}, mini(c.foto, c.id)), h('b', /\S{12}/.test(n) ? 'es-larga' : '', {}, partida(n)), c.falta && c.barra !== undefined && h('i', 'de-lleva', { style: `--v:${Math.round(c.barra * 100)}%` }), !abierta && candado(), abierta && c.nueva && !c.falta && h('i', 'de-nueva', {}, 'Nueva'));
    b.addEventListener('click', (e) => pulsa(b._c, e, b)); return b;
  }
  function va(g) { if (g === grupo) return; grupo = g; pinta(true); alGrupo(g); }
  return {
    el, pinta, va, llama, get grupo() { return grupo; },
    /** Marca la tarjeta de lo que se lleva (o ninguna). */
    enMano(id) { if (mano === id) return; mano = id; el.classList.toggle('con-mano', id !== null); for (const b of cosas.querySelectorAll('.de-cosa')) b.classList.toggle('en-mano', b.dataset.id === id); },
    foco(id) { (cosas.querySelector(`[data-id="${CSS.escape(id ?? '')}"]`) ?? cosas.querySelector('.de-cosa'))?.focus({ preventScroll: false }); },
    /** Un saltito hacia la tierra: «aquí están las cosas». */
    salta() { menea(cosas, 'es-saltito'); },
    fuera() { removeEventListener('pointermove', tira); removeEventListener('pointerup', sube); removeEventListener('pointercancel', sube); el.remove(); },
  };
}
const partida = (n) => n.replace('espantapájaros', 'espanta\u00ADpájaros').replace('aerogenerador', 'aero\u00ADgenerador');

export function crearBarra({ acciones, titulo = 'Lo que has elegido', clase = '' }) {
  const el = h('div', 'de-barra ' + clase, { role: 'toolbar', 'aria-label': titulo });
  el.addEventListener('keydown', (e) => { const l = [...el.querySelectorAll('button:not(:disabled)')], i = l.indexOf(document.activeElement), a = { ArrowLeft: i - 1, ArrowRight: i + 1 }[e.key]; if (i < 0 || a === undefined) return; e.preventDefault(); e.stopPropagation(); l[(a + l.length) % l.length].focus(); });
  function pinta() {
    const que = el.contains(document.activeElement) ? document.activeElement.dataset.que : null;
    el.replaceChildren(...acciones().filter(Boolean).map((a) => (a.el ? a.el : h('button', 'de-accion' + (a.oro ? ' es-oro' : '') + (a.aparte ? ' es-aparte' : ''), { type: 'button', 'data-que': a.id, disabled: !!a.apagado, 'aria-label': a.dice ?? a.texto, 'aria-pressed': a.puesto === undefined ? null : String(!!a.puesto), onclick: a.alPulsar }, icono(a.icono), h('span', '', {}, a.corto ? [h('span', 'es-largo', {}, a.texto), h('span', 'es-corto', {}, a.corto)] : a.texto)))));
    if (que) (el.querySelector(`[data-que="${que}"]:not(:disabled)`) ?? el.querySelector('button:not(:disabled)'))?.focus({ preventScroll: true });
  }
  pinta(); return { el, pinta, fuera() { el.remove(); } };
}

/** «Clic, sigue, clic» sobre una caja: ratón o panel táctil, dedo y teclado. Todo a la vez y sin obligar a arrastrar. */
export function llevar({ caja, fantasma = null, raton = null, arrastra = false, punta = null, alMover = () => {}, alPaso = () => {}, alSoltar = () => {}, alDejar = () => {} }) {
  let dedo = punta, puesto = arrastra; const nacio = performance.now(); let ultimo = null, foto2 = 0; const foco0 = document.activeElement;
  if (fantasma) { fantasma.classList.add('de-fantasma'); fantasma.setAttribute('aria-hidden', 'true'); document.body.append(fantasma); fantasma.style.visibility = 'hidden'; }
  const enCaja = (e) => { const r = caja.getBoundingClientRect(); return { x: (e.clientX - r.left) * caja.offsetWidth / (r.width || 1), y: (e.clientY - r.top) * caja.offsetHeight / (r.height || 1), dentro: e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom && (!e.target?.closest || caja.contains(e.target) || !e.target.closest('.de-bandeja, [data-tapa]')) }; };
  /** Como mucho una vez por fotograma: un panel táctil manda más avisos de los que se pintan. */
  const manda = () => { foto2 = 0; const e = ultimo; if (!e) return; ultimo = null; const p = enCaja(e), d = e.pointerType === 'touch'; alMover(p.x, p.y, { dentro: p.dentro || d, dedo: d }); if (fantasma) { fantasma.style.visibility = p.dentro || d ? 'hidden' : 'visible'; fantasma.style.transform = `translate(${e.clientX}px,${e.clientY}px)`; } };
  const anda = (e) => { if (dedo !== null && e.pointerId !== dedo) return; if (e.pointerType === 'touch' && dedo === null) return; if (punta !== null && puesto && e.pointerType !== 'touch') dedo = e.pointerId; ultimo = e; foto2 ||= requestAnimationFrame(manda); };
  const ya = (e) => { ultimo = e; cancelAnimationFrame(foto2); manda(); };
  const corta = (e) => { e.stopPropagation(); e.preventDefault(); };
  const baja = (e) => { if (!caja.contains(e.target) || e.button || e.target.closest?.('button:not(.pl-boton), [data-tapa]')) return; corta(e); dedo = e.pointerId; if (caja.tabIndex >= 0) caja.focus({ preventScroll: true }); if (e.pointerType === 'touch') { try { caja.setPointerCapture(e.pointerId); } catch { /* ya no está */ } } ya(e); };
  const sube = (e) => {
    // Apretar una tarjeta y resbalar un poco (pasa mucho en un panel táctil) no es arrastrar: si se suelta sin haber salido de la bandeja, la cosa se queda en la mano, como con un clic
    if (puesto && punta === null && raton && e.type !== 'pointercancel' && (performance.now() - nacio < 450 || Math.hypot(e.clientX - raton.x, e.clientY - raton.y) < 70) && document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.de-bandeja')) { puesto = false; dedo = null; corta(e); return; }
    if (puesto) { puesto = false; const p = enCaja(e); ya(e); dedo = null; corta(e); if (e.type === 'pointercancel') alDejar({}); else if (p.dentro) alSoltar(); else alDejar({ bandeja: !!document.elementFromPoint(e.clientX, e.clientY)?.closest?.('.de-bandeja') }); return; } if (dedo === null || e.pointerId !== dedo) return; dedo = null; corta(e); if (e.type === 'pointercancel') return; const p = enCaja(e); ya(e); if (p.dentro) alSoltar();
  };
  const tecla = (e) => {
    if (e.altKey || e.ctrlKey || e.metaKey) return; const n = e.shiftKey ? 40 : 12, d = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] }[e.key]; if (d) { corta(e); alPaso(...d); return; } if (e.key === 'Escape') { corta(e); alDejar({}); return; }
    const a = document.activeElement; if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && (a === document.body || a === foco0 || caja.contains(a))) { corta(e); alSoltar(); }
  };
  const OIDOS = [['pointermove', anda], ['pointerdown', baja], ['pointerup', sube], ['pointercancel', sube], ['keydown', tecla]]; for (const [n, f] of OIDOS) document.addEventListener(n, f, { capture: true, passive: false });
  const antes = caja.style.touchAction; caja.style.touchAction = 'none'; caja.classList.add('de-llevando'); if (raton) { ultimo = { clientX: raton.x, clientY: raton.y, pointerType: 'mouse', target: document.elementFromPoint(raton.x, raton.y) }; manda(); }
  return () => { for (const [n, f] of OIDOS) document.removeEventListener(n, f, { capture: true }); cancelAnimationFrame(foto2); caja.style.touchAction = antes; caja.classList.remove('de-llevando'); fantasma?.remove(); };
}
