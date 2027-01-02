// Operation Royale en la web · lo primero que se ejecuta, y el enganche con el juego cuando ya está montado (lo llama casa/juego/accountClient.js).
import { pickDeviceFields } from '../src/persistence/deviceFields.js';
import { adelanta, esperando } from './adelanta.js';
import { puente, volumen } from './puente.js';
import './imagenes.js';

puente.avanza();      // el programa ha llegado: lo demás lo pide él

// El juego deja sus piezas a mano en la ventana para sus pruebas, el monedero también. Aquí, solo en las nuestras: lo que escriba se pierde.
if (!puente.pruebas) for (const n of ['__MR', '__MR_BATTLE', '__MR_DRAFT', '__MR_DRAFT_SEC', '__MR_TD_RESULTS', '__MR_ONLINE', '__MR_LEAGUE']) Object.defineProperty(window, n, { get: () => undefined, set() {} });

// Si falta el dibujo de la moneda, su emoji: el original lo ponía en el propio texto («onerror»), y la web no deja código ahí.
addEventListener('error', ({ target: t }) => { if (t instanceof HTMLImageElement && t.parentNode?.matches('.gem-ico')) t.parentNode.textContent = '💰'; }, true);
// Esc mientras se busca rival: lo mismo que «Cancelar» (con una ventana delante, Esc es de la ventana).
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('.modal')) document.querySelector('.ol-cancel:not(:disabled)')?.click(); });

/** Lo que un profe pone en la Zona del profesor, para sus clases. Las dos cosas que también elige cada niño solo viajan si el profe las ha cambiado. */
function paraLaClase(save) {
  const { settings: { mathDifficultyLocked, chestTimers }, math, eventsTeacher } = pickDeviceFields(save);
  if (math.adaptive !== false) delete math.adaptive;
  if (math.answerMode === 'auto') delete math.answerMode;
  return { settings: { mathDifficultyLocked, chestTimers }, math: { operationOverrides: {}, ...math }, ...(eventsTeacher && { eventsTeacher }) };
}

/** Cuando una moneda no llega, el porqué. Cada aviso, una vez al día. */
function avisaDeMonedas({ bus, ui }) {
  const dicho = {}, di = (que, texto, type) => { const hoy = new Date().toDateString(); if (dicho[que] !== hoy) { dicho[que] = hoy; ui.toast.show(texto, { icon: '💰', type, duration: 5000 }); } }, monedas = (n) => `${n} ${n === 1 ? 'moneda' : 'monedas'}`;
  bus.on('caja:tope', () => di('tope', 'Hoy ya has ganado todas las monedas de este juego. ¡Mañana, más!', 'info'));
  bus.on('caja:manana', ({ n }) => di('manana', `Hoy ya no cabe más: ${monedas(n)} de este premio te ${n === 1 ? 'llegará' : 'llegarán'} otro día.`, 'info'));
  bus.on('caja:debido', ({ n }) => di('debido', `¡Te ${n === 1 ? 'llega' : 'llegan'} ${monedas(n)} que te ${n === 1 ? 'quedaba' : 'quedaban'} por cobrar!`, 'reward'));
}

export function engancha(ctx) {
  // Con una ventana de la web delante, la pestaña escondida o los dibujos por llegar, el combate se para igual que con una ventana del juego: mira cuántas hay abiertas.
  let parado = false;
  const { modal } = ctx.ui, cuantas = Object.getOwnPropertyDescriptor(modal, 'count').get;
  Object.defineProperty(modal, 'count', { configurable: true, get: () => cuantas.call(modal) + (parado || esperando() ? 1 : 0) });
  ctx.bus.on('ui:navigate', ({ screen, inPlace }) => { if (!inPlace) puente.escena(screen); });
  adelanta(ctx);
  avisaDeMonedas(ctx);
  if (puente.profe && !puente.ensena) {      // el tutorial cambia la dificultad: eso no es para sus clases
    let puesto = JSON.stringify(paraLaClase(ctx.store.get()));
    ctx.bus.on('state:changed', () => { const ahora = JSON.stringify(paraLaClase(ctx.store.get())); if (ahora !== puesto) { puesto = ahora; puente.ponClase(JSON.parse(ahora)); } });
  }
  // Un profe que ha venido a ver el tutorial: al acabarlo o saltarlo, cuando está en el inicio y sin ventanas, vuelve a tenerlo todo abierto
  if (puente.ensena) ctx.bus.on('tutorial:done', () => { const mira = setInterval(() => { if (ctx.router.current === 'home' && !modal.count) { clearInterval(mira); puente.recargar(); } }, 500); });
  ctx.bus.on('app:ready', () => puente.listo({
    pausar(si) { if (si !== parado) { parado = si; ctx.audio.pausar(si); } },
    volumen(v) { Object.assign(volumen, v); ctx.audio.setVolumes(); },
    /** El «Atrás» del navegador: true si lo ha gastado el juego (cerrar una ventana, la pantalla de antes). */
    atras: () => ctx.router.atras(),
    dejar() { ctx.store.saveNow(); },
    contestado: (r) => ctx.pedidos.contestado(r),
  }));
}
