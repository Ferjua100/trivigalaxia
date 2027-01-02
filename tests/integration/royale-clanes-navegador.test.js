// Los clanes de Operation Royale en la pantalla, a la medida del portátil del cole (docs/ROYALE-EN-LINEA.md): sin ninguno, con uno, con dos, y lo que ve su profe.
// Con ROYALE_FOTOS=/carpeta deja allí una captura de cada paso.
import assert from 'node:assert/strict';
import test from 'node:test';
import { newClass } from '../deberes-kit.js';
import { OPTS, abrir } from '../navegador-kit.js';
import { arbol, conecta, contenido, hasta, servidorEnLinea } from '../royale-linea-kit.js';
import { MAZOS, conPartida } from '../royale-premios-kit.js';

const PORTATIL = { width: 1366, height: 657, serviceWorkers: 'block' };
async function entra(t, srv, quien) {
  const page = await abrir(t, srv, quien, 'robots.txt', PORTATIL);
  if (!page) return null;
  page.on('console', (m) => { if (m.type() === 'error') page.fallos.push(m.text()); });
  await page.context().addInitScript(() => { window.__royalePruebas = true; });
  await page.goto(`${srv.url}/#/juegos`); await page.waitForSelector('[data-id=torres]');
  for (let n = 0; n < 60 && !await page.locator('.royale__marco').count(); n++) {
    await page.locator('#overlay-root button').last().click({ timeout: 200 }).catch(() => {});
    await page.locator('[data-id=torres] :is(a, button)').first().click({ timeout: 300 }).catch(() => {});
  }
  await page.waitForFunction(() => document.querySelector('.royale__marco')?.contentWindow?.__MR?.router?.current, null, { timeout: 60_000 });
  const marco = page.frames().find((f) => f !== page.mainFrame() && !f.isDetached());
  if (await marco.locator('.tuto-skip').count()) { await marco.locator('.tuto-skip').first().click(); await marco.locator('.modal').last().locator('button', { hasText: 'Saltar' }).last().click(); await marco.waitForFunction(() => window.__MR.tutorial.isDone()); }
  const foto = (nombre) => (process.env.ROYALE_FOTOS ? page.screenshot({ path: `${process.env.ROYALE_FOTOS}/${nombre}.png` }) : null);
  const dice = (texto) => hasta(async () => (await marco.locator('body').innerText()).includes(texto), `que diga «${texto}»`);
  return { page, marco, foto, dice, va: (pantalla, params) => marco.evaluate(([p, x]) => window.__MR.router.go(p, x), [pantalla, params]) };
}

test('sin clanes, el primero, el segundo y la guerra; todo cabe y nada habla de chat, de servidores ni de multiplicaciones', { ...OPTS, timeout: 110_000 }, async (t) => {
  const srv = await servidorEnLinea(t), { group, students } = await newClass(srv, { people: 2 }), ana = await entra(t, srv, students[0]); if (!ana) return;
  const textos = [], lee = async (nombre) => { await ana.foto(nombre); textos.push(await ana.marco.locator('.screen, body').last().innerText()); };
  await ana.va('clan'); await ana.dice('Todavía no hay clanes'); await lee('1-sin-clanes');
  await ana.marco.locator('button', { hasText: 'Crear clan' }).first().click(); await ana.marco.locator('.cl-name-input, #cl-name').first().fill('Los Cometas'); await lee('2-crear');
  assert.equal(await ana.marco.locator('.cl-desc-input').count(), 0, 'sin descripción escrita');
  await ana.marco.locator('button.cl-form-submit, button.cl-submit, .ol-actions button.btn-primary').last().click();
  await hasta(() => Object.keys(arbol(srv, group.id)?.clanMeta ?? {}).length === 1, 'que se cree'); await ana.dice('Los Cometas'); await lee('3-mi-clan');
  for (const pestana of ['Miembros', 'Guerra', 'Info']) { const b = ana.marco.locator('.cl-tabs button, [role=tab]', { hasText: pestana }).first(); if (await b.count()) { await b.click(); await ana.page.waitForTimeout(900); await lee(`4-${pestana.toLowerCase()}`); } }

  const leo = await conecta(srv, students[1]); leo.sesion.clans.setMe({ nick: leo.saludo.apodo, code: leo.saludo.codigo, tr: 0 }); await leo.sesion.clans.publishPlayer();
  const cid = await leo.sesion.clans.createClan({ name: 'Los Rayos', badge: 'b05', type: 'open', minTr: 0 }); if (await leo.sesion.clanWar.phase().canBattle) await leo.sesion.clanWar.enrol({ code: leo.saludo.codigo, cid });
  await ana.va('home'); await ana.va('clan', { tab: 'war' }); await ana.page.waitForTimeout(1500); await lee('5-guerra-con-dos');
  const todo = textos.join('\n');
  for (const no of [/\bchat/i, /firebase/i, /servidor de tu profe/i, /multiplicaci/i, /denunci/i, /\bde oro\b/i, /código de clase/i]) assert.doesNotMatch(todo, no);
  assert.ok(await ana.marco.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no se sale por los lados');
  assert.deepEqual(ana.page.fallos, []);
});

test('su profe: ve los clanes sin estar en ninguno, cambia un nombre y mueve a alguien', { ...OPTS, timeout: 110_000 }, async (t) => {
  const srv = await servidorEnLinea(t), { group, teacher, students } = await newClass(srv, { people: 5 }), juegan = [];
  for (const x of students) { const j = await conecta(srv, x); j.sesion.clans.setMe({ nick: j.saludo.apodo, code: j.saludo.codigo, tr: 0 }); await j.sesion.clans.publishPlayer(); juegan.push(j); }
  const nuevo = (j, name, badge) => j.sesion.clans.createClan({ name, badge, type: 'open', minTr: 0 }), A = await nuevo(juegan[0], 'Los Cometas', 'b01'), B = await nuevo(juegan[1], 'Los Rayos', 'b05'); await juegan[2].sesion.clans.joinClan(A);
  const profe = await entra(t, srv, teacher); if (!profe) return;
  await profe.va('clan'); await profe.dice('Los Cometas'.slice(0, 4)).catch(() => {}); await profe.marco.locator('.te-clan-item').first().waitFor(); await profe.foto('6-profe');
  await profe.marco.locator(`[data-clan="${A}"] .te-clan-nombre`).fill('Los Ases'); await profe.marco.locator(`[data-clan="${A}"] .te-clan-renombra`).click();
  await hasta(() => arbol(srv, group.id).clanMeta[A].name === 'Los Ases', 'el nombre nuevo');
  await profe.marco.locator(`[data-alumno="${students[3].id}"] select`).selectOption(B); await profe.page.waitForTimeout(400); assert.ok(!arbol(srv, group.id).playerClan[juegan[3].uid], 'con elegirlo no basta');
  await profe.marco.locator(`[data-alumno="${students[3].id}"] .te-clan-va`).click(); await hasta(() => arbol(srv, group.id).playerClan[juegan[3].uid] === B, 'que entre');
  await profe.marco.locator(`[data-alumno="${students[3].id}"]`).waitFor(); await profe.foto('7-profe-despues');
  assert.deepEqual(profe.page.fallos, []);
});

test('la invitan, la sala se cierra al buscar guerra y su profe la pasa a otro clan: todo se le dice', { ...OPTS, timeout: 110_000 }, async (t) => {
  const srv = await servidorEnLinea(t); while ([5, 6, 0].includes(new Date(srv.ctx.now()).getUTCDay())) srv.advanceTime(86_400_000);      // entre semana, que hay guerra
  const { group, teacher, students } = await newClass(srv, { people: 3 }); conPartida(srv, students[0], (save) => { save.clanWar = { decks: [MAZOS[0], [], [], []] }; });
  const ana = await entra(t, srv, students[0]); if (!ana) return; const otros = await Promise.all(students.slice(1).map((x) => conecta(srv, x))), uid = `u${students[0].id}`;
  for (const { sesion, saludo } of otros) { sesion.clans.setMe({ nick: saludo.apodo, code: saludo.codigo, tr: 0 }); await sesion.clans.publishPlayer(); }
  const [A, B] = await Promise.all(otros.map(({ sesion }, i) => sesion.clans.createClan({ name: ['Los Rayos del Sol', 'Los Ases'][i].slice(0, 16), badge: 'b05', type: 'open', minTr: 0 })));
  // En la sala, sin haber abierto «Clan» nunca: ya se la puede invitar, y se le nota
  await ana.va('online'); await ana.dice('3.º B'); await hasta(() => arbol(srv, group.id).players?.[uid], 'que se la pueda invitar');
  assert.deepEqual((await otros[0].sesion.clans.listInvitablePlayers()).map((p) => p.uid), [uid]);
  await otros[0].sesion.clans.invite(A, uid); await ana.marco.locator('[data-hub=clan] .ol-hub-badge, [data-hub=clan] .ol-hub-dot').waitFor(); await ana.foto('8-aviso-en-online');
  await ana.va('clan'); const nombre = ana.marco.locator('.cl-invite-text b'); await nombre.waitFor(); await ana.foto('9-invitacion');
  assert.ok(await nombre.evaluate((b) => b.scrollWidth <= b.clientWidth + 1), 'el nombre del clan, entero'); await ana.marco.locator('.cl-inv-accept').click(); await ana.dice('Bienvenido');
  await teacher.client.put(`/api/royale/linea/${group.id}`, { cerrada: true });
  await ana.marco.evaluate(([deck, cid, code]) => window.__MR.router.go('online', { direct: { kind: 'war', origin: 'clan', deck, cid, code } }), [0, A, otros[0].saludo.codigo]);
  await ana.dice('Tu profe ha cerrado la sala'); await ana.foto('10-guerra-cerrada'); assert.doesNotMatch(await ana.marco.locator('body').innerText(), /PERMISSION|denied/i);
  await teacher.client.put(`/api/royale/linea/${group.id}`, { cerrada: false });
  await ana.va('clan'); await ana.dice('Miembros'); assert.equal((await teacher.client.put(`/api/royale/clanes/${group.id}/alumnos/${students[0].id}`, { clan: B })).status, 200);
  await ana.dice('Tu profe te ha pasado al clan «Los Ases»'); await ana.page.waitForTimeout(2000); await ana.foto('11-pasada'); await ana.dice('Los Ases'); assert.equal(await ana.marco.evaluate(() => document.querySelector('.cl-root').dataset.clState), 'clan');
  assert.deepEqual(ana.page.fallos, []);
});

test('donar desde la pantalla: la copia pasa a la partida del otro y las monedas las da el servidor', { ...OPTS, timeout: 110_000 }, async (t) => {
  const srv = await servidorEnLinea(t), { students: [ana, leo] } = await newClass(srv, { people: 2 }), carta = contenido.cards.find((c) => c.rarity === 'common' && !c.token).id;
  for (const { id } of [ana, leo]) {
    const save = srv.services.royale.motor().nueva(srv.ctx.now()); save.cards[carta] = { level: 1, shards: 5, obtainedAt: 1, skin: null };
    srv.db.prepare("INSERT INTO royale_saves (user_id, rev, writer, seq, version, save, updated_at) VALUES (?, 1, 'aaaaaaaaaaaaaaaa', 1, ?, ?, 1)").run(id, save.schemaVersion, JSON.stringify(save));
  }
  const copias = ({ id }) => JSON.parse(srv.db.prepare('SELECT save FROM royale_saves WHERE user_id = ?').pluck().get(id)).cards[carta].shards;
  const j = await conecta(srv, leo), { clans } = j.sesion; clans.setMe({ nick: j.saludo.apodo, code: j.saludo.codigo, tr: 0 }); await clans.publishPlayer();
  const cid = await clans.createClan({ name: 'Los Rayos', badge: 'b05', type: 'open', minTr: 0 }); await clans.requestCard(cid, carta);
  const suya = await entra(t, srv, ana); if (!suya) return;
  await suya.va('clan'); await suya.marco.locator('button', { hasText: 'Unirse' }).first().click(); await suya.marco.locator('.cl-donate').waitFor({ timeout: 10_000 }).catch(async (e) => { await suya.foto('8-antes'); throw e; });
  const monedas = srv.services.wallet.balance(ana.id).coins;
  await suya.marco.locator('button', { hasText: 'Donar (tienes' }).first().click();
  await hasta(() => copias(ana) === 4 && copias(leo) === 6, 'que la carta cambie de mano', 15_000); await suya.foto('8-donar');
  await hasta(async () => { await suya.marco.evaluate(() => window.__MR.store.saveNow?.()); return srv.services.wallet.balance(ana.id).coins > monedas; }, 'su moneda', 40_000);
  assert.equal(copias(ana), 4); assert.equal(copias(leo), 6); assert.equal(await suya.marco.evaluate((c) => window.__MR.store.get().cards[c].shards, carta), 4, 'y en su pantalla, lo mismo');
  assert.deepEqual(suya.page.fallos, []);
});
