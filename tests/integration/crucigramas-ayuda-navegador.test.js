// La ventana de quien pide ayuda (docs/CRUCIGRAMAS.md §12): es la más importante del juego y tiene que caber en un portátil del cole.
import test from 'node:test';
import assert from 'node:assert/strict';
import { helpMessage } from '../../server/lib/messageFilter.js';
import { startTestServer } from '../helpers.js';
import { OPTS, abrir } from '../navegador-kit.js';

test('el 112 se ve solo y en negrita, y «Vale» y «Escuchar», sin bajar', OPTS, async (t) => {
  const srv = await startTestServer({ crosswords: true });
  t.after(() => srv.close());
  const ana = await srv.registerUser();
  srv.db.prepare('UPDATE users SET flags = ?').run(JSON.stringify({ tutorialDone: true, onlineIntroSeen: true }));
  const page = await abrir(t, srv, ana, '#/crucigramas');
  if (!page) return;
  // al acabar de abrirse una pantalla se cierran las ventanas: primero, que esté abierta del todo la de escribir, que es donde sale
  await page.waitForFunction(async () => (await import('/js/core/router.js')).router.current?.name === 'cruci-inicio');
  await page.evaluate(async () => { await (await import('/js/core/router.js')).router.navigate('/crucigramas/mensaje'); });
  for (const [width, height] of [[1366, 657], [1280, 585], [390, 664], [740, 360]]) {
    await page.setViewportSize({ width, height });
    for (const level of ['alta', 'media']) {
      const seen = await page.evaluate(async (text) => {
        const { openCare } = await import('/js/online/cruci-message.js');
        const done = openCare({ tts: { supported: true, speak() {}, cancel() {} } }, text);
        let win = null;
        for (let n = 0; n < 200 && !win; n++) { await new Promise((ok) => setTimeout(ok, 25)); win = document.querySelector('.cruc-calma'); }
        await new Promise((ok) => setTimeout(ok, 350));
        const buttons = [...win.querySelectorAll('.modal__actions button')], out = {
          first: win.querySelector('.modal__body p').textContent, phones: [...win.querySelectorAll('.cruc-calma__ya')].map((p) => p.textContent),
          buttons: buttons.map((b) => { const { top, bottom } = b.getBoundingClientRect(); return [b.textContent.trim(), top >= 0 && bottom <= innerHeight + 1]; }),
          fits: win.getBoundingClientRect().height <= innerHeight, focus: document.activeElement?.textContent.trim(),
        };
        buttons.at(-1).click();
        await done;
        for (let n = 0; n < 200 && document.querySelector('.cruc-calma'); n++) await new Promise((ok) => setTimeout(ok, 25));
        return out;
      }, helpMessage(true, level));
      const where = `${width}×${height}, ${level}`;
      assert.deepEqual(seen.buttons, [['Escuchar', true], ['Vale', true]], where);
      assert.deepEqual(seen.phones, level === 'alta' ? ['¿Hay peligro ahora? Llama al 112.'] : [], where);
      if (level === 'alta') assert.equal(seen.first, '¿Hay peligro ahora? Llama al 112.', where);
      if (width > 1300) assert.ok(seen.fits, `${where}: no cabe entera`);
      assert.equal(seen.focus, 'Vale', where);
    }
  }
});
