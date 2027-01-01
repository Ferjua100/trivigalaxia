// Bajar sin quedarse colgado (shared/birds/bajar.js, docs/BIRDS.md §5), con los tiempos encogidos.
import assert from 'node:assert/strict';
import test from 'node:test';
import { bajador } from '../../shared/birds/bajar.js';

const tiempos = { corte: [60, 80, 100], espera: [10, 20, 30], veces: 3, suelto: 150, caido: 600, pulso: 50 }, duerme = (ms) => new Promise((r) => { setTimeout(r, ms); });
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
  const r = red(t, (u, n) => (u === 'a' && n < 3 ? 'cuelga' : u === 'b' ? { trozos: 10, cada: 30 } : null)), baja = bajador({ tiempos, vive: async () => true });
  const [a, b] = await Promise.all([baja('a'), baja('b')]);
  assert.equal(a.size, 10); assert.equal(b.size, 100); assert.equal(r.veces('b'), 1);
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
