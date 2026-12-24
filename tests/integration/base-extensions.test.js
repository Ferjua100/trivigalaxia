// Comprueba el mecanismo con el que las demás áreas añaden servicios, rutas, oyentes, avisos de
// /api/me y módulos de tiempo real SIN tocar los archivos de la base.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { startCoreTestServer as startTestServer } from '../helpers.js';

// Dentro del proyecto para que los módulos puedan importar 'express' y se traten como ESM.
function makeExtensionDirs() {
  const root = mkdtempSync(join(import.meta.dirname, '..', 'fixtures', '.tmp-ext-'));
  for (const dir of ['services', 'routes', 'realtime']) mkdirSync(join(root, dir));
  writeFileSync(join(root, 'services', 'pet-shop.js'), `
    export default function createPetShop(ctx) {
      const state = { ready: false, purchases: 0 };
      ctx.services.events.on('purchase', (userId, data) => { state.purchases++; return { coins: 0, missions: [{ id: 'compra-' + data.id }] }; }, { name: 'petShop' });
      ctx.registry.addMeNotice('petShop', (user) => ({ pets: ctx.services.users.getData(user.id, 'pets', 0) }));
      ctx.registry.onClose(() => { state.closed = true; });
      return {
        state,
        init() { state.ready = Boolean(ctx.services.zzLast); },
        adopt(userId) {
          return ctx.tx(() => {
            ctx.services.wallet.spendCoins(userId, 100, 'pet');
            ctx.services.users.setData(userId, 'pets', ctx.services.users.getData(userId, 'pets', 0) + 1);
            const rewards = ctx.services.events.emit('purchase', userId, { kind: 'pet', id: 'gato', currency: 'coins', price: 100 });
            return { rewards, wallet: ctx.services.users.getWallet(userId) };
          });
        },
      };
    }`);
  writeFileSync(join(root, 'services', 'zz-last.js'), 'export default () => ({ name: "last" });');
  writeFileSync(join(root, 'services', 'helper-only.js'), 'export const util = 1;');
  writeFileSync(join(root, 'services', 'broken.js'), 'export default () => { throw new Error("servicio a medio escribir"); };');
  writeFileSync(join(root, 'routes', 'pets.js'), `
    import { Router } from 'express';
    export default function register(ctx) {
      const router = Router();
      router.post('/adopt', ctx.auth.requireAuth, (req, res) => res.json(ctx.services.petShop.adopt(req.user.id)));
      router.get('/public', (req, res) => res.json({ open: true }));
      return { path: '/pets', router };
    }`);
  writeFileSync(join(root, 'routes', 'flat.js'), `
    import { Router } from 'express';
    export default function register() {
      const router = Router();
      router.get('/flat-route', (req, res) => res.json({ flat: true }));
      return router;
    }`);
  writeFileSync(join(root, 'routes', 'bad-shape.js'), 'export default () => ({ nope: true });');
  writeFileSync(join(root, 'realtime', 'pets.js'), `
    export default function register(ctx) {
      ctx.gateway.on('pet_hello', (conn) => conn.send({ t: 'pet_hi', pets: ctx.services.users.getData(conn.userId, 'pets', 0) }));
    }`);
  return root;
}

test('servicios, rutas, oyentes, avisos y módulos de tiempo real se cargan solos', async (t) => {
  const root = makeExtensionDirs();
  const originalError = console.error;
  const logged = [];
  console.error = (...args) => logged.push(args.join(' '));
  const srv = await startTestServer({ config: { EXTRA_DIRS: { services: join(root, 'services'), routes: join(root, 'routes'), realtime: join(root, 'realtime') } } });
  console.error = originalError;
  t.after(async () => { await srv.close(); rmSync(root, { recursive: true, force: true }); });

  // Servicios: clave = nombre de archivo en camelCase; init() se llama cuando ya existen todos.
  assert.equal(typeof srv.services.petShop.adopt, 'function');
  assert.equal(srv.services.petShop.state.ready, true, 'init() ve los servicios cargados después');
  assert.deepEqual(srv.services.zzLast, { name: 'last' });
  assert.equal(srv.services.helperOnly, undefined, 'un módulo sin export default no es un servicio');
  assert.equal(srv.services.broken, undefined);
  // Lo que falla al cargar se omite (fuera de producción) y queda anotado.
  assert.deepEqual(srv.ctx.loader.errors.map((e) => [e.file, e.phase]), [['broken.js', 'registro'], ['bad-shape.js', 'registro']]);
  assert.equal(logged.length, 2);
  assert.match(logged[0], /broken\.js/);

  // Rutas: { path, router } y Router suelto.
  const { client, id } = await srv.registerUser();
  assert.deepEqual((await srv.client().get('/api/pets/public')).body, { open: true });
  assert.deepEqual((await srv.client().get('/api/flat-route')).body, { flat: true });
  assert.equal((await srv.client().post('/api/pets/adopt')).status, 401);
  const adopt = await client.post('/api/pets/adopt');
  assert.equal(adopt.status, 200);
  assert.deepEqual(adopt.body.rewards.missions, [{ id: 'compra-gato' }], 'lo que devuelve el oyente llega en rewards');
  assert.equal(adopt.body.wallet.coins, 50);
  const broke = await client.post('/api/pets/adopt');
  assert.equal(broke.status, 400);
  assert.equal(broke.body.error.code, 'not_enough_coins');
  assert.equal(srv.services.petShop.state.purchases, 1);
  assert.equal(srv.services.users.getData(id, 'pets'), 1, 'la compra fallida no deja nada a medias');

  // Aviso de /api/me aportado por el servicio.
  assert.deepEqual((await client.get('/api/me')).body.notices, { chests: 0, levelNews: null, petShop: { pets: 1 } });

  // Módulo de tiempo real.
  const ws = await srv.connectWs({ client });
  ws.send({ t: 'pet_hello' });
  assert.deepEqual(await ws.waitFor('pet_hi'), { t: 'pet_hi', pets: 1 });

  // Las tareas de cierre registradas se ejecutan al cerrar.
  await srv.close();
  assert.equal(srv.services.petShop.state.closed, true);
});
