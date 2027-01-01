// Multiplica Birds · BAJAR SIN QUEDARSE COLGADO (docs/BIRDS.md §5). Lo usan la página de la web, para el programa, y el juego, para sus dibujos.
//
//   const baja = bajador({ alAvanzar });
//   const blob = await baja(url, { lee, prisa, corre, signal })
//
// Una petición se corta si en un rato no llega NADA suyo (lo que va despacio pero avanza, no) y se repite, esperando cada vez más. Cuándo se deja de intentar:
//   · el servidor contesta y este archivo no llega: tras varias veces y medio minuto.
//   · el servidor no contesta (se está reiniciando, no hay red): a los dos minutos y medio. Si desde que se abrió no ha llegado nada, nunca: no hay con qué jugar.
// Entonces la promesa falla, y quien la pidió pone su respaldo.

export const TIEMPOS = Object.freeze({
  corte: [10_000, 20_000, 30_000],                 // sin recibir nada: a la primera, a la segunda y después
  espera: [1000, 2000, 4000, 8000, 15_000],        // entre una vez y la siguiente
  veces: 3, suelto: 30_000, caido: 150_000, pulso: 5000,
});

/**
 * `aLaVez()`: cuántas peticiones a la vez. `vive()`: ¿contesta el servidor? `alAvanzar()`: ha llegado algo.
 * De cada archivo: `lee(blob)` lo comprueba y devuelve lo que se entrega (si falla, está roto y se repite); `prisa()`, 1 o más si alguien lo espera, 0 si no;
 * `corre()`, si ya se está viendo su hueco y vale más el respaldo que seguir esperando; `signal`, para dejarlo.
 */
export function bajador({ alAvanzar = () => {}, aLaVez = () => 6, vive, tiempos: T = TIEMPOS } = {}) {
  const cola = new Set();
  let activas = 0, ultima = 0, caidoDesde = 0, pulso = null;
  const de = (lista, i) => lista[Math.min(i, lista.length - 1)];
  const llega = () => { ultima = Date.now(); caidoDesde = 0; };

  /** Si fallan muchos a la vez, se pregunta una sola vez. */
  const contesta = () => (pulso ??= (vive ?? (() => fetch('/healthz', { cache: 'no-store', signal: AbortSignal.timeout(T.pulso) }).then((r) => r.ok)))().catch(() => false).finally(() => { pulso = null; }));

  function reparte() {
    while (activas < aLaVez()) {
      let uno = null;
      for (const x of cola) if (!uno || x.prisa() > uno.prisa()) uno = x;
      // lo que no corre prisa va de dos en dos, para no quitarle la red a lo que sí
      if (!uno || (!uno.prisa() && activas >= 2)) return;
      cola.delete(uno); activas++; uno.pasa();
    }
  }
  const turno = (prisa) => new Promise((pasa) => { cola.add({ prisa, pasa }); reparte(); });
  /** Esperar, o menos si vuelve la red. */
  const descansa = (ms, signal) => new Promise((sigue) => {
    const ya = () => { clearTimeout(t); globalThis.removeEventListener?.('online', ya); signal?.removeEventListener('abort', ya); sigue(); };
    const t = setTimeout(ya, ms); globalThis.addEventListener?.('online', ya); signal?.addEventListener('abort', ya);
  });

  /** Una vez. El plazo vuelve a empezar con cada trozo que llega. */
  async function intenta(url, signal, vez) {
    const corta = new AbortController(), fuera = () => corta.abort(signal.reason);
    let plazo; const otroPlazo = () => { clearTimeout(plazo); plazo = setTimeout(() => corta.abort(new Error('no contesta')), de(T.corte, vez)); };
    signal?.throwIfAborted(); signal?.addEventListener('abort', fuera); otroPlazo();
    try {
      // desde la segunda, sin mirar lo que tenga guardado el navegador: así lo bueno sustituye a lo roto
      const r = await fetch(url, { signal: corta.signal, cache: vez ? 'reload' : 'default' });
      if (!r.ok) throw Object.assign(new Error(`ha contestado ${r.status}`), { status: r.status });
      const trozos = [], lector = r.body.getReader();
      for (let x; !(x = await lector.read()).done;) { trozos.push(x.value); otroPlazo(); alAvanzar(); }
      return new Blob(trozos, { type: r.headers.get('content-type') ?? '' });
    } finally { clearTimeout(plazo); signal?.removeEventListener('abort', fuera); }
  }

  return async function baja(url, { lee, prisa = () => 1, corre = () => false, signal } = {}) {
    for (let vez = 0, vivo = 0, desde = 0, previa = Infinity; ; vez++) {
      let error;
      await turno(prisa);
      try {
        const blob = await intenta(url, signal, vez).finally(() => { activas--; reparte(); }), r = lee ? await lee(blob) : blob;
        llega(); alAvanzar(); return r;
      } catch (e) { error = e; }
      signal?.throwIfAborted();
      const ahora = Date.now(); desde ||= ahora;
      // un 5xx es lo que contesta quien está delante del servidor mientras arranca
      if (ultima >= previa || (!(error.status >= 500) && await contesta())) { vivo++; caidoDesde = 0; } else caidoDesde ||= ahora;
      previa = ahora;
      const harto = caidoDesde ? ultima > 0 && ahora - caidoDesde >= T.caido : vivo >= T.veces && ahora - desde >= T.suelto;
      if (vez + 1 >= T.veces && (harto || corre())) throw error;
      await descansa(de(T.espera, vez) * (0.75 + Math.random() / 2), signal);      // no todos los de la clase a la vez
    }
  };
}
