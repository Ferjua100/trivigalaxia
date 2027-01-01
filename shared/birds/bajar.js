// BAJAR SIN QUEDARSE COLGADO (docs/BIRDS.md §5). Lo usan Multiplica Birds y Operation Royale: la página de la web, para el programa, y cada juego, para sus dibujos.
//
//   const baja = bajador({ alAvanzar });
//   const blob = await baja(url, { lee, prisa, corre, signal })
//
// Una petición se corta si en un rato no llega NADA suyo (lo que va despacio pero avanza, no) y se repite, esperando cada vez más. Si entretanto llegan otras, espera
// su turno: por HTTP/2 van todas por la misma conexión, y con la red lenta pasa un buen rato entre un trozo suyo y el siguiente. Cuándo se deja de intentar:
//   · el servidor contesta y este archivo no llega: tras varias veces y medio minuto.
//   · el servidor no contesta (se está reiniciando, no hay red): a los dos minutos y medio. Si desde que se abrió no ha llegado nada, nunca: no hay con qué jugar.
// Entonces la promesa falla, y quien la pidió pone su respaldo.

export const TIEMPOS = Object.freeze({
  corte: [10_000, 20_000, 30_000],                 // sin recibir nada: a la primera, a la segunda y después
  turno: 1_000_000,                                // mientras llegan otras, no se corta hasta que han traído todos estos bytes y de esta nada
  espera: [1000, 2000, 4000, 8000, 15_000],        // entre una vez y la siguiente
  veces: 3, suelto: 30_000, caido: 150_000, pulso: 5000,
});

/** Cuántas a la vez. Por HTTP/2 caben muchas en la misma conexión; sin él, el navegador abre seis, y una que aún no ha salido no puede parecer colgada. */
export const porConexion = () => (performance.getEntriesByType('resource').some((r) => /^h[23]/.test(r.nextHopProtocol)) ? 16 : 6);
/** ¿Ha llegado entero el dibujo? Un .webp dice al principio cuánto mide, y cortado el navegador lo daría por bueno. */
export async function entero(blob) {
  const cabeza = new DataView(await blob.slice(0, 8).arrayBuffer());
  if (cabeza.byteLength < 8 || (cabeza.getUint32(0) === 0x52494646 && cabeza.getUint32(4, true) + 8 > blob.size)) throw new Error('ha llegado a medias');
  return blob;
}

/**
 * `aLaVez()`: cuántas peticiones a la vez. `vive()`: ¿contesta el servidor? `alAvanzar()`: ha llegado algo.
 * De cada archivo: `lee(blob)` lo comprueba y devuelve lo que se entrega (si falla, está roto y se repite); `prisa()`, 1 o más si alguien lo espera, 0 si no;
 * `corre()`, si ya se está viendo su hueco y vale más el respaldo que seguir esperando; `signal`, para dejarlo.
 */
export function bajador({ alAvanzar = () => {}, aLaVez = () => 6, vive, tiempos: T = TIEMPOS } = {}) {
  const cola = new Set(), dormidas = new Set();
  let activas = 0, ultima = 0, caidoDesde = 0, pulso = null, trozo = -Infinity, bytes = 0;
  const hora = () => performance.now();      // y no Date: en Operation Royale el reloj del juego se pone en hora con el del servidor
  const de = (lista, i) => lista[Math.min(i, lista.length - 1)];
  /** El servidor contesta. Si estaba caído, lo que espera para repetirse no espera más. */
  const enPie = () => { if (caidoDesde) for (const ya of [...dormidas]) ya(); caidoDesde = 0; };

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
  /** Esperar, o menos si vuelve la red o el servidor. */
  const descansa = (ms, signal) => new Promise((sigue) => {
    const ya = () => { clearTimeout(t); dormidas.delete(ya); globalThis.removeEventListener?.('online', ya); signal?.removeEventListener('abort', ya); sigue(); };
    const t = setTimeout(ya, ms); dormidas.add(ya); globalThis.addEventListener?.('online', ya); signal?.addEventListener('abort', ya);
  });

  /** Una vez. El plazo vuelve a empezar con cada trozo que llega. */
  async function intenta(url, signal, vez, priority) {
    signal?.throwIfAborted();
    const corta = new AbortController(), fuera = () => corta.abort(signal.reason), plazo = de(T.corte, vez); let mio = hora(), iban = bytes;
    const reloj = setInterval(() => { const callada = hora() - mio; if (callada >= plazo && (hora() - trozo >= plazo || bytes - iban >= T.turno)) corta.abort(new Error('no contesta')); }, plazo / 20);
    signal?.addEventListener('abort', fuera);
    try {
      // desde la segunda, sin mirar lo que tenga guardado el navegador: así lo bueno sustituye a lo roto
      const r = await fetch(url, { signal: corta.signal, cache: vez ? 'reload' : 'default', priority });
      if (!r.ok) throw Object.assign(new Error(`ha contestado ${r.status}`), { status: r.status });
      const trozos = [], lector = r.body.getReader();
      for (let x; !(x = await lector.read()).done;) { trozos.push(x.value); mio = trozo = hora(); iban = bytes += x.value.length; alAvanzar(); }
      return new Blob(trozos, { type: r.headers.get('content-type') ?? '' });
    } finally { clearInterval(reloj); signal?.removeEventListener('abort', fuera); corta.abort(); }      // lo que quede de una respuesta de error no ocupa una conexión
  }

  return async function baja(url, { lee, prisa = () => 1, corre = () => false, signal } = {}) {
    for (let vez = 0, vivo = 0, desde = 0, previa = Infinity; ; vez++) {
      let error;
      await turno(prisa);
      try {
        const blob = await intenta(url, signal, vez, prisa() ? 'auto' : 'low').finally(() => { activas--; reparte(); }), r = lee ? await lee(blob) : blob;
        ultima = hora(); enPie(); alAvanzar(); return r;
      } catch (e) { error = e; }
      signal?.throwIfAborted();
      const ahora = hora(); desde ||= ahora;
      // un 5xx es lo que contesta quien está delante del servidor mientras arranca
      if (ultima > previa || (!(error.status >= 500) && await contesta())) { vivo++; enPie(); } else caidoDesde ||= ahora;
      previa = ahora;
      const harto = caidoDesde ? ultima > 0 && ahora - caidoDesde >= T.caido : vivo >= T.veces && ahora - desde >= T.suelto;
      if (vez + 1 >= T.veces && (harto || corre())) throw error;
      await descansa(de(T.espera, vez) * (0.75 + Math.random() / 2), signal);      // no todos los de la clase a la vez
    }
  };
}
