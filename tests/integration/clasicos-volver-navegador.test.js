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
/** Nora, en su sala de cartas con la ventana de invitar delante. `invitar()`: a Leo, en cuanto se pueda. */
async function invitando(srv, p) {
  await p.en('#/clasicos/cartas/crear'); await p.toca('[data-act=crear-invitar]'); await p.locator('.cla-espera').waitFor();
  return { room: srv.room(await code(p)), invitar: () => p.locator('.cla-invitar li', { hasText: 'Leo' }).locator('.btn:not(:disabled)', { hasText: 'Invitar' }).click() };
}
/** En la espera, el botón de invitar y el código se ven sin bajar en cualquier aparato y también con la letra grande. */
async function aLaVista(p) {
  for (const [width, height, look] of [[360, 640], [360, 640, 'large-text'], [390, 844], [844, 390], [844, 390, 'large-text'], [667, 375], [820, 1180], [1366, 768]]) {
    await p.setViewportSize({ width, height }); await p.evaluate((l) => { document.documentElement.classList.toggle('large-text', Boolean(l)); scrollTo(0, 0); }, look); await p.waitForTimeout(200);
    for (const sel of ['[data-act=invitar]', '.cla-letras']) assert.equal(await p.sinBajar(`.cla-espera ${sel}`), true, `${sel} a ${width}×${height} ${look ?? ''}`);
  }
  await p.setViewportSize({ width: PHONE.width, height: PHONE.height }); await p.waitForTimeout(200);
}

const PLACES = [['#/clasicos', '#/juegos'], ['#/ajedrez', '#/clasicos'], ['#/clasicos/mias', '#/clasicos'], ['#/clasicos/cartas/crear', '#/clasicos'], ['#/clasicos/cartas/rapida', '#/clasicos'], ['#/clasicos/ajedrez/crear', '#/ajedrez'], ['#/clasicos/ajedrez/rapida', '#/ajedrez'],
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
  const { srv, open } = await monta(t, ['Nora']), p = await open(0, '#/juegos'); if (!p) return;
  await p.en('#/juegos'); await p.ir('#/clasicos'); await p.toca('[data-act=ajedrez]'); await p.en('#/ajedrez');
  assert.equal(await p.sinBajar('.cla-atras'), true, 'en el menú del ajedrez se ve sin bajar'); assert.match(await p.locator('.cla-atras').innerText(), /Juegos clásicos/); await p.foto('ajedrez-menu');
  await p.toca('.cla-atras'); await p.en('#/clasicos'); await p.evaluate(() => scrollTo(0, 0));
  assert.equal(await p.sinBajar('.cla-atras'), true); assert.match(await p.locator('.cla-atras').innerText(), /Cambiar de juego/); await p.foto('clasicos-menu');
  await p.goBack(); await p.en('#/juegos');

  // subiendo a golpe de volver se acaba en los juegos clásicos, sin dar vueltas
  await p.directo('#/ajedrez/leccion/peon');
  for (const next of ['#/ajedrez/aprender', '#/ajedrez', '#/clasicos', '#/juegos']) { await p.toca('[data-act=volver]'); await p.en(next); await p.waitForTimeout(300); }      // más de 0,7 s entre toque y toque: si no, el segundo no cuenta (volver.js)
  // y aunque se recargue a mitad: atrás, otra pantalla, y al volver no queda repetida la de antes
  await p.directo('#/juegos'); await p.ir('#/clasicos'); await p.ir('#/ajedrez'); await p.reload(); await p.en('#/ajedrez'); await p.goBack(); await p.en('#/clasicos');
  await p.ir('#/clasicos/mias'); await p.toca('[data-act=volver]'); await p.en('#/clasicos'); await p.goBack(); await p.en('#/juegos');
  // ni la primera vez, cuando lo de volver aún no se había cargado: «Jugar» no queda dos veces
  await p.directo('#/tienda'); await p.ir('#/juegos'); await p.reload(); await p.en('#/juegos'); await p.ir('#/clasicos'); await p.toca('.cla-atras'); await p.en('#/juegos'); await p.goBack(); await p.en('#/tienda');
  // el profe apaga el ajedrez y lo enciende: el menú va detrás, sin salir y entrar
  const profe = (chess) => srv.services.control.update(null, { modes: { classics: true, cards: true, chess } });
  await p.ir('#/ajedrez'); profe(false); await p.getByText('El ajedrez está descansando').waitFor(); profe(true); await p.locator('.cla-atras').waitFor();
  listo([p]);
});

test('dos toques seguidos en el botón de volver suben una sola pantalla; un rato después, otro toque sube otra', OPTS, async (t) => {
  const { open } = await monta(t, ['Nora']), p = await open(0, '#/juegos'); if (!p) return;
  // el segundo toque, en el mismo punto y en cuanto se ve la pantalla nueva: con el reloj de la página, que el ordenador puede ir muy cargado
  const dos = (quien) => p.evaluate((sel) => new Promise((ok) => {
    const r = document.querySelector(sel).getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
    const toque = () => document.elementFromPoint(x, y).dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: x, clientY: y }));
    window.addEventListener('tg:route', () => requestAnimationFrame(() => { toque(); ok(); }), { once: true });
    toque();
  }), quien);
  for (const [camino, llega, arriba] of [[['#/clasicos', '#/ajedrez'], '#/clasicos', '#/juegos'], [['#/clasicos', '#/clasicos/mias'], '#/clasicos', '#/juegos'], [['#/clasicos/cartas/crear'], '#/clasicos', '#/juegos'], [['#/ajedrez', '#/ajedrez/aprender'], '#/ajedrez', '#/clasicos']]) {
    await p.directo('#/juegos'); for (const h of camino) await p.ir(h);
    await dos('[data-act=volver]'); await p.waitForTimeout(700); await p.en(llega);
    await p.toca('[data-act=volver]'); await p.en(arriba);
  }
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
    // y si se quiere ir por un enlace; después, el primer toque en la flecha ya pregunta
    await p.evaluate(() => { location.hash = '#/tienda'; }); await p.locator('.modal .btn', { hasText: 'Quedarme' }).click(); await p.locator('.modal').waitFor({ state: 'detached' }); await p.en(`#/clasicos/mesa/${otra}`);
    await p.toca('[data-act=volver]'); await p.locator('.modal .btn', { hasText: 'Quedarme' }).click(); await p.locator('.modal').waitFor({ state: 'detached' });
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
  // se conecta Vega: quien iba con el teclado sigue donde estaba
  await p.locator('.cla-invitar__codigo .btn').first().focus(); await open(2, '#/tienda');
  await vega.locator('.btn', { hasText: 'Invitar' }).waitFor(); assert.match(await p.evaluate(() => document.activeElement.innerText), /Copiar código/);
  assert.equal((await sala()).members.size, 1); listo([p, l]);
});

test('dos amigos se invitan a la vez, cada uno desde su sala: a los dos les sale, y al decir que sí quedan juntos', OPTS, async (t) => {
  const { srv, open } = await monta(t, ['Nora', 'Leo']), p = await open(0, '#/clasicos'); if (!p) return;
  const l = await open(1, '#/clasicos'), fila = (q, name) => q.locator('.cla-invitar li', { hasText: name }).locator('.btn');
  for (const q of [p, l]) { await q.ir('#/clasicos/cartas/crear'); await q.toca('[data-act=crear-invitar]'); }
  await fila(p, 'Leo').click(); await fila(l, 'Nora').click();
  for (const q of [p, l]) { await q.locator('.onglobal-invite').waitFor(); assert.equal(await q.sinBajar('.onglobal-invite [data-act=unirme]'), true, 'por encima de la ventana'); } await l.foto('a-la-vez');
  // los dos dicen que sí a la vez; si a uno se le quita la tarjeta antes de tocarla, es que ya están juntos
  await Promise.all([p, l].map((q) => q.locator('.onglobal-invite [data-act=unirme]').click({ timeout: 5000 }).catch(() => {}))); for (const q of [p, l]) await q.waitForFunction(() => document.querySelectorAll('.cla-silla[data-id]').length === 2);
  const juntos = await code(p); assert.equal(await code(l), juntos); assert.equal(srv.hub.rooms.size, 1);
  for (const q of [p, l]) { assert.equal(await q.locator('.onglobal-invite').count(), 0); assert.equal(await q.getByText('ya no vale').count(), 0, 'a nadie se le dice que ha llegado tarde'); }
  // la sala que se dejó para venir no se queda detrás
  await l.keyboard.press('Escape'); await l.waitForTimeout(400); if (!await l.locator('.modal', { hasText: '¿Salir de la sala?' }).count()) await l.toca('.cla-espera [data-act=volver], .cla-cab [data-act=volver]');
  await l.locator('.modal .btn', { hasText: 'Salir' }).click(); await l.en('#/clasicos'); await l.goBack(); await l.en('#/clasicos/cartas/crear');
  // con una sala propia abierta, el enlace de la de otra persona lleva a la de esa persona
  await l.toca('[data-act=crear]'); await l.locator('.cla-espera').waitFor(); assert.notEqual(await code(l), juntos);
  await l.directo(`#/clasicos/mesa/${juntos}`); await l.waitForFunction(() => document.querySelectorAll('.cla-silla[data-id]').length === 2); assert.equal(await code(l), juntos);
  // y a quien espera a solas en la sala de otro juego también le sale
  await l.directo('#/crucigramas/online'); const cruci = await l.evaluate(async () => { const { cruciRooms: c } = await import('/js/online/cruci-client.js'); await c.connect({ timeout: 8000 }); return (await c.createRoom('race', 3)).room.code; });
  await l.ir(`#/crucigramas/sala/${cruci}`); if (!await fila(p, 'Leo').count()) await p.toca('.cla-espera [data-act=invitar]');
  await fila(p, 'Leo').click(); await l.toca('.onglobal-invite [data-act=unirme]'); await l.en(`#/clasicos/mesa/${juntos}`);
  listo([p, l]);
});

test('«Crear sala e invitar», al buscar rival, abre la ventana; al recargar no sale otra vez; y quien solo mira no ve nada que invitar', OPTS, async (t) => {
  const { srv, who, open } = await monta(t, ['Nora', 'Leo']), p = await open(0, '#/clasicos'); if (!p) return;
  srv.db.prepare('UPDATE users SET online_permission = ? WHERE id = ?').run('private-only', who[0].id); srv.hub.permissionChanged(who[0].id);
  for (const juego of ['cartas', 'ajedrez']) {
    await p.directo(`#/clasicos/${juego}/rapida`); await p.locator('.btn', { hasText: 'Crear sala e invitar' }).click(); await p.locator('.cla-invitar li', { hasText: 'Leo' }).waitFor();
    assert.equal(await p.evaluate(() => location.hash), `#/clasicos/mesa/${await code(p)}`, 'la dirección se puede copiar tal cual');
    await p.reload(); await p.locator('.cla-espera').waitFor(); await p.waitForTimeout(800); assert.equal(await p.locator('.cla-invitar').count(), 0, juego);
  }
  // en la de cartas se puede mirar mientras se espera
  await p.directo('#/clasicos/cartas/crear'); await p.toca('[data-act=crear]'); await p.locator('.cla-espera').waitFor(); assert.ok(await p.locator('.cla-espera [data-act=sitio]').count() > 0);
  const l = await open(1, `#/clasicos/mesa/${await code(p)}?mirar=1`); await l.locator('.cla-espera').waitFor(); await l.waitForTimeout(500);
  assert.equal(await l.locator('.cla-espera [data-act=invitar]').isVisible(), false); assert.equal(await l.locator('.cla-espera [data-act=sitio]').count(), 0); assert.ok(await l.locator('.cla-silla.es-libre').count() > 0); await l.foto('mirando');
  listo([p, l]);
});

test('quien estaba buscando rival y acepta una invitación, al salir no vuelve a buscar con el «atrás»', OPTS, async (t) => {
  const { open } = await monta(t, ['Nora', 'Leo']), p = await open(0, '#/clasicos/ajedrez/crear'); if (!p) return;
  const l = await open(1, '#/juegos'); await l.directo('#/juegos'); await l.ir('#/ajedrez'); await l.ir('#/clasicos/ajedrez/rapida'); await l.getByText('Buscando rival…').waitFor();
  await p.directo('#/clasicos/ajedrez/crear'); await p.toca('[data-act=crear-invitar]'); await p.locator('.cla-invitar li', { hasText: 'Leo' }).locator('.btn').click(); await l.toca('.onglobal-invite [data-act=unirme]'); await l.locator('.es-duelo').waitFor();
  await l.toca('[data-act=volver]'); await l.locator('.modal .btn', { hasText: 'Salir' }).click(); await l.en('#/ajedrez'); await l.goBack(); await l.en('#/juegos');
  listo([p, l]);
});

test('jugando no se le tapa la partida: la invitación espera, y sale en cuanto acaba', OPTS, async (t) => {
  const { srv, open } = await monta(t, ['Nora', 'Leo']), p = await open(0, '#/clasicos/cartas/crear', PC); if (!p) return;
  const l = await open(1, '#/tienda'), { invitar } = await invitando(srv, p);
  // en una partida del Trivial y en un crucigrama, espera; en cuanto se va a otra pantalla, sale
  for (const [donde, entrar, dentro] of [['#/planeta/uno', '.pl__launch button', '#/partida'], ['#/crucigramas', '.btn:has-text("¡Empezar!")', '#/crucigramas/jugar']]) {
    await l.directo(donde); await l.toca(entrar); await l.waitForFunction((h) => location.hash.startsWith(h), dentro); await l.waitForTimeout(600);
    await invitar(); await l.waitForTimeout(1500); assert.equal(await l.locator('.onglobal-invite').count(), 0, `${dentro}: no se tapa nada`); await l.foto(`jugando${dentro.replace(/\W+/g, '-')}`);
    await l.directo('#/tienda'); await l.toca('.onglobal-invite [data-act=ahora-no]'); await p.getByText('Leo ahora no puede').waitFor();
  }
  await l.directo('#/ajedrez/retos/mate'); await l.locator('.aj-casillas').first().waitFor();
  // con un reto a medias, espera; al salir de él, aparece
  await invitar(); await l.waitForTimeout(2000); assert.equal(await l.locator('.onglobal-invite').count(), 0, 'en mitad de un reto no se tapa nada');
  await l.toca('[data-act=volver]'); await l.toca('.onglobal-invite [data-act=ahora-no]'); await p.getByText('Leo ahora no puede').waitFor();
  listo([p, l]);
});

test('una invitación que caduca, o con la sala ya llena o empezada: se le dice a cada cual', OPTS, async (t) => {
  const { srv, open } = await monta(t, ['Nora', 'Leo', 'Vega']), p = await open(0, '#/clasicos/cartas/crear', PC); if (!p) return;
  const l = await open(1, '#/tienda'), { room, invitar } = await invitando(srv, p), { inviteMs } = srv.hub.timings, { cards } = srv.hub.games;
  // caduca: a Leo se le quita, y a Nora se le dice. Solo estas dos duran poco: con el ordenador cargado, no daría tiempo a lo demás
  srv.hub.setTimings({ inviteMs: 9000 }); await invitar(); await l.locator('.onglobal-invite').waitFor();
  await p.getByText('Leo no ha contestado').waitFor(); await p.foto('caduca'); await l.locator('.onglobal-invite').waitFor({ state: 'detached', timeout: 5000 });      // cada pantalla lleva su reloj
  // la sala se llena mientras lo piensa
  await invitar(); await l.locator('.onglobal-invite').waitFor(); srv.hub.games.cards = { ...cards, seats: { ...cards.seats, max: () => 1 } };
  try { await l.toca('.onglobal-invite [data-act=unirme]'); await l.getByText('La sala ya está llena').waitFor(); await l.foto('llena'); } finally { srv.hub.games.cards = cards; }
  assert.equal(room.members.size, 1); srv.hub.setTimings({ inviteMs });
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
  // al recargar sigue ahí; y aunque dijera «Ahora no», vuelve en cuanto entra alguien
  await p.reload(); await p.en('#/amigos'); await p.locator('.onglobal-mesa', { hasText: 'Tu sala sigue abierta' }).waitFor(); await p.locator('.onglobal-mesa .btn', { hasText: 'Ahora no' }).click(); await p.locator('.onglobal-mesa').waitFor({ state: 'detached' });
  const l = await open(1, `#/clasicos/mesa/${sala}`, PC); await l.locator('.cla-espera, .modal').first().waitFor(); await p.getByText('¡Ya hay alguien en tu sala!').waitFor();
  await p.toca('.onglobal-mesa [data-act=volver-partida]'); await p.locator('.cla-espera').waitFor(); assert.equal(await code(p), sala); assert.equal(await p.locator('.onglobal-mesa').count(), 0);
  // y al salir no queda otra igual detrás
  await p.toca('.cla-cab [data-act=volver]'); await p.locator('.modal .btn', { hasText: 'Salir' }).click(); await p.en('#/clasicos'); await p.goBack(); await p.en('#/clasicos/cartas/crear');
  listo([p, l]);
});

test('en el ajedrez también: la ventana desde crear, la silla libre es un botón y al entrar la otra persona se quita', OPTS, async (t) => {
  const { open } = await monta(t, ['Nora', 'Leo']), p = await open(0, '#/clasicos/ajedrez/crear'); if (!p) return;
  const l = await open(1, '#/crucigramas');
  await p.directo('#/clasicos/ajedrez/crear'); await p.foto('aj-crear'); await p.toca('[data-act=crear-invitar]'); const leo = p.locator('.cla-invitar li', { hasText: 'Leo' }); await leo.locator('.btn').waitFor();
  await p.keyboard.press('Escape'); await p.locator('.cla-invitar').waitFor({ state: 'detached' }); await p.foto('aj-espera'); await aLaVista(p);
  await p.toca('.es-libre [data-act=sitio]'); await leo.locator('.btn').click(); await l.toca('.onglobal-invite [data-act=unirme]'); await l.locator('.cla-espera').waitFor();
  await p.locator('.cla-invitar').waitFor({ state: 'detached' }); assert.equal(await p.locator('[data-act=sitio]').count(), 0); await p.foto('aj-dos');
  await p.waitForFunction(() => document.activeElement?.dataset.act === 'empezar', null, { timeout: 3000 }); listo([p, l]);      // la silla desde la que se abrió ya no está: con el teclado se sigue en «¡Empezar!»
});
