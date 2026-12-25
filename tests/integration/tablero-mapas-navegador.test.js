// Tocar el mapa en «El Gran Viaje», en un navegador de verdad (docs/TABLERO-ONLINE.md §13): cabe y se toca en cada tamaño, se corrige sobre el
// mapa, un mapa que no baja se puede pasar, y lo que se amplía se cierra cuando la partida sigue. Sin Playwright se salta (PLAYWRIGHT_DIR).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { OPTS, muestra } from '../navegador-kit.js';

const MAPA = JSON.parse(readFileSync(new URL('../../content/maps.json', import.meta.url), 'utf8'))['espana-comunidades'];
const huella = MAPA.f.match(/[0-9a-f]{12}/)[0], zona = (clave) => MAPA.zones[clave].n, ARAGON = zona('aragon'), NAVARRA = zona('navarra');
// lo más largo que hay hoy en Planeta Brújula: si esto cabe, cabe todo
const LARGO = 'Al norte de esta línea, todos los sitios tienen algún día de verano en el que el sol no se pone. Tócala.';
const EXPLICA = 'Eslovenia es pequeña y tiene los Alpes al norte. No la confundas con Eslovaquia, que está más al norte.';
const extra = `&tipo=mapa&mapa=${huella}&buena=${ARAGON}&quieto=1&texto=${encodeURIComponent(LARGO)}&explica=${encodeURIComponent(EXPLICA)}`;
const TALLAS = [[360, 640], [390, 844], [820, 1180], [1366, 768], [844, 390], [1920, 1080]];

const caja = (page, sel) => page.locator(sel).first().boundingBox();
const dentro = (c, [w, h], que) => assert.ok(c && c.x >= -1 && c.y >= -1 && c.x + c.width <= w + 1 && c.y + c.height <= h + 1, `${que} se sale: ${JSON.stringify(c)}`);

test('en cada tamaño el mapa cabe entero con «Comprobar», se toca, se cambia de sitio y se manda', OPTS, async (t) => {
  const m = await muestra(t, { ver: 'pregunta', espera: '.tmap__svg', extra }); if (!m) return;
  for (const letra of ['', '&letra=grande']) for (const talla of TALLAS) {
    const [width, height] = talla, que = `${width}×${height}${letra}`;
    await m.page.setViewportSize({ width, height }); await m.page.goto(m.url + letra); await m.page.waitForSelector('.tmap__svg'); await m.page.waitForTimeout(500);
    const mapa = await caja(m.page, '.via-q .tmap'); dentro(mapa, talla, `${que}: el mapa`);
    assert.ok(mapa.width >= 240 && mapa.height >= 190, `${que}: el mapa es pequeño, ${JSON.stringify(mapa)}`);
    const boton = await caja(m.page, '.via-q .fmt__check'); dentro(boton, talla, `${que}: «Comprobar»`); assert.ok(boton.height >= 44, que);
    const sobra = await m.page.evaluate(() => { const c = document.querySelector('.via-q__cuerpo'); return [c.scrollHeight - c.clientHeight, document.documentElement.scrollWidth - innerWidth]; });
    assert.ok(sobra[0] <= 2 && sobra[1] <= 0, `${que}: no hay que desplazar nada, ${sobra}`);
    const toca = async (x, y) => { await m.page.mouse.click(mapa.x + mapa.width * x / MAPA.w, mapa.y + mapa.height * y / MAPA.h); await m.page.waitForTimeout(80); };
    const [a, b] = [MAPA.zones.andalucia, MAPA.zones['castilla-y-leon']];
    await toca(a.x, a.y); await toca(b.x, b.y);
    await m.page.locator('.via-q .fmt__check').click(); await m.page.waitForTimeout(120);
    assert.deepEqual(await m.page.evaluate(() => window.muestra.log.filter(([k]) => k === 'answer').map(([, d]) => d.answer)), [zona('castilla-y-leon')], `${que}: vale lo último que se toca`);
  }
  assert.deepEqual(m.fallos, []);
});

test('la solución: los nombres, dentro del mapa; la frase, para el lector; y habla el guía de quien mira', OPTS, async (t) => {
  const m = await muestra(t, { ver: 'solucion', espera: '.tmap__svg', extra: `${extra}&tocada=${NAVARRA}&guia=tinta` }); if (!m) return;
  for (const talla of TALLAS) {
    const [width, height] = talla, que = `${width}×${height}`;
    await m.page.setViewportSize({ width, height }); await m.page.goto(m.url); await m.page.waitForSelector('.tmap__svg'); await m.page.waitForTimeout(1200);
    const v = await m.page.evaluate(() => ({ dice: document.querySelector('.via-q .tmap__verdict').textContent, guia: !!document.querySelector('.via-q .qcard__explain .tg-guia--tinta'), marcas: [...document.querySelectorAll('.via-q .tmap__marks *')].filter((e) => !e.children.length && /Aragón|Navarra/.test(e.textContent)).map((e) => e.textContent.trim()) }));
    assert.match(v.dice, /Has tocado Navarra.*Aragón/, que); assert.ok(v.guia, `${que}: la explicación la da el guía elegido`);
    assert.deepEqual(v.marcas.sort(), ['Aragón', 'Navarra'], que);
    dentro(await caja(m.page, '.via-q .via-seguir .btn'), talla, `${que}: seguir`);
  }
  assert.deepEqual(m.fallos, []);
});

test('si el mapa no baja, se puede probar otra vez y luego pasar', OPTS, async (t) => {
  let pedidos = 0;      // el primero lo hace la propia página de muestra, para saber cuánto mide
  const m = await muestra(t, { ver: 'pregunta', espera: '.via-q .tmap.is-broken', extra, width: 390, height: 844, before: (page) => page.route('**/maps/*.json', (r) => (pedidos++ ? r.abort() : r.continue())) }); if (!m) return;
  const boton = m.page.locator('.via-q .fmt__check');
  assert.match(await boton.textContent(), /Comprobar/);
  await m.page.getByRole('button', { name: 'Probar otra vez' }).click();
  await m.page.waitForFunction(() => /Pasar/.test(document.querySelector('.via-q .fmt__check').textContent));
  dentro(await caja(m.page, '.via-q .fmt__check'), [390, 844], '«Pasar»');
  await boton.click(); await m.page.waitForTimeout(150);
  assert.deepEqual(await m.page.evaluate(() => window.muestra.log.filter(([k]) => k === 'answer').map(([, d]) => d.answer)), [null]);
  assert.match(await m.page.locator('.via-q').textContent(), /No pasa nada/);
  assert.deepEqual(m.fallos, []);
});

test('una imagen, la lupa de las tarjetas o un mapa en grande se cierran solos cuando la partida sigue', OPTS, async (t) => {
  const m = await muestra(t); if (!m) return;
  let seq = 100;
  for (const cual of ['imagen', 'tarjetas', 'mapa']) {
    await m.pon('pregunta', seq++); await m.page.waitForSelector('.via-q .qcard__text');
    await m.page.evaluate(async ([cual, src]) => {
      const { openPicture, openPictures } = await import('/js/ui/picture.js'), { MapThumb } = await import('/js/ui/map.js'), image = { src: '/img/q/nada.svg', w: 100, h: 100, alt: 'x' };
      if (cual === 'imagen') openPicture(image); else if (cual === 'tarjetas') openPictures([[{ text: 'a', image }], [{ text: 'b', image }]]);
      else { const mini = MapThumb({ id: 'z', t: 'tap', q: 'Toca', map: { src, w: 640, h: 520, pin: null } }, { zoom: true }); document.body.append(mini); mini.click(); mini.remove(); }
    }, [cual, `/maps/${huella}.json`]);
    await m.page.waitForSelector('.modal'); assert.equal(await m.page.evaluate(() => document.querySelectorAll('.modal').length), 1, cual);
    await m.pon('turno', seq++);
    await m.page.waitForFunction(() => !document.querySelector('.modal'), null, { timeout: 5000 }).catch(() => assert.fail(`${cual}: sigue abierto`));
  }
  assert.deepEqual(m.fallos, []);
});

const DIBUJO = '&dibujo=a73efc584835.svg,640,590';      // el plano más alto de Planeta Brújula
const abre = async (m, base, [width, height], cola) => { await m.page.setViewportSize({ width, height }); await m.page.goto(base + cola); await m.page.waitForSelector('.via-q .qcard__text'); await m.page.waitForTimeout(700); };
/** Lo que se ve del panel: cuánto sobra, si el altavoz pisa el enunciado y la caja de lo que casa con `sel`. */
const panel = (page, sel) => page.evaluate((sel) => {
  const c = document.querySelector('.via-q__cuerpo'), techo = c.getBoundingClientRect(), r = document.createRange(); r.selectNodeContents(document.querySelector('.via-q .qcard__text'));
  const sp = document.querySelector('.via-q .qcard__speak').getBoundingClientRect(), img = document.querySelector('.via-q .qcard__frame')?.getBoundingClientRect();
  const cajas = [...document.querySelectorAll(sel)].filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect());
  return { sobra: c.scrollHeight - c.clientHeight, pisa: [...r.getClientRects()].some((x) => Math.min(x.right, sp.right) - Math.max(x.left, sp.left) > 1 && Math.min(x.bottom, sp.bottom) - Math.max(x.top, sp.top) > 8),
    imagen: img && [Math.round(img.width), Math.round(img.height)], n: cajas.length, enteras: cajas.every((x) => x.top >= techo.top - 1 && x.bottom <= techo.bottom + 3), alto: Math.min(...cajas.map((x) => x.height)), ancho: Math.min(...cajas.map((x) => x.width)), filas: new Set(cajas.map((x) => Math.round(x.top))).size };
}, sel);

test('escribir un número con un plano delante: el teclado entero a la vista en cada tamaño, y el altavoz no tapa el enunciado', OPTS, async (t) => {
  const m = await muestra(t, { ver: 'pregunta', espera: '.via-q .fmt-key', extra: '&quieto=1&tipo=numero' }); if (!m) return;
  for (const talla of TALLAS) for (const dibujo of ['', DIBUJO]) {
    await abre(m, m.url, talla, dibujo);
    const v = await panel(m.page, '.via-q .fmt-key'), que = `${talla.join('×')}${dibujo && ' con plano'}: ${JSON.stringify(v)}`;
    assert.ok(v.n >= 11 && v.enteras && v.alto >= 43.5 && v.sobra <= 4, que); assert.equal(v.pisa, false, que);
    if (dibujo) assert.ok(v.imagen[0] >= 75, que);
  }
  assert.deepEqual(m.fallos, []);
});

test('elegir con un plano y respuestas cortas: en el móvil pequeño, de dos en dos y con el plano grande', OPTS, async (t) => {
  const m = await muestra(t, { ver: 'pregunta', espera: '.via-q .answer', extra: `&quieto=1&tipo=corta${DIBUJO}`, width: 360, height: 640 }); if (!m) return;
  for (const [talla, ancho, filas] of [[[360, 640], 200, 2], [[390, 844], 280, 2], [[820, 1180], 400, 2], [[1366, 768], 300, 4]]) {
    await abre(m, m.url, talla, '');
    const v = await panel(m.page, '.via-q .answer'), que = `${talla.join('×')}: ${JSON.stringify(v)}`;
    assert.ok(v.imagen[0] >= ancho && v.filas === filas && v.enteras && v.sobra <= 2 && v.alto >= 43.5, que);
  }
  assert.deepEqual(m.fallos, []);
});

test('si la pestaña es de antes, el aviso de versión nueva se lee: va en una tarjeta con fondo', OPTS, async (t) => {
  const m = await muestra(t, { ver: 'pregunta', espera: '.via-q .newversion', extra: '&quieto=1&tipo=nueva' }); if (!m) return;
  const v = await m.page.evaluate(() => { const e = document.querySelector('.via-q .newversion'), s = getComputedStyle(e); return { fondo: s.backgroundColor, boton: e.querySelector('.btn')?.getBoundingClientRect().height }; });
  const alfa = v.fondo.match(/^rgba?\(([^)]+)\)$/)?.[1].split(',')[3] ?? '1';
  assert.ok(v.fondo !== 'transparent' && Number(alfa) > .9, JSON.stringify(v)); assert.ok(v.boton >= 44);
});

test('unir con planos: las tarjetas con dibujo se reparten el alto libre, y está la lupa', OPTS, async (t) => {
  const dibujos = Object.entries(JSON.parse(readFileSync(new URL('../../content/images.json', import.meta.url), 'utf8'))).filter(([ref]) => ref.startsWith('plano:prado:ruta=')).slice(0, 4).map(([, x]) => x.f);
  assert.equal(dibujos.length, 4);
  const m = await muestra(t, { ver: 'pregunta', espera: '.via-q .fmt-card--l img', extra: `&quieto=1&tipo=caminos&dibujos=${dibujos}` }); if (!m) return;
  for (const [talla, alto] of [[[360, 640], 48], [[390, 844], 48], [[820, 1180], 70], [[1366, 768], 60], [[1920, 1080], 100]]) {
    await abre(m, m.url, talla, '');
    const v = await panel(m.page, '.via-q .fmt-card--l img'), que = `${talla.join('×')}: ${JSON.stringify(v)}`;
    assert.ok(v.n === 4 && v.alto >= alto && v.enteras && v.sobra <= 4, que);
    assert.ok(await m.page.locator('.via-q .fmt__zoom').isVisible(), `${que}: la lupa`);
  }
  assert.deepEqual(m.fallos, []);
});
