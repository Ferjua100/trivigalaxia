// Fotos de verdad en la pregunta (docs/IMAGENES.md §10): llenan su hueco sin estirarse, caben en los portátiles del cole y en el móvil, se
// amplían, y de quién son solo se dice después de contestar. Un navegador de verdad: sin Playwright se salta (PLAYWRIGHT_DIR).
import test from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from '../helpers.js';
import { makeImageQuestions } from '../fixtures/packs.js';
import { abrir, OPTS } from '../navegador-kit.js';

const SIZES = [[1366, 657], [1366, 600], [1280, 585], [390, 844], [360, 640]];
const AUTHOR = 'Una fotógrafa de nombre bastante largo';
/** Una «foto» de 800×600 con un círculo en medio: si se estira, deja de ser un círculo. */
const PHOTO = '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600" viewBox="0 0 800 600"><rect width="800" height="600" fill="#3b7d4f"/><rect x="10" y="10" width="780" height="580" fill="none" stroke="#fff" stroke-width="20"/><circle cx="400" cy="300" r="200" fill="#e9b44c"/></svg>';
const x = 'La abubilla abre la cresta cuando se asusta o cuando se posa. Tiene el pico largo y curvo para buscar bichos en la tierra.';
const QUESTIONS = [
  { q: '¿Qué animal es este?', img: 'figura:1', alt: 'Un animal en una rama', o: ['Una abubilla', 'Un jilguero', 'Un martín pescador', 'Una urraca'] },
  { q: 'Mira bien las manchas de la cara. ¿Cuál es el guepardo?', oi: ['figura:0', 'figura:5', 'figura:6', 'figura:7'], o: ['Con dos rayas negras de los ojos a la boca', 'Con manchas en forma de flor', 'Con orejas muy grandes', 'Con rayas naranjas y negras'] },
].map((q, i) => ({ id: `alfa-1-${131 + i}`, d: 1, t: 'multiple', a: 0, x, ...q }));
const asPhoto = (image) => image && { ...image, src: image.src.replace('.svg', 'r.webp'), w: 800, h: 600 };

async function start(t) {
  const srv = await startTestServer({ packs: [{ id: 'alfa', imageQuestions: [...makeImageQuestions('alfa'), ...QUESTIONS] }, { id: 'beta' }] });
  t.after(() => srv.close());
  const { images, packs, questions } = srv.services, { fields } = images;
  images.fields = (...args) => { const out = fields(...args); return { ...out, image: asPhoto(out.image), optionImages: out.optionImages?.map(asPhoto) ?? null }; };
  questions.pickQuestions = ({ excludeIds = [] }) => { const one = QUESTIONS.find(({ id }) => !excludeIds.includes(id)) ?? QUESTIONS[0]; return [packs.get('alfa').questions.find((q) => q.id === one.id)]; };
  const page = await abrir(t, srv, await srv.registerUser({ grade: 3 }), '#/', { width: 1366, height: 657, serviceWorkers: 'block' });
  if (!page) return null;
  await page.route('**/img/q/*r.webp', (route) => route.fulfill({ contentType: 'image/svg+xml', body: PHOTO }));
  await page.route('**/img/fotos.json', (route) => route.fulfill({ json: Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`${i.toString(16).padStart(12, '0')}r.webp`, [AUTHOR, 'CC BY-SA']])) }));
  await page.waitForFunction(() => document.querySelector('#app')?.children.length);
  await page.evaluate(async () => { const { startGame } = await import('/js/core/launch.js'); await startGame({ path: '/jugar', navigate: (to) => { location.hash = `#${to}`; } }, { mode: 'classic', packIds: ['alfa'], difficulty: 1 }); });
  return page;
}

/** Cada foto: cuánto se ve de ella (1 = entera), si se estira, si cabe en la ventana y si la firma se sale. */
const look = (page, where) => page.evaluate((sel) => [...document.querySelectorAll(`${sel} .pic--photo`)].map((pic) => {
  const img = pic.querySelector('img'), r = img.getBoundingClientRect(), fit = getComputedStyle(img).objectFit, k = (r.width / r.height) / (4 / 3), sign = pic.querySelector('.pic__credit');
  const s = sign?.getBoundingClientRect();
  return { top: Math.round(r.top), bottom: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height), fit, shown: fit === 'cover' ? Math.min(k, 1 / k) : 1, stretched: !['cover', 'contain'].includes(fit) && Math.abs(k - 1) > 0.02, inside: r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1,
    sign: sign?.textContent ?? null, signOut: !!s && (s.left < r.left - 2 || s.top < r.top - 2 || s.right > r.right + 2 || s.bottom > r.bottom + 2), signPart: s ? s.height / r.height : 0 };
}), where);

/** Espera a que las fotos lleven medio segundo quietas: al corregir, la página baja sola hasta la solución, y con la máquina cargada tarda. */
async function still(page, where) {
  let last = '', same = 0;
  for (let i = 0; i < 40 && same < 5; i++) {
    await page.waitForTimeout(100);
    const now = JSON.stringify(await look(page, where));
    same = now === last ? same + 1 : 0; last = now;
  }
}

test('fotos de verdad: se ven bien en todos los tamaños, se amplían y llevan firma solo al corregir', OPTS, async (t) => {
  const page = await start(t); if (!page) return;
  const bad = [], seen = [];
  for (const [n, { q }] of QUESTIONS.entries()) {
    const where = n ? '.answers--img' : '.qcard__pic', many = n ? 4 : 1;
    await page.waitForFunction((text) => document.querySelector('.qcard__text')?.textContent.replace(/\s/g, ' ') === text && document.querySelector('.answers .answer:not([disabled])'), q);
    await page.waitForFunction(([sel, k]) => document.querySelectorAll(`${sel} .pic--photo.is-ready`).length === k, [where, many]);
    const check = async (when, signed) => {
      for (const [width, height] of SIZES) {
        await page.setViewportSize({ width, height }); await still(page, where);
        const all = await look(page, where), at = `${when}, ${width}×${height}`;
        seen.push([at, ...all.slice(0, 2).map((p) => `${p.w}×${p.h} ${p.shown.toFixed(2)} ${p.signPart.toFixed(2)}`)].join(' | '));
        if (process.env.FOTOS_CAPTURAS) await page.screenshot({ path: `${process.env.FOTOS_CAPTURAS}/${n}-${signed ? 'corregida' : 'antes'}-${width}x${height}.png` });
        for (const p of all) {
          if (p.stretched) bad.push(`${at}: estirada`);
          // Corregida, en el móvil más pequeño y según en qué orden caigan los textos, la última foto puede perder 3 px por debajo: se desliza y ya está.
          if (!p.inside && !(signed && width < 400 && p.top >= 0 && p.bottom <= height + 6)) bad.push(`${at}: fuera de la ventana (de ${p.top} a ${p.bottom})`);
          if (p.h < (signed ? 44 : 80)) bad.push(`${at}: solo ${p.w}×${p.h}`);
          if (p.shown < (signed ? 0.45 : 0.6)) bad.push(`${at}: solo se ve el ${Math.round(p.shown * 100)} %`);
          if (signed ? !p.sign?.includes(AUTHOR) || !p.sign.includes('CC BY-SA') : p.sign) bad.push(`${at}: firma «${p.sign}»`);
          if (p.signPart > 0.6) bad.push(`${at}: la firma tapa el ${Math.round(p.signPart * 100)} %`);
          if (p.signOut) bad.push(`${at}: la firma se sale`);
        }
      }
      await page.setViewportSize({ width: 1366, height: 657 }); await still(page, where);
    };
    await check(n ? 'respuestas' : 'pregunta', false);
    if (!n) {
      await page.locator('.qcard__frame--zoom').click();
      await page.waitForSelector('.modal--picture .pic--photo.is-ready');
      const [big] = await look(page, '.modal--picture');
      if (process.env.FOTOS_CAPTURAS) await page.screenshot({ path: `${process.env.FOTOS_CAPTURAS}/visor.png` });
      if (!(big.w >= 560)) bad.push(`visor: ${big.w}×${big.h}`);
      assert.ok(big.inside && !big.sign, `en grande y sin decir de quién es: ${JSON.stringify(big)}`);
      await page.keyboard.press('Escape'); await page.waitForSelector('.modal--picture', { state: 'detached' });
    }
    await page.evaluate(() => { const grid = document.querySelector('.partida .answers'); grid.press([...grid.querySelectorAll('.answer')].findIndex((b) => !/abubilla|dos rayas/.test(b.textContent))); });
    await page.waitForSelector('.partida.is-next .qcard__explain:not([hidden])');
    await page.waitForSelector(`${where} .pic__credit`);
    await check(n ? 'respuestas corregidas' : 'pregunta corregida', true);
    if (!n) {
      await page.locator('.qcard__frame--zoom').click();
      await page.waitForSelector('.modal--picture .pic__credit');
      await page.keyboard.press('Escape'); await page.waitForSelector('.modal--picture', { state: 'detached' });
    }
    await page.locator('.gplay__bottom > .btn:visible').last().click();
  }
  t.diagnostic(seen.join('\n'));
  assert.deepEqual(bad, []); assert.deepEqual(page.fallos, []);
});
