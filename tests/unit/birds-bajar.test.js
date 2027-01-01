// Bajar sin quedarse colgado (shared/birds/bajar.js, docs/BIRDS.md §5), con los tiempos encogidos.
import assert from 'node:assert/strict';
import test from 'node:test';
import { bajador } from '../../shared/birds/bajar.js';

const tiempos = { corte: [60, 80, 100], enFila: 250, espera: [10, 20, 30], veces: 3, suelto: 150, caido: 600, pulso: 50 }, holgados = { ...tiempos, corte: [200, 220, 240], enFila: 1000 }, duerme = (ms) => new Promise((r) => { setTimeout(r, ms); });
/** Una red de mentira: `hace(url, vez)` → 'cuelga' | un número (lo que contesta) | { trozos, cada } | undefined, bien. */
function red(t, hace) {
  const pedidas = [], de = globalThis.fetch; t.after(() => { globalThis.fetch = de; }); let activas = 0, tope = 0;
  globalThis.fetch = async (url, { signal, cache }) => {
    pedidas.push({ url, cache }); activas++; tope = Math.max(tope, activas); const fin = () => { activas--; };
    const que = hace(url, pedidas.filter((p) => p.url === url).length);
    if (que === 'cuelga') return new Promise((_, mal) => { signal.addEventListener('abort', () => { fin(); mal(signal.reason); }); });
    if (typeof que === 'number') { fin(); return new Response('', { status: que }); }
    const { trozos = 1, cada = 0 } = que ?? {};
    return new Response(new ReadableStream({ async start(c) { signal.addEventListener('abort', () => c.error(signal.reason)); for (let i = 0; i < trozos; i++) { await duerme(cada); c.enqueue(new Uint8Array(10)); } fin(); c.close(); } }));
  };
  return { pedidas, get tope() { return tope; }, veces: (u) => pedidas.filter((p) => p.url === u).length };
}

test('lo colgado se corta y se repite sin mirar la caché; lo lento que avanza no se corta', async (t) => {
  const r = red(t, (u, n) => (u === 'a' && n < 3 ? 'cuelga' : u === 'b' ? { trozos: 30, cada: 10 } : null)), baja = bajador({ tiempos: holgados, vive: async () => true });
  const [a, b] = await Promise.all([baja('a'), baja('b')]);
  assert.equal(a.size, 10); assert.equal(b.size, 300); assert.equal(r.veces('b'), 1);
  assert.deepEqual(r.pedidas.filter((p) => p.url === 'a').map((p) => p.cache), ['default', 'reload', 'reload']);
});

test('con el servidor en marcha se deja pronto; reiniciándose se aguanta, y si no ha llegado nunca nada, siempre', async (t) => {
  let vivo = true; red(t, (u) => (u === 'bien' ? null : u === 'falta' ? 404 : vivo ? null : 502));
  const baja = bajador({ tiempos, vive: async () => vivo }), t0 = Date.now();
  await assert.rejects(baja('falta'), { status: 404 }); assert.ok(Date.now() - t0 >= 150 && Date.now() - t0 < 500);
  await baja('bien'); vivo = false;
  const luego = baja('x'); setTimeout(() => { vivo = true; }, 400); assert.equal((await luego).size, 10, 'ha vuelto');
  vivo = false; const t1 = Date.now(); await assert.rejects(baja('y'), { status: 502 }); assert.ok(Date.now() - t1 >= 600, 'se ha esperado al servidor');
  const deja = new AbortController(), nunca = bajador({ tiempos, vive: async () => false }); assert.equal(await Promise.race([nunca('z', { signal: deja.signal }).then(() => 'llega', () => 'falla'), duerme(1000).then(() => 'sigue')]), 'sigue'); deja.abort();
});

test('un archivo que llega roto se repite; lo anulado se deja y no ocupa sitio; primero lo que corre prisa', async (t) => {
  let n = 0; const r = red(t, (u) => (u === 'nunca' ? 'cuelga' : { cada: 20 })), baja = bajador({ tiempos, aLaVez: () => 1, vive: async () => true });
  assert.equal(await baja('roto', { lee: () => { if (++n < 3) throw new Error('a medias'); return 'bueno'; } }), 'bueno');
  const deja = new AbortController(), a = baja('nunca', { signal: deja.signal }), esperando = baja('tampoco', { signal: deja.signal }), orden = [];
  const otras = [baja('luego', { prisa: () => 0 }).then(() => orden.push('luego')), baja('antes', { prisa: () => 1 }).then(() => orden.push('antes'))];
  deja.abort(new Error('fuera')); await assert.rejects(a, /fuera/); await assert.rejects(esperando, /fuera/); await Promise.all(otras);
  assert.deepEqual(orden, ['antes', 'luego']); assert.equal(r.veces('tampoco'), 0); assert.equal(r.tope, 1);
});

test('si su hueco ya se está viendo, no espera al servidor', async (t) => {
  red(t, (u) => (u === 'bien' ? null : 502)); const baja = bajador({ tiempos, vive: async () => false }); await baja('bien');
  const t0 = Date.now(); await assert.rejects(baja('x', { corre: () => true })); assert.ok(Date.now() - t0 < 300);
});

test('con la red lenta y los archivos en fila no se corta al que espera detrás; si no es eso, sí', async (t) => {
  // `b` no recibe nada hasta que acaba `a`, que tarda más que el plazo
  const r = red(t, (u, n) => (u === 'a' ? { trozos: 20, cada: 20 } : u === 'b' ? { cada: 350 } : u === 'largo' ? { trozos: 125, cada: 20 } : n === 1 ? 'cuelga' : null)), baja = bajador({ tiempos: holgados, vive: async () => true });
  await Promise.all([baja('a'), baja('b')]); assert.equal(r.veces('b'), 1);
  const t0 = Date.now(), largo = baja('largo'); await baja('colgado'); assert.ok(Date.now() - t0 < 2000, 'aunque lleguen otras'); await largo;
});

test('en cuanto el servidor vuelve, lo que esperaba para repetirse no espera más', async (t) => {
  let vivo = true; red(t, (u) => (vivo ? null : 502)); const baja = bajador({ tiempos: { ...tiempos, espera: [10, 4000] }, vive: async () => vivo }); await baja('bien'); vivo = false;
  const t0 = Date.now(), dos = [baja('x'), baja('y')]; await duerme(150); vivo = true; await baja('otra'); await Promise.all(dos); assert.ok(Date.now() - t0 < 2000);
});
