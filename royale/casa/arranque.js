// Multiplication Royale en la web · lo primero que se ejecuta, y el enganche con el juego cuando ya está montado (lo llama casa/juego/accountClient.js).
import { puente, volumen } from './puente.js';

// El juego deja sus piezas a mano en la ventana para sus pruebas, el monedero también. Aquí, solo en las nuestras: lo que escriba se pierde.
if (!puente.pruebas) for (const n of ['__MR', '__MR_BATTLE', '__MR_DRAFT', '__MR_DRAFT_SEC', '__MR_TD_RESULTS', '__MR_ONLINE', '__MR_LEAGUE']) Object.defineProperty(window, n, { get: () => undefined, set() {} });

export function engancha(ctx) {
  // Con una ventana de la web delante, o la pestaña escondida, el combate se para igual que con una ventana del juego: mira cuántas hay abiertas.
  let parado = false;
  const { modal } = ctx.ui, cuantas = Object.getOwnPropertyDescriptor(modal, 'count').get;
  Object.defineProperty(modal, 'count', { configurable: true, get: () => cuantas.call(modal) + (parado ? 1 : 0) });
  ctx.bus.on('ui:navigate', ({ screen, inPlace }) => { if (!inPlace) puente.escena(screen); });
  ctx.bus.on('app:ready', () => puente.listo({
    pausar(si) { if (si !== parado) { parado = si; ctx.audio.pausar(si); } },
    volumen(v) { Object.assign(volumen, v); ctx.audio.setVolumes(); },
    /** El «Atrás» del navegador: true si lo ha gastado el juego (cerrar una ventana, la pantalla de antes). */
    atras: () => ctx.router.atras(),
    dejar() { ctx.store.saveNow(); },
  }));
}
