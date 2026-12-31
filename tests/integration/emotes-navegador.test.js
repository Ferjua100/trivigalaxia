// Una pestaña de verdad que se quedó abierta con el juego publicado, contra este servidor, en las cuatro familias de salas (docs/EMOTES.md §9):
// cuando le mandan un emote pinta el emoji de siempre, y lo que manda ella sale. Lo que se dicen, mensaje a mensaje, está en emotes-versiones.test.js; aquí, que además se ve. Hacen falta un navegador (PLAYWRIGHT_DIR) y la versión publicada: TG_PUBLICADA=/su/carpeta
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
  test(`${name}, jugando: la pestaña anterior ve el emoji de siempre, también cuando chocan otras dos personas, y manda el suyo`, opts, async (t) => {
    const srv = await family.start({ config: { PUBLIC_DIR: at('public'), SHARED_DIR: at('shared') } });
    t.after(() => srv.close());
    const [leo, ana, eva] = await family.people(srv, 3), code = await family.play(srv, [leo, ana, eva]), her = you(family, ana).id;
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

    const comesAndGoes = async () => { await bubble('👍').waitFor(); await bubble('👍').waitFor({ state: 'detached' }); };
    await comesAndGoes();                                // el suyo: un 👍 y nada más, que no levanta la mano
    assert.equal((await say(family, leo, { ...family.old('emote', 0), em: 'choca', to: her })).code, 'emote_late');
    await say(family, eva, { ...family.old('emote', 0), em: 'choca' });
    await comesAndGoes();
    const clap = await say(family, leo, { ...family.old('emote', 0), em: 'choca', to: you(family, eva).id });
    assert.deepEqual([clap.em, clap.with], ['chocados', you(family, eva).id]);
    await bubble('👍').waitFor();
    assert.deepEqual(page.fallos, []);
  });
}
