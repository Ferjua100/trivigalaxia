// TriviGalaxia — pestañas que se quedaron abiertas con una versión anterior del juego (docs/CLIENT.md §4.10 quater).
//
//   import '/js/core/stale.js?e=2';     ← la PRIMERA importación de toda vista que se carga con import()
//
// El juego no se compila y sus archivos no llevan la versión en el nombre. Cuando se publica una mejora, una pestaña que
// siguiera abierta tiene en memoria el núcleo y los componentes de ANTES, y al abrir una pantalla que aún no había visitado
// descarga la vista de AHORA: una mezcla que nadie ha probado (y que no llegaba ni a abrirse si la vista nueva pedía a un
// módulo viejo algo que no tenía: «Esta pantalla se ha mareado»).
//
// Así que cada vista, lo primero, importa este archivo; y este archivo, si la pestaña arrancó con otra versión, recarga la
// página. La dirección no cambia, de modo que el niño aparece en la pantalla a la que iba, ya con el juego nuevo entero.
// No se pierde nada: la partida a medias, el sitio en la sala y el resultado sin enseñar se recuperan solos al recargar.
//
// Cómo se sabe: `core/routes.js` (que arranca con la página) deja en `globalThis.__tgEpoch` la época con la que arrancó la
// pestaña, y aquí está la de las vistas que se están descargando. La versión publicada antes de esto no dejaba nada.
//
// Al publicar una versión que cambie lo que las vistas piden al núcleo, a los componentes o a `/shared`: sube el número en
// los TRES sitios a la vez (CLIENT_EPOCH aquí, el de routes.js y el `?e=` de las vistas: es otra dirección, así que la
// pestaña vieja descarga este archivo otra vez en lugar de usar el que tiene en memoria). Lo vigila
// tests/unit/cliente-pestana-vieja.test.js.
//
// Aun así, lo que una vista pida con nombre a un módulo que ya existía tiene que existir también en la versión anterior
// de ese módulo; si no, la vista no se enlaza y este archivo no llega a ejecutarse. Lo nuevo se pide a un archivo nuevo
// (`/js/ui/listen.js`, `/js/core/sounds-wanted.js`) o con `import * as`.

export const CLIENT_EPOCH = 2;

const KEY = 'tg:stale:recarga';          // cuándo se recargó por esto: nunca dos veces seguidas
const AGAIN_MS = 60_000;

/** ¿Arrancó esta pestaña con otra versión del juego? (En los tests de Node, sin página, nunca.) */
export const staleTab = typeof document !== 'undefined' && typeof location !== 'undefined' && globalThis.__tgEpoch !== CLIENT_EPOCH;

/** Mientras llega la página nueva (un instante; en un ordenador lento, un par de segundos) la vista recién descargada intenta
 *  pintarse con el núcleo viejo y puede fallar: se tapa con un aviso tranquilo para que nadie vea una pantalla de error. */
function cover() {
  try {
    const el = document.createElement('div');
    el.setAttribute('role', 'status');
    el.textContent = 'Hay una versión nueva del juego. Un momento…';
    el.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:grid;place-items:center;padding:24px;text-align:center;'
      + 'background:var(--bg-deep,#0B1030);color:var(--text,#F6F7FF);font:600 1.4rem/1.4 var(--font-display,system-ui,sans-serif)';
    document.body.append(el);
    setTimeout(() => el.remove(), 10_000);      // si la recarga no llegara a ocurrir, la pestaña no se queda tapada
  } catch { /* sin página que tapar */ }
}

if (staleTab) {
  let guarded = false;
  try {
    const last = Number(sessionStorage.getItem(KEY)) || 0;
    if (Date.now() - last > AGAIN_MS) { sessionStorage.setItem(KEY, String(Date.now())); guarded = true; }
  } catch { /* sin sessionStorage no hay forma de saber si ya se intentó: no se recarga */ }
  if (guarded) {
    console.info('[stale] pestaña de una versión anterior del juego: se recarga');
    cover();
    location.reload();
  } else {
    console.warn('[stale] pestaña de una versión anterior del juego (ya se recargó hace un momento, o no se puede recordar): sigue como está');
  }
}
