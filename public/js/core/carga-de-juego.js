// TriviGalaxia — LA CARGA DE UN JUEGO EN SU MARCO (docs/BIRDS.md §5 y docs/ROYALE.md §5): su programa, sin quedarse colgado, y un aviso con salida si no avanza.
//
//   const carga = vigilaCarga(ctx, { clase: 'birds', donde: () => el, botones, alSeguir });
//   carga.espera(true)            // hay una barra o un «Cargando…» delante · false: ya no
//   carga.avanza()                // ha llegado algo
//   await carga.programa([PAQUETE.estilos, PAQUETE.programa], signal)
import { h } from './dom.js';
import { EmptyState } from '../ui/index.js';
import { VIEWS_VERSION } from '../../../shared/version.js';
import { bajador } from '../../../shared/birds/bajar.js';

/** Cuánto se aguanta una carga sin que llegue nada antes de decirlo. */
const PARADA_MS = 25_000;

/** `clase`: la de su pantalla (usa .<clase>__aviso y .<clase>__parada) · `botones(texto)`: «Volver al mapa» y el de probar otra vez · `alSeguir()`: el aviso se ha ido solo */
export function vigilaCarga(ctx, { clase, donde, botones, alSeguir = () => {} }) {
  const app = document.getElementById('app'); let esperando = false, avance = Date.now(), tic = Date.now();
  const avanza = () => { avance = Date.now(); };
  /** Se dice por encima, sin quitar nada, porque debajo se sigue intentando. En cuanto llega algo, se va solo. */
  function parada(si) {
    const puesta = donde().querySelector(`.${clase}__parada`);
    if (si === !!puesta) return;
    if (!si) { puesta.remove(); alSeguir(); return; }
    const aviso = h(`div.${clase}__aviso.${clase}__parada`, { role: 'alert' }, EmptyState({ kind: 'conexion', size: 170, title: 'El juego tarda en cargar', text: 'Internet va muy lento o se ha cortado. Espera un poco: si vuelve, el juego sigue solo.', action: botones('Probar otra vez') }));
    donde().append(aviso); aviso.querySelector('[data-autofocus]').focus({ preventScroll: true });
  }
  /** El rato con la pestaña escondida, con una ventana delante o con el ordenador dormido no cuenta. */
  ctx.interval(() => {
    const ahora = Date.now(), pasado = ahora - tic; tic = ahora;
    if (document.hidden || app.inert || pasado > 5000) avance = Math.min(ahora, avance + pasado);
    parada(esperando && ahora - avance >= PARADA_MS);
  }, 1000);
  const baja = bajador({ alAvanzar: avanza });
  return {
    avanza,
    espera(si) { esperando = si; if (si) avanza(); },
    /** Con las reglas de los dibujos: una petición colgada se corta y se repite. Queda en la caché del navegador, y el marco lo coge de ahí. */
    programa: (archivos, signal) => Promise.all(archivos.map((f) => baja(`${f}?v=${VIEWS_VERSION}`, { signal }))),
  };
}
