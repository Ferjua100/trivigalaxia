// MultiGalaxia — un juego apaisado a toda la pantalla en el móvil y la tableta (docs/CLIENT.md §6.19). Lo usa Multiplica Birds y vale para cualquier juego en un marco.
//
//   const pantalla = pantallaCompleta(ctx, { alCambiar });
//   el = h('section.view--full.pc', pantalla.barra, h('div.pc__juego', marco));      // barra: null con ratón, donde no hay botón. Ahí van los demás botones de la pantalla
//   pantallaCompleta(ctx, { gira: false })                                          // un juego que también sabe ponerse de pie (Operation Royale): ni se tumba ni se gira
//   pantalla.consejo(sitio)                                                         // en un momento tranquilo; quitaConsejo() al pasar a otra cosa
//
// Se mira lo que el navegador sabe hacer, nunca qué aparato es:
// · Deja (Android, iPad): pantalla completa de verdad, tumbada si se puede. Se sale con el botón o con el gesto o el botón atrás del aparato.
// · No deja (iPhone): con el móvil de pie, la página entera se gira 90° y llena lo que da el navegador. Tumbado ya lo llena, así que no hay botón.
// Girar lo hace la hoja de estilos con `html.pc-grande` y el móvil de pie: al tumbarlo se endereza sola, y el toque cae donde se ve porque lo traduce el navegador.
import { h } from '/js/core/dom.js';
import { GAME_NAME } from '/shared/constants.js';
import { Button } from '/js/ui/button.js';

const VISTO = 'tg:pantalla-inicio';
const DIBUJO = { entrar: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', salir: 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5' };
const visto = () => { try { return !!localStorage.getItem(VISTO); } catch { return true; } };
const espera = (ms) => new Promise((r) => { setTimeout(r, ms); });

export function pantallaCompleta(ctx, { alCambiar = () => {}, gira = true } = {}) {
  const raiz = document.documentElement, pide = raiz.requestFullscreen ?? raiz.webkitRequestFullscreen, deja = document.exitFullscreen ?? document.webkitExitFullscreen;
  const puesta = () => !!(document.fullscreenElement ?? document.webkitFullscreenElement);
  /** Pide la pantalla completa, tumbada, y dice si se ha puesto. No basta con la promesa: antes de iPadOS 16.4 no la hay, y algunos navegadores no contestan nunca, ni a esto ni a lo de tumbarse. */
  async function llena() {
    try { await Promise.race([pide.call(raiz, { navigationUI: 'hide' }), espera(1500)]); } catch { return false; }
    for (let n = 0; n < 15 && !puesta(); n++) await espera(100);
    if (!puesta()) return false;
    if (gira) await Promise.race([Promise.resolve(screen.orientation?.lock?.('landscape')).catch(() => {}), espera(1500)]);
    return true;
  }
  let puede = !!pide && !!(document.fullscreenEnabled ?? document.webkitFullscreenEnabled), grande = false, vale = true, pidiendo = false, aviso = null;
  // Phaser escucha también en la página: sin esto, tocar un botón de fuera (o de una ventana) le llega al juego, y en otro sitio
  for (const tipo of ['touchstart', 'touchend', 'mousedown', 'mouseup']) ctx.on(document, tipo, (e) => e.stopPropagation());
  if (!matchMedia('(pointer: coarse)').matches) return { barra: null, muestra() {}, consejo() {}, quitaConsejo() {} };

  const trazo = document.createElementNS('http://www.w3.org/2000/svg', 'path'), dibujo = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), texto = h('span');
  dibujo.setAttribute('viewBox', '0 0 24 24'); dibujo.setAttribute('aria-hidden', 'true'); dibujo.append(trazo);
  const boton = h('button.pc__boton', { type: 'button', dataset: { act: 'pantalla' }, onClick: cambia }, dibujo, texto), barra = h('div.pc__barra', boton);
  const guarda = () => { barra.hidden = !vale || (!gira && !puede); };
  function pon(si) {
    grande = si; raiz.classList.toggle('pc-grande', si && gira); guarda();      // sin girar y sin pantalla completa, el botón no haría nada
    boton.classList.toggle('pc__boton--gira', !puede);
    trazo.setAttribute('d', DIBUJO[si ? 'salir' : 'entrar']); texto.textContent = si ? 'Hacer pequeño' : 'Pantalla completa';
  }
  const sal = () => { if (puesta()) Promise.resolve(deja.call(document)).catch(() => {}); };
  async function cambia() {
    if (pidiendo) return;
    if (grande) { pon(false); sal(); alCambiar(); return; }
    if (puede) {
      pidiendo = true;
      puede = await llena();      // si no deja, se gira, como donde no se puede
      pidiendo = false;
      if (ctx.signal.aborted) { sal(); return; }
      if (puede && !puesta()) { alCambiar(); return; }      // ha salido mientras tanto
    }
    pon(puede || gira); alCambiar();
  }
  const fuera = () => { if (puede && grande && !puesta()) { pon(false); alCambiar(); } };
  ctx.on(document, 'fullscreenchange', fuera); ctx.on(document, 'webkitfullscreenchange', fuera);
  ctx.onCleanup(() => { const estaba = grande; pon(false); if (estaba) sal(); });
  pon(false);

  /** Si la barra se ve: un juego que la lleva encima la quita donde taparía algo. */
  function muestra(si) { vale = si; guarda(); }
  function quitaConsejo() { aviso?.remove(); aviso = null; }
  /** Una sola vez en cada aparato, y solo donde falta: no se puede quitar las barras y no se ha abierto desde la pantalla de inicio (`navigator.standalone` solo existe en iPhone, iPad y Mac). */
  function consejo(sitio) {
    if (puede || aviso || navigator.standalone !== false || visto()) return;
    try { localStorage.setItem(VISTO, '1'); } catch { /* sin almacén */ }
    aviso = h('div.pc__consejo', { role: 'status' },
      h('p', 'Para jugar sin las barras del navegador: pulsa ', h('b', 'Compartir'), ', elige ', h('b', '«Añadir a pantalla de inicio»'), ` y abre ${GAME_NAME} desde ahí.`),
      Button({ label: 'Entendido', size: 'sm', onClick: () => { quitaConsejo(); alCambiar(); } }));
    sitio.append(aviso);
  }
  return { barra, muestra, consejo, quitaConsejo };
}
