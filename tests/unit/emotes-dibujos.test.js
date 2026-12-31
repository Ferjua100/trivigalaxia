// Los dibujos de los emotes (docs/EMOTES.md §3, §7, §10 y §11; docs/CLIENT.md §9.4 bis): lo que en Safari se ve distinto o no se ve, lo que pesa
// cada uno, cuántos se mueven a la vez y que no se pide nada hasta que se usa. La segunda mitad va en un navegador de verdad: sin Playwright se salta.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DRAWN_EMOTES, DEFAULT_WHEEL } from '../../shared/emotes.js';
import { OPTS } from '../navegador-kit.js';

globalThis.matchMedia ??= () => ({ matches: false });
globalThis.document ??= { documentElement: { classList: { contains: () => false } } };
const { EMOTE_IDS, emoteMs, hasEmote } = await import('../../public/js/art/emotes/index.js');

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), DIBUJOS = 'public/js/art/emotes';
const lee = (f) => readFileSync(path.join(ROOT, f), 'utf8'), sinNotas = (t) => t.replace(/\/\*[\s\S]*?\*\//g, '');
/** Una hoja de estilos en sus @keyframes ({ nombre: cuerpo }) y todo lo demás. */
function trocea(texto) {
  const pasos = []; let resto = '', i = 0;
  for (let a; (a = texto.indexOf('@keyframes', i)) >= 0;) {
    const ini = texto.indexOf('{', a); let j = ini, hondo = 0;
    do { hondo += (texto[j] === '{') - (texto[j] === '}'); j++; } while (hondo);
    resto += texto.slice(i, a); pasos.push([texto.slice(a + 10, ini).trim(), texto.slice(ini, j)]); i = j;
  }
  return { pasos, resto: resto + texto.slice(i) };
}
const { pasos, resto } = trocea(sinNotas(lee('public/css/emotes.css'))), clases = (t) => new Set([...t.matchAll(/\.(-?[a-z_][\w-]*)/gi)].map((m) => m[1]));
const hojas = readdirSync(path.join(ROOT, 'public'), { recursive: true }).filter((f) => f.endsWith('.css') && f !== path.join('css', 'emotes.css'));
const TABLA = [...lee(`${DIBUJOS}/index.js`).matchAll(/(\w+): \['(\w+)', (\d+)\]/g)].map(([, id, archivo, ms]) => ({ id, archivo, ms: +ms }));

test('están dibujados los que el catálogo da por dibujados, con el choque entre dos, y ninguno más', () => {
  assert.deepEqual([...EMOTE_IDS].sort(), DRAWN_EMOTES.flatMap((x) => (x.combo ? [x.id, x.combo] : [x.id])).sort());
  for (const id of DEFAULT_WHEEL) assert.ok(hasEmote(id), `la rueda de entrada lleva «${id}», y no tiene dibujo`);
  assert.equal(hasEmote('toString'), false);
});

test('cada emote está en su archivo y dura lo que dice su hoja de estilos', () => {
  assert.deepEqual(TABLA.map((x) => x.id), EMOTE_IDS);
  for (const { id, archivo, ms } of TABLA) {
    assert.match(lee(`${DIBUJOS}/${archivo}.js`), new RegExp(`^export async function ${id}\\(`, 'm'), `${id} no está en ${archivo}.js`);
    const vuelta = resto.match(new RegExp(`\\.em--${id} \\{[^}]*--t: ([\\d.]+)s`))?.[1];
    assert.equal(Math.round(vuelta * 1000), ms, `la vuelta de ${id}: ${vuelta} s en emotes.css y ${ms} ms en index.js`);
    assert.ok(emoteMs(id) % ms === 0 && emoteMs(id) >= 2800 && emoteMs(id) <= 5000, `${id} estaría ${emoteMs(id)} ms en la burbuja`);      // §4: vueltas enteras, de 3 a 5 s
    assert.equal(emoteMs(id, { moving: false }), 2500);      // §7
  }
});

test('la hoja de estilos no lleva nada de lo que en Safari se ve distinto (§11)', () => {
  const mal = [...`${resto}${pasos.map((x) => x[1]).join('')}`.matchAll(/[\s;{](filter|mask[\w-]*|clip-path|mix-blend-mode|offset[\w-]*|backdrop-filter|transform-box|will-change)\s*:/g)].map((m) => m[1]);
  assert.deepEqual(mal, []);
  const animado = new Set(pasos.flatMap(([, cuerpo]) => [...cuerpo.matchAll(/([\w-]+)\s*:/g)].map((m) => m[1])));
  assert.deepEqual([...animado].filter((p) => !['transform', 'opacity', 'stroke-dashoffset', 'animation-timing-function'].includes(p)), [], 'solo se mueven transform, opacity y el trazo del agua');
  for (const [, v] of resto.matchAll(/transform-origin:\s*([^;}]+)/g)) assert.match(v.trim(), /^-?[\d.]+(px)? -?[\d.]+(px)?$/, `el centro, en píxeles: «${v}»`);
  assert.doesNotMatch(`${resto}${pasos.map((x) => x[1]).join('')}`, /(translate|matrix)\w*\([^;}]*%/, 'sin porcentajes al mover: cada motor los cuenta sobre una caja distinta');
});

test('cada movimiento existe, se usa y no se llama como otro del juego', () => {
  const nombres = pasos.map((x) => x[0]), otras = hojas.map((f) => ({ f, ...trocea(sinNotas(lee(path.join('public', f)))) }));
  assert.equal(new Set(nombres).size, nombres.length, `repetidos: ${nombres.filter((n, i) => nombres.indexOf(n) !== i)}`);
  const conocidos = new Set([...nombres, 'none', ...otras.filter((x) => x.f.startsWith(path.join('js', 'art'))).flatMap((x) => x.pasos.map((p) => p[0]))]), usados = new Set();
  for (const [, v] of resto.matchAll(/animation(?:-name)?:\s*([^;}]+)/g)) {
    let plano = v; while (/\([^()]*\)/.test(plano)) plano = plano.replace(/\([^()]*\)/g, '');
    for (const parte of plano.split(',')) { const suyo = parte.trim().split(/\s+/).find((x) => conocidos.has(x)); assert.ok(suyo, `«${parte.trim()}» no lleva ningún movimiento que exista`); usados.add(suyo); }
  }
  assert.deepEqual(nombres.filter((n) => !usados.has(n)), [], 'movimientos que ya no usa nadie');
  // En las pantallas conviven con las hojas del juego: un nombre repetido movería, o pintaría, lo que no es
  assert.deepEqual(otras.flatMap((x) => x.pasos.filter((p) => nombres.includes(p[0])).map((p) => `${p[0]} (${x.f})`)), []);
  const mias = clases(resto), delJuego = otras.filter((x) => !x.f.startsWith(path.join('js', 'art')) && !x.f.startsWith('dev'));
  assert.deepEqual(delJuego.flatMap((x) => [...clases(x.resto)].filter((c) => mias.has(c) && c !== 'em-foto').map((c) => `.${c} (${x.f})`)), []);
});

test('retocar una postura quieta no cambia su movimiento: quien se mueve dice dónde empieza y dónde acaba', () => {
  const dice = (cuerpo, ...cuando) => [...cuerpo.matchAll(/([\w%.,\s]+)\{([^{}]*)\}/g)].some(([, a, que]) => /transform\s*:/.test(que) && a.split(',').some((x) => cuando.includes(x.trim())));
  const cojos = pasos.filter(([, cuerpo]) => /transform\s*:/.test(cuerpo) && !(dice(cuerpo, '0%', 'from') && dice(cuerpo, '100%', 'to'))).map((x) => x[0]);
  const mal = [...resto.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, , que]) => /(^|[;\s])transform\s*:/.test(que) && cojos.some((n) => new RegExp(`\\b${n}\\b`).test(que))).map(([, quien]) => quien.trim());
  assert.deepEqual(mal, [], 'lo que un movimiento no dice lo coge de la postura quieta');
});

test('no se pide nada hasta que se usa: index.js solo trae la caja de dibujo', () => {
  const importa = (f) => [...lee(f).matchAll(/^import [^;]*? from '([^']+)'/gm)].map((m) => m[1]);
  assert.deepEqual(importa(`${DIBUJOS}/index.js`), ['../core.js']);
  for (const f of readdirSync(path.join(ROOT, DIBUJOS))) assert.ok(['index.js', 'kit.js', ...new Set(TABLA.map((x) => `${x.archivo}.js`))].includes(f), `¿de quién es ${f}?`);
  for (const f of readdirSync(path.join(ROOT, 'public'), { recursive: true }).filter((x) => /\.(js|html)$/.test(x) && !x.startsWith(path.join('js', 'art', 'emotes')))) {
    assert.doesNotMatch(lee(path.join('public', f)), /art\/emotes\/(?!index\.js)[\w-]+\.js|href="\/css\/emotes\.css"/, `${f}: los dibujos se piden por emotes/index.js`);
  }
});

/* ── en un navegador de verdad ── */
const O = { ...OPTS, timeout: 110_000 };
let browser = null, web = null, url = '';
before(async () => {
  if (OPTS.skip) return;
  const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR ? path.join(process.env.PLAYWRIGHT_DIR, '/') : ROOT)('playwright');
  browser = await chromium.launch().catch(() => null); if (!browser) return;
  const port = await new Promise((ok, no) => { const s = net.createServer(); s.on('error', no); s.listen(0, '127.0.0.1', () => { const { port: p } = s.address(); s.close(() => ok(p)); }); });
  web = spawn(process.execPath, ['tools/dev-static.mjs', String(port)], { cwd: ROOT, stdio: 'ignore' }); url = `http://localhost:${port}`;
  for (let n = 0; n < 60; n++) { if (await fetch(`${url}/dev/emotes.html`).then((r) => r.ok, () => false)) break; await new Promise((ok) => { setTimeout(ok, 100); }); }
});
after(async () => { await browser?.close(); web?.kill(); });

/** La página de muestra sin nada pintado, con las funciones en `window.M`. Lo que falle o lo que no deje pasar la política del servidor, en `page.fallos`. */
async function abrir(t, { width = 1280, height = 800, ver = 'nada', ...more } = {}) {
  if (!browser) { t.skip('Playwright no tiene navegador'); return null; }
  const context = await browser.newContext({ viewport: { width, height }, reducedMotion: 'no-preference', ...more }), page = await context.newPage();
  t.after(() => context.close());
  page.fallos = []; page.on('pageerror', (e) => page.fallos.push(e.message)); page.on('console', (m) => { if (/Content.Security|Refused/i.test(m.text())) page.fallos.push(m.text()); });
  await page.goto(`${url}/dev/emotes.html?ver=${ver}`); await page.waitForSelector('html[data-listo]', { state: 'attached', timeout: 60_000 });
  await page.evaluate(async () => { window.M = await import('/js/art/emotes/index.js'); });
  return page;
}

test('cada dibujo: 320 piezas y 40 movimientos como mucho, y nada que en Safari falle', O, async (t) => {
  const page = await abrir(t); if (!page) return;
  const mal = [];
  for (const id of EMOTE_IDS) {
    const r = await page.evaluate(async (cual) => {
      const svg = await window.M.drawEmote(cual), q = new Set(); document.body.append(svg);
      const mueve = new Map(); for (const a of svg.getAnimations({ subtree: true })) { const n = a.effect.target; mueve.set(n, [...(mueve.get(n) ?? []), ...a.effect.getKeyframes()]); }
      const nombre = (n) => `${n.tagName}.${n.getAttribute('class') ?? ''}`, ids = [...svg.querySelectorAll('[id]')].map((n) => n.id);
      for (const n of svg.querySelectorAll('*')) {
        if (['filter', 'mask', 'foreignObject', 'image', 'text', 'animate', 'animateTransform', 'animateMotion', 'set', 'style', 'script'].includes(n.tagName)) q.add(`lleva <${n.tagName}>`);
        const s = getComputedStyle(n); if (s.filter !== 'none' || s.mixBlendMode !== 'normal') q.add(`filtro o mezcla en ${nombre(n)}`);
        const pasos = (mueve.get(n) ?? []).filter((k) => k.transform && k.transform !== 'none');
        if (n.hasAttribute('transform') && (pasos.length || n.style.transform)) q.add(`atributo y movimiento a la vez en ${nombre(n)}`);
        if (mueve.has(n) && n.tagName === 'use') q.add('un <use> que se mueve');
        // lo que gira o crece lo hace alrededor de un punto suyo; si se olvida el centro, da vueltas alrededor de la esquina. El cohete, sí: cruza todo el lienzo
        if (pasos.some((k) => /rotate|scale/.test(k.transform)) && !n.matches('.de-vuela')) {
          const b = n.getBBox(), [x, y] = s.transformOrigin.split(' ').map(parseFloat), lejos = Math.hypot(Math.max(b.x - x, x - b.x - b.width, 0), Math.max(b.y - y, y - b.y - b.height, 0));
          if (lejos > 16) q.add(`gira alrededor de un punto que está a ${Math.round(lejos)} de ${nombre(n)}`);
        }
      }
      for (const m of svg.outerHTML.matchAll(/(?:url\(["'&quot;]*|href=")#([^)"'&]+)/g)) if (!ids.includes(m[1])) q.add(`usa #${m[1]}, que no está en el dibujo`);
      // la cabeza de un guía son dos piezas y se mueven a una
      for (const p of svg.querySelectorAll('.p')) for (const parte of [0, 0.13, 0.4, 0.71]) {
        for (const a of svg.getAnimations({ subtree: true })) { a.pause(); a.currentTime = parte * parseFloat(getComputedStyle(svg).getPropertyValue('--t')) * 1000; }
        const giros = new Set([...p.querySelectorAll('.gu-cabeza')].map((n) => getComputedStyle(n).transform)); if (giros.size > 1) q.add(`la cabeza de ${p.getAttribute('class')} se parte`);
      }
      const o = { mal: [...q], piezas: svg.querySelectorAll('*').length, movimientos: [...svg.getAnimations({ subtree: true })].length, caja: svg.getAttribute('viewBox') }; svg.remove(); return o;
    }, id);
    t.diagnostic(`${id}: ${r.piezas} piezas, ${r.movimientos} movimientos`);
    if (r.piezas > 320 || r.movimientos > 40) mal.push(`${id}: ${r.piezas} piezas y ${r.movimientos} movimientos`);
    if (!r.movimientos) mal.push(`${id} no se mueve`);
    if (r.caja !== '0 0 260 260') mal.push(`${id}: viewBox ${r.caja}`);
    mal.push(...r.mal.map((x) => `${id}: ${x}`));
  }
  assert.deepEqual(mal, []); assert.deepEqual(page.fallos, []);
});

test('emoteEl(): sale al momento, se mueve, se queda quieto y se va', O, async (t) => {
  const page = await abrir(t); if (!page) return;
  const r = await page.evaluate(async () => {
    const vivos = (e) => e.getAnimations({ subtree: true }).length, o = {};
    const a = window.M.emoteEl('hola', { size: 130, title: 'Nora manda: ¡Hola, hola!' }), b = window.M.emoteEl('hola', { moving: false }); document.body.append(a, b);
    o.vacio = a.querySelectorAll('g').length; o.antes = a.play();      // aún no ha llegado: se guarda la orden
    o.llegan = await Promise.all([a.ready, b.ready]); o.mueve = vivos(a) > 0; o.quieto = vivos(b);
    o.caja = [a.getAttribute('width'), a.getAttribute('height'), a.getAttribute('viewBox')]; o.voz = [a.getAttribute('role'), a.getAttribute('aria-label'), b.getAttribute('aria-hidden')];
    const ids = [...document.querySelectorAll('.em [id]')].map((n) => n.id); o.repetidos = ids.length - new Set(ids).size; o.hay = ids.length;
    a.still(); o.still = vivos(a);
    o.play = a.play(); o.otra = vivos(a) > 0; o.empieza = Math.max(...a.getAnimations({ subtree: true }).map((x) => x.currentTime ?? 0)) < 60;      // vuelve al principio
    a.destroy(); o.fuera = [a.isConnected, a.play()];
    const c = window.M.emoteEl('no-existe'); document.body.append(c); o.raro = [await c.ready, c.play(), c.childNodes.length, await window.M.loadEmote('no-existe'), await window.M.emoteStill('no-existe').ready];
    return o;
  });
  assert.equal(r.vacio, 0); assert.equal(r.antes, false);
  assert.deepEqual(r.llegan, [true, true]); assert.equal(r.mueve, true); assert.equal(r.quieto, 0);
  assert.deepEqual(r.caja, ['130', '130', '0 0 260 260']); assert.deepEqual(r.voz, ['img', 'Nora manda: ¡Hola, hola!', 'true']);
  assert.ok(r.hay > 0); assert.equal(r.repetidos, 0, 'dos iguales a la vez no comparten degradados: al irse uno, el otro se quedaría sin color');
  assert.equal(r.still, 0); assert.equal(r.play, true); assert.equal(r.otra, true); assert.equal(r.empieza, true);
  assert.deepEqual(r.fuera, [false, false]); assert.deepEqual(r.raro, [false, false, 0, false, false], 'uno que no existe avisa, y no rompe nada');
  assert.deepEqual(page.fallos, []);
});

test('si un archivo no llega, avisa para poner el emoji, y la próxima vez se vuelve a pedir', O, async (t) => {
  const page = await abrir(t); if (!page) return;
  const sale = () => page.evaluate(async () => { const e = window.M.emoteEl('hola'), i = window.M.emoteStill('hola'); document.body.append(e, i); const r = [await e.ready, await i.ready, e.childNodes.length > 0, i.src !== '']; e.destroy(); i.remove(); return r; });
  for (const falta of ['**/js/art/emotes/primeros.js', '**/css/emotes.css', '**/js/art/guias/cometa.js']) {      // el dibujo, los movimientos o quien sale en él
    await page.reload(); await page.waitForSelector('html[data-listo]', { state: 'attached' }); await page.evaluate(async () => { window.M = await import('/js/art/emotes/index.js'); });
    await page.route(falta, (r) => r.abort());
    assert.deepEqual(await sale(), [false, false, false, false], falta);
    await page.unroute(falta);
    assert.deepEqual(await sale(), [true, true, true, true], `${falta}, a la segunda`);
  }
  assert.deepEqual(page.fallos, []);
});

for (const [donde, tamano, tope] of [['una pantalla normal', { width: 1280, height: 800 }, 4], ['un móvil', { width: 390, height: 844 }, 3], ['un móvil tumbado', { width: 844, height: 390 }, 3]]) test(`en ${donde} se mueven ${tope} a la vez como mucho, y el sitio que deja uno lo coge otro`, O, async (t) => {
  const page = await abrir(t, tamano); if (!page) return;
  const r = await page.evaluate(async () => {
    const moviendose = () => [...document.querySelectorAll('.em')].filter((e) => e.getAnimations({ subtree: true }).length).length;
    const es = ['hola', 'ostras', 'uf', 'pienso', 'encanta', 'calma'].map((id) => window.M.emoteEl(id)); document.body.append(...es); await Promise.all(es.map((e) => e.ready));
    const parado = es.find((e) => e.classList.contains('em--quieto')), o = { juntos: moviendose(), otroMas: parado.play() };      // no son los primeros de la lista, sino los que antes llegan
    es.find((e) => !e.classList.contains('em--quieto')).destroy(); o.ahora = parado.play(); o.despues = moviendose();
    for (const e of es) e.remove(); await new Promise((ok) => { setTimeout(ok, 1100); });      // se han ido sin despedirse
    const otro = window.M.emoteEl('hola'); document.body.append(otro); await otro.ready; o.luego = otro.getAnimations({ subtree: true }).length > 0;
    return o;
  });
  assert.deepEqual(r, { juntos: tope, otroMas: false, ahora: true, despues: tope, luego: true });
});

test('con «menos movimiento», el del juego o el del aparato, se quedan en su postura', O, async (t) => {
  for (const [cual, opciones, clase] of [['el del aparato', { reducedMotion: 'reduce' }, false], ['el del juego', {}, true]]) {
    const page = await abrir(t, opciones); if (!page) return;
    const r = await page.evaluate(async (juego) => {
      if (juego) document.documentElement.classList.add('reduce-motion');
      const e = window.M.emoteEl('encanta'); document.body.append(e); await e.ready;
      return { mueve: e.getAnimations({ subtree: true }).length, play: e.play(), quieto: e.classList.contains('em--quieto'), ms: window.M.emoteMs('encanta') };
    }, clase);
    assert.deepEqual(r, { mueve: 0, play: false, quieto: true, ms: 2500 }, cual);
  }
});

test('emoteStill(): una sola imagen, que se dibuja una vez, igual que la postura quieta', O, async (t) => {
  const page = await abrir(t, { width: 640, height: 400 }); if (!page) return;
  const r = await page.evaluate(async (ids) => {
    const mal = [], mesa = document.createElement('div'); mesa.id = 'mesa'; document.body.replaceChildren(mesa);
    Object.assign(mesa.style, { display: 'grid', gridTemplateColumns: 'repeat(6, 100px)', gridAutoRows: '100px', background: '#7F88C8' });
    for (const id of ids) {
      const img = window.M.emoteStill(id, { size: 100, title: id }); mesa.append(img); if (!await img.ready) { mal.push(`${id} no sale`); continue; }
      await img.decode(); if (img.naturalWidth !== 260 || img.width !== 100 || img.alt !== id) mal.push(`${id}: ${img.naturalWidth} × ${img.width}`);
      if (window.M.emoteStill(id).src !== img.src) mal.push(`${id} se ha dibujado dos veces`);
    }
    if (document.body.children.length > 1) mal.push('ha dejado algo suelto en la página');
    return mal;
  }, EMOTE_IDS);
  assert.deepEqual(r, []);
  // las tres maneras de pintarlo quieto: la imagen, la copia que va en la burbuja y el dibujo recién hecho, que es el que manda
  const foto = async () => (await page.locator('#mesa').screenshot()).toString('base64'), imagen = await foto();
  const cambia = (cual) => page.evaluate(([ids, como]) => Promise.all(ids.map(async (id, i) => {
    const e = como === 'copia' ? window.M.emoteEl(id, { size: 100, moving: false }) : await window.M.drawEmote(id);
    if (como !== 'copia') { e.setAttribute('width', 100); e.setAttribute('height', 100); e.classList.add('em--quieto'); }
    document.getElementById('mesa').children[i].replaceWith(e); return e.ready;
  })), [EMOTE_IDS, cual]);
  await cambia('copia'); const copia = await foto(); await cambia('nuevo'); const nuevo = await foto();
  for (const [cual, otra] of [['la imagen', imagen], ['la copia', copia]]) assert.deepEqual(await page.evaluate(async ([ids, ...fotos]) => {
    const [a, b] = await Promise.all(fotos.map(async (x) => { const im = new Image(); im.src = `data:image/png;base64,${x}`; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const p = c.getContext('2d'); p.drawImage(im, 0, 0); return p.getImageData(0, 0, c.width, c.height); }));
    const n = ids.map(() => 0);
    for (let i = 0; i < a.data.length; i += 4) if ([0, 1, 2].some((k) => Math.abs(a.data[i + k] - b.data[i + k]) > 60)) n[Math.floor((i / 4) % a.width / 100) + 6 * Math.floor(i / 4 / a.width / 100)]++;
    return ids.map((id, i) => [id, n[i]]).filter((x) => x[1] > 25);      // de 10.000 puntos: el suavizado de los bordes no cuenta
  }, [EMOTE_IDS, otra, nuevo]), [], cual);
  assert.deepEqual(page.fallos, []);
});

test('al abrir el juego no se pide ningún emote, y index.js no trae los dibujos', O, async (t) => {
  const page = await abrir(t); if (!page) return;
  const pedidos = () => page.evaluate(() => performance.getEntriesByType('resource').map((r) => new URL(r.name).pathname).filter((p) => /art\/emotes\/|css\/emotes\.css/.test(p)));
  assert.deepEqual(await pedidos(), ['/js/art/emotes/index.js']);
  await page.evaluate(() => window.M.loadEmote('hola'));
  assert.deepEqual((await pedidos()).sort(), ['/css/emotes.css', '/js/art/emotes/index.js', '/js/art/emotes/kit.js', '/js/art/emotes/primeros.js'], 'y luego, solo el archivo donde está');
  await page.goto(`${url}/`); await page.waitForLoadState('networkidle');
  assert.deepEqual(await pedidos(), []);
});

test('la página de muestra los enseña todos', O, async (t) => {
  const page = await abrir(t, { ver: 'rueda,mesa,todos' }); if (!page) return;
  const r = await page.evaluate(() => { const [rueda, mesa, todos] = document.querySelectorAll('section'); return { rueda: rueda.querySelectorAll('img').length, mesa: mesa.querySelectorAll('.em:not(.em--quieto)').length, todos: [...todos.querySelectorAll('.em')].filter((e) => e.querySelector('g')).length }; });
  assert.deepEqual(r, { rueda: 8, mesa: 4, todos: EMOTE_IDS.length }); assert.deepEqual(page.fallos, []);
});
