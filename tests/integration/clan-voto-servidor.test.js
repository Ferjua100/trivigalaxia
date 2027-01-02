// La votación del escudo y el nombre (docs/CLAN.md §4): secreta, sin recuentos para nadie de la clase, y con el visto bueno del profe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { NAMES, SHIELDS } from '../../shared/clan.js';
import { createClan, fails, ok, setup } from '../clan-kit.js';
import { newStudent } from '../clases-kit.js';

const [S1, S2, S3, S4] = SHIELDS.map(({ id }) => id), [N1, N2, N3, N4] = NAMES.map(({ id }) => id);
const act = (profe, clase, body) => ok(profe.client.post(`/api/groups/${clase.id}/clan/vote`, body));
const count = (profe, clase) => ok(profe.client.get(`/api/groups/${clase.id}/clan/vote`));
const vote = (who, clase, shields, names) => ok(who.client.post(`/api/clan/${clase.id}/vote`, { shields, names }));
const ballots = (srv) => srv.db.prepare('SELECT COUNT(*) FROM clan_votes').pluck().get();

test('votar, cambiarlo, cerrar y dar el visto bueno; se borran las papeletas', async (t) => {
  const { srv, profe, clase, kids } = await setup(t, { n: 4 }), [ana, beto, carla, dani] = kids;
  await fails(ana.client.post(`/api/clan/${clase.id}/vote`, { shields: [S1], names: [] }), 409, 'vote_closed');
  const said = []; srv.services.clanChat.system = (groupId, what) => said.push(what);
  await act(profe, clase, { open: 'hand' });
  assert.deepEqual([(await ok(ana.client.get(`/api/clan/${clase.id}`))).vote, (await ok(ana.client.get('/api/me'))).notices.clans[0].dot], ['open', true]);
  assert.deepEqual(await vote(ana, clase, [S3], [N3]), { state: 'open', until: null, mine: { shields: [S3], names: [N3] } });
  assert.equal((await ok(ana.client.get('/api/me'))).notices.clans[0].dot, false);
  await vote(ana, clase, [S2, S1], [N2]); await vote(beto, clase, [S2], [N2, N1]); await vote(carla, clase, [S2, S1], [N2]); await vote(dani, clase, [S4], [N4]);
  assert.deepEqual(await count(profe, clase), { state: 'open', until: null, shields: [], names: [] }, 'abierta, ni el profe');
  const closed = await act(profe, clase, { close: true });
  assert.deepEqual(closed.shields, [{ id: S2, votes: 3 }, { id: S1, votes: 2 }, { id: S4, votes: 1 }]);
  assert.deepEqual(closed.names, [{ id: N2, votes: 3 }, { id: N1, votes: 1 }, { id: N4, votes: 1 }]);
  await fails(ana.client.post(`/api/clan/${clase.id}/vote`, { shields: [S1], names: [] }), 409, 'vote_closed');
  assert.deepEqual(Object.keys(await ok(ana.client.get(`/api/clan/${clase.id}/vote`))), ['state', 'until', 'mine'], 'a la clase, ningún recuento, tampoco cerrada');
  assert.equal((await act(profe, clase, { shield: S2, name: N2 })).state, 'none');
  assert.equal(ballots(srv), 0);
  const { clan } = await ok(ana.client.get(`/api/clan/${clase.id}`));
  assert.deepEqual([clan.shield, clan.name, clan.named], [S2, NAMES[1].name, true]);
  assert.deepEqual(said, [{ id: 'named', shield: S2, name: NAMES[1].name }]);
});

test('con menos de tres papeletas no se enseña el recuento, y las de quien ya no está no cuentan', async (t) => {
  const { srv, profe, clase, kids: [ana, beto, carla] } = await setup(t);
  await act(profe, clase, { open: 'hand' });
  for (const kid of [ana, beto, carla]) await vote(kid, clase, [S1], [N1]);
  await act(profe, clase, { close: true });
  assert.deepEqual((await count(profe, clase)).shields, [{ id: S1, votes: 3 }]);
  await ok(carla.client.delete(`/api/groups/mine/${clase.id}`));
  assert.deepEqual(await count(profe, clase), { state: 'closed', until: (await count(profe, clase)).until, shields: [], names: [] });
  await act(profe, clase, { open: 'hand' }); assert.equal(ballots(srv), 0, 'otra votación empieza de cero');
});

test('los tiempos: cinco minutos, hasta que acabe mañana y tres días; se cierra sola', async (t) => {
  const { srv, profe, clase, kids: [ana] } = await setup(t, { n: 1 });
  srv.setNow('2027-03-27T10:00:00Z');      // víspera del cambio de hora
  srv.db.prepare('UPDATE sessions SET expires_at = 9e15').run();
  const iso = async (open) => new Date((await act(profe, clase, { open })).until).toISOString();
  assert.equal(await iso('tomorrow'), '2027-03-28T22:00:00.000Z');
  assert.equal(await iso('days'), '2027-03-30T22:00:00.000Z');
  assert.match(await iso('five'), /^2027-03-27T10:05/);
  await vote(ana, clase, [S1], []);
  srv.advanceTime(5 * 60_000);
  assert.equal((await count(profe, clase)).state, 'closed');
  assert.equal((await ok(profe.client.get(`/api/groups/${clase.id}/clan`))).vote, 'closed');
  await fails(ana.client.post(`/api/clan/${clase.id}/vote`, { shields: [S2], names: [] }), 409, 'vote_closed');
});

test('lo que no vale: más de tres, repetidos, inventados; sin visto bueno, sin ser de la clase', async (t) => {
  const { profe, clase, kids: [ana] } = await setup(t, { n: 1 });
  await act(profe, clase, { open: 'hand' });
  for (const body of [{ shields: [S1, S2, S3, S4] }, { shields: [S1, S1] }, { names: ['Los Mejores'] }, { shields: ['estrella-noche'] }, { names: 'aurora' }]) await fails(ana.client.post(`/api/clan/${clase.id}/vote`, body), 400, 'validation');
  for (const body of [{}, { open: 'siempre' }, { shield: 'mio' }, { name: 'Los Mejores' }]) await fails(profe.client.post(`/api/groups/${clase.id}/clan/vote`, body), 400, 'validation');
});

test('sin el visto bueno no se vota, aunque la portada se vea', async (t) => {
  const { srv, profe, clase } = await setup(t, { n: 1 }), late = await newStudent(srv, clase);
  await act(profe, clase, { open: 'hand' });
  await fails(late.client.post(`/api/clan/${clase.id}/vote`, { shields: [S1], names: [] }), 403, 'clan_waiting');
  assert.equal((await ok(late.client.get(`/api/clan/${clase.id}`))).vote, 'open');
});

test('al preparar: votar ya, o ponerlos; y cambiarlos después, desde la pestaña', async (t) => {
  const { srv, profe, clase, kids } = await setup(t, { n: 2, clan: false });
  await fails(profe.client.post(`/api/groups/${clase.id}/clan`, { vote: 'nunca' }), 400, 'validation');
  const view = await createClan(profe, clase, kids, { vote: 'five', name: N1 });
  assert.deepEqual([view.vote, view.clan.name, view.energy, view.attention, view.unseenDays], ['open', NAMES[0].name, { percent: 0 }, 0, 0]);
  await vote(kids[0], clase, [S1], []);
  const after = await ok(profe.client.patch(`/api/groups/${clase.id}/clan`, { shield: S4 }));
  assert.deepEqual([after.vote, after.clan.shield, after.clan.name], ['none', S4, NAMES[0].name]);
  assert.equal(ballots(srv), 0);
});
