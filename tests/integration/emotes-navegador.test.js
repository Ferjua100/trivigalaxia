// Una pestaña de verdad que se quedó abierta con el juego publicado, contra este servidor, en las cuatro familias de salas (docs/EMOTES.md §9):
// cuando le mandan un emote pinta el emoji de siempre, y a lo que manda ella se le puede contestar. Lo que se dicen, mensaje a mensaje, está en
// emotes-versiones.test.js; aquí, que además se ve. Hacen falta un navegador (PLAYWRIGHT_DIR) y la versión publicada: TG_PUBLICADA=/su/carpeta
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { familiesOf, heard, say, you } from '../emotes-salas-kit.js';
import { OPTS, abrir } from '../navegador-kit.js';

const at = (...file) => path.join(process.env.TG_PUBLICADA, ...file);
const opts = { ...OPTS, skip: OPTS.skip || (!process.env.TG_PUBLICADA && 'sin TG_PUBLICADA') };
const ROUTES = { trivial: 'sala', crucigramas: 'crucigramas/sala', viaje: 'online/viaje', mesas: 'clasicos/mesa' };
const THUMB = 'button[aria-label="Enviar 👍"]:visible, .cmp-gestos__e[data-id="👍"]:visible', TRAY = '.sala-tray__toggle:visible, button[aria-label^="Gestos"]:visible';

for (const [name, family] of Object.entries(await familiesOf())) {
  test(`${name}, jugando: la pestaña anterior ve el emoji de siempre, manda el suyo y se choca con ella`, opts, async (t) => {
    const srv = await family.start({ config: { PUBLIC_DIR: at('public'), SHARED_DIR: at('shared') } });
    t.after(() => srv.close());
    const [leo, ana] = await family.people(srv, 2), code = await family.play(srv, [leo, ana]), her = you(family, ana).id;
    const page = await abrir(t, srv, ana, `#/${ROUTES[name]}/${code}`, { serviceWorkers: 'block' });
    if (!page) return;
    // Sus pantallas ya las tenía en la memoria: si las pide ahora, este servidor solo contesta «Hay una versión nueva del juego».
    await page.route('**/js/views/**', (route) => route.fulfill({ path: at('public', new URL(route.request().url()).pathname), contentType: 'text/javascript' }));
    await page.reload();
    await page.waitForSelector(TRAY);
    const bubble = (emoji) => page.locator('.sala-emote, .cme__gesto', { hasText: emoji }).first();

    assert.equal((await say(family, leo, { ...family.old('emote', 2), em: 'ostras' })).em, 'ostras');
    await bubble('😮').waitFor();

    await heard(family, leo);
    await page.locator(TRAY).first().click();
    await page.locator(THUMB).first().click();
    let news = [];
    for (let n = 0; n < 60 && !news.length; n += 1) { await page.waitForTimeout(50); news = await heard(family, leo); }
    assert.deepEqual(news.map(({ t: type, ...msg }) => msg), [{ [family.from]: her, ...family.old('emote', 0) }]);

    await bubble('👍').waitFor();                        // la suya; cuando se va, llega la de quien la contesta
    await bubble('👍').waitFor({ state: 'detached' });
    const clap = await say(family, leo, { ...family.old('emote', 0), em: 'choca', to: her });
    assert.deepEqual([clap.em, clap.with], ['chocados', her]);
    await bubble('👍').waitFor();
    assert.deepEqual(page.fallos, []);
  });
}
