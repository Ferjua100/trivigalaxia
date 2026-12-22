// Actualizar un servidor que ya tiene datos (docs/CONTROL.md §1.3 y §3): alumnos con paquetes de cuando los hacía cualquiera.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startTestServer } from '../helpers.js';
import { fails, ok } from '../solo-kit.js';
import { customQuestions, newPack, setStore, startWith } from '../paquetes-kit.js';

test('al actualizar, los paquetes de alumnos se conservan sin poder jugarse, y los de profes siguen listos para la tienda', async (t) => {
  const dataDir = mkdtempSync(join(tmpdir(), 'tg-antiguo-'));
  t.after(() => rmSync(dataDir, { recursive: true, force: true }));
  const first = await startTestServer({ config: { DATA_DIR: dataDir } });
  let closed = false;
  t.after(() => (closed ? null : first.close()));
  const [teacher, pupil] = [await first.registerUser({ teacher: true }), await first.registerUser({ teacher: true })];
  const [his, old] = [await newPack(teacher), await newPack(pupil, { name: 'Mis dinosaurios', questions: customQuestions(12, { label: 'dinosaurio' }) })];
  first.services.users.setTeacher(pupil.id, false);
  // La base, como estaba antes de la migración 440.
  first.db.exec(`DROP TABLE owned_custom_packs; DROP TABLE teacher_gifts; DROP INDEX idx_custom_packs_store;
    ALTER TABLE custom_packs DROP COLUMN store_price; ALTER TABLE custom_packs DROP COLUMN store_on; ALTER TABLE custom_packs DROP COLUMN store_since;`);
  const table = first.db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE '%migrations%'").get().name;
  assert.equal(first.db.prepare(`DELETE FROM "${table}" WHERE name LIKE '440%'`).run().changes, 1);
  await first.close();
  closed = true;

  const srv = await startTestServer({ config: { DATA_DIR: dataDir } });
  t.after(() => srv.close());
  assert.deepEqual(srv.ctx.loader.errors, []);
  const [kid, profe] = [{ client: await srv.login(pupil.username) }, { client: await srv.login(teacher.username) }];
  const { packs, canEdit } = await ok(kid.client.get('/api/custom-packs'));
  assert.deepEqual([canEdit, packs.map((p) => [p.name, p.questionCount, p.playable, p.store.on])], [false, [['Mis dinosaurios', 12, false, false]]]);
  assert.equal((await ok(kid.client.get(`/api/custom-packs/${old.id}`))).pack.questions.length, 12);
  assert.equal((await fails(kid.client.post('/api/games', { mode: 'classic', packIds: [old.packId] }), 403, 'locked')).details.reason, 'teacher_only');
  await fails(kid.client.patch(`/api/custom-packs/${old.id}`, { name: 'Otro' }), 403, 'teacher_required');
  assert.deepEqual((await ok(kid.client.get('/api/shop'))).teacherPacks, [], 'nada se pone a la venta solo');
  assert.equal((await ok(kid.client.get('/api/me'))).notices.gifts.length, 0);

  const store = (await setStore(profe, his, { on: true })).store;
  assert.deepEqual([store.on, store.price], [true, 500]);
  assert.equal((await ok(kid.client.get('/api/shop'))).teacherPacks.length, 1);
  await startWith(profe, { mode: 'classic', packIds: [his.packId] });
  await ok(kid.client.delete(`/api/custom-packs/${old.id}`));
});
