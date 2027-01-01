// Operation Royale en línea, con la web entera: quién entra y con qué nombre, qué pasa al cambiarle de clase o quitarle el permiso, y qué ve y qué puede su profe (docs/ROYALE-EN-LINEA.md §6).
import assert from 'node:assert/strict';
import test from 'node:test';
import { en, partes } from '../../shared/royale/arbol.js';
import { codigoDeClase, uidDe } from '../../shared/royale/linea.js';
import { addStudent, newClass } from '../deberes-kit.js';
import { arbol, conecta, espera, hasta, juegan, servidorEnLinea } from '../royale-linea-kit.js';

const LARGA = { timeout: 110_000 };
const COLAS = ['queue', 'draftQueue', 'leagueQueue', 'warQueue', 'eventQueue', 'duoSolo', 'duoInvites', 'duoMates', 'duoTeams', 'challenges', 'leagueChallenges'];
const niega = (promesa, que) => assert.rejects(promesa, (error) => error.code === 'PERMISSION_DENIED' || assert.fail(`${que}: ${error.message}`), que);
const noEntra = async (srv, cuenta, motivo, opciones) => assert.rejects(conecta(srv, cuenta, { ...opciones, entra: false }), (error) => { assert.equal(error.cause?.code, `royale/${motivo}`); return true; });
const pone = ({ fb }, ruta, valor) => fb.sdk.set(fb.ref(ruta), valor);
const mira = (srv, groupId, ruta) => en(arbol(srv, groupId), partes(ruta)) ?? null;
const aula = (srv, groupId) => srv.services.royaleLinea.aulas.get(groupId);
/** Cómo ve su clase un profe desde la Zona del profesor. */
const ve = async ({ client }, id) => (await client.get('/api/royale/linea')).body.clases.find((clase) => clase.id === id);

test('dos que recortados se llaman igual se distinguen, y nadie cambia de nombre con el juego abierto', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), A = await newClass(srv, { people: 0 }), cuentas = [];
  for (const username of ['Capitana_Azul_1', 'Capitana_Azul_2', '___']) cuentas.push(await addStudent(srv, A, null, await srv.registerUser({ username })));
  const [una, dos, tres] = [await conecta(srv, cuentas[0]), await conecta(srv, cuentas[1]), await conecta(srv, cuentas[2])];
  assert.deepEqual([una, dos, tres].map(({ saludo }) => saludo.apodo), ['Capitana Azu', 'Capitana A 2', 'Alumno 1']);
  // Le cambian el nombre y la otra se va de la clase: quien está dentro sigue escribiendo con el que tenía
  srv.db.prepare('UPDATE users SET username = ? WHERE id = ?').run('Rayo', cuentas[1].id);
  await A.teacher.client.delete(`/api/groups/${A.group.id}/members/${cuentas[0].id}`);
  aula(srv, A.group.id).olvidaApodos();
  await pone(dos, `presence/${dos.saludo.codigo}/${dos.uid}/nick`, 'Capitana A 2');
  await niega(pone(dos, `presence/${dos.saludo.codigo}/${dos.uid}/nick`, 'Alumno 1'), 'el nombre de otro');
});

test('con dos clases se elige, y quien entra en otra a mitad de partida sigue en la suya y no mezcla a nadie', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), A = await newClass(srv, { people: 2 }), B = await newClass(srv, { people: 1, name: '5.º C' }), [ana, leo] = A.students;
  const jAna = await conecta(srv, ana), jLeo = await conecta(srv, leo), jOtra = await conecta(srv, B.students[0]), batalla = await juegan(srv, jAna, jLeo);
  await batalla.hasta(60);
  await addStudent(srv, B, null, leo);
  // vuelve de un corte diciendo en cuál estaba, que es lo que hace casa/juego/enlinea.js al entrar
  jLeo.fb.db.clase = jLeo.saludo.clase.id; jLeo.corta();
  await batalla.hasta(Math.max(...batalla.ticks()) + 90); assert.equal(jLeo.fb.db.saludo.clase.id, A.group.id);
  batalla.para();
  let nombres = []; jOtra.sesion.watchClassmates((lista) => { nombres = lista.map(({ uid }) => uid); }); await espera(300);
  assert.ok(!nombres.includes(jLeo.uid) && !nombres.includes(jAna.uid), 'los de la otra clase no le ven');
  await noEntra(srv, leo, 'elige'); await noEntra(srv, leo, 'elige', { clase: 9999 });
  assert.equal((await conecta(srv, ana, { clase: B.group.id, entra: false })).saludo.clase.id, A.group.id, 'ana solo tiene una: pida la que pida, entra en la suya');
  const leoEnB = await conecta(srv, leo, { clase: B.group.id }); assert.equal(leoEnB.saludo.codigo, codigoDeClase(B.group.id));
  await hasta(() => nombres.includes(leoEnB.uid), 'que ahora sí le vean'); assert.equal(mira(srv, A.group.id, `presence/${jAna.saludo.codigo}/${jLeo.uid}`), null, 'y en la primera ya no está');
  await niega(pone(leoEnB, `queue/${jAna.saludo.codigo}/${leoEnB.uid}`, { at: 1 }), 'buscar en la otra');
});

test('onlinePermission: «solo con código» juega con su clase; «sin conexión», no, y si se lo quitan jugando acaba su batalla y sale', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), A = await newClass(srv, { people: 2 }), [ana, leo] = A.students;
  srv.services.users.setOnlinePermission(ana.id, 'private-only');
  const jugadores = [await conecta(srv, ana), await conecta(srv, leo)], batalla = await juegan(srv, ...jugadores); await batalla.hasta(60);
  srv.services.users.setOnlinePermission(ana.id, 'off'); aula(srv, A.group.id); await espera(1500);
  batalla.lados[1].red.driver.issue('surrender', {});
  const [suyo] = await batalla.acaba(); assert.equal(suyo.winner, batalla.lados[0].sala.mySide, 'la batalla termina como tiene que terminar');
  batalla.para(); jugadores[0].corta(); await espera(200);
  await noEntra(srv, ana, 'permiso');
});

test('si le sacan de la clase en plena batalla, pierde él, gana el otro y no vuelve a entrar', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), A = await newClass(srv, { people: 2 }), [ana, leo] = A.students, jugadores = [await conecta(srv, ana), await conecta(srv, leo)];
  const batalla = await juegan(srv, ...jugadores); await batalla.hasta(90);
  const r = await A.teacher.client.delete(`/api/groups/${A.group.id}/members/${ana.id}`); assert.ok(r.status < 300, `${r.status}`);
  const B = await hasta(() => { const una = aula(srv, A.group.id).arbitro.batalla(batalla.sala); return una?.fin ? una : null; }, 'que el servidor la dé por acabada', 100_000);
  assert.equal(B.fin.w, batalla.lados[1].sala.mySide, 'gana quien se queda');
  await noEntra(srv, ana, 'sin-clase');
  assert.ok(!JSON.stringify(mira(srv, A.group.id, 'presence') ?? {}).includes(uidDe(ana.id)));
});

test('un profe entra mirando: no sale en la sala ni en ninguna cola hasta que dice que juega, y nunca en la tabla', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), A = await newClass(srv, { people: 2 }), { id } = A.group, ana = await conecta(srv, A.students[0]), profe = await conecta(srv, A.teacher);
  const { codigo, apodo } = profe.saludo, { uid } = profe, { fb: deAna } = ana, fila = () => ({ nick: apodo, tr: 0, v: 'prueba', at: { '.sv': 'timestamp' } });
  let lista = []; ana.sesion.watchClassmates((gente) => { lista = gente.map((x) => x.uid); });
  await espera(300); assert.ok(!lista.includes(uid)); assert.equal(mira(srv, id, `presence/${codigo}/${uid}`), null);
  for (const cola of COLAS) await niega(pone(profe, `${cola}/${codigo}/${uid}`, fila()), cola);
  await niega(pone(profe, `leagueRank/${codigo}/1/${uid}`, { nick: apodo, pts: 9000 }), 'la tabla');
  await niega(pone(ana, `profeJuega/${codigo}/${ana.uid}`, true), 'una alumna no lo es'); await niega(pone(ana, `profeJuega/${codigo}/${uid}`, true), 'ni por él');
  await niega(deAna.sdk.get(deAna.ref(`profeJuega/${codigo}/${uid}`)), 'ni lo ve');

  await pone(profe, `profeJuega/${codigo}/${uid}`, true);
  await pone(profe, `presence/${codigo}/${uid}`, mira(srv, id, `presence/${codigo}/${ana.uid}`) && { ...mira(srv, id, `presence/${codigo}/${ana.uid}`), nick: apodo });
  await hasta(() => lista.includes(uid), 'que ahora le vean');
  const batalla = await juegan(srv, ana, profe); await batalla.hasta(30); batalla.para();
  await niega(pone(profe, `leagueRank/${codigo}/1/${uid}`, { nick: apodo, pts: 9000 }), 'la tabla, tampoco jugando');
  assert.equal(srv.services.royaleLinea.cuenta.esProfe(aula(srv, id), uid), true); assert.equal(srv.services.royaleLinea.cuenta.esProfe(aula(srv, id), ana.uid), false);
  // Con la clase vista desde su panel
  assert.deepEqual(await ve(A.teacher, id), { id, nombre: A.group.name, cerrada: false, curso: null, dentro: [{ apodo: ana.saludo.apodo, estado: 'jugando', con: [apodo] }] });
});

test('su profe cierra la sala y la abre: nadie busca ni entra, la batalla en marcha se acaba y no se reabre sola', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), A = await newClass(srv, { people: 3 }), { id } = A.group, { teacher } = A, [ana, leo, eva] = await Promise.all(A.students.map((x) => conecta(srv, x))), { codigo } = ana.saludo;
  const batalla = await juegan(srv, ana, leo); await batalla.hasta(60);
  const dentro = (await ve(teacher, id)).dentro, de = ({ saludo }) => dentro.find((x) => x.apodo === saludo.apodo);
  assert.equal(dentro.length, 3); assert.equal(de(ana).estado, 'jugando'); assert.deepEqual(de(ana).con, [leo.saludo.apodo]); assert.equal(de(eva).estado, 'sala');
  let cerrada; eva.fb.sdk.onValue(eva.fb.ref(`classes/${codigo}/meta/closed`), (foto) => { cerrada = foto.val(); });
  eva.sesion.findMatch('classic').catch(() => {}); await hasta(() => mira(srv, id, `queue/${codigo}`), 'que Eva busque');
  const r = await teacher.client.put(`/api/royale/linea/${id}`, { cerrada: true }); assert.equal(r.status, 200); assert.equal(r.body.cerrada, true);
  await hasta(() => cerrada === true, 'que se note en la pantalla de Eva'); assert.equal(mira(srv, id, `queue/${codigo}`), null, 'fuera de la cola');
  await niega(pone(eva, `queue/${codigo}/${eva.uid}`, { nick: eva.saludo.apodo, at: { '.sv': 'timestamp' } }), 'buscar con la sala cerrada');
  assert.equal((await eva.sesion.joinClass(codigo, { nick: eva.saludo.apodo })).closed, true);
  const tick = Math.max(...batalla.ticks()); await batalla.hasta(tick + 60);
  batalla.lados[0].red.driver.issue('surrender', {}); await batalla.acaba(); batalla.para();
  assert.equal((await ve(teacher, id)).cerrada, true);
  assert.equal((await teacher.client.put(`/api/royale/linea/${id}`, { cerrada: false })).body.cerrada, false);
  await hasta(() => cerrada === false, 'que se abra'); assert.equal((await eva.sesion.joinClass(codigo, { nick: eva.saludo.apodo })).ok, true);
});

test('cerrada se queda cerrada aunque no haya nadie, y se sabe sin abrir el aula', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), A = await newClass(srv, { people: 1 }), { id } = A.group, linea = srv.services.royaleLinea;
  assert.deepEqual(await ve(A.teacher, id), { id, nombre: A.group.name, cerrada: false, curso: null, dentro: [] }); assert.equal(linea.aulas.size, 0, 'mirar no abre nada');
  await A.teacher.client.put(`/api/royale/linea/${id}`, { cerrada: true });
  assert.equal((await ve(A.teacher, id)).cerrada, true);
  const ana = await conecta(srv, A.students[0], { entra: false }); assert.equal((await ana.sesion.joinClass(ana.saludo.codigo, { nick: ana.saludo.apodo })).closed, true, 'al abrirse de nuevo no se olvida');
});

test('la ruta es solo para profes y solo de sus clases', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), A = await newClass(srv, { people: 1 }), B = await newClass(srv, { people: 1, name: '6.º B' }), [ana] = A.students;
  assert.equal((await ana.client.get('/api/royale/linea')).status, 403); assert.equal((await ana.client.put(`/api/royale/linea/${A.group.id}`, { cerrada: true })).status, 403);
  assert.deepEqual((await A.teacher.client.get('/api/royale/linea')).body.clases.map(({ id }) => id), [A.group.id]);
  assert.equal((await A.teacher.client.put(`/api/royale/linea/${B.group.id}`, { cerrada: true })).status, 404);
  assert.equal((await A.teacher.client.put(`/api/royale/linea/${A.group.id}`, { cerrada: 'si' })).status, 400);
  assert.equal((await A.teacher.client.post(`/api/royale/linea/${B.group.id}/curso`, {})).status, 404);
  srv.ctx.config.ROYALE_LINEA = false;
  assert.deepEqual((await A.teacher.client.get('/api/royale/linea')).body, { abierto: false, cursoNuevo: false, clases: [] });
  assert.equal((await A.teacher.client.put(`/api/royale/linea/${A.group.id}`, { cerrada: true })).status, 404);
});

test('un profe sin clase no entra, aunque esté apuntado en la de otro', LARGA, async (t) => {
  const srv = await servidorEnLinea(t), sin = await srv.registerUser({ teacher: true }); await noEntra(srv, sin, 'sin-clase');
  assert.deepEqual((await sin.client.get('/api/royale/linea')).body.clases, []);
  const A = await newClass(srv, { people: 1 }); await addStudent(srv, A, null, sin); await noEntra(srv, sin, 'sin-clase', { clase: A.group.id });
});
