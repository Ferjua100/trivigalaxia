// Clásicos y el ajedrez: volver siempre al mismo sitio, sin dar vueltas y sin dejar una partida sin preguntar; e invitar a un amigo sin buscar el botón,
// con dos cuentas en dos navegadores (docs/CLASICOS.md §2.6 y §7). Pide Playwright; sin él se salta. Con FOTOS=carpeta, deja lo que se ve.
import test from 'node:test';
import assert from 'node:assert/strict';
import { startTableServer } from '../mesas-kit.js';
import { TEST_PACKS } from '../tablero-kit.js';
import { abrir, OPTS } from '../navegador-kit.js';

const PHONE = { width: 360, height: 640, hasTouch: true, isMobile: true, serviceWorkers: 'block' }, PC = { width: 1366, height: 768, serviceWorkers: 'block' };
const FLAGS = { tutorialDone: true, onlineIntroSeen: true, classicsCardsSeen: true, classicsCalcSeen: true };

async function monta(t, names, { flags = FLAGS, timings = {}, friends = true } = {}) {
  const srv = await startTableServer({ classics: 'real', timings, packs: TEST_PACKS, crosswords: true, ...(process.env.PUERTO && { config: { PORT: Number(process.env.PUERTO) } }) });
  t.after(() => srv.close());
  const who = [];
  for (const username of names) { const one = await srv.registerUser({ username }); srv.db.prepare('UPDATE users SET flags = ? WHERE id = ?').run(JSON.stringify(flags), one.id); who.push(one); }
  if (friends) for (const one of who.slice(1)) srv.befriend(who[0], one);
  const open = async (i, ruta, size = PHONE) => {
    const p = await abrir(t, srv, who[i], ruta, size); if (!p) return null;
    p.setDefaultTimeout(15_000);
    await p.addInitScript((id) => { try { localStorage.setItem('tg:ajedrez:sabe', JSON.stringify({ [id]: 1 })); } catch { /* about:blank */ } }, who[i].id);
    p.en = (hash) => p.waitForFunction((h) => location.hash.split('?')[0] === h && document.querySelector('#view > *') && !document.querySelector('#view[aria-busy]'), hash, { timeout: 15_000 }).catch(async () => assert.fail(`en ${await p.evaluate(() => location.hash)}, y tenía que estar en ${hash}`)).then(() => p.waitForTimeout(450));
    p.ir = (hash) => p.evaluate((h) => { location.hash = h; }, hash).then(() => p.en(hash));
    p.directo = async (hash) => { await p.goto('about:blank'); await p.goto(`${srv.url}/${hash}`); await p.en(hash.split('?')[0]); };
    p.toca = (sel) => p.locator(sel).first().click();
    p.foto = async (name) => { if (process.env.FOTOS) await p.screenshot({ path: `${process.env.FOTOS}/${name}.png` }); };
    /** Se ve entero sin mover la pantalla, y lo que se toca en su centro es suyo. */
    p.sinBajar = (sel) => p.evaluate((s) => { const el = document.querySelector(s), r = el?.getBoundingClientRect(); return Boolean(r?.width) && scrollY === 0 && r.top >= 0 && r.bottom <= innerHeight && el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); }, sel);
    return p;
  };
  return { srv, who, open };
}
const code = (p) => p.evaluate(() => location.hash.match(/mesa\/(\w+)/)?.[1]);
const listo = (pages) => { for (const p of pages) assert.deepEqual(p.fallos, []); };
/** En la espera, el botón de invitar y el código se ven sin bajar en cualquier aparato y también con la letra grande. */
async function aLaVista(p) {
  for (const [width, height, look] of [[360, 640], [360, 640, 'large-text'], [390, 844], [844, 390], [844, 390, 'large-text'], [667, 375], [820, 1180], [1366, 768]]) {
    await p.setViewportSize({ width, height }); await p.evaluate((l) => { document.documentElement.classList.toggle('large-text', Boolean(l)); scrollTo(0, 0); }, look); await p.waitForTimeout(200);
    for (const sel of ['[data-act=invitar]', '.cla-letras']) assert.equal(await p.sinBajar(`.cla-espera ${sel}`), true, `${sel} a ${width}×${height} ${look ?? ''}`);
  }
  await p.setViewportSize({ width: PHONE.width, height: PHONE.height }); await p.waitForTimeout(200);
}

const PLACES = [['#/ajedrez', '#/clasicos'], ['#/clasicos/mias', '#/clasicos'], ['#/clasicos/cartas/crear', '#/clasicos'], ['#/clasicos/cartas/rapida', '#/clasicos'], ['#/clasicos/ajedrez/crear', '#/ajedrez'], ['#/clasicos/ajedrez/rapida', '#/ajedrez'],
  ['#/ajedrez/aprender', '#/ajedrez'], ['#/ajedrez/leccion/peon', '#/ajedrez/aprender'], ['#/ajedrez/retos/mate', '#/ajedrez/aprender'], ['#/ajedrez/diploma', '#/ajedrez/aprender'], ['#/clasicos/mesa/ZZZZZ', '#/clasicos']];

test('volver, entrando por un enlace: cada pantalla va siempre a su sitio con su botón', OPTS, async (t) => {
  const { open } = await monta(t, ['Nora']), p = await open(0, '#/juegos'); if (!p) return;
  for (const [from, to] of PLACES) { await p.directo(from); await p.toca('[data-act=volver], [data-act=inicio]'); await p.en(to); }
  listo([p]);
});

test('volver, entrando por su menú: con Escape, al mismo sitio, y el «atrás» del navegador no la abre otra vez', OPTS, async (t) => {
  const { open } = await monta(t, ['Nora']), p = await open(0, '#/tienda'); if (!p) return;
  await p.directo('#/tienda');
  for (const [from, to] of [...PLACES.slice(0, -1), ['#/ajedrez/repasar/nada', '#/clasicos/mias']]) {
    await p.ir(to); await p.ir(from); await p.evaluate(() => document.activeElement?.blur()); await p.keyboard.press('Escape'); await p.en(to);
    await p.goBack(); await p.en('#/tienda');
  }
  listo([p]);
});

test('el menú del ajedrez y el de Clásicos dicen a dónde se vuelve, sin bajar, y desde lo más hondo se sube sin dar vueltas', OPTS, async (t) => {
  const { open } = await monta(t, ['Nora']), p = await open(0, '#/juegos'); if (!p) return;
  await p.en('#/juegos'); await p.ir('#/clasicos'); await p.toca('[data-act=ajedrez]'); await p.en('#/ajedrez');
  assert.equal(await p.sinBajar('.cla-atras'), true, 'en el menú del ajedrez se ve sin bajar'); assert.match(await p.locator('.cla-atras').innerText(), /Juegos clásicos/); await p.foto('ajedrez-menu');
  await p.toca('.cla-atras'); await p.en('#/clasicos'); await p.evaluate(() => scrollTo(0, 0));
  assert.equal(await p.sinBajar('.cla-atras'), true); assert.match(await p.locator('.cla-atras').innerText(), /Cambiar de juego/); await p.foto('clasicos-menu');
  await p.goBack(); await p.en('#/juegos');

  // subiendo a golpe de volver se acaba en los juegos clásicos, sin dar vueltas
  await p.directo('#/ajedrez/leccion/peon');
  for (const next of ['#/ajedrez/aprender', '#/ajedrez', '#/clasicos', '#/juegos']) { await p.toca('[data-act=volver]'); await p.en(next); }
  // y aunque se recargue a mitad: atrás, otra pantalla, y al volver no queda repetida la de antes
  await p.directo('#/juegos'); await p.ir('#/clasicos'); await p.ir('#/ajedrez'); await p.reload(); await p.en('#/ajedrez'); await p.goBack(); await p.en('#/clasicos');
  await p.ir('#/clasicos/mias'); await p.toca('[data-act=volver]'); await p.en('#/clasicos'); await p.goBack(); await p.en('#/juegos');
  listo([p]);
});

test('volver de la sala: sin nadie se sale; con alguien o a media partida se pregunta; y el «atrás» no vuelve a entrar', OPTS, async (t) => {
  const { srv, open } = await monta(t, ['Nora', 'Leo']), p = await open(0, '#/clasicos', PC); if (!p) return;
  const l = await open(1, '#/tienda');
  for (const [crear, casa] of [['#/clasicos/cartas/crear', '#/clasicos'], ['#/clasicos/ajedrez/crear', '#/ajedrez']]) {
    await p.directo('#/clasicos'); if (casa !== '#/clasicos') await p.ir(casa);
    await p.ir(crear); await p.toca('.cla-pie [data-act=crear]'); await p.locator('.cla-espera').waitFor(); await p.waitForTimeout(400);
    const sala = await code(p), hash = `#/clasicos/mesa/${sala}`;
    await p.keyboard.press('Escape'); await p.en(casa); assert.equal(srv.room(sala), undefined, 'sin nadie más, la sala se cierra');
    await p.goBack(); await p.en(crear); await p.toca('.cla-pie [data-act=crear]'); await p.locator('.cla-espera').waitFor(); await p.waitForTimeout(400);
    // por el código entra Leo: ahora se pregunta, también con el atrás del navegador
    const otra = await code(p); assert.notEqual(`#/clasicos/mesa/${otra}`, hash);
    await l.ir(`#/unirse/${otra}`); await l.locator('.btn', { hasText: 'Sentarme' }).click(); await l.locator('.cla-espera').waitFor();
    await p.waitForFunction(() => document.querySelectorAll('.cla-silla[data-id], .es-silla[data-id]:not([data-id=""])').length === 2);
    await p.goBack(); await p.locator('.modal', { hasText: '¿Salir de la sala?' }).waitFor(); await p.locator('.modal .btn', { hasText: 'Quedarme' }).click(); await p.en(`#/clasicos/mesa/${otra}`);
    // Leo, que ha venido por el código, sale al menú de su juego
    await l.toca('[data-act=volver]'); await l.locator('.modal .btn', { hasText: 'Salir' }).click(); await l.en(casa); await p.waitForTimeout(300);
    await p.toca('[data-act=volver]'); await p.en(casa);
  }
  listo([p, l]);
});

test('invitar a un amigo desde crear partida: la sala y la ventana, de una vez; llega esté donde esté y, al aceptar, entra', OPTS, async (t) => {
  const { srv, open } = await monta(t, ['Nora', 'Leo', 'Vega']), p = await open(0, '#/clasicos/cartas/crear'); if (!p) return;
  const l = await open(1, '#/inicio');
  await p.en('#/clasicos/cartas/crear'); await p.foto('crear'); await p.toca('[data-act=crear-invitar]');
  const leo = p.locator('.cla-invitar li', { hasText: 'Leo' }), vega = p.locator('.cla-invitar li', { hasText: 'Vega' }), sala = async () => srv.room(await code(p));
  await leo.locator('.btn').waitFor(); await p.foto('invitar');
  assert.equal(await vega.locator('.btn').count(), 0, 'a quien no está no se le puede avisar'); assert.match(await vega.innerText(), /No está/);
  assert.match(await p.locator('.cla-invitar__codigo').innerText(), new RegExp(await code(p)), 'para eso está el código');
  await p.keyboard.press('Escape'); await p.locator('.cla-invitar').waitFor({ state: 'detached' });
  await p.foto('espera'); await aLaVista(p);
  // un sitio libre abre lo mismo
  await p.locator('[data-act=sitio]').first().click(); await leo.locator('.btn').waitFor();

  for (const donde of ['#/inicio', '#/crucigramas', '#/clasicos', '#/ajedrez', '#/tienda']) {
    await l.ir(donde); await leo.locator('.btn', { hasText: 'Invitar' }).click();
    await l.locator('.onglobal-invite').waitFor(); assert.match(await l.locator('.onglobal-invite').innerText(), /Nora te invita[\s\S]*La Última Carta/, donde); await l.foto(`llega${donde.replace(/\W+/g, '-')}`);
    await l.toca('.onglobal-invite [data-act=unirme]'); await l.locator('.cla-espera').waitFor();
    assert.equal((await sala()).members.size, 2, donde); await p.waitForFunction(() => /¡Está aquí!/.test(document.querySelector('.cla-invitar')?.innerText ?? ''));
    await l.toca('[data-act=volver]'); await l.locator('.modal .btn', { hasText: 'Salir' }).click(); await l.en('#/clasicos');
  }
  // rechaza: se dice, y se le puede invitar otra vez
  await leo.locator('.btn', { hasText: 'Invitar' }).click(); assert.equal(await leo.locator('.btn').isDisabled(), true); await l.toca('.onglobal-invite [data-act=ahora-no]');
  await p.getByText('Leo ahora no puede').waitFor(); await p.foto('rechaza'); await leo.locator('.btn:not(:disabled)', { hasText: 'Invitar' }).waitFor();
  assert.equal((await sala()).members.size, 1); listo([p, l]);
});

test('jugando no se le tapa la partida: sale al acabar, si aún vale; caducada, llena o ya empezada, se le dice a cada cual', OPTS, async (t) => {
  const { srv, open } = await monta(t, ['Nora', 'Leo', 'Vega'], { timings: { inviteMs: 9000 } }), p = await open(0, '#/clasicos/cartas/crear', PC); if (!p) return;
  const l = await open(1, '#/ajedrez/retos/mate'); await l.locator('.aj-casillas').first().waitFor();
  await p.en('#/clasicos/cartas/crear'); await p.toca('[data-act=crear-invitar]');
  const leo = p.locator('.cla-invitar li', { hasText: 'Leo' }), room = srv.room(await code(p).then(async (c) => c ?? (await p.locator('.cla-espera').waitFor(), code(p)))), invitar = () => leo.locator('.btn:not(:disabled)', { hasText: 'Invitar' }).click();
  // en una partida del Trivial y en un crucigrama, espera; en cuanto se va a otra pantalla, sale
  for (const [donde, entrar, dentro] of [['#/planeta/uno', '.pl__launch button', '#/partida'], ['#/crucigramas', '.btn:has-text("¡Empezar!")', '#/crucigramas/jugar']]) {
    await l.directo(donde); await l.toca(entrar); await l.waitForFunction((h) => location.hash.startsWith(h), dentro); await l.waitForTimeout(600);
    await invitar(); await l.waitForTimeout(1500); assert.equal(await l.locator('.onglobal-invite').count(), 0, `${dentro}: no se tapa nada`); await l.foto(`jugando${dentro.replace(/\W+/g, '-')}`);
    await l.directo('#/tienda'); await l.toca('.onglobal-invite [data-act=ahora-no]'); await p.getByText('Leo ahora no puede').waitFor();
  }
  await l.directo('#/ajedrez/retos/mate'); await l.locator('.aj-casillas').first().waitFor();
  // con un reto a medias, espera; al salir de él, aparece
  await invitar(); await l.waitForTimeout(2000); assert.equal(await l.locator('.onglobal-invite').count(), 0, 'en mitad de un reto no se tapa nada');
  await l.toca('[data-act=volver]'); await l.locator('.onglobal-invite').waitFor();
  // caduca: a Leo se le quita, y a Nora se le dice
  await p.getByText('Leo no ha contestado').waitFor(); await p.foto('caduca'); assert.equal(await l.locator('.onglobal-invite').count(), 0);
  await p.getByText('Leo no ha contestado').waitFor({ state: 'detached' }).catch(() => {});
  // la sala se llena mientras lo piensa
  const { cards } = srv.hub.games;
  await invitar(); await l.locator('.onglobal-invite').waitFor(); srv.hub.games.cards = { ...cards, seats: { ...cards.seats, max: () => 1 } };
  try { await l.toca('.onglobal-invite [data-act=unirme]'); await l.getByText('La sala ya está llena').waitFor(); await l.foto('llena'); } finally { srv.hub.games.cards = cards; }
  assert.equal(room.members.size, 1); await p.waitForTimeout(9200);
  // ya ha empezado: Vega entra por el código, Nora reparte y la invitación de Leo aún está en su pantalla
  const v = await open(2, `#/clasicos/mesa/${room.code}`); await v.locator('.cla-espera').waitFor();
  await invitar(); await l.locator('.onglobal-invite').waitFor(); await p.keyboard.press('Escape'); await p.toca('[data-act=repartir]'); await p.locator('.cla-mesa').waitFor();
  await l.toca('.onglobal-invite [data-act=unirme]'); await l.waitForTimeout(1500); await l.foto('empezada'); await p.foto('empezada-nora');
  assert.match(await l.evaluate(() => location.hash), /mesa/, 'se puede mirar: entra a mirar'); assert.equal([...room.members.values()].filter((m) => m.seat !== null).length, 2);
  // a media partida, el «atrás» del navegador también pregunta, y quedarse es quedarse
  const mesa = `#/clasicos/mesa/${room.code}`; await p.goBack(); await p.locator('.modal', { hasText: '¿Salir de la partida?' }).waitFor(); await p.locator('.modal .btn', { hasText: 'Seguir jugando' }).click(); await p.en(mesa); assert.equal(room.phase, 'playing');
  listo([p, l, v]);
});

test('sin amigos: a buscarlos sin perder la sala, y una banda trae de vuelta; y la primera vez, «Cómo se juega» y luego invitar', OPTS, async (t) => {
  const { srv, open } = await monta(t, ['Nora', 'Leo'], { friends: false, flags: { tutorialDone: true, onlineIntroSeen: true } }), p = await open(0, '#/clasicos/cartas/crear'); if (!p) return;
  await p.en('#/clasicos/cartas/crear'); await p.toca('[data-act=crear]:visible'); await p.locator('.modal', { hasText: 'Cómo se juega' }).waitFor(); await p.foto('como');
  await p.locator('.modal .btn', { hasText: '¡A jugar!' }).click(); await p.locator('.modal').waitFor({ state: 'detached' });
  assert.equal(await p.sinBajar('.cla-espera [data-act=invitar]'), true, 'al cerrar los dibujos se ve el botón'); const sala = await code(p);
  await p.toca('.cla-espera [data-act=invitar]'); await p.locator('[data-act=buscar-amigos]').waitFor(); await p.foto('sin-amigos'); assert.match(await p.locator('.cla-invitar').innerText(), new RegExp(sala));
  await p.toca('[data-act=buscar-amigos]'); await p.en('#/amigos'); await p.locator('.onglobal-mesa').waitFor(); await p.foto('banda');
  assert.match(await p.locator('.onglobal-mesa').innerText(), new RegExp(`Tu sala sigue abierta[\\s\\S]*${sala}`)); assert.equal(srv.room(sala).members.size, 1, 'la sala sigue');
  const l = await open(1, `#/clasicos/mesa/${sala}`, PC); await l.locator('.cla-espera, .modal').first().waitFor(); await p.getByText('¡Ya hay alguien en tu sala!').waitFor();
  await p.toca('.onglobal-mesa [data-act=volver-partida]'); await p.locator('.cla-espera').waitFor(); assert.equal(await code(p), sala); assert.equal(await p.locator('.onglobal-mesa').count(), 0);
  listo([p, l]);
});

test('en el ajedrez también: la ventana desde crear, la silla libre es un botón y al entrar la otra persona se quita', OPTS, async (t) => {
  const { open } = await monta(t, ['Nora', 'Leo']), p = await open(0, '#/clasicos/ajedrez/crear'); if (!p) return;
  const l = await open(1, '#/crucigramas');
  await p.directo('#/clasicos/ajedrez/crear'); await p.foto('aj-crear'); await p.toca('[data-act=crear-invitar]'); const leo = p.locator('.cla-invitar li', { hasText: 'Leo' }); await leo.locator('.btn').waitFor();
  await p.keyboard.press('Escape'); await p.locator('.cla-invitar').waitFor({ state: 'detached' }); await p.foto('aj-espera'); await aLaVista(p);
  await p.toca('.es-libre [data-act=sitio]'); await leo.locator('.btn').click(); await l.toca('.onglobal-invite [data-act=unirme]'); await l.locator('.cla-espera').waitFor();
  await p.locator('.cla-invitar').waitFor({ state: 'detached' }); assert.equal(await p.locator('[data-act=sitio]').count(), 0); await p.foto('aj-dos'); listo([p, l]);
});
